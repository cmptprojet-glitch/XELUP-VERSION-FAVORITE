"use client";

import { useSyncExternalStore } from "react";
import { apiFetch, invalidateCachedPrefix } from "./requestGuard";

export type DiscoveryProviderId =
  | "gemini"
  | "claude"
  | "openai"
  | "deepseek"
  | "mistral"
  | "mcp";

export interface DiscoveredModel {
  id: string;
  name: string;
  providerId: DiscoveryProviderId;
  provider: string;
  description: string;
  speed: number;
  intelligence: number;
  accent: string;
  inactive?: boolean;
  recommended?: boolean;
  isFast?: boolean;
  supportedActions?: string[];
}

export interface ProviderPublicStatus {
  id: DiscoveryProviderId;
  name: string;
  subtitle: string;
  connected: boolean;
  source: "env" | "user";
  preferredModel: string;
  models: DiscoveredModel[];
  error: string | null;
  lastCheckedAt: number | null;
}

export interface DynamicModelsSnapshot {
  ok: boolean;
  updatedAt: number;
  loading: boolean;
  initialized: boolean;
  error: string | null;
  geminiConnected: boolean;
  defaultModelId: string;
  fastModelId: string;
  providers: ProviderPublicStatus[];
  models: DiscoveredModel[];
}

interface ServerModelsResponse {
  ok?: boolean;
  updatedAt?: number;
  geminiConnected?: boolean;
  defaultModelId?: string;
  fastModelId?: string;
  providers?: ProviderPublicStatus[];
  models?: DiscoveredModel[];
  message?: string;
  error?: string;
}

const DEFAULT_SNAPSHOT: DynamicModelsSnapshot = {
  ok: false,
  updatedAt: 0,
  loading: false,
  initialized: false,
  error: null,
  geminiConnected: false,
  defaultModelId: "",
  fastModelId: "",
  providers: [],
  models: [],
};

let currentSnapshot: DynamicModelsSnapshot = DEFAULT_SNAPSHOT;
const listeners = new Set<() => void>();
let inflightRefresh: Promise<DynamicModelsSnapshot> | null = null;

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

function setSnapshot(next: Partial<DynamicModelsSnapshot>) {
  currentSnapshot = {
    ...currentSnapshot,
    ...next,
  };
  emit();
}

function applyServerPayload(payload: ServerModelsResponse): DynamicModelsSnapshot {
  const models = Array.isArray(payload.models) ? payload.models : [];
  const providers = Array.isArray(payload.providers) ? payload.providers : [];
  const chatModels = models.filter((m) => !m.inactive && m.providerId !== "mcp");
  const defaultModelId =
    (payload.defaultModelId &&
    chatModels.some((m) => m.id === payload.defaultModelId)
      ? payload.defaultModelId
      : chatModels[0]?.id) || "";
  const fastModelId =
    (payload.fastModelId &&
    chatModels.some((m) => m.id === payload.fastModelId)
      ? payload.fastModelId
      : chatModels.find((m) => m.isFast)?.id) || defaultModelId;

  currentSnapshot = {
    ok: payload.ok !== false,
    updatedAt: payload.updatedAt || Date.now(),
    loading: false,
    initialized: true,
    error: null,
    geminiConnected: Boolean(payload.geminiConnected),
    defaultModelId,
    fastModelId,
    providers,
    models,
  };
  emit();
  return currentSnapshot;
}

export function getDynamicModelsSnapshot(): DynamicModelsSnapshot {
  return currentSnapshot;
}

export function subscribeDynamicModels(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useDynamicModels(): DynamicModelsSnapshot {
  return useSyncExternalStore(
    subscribeDynamicModels,
    getDynamicModelsSnapshot,
    getDynamicModelsSnapshot
  );
}

let lastForcedRefreshAt = 0;

export async function refreshDynamicModels(
  force = false
): Promise<DynamicModelsSnapshot> {
  if (typeof window === "undefined") return currentSnapshot;
  if (inflightRefresh) {
    return inflightRefresh;
  }

  const now = Date.now();
  const effectiveForce = force && now - lastForcedRefreshAt >= 15_000;
  if (effectiveForce) {
    lastForcedRefreshAt = now;
    invalidateCachedPrefix("/api/models");
  } else if (force && currentSnapshot.initialized) {
    return currentSnapshot;
  }

  setSnapshot({ loading: true, error: null });

  let task!: Promise<DynamicModelsSnapshot>;
  task = (async () => {
    try {
      const url = force
        ? `/api/models?refresh=1&_ts=${Date.now()}`
        : "/api/models";
      const res = await apiFetch(url, { method: "GET" });
      const data = (await res.json().catch(() => ({}))) as ServerModelsResponse;
      if (!res.ok) {
        throw new Error(
          data.error || `Impossible de récupérer les modèles (${res.status}).`
        );
      }
      return applyServerPayload(data);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Impossible d'interroger les modèles API.";
      setSnapshot({
        loading: false,
        initialized: true,
        error: message,
      });
      return currentSnapshot;
    } finally {
      if (inflightRefresh === task) {
        inflightRefresh = null;
      }
    }
  })();

  inflightRefresh = task;
  return task;
}

export function initDynamicModels(): void {
  if (typeof window === "undefined") return;
  if (!currentSnapshot.initialized && !currentSnapshot.loading) {
    void refreshDynamicModels(false);
  }
}

export async function connectApiProvider(params: {
  providerId: DiscoveryProviderId;
  apiKey?: string;
  endpointUrl?: string;
  preferredModel?: string;
}): Promise<{ snapshot: DynamicModelsSnapshot; message?: string }> {
  const res = await apiFetch("/api/providers/connect", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  const data = (await res.json().catch(() => ({}))) as ServerModelsResponse;
  if (!res.ok) {
    throw new Error(
      data.error || `Connexion ${params.providerId} refusée (${res.status}).`
    );
  }
  invalidateCachedPrefix("/api/models");
  const snapshot = applyServerPayload(data);
  return { snapshot, message: data.message };
}

export async function disconnectApiProvider(
  providerId: DiscoveryProviderId
): Promise<DynamicModelsSnapshot> {
  const res = await apiFetch("/api/providers/disconnect", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ providerId }),
  });
  const data = (await res.json().catch(() => ({}))) as ServerModelsResponse;
  if (!res.ok) {
    throw new Error(
      data.error || `Déconnexion impossible (${res.status}).`
    );
  }
  invalidateCachedPrefix("/api/models");
  return applyServerPayload(data);
}

export async function setProviderPreferredModel(
  providerId: DiscoveryProviderId,
  modelId: string
): Promise<DynamicModelsSnapshot> {
  const res = await apiFetch("/api/providers/preferred", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ providerId, modelId }),
  });
  const data = (await res.json().catch(() => ({}))) as ServerModelsResponse;
  if (!res.ok) {
    throw new Error(
      data.error || `Impossible de sélectionner le modèle (${res.status}).`
    );
  }
  invalidateCachedPrefix("/api/models");
  return applyServerPayload(data);
}

export function getDynamicChatModels(
  snapshot: DynamicModelsSnapshot = currentSnapshot
): DiscoveredModel[] {
  return snapshot.models.filter((m) => !m.inactive && m.providerId !== "mcp");
}

export function getPreferredActiveModelId(
  snapshot: DynamicModelsSnapshot = currentSnapshot
): string {
  const chatModels = getDynamicChatModels(snapshot);
  if (
    snapshot.defaultModelId &&
    chatModels.some((m) => m.id === snapshot.defaultModelId)
  ) {
    return snapshot.defaultModelId;
  }
  if (chatModels.length > 0) {
    return chatModels[0].id;
  }
  return snapshot.defaultModelId || "gemini-helium";
}

export function getFastActiveModelId(
  snapshot: DynamicModelsSnapshot = currentSnapshot
): string {
  const chatModels = getDynamicChatModels(snapshot);
  if (
    snapshot.fastModelId &&
    chatModels.some((m) => m.id === snapshot.fastModelId)
  ) {
    return snapshot.fastModelId;
  }
  return (
    chatModels.find((m) => m.isFast)?.id || getPreferredActiveModelId(snapshot)
  );
}

export function getDynamicActiveModelIds(
  snapshot: DynamicModelsSnapshot = currentSnapshot
): Set<string> {
  return new Set(getDynamicChatModels(snapshot).map((m) => m.id));
}

export function buildDynamicModelNamesMap(
  snapshot: DynamicModelsSnapshot = currentSnapshot
): Record<string, string> {
  const map: Record<string, string> = {};
  for (const m of snapshot.models) {
    map[m.id] = m.name;
  }
  return map;
}
