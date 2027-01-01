import "dotenv/config";
import express, { Request, Response } from "express";
import fs from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";
import zlib from "zlib";
import net from "net";
import dns from "dns/promises";
import { fileURLToPath } from "url";
import { WebSocketServer, type WebSocket } from "ws";
import {
  GoogleGenAI,
  Modality,
  ThinkingLevel,
  Type,
  type Content,
  type FunctionDeclaration,
  type LiveServerMessage,
  type Part,
  type Tool,
} from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

let cachedAi: GoogleGenAI | null = null;
let cachedLiveAi: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY manquant. Configurez votre clé dans Settings > Secrets."
    );
  }
  if (!cachedAi) {
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return cachedAi;
}

function getLiveAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY manquant. Configurez votre clé dans Settings > Secrets."
    );
  }
  if (!cachedLiveAi) {
    cachedLiveAi = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return cachedLiveAi;
}

type DiscoveryProviderId =
  | "gemini"
  | "claude"
  | "openai"
  | "deepseek"
  | "mistral"
  | "mcp";

interface DiscoveredModel {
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

interface ProviderPublicStatus {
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

interface ConnectedExternalProviderEntry {
  providerId: Exclude<DiscoveryProviderId, "gemini">;
  apiKey: string;
  endpointUrl?: string;
  models: DiscoveredModel[];
  preferredModel: string;
  connectedAt: number;
  lastCheckedAt: number;
}

const PROVIDER_META: Record<
  DiscoveryProviderId,
  { name: string; subtitle: string; label: string; accent: string }
> = {
  gemini: {
    name: "Google Gemini",
    subtitle: "Découverte automatique via l'API Google Gemini",
    label: "Google",
    accent: "#38bdf8",
  },
  claude: {
    name: "Claude · Anthropic",
    subtitle: "Modèles récupérés depuis l'API Anthropic",
    label: "Anthropic",
    accent: "#ff7a55",
  },
  openai: {
    name: "OpenAI · ChatGPT",
    subtitle: "Modèles récupérés depuis l'API OpenAI",
    label: "OpenAI",
    accent: "#10b981",
  },
  deepseek: {
    name: "DeepSeek",
    subtitle: "Modèles récupérés depuis l'API DeepSeek",
    label: "DeepSeek",
    accent: "#38bdf8",
  },
  mistral: {
    name: "Mistral AI",
    subtitle: "Modèles récupérés depuis l'API Mistral",
    label: "Mistral",
    accent: "#f59e0b",
  },
  mcp: {
    name: "MCP Endpoint",
    subtitle: "Serveur Model Context Protocol distant (HTTPS)",
    label: "MCP",
    accent: "#a855f7",
  },
};

const EXTERNAL_PROVIDER_ENDPOINTS: Record<
  "openai" | "claude" | "deepseek" | "mistral",
  { modelsUrl: string; chatUrl: string }
> = {
  openai: {
    modelsUrl: "https://api.openai.com/v1/models",
    chatUrl: "https://api.openai.com/v1/chat/completions",
  },
  claude: {
    modelsUrl: "https://api.anthropic.com/v1/models",
    chatUrl: "https://api.anthropic.com/v1/messages",
  },
  deepseek: {
    modelsUrl: "https://api.deepseek.com/models",
    chatUrl: "https://api.deepseek.com/chat/completions",
  },
  mistral: {
    modelsUrl: "https://api.mistral.ai/v1/models",
    chatUrl: "https://api.mistral.ai/v1/chat/completions",
  },
};

const GEMINI_DISCOVERY_TTL_MS = 5 * 60_000;
let geminiDiscoveryCache: {
  fetchedAt: number;
  models: DiscoveredModel[];
  error: string | null;
} = {
  fetchedAt: 0,
  models: [],
  error: null,
};
let geminiDiscoveryInFlight: Promise<DiscoveredModel[]> | null = null;
const connectedExternalProviders = new Map<
  Exclude<DiscoveryProviderId, "gemini">,
  ConnectedExternalProviderEntry
>();
const providerPreferredModel = new Map<DiscoveryProviderId, string>();

function formatModelDisplayName(id: string, displayName?: string): string {
  const cleanDisplay = (displayName || "").trim();
  if (cleanDisplay) return cleanDisplay;
  return id
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => {
      if (/^\d+(\.\d+)?$/.test(part) || /^v\d/i.test(part)) return part;
      if (part.toLowerCase() === "gpt") return "GPT";
      if (part.toLowerCase() === "mcp") return "MCP";
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(" ");
}

function scoreGeminiModel(id: string): {
  sortScore: number;
  speed: number;
  intelligence: number;
  accent: string;
  isFast: boolean;
  recommended: boolean;
  description: string;
} {
  const low = id.toLowerCase();
  const isLite = low.includes("lite") || low.includes("mini") || low.includes("nano");
  const isFlash = low.includes("flash") || low.includes("helium");
  const isPro = low.includes("pro") || low.includes("ultra") || low.includes("hydrogen");
  const verMatch = low.match(/gemini-(\d+)(?:\.(\d+))?/);
  const major = verMatch ? Number(verMatch[1]) : 3;
  const minor = verMatch && verMatch[2] ? Number(verMatch[2]) : 0;

  let tierScore = 20;
  if (low.includes("helium")) tierScore = 55;
  else if (isFlash && !isLite) tierScore = 50;
  else if (isLite) tierScore = 44;
  else if (isPro) tierScore = 40;

  const isPreviewOrExp = low.includes("preview") || low.includes("exp");
  const sortScore = major * 1000 + minor * 100 + tierScore - (isPreviewOrExp ? 15 : 0);

  return {
    sortScore,
    speed: isLite ? 5 : isFlash ? 5 : 3,
    intelligence: isPro ? 5 : isLite ? 4 : 4,
    accent: isPro ? "#818cf8" : isLite ? "#60a5fa" : "#38bdf8",
    isFast: isLite || (isFlash && !isPro),
    recommended: tierScore >= 44,
    description: isLite
      ? "Modèle ultra-rapide et léger découvert sur l'API Gemini"
      : isPro
        ? "Raisonnement approfondi découvert sur l'API Gemini"
        : "Modèle polyvalent et rapide découvert sur l'API Gemini",
  };
}

function isUsableGeminiChatModel(id: string, supportedActions?: string[]): boolean {
  const low = id.toLowerCase();
  if (!low.startsWith("gemini")) return false;
  if (
    /embedding|aqa|imagen|veo|lyria|tts|transcribe|robotics|computer-use|audio-generation|native-audio|image-generation|live/i.test(
      low
    )
  ) {
    return false;
  }
  if (/^gemini-1\.|^gemini-2\.0|^gemini-pro(?:-vision)?$/i.test(low)) {
    return false;
  }
  if (Array.isArray(supportedActions) && supportedActions.length > 0) {
    return supportedActions.some(
      (a) => a === "generateContent" || a === "streamGenerateContent"
    );
  }
  return true;
}

async function discoverGeminiModels(forceRefresh = false): Promise<DiscoveredModel[]> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    geminiDiscoveryCache = {
      fetchedAt: Date.now(),
      models: [],
      error: "GEMINI_API_KEY absent de l'environnement serveur.",
    };
    return [];
  }

  const now = Date.now();
  const cacheTtlMs =
    geminiDiscoveryCache.models.length > 0 ? GEMINI_DISCOVERY_TTL_MS : 60_000;
  if (
    geminiDiscoveryCache.fetchedAt > 0 &&
    now - geminiDiscoveryCache.fetchedAt < (forceRefresh ? 20_000 : cacheTtlMs)
  ) {
    return geminiDiscoveryCache.models;
  }

  if (geminiDiscoveryInFlight) {
    return geminiDiscoveryInFlight;
  }

  const task = (async () => {
    try {
      const ai = getAiClient();
      const pager = await withTimeout(
        ai.models.list({ config: { pageSize: 100 } }),
        9500,
        "models.list"
      );
      const rawItems: Array<{
        id: string;
        displayName?: string;
        description?: string;
        supportedActions?: string[];
      }> = [];
      for await (const item of pager) {
        const rawName = String(item.name || "").trim();
        const id = rawName.replace(/^models\//i, "");
        if (!id) continue;
        rawItems.push({
          id,
          displayName: item.displayName,
          description: item.description,
          supportedActions: Array.isArray(item.supportedActions)
            ? item.supportedActions
            : undefined,
        });
        if (rawItems.length >= 150) break;
      }

      const deduped = new Map<string, DiscoveredModel & { _score: number }>();
      for (const item of rawItems) {
        if (!isUsableGeminiChatModel(item.id, item.supportedActions)) continue;
        if (deduped.has(item.id)) continue;
        const meta = scoreGeminiModel(item.id);
        deduped.set(item.id, {
          id: item.id,
          name: formatModelDisplayName(item.id, item.displayName),
          providerId: "gemini",
          provider: "Google",
          description:
            item.description && item.description.trim().length > 8
              ? item.description.trim().slice(0, 140)
              : meta.description,
          speed: meta.speed,
          intelligence: meta.intelligence,
          accent: meta.accent,
          inactive: false,
          recommended: meta.recommended,
          isFast: meta.isFast,
          supportedActions: item.supportedActions,
          _score: meta.sortScore,
        });
      }

      const sorted = Array.from(deduped.values())
        .sort((a, b) => b._score - a._score || a.id.localeCompare(b.id))
        .map(({ _score, ...rest }) => rest);

      geminiDiscoveryCache = {
        fetchedAt: Date.now(),
        models: sorted,
        error: sorted.length === 0 ? "Aucun modèle de discussion renvoyé par l'API Gemini." : null,
      };
      return sorted;
    } catch (err) {
      const msg = unwrapErrorMessage(err instanceof Error ? err.message : String(err));
      geminiDiscoveryCache = {
        fetchedAt: Date.now(),
        models: geminiDiscoveryCache.models,
        error: msg || "Impossible d'interroger la liste des modèles Gemini.",
      };
      return geminiDiscoveryCache.models;
    } finally {
      geminiDiscoveryInFlight = null;
    }
  })();

  geminiDiscoveryInFlight = task;
  return task;
}

function getActiveGeminiModelPool(): string[] {
  const discoveredIds = geminiDiscoveryCache.models.map((m) => m.id);
  if (discoveredIds.length > 0) return discoveredIds;
  return ["gemini-helium", "gemini-3.5-flash-lite"];
}

function getPreferredFastGeminiModel(): string {
  const pool = geminiDiscoveryCache.models;
  const lite = pool.find((m) => /lite|mini/i.test(m.id));
  if (lite) return lite.id;
  const fast = pool.find((m) => m.isFast);
  if (fast) return fast.id;
  return pool[0]?.id || "gemini-3.5-flash-lite";
}

function getPreferredPrimaryGeminiModel(): string {
  const pref = providerPreferredModel.get("gemini");
  const pool = geminiDiscoveryCache.models;
  if (pref && pool.some((m) => m.id === pref)) return pref;
  const balanced = pool.find((m) => !/lite/i.test(m.id) && m.recommended);
  if (balanced) return balanced.id;
  return pool[0]?.id || "gemini-helium";
}

function getGeminiFallbackCandidates(preferredId?: string, preferFast = false): string[] {
  const pool = getActiveGeminiModelPool();
  const primary =
    preferredId && pool.includes(preferredId)
      ? preferredId
      : preferFast
        ? getPreferredFastGeminiModel()
        : getPreferredPrimaryGeminiModel();
  const secondary = preferFast
    ? getPreferredPrimaryGeminiModel()
    : getPreferredFastGeminiModel();
  const out: string[] = [];
  for (const id of [primary, secondary, ...pool]) {
    if (id && !out.includes(id)) out.push(id);
  }
  return out.slice(0, 4);
}

function findExternalProviderForModel(modelId: string): ConnectedExternalProviderEntry | null {
  for (const entry of connectedExternalProviders.values()) {
    if (entry.models.some((m) => m.id === modelId)) {
      return entry;
    }
  }
  return null;
}

function isPrivateOrDisallowedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split(".").map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const low = ip.toLowerCase();
    if (low === "::" || low === "::1") return true;
    if (low.startsWith("fe80:") || low.startsWith("fc") || low.startsWith("fd")) return true;
    if (low.startsWith("::ffff:")) {
      return isPrivateOrDisallowedIp(low.slice(7));
    }
    return false;
  }
  return true;
}

async function assertPublicHttpsUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error("URL MCP invalide. Utilisez une URL HTTPS publique valide.");
  }
  if (parsed.protocol !== "https:") {
    throw new Error("Seules les connexions HTTPS sécurisées sont autorisées.");
  }
  if (parsed.username || parsed.password) {
    throw new Error("Les identifiants intégrés dans l'URL ne sont pas autorisés.");
  }
  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    throw new Error("Hôte local ou privé refusé pour des raisons de sécurité.");
  }
  if (net.isIP(host)) {
    if (isPrivateOrDisallowedIp(host)) {
      throw new Error("Adresse IP privée ou réservée refusée.");
    }
    return parsed;
  }
  const records = await dns.lookup(host, { all: true }).catch(() => []);
  if (records.length === 0) {
    throw new Error("Nom de domaine introuvable.");
  }
  for (const rec of records) {
    if (isPrivateOrDisallowedIp(rec.address)) {
      throw new Error("Le domaine pointe vers une adresse réseau privée non autorisée.");
    }
  }
  return parsed;
}

async function queryExternalProviderModels(
  providerId: Exclude<DiscoveryProviderId, "gemini">,
  apiKey: string,
  endpointUrl?: string
): Promise<DiscoveredModel[]> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    throw new Error("Veuillez saisir une clé API ou un jeton d'accès valide.");
  }

  if (providerId === "mcp") {
    const candidateUrl = (endpointUrl || cleanKey).trim();
    const safeUrl = await assertPublicHttpsUrl(candidateUrl);
    const resp = await fetch(safeUrl.toString(), {
      method: "GET",
      redirect: "error",
      headers: {
        Accept: "application/json, text/event-stream",
        ...(endpointUrl && cleanKey !== endpointUrl
          ? { Authorization: `Bearer ${cleanKey}` }
          : {}),
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) {
      throw new Error(`Le serveur MCP a répondu avec le statut HTTP ${resp.status}.`);
    }
    const contentType = resp.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      const payload = (await resp.json().catch(() => ({}))) as {
        models?: Array<{ id?: string; name?: string }>;
        tools?: Array<{ name?: string; description?: string }>;
      };
      const mcpModels: DiscoveredModel[] = [];
      if (Array.isArray(payload.models)) {
        for (const m of payload.models.slice(0, 20)) {
          if (!m?.id) continue;
          mcpModels.push({
            id: `mcp:${m.id}`,
            name: formatModelDisplayName(m.id, m.name),
            providerId: "mcp",
            provider: "MCP",
            description: "Modèle découvert via votre serveur MCP",
            speed: 4,
            intelligence: 4,
            accent: PROVIDER_META.mcp.accent,
            inactive: false,
          });
        }
      }
      if (mcpModels.length > 0) return mcpModels;
    }
    return [
      {
        id: `mcp-endpoint`,
        name: `MCP · ${safeUrl.hostname}`,
        providerId: "mcp",
        provider: "MCP",
        description: `Connecteur MCP vérifié sur ${safeUrl.hostname}`,
        speed: 4,
        intelligence: 4,
        accent: PROVIDER_META.mcp.accent,
        inactive: false,
      },
    ];
  }

  const endpoint = EXTERNAL_PROVIDER_ENDPOINTS[providerId];
  const headers: Record<string, string> =
    providerId === "claude"
      ? {
          "x-api-key": cleanKey,
          "anthropic-version": "2023-06-01",
          Accept: "application/json",
        }
      : {
          Authorization: `Bearer ${cleanKey}`,
          Accept: "application/json",
        };

  const resp = await fetch(endpoint.modelsUrl, {
    method: "GET",
    redirect: "error",
    headers,
    signal: AbortSignal.timeout(9000),
  });

  if (resp.status === 401 || resp.status === 403) {
    throw new Error(
      `Clé API ${PROVIDER_META[providerId].name} refusée (${resp.status}). Vérifiez votre clé.`
    );
  }
  if (!resp.ok) {
    throw new Error(
      `Erreur lors de l'interrogation de l'API ${PROVIDER_META[providerId].name} (HTTP ${resp.status}).`
    );
  }

  const json = (await resp.json()) as {
    data?: Array<{
      id?: string;
      display_name?: string;
      name?: string;
      description?: string;
      capabilities?: { completion_chat?: boolean };
    }>;
  };
  const items = Array.isArray(json.data) ? json.data : [];
  const meta = PROVIDER_META[providerId];
  const out = new Map<string, DiscoveredModel>();

  for (const item of items) {
    const id = String(item.id || "").trim();
    if (!id) continue;
    if (
      /embedding|whisper|tts|dall-e|moderation|babbage|davinci|omni-moderation|sora|gpt-image|ocr|realtime-transcribe/i.test(
        id
      )
    ) {
      continue;
    }
    if (
      providerId === "mistral" &&
      item.capabilities &&
      item.capabilities.completion_chat === false
    ) {
      continue;
    }
    if (out.has(id)) continue;
    const low = id.toLowerCase();
    const isFast = /mini|haiku|small|flash|fast|turbo|3\.5/i.test(low);
    const isHeavy = /opus|large|pro|reasoner|r1|o1|o3|o4|sonnet/i.test(low);
    out.set(id, {
      id,
      name: formatModelDisplayName(id, item.display_name || item.name),
      providerId,
      provider: meta.label,
      description:
        item.description && item.description.trim().length > 6
          ? item.description.trim().slice(0, 140)
          : `Modèle actif découvert via l'API ${meta.label}`,
      speed: isFast ? 5 : isHeavy ? 3 : 4,
      intelligence: isHeavy ? 5 : isFast ? 4 : 4,
      accent: meta.accent,
      inactive: false,
      isFast,
    });
    if (out.size >= 40) break;
  }

  const list = Array.from(out.values());
  if (list.length === 0) {
    throw new Error(
      `Connexion réussie, mais aucun modèle de discussion compatible n'a été trouvé sur ${meta.name}.`
    );
  }
  return list;
}

function buildUnifiedModelsPayload() {
  const geminiConnected =
    Boolean(process.env.GEMINI_API_KEY?.trim()) &&
    geminiDiscoveryCache.models.length > 0;
  const geminiModels = geminiDiscoveryCache.models;
  const defaultGemini = getPreferredPrimaryGeminiModel();
  const fastGemini = getPreferredFastGeminiModel();

  const providerOrder: DiscoveryProviderId[] = [
    "gemini",
    "claude",
    "openai",
    "deepseek",
    "mistral",
    "mcp",
  ];

  const providers: ProviderPublicStatus[] = providerOrder.map((pid) => {
    const meta = PROVIDER_META[pid];
    if (pid === "gemini") {
      const pref = providerPreferredModel.get("gemini");
      const preferredModel =
        pref && geminiModels.some((m) => m.id === pref)
          ? pref
          : defaultGemini;
      return {
        id: "gemini",
        name: meta.name,
        subtitle: meta.subtitle,
        connected: geminiConnected,
        source: "env",
        preferredModel,
        models: geminiModels,
        error: geminiDiscoveryCache.error,
        lastCheckedAt: geminiDiscoveryCache.fetchedAt || null,
      };
    }

    const conn = connectedExternalProviders.get(pid);
    return {
      id: pid,
      name: meta.name,
      subtitle: meta.subtitle,
      connected: Boolean(conn),
      source: "user",
      preferredModel: conn?.preferredModel || conn?.models[0]?.id || "",
      models: conn?.models || [],
      error: null,
      lastCheckedAt: conn?.lastCheckedAt || null,
    };
  });

  const allModels: DiscoveredModel[] = [
    ...geminiModels,
    ...Array.from(connectedExternalProviders.values()).flatMap((c) => c.models),
  ];

  const defaultModelId =
    allModels.find((m) => m.id === defaultGemini)?.id ||
    allModels[0]?.id ||
    defaultGemini;

  const fastModelId =
    allModels.find((m) => m.id === fastGemini)?.id ||
    allModels.find((m) => m.isFast)?.id ||
    defaultModelId;

  return {
    ok: true,
    updatedAt: Date.now(),
    geminiConnected,
    defaultModelId,
    fastModelId,
    providers,
    models: allModels,
  };
}

async function streamExternalProviderChat(params: {
  entry: ConnectedExternalProviderEntry;
  modelId: string;
  systemInstruction: string;
  history: Array<{ role: "user" | "assistant"; text: string }>;
  prompt: string;
  res: Response;
  sendSse: (res: Response, event: string, data: unknown) => void;
}) {
  const { entry, modelId, systemInstruction, history, prompt, res, sendSse } = params;
  if (entry.providerId === "mcp") {
    throw new Error("Utilisez un fournisseur conversationnel (Gemini, OpenAI, Claude, Mistral, DeepSeek) pour le chat.");
  }
  const endpoint = EXTERNAL_PROVIDER_ENDPOINTS[entry.providerId];
  const cleanHistory = (Array.isArray(history) ? history : [])
    .filter((h) => h && typeof h.text === "string" && h.text.trim())
    .slice(-16)
    .map((h) => ({
      role: h.role === "assistant" ? ("assistant" as const) : ("user" as const),
      content: h.text,
    }));

  sendSse(res, "status", { state: "thinking" });

  if (entry.providerId === "claude") {
    const resp = await fetch(endpoint.chatUrl, {
      method: "POST",
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": entry.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: modelId,
        max_tokens: 4096,
        stream: true,
        system: systemInstruction,
        messages: [...cleanHistory, { role: "user", content: prompt }],
      }),
      signal: AbortSignal.timeout(45_000),
    });

    if (!resp.ok || !resp.body) {
      const errTxt = await resp.text().catch(() => "");
      throw new Error(unwrapErrorMessage(errTxt) || `Erreur Anthropic (${resp.status}).`);
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let writing = false;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const raw = line.slice(5).trim();
        if (!raw || raw === "[DONE]") continue;
        try {
          const parsed = JSON.parse(raw) as {
            type?: string;
            delta?: { type?: string; text?: string };
          };
          if (parsed.type === "content_block_delta" && parsed.delta?.text) {
            if (!writing) {
              writing = true;
              sendSse(res, "status", { state: "writing" });
            }
            sendSse(res, "chunk", { text: parsed.delta.text, isThought: false });
          }
        } catch {
          // ignore partial SSE json
        }
      }
    }
    return;
  }

  // OpenAI, DeepSeek, Mistral OpenAI-compatible SSE stream
  const resp = await fetch(endpoint.chatUrl, {
    method: "POST",
    redirect: "error",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${entry.apiKey}`,
    },
    body: JSON.stringify({
      model: modelId,
      stream: true,
      messages: [
        { role: "system", content: systemInstruction },
        ...cleanHistory,
        { role: "user", content: prompt },
      ],
    }),
    signal: AbortSignal.timeout(45_000),
  });

  if (!resp.ok || !resp.body) {
    const errTxt = await resp.text().catch(() => "");
    throw new Error(
      unwrapErrorMessage(errTxt) || `Erreur ${PROVIDER_META[entry.providerId].name} (${resp.status}).`
    );
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let writing = false;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const raw = line.slice(5).trim();
      if (!raw || raw === "[DONE]") continue;
      try {
        const parsed = JSON.parse(raw) as {
          choices?: Array<{ delta?: { content?: string } }>;
        };
        const delta = parsed.choices?.[0]?.delta?.content;
        if (typeof delta === "string" && delta.length > 0) {
          if (!writing) {
            writing = true;
            sendSse(res, "status", { state: "writing" });
          }
          sendSse(res, "chunk", { text: delta, isThought: false });
        }
      } catch {
        // ignore partial SSE json
      }
    }
  }
}

function unwrapErrorMessage(raw: string): string {
  let text = raw.trim();
  for (let i = 0; i < 3; i++) {
    if (!text.startsWith("{")) break;
    try {
      const parsed = JSON.parse(text) as { error?: unknown; message?: unknown };
      if (typeof parsed.message === "string" && parsed.message.trim()) {
        text = parsed.message.trim();
        continue;
      }
      if (typeof parsed.error === "string" && parsed.error.trim()) {
        text = parsed.error.trim();
        continue;
      }
      if (
        parsed.error &&
        typeof parsed.error === "object" &&
        typeof (parsed.error as { message?: unknown }).message === "string"
      ) {
        text = String((parsed.error as { message: string }).message).trim();
        continue;
      }
      break;
    } catch {
      break;
    }
  }
  return text;
}

function isHardQuotaError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  return (
    lower.includes("429") ||
    lower.includes("resource_exhausted") ||
    lower.includes("quota") ||
    lower.includes("rate limit") ||
    lower.includes("too many requests") ||
    lower.includes("requests per day")
  );
}

function isRetryableModelError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  return (
    lower.includes("503") ||
    lower.includes("unavailable") ||
    lower.includes("high demand") ||
    lower.includes("overloaded") ||
    lower.includes("404") ||
    lower.includes("not_found") ||
    lower.includes("timeout") ||
    lower.includes("aborted") ||
    lower.includes("thinking level")
  );
}

// Global + per-model upstream Gemini pacer + rolling RPM ceiling + cooldown circuit breakers
const modelQueueTails = new Map<string, Promise<void>>();
const lastModelCallAt = new Map<string, number>();
let globalUpstreamQueueTail: Promise<void> = Promise.resolve();
let lastGlobalUpstreamCallAt = 0;
const globalUpstreamTimestamps: number[] = [];
let upstreamCooldownUntil = 0;
const modelCooldownUntil = new Map<string, number>();
const UPSTREAM_MIN_GAP_MS = 900;
const GLOBAL_UPSTREAM_MIN_GAP_MS = 450;
const GLOBAL_UPSTREAM_MAX_PER_MIN = 18;

function supportsMinimalThinking(modelId: string): boolean {
  const low = modelId.toLowerCase();
  if (/gemini-4-(?:neon|hydrogen|argon|carbon)|-pro|ultra/i.test(low)) {
    return false;
  }
  return /lite|mini|flash|helium/i.test(low);
}

function pickThinkingLevelEnum(
  modelId: string,
  desired: "minimal" | "low" | "medium" | "high"
): ThinkingLevel {
  if (desired === "minimal") {
    return supportsMinimalThinking(modelId)
      ? ThinkingLevel.MINIMAL
      : ThinkingLevel.LOW;
  }
  if (desired === "low") return ThinkingLevel.LOW;
  if (desired === "medium") return ThinkingLevel.MEDIUM;
  return ThinkingLevel.HIGH;
}

function pickThinkingLevelString(
  modelId: string,
  desired: "minimal" | "low" | "medium" | "high"
): "minimal" | "low" | "medium" | "high" {
  if (desired === "minimal" && !supportsMinimalThinking(modelId)) {
    return "low";
  }
  return desired;
}

function stripNestedMathDelimitersServer(inner: string): string {
  return inner
    .replace(/\$\$([\s\S]*?)\$\$/g, "$1")
    .replace(/\$([^$\n]+?)\$/g, "$1")
    .replace(/\\\(([\s\S]*?)\\\)/g, "$1")
    .replace(/\\\[([\s\S]*?)\\\]/g, "$1")
    .trim();
}

function repairLatexDelimitersServer(input: string): string {
  if (!input) return input;
  let text = input
    // Unwrap \text{<mark ...>...</mark>} or \mathrm{<mark ...>...</mark>} leaked outside/inside math
    .replace(
      /\\(?:text|mathrm)\{\s*(<mark(?:\s+[^>]*)?>[\s\S]*?<\/mark>)\s*\}/gi,
      (_m, markHtml: string) => markHtml
    )
    // Remove accidental math delimiters inside <mark>...</mark> when nested inside commands or malformed
    .replace(
      /<mark(\s+[^>]*)?>\s*\$([^$\n]+)\$\s*<\/mark>/gi,
      '<mark$1>$$$2$$</mark>'
    );

  // Clean nested $, $$, \(...\) inside wrapper commands like \boxed{$C_A \times V_A = C_B \times V_E$}
  const wrapCmdRe =
    /(\\(?:boxed|fbox|underline|overline|cancel|text|mathrm|mathbf|boldsymbol|vec|overrightarrow|sqrt)\{)((?:[^{}]|\{[^{}]*\})*)\}/g;

  // Walk segments outside/inside $...$ and $$...$$ so wrappers outside math get $...$, while wrappers inside math stay clean
  const splitTokens = text.split(/(\$\$[\s\S]*?\$\$|\$[^$\n]+?\$)/g);
  for (let i = 0; i < splitTokens.length; i++) {
    const tok = splitTokens[i];
    if (!tok) continue;
    if (tok.startsWith("$$") || (tok.startsWith("$") && tok.endsWith("$"))) {
      // Inside math mode: strip any leftover $ / \( / \[ inside commands or <mark>
      splitTokens[i] = tok
        .replace(wrapCmdRe, (_m, cmdOpen: string, inner: string) => {
          return `${cmdOpen}${stripNestedMathDelimitersServer(inner)}}`;
        })
        .replace(/<mark(?:\s+[^>]*)?>([\s\S]*?)<\/mark>/gi, (_m, inner: string) =>
          stripNestedMathDelimitersServer(inner)
        );
    } else {
      // Outside math mode: fix \boxed{$...$} -> $\boxed{...}$ and bare \boxed{...} -> $\boxed{...}$
      splitTokens[i] = tok.replace(
        /\\(boxed|fbox|underline|overline|cancel|vec|overrightarrow|sqrt)\{((?:[^{}]|\{[^{}]*\})*)\}/g,
        (full, cmd: string, inner: string) => {
          const hadInnerDelims =
            /\$|\\[()[\]]/.test(inner);
          const cleaned = stripNestedMathDelimitersServer(inner);
          const isMathContent =
            hadInnerDelims ||
            cmd === "boxed" ||
            cmd === "fbox" ||
            cmd === "vec" ||
            cmd === "overrightarrow" ||
            cmd === "sqrt" ||
            /[=×÷±≤≥≠≈^_\\]/.test(cleaned);
          if (!isMathContent) return full;
          return `$\\${cmd}{${cleaned}}$`;
        }
      );
      // Also clean \text{$...$} or \mathrm{$...$} outside math
      splitTokens[i] = splitTokens[i].replace(
        /\\(text|mathrm|mathbf|boldsymbol)\{((?:[^{}]|\{[^{}]*\})*)\}/g,
        (full, cmd: string, inner: string) => {
          if (!/\$|\\[()[\]]/.test(inner)) return full;
          return `$\\${cmd}{${stripNestedMathDelimitersServer(inner)}}$`;
        }
      );
    }
  }
  text = splitTokens.join("");

  // Final sweep in case \boxed{$...$} spanned across a naive $ boundary before splitting
  text = text.replace(
    /\\(boxed|fbox|underline|overline|cancel|text|mathrm|mathbf|boldsymbol|vec|overrightarrow|sqrt)\{\s*\$\s*([^$\n{}]+?)\s*\$\s*\}/g,
    (_m, cmd: string, inner: string) => `$\\${cmd}{${inner.trim()}}$`
  );

  return text;
}

function normalizeStemTranscriptionServer(input: string, isMarkdown = false): string {
  if (!input) return input;
  let out = input
    .replace(/\boxydo[-\s]+r[ée]duction\b/gi, "oxydoréduction")
    .replace(/\bstoechiom[ée]tri(e|que|ques)\b/gi, "stœchiométri$1")
    .replace(/\bconductimetri(e|que)\b/gi, "conductimétri$1")
    .replace(/\bpH[-\s]?m[eè]tri(e|que)\b/gi, "pH-métri$1")
    .replace(/\b(?:P|p)\s*H\b/g, "pH")
    .replace(/\b(?:P|p)\s*Ka\b/g, "pKa")
    .replace(/\b(?:P|p)\s*Kb\b/g, "pKb")
    .replace(/\b(?:P|p)\s*Ke\b/g, "pKe")
    .replace(/(\d)\s*°\s*[cC]\b/g, "$1 °C")
    .replace(/\bmol\s*\/\s*[lL]\b/g, "mol/L")
    .replace(/\bg\s*\/\s*(?:mol|L)\b/g, (m) => (m.toLowerCase().includes("mol") ? "g/mol" : "g/L"))
    .replace(/\bkJ\s*\/\s*mol\b/gi, "kJ/mol")
    .replace(/\bm\s*\/\s*s\b/g, "m/s");

  if (isMarkdown || /[$\\]|<mark/i.test(out)) {
    out = repairLatexDelimitersServer(out);
  }
  return out;
}

function parseRetrySecondsFromErr(err: unknown): number {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  const m = msg.match(/retry in\s*(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?/i);
  if (m && (m[1] || m[2] || m[3])) {
    const total = Math.ceil(Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0));
    if (total > 0) return Math.min(total, 60);
  }
  if (/requests per day/i.test(msg)) return 90;
  return 12;
}

function getModelCooldownRemainingSec(model: string): number {
  if (!model) return 0;
  const rem = (modelCooldownUntil.get(model) ?? 0) - Date.now();
  return rem > 0 ? Math.max(1, Math.ceil(rem / 1000)) : 0;
}

function noteModelRateLimit(model: string, err: unknown): number {
  const sec = parseRetrySecondsFromErr(err);
  const until = Date.now() + sec * 1000;
  if (model) {
    const prevModel = modelCooldownUntil.get(model) ?? 0;
    if (until > prevModel) modelCooldownUntil.set(model, until);
  }
  return sec;
}

function areChatModelsAllInCooldown(): number {
  const pool = getActiveGeminiModelPool();
  const cooldowns = pool.map((id) => getModelCooldownRemainingSec(id));
  return cooldowns.length > 0 && cooldowns.every((c) => c > 0)
    ? Math.min(...cooldowns)
    : 0;
}

function noteUpstreamRateLimit(err: unknown, model?: string): number {
  const sec = parseRetrySecondsFromErr(err);
  if (model) {
    noteModelRateLimit(model, err);
  }
  // Only trip global cooldown when ALL chat models are simultaneously exhausted
  const allRem = areChatModelsAllInCooldown();
  if (allRem > 0 || !model) {
    const cappedGlobalSec = Math.min(allRem || sec, 35);
    const until = Date.now() + cappedGlobalSec * 1000;
    if (until > upstreamCooldownUntil) upstreamCooldownUntil = until;
    return cappedGlobalSec;
  }
  return sec;
}

function getUpstreamCooldownRemainingSec(): number {
  const rem = upstreamCooldownUntil - Date.now();
  return rem > 0 ? Math.max(1, Math.ceil(rem / 1000)) : 0;
}

async function sleepMs(ms: number): Promise<void> {
  if (ms <= 0) return;
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function paceUpstreamGeminiCall(model?: string): Promise<void> {
  const key = model || "__default__";
  const globalRem = getUpstreamCooldownRemainingSec();
  if (globalRem > 0) {
    throw new Error(`RESOURCE_EXHAUSTED (429): Pause globale de protection active. Retry in ${globalRem}s.`);
  }
  if (model) {
    const modelCooldown = getModelCooldownRemainingSec(model);
    if (modelCooldown > 0) {
      throw new Error(`RESOURCE_EXHAUSTED (429): Pré-protection modèle (${model}). Retry in ${modelCooldown}s.`);
    }
  }

  // Enforce rolling global upstream RPM cap before firing
  const nowCheck = Date.now();
  while (
    globalUpstreamTimestamps.length > 0 &&
    nowCheck - globalUpstreamTimestamps[0] >= 60_000
  ) {
    globalUpstreamTimestamps.shift();
  }
  if (globalUpstreamTimestamps.length >= GLOBAL_UPSTREAM_MAX_PER_MIN) {
    const retrySec = Math.max(
      1,
      Math.ceil((globalUpstreamTimestamps[0] + 60_000 - nowCheck) / 1000)
    );
    throw new Error(`RESOURCE_EXHAUSTED (429): Limite globale upstream atteinte (${GLOBAL_UPSTREAM_MAX_PER_MIN}/min). Retry in ${retrySec}s.`);
  }

  // Serialize global gap across all Gemini endpoints so chat/TTS/transcribe/OCR never burst together
  const prevGlobal = globalUpstreamQueueTail;
  let releaseGlobal!: () => void;
  const mineGlobal = new Promise<void>((resolve) => {
    releaseGlobal = resolve;
  });
  globalUpstreamQueueTail = prevGlobal.then(() => mineGlobal, () => mineGlobal);
  try {
    await prevGlobal.catch(() => undefined);
    const gWait = GLOBAL_UPSTREAM_MIN_GAP_MS - (Date.now() - lastGlobalUpstreamCallAt);
    if (gWait > 0) {
      await sleepMs(gWait);
    }
    lastGlobalUpstreamCallAt = Date.now();
  } finally {
    releaseGlobal();
  }

  // Serialize per-model gap
  const prev = modelQueueTails.get(key) ?? Promise.resolve();
  let release!: () => void;
  const mine = new Promise<void>((resolve) => {
    release = resolve;
  });
  modelQueueTails.set(key, prev.then(() => mine, () => mine));
  try {
    await prev.catch(() => undefined);
    const prevAt = lastModelCallAt.get(key) ?? 0;
    const gapWait = UPSTREAM_MIN_GAP_MS - (Date.now() - prevAt);
    if (gapWait > 0) {
      await sleepMs(gapWait);
    }
    const callTs = Date.now();
    lastModelCallAt.set(key, callTs);
    globalUpstreamTimestamps.push(callTs);
  } finally {
    release();
    if (modelQueueTails.get(key) === mine) {
      modelQueueTails.delete(key);
    }
  }
}

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const unwrapped = unwrapErrorMessage(raw);
  const lower = raw.toLowerCase();
  if (
    lower.includes("api_key_invalid") ||
    lower.includes("permission_denied") ||
    lower.includes("403") ||
    lower.includes("401")
  ) {
    return {
      status: 403,
      message:
        "Clé API invalide ou accès refusé. Vérifiez votre clé dans Settings > Secrets.",
    };
  }
  if (lower.includes("resource_exhausted") || lower.includes("429")) {
    return {
      status: 429,
      message:
        "Limite de requêtes temporairement atteinte (429). Patientez quelques secondes puis réessayez.",
    };
  }
  if (
    lower.includes("unavailable") ||
    lower.includes("503") ||
    lower.includes("high demand") ||
    lower.includes("overloaded")
  ) {
    return {
      status: 503,
      message:
        "Le service IA est momentanément très sollicité. Réessayez dans quelques secondes.",
    };
  }
  if (lower.includes("timeout") || lower.includes("aborted")) {
    return {
      status: 504,
      message: "La réponse de l'IA a pris trop de temps. Réessayez.",
    };
  }
  if (lower.includes("not_found") || lower.includes("404")) {
    return {
      status: 404,
      message: "Modèle introuvable ou non supporté.",
    };
  }
  return {
    status: 500,
    message: unwrapped || "Erreur lors de l'appel à Gemini.",
  };
}

function parseJsonObject<T = Record<string, unknown>>(raw: string): T {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error("Réponse JSON vide reçue du modèle.");
  }
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced && fenced[1]) {
      return JSON.parse(fenced[1].trim()) as T;
    }
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1)) as T;
    }
    throw new Error("Impossible d'analyser la réponse structurée du modèle.");
  }
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`Timeout after ${ms}ms (${label})`)),
          ms
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function runStructuredJsonInteraction<T = Record<string, unknown>>(options: {
  prompt: string;
  systemInstruction?: string;
  schema: Record<string, unknown>;
  thinkingLevel?: "minimal" | "low" | "medium" | "high";
  primaryModel?: string;
}): Promise<T> {
  const ai = getAiClient();
  const fallbackPool = getGeminiFallbackCandidates(options.primaryModel, false);
  const candidates: Array<{ model: string; level: "minimal" | "low" | "medium" | "high" }> = fallbackPool
    .slice(0, 2)
    .map((model, idx) => ({
      model,
      level: idx === 0 ? options.thinkingLevel ?? "low" : "minimal",
    }));
  const uniqueCandidates = candidates.filter(
    (c, idx, arr) => arr.findIndex((other) => other.model === c.model) === idx
  );

  let lastErr: unknown = null;
  for (let i = 0; i < uniqueCandidates.length; i++) {
    const candidate = uniqueCandidates[i];
    if (getModelCooldownRemainingSec(candidate.model) > 0) {
      lastErr = new Error(
        `RESOURCE_EXHAUSTED (429): Modèle ${candidate.model} en pause. Retry in ${getModelCooldownRemainingSec(candidate.model)}s.`
      );
      continue;
    }
    try {
      await paceUpstreamGeminiCall(candidate.model);
      const interaction = await withTimeout(
        ai.interactions.create(
          {
            model: candidate.model,
            ...(options.systemInstruction
              ? { system_instruction: options.systemInstruction }
              : {}),
            input: options.prompt,
            generation_config: {
              thinking_level: candidate.level,
            },
            response_format: {
              type: "text",
              mime_type: "application/json",
              schema: options.schema,
            },
            store: false,
          } as never,
          { retries: { strategy: "none" }, timeout_ms: 34_000 } as never
        ),
        35000,
        candidate.model
      );
      const rawText = (interaction.output_text ?? "").trim();
      return parseJsonObject<T>(rawText);
    } catch (err) {
      lastErr = err;
      if (isHardQuotaError(err)) {
        noteModelRateLimit(candidate.model, err);
        if (i + 1 < uniqueCandidates.length) {
          await sleepMs(200);
          continue;
        }
        noteUpstreamRateLimit(err, candidate.model);
        throw err;
      }
      if (!isRetryableModelError(err)) {
        const msg = err instanceof Error ? err.message : String(err);
        if (!msg.toLowerCase().includes("json")) {
          throw err;
        }
      }
      if (i + 1 < uniqueCandidates.length) {
        await sleepMs(350);
      }
    }
  }
  throw lastErr ?? new Error("Aucun modèle IA disponible pour cette génération.");
}

function getServerMethodologyDirective(
  subject?: string,
  _academicTier?: string,
  pedagogicalIntent?: string
): string {
  const s = (subject || "").toLowerCase();
  const intent = (pedagogicalIntent || "all").toLowerCase();

  const clarityRule =
    "CLARTÉ & RIGUEUR PROGRESSIVE : privilégie une progression limpide de l'intuition vers la formalisation, explique chaque étape de raisonnement sans rien sauter, précise les unités SI, les notations et les conditions d'application.";

  let disciplineRule =
    "MÉTHODOLOGIE TRANSVERSALE : structure en Définition & cadre → Mécanisme pas à pas → Schéma ou analogie → Exemple résolu → Vigilance critique.";
  if (/phys|chim|mécaniq|optiq|électr|thermo|quant|atom|moléc|réact|titrage/.test(s)) {
    disciplineRule =
      "MÉTHODOLOGIE PHYSIQUE-CHIMIE (Triple lecture) : relie obligatoirement (1) Macroscopique (observation, montage, grandeurs), (2) Microscopique (atomes, électrons, vecteurs, liaisons) et (3) Symbolique (équations équilibrées, unités SI, analyse dimensionnelle).";
  } else if (/math|algèb|analy|géom|prob|stat|intégr|dériv|matrice|suite/.test(s)) {
    disciplineRule =
      "MÉTHODOLOGIE MATHÉMATIQUES : Hypothèses & quantificateurs explicites → Idée directrice → Démonstration ou calcul détaillé → Contre-exemple ou cas limite.";
  } else if (/svt|bio|méd|génét|cellul|anat|physio|écol|immun|neuro/.test(s)) {
    disciplineRule =
      "MÉTHODOLOGIE BIOLOGIE / SVT : Organisation structurale → Mécanisme cellulaire/physiologique étape par étape → Régulation & bilan énergétique/clinique.";
  } else if (/philo|litt|fran|dissert|commentaire|rhétor/.test(s)) {
    disciplineRule =
      "MÉTHODOLOGIE PHILOSOPHIE & LETTRES : Problématisation et tension conceptuelle → Définitions distinctives → Thèse, objection rigoureuse et exemple analysé.";
  } else if (/hist|géo|éco|ses|socio|géopol|hggsp|monnaie/.test(s)) {
    disciplineRule =
      "MÉTHODOLOGIE HISTOIRE-GÉO & ÉCONOMIE : Analyse multi-scalaire → Jeu d'acteurs et causalités hiérarchisées → Limites du modèle et nuance.";
  } else if (/droit|jurid|constit|pénal|civil/.test(s)) {
    disciplineRule =
      "MÉTHODOLOGIE DROIT : Syllogisme juridique IRAC (Qualification des faits → Règle de droit & jurisprudence → Application stricte → Solution).";
  } else if (/info|nsi|algo|code|python|prog|sql/.test(s)) {
    disciplineRule =
      "MÉTHODOLOGIE INFORMATIQUE : Spécification (pré/postconditions) → Invariant / récurrence prouvant la correction → Complexité temporelle/spatiale O(...) et cas limites.";
  } else if (/angl|espag|allem|ital|lang|lv1|lv2/.test(s)) {
    disciplineRule =
      "MÉTHODOLOGIE LANGUES : Pragmatique et registre de langue → Grammaire contrastive avec le français → Nuances idiomatiques et faux-amis.";
  }

  let intentRule = "";
  if (intent === "method") {
    intentRule =
      "MÉTHODE D'EXERCICE : indique comment reconnaître le type d'exercice, les étapes numérotées de résolution et comment vérifier le résultat (ordres de grandeur, cas simple).";
  } else if (intent === "critique") {
    intentRule =
      "REGARD CRITIQUE & VÉRIFICATION : mets en lumière les hypothèses cachées, le domaine de validité, les cas limites, contre-exemples et erreurs classiques à déjouer.";
  } else if (intent === "deep") {
    intentRule =
      "COMPRENDRE À FOND & REGARD CRITIQUE : privilégie l'intuition profonde et le mécanisme interne élément par élément avec une analogie concrète, puis signale les hypothèses implicites, cas limites ou contre-exemples.";
  } else {
    intentRule =
      "SYNTHÈSE COMPLÈTE (COMPRENDRE, MÉTHODE & CRITIQUE) : allie (1) l'intuition et le mécanisme pas à pas, (2) la méthode concrète de résolution et de vérification, et (3) le regard critique sur les hypothèses cachées, cas limites et pièges classiques.";
  }

  return [clarityRule, disciplineRule, intentRule].join("\n");
}

async function generateQuizDeckServerSide(params: {
  subject: string;
  chapter?: string;
  difficulty?: string;
  academicTier?: string;
  count?: number;
  sourceText?: string;
  selectedTypes?: string[];
  mixMode?: "varied" | "focused";
  instructions?: string;
}) {
  const subject = (params.subject || "Général").trim();
  const chapter = (params.chapter || "").trim();
  const rawDiff = (params.difficulty || "Intermédiaire").trim();
  const difficulty =
    rawDiff === "Fondamental" || rawDiff === "Avancé"
      ? rawDiff
      : rawDiff === "Élite"
        ? "Avancé"
        : "Intermédiaire";
  const targetCount = Math.min(Math.max(Number(params.count) || 8, 3), 15);
  const allowedTypes =
    Array.isArray(params.selectedTypes) && params.selectedTypes.length > 0
      ? params.selectedTypes.slice(0, 8)
      : [
          "qa",
          "qcm",
          "true_false",
          "cloze",
          "ordering",
          "matching",
          "code_formula",
          "advanced_study",
        ];
  const mixMode = params.mixMode === "focused" ? "focused" : "varied";
  const cleanTopic = [params.sourceText?.trim(), params.instructions?.trim(), chapter]
    .filter(Boolean)
    .join("\n\n") || subject;

  const prompt = [
    `Matière : ${subject}`,
    chapter ? `Chapitre : ${chapter}` : "",
    `Difficulté : ${difficulty}`,
    getServerMethodologyDirective(subject, undefined, "all"),
    `Nombre exact de questions : ${targetCount}`,
    `Formats autorisés (${mixMode === "focused" ? "privilégier le 1er format" : "alterner les formats"}) : ${allowedTypes.join(", ")}`,
    params.instructions?.trim() ? `Consignes de l'élève : ${params.instructions.trim()}` : "",
    `Règles strictes de qualité pédagogique (Comprendre à fond, Méthode d'exercice & Critique) :
- Progression cognitive : mêle vérification des fondamentaux, compréhension fine, application concrète et esprit critique (pourquoi / contre-exemple / limite).
- Distracteurs réalistes : pour les QCM, propose des choix trompeurs inspirés d'erreurs réelles d'élèves (jamais absurdes).
- Champs diagnostiques OBLIGATOIRES sur CHAQUE question :
  * "explanation" (Onglet « Comprendre à fond ») : explique l'intuition profonde et le mécanisme interne étape par étape (pourquoi la réponse est vraie, sans rien sauter).
  * "methodNote" (Onglet « Méthode d'exercice ») : en 2 à 3 phrases claires, explique comment reconnaître ce type de question, les étapes numérotées pour le résoudre à coup sûr et comment vérifier le résultat (signe, unité, cas simple).
  * "trap" (Onglet « Piège & Vérification ») : précise l'hypothèse cachée, le domaine de validité, le cas limite ou contre-exemple et le piège classique à déjouer.
  * "hint" : indice méthodologique progressif (1 phrase courte donnant le réflexe de démarrage sans révéler la réponse).
  * "errorCategory" : étiquette courte de compétence ciblée (ex : "Calcul & signes", "Hypothèse / Domaine", "Confusion conceptuelle", "Unités & ordres de grandeur", "Méthode d'analyse").
- "qa" : question ouverte courte dans "prompt", réponse attendue concise dans "correctAnswer", justification dans "explanation".
- "qcm" : question dans "prompt", 4 choix plausibles dans "options", indice (0..3) dans "correctIndex", chaîne exacte choisie dans "correctAnswer", explication dans "explanation".
- "true_false" : affirmation précise dans "prompt", options ["Vrai", "Faux"], booléen "isTrue", "correctAnswer" égal à "Vrai" ou "Faux", justification dans "explanation".
- "cloze" : phrase complète dans "prompt" contenant 1 ou 2 termes clés masqués entre doubles accolades {{mot}}, liste des mots dans "correctAnswer", explication dans "explanation".
- "ordering" : consigne dans "prompt", 3 à 5 étapes dans le bon ordre dans "orderItems", résumé dans "correctAnswer", explication dans "explanation".
- "matching" : consigne dans "prompt", 3 à 4 paires { left, right } dans "pairs", résumé dans "correctAnswer", explication dans "explanation".
- "code_formula" : question dans "prompt", formule LaTeX ou bloc de code dans "codeOrFormula", langage dans "codeLanguage", résultat attendu dans "correctAnswer", explication dans "explanation".
- "advanced_study" : problème ou question d'examen dans "prompt", "hint", "trap", réponse attendue dans "correctAnswer", explication dans "explanation".
- Annotations visuelles : dans "explanation", "hint" et "trap", mets en avant les notions ou résultats clés avec des balises inline ciblées \`<mark type="highlight">...</mark>\`, \`<mark type="underline">...</mark>\`, \`<mark type="circle">...</mark>\`, \`<mark type="box">...</mark>\` et \`<mark type="strike">...</mark>\` (ex : erreur à éviter).`,
    `Thème / Contenu source :\n${cleanTopic.slice(0, 8000)}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const parsed = await runStructuredJsonInteraction<Record<string, unknown>>({
    prompt,
    systemInstruction:
      "Tu es un concepteur pédagogique et expert NLP en évaluation. Tu crées des quiz ciblés, nuancés et progressifs en français (compréhension, application, esprit critique, erreurs classiques), avec correction claire et marqueurs <mark type=\"...\"> ciblés.",
    thinkingLevel: "low",
    schema: {
      type: "object",
      properties: {
        title: { type: "string" },
        subject: { type: "string" },
        chapter: { type: "string" },
        difficulty: { type: "string" },
        questions: {
          type: "array",
          items: {
            type: "object",
            properties: {
              type: { type: "string" },
              prompt: { type: "string" },
              options: {
                type: "array",
                items: { type: "string" },
              },
              correctIndex: { type: "integer" },
              isTrue: { type: "boolean" },
              orderItems: {
                type: "array",
                items: { type: "string" },
              },
              pairs: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    left: { type: "string" },
                    right: { type: "string" },
                  },
                },
              },
              codeOrFormula: { type: "string" },
              codeLanguage: { type: "string" },
              hint: { type: "string" },
              trap: { type: "string" },
              errorCategory: { type: "string" },
              methodNote: { type: "string" },
              correctAnswer: { type: "string" },
              explanation: { type: "string" },
            },
            required: ["type", "prompt", "correctAnswer", "explanation", "hint", "trap"],
          },
        },
      },
      required: ["title", "subject", "questions"],
    },
  });

  const qs = Array.isArray(parsed.questions) ? parsed.questions : [];
  let totalSeconds = 0;
  for (const q of qs) {
    const item = (q ?? {}) as { type?: string; prompt?: string };
    const p = typeof item.prompt === "string" ? item.prompt : "";
    const isComplex =
      p.length > 110 || /\$\$|\\frac|\\int|\\sum|\\lim|\\sqrt/.test(p);
    switch (item.type) {
      case "true_false":
        totalSeconds += 20;
        break;
      case "ordering":
      case "matching":
      case "code_formula":
        totalSeconds += 55;
        break;
      case "advanced_study":
        totalSeconds += 65;
        break;
      case "cloze":
      case "qa":
      case "short":
        totalSeconds += 42 + (isComplex ? 15 : 0);
        break;
      default:
        totalSeconds += 35 + (isComplex ? 12 : 0);
        break;
    }
  }
  const diffMultiplier =
    difficulty === "Fondamental" ? 0.9 : difficulty === "Avancé" ? 1.2 : 1.0;
  const durationMinutes = Math.max(
    1,
    Math.round((totalSeconds * diffMultiplier) / 60)
  );

  return {
    ...parsed,
    title: String(parsed.title || chapter || `Quiz ${subject}`),
    subject: String(parsed.subject || subject),
    chapter: chapter || (parsed.chapter ? String(parsed.chapter) : undefined),
    difficulty,
    durationMinutes,
    questions: qs,
  };
}

interface AttachmentPayload {
  name: string;
  mimeType: string;
  base64: string;
}

async function createServer() {
  const app = express();
  app.set("trust proxy", true);
  app.use(express.json({ limit: "50mb" }));

  // Pre-warm live Gemini model discovery at startup so the first user request incurs zero discovery latency
  void discoverGeminiModels(false).catch(() => {});

  // Bounded TTL cache for repeatable pedagogical explanations (/api/tableau/narrate & /api/explain)
  const SERVER_AI_CACHE_TTL_MS = 15 * 60_000;
  const SERVER_AI_CACHE_MAX = 120;
  const serverAiResultCache = new Map<string, { expiresAt: number; payload: unknown }>();
  const getServerCachedResult = <T>(key: string): T | null => {
    const hit = serverAiResultCache.get(key);
    if (!hit) return null;
    if (hit.expiresAt <= Date.now()) {
      serverAiResultCache.delete(key);
      return null;
    }
    return hit.payload as T;
  };
  const setServerCachedResult = (key: string, payload: unknown) => {
    if (serverAiResultCache.size >= SERVER_AI_CACHE_MAX) {
      const oldestKey = serverAiResultCache.keys().next().value;
      if (oldestKey) serverAiResultCache.delete(oldestKey);
    }
    serverAiResultCache.set(key, {
      expiresAt: Date.now() + SERVER_AI_CACHE_TTL_MS,
      payload,
    });
  };

  // Preventive per-environment sliding-window pre-limiters (aligned safely under Gemini RPM limits)
  const WINDOW_MS = 60_000;
  const GLOBAL_API_PRELIMIT = 45;
  const READ_API_PRELIMIT = 30;
  const AI_API_PRELIMIT = 14;
  const TRANSCRIBE_API_PRELIMIT = 6;
  const TTS_API_PRELIMIT = 6;
  const AI_MAX_CONCURRENT_PER_IP = 2;
  const TRANSCRIBE_MAX_CONCURRENT_PER_IP = 1;
  const TTS_MAX_CONCURRENT_PER_IP = 1;
  const WS_MAX_CONCURRENT_PER_IP = 1;

  type ServerEnvBucket = "chat" | "studio" | "tableau" | "vision" | "tools";
  const ENV_BUCKET_CONFIG: Record<
    ServerEnvBucket,
    { max: number; maxConcurrent: number; label: string }
  > = {
    chat: { max: 10, maxConcurrent: 1, label: "chat" },
    studio: { max: 5, maxConcurrent: 1, label: "studio (fiches/quiz/flashcards)" },
    tableau: { max: 6, maxConcurrent: 1, label: "tableau" },
    vision: { max: 5, maxConcurrent: 1, label: "scan & analyse média" },
    tools: { max: 6, maxConcurrent: 1, label: "outils IA" },
  };

  const ROUTE_TO_ENV_BUCKET: Record<string, ServerEnvBucket> = {
    "/api/chat": "chat",
    "/api/flashcards/generate": "studio",
    "/api/learning/fiche/generate": "studio",
    "/api/learning/quiz/generate": "studio",
    "/api/learning/feynman-check": "studio",
    "/api/tableau/narrate": "tableau",
    "/api/tableau/answer": "tableau",
    "/api/scanner/transcribe": "vision",
    "/api/handwriting/process": "vision",
    "/api/media/analyze": "vision",
    "/api/documents/summarize": "vision",
    "/api/explain": "tools",
    "/api/voice-summary": "tools",
    "/api/tasks/auto": "tools",
    "/api/annals/similar": "tools",
    "/api/annals/rubric": "tools",
  };

  const AI_ROUTES = new Set(Object.keys(ROUTE_TO_ENV_BUCKET));

  const TRANSCRIBE_ROUTES = new Set(["/api/transcribe"]);
  const TTS_ROUTES = new Set(["/api/tts", "/api/tts-stream"]);

  const rateBuckets = new Map<string, number[]>();
  const activeAiByIp = new Map<string, number>();
  const activeEnvByIp = new Map<string, number>();
  const activeTranscribeByIp = new Map<string, number>();
  const activeTtsByIp = new Map<string, number>();
  const activeWsByIp = new Map<string, number>();

  const getClientIp = (req: Request): string => {
    const fwd = req.headers["x-forwarded-for"];
    if (typeof fwd === "string" && fwd.trim()) {
      return fwd.split(",")[0].trim();
    }
    return req.ip || req.socket.remoteAddress || "local";
  };

  const checkBucket = (key: string, max: number, now: number) => {
    const prev = (rateBuckets.get(key) ?? []).filter(
      (ts) => now - ts < WINDOW_MS
    );
    if (prev.length >= max) {
      rateBuckets.set(key, prev);
      const retryAfterSec = Math.max(
        1,
        Math.ceil((prev[0] + WINDOW_MS - now) / 1000)
      );
      return { allowed: false, remaining: 0, retryAfterSec };
    }
    prev.push(now);
    rateBuckets.set(key, prev);
    const resetSec = Math.max(1, Math.ceil((prev[0] + WINDOW_MS - now) / 1000));
    return { allowed: true, remaining: Math.max(0, max - prev.length), retryAfterSec: resetSec };
  };

  // Gently wait for an active slot to finish before returning a 429
  const waitForSlot = async (
    map: Map<string, number>,
    ip: string,
    maxConcurrent: number,
    maxWaitMs = 8_000
  ): Promise<boolean> => {
    const start = Date.now();
    while ((map.get(ip) ?? 0) >= maxConcurrent) {
      if (Date.now() - start >= maxWaitMs) return false;
      await sleepMs(250);
    }
    return true;
  };

  // Periodically prune expired buckets to keep memory bounded
  setInterval(() => {
    const now = Date.now();
    for (const [k, list] of rateBuckets.entries()) {
      const kept = list.filter((ts) => now - ts < WINDOW_MS);
      if (kept.length === 0) rateBuckets.delete(k);
      else rateBuckets.set(k, kept);
    }
  }, 120_000).unref();

  app.use("/api", async (req: Request, res: Response, next) => {
    const apiPath = `/api${req.path}`.replace(/\/+$/, "") || "/api";
    if (apiPath === "/api/health") return next();

    const ip = getClientIp(req);
    const now = Date.now();

    // 1) Global preventive API cap
    const globalCheck = checkBucket(`global:${ip}`, GLOBAL_API_PRELIMIT, now);
    res.setHeader("RateLimit-Limit", String(GLOBAL_API_PRELIMIT));
    res.setHeader("RateLimit-Remaining", String(globalCheck.remaining));
    res.setHeader("RateLimit-Reset", String(globalCheck.retryAfterSec));
    if (!globalCheck.allowed) {
      res.setHeader("Retry-After", String(globalCheck.retryAfterSec));
      return res.status(429).json({
        error: `Pré-limite de requêtes atteinte pour protéger le serveur. Patientez ${globalCheck.retryAfterSec}s puis réessayez.`,
        retryAfterSeconds: globalCheck.retryAfterSec,
      });
    }

    // 2) TTS routes: separate tight bucket so voice never starves chat/OCR
    if (TTS_ROUTES.has(apiPath)) {
      const slotReady = await waitForSlot(activeTtsByIp, ip, TTS_MAX_CONCURRENT_PER_IP, 5_000);
      if (!slotReady) {
        res.setHeader("Retry-After", "4");
        return res.status(429).json({
          error: "Synthèse vocale déjà en cours. Patientez un instant.",
          code: "TTS_QUOTA_EXCEEDED",
          retryAfterSec: 4,
        });
      }
      const ttsCheck = checkBucket(`tts:${ip}`, TTS_API_PRELIMIT, Date.now());
      if (!ttsCheck.allowed) {
        res.setHeader("Retry-After", String(ttsCheck.retryAfterSec));
        return res.status(429).json({
          error: `Pré-limite audio atteinte (${TTS_API_PRELIMIT}/min). Bascule vers la voix standard.`,
          code: "TTS_QUOTA_EXCEEDED",
          retryAfterSec: ttsCheck.retryAfterSec,
        });
      }
      const curTts = activeTtsByIp.get(ip) ?? 0;
      activeTtsByIp.set(ip, curTts + 1);
      let releasedTts = false;
      const releaseTts = () => {
        if (releasedTts) return;
        releasedTts = true;
        const cur = (activeTtsByIp.get(ip) ?? 1) - 1;
        if (cur <= 0) activeTtsByIp.delete(ip);
        else activeTtsByIp.set(ip, cur);
      };
      res.on("finish", releaseTts);
      res.on("close", releaseTts);
      return next();
    }

    // 2b) Dedicated audio transcription bucket so chat streams never block or rate-limit voice dictation
    if (TRANSCRIBE_ROUTES.has(apiPath)) {
      const slotReady = await waitForSlot(activeTranscribeByIp, ip, TRANSCRIBE_MAX_CONCURRENT_PER_IP, 12_000);
      if (!slotReady) {
        res.setHeader("Retry-After", "3");
        return res.status(429).json({
          error: "Une transcription audio est déjà en cours. Patientez un instant.",
          retryAfterSeconds: 3,
        });
      }
      const trCheck = checkBucket(`transcribe:${ip}`, TRANSCRIBE_API_PRELIMIT, Date.now());
      if (!trCheck.allowed) {
        res.setHeader("Retry-After", String(trCheck.retryAfterSec));
        return res.status(429).json({
          error: `Pré-limite de transcription atteinte (${TRANSCRIBE_API_PRELIMIT}/min). Réessayez dans ${trCheck.retryAfterSec}s.`,
          retryAfterSeconds: trCheck.retryAfterSec,
        });
      }
      const curTr = activeTranscribeByIp.get(ip) ?? 0;
      activeTranscribeByIp.set(ip, curTr + 1);
      let releasedTr = false;
      const releaseTr = () => {
        if (releasedTr) return;
        releasedTr = true;
        const cur = (activeTranscribeByIp.get(ip) ?? 1) - 1;
        if (cur <= 0) activeTranscribeByIp.delete(ip);
        else activeTranscribeByIp.set(ip, cur);
      };
      res.on("finish", releaseTr);
      res.on("close", releaseTr);
      return next();
    }

    // 3) All AI endpoints: per-environment caps + global cooldown + gentle concurrency queue + sliding window
    if (AI_ROUTES.has(apiPath)) {
      const globalRem = getUpstreamCooldownRemainingSec();
      const allChatExhausted = areChatModelsAllInCooldown();
      const protectSec = Math.max(globalRem, allChatExhausted);
      if (protectSec > 0) {
        res.setHeader("Retry-After", String(protectSec));
        return res.status(429).json({
          error: `Pause de protection active suite à une limite de requêtes. Réessayez dans ${protectSec}s.`,
          retryAfterSeconds: protectSec,
        });
      }

      const envBucket = ROUTE_TO_ENV_BUCKET[apiPath];
      const envCfg = ENV_BUCKET_CONFIG[envBucket];
      const envActiveKey = `${envBucket}:${ip}`;

      const envSlotReady = await waitForSlot(
        activeEnvByIp,
        envActiveKey,
        envCfg.maxConcurrent,
        5_000
      );
      if (!envSlotReady) {
        res.setHeader("Retry-After", "4");
        return res.status(429).json({
          error: `Une requête est déjà en cours dans ${envCfg.label}. Patientez la fin de la réponse.`,
          retryAfterSeconds: 4,
        });
      }

      const slotReady = await waitForSlot(activeAiByIp, ip, AI_MAX_CONCURRENT_PER_IP, 6_000);
      if (!slotReady) {
        res.setHeader("Retry-After", "4");
        return res.status(429).json({
          error:
            "Une autre analyse IA est déjà en cours. Patientez la fin de la réponse.",
          retryAfterSeconds: 4,
        });
      }

      const envCheck = checkBucket(`env:${envBucket}:${ip}`, envCfg.max, Date.now());
      if (!envCheck.allowed) {
        res.setHeader("Retry-After", String(envCheck.retryAfterSec));
        return res.status(429).json({
          error: `Limite de requêtes atteinte pour ${envCfg.label} (${envCfg.max}/min). Patientez ${envCheck.retryAfterSec}s.`,
          retryAfterSeconds: envCheck.retryAfterSec,
        });
      }

      const aiCheck = checkBucket(`ai:${ip}`, AI_API_PRELIMIT, Date.now());
      res.setHeader("RateLimit-Limit", String(AI_API_PRELIMIT));
      res.setHeader("RateLimit-Remaining", String(aiCheck.remaining));
      res.setHeader("RateLimit-Reset", String(aiCheck.retryAfterSec));
      if (!aiCheck.allowed) {
        res.setHeader("Retry-After", String(aiCheck.retryAfterSec));
        return res.status(429).json({
          error: `Pré-limite IA atteinte (${AI_API_PRELIMIT}/min) pour éviter tout dépassement de quota. Réessayez dans ${aiCheck.retryAfterSec}s.`,
          retryAfterSeconds: aiCheck.retryAfterSec,
        });
      }

      activeEnvByIp.set(envActiveKey, (activeEnvByIp.get(envActiveKey) ?? 0) + 1);
      const active = activeAiByIp.get(ip) ?? 0;
      activeAiByIp.set(ip, active + 1);
      let released = false;
      const release = () => {
        if (released) return;
        released = true;
        const envCur = (activeEnvByIp.get(envActiveKey) ?? 1) - 1;
        if (envCur <= 0) activeEnvByIp.delete(envActiveKey);
        else activeEnvByIp.set(envActiveKey, envCur);
        const cur = (activeAiByIp.get(ip) ?? 1) - 1;
        if (cur <= 0) activeAiByIp.delete(ip);
        else activeAiByIp.set(ip, cur);
      };
      res.on("finish", release);
      res.on("close", release);
      return next();
    }

    // 4) Read/share routes pre-limit
    if (req.method === "GET") {
      const readCheck = checkBucket(`read:${ip}`, READ_API_PRELIMIT, now);
      if (!readCheck.allowed) {
        res.setHeader("Retry-After", String(readCheck.retryAfterSec));
        return res.status(429).json({
          error: `Trop de requêtes de lecture. Réessayez dans ${readCheck.retryAfterSec}s.`,
          retryAfterSeconds: readCheck.retryAfterSec,
        });
      }
    }

    return next();
  });

  function setupSse(res: Response) {
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();
  }

  function sendSse(res: Response, event: string, data: unknown) {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  }

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({
      ok: true,
      hasApiKey: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()),
      rateLimits: {
        globalPerMinute: GLOBAL_API_PRELIMIT,
        readsPerMinute: READ_API_PRELIMIT,
        aiPerMinute: AI_API_PRELIMIT,
        aiMaxConcurrent: AI_MAX_CONCURRENT_PER_IP,
      },
    });
  });

  app.get("/api/models", async (req: Request, res: Response) => {
    const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";
    await discoverGeminiModels(forceRefresh);
    res.json(buildUnifiedModelsPayload());
  });

  app.post("/api/providers/connect", async (req: Request, res: Response) => {
    try {
      const {
        providerId,
        apiKey = "",
        endpointUrl,
        preferredModel,
      } = (req.body || {}) as {
        providerId?: string;
        apiKey?: string;
        endpointUrl?: string;
        preferredModel?: string;
      };

      if (providerId === "gemini") {
        await discoverGeminiModels(true);
        if (preferredModel) {
          providerPreferredModel.set("gemini", preferredModel);
        }
        res.json({
          ...buildUnifiedModelsPayload(),
          message: "Modèles Google Gemini actualisés depuis l'API.",
        });
        return;
      }

      if (
        providerId !== "claude" &&
        providerId !== "openai" &&
        providerId !== "deepseek" &&
        providerId !== "mistral" &&
        providerId !== "mcp"
      ) {
        res.status(400).json({ error: "Fournisseur API non reconnu." });
        return;
      }

      const cleanKey = String(apiKey || "").trim();
      const models = await queryExternalProviderModels(
        providerId,
        cleanKey,
        typeof endpointUrl === "string" ? endpointUrl : undefined
      );

      const resolvedPreferred =
        preferredModel && models.some((m) => m.id === preferredModel)
          ? preferredModel
          : models[0].id;

      connectedExternalProviders.set(providerId, {
        providerId,
        apiKey: cleanKey,
        endpointUrl: typeof endpointUrl === "string" ? endpointUrl.trim() : undefined,
        models,
        preferredModel: resolvedPreferred,
        connectedAt: Date.now(),
        lastCheckedAt: Date.now(),
      });
      providerPreferredModel.set(providerId, resolvedPreferred);

      res.json({
        ...buildUnifiedModelsPayload(),
        message: `${PROVIDER_META[providerId].name} connecté (${models.length} modèle${models.length > 1 ? "s" : ""} découvert${models.length > 1 ? "s" : ""}).`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(400).json({ error: unwrapErrorMessage(msg) || "Connexion API impossible." });
    }
  });

  app.post("/api/providers/disconnect", async (req: Request, res: Response) => {
    const { providerId } = (req.body || {}) as { providerId?: DiscoveryProviderId };
    if (providerId && providerId !== "gemini") {
      connectedExternalProviders.delete(providerId);
      providerPreferredModel.delete(providerId);
    }
    await discoverGeminiModels(false);
    res.json(buildUnifiedModelsPayload());
  });

  app.post("/api/providers/preferred", async (req: Request, res: Response) => {
    const { providerId, modelId } = (req.body || {}) as {
      providerId?: DiscoveryProviderId;
      modelId?: string;
    };
    if (providerId && modelId) {
      providerPreferredModel.set(providerId, modelId);
      if (providerId !== "gemini") {
        const entry = connectedExternalProviders.get(providerId);
        if (entry && entry.models.some((m) => m.id === modelId)) {
          entry.preferredModel = modelId;
        }
      }
    }
    await discoverGeminiModels(false);
    res.json(buildUnifiedModelsPayload());
  });

interface WorkspaceContextPayload {
  todayIso?: string;
  subjects?: Array<{
    name: string;
    chapters: Array<{
      number: number;
      title: string;
      courses: string[];
    }>;
  }>;
  tasks?: Array<{
    title: string;
    subject?: string;
    status: string;
    priority: string;
  }>;
}

const WORKSPACE_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: "create_study_task",
    description:
      "Crée une ou plusieurs tâches de révision dans l'espace Tâches (Kanban) de l'utilisateur pour réviser une matière, un chapitre ou un cours.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        tasks: {
          type: Type.ARRAY,
          description: "Liste des tâches à ajouter au tableau Kanban.",
          items: {
            type: Type.OBJECT,
            properties: {
              title: {
                type: Type.STRING,
                description: "Titre court et actionnable de la tâche.",
              },
              subject: {
                type: Type.STRING,
                description:
                  "Nom de la matière (ex: Mathématiques, Physique-Chimie, SVT & Biologie, Philosophie, Littérature & Français, Histoire-Géographie, Langues vivantes).",
              },
              description: {
                type: Type.STRING,
                description:
                  "Détails précis des notions, chapitres ou exercices à réviser.",
              },
              priority: {
                type: Type.STRING,
                description: "Priorité de la tâche : low, medium ou high.",
              },
              columnId: {
                type: Type.STRING,
                description:
                  "Colonne cible : backlog (À faire), progress (En cours), done (Terminé). Par défaut backlog.",
              },
              dueDate: {
                type: Type.STRING,
                description:
                  "Échéance optionnelle au format YYYY-MM-DD ou YYYY-MM-DDTHH:MM.",
              },
              timerMinutes: {
                type: Type.NUMBER,
                description:
                  "Durée de chronomètre optionnelle à assigner à la tâche en minutes (ex: 25, 45, 60) sans le démarrer automatiquement.",
              },
            },
            required: ["title", "subject"],
          },
        },
      },
      required: ["tasks"],
    },
  },
  {
    name: "schedule_study_slot",
    description:
      "Ajoute un ou plusieurs créneaux de révision dans l'Emploi du temps de l'utilisateur.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        slots: {
          type: Type.ARRAY,
          description: "Liste des créneaux à ajouter à l'agenda.",
          items: {
            type: Type.OBJECT,
            properties: {
              name: {
                type: Type.STRING,
                description:
                  "Intitulé du créneau (ex: Physique · Titrage pH-métrique).",
              },
              date: {
                type: Type.STRING,
                description: "Date au format ISO YYYY-MM-DD.",
              },
              time: {
                type: Type.STRING,
                description: "Heure de début au format HH:MM (ex: 16:30).",
              },
              durationMinutes: {
                type: Type.NUMBER,
                description:
                  "Durée de la séance en minutes (ex: 30, 45, 60, 90).",
              },
              description: {
                type: Type.STRING,
                description:
                  "Courte description concrète de la séance (notions ou exercices prévus).",
              },
              category: {
                type: Type.STRING,
                description:
                  "Catégorie du créneau : Révision, Cours, Exercice, Examen ou Personnel (défaut : Révision).",
              },
              tags: {
                type: Type.ARRAY,
                description:
                  "Étiquettes courtes optionnelles uniquement parmi : Important, Classique.",
                items: { type: Type.STRING },
              },
              color: {
                type: Type.STRING,
                description:
                  "Couleur optionnelle : blue, orange, green, red ou purple.",
              },
            },
            required: ["name", "date", "time", "durationMinutes"],
          },
        },
      },
      required: ["slots"],
    },
  },
  {
    name: "start_revision_timer",
    description:
      "Configure et démarre le chronomètre de révision (Pomodoro plein écran) avec rythme focus / pause, nombre d'intervalles et sonnerie.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        task: {
          type: Type.STRING,
          description:
            "Libellé de la séance de révision (ex: Physique-Chimie · Lois de Newton).",
        },
        durationMinutes: {
          type: Type.NUMBER,
          description:
            "Durée d'un bloc de concentration en minutes (entre 5 et 120, par défaut 25).",
        },
        breakMinutes: {
          type: Type.NUMBER,
          description:
            "Durée de la pause courte en minutes (ex: 5, 10, 15).",
        },
        rounds: {
          type: Type.NUMBER,
          description:
            "Nombre d'intervalles de concentration (ex: 1, 2, 3, 4).",
        },
        soundId: {
          type: Type.NUMBER,
          description:
            "Identifiant de la sonnerie (1 à 5, optionnel).",
        },
        autoStart: {
          type: Type.BOOLEAN,
          description:
            "Toujours false par défaut : prépare ou assigne le chronomètre sans le démarrer automatiquement.",
        },
      },
      required: ["task", "durationMinutes"],
    },
  },
  {
    name: "create_flashcards",
    description:
      "Crée une série structurée de flashcards classiques Question / Réponse (Recto / Verso, type 'qa') reliée à une matière et un chapitre.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: "Titre concis et évocateur du paquet (ex: Dérivées & Convexité).",
        },
        subject: {
          type: Type.STRING,
          description: "Matière concernée (ex: Mathématiques, Physique-Chimie, SVT & Biologie).",
        },
        chapter: {
          type: Type.STRING,
          description: "Titre du chapitre ou thème ciblé (optionnel).",
        },
        description: {
          type: Type.STRING,
          description: "Courte description pédagogique du contenu du deck (1 phrase).",
        },
        difficulty: {
          type: Type.STRING,
          description: "Niveau de difficulté : Fondamental, Intermédiaire, Avancé ou Élite.",
        },
        colorClass: {
          type: Type.STRING,
          description:
            "Couleur visuelle du deck : blue, purple, green, orange, red, yellow ou cyan.",
        },
        cards: {
          type: Type.ARRAY,
          description: "Liste des flashcards classiques Question / Réponse (Recto / Verso).",
          items: {
            type: Type.OBJECT,
            properties: {
              front: {
                type: Type.STRING,
                description:
                  "Question claire ou notion à rappeler au recto (LaTeX $...$ accepté). Mets en avant 1 mot ou concept décisif avec <mark type=\"circle\">…</mark> ou <mark type=\"underline\">…</mark> quand c'est pertinent.",
              },
              back: {
                type: Type.STRING,
                description:
                  "OBLIGATOIRE : Réponse structurée et rigoureuse au verso contenant 2 à 4 balises de mise en valeur inline parmi <mark type=\"highlight\">…</mark> (notion/définition clé), <mark type=\"underline\">…</mark> (étape ou théorème), <mark type=\"circle\">…</mark> (date, valeur ou terme décisif), <mark type=\"box\">…</mark> (formule ou conclusion finale) et <mark type=\"strike\">…</mark> (piège à éviter).",
              },
            },
            required: ["front", "back"],
          },
        },
      },
      required: ["subject", "cards"],
    },
  },
  {
    name: "create_revision_sheet",
    description:
      "Crée et enregistre une fiche de révision structurée dans l'Espace d'apprentissage (onglet Fiches) pour une matière et un chapitre/thème précis.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: "Titre clair de la fiche (ex: Fonctions dérivées & tangentes).",
        },
        subject: {
          type: Type.STRING,
          description: "Matière concernée (ex: Mathématiques, Physique-Chimie).",
        },
        chapter: {
          type: Type.STRING,
          description: "Chapitre ou thème associé (optionnel).",
        },
        level: {
          type: Type.STRING,
          description: "Niveau scolaire (ex: Brevet, Seconde, Première, Terminale, Prépa).",
        },
        summary: {
          type: Type.STRING,
          description: "Résumé synthétique clair en 2 à 3 phrases.",
        },
        keyFormulas: {
          type: Type.ARRAY,
          description: "Liste des formules ou définitions clés (LaTeX $...$ accepté).",
          items: { type: Type.STRING },
        },
        sections: {
          type: Type.ARRAY,
          description: "Sections structurées de la fiche (heading + content Markdown).",
          items: {
            type: Type.OBJECT,
            properties: {
              heading: { type: Type.STRING },
              content: { type: Type.STRING },
            },
            required: ["heading", "content"],
          },
        },
        traps: {
          type: Type.ARRAY,
          description: "Erreurs fréquentes et pièges à éviter.",
          items: { type: Type.STRING },
        },
      },
      required: ["title", "subject"],
    },
  },
  {
    name: "create_quiz",
    description:
      "Génère et enregistre un quiz interactif complet dans l'Espace d'apprentissage (onglet Quizz) après avoir recueilli : cours/chapitre, difficulté, nombre de questions, format(s) et consignes.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        subject: {
          type: Type.STRING,
          description: "Matière concernée (ex: Mathématiques, Physique-Chimie, SVT & Biologie, Philosophie).",
        },
        chapter: {
          type: Type.STRING,
          description: "Chapitre ou thème précis.",
        },
        title: {
          type: Type.STRING,
          description: "Titre concis du quiz (optionnel).",
        },
        difficulty: {
          type: Type.STRING,
          description: "Niveau : Fondamental, Intermédiaire ou Avancé.",
        },
        count: {
          type: Type.NUMBER,
          description: "Nombre de questions (entre 3 et 15, ex: 5, 8, 10, 12).",
        },
        selectedTypes: {
          type: Type.ARRAY,
          description:
            "Formats souhaités parmi : qcm, true_false, qa, cloze, ordering, matching, code_formula, advanced_study.",
          items: { type: Type.STRING },
        },
        mixMode: {
          type: Type.STRING,
          description: "varied (varier les formats) ou focused (centré sur le format principal).",
        },
        instructions: {
          type: Type.STRING,
          description: "Consignes complémentaires de l'élève (optionnel).",
        },
      },
      required: ["subject", "chapter", "difficulty"],
    },
  },
  {
    name: "save_document_summary",
    description:
      "Enregistre le résumé structuré d'un document PDF ou image joint dans ce tour afin que l'élève puisse le retrouver et l'enregistrer dans ses Fiches. N'appelle cet outil QUE lorsqu'un fichier PDF ou document est effectivement joint au message courant.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: "Titre clair du résumé (ex: Résumé · Cinétique chimique).",
        },
        subject: {
          type: Type.STRING,
          description: "Matière identifiée dans le document.",
        },
        chapter: {
          type: Type.STRING,
          description: "Chapitre ou thème principal du document.",
        },
        sourceFileName: {
          type: Type.STRING,
          description: "Nom exact du fichier analysé.",
        },
        summary: {
          type: Type.STRING,
          description: "Synthèse générale claire en 2 à 4 phrases.",
        },
        keyPoints: {
          type: Type.ARRAY,
          description: "Points clés essentiels extraits du document.",
          items: { type: Type.STRING },
        },
        keyFormulas: {
          type: Type.ARRAY,
          description: "Formules, lois ou définitions clés (LaTeX $...$ accepté).",
          items: { type: Type.STRING },
        },
        traps: {
          type: Type.ARRAY,
          description: "Points de vigilance ou erreurs à éviter mentionnés ou liés au cours.",
          items: { type: Type.STRING },
        },
      },
      required: ["title", "subject", "summary", "keyPoints"],
    },
  },
];

function executeWorkspaceToolCall(
  name: string,
  args: Record<string, unknown> | undefined
): {
  actionEvent: Record<string, unknown> | null;
  toolResult: Record<string, unknown>;
} {
  const safeArgs = args ?? {};

  if (name === "create_study_task") {
    const rawTasks = Array.isArray(safeArgs.tasks) ? safeArgs.tasks : [];
    const tasks = rawTasks
      .map((t) => {
        const item = (t && typeof t === "object" ? t : {}) as Record<
          string,
          unknown
        >;
        const priority =
          item.priority === "high" ||
          item.priority === "low" ||
          item.priority === "medium"
            ? item.priority
            : "medium";
        const columnId =
          item.columnId === "backlog" ||
          item.columnId === "progress" ||
          item.columnId === "done"
            ? item.columnId
            : "backlog";
        const dueDate =
          typeof item.dueDate === "string" &&
          /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(item.dueDate.trim())
            ? item.dueDate.trim()
            : undefined;
        const assignedTimerMinutes =
          typeof item.timerMinutes === "number" &&
          Number.isFinite(item.timerMinutes) &&
          item.timerMinutes >= 5
            ? Math.max(5, Math.min(180, Math.round(item.timerMinutes)))
            : undefined;
        return {
          title:
            typeof item.title === "string" && item.title.trim()
              ? item.title.trim()
              : "Révision ciblée",
          subject:
            typeof item.subject === "string" && item.subject.trim()
              ? item.subject.trim()
              : "Général",
          description:
            typeof item.description === "string" && item.description.trim()
              ? item.description.trim()
              : undefined,
          priority,
          columnId,
          ...(dueDate ? { dueDate } : {}),
          ...(assignedTimerMinutes ? { assignedTimerMinutes } : {}),
        };
      })
      .slice(0, 8);

    if (tasks.length === 0) {
      return {
        actionEvent: null,
        toolResult: { ok: false, error: "Aucune tâche valide fournie." },
      };
    }

    return {
      actionEvent: { kind: "create_tasks", tasks },
      toolResult: {
        ok: true,
        createdCount: tasks.length,
        titles: tasks.map((t) => t.title),
      },
    };
  }

  if (name === "schedule_study_slot") {
    const rawSlots = Array.isArray(safeArgs.slots) ? safeArgs.slots : [];
    const todayFallback = new Date().toISOString().slice(0, 10);
    const validCategories = new Set([
      "Révision",
      "Cours",
      "Exercice",
      "Examen",
      "Personnel",
    ]);
    const validSlotColors = new Set(["blue", "orange", "green", "red", "purple"]);

    const computeEndTime = (startHHMM: string, mins: number) => {
      const [hRaw, mRaw] = startHHMM.split(":").map(Number);
      const total = Math.min(23 * 60 + 59, Math.max(0, hRaw * 60 + mRaw + mins));
      const eh = Math.floor(total / 60);
      const em = total % 60;
      return `${String(eh).padStart(2, "0")}:${String(em).padStart(2, "0")}`;
    };

    const slots = rawSlots
      .map((s) => {
        const item = (s && typeof s === "object" ? s : {}) as Record<
          string,
          unknown
        >;
        const dateStr =
          typeof item.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.date)
            ? item.date
            : todayFallback;
        const timeStr =
          typeof item.time === "string" && /^\d{2}:\d{2}$/.test(item.time)
            ? item.time
            : "16:00";
        const durationMinutes =
          typeof item.durationMinutes === "number" &&
          Number.isFinite(item.durationMinutes)
            ? Math.max(10, Math.min(240, Math.round(item.durationMinutes)))
            : 60;
        const endTime = computeEndTime(timeStr, durationMinutes);
        const category =
          typeof item.category === "string" && validCategories.has(item.category.trim())
            ? item.category.trim()
            : "Révision";
        const tags = Array.isArray(item.tags)
          ? Array.from(
              new Set(
                item.tags
                  .map((t) => (typeof t === "string" ? t.trim() : ""))
                  .filter(Boolean)
                  .map((t) => {
                    const low = t.toLowerCase();
                    return low === "important" ||
                      low === "urgent" ||
                      low === "annale"
                      ? "Important"
                      : "Classique";
                  })
              )
            ).slice(0, 2)
          : [];
        const description =
          typeof item.description === "string" && item.description.trim()
            ? item.description.trim()
            : undefined;
        const color =
          typeof item.color === "string" && validSlotColors.has(item.color.trim())
            ? item.color.trim()
            : undefined;

        return {
          name:
            typeof item.name === "string" && item.name.trim()
              ? item.name.trim()
              : "Séance de révision",
          date: dateStr,
          time: timeStr,
          endTime,
          durationMinutes,
          category,
          ...(tags.length > 0 ? { tags } : {}),
          ...(description ? { description } : {}),
          ...(color ? { color } : {}),
        };
      })
      .slice(0, 8);

    if (slots.length === 0) {
      return {
        actionEvent: null,
        toolResult: { ok: false, error: "Aucun créneau valide fourni." },
      };
    }

    return {
      actionEvent: { kind: "schedule_slots", slots },
      toolResult: {
        ok: true,
        scheduledCount: slots.length,
        slots,
      },
    };
  }

  if (name === "start_revision_timer") {
    const task =
      typeof safeArgs.task === "string" && safeArgs.task.trim()
        ? safeArgs.task.trim()
        : "Session de révision";
    const rawMins =
      typeof safeArgs.durationMinutes === "number"
        ? safeArgs.durationMinutes
        : 25;
    const durationMinutes = Math.max(5, Math.min(180, Math.round(rawMins)));
    const breakMinutes =
      typeof safeArgs.breakMinutes === "number" && Number.isFinite(safeArgs.breakMinutes)
        ? Math.max(1, Math.min(45, Math.round(safeArgs.breakMinutes)))
        : undefined;
    const rounds =
      typeof safeArgs.rounds === "number" && Number.isFinite(safeArgs.rounds)
        ? Math.max(1, Math.min(8, Math.round(safeArgs.rounds)))
        : undefined;
    const soundId =
      typeof safeArgs.soundId === "number" && Number.isFinite(safeArgs.soundId)
        ? Math.max(1, Math.min(10, Math.round(safeArgs.soundId)))
        : undefined;
    const autoStart = false;

    return {
      actionEvent: {
        kind: "start_timer",
        task,
        durationMinutes,
        ...(breakMinutes !== undefined ? { breakMinutes } : {}),
        ...(rounds !== undefined ? { rounds } : {}),
        ...(soundId !== undefined ? { soundId } : {}),
        autoStart,
      },
      toolResult: {
        ok: true,
        task,
        durationMinutes,
        ...(breakMinutes !== undefined ? { breakMinutes } : {}),
        ...(rounds !== undefined ? { rounds } : {}),
        ...(soundId !== undefined ? { soundId } : {}),
        autoStart,
      },
    };
  }

  if (name === "create_flashcards") {
    const subject =
      typeof safeArgs.subject === "string" && safeArgs.subject.trim()
        ? safeArgs.subject.trim()
        : "Général";
    const chapter =
      typeof safeArgs.chapter === "string" && safeArgs.chapter.trim()
        ? safeArgs.chapter.trim()
        : undefined;
    const title =
      typeof safeArgs.title === "string" && safeArgs.title.trim()
        ? safeArgs.title.trim()
        : `${subject}${chapter ? ` · ${chapter}` : ""}`;
    const description =
      typeof safeArgs.description === "string" && safeArgs.description.trim()
        ? safeArgs.description.trim()
        : undefined;

    const validDiffs = new Set([
      "Fondamental",
      "Intermédiaire",
      "Avancé",
      "Élite",
    ]);
    const difficulty =
      typeof safeArgs.difficulty === "string" && validDiffs.has(safeArgs.difficulty)
        ? safeArgs.difficulty
        : "Intermédiaire";

    const inferColor = (sub: string) => {
      const low = sub.toLowerCase();
      if (low.includes("math") || low.includes("info")) return "blue";
      if (low.includes("phys") || low.includes("chim")) return "purple";
      if (low.includes("svt") || low.includes("bio")) return "green";
      if (low.includes("philo")) return "orange";
      if (low.includes("litt") || low.includes("fran")) return "red";
      if (low.includes("hist") || low.includes("géo") || low.includes("geo"))
        return "yellow";
      if (low.includes("lang") || low.includes("angl") || low.includes("espa"))
        return "cyan";
      return "orange";
    };
    const colorClass = inferColor(subject);

    const rawCards = Array.isArray(safeArgs.cards) ? safeArgs.cards : [];
    const cards = rawCards
      .map((c) => {
        const item = (c && typeof c === "object" ? c : {}) as Record<
          string,
          unknown
        >;
        return {
          type: "qa" as const,
          front: typeof item.front === "string" ? item.front.trim() : "",
          back: typeof item.back === "string" ? item.back.trim() : "",
        };
      })
      .filter((c) => c.front.length > 0 && c.back.length > 0)
      .slice(0, 24);

    if (cards.length === 0) {
      return {
        actionEvent: null,
        toolResult: { ok: false, error: "Aucune flashcard valide générée." },
      };
    }

    return {
      actionEvent: {
        kind: "create_flashcards",
        title,
        subject,
        chapter,
        description,
        difficulty,
        algorithm: "fsrs",
        colorClass,
        cards,
      },
      toolResult: {
        ok: true,
        title,
        subject,
        chapter,
        difficulty,
        algorithm: "fsrs",
        generatedCount: cards.length,
      },
    };
  }

  if (name === "create_revision_sheet") {
    const subject =
      typeof safeArgs.subject === "string" && safeArgs.subject.trim()
        ? safeArgs.subject.trim()
        : "Général";
    const title =
      typeof safeArgs.title === "string" && safeArgs.title.trim()
        ? safeArgs.title.trim()
        : "";
    if (!title) {
      return {
        actionEvent: null,
        toolResult: { ok: false, error: "Titre de fiche manquant." },
      };
    }
    const chapter =
      typeof safeArgs.chapter === "string" && safeArgs.chapter.trim()
        ? safeArgs.chapter.trim()
        : title;
    const level =
      typeof safeArgs.level === "string" && safeArgs.level.trim()
        ? safeArgs.level.trim()
        : undefined;
    const summary =
      typeof safeArgs.summary === "string" && safeArgs.summary.trim()
        ? safeArgs.summary.trim()
        : `Fiche de révision structurée sur ${title} (${subject}).`;
    const keyFormulas = Array.isArray(safeArgs.keyFormulas)
      ? safeArgs.keyFormulas
          .map((f) => (typeof f === "string" ? f.trim() : ""))
          .filter(Boolean)
          .slice(0, 12)
      : [];
    const traps = Array.isArray(safeArgs.traps)
      ? safeArgs.traps
          .map((t) => (typeof t === "string" ? t.trim() : ""))
          .filter(Boolean)
          .slice(0, 10)
      : [];
    const sheetId = `sheet-ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const rawSections = Array.isArray(safeArgs.sections)
      ? safeArgs.sections
      : [];
    const sections = rawSections
      .map((sec, idx) => {
        const obj = (sec && typeof sec === "object" ? sec : {}) as Record<
          string,
          unknown
        >;
        return {
          id: `sec-${Date.now()}-${idx}`,
          heading:
            typeof obj.heading === "string" && obj.heading.trim()
              ? obj.heading.trim()
              : `Partie ${idx + 1}`,
          content: typeof obj.content === "string" ? obj.content.trim() : "",
        };
      })
      .filter((sec) => sec.content.length > 0)
      .slice(0, 10);

    return {
      actionEvent: {
        kind: "create_fiche",
        sheetId,
        title,
        subject,
        chapter,
        level,
        summary,
        keyFormulas,
        sections:
          sections.length > 0
            ? sections
            : [
                {
                  id: `sec-${Date.now()}-0`,
                  heading: "L'essentiel",
                  content: summary,
                },
              ],
        traps,
        isAiGenerated: true,
      },
      toolResult: {
        ok: true,
        sheetId,
        title,
        subject,
        chapter,
        sectionsCount: Math.max(1, sections.length),
      },
    };
  }

  if (name === "save_document_summary") {
    const title =
      typeof safeArgs.title === "string" && safeArgs.title.trim()
        ? safeArgs.title.trim()
        : "Résumé de document";
    const subject =
      typeof safeArgs.subject === "string" && safeArgs.subject.trim()
        ? safeArgs.subject.trim()
        : "Général";
    const chapter =
      typeof safeArgs.chapter === "string" && safeArgs.chapter.trim()
        ? safeArgs.chapter.trim()
        : undefined;
    const sourceFileName =
      typeof safeArgs.sourceFileName === "string" && safeArgs.sourceFileName.trim()
        ? safeArgs.sourceFileName.trim()
        : undefined;
    const summary =
      typeof safeArgs.summary === "string" && safeArgs.summary.trim()
        ? safeArgs.summary.trim()
        : "";
    const keyPoints = Array.isArray(safeArgs.keyPoints)
      ? safeArgs.keyPoints
          .map((p) => (typeof p === "string" ? p.trim() : ""))
          .filter(Boolean)
          .slice(0, 14)
      : [];
    const keyFormulas = Array.isArray(safeArgs.keyFormulas)
      ? safeArgs.keyFormulas
          .map((f) => (typeof f === "string" ? f.trim() : ""))
          .filter(Boolean)
          .slice(0, 12)
      : [];
    const traps = Array.isArray(safeArgs.traps)
      ? safeArgs.traps
          .map((t) => (typeof t === "string" ? t.trim() : ""))
          .filter(Boolean)
          .slice(0, 10)
      : [];

    if (!summary && keyPoints.length === 0) {
      return {
        actionEvent: null,
        toolResult: { ok: false, error: "Résumé vide." },
      };
    }

    const summaryId = `summary-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    return {
      actionEvent: {
        kind: "save_document_summary",
        summaryId,
        title,
        subject,
        chapter,
        sourceFileName,
        summary,
        keyPoints,
        keyFormulas,
        traps,
      },
      toolResult: {
        ok: true,
        summaryId,
        title,
        subject,
        keyPointsCount: keyPoints.length,
      },
    };
  }

  return {
    actionEvent: null,
    toolResult: { ok: false, error: `Outil inconnu: ${name}` },
  };
}

function buildWorkspaceContextSummary(ctx?: WorkspaceContextPayload): string {
  if (!ctx) return "";
  const lines: string[] = [];
  if (ctx.todayIso) {
    lines.push(`Date du jour : ${ctx.todayIso}`);
  }
  if (Array.isArray(ctx.subjects) && ctx.subjects.length > 0) {
    lines.push("Matières, chapitres et cours actuels de l'élève :");
    for (const sub of ctx.subjects.slice(0, 12)) {
      const chapSummary = sub.chapters
        .slice(0, 8)
        .map(
          (ch) =>
            `Ch.${ch.number} "${ch.title}" (${
              ch.courses.length > 0 ? ch.courses.slice(0, 5).join(", ") : "aucun cours"
            })`
        )
        .join(" ; ");
      lines.push(`- ${sub.name} : ${chapSummary}`);
    }
  }
  if (Array.isArray(ctx.tasks) && ctx.tasks.length > 0) {
    lines.push(
      `Tâches actuelles (${ctx.tasks.length}) : ${ctx.tasks
        .slice(0, 10)
        .map((t) => `[${t.status}/${t.priority}] ${t.title} (${t.subject ?? "Général"})`)
        .join(" ; ")}`
    );
  }
  return lines.join("\n");
}

  interface ChatMarkerSettingsPayload {
    enabled?: boolean;
    styles?: Record<string, { enabled?: boolean; color?: string }>;
    roles?: {
      definitions?: string;
      steps?: string;
      criticalTerms?: string;
      conclusions?: string;
      mistakes?: string;
    };
  }

  function buildMarkerSystemInstruction(
    cfg?: ChatMarkerSettingsPayload
  ): string[] {
    if (cfg && cfg.enabled === false) {
      return [
        "MISE EN ÉVIDENCE :",
        "- L'annotation manuscrite par marqueurs est désactivée : n'utilise pas de balises <mark> dans ta réponse (utilise uniquement Markdown et LaTeX).",
      ];
    }

    const styles = cfg?.styles ?? {};
    const isStyleOn = (t: string) =>
      t !== "none" && styles[t]?.enabled !== false;

    const roles = {
      definitions: cfg?.roles?.definitions ?? "highlight",
      steps: cfg?.roles?.steps ?? "highlight",
      criticalTerms: cfg?.roles?.criticalTerms ?? "circle",
      conclusions: cfg?.roles?.conclusions ?? "box",
      mistakes: cfg?.roles?.mistakes ?? "strike",
    };

    const roleLines: Array<{
      roleKey: string;
      label: string;
      style: string;
      color: string;
      ex: string;
    }> = [
      {
        roleKey: "definitions",
        label: "Formules associées, lois, théorèmes et notions clés (surlignage bleu)",
        style: roles.definitions,
        color: "#38bdf8",
        ex: '<mark data-role="definitions" type="highlight" color="#38bdf8">$\\Delta = b^2 - 4ac$</mark>',
      },
      {
        roleKey: "steps",
        label: "Démarche, méthode et étapes de résolution pas à pas (surlignage jaune)",
        style: roles.steps,
        color: "#facc15",
        ex: '<mark data-role="steps" type="highlight" color="#facc15">Étape 2 : Calculer le discriminant</mark>',
      },
      {
        roleKey: "criticalTerms",
        label: "Données clés, signes, unités ou conditions d'application (violet)",
        style: roles.criticalTerms,
        color: "#c084fc",
        ex: '<mark data-role="criticalTerms" type="circle" color="#c084fc">signe négatif</mark>',
      },
      {
        roleKey: "conclusions",
        label: "Résultats finaux, réponses exactes et conclusions (surlignage + encadré vert émeraude)",
        style: roles.conclusions,
        color: "#34d399",
        ex: '<mark data-role="conclusions" type="box" color="#34d399">$x = 4$</mark>',
      },
      {
        roleKey: "mistakes",
        label: "Erreurs classiques à éviter ou termes qui s'annulent (barré rose/rouge)",
        style: roles.mistakes,
        color: "#fb7185",
        ex: '<mark data-role="mistakes" type="strike" color="#fb7185">$(a+b)^2 = a^2 + b^2$</mark>',
      },
    ]
      .filter((item) => isStyleOn(item.style))
      .map((item) => ({
        ...item,
        ex: item.ex.replace(/type="[^"]+"/, `type="${item.style}"`),
      }));

    if (roleLines.length === 0) {
      return [];
    }

    return [
      "",
      "ANNOTATIONS VISUELLES PÉDAGOGIQUES COULEUR PAR RÔLE (OBLIGATOIRE POUR EXPLICATIONS, EXERCICES ET RÉSOLUTIONS PAS À PAS) :",
      "Ne te limite pas à du texte brut ou à de simples encadrés/cercles sans couleur : différencie VISUELLEMENT par couleurs distinctes les formules associées, la démarche et le résultat final grâce aux balises `<mark>` :",
      ...roleLines.map(
        (r) =>
          `- ${r.label} → utilise \`<mark data-role="${r.roleKey}" type="${r.style}" color="${r.color}">...</mark>\` (ex : ${r.ex})`
      ),
      "Règles strictes des marqueurs :",
      "- Dans tout exercice de maths, physique, chimie ou probabilités, distingue systématiquement les **formules associées** (`#38bdf8`), les **étapes de démarche** (`#facc15`) et le **résultat final** (`#34d399`).",
      "- Garde les segments marqués courts et percutants (1 à 5 mots max pour `circle` et `box`, et courte proposition pour `highlight`, `underline`, `strike`).",
      "- Dose intelligemment : place environ 4 à 9 marqueurs colorés et bien répartis afin que la lecture reste aérée et immédiatement structurée.",
      "- N'imbrique jamais deux `<mark>` l'un dans l'autre et n'utilise JAMAIS `<mark>` à l'intérieur d'un bloc `$$...$$`, d'une formule `$...$`, ni à l'intérieur de `\\text{...}`, `\\boxed{...}` ou d'une commande LaTeX. Inversement, n'écris JAMAIS `$...$` à l'intérieur de `\\boxed{...}` ou `\\text{...}` (écris toujours `$\\boxed{C_A \\times V_A = C_B \\times V_E}$`, jamais `\\boxed{$C_A \\times V_A = C_B \\times V_E$}`). En dehors de `$...$`, tu peux entourer une courte formule comme `<mark data-role=\"conclusions\" type=\"box\" color=\"#34d399\">$\\Delta = 9$</mark>`. Vérifie que chaque équation ou expression contenant des symboles LaTeX (`\\sigma`, `\\times`, `\\frac`, `\\boxed`, etc.) est bien entourée de `$...$` ou `$$...$$`.",
    ];
  }

  app.post("/api/chat", async (req: Request, res: Response) => {
    const {
      modelId = "gemini-3.5-flash",
      thinkingLevel = "balanced",
      prompt = "",
      attachments = [],
      history = [],
      workspaceContext,
      voiceAssistant = false,
      markerSettings,
      allowWhiteboard = false,
    } = req.body as {
      modelId?: string;
      thinkingLevel?: "quick" | "balanced" | "deep" | "max" | "marathon";
      prompt?: string;
      attachments?: AttachmentPayload[];
      history?: Array<{ role: "user" | "assistant"; text: string }>;
      workspaceContext?: WorkspaceContextPayload;
      voiceAssistant?: boolean;
      markerSettings?: ChatMarkerSettingsPayload;
      allowWhiteboard?: boolean;
    };

    const trimmedPrompt = typeof prompt === "string" ? prompt.trim() : "";
    const validAttachments = Array.isArray(attachments)
      ? attachments.filter(
          (a) =>
            a && typeof a.base64 === "string" && typeof a.mimeType === "string"
        )
      : [];

    if (!trimmedPrompt && validAttachments.length === 0) {
      res
        .status(400)
        .json({ error: "Veuillez saisir un message ou joindre un fichier." });
      return;
    }

    await discoverGeminiModels(false);
    const activeGeminiPool = getActiveGeminiModelPool();
    const externalEntry = findExternalProviderForModel(modelId);
    const isGeminiSelection =
      activeGeminiPool.includes(modelId) ||
      modelId.startsWith("gemini-");

    if (!externalEntry && !isGeminiSelection) {
      setupSse(res);
      sendSse(res, "error", {
        error: `Le modèle « ${modelId} » n'est pas actif. Connectez son API ou sélectionnez un modèle découvert actif pour discuter.`,
        elapsed: 0,
      });
      res.end();
      return;
    }

    setupSse(res);
    const startedAt = Date.now();

    try {
      if (externalEntry) {
        const externalSystem = [
          "Tu es un assistant pédagogique ouvert, bienveillant et expert en toutes matières (Mathématiques, Physique-Chimie, SVT / Médecine, Philosophie, Littérature, Histoire-Géographie, Langues vivantes, Droit, Économie-Gestion, Informatique).",
          "Réponds en français (ou dans la langue de l'élève) avec rigueur scientifique et clarté : utilise LaTeX `$...$` / `$$...$$` et `\\ce{...}` pour les formules.",
          ...buildMarkerSystemInstruction(markerSettings),
        ].join("\n");
        await streamExternalProviderChat({
          entry: externalEntry,
          modelId,
          systemInstruction: externalSystem,
          history,
          prompt: trimmedPrompt,
          res,
          sendSse,
        });
        sendSse(res, "done", {
          elapsed: Math.round((Date.now() - startedAt) / 100) / 10,
        });
        res.end();
        return;
      }

      const ai = getAiClient();

      // Build multimodal parts for text / vision models
      const parts: Part[] = [];

      for (const att of validAttachments) {
        if (
          att.mimeType.startsWith("image/") ||
          att.mimeType === "application/pdf" ||
          att.name.toLowerCase().endsWith(".pdf")
        ) {
          parts.push({
            inlineData: {
              mimeType: att.mimeType.startsWith("image/")
                ? att.mimeType
                : "application/pdf",
              data: att.base64,
            },
          });
        } else {
          try {
            const decoded = Buffer.from(att.base64, "base64").toString("utf-8");
            parts.push({
              text: `[Fichier: ${att.name}]\n${decoded.slice(0, 20000)}`,
            });
          } catch {
            // ignore binary non-image/non-pdf files
          }
        }
      }

      if (trimmedPrompt) {
        parts.push({ text: trimmedPrompt });
      }

      const hasAttachment = validAttachments.length > 0;
      const urlMatch = trimmedPrompt.match(/https?:\/\/[^\s)>]+/i);
      const hasUrl = !!urlMatch;

      // Dynamic routing using models discovered directly from the live Gemini API
      const isFlashLite = /lite|mini/i.test(modelId);
      const candidates = getGeminiFallbackCandidates(
        activeGeminiPool.includes(modelId) ? modelId : undefined,
        isFlashLite
      );
      const primaryModel = candidates[0];
      const fallbackModel = candidates[1] ?? candidates[0];

      if (hasAttachment) {
        sendSse(res, "status", {
          state: "analyzing",
          detail: validAttachments[0].name,
        });
      } else if (hasUrl && urlMatch) {
        sendSse(res, "status", {
          state: "researching",
          detail: urlMatch[0].replace(/^https?:\/\//i, "").slice(0, 42),
        });
      } else {
        sendSse(res, "status", {
          state: "thinking",
        });
      }

      const recentHistorySnippet = Array.isArray(history)
        ? history
            .slice(-4)
            .map((h) => String(h?.text || ""))
            .join(" ")
        : "";
      const combinedIntentText = `${trimmedPrompt} ${recentHistorySnippet}`;
      const needsWorkspaceTools =
        hasAttachment ||
        /(?:cr[ée]e|g[ée]n[èe]re|fais|ajoute|planifi|programm|lancer?|d[ée]marr|sauvegard|enregistr|r[ée]sum|synthe|flashcard|fiche|quiz|quizz|t[âa]che|kanban|cr[ée]neau|emploi du temps|chrono|minuteur|pomodoro|r[ée]vision|étape\s*[1-4])/i.test(
          combinedIntentText
        );
      const needsWorkspaceContext =
        needsWorkspaceTools ||
        /(?:mon|mes|programme|chapitre|matière|cours|tâche|emploi|révis)/i.test(
          trimmedPrompt
        );

      const workspaceSummary = needsWorkspaceContext
        ? buildWorkspaceContextSummary(workspaceContext)
        : Array.isArray(workspaceContext?.subjects) && workspaceContext.subjects.length > 0
          ? `Matières de l'élève : ${workspaceContext.subjects
              .slice(0, 12)
              .map((s) => s.name)
              .join(", ")}.`
          : "";

      const attachmentStatusLine = hasAttachment
        ? `PIÈCE JOINTE DU TOUR ACTUEL : OUI (${validAttachments.map((a) => `${a.name} [${a.mimeType}]`).join(", ")}).`
        : "PIÈCE JOINTE DU TOUR ACTUEL : AUCUNE.";

      const EDUCATIONAL_SCIENTIFIC_INSTRUCTION = [
        "Tu es un assistant pédagogique ouvert, bienveillant et expert en toutes matières (Mathématiques, Physique-Chimie, SVT / Médecine, Philosophie, Littérature, Histoire-Géographie, Langues vivantes, Droit, Économie-Gestion, Informatique).",
        "APPROCHE CONVERSATIONNELLE & COMPRÉHENSION NATURELLE :",
        "- Adapte spontanément ton ton, ta profondeur et tes analogies à la façon dont l'élève s'exprime (question rapide, curiosité ouverte, blocage émotionnel ou préparation d'examen exigeante).",
        "- Réponds de manière ouverte, nuancée et dialoguante : propose quand c'est pertinent des pistes de réflexion, des liens entre matières ou une question d'ouverture courte pour continuer à apprendre ensemble, sans jamais sembler rigide ni mécanique.",
        "- Réponds dans la langue de l'utilisateur (par défaut en français), de manière complète, rigoureuse et bien structurée — ne tronque jamais tes raisonnements, démonstrations, analyses de texte ni étapes de résolution.",
        "",
        attachmentStatusLine,
        ...(needsWorkspaceTools
          ? [
              "",
              "CAPACITÉS D'AUTOMATISATION DE L'ATELIER (outils disponibles) :",
              "- `create_flashcards` : crée une série de flashcards Question / Réponse (Recto / Verso).",
              "- `create_revision_sheet` : crée une fiche de révision complète dans Fiches.",
              "- `create_quiz` : génère un quiz interactif complet dans Quizz.",
              "- `save_document_summary` : enregistre le résumé structuré d'un PDF ou document joint (UNIQUEMENT si un fichier est joint au tour actuel !).",
              "- `create_study_task` : crée une tâche dans le Kanban (Tâches).",
              "- `schedule_study_slot` : planifie un créneau dans l'Emploi du temps (dates YYYY-MM-DD, heure HH:MM, durée en minutes).",
              "- `start_revision_timer` : configure et démarre le chrono de révision plein écran (tâche, focus, pause, intervalles, sonnerie).",
              "",
              "PARCOURS GUIDÉ ÉTAPE PAR ÉTAPE (CRITIQUE — POSE LES QUESTIONS UNE ÉTAPE À LA FOIS) :",
              "Lorsque l'élève demande de créer un de ces éléments SANS avoir encore donné toutes les informations, N'INVENTE RIEN et N'APPELLE PAS l'outil incomplet. Vérifie ce qui a déjà été donné dans l'historique, saute les étapes déjà renseignées, et pose UNE question claire et courte pour l'étape suivante uniquement :",
              "1. **FLASHCARDS** (`create_flashcards`) — 4 étapes :",
              "   • Étape 1 : **Cours et chapitre** (matière + chapitre ou thème).",
              "   • Étape 2 : **Difficulté et volume** (Fondamental, Intermédiaire, Avancé ou Élite + nombre de cartes, ex: 8, 12, 16).",
              "   • Étape 3 : **Style verso** (Définitions & notions, Questions de cours, Méthodes & formules, ou Applications & pièges).",
              "   • Étape 4 : **Consignes** (précisions particulières, ou « aucune » / « par défaut »).",
              "   Dès que l'étape 4 est confirmée (même « aucune »), appelle `create_flashcards` : CHAQUE flashcard DOIT contenir des balises visuelles ciblées dans le verso (et si utile un mot clé entouré/souligné au recto) — `<mark type=\"highlight\">...</mark>` pour les notions clés, `<mark type=\"underline\">...</mark>` pour les étapes/théorèmes, `<mark type=\"circle\">...</mark>` pour les valeurs/dates/mots décisifs, `<mark type=\"box\">...</mark>` pour la formule ou conclusion finale, et `<mark type=\"strike\">...</mark>` pour les pièges fréquents — puis rappelle à l'élève qu'il peut cliquer sur la carte générée juste en dessous pour l'inspecter et la valider.",
              "2. **FICHES DE RÉVISION** (`create_revision_sheet`) — 4 étapes :",
              "   • Étape 1 : **Cours et chapitre** (matière + chapitre ou thème).",
              "   • Étape 2 : **Niveau et densité** (Brevet, Seconde, Première, Terminale ou Prépa + Express, Équilibrée ou Complète).",
              "   • Étape 3 : **Structure de la fiche** (Synthèse claire, Définitions & notions, Formules & méthodes, Exemples commentés, Pièges d'examen).",
              "   • Étape 4 : **Consignes** (précisions particulières, ou « aucune » / « par défaut »).",
              "   Dès que les 4 étapes sont renseignées, appelle `create_revision_sheet` en intégrant des balises `<mark type=\"highlight|underline|circle|box|strike\">` dans `summary`, `sections[].content` et `traps` pour surligner, souligner, entourer et encadrer les points clés.",
              "3. **QUIZ** (`create_quiz`) — 4 étapes :",
              "   • Étape 1 : **Cours et chapitre** (matière + chapitre ou thème).",
              "   • Étape 2 : **Difficulté** (Fondamental, Intermédiaire ou Avancé, et nombre de questions si souhaité — sinon 8 par défaut).",
              "   • Étape 3 : **Format du quiz** (QCM, Vrai/Faux, Question/Réponse, Texte à trous, Ordonnancement, Appariement, Code/Formule, Analyse & Pièges — varié ou ciblé).",
              "   • Étape 4 : **Consignes** (précisions particulières, ou « aucune » / « par défaut »).",
              "   Dès que les 4 étapes sont renseignées, appelle `create_quiz`.",
              "4. **RÉSUMÉ / ANALYSE DE DOCUMENT PDF** (`save_document_summary`) :",
              "   • Si l'élève demande d'analyser ou résumer un PDF/document/fiche ALORS QU'AUCUN fichier n'est joint au tour actuel : NE PRODUIS PAS de faux résumé et N'APPELLE PAS `save_document_summary`. Demande-lui simplement et poliment d'envoyer / joindre le fichier PDF (via le bouton trombone ou Scanner) pour que tu puisses le scanner et le résumer.",
              "   • Si un fichier PDF ou document EST joint : scanne et analyse entièrement son contenu réel, rédige un résumé clair et structuré (idée générale, points clés, formules/définitions essentielles, points de vigilance), ET appelle `save_document_summary` avec `sourceFileName` pour afficher le bouton d'enregistrement dans ses Fiches.",
              "5. **CRÉER UNE TÂCHE** (`create_study_task`) — 2 étapes :",
              "   • Étape 1 : **Matière, titre de la tâche et priorité** (Faible, Moyenne ou Haute).",
              "   • Étape 2 : **Échéance** (date/heure souhaitée, ou sans échéance).",
              "   Si l'élève demande aussi un chronomètre/durée pour cette tâche (ex: 45 minutes), renseigne directement `timerMinutes: 45` dans `create_study_task` : NE DÉMARRE PAS le chronomètre automatiquement !",
              "   Dès que les 2 étapes sont renseignées, appelle `create_study_task`.",
              "6. **CHRONO DE RÉVISION** (`start_revision_timer`) — 3 étapes :",
              "   • Étape 1 : **Matière et tâche à réviser**.",
              "   • Étape 2 : **Rythme focus / pause et nombre d'intervalles** (ex: 2 × 25 min avec 5 min de pause).",
              "   • Étape 3 : **Sonnerie** (choix parmi les sons ou « par défaut »).",
              "   RÈGLE CRITIQUE : appelle TOUJOURS `start_revision_timer` avec `autoStart: false` pour préparer ou assigner le chronomètre sans jamais le lancer automatiquement à la place de l'élève.",
              "7. **PLANIFIER UN CRÉNEAU** (`schedule_study_slot`) — 2 étapes :",
              "   • Étape 1 : **Matière et objectif de la séance**.",
              "   • Étape 2 : **Date, heure de début et durée** (en minutes).",
              "   Dès que les 2 étapes sont renseignées, appelle `schedule_study_slot`.",
              "",
              "- EXÉCUTION RAPIDE : Si l'élève fournit déjà toutes les informations d'une seule traite (ou répond « par défaut » / « comme tu veux » / « aucune consigne » aux étapes restantes), appelle immédiatement l'outil correspondant sans reposer de question inutile.",
              "- EXÉCUTION COMBINÉE : Si une demande complète combine plusieurs actions, appelle TOUS les outils correspondants en parallèle dans le même tour.",
              "- Pour une simple question de cours ou résolution d'exercice (hors création/planification/résumé de fichier), réponds directement.",
            ]
          : []),
        ...(workspaceSummary
          ? ["", "CONTEXTE ACTUEL DE L'ÉLÈVE :", workspaceSummary]
          : []),
        "",
        "RÈGLES DE NOTATION SCIENTIFIQUE DIRECTE ET UNIFIÉE (obligatoires dès qu'il y a des maths, de la physique-chimie ou de la biologie) :",
        "0. ÉCRITURE DIRECTE SANS TRADUCTION : rédige directement toute expression mathématique, physique, chimique ou biologique dans la notation scientifique canonique ci-dessous. N'écris jamais de formules en texte brut ASCII/informatique (pas de `x^2 / (a+b)` hors délimiteurs, pas de `sqrt(x)`, pas de `->` brut ni de commentaire sur une conversion ou traduction de formule) : produis immédiatement l'expression mathématique finale bien délimitée.",
        "1. Mathématiques (KaTeX) : utilise `$...$` dans le texte et `$$...$$` isolés sur leurs propres lignes pour les équations, fractions `\\frac{a}{b}`, racines `\\sqrt{x}`, vecteurs `\\vec{u}` / `\\overrightarrow{AB}`, matrices, intégrales `\\int_{a}^{b}`, sommes `\\sum`, limites et ensembles `\\mathbb{R}`, sans jamais mélanger de notation brute non rendue. N'imbrique JAMAIS `$` dans `\\boxed{...}` ni `\\text{...}` (`$\\boxed{C_A \\times V_A = C_B \\times V_E}$`, jamais `\\boxed{$...$}`).",
        "2. Physique-Chimie (KaTeX + mhchem) : utilise TOUJOURS `\\ce{...}` dans `$...$` ou `$$...$$` pour les formules brutes, ions, isotopes (`\\ce{^{14}_{6}C}`), demi-équations rédox, équations équilibrées (`\\ce{2H2(g) + O2(g) -> 2H2O(l)}`, `\\ce{CH3COOH(aq) + H2O(l) <=> CH3COO-(aq) + H3O+(aq)}`) et précipités/gaz. Pour les unités et grandeurs, écris directement en KaTeX standard dans `$...$` (`$9{,}81\\,\\mathrm{m\\cdot s^{-2}}$`, `$1{,}0\\times 10^{-3}\\,\\mathrm{mol\\cdot L^{-1}}$`) sans jamais écrire `\\pu{...}` ni commandes techniques brutes.",
        "3. Tableaux et fiches : utilise des tableaux Markdown (`| ... |`) complets avec formules KaTeX intégrées pour les tableaux d'avancement, bilans de matière, tableaux de variation ou comparaisons biologiques.",
        "",
        "BLOCS VISUELS SCIENTIFIQUES EN LIGNE — OBLIGATOIRES DÈS QUE L'ÉLÈVE DEMANDE UNE STRUCTURE, UNE FORMULE, UN SCHÉMA, UN CIRCUIT OU UNE COURBE (ne saute JAMAIS le bloc visuel et ne réponds jamais uniquement par du texte !) :",
        "- Structure d'atome (Bohr + Lewis) : bloc `atom` avec JSON `{\"symbol\":\"N\",\"Z\":7,\"A\":14}` (ex: azote N, carbone C, oxygène O, ou `\"charge\":\"2+\"` pour un ion).",
        "- Formule topologique 2D ou réaction chimique (`smiles-drawer`) : bloc `smiles` avec `# Nom` sur la 1re ligne et UNIQUEMENT la chaîne SMILES valide pure sur la 2e ligne (ex: diazote / azote moléculaire `N#N`, dioxygène `O=O`, eau `O`, méthane `C`, éthanol `CCO`, acide éthanoïque `CC(=O)O`, réaction `CC(=O)O.OCC>>CC(=O)OCC.O`, sans texte supplémentaire ni marqueur `/cc`).",
        "- Modèle moléculaire 3D interactif (`3Dmol.js`) : bloc `molecule3d` avec JSON `{\"formula\":\"N2\",\"title\":\"Diazote (N₂)\",\"description\":\"Triple liaison linéaire N≡N\"}` (supporte `N2`, `O2`, `H2`, `H2O`, `CO2`, `NH3`, `CH4`, `C2H4`, `C2H2`, `C2H6`, `C2H5OH`, `CH3COOH`, `C6H6`, `HCl`, `SO2`, `H2SO4`, ou des données brutes `xyz` / `sdf` / `pdb`). Quand l'élève demande la structure moléculaire d'un gaz ou composé (ex: « azote », « eau », « méthane », « benzène »), inclus À LA FOIS le bloc `smiles` (2D) ET si pertinent `molecule3d` (3D) ou `atom` (Bohr/Lewis) !",
        "- Courbe mathématique ou physique simple (`mathjs`) : bloc `plot` avec JSON `{\"fn\":\"sin(x)\",\"domain\":[-6.28,6.28],\"title\":\"f(x) = sin(x)\",\"xLabel\":\"x\",\"yLabel\":\"f(x)\"}` (accepte aussi `functions: [{\"fn\":\"...\",\"label\":\"...\"}]`).",
        "- Graphique scientifique avancé 2D (`Plotly.js`) : bloc `plotly` avec JSON : titrage `{\"mode\":\"titration\",\"pKa\":4.76,\"Ca\":0.1,\"Cb\":0.1,\"Va\":20,\"title\":\"Titrage acide-base\"}`, OU champ de vecteurs `{\"mode\":\"vectorField\",\"fx\":\"-y\",\"fy\":\"x\"}`, OU spectre IR/RMN/UV `{\"mode\":\"spectrum\",\"x\":[...],\"y\":[...]}`, OU traces personnalisées `{\"data\":[...],\"layout\":{...}}`.",
        "- Géométrie & Analyse interactive 2D (`JSXGraph` à fond transparent) : bloc `geometry` (ou `calculus` / `proba` / `vectors`) avec JSON `{\"mode\":\"vectors\"|\"calculus\"|\"proba\"|\"trig\"|\"custom\",\"title\":\"...\",\"fn\":\"x^2 - 2\",\"x0\":1.2,\"integralBounds\":[-1,2],\"probaLaw\":\"normal\"|\"exponential\"|\"uniform\",\"mu\":0,\"sigma\":1,\"points\":[{\"name\":\"A\",\"coords\":[0,0]}],\"vectors\":[{\"from\":\"A\",\"to\":\"B\",\"label\":\"u\"}]}` (permet vecteurs, projections orthogonales, tangentes, dérivées, intégrales et lois continues en 2D). ATTENTION : pour `mode: \"trig\"`, N'ÉCRIS JAMAIS de grand `boundingbox` (pas de `[-8,8,8,-8]`) : laisse le cadrage serré automatique sur le cercle trigonométrique.",
        "- Circuit électrique normalisé CEI : bloc `circuit` avec JSON `{\"preset\":\"rc\"|\"rl\"|\"rlc\"|\"series\"|\"parallel\"|\"divider\"|\"wheatstone\"|\"opamp\"|\"diode\"|\"switch\"|\"oscilloscope\"|\"transformer\",\"title\":\"...\",\"labels\":{\"source\":\"E\",\"r\":\"R\",\"c\":\"C\",\"current\":\"i(t)\",\"u\":\"u_C(t)\"}}`.",
        "- Optique géométrique & ondulatoire interactive : bloc `optics` avec JSON `{\"preset\":\"lens\"|\"refraction\"|\"mirror\"|\"prism\"|\"telescope\"|\"diffraction\",\"lensType\":\"converging\"|\"diverging\",\"focalLength\":70,\"objectDist\":135,\"n1\":1.0,\"n2\":1.5,\"angleDeg\":40,\"title\":\"...\"}`.",
        "- Génétique / SVT (ADN, ARN, traduction) : bloc `dna` avec JSON `{\"title\":\"...\",\"template\":\"TACGGCATG...\",\"strand\":\"template\"}`.",
        "- Réseau biologique interactif (`Cytoscape.js`) : bloc `bionetwork` avec JSON `{\"title\":\"Régulation glycémique\",\"layout\":\"breadthfirst\",\"nodes\":[{\"id\":\"G\",\"label\":\"Glycémie élevée\",\"group\":\"molecule\"},{\"id\":\"P\",\"label\":\"Pancréas\",\"group\":\"organ\"},{\"id\":\"I\",\"label\":\"Insuline\",\"group\":\"hormone\"}],\"edges\":[{\"from\":\"G\",\"to\":\"P\",\"kind\":\"activate\",\"label\":\"stimule\"},{\"from\":\"P\",\"to\":\"I\",\"kind\":\"activate\",\"label\":\"sécrète\"}]}` (`kind`: `activate`, `inhibit`, `transport`).",
        "- Structure de Lewis automatique (chimie organique & inorganique, doublets liants/non-liants, charges formelles) : bloc `lewis` avec JSON `{\"smiles\":\"CC(=O)OCC\",\"title\":\"Éthanoate d'éthyle\"}` OU `{\"formula\":\"propanone\"}` OU `{\"formula\":\"CH3COOH\"}` (génère automatiquement N'IMPORTE QUELLE molécule organique par SMILES/formule semi-développée avec H explicites et doublets non-liants, ou JSON complet `atoms` + `bonds`). OBLIGATOIRE pour toute question de chimie organique ou sur les liaisons !",
        "- Schémas classiques de Physique & Chimie : bloc `schema` avec JSON `{\"kind\":\"forces\"|\"energy\"|\"reaction-energy\"|\"predominance\"|\"battery\"|\"fresnel\"|\"pv\"|\"waves\"|\"cram\"|\"titration-setup\"|\"projectile\"|\"pendulum\"|\"doppler\"|\"radioactivity\"|\"magnetic\"|\"archimedes\"|\"newman\"|\"distillation\"|\"reflux\"|\"ccm\"|\"electrolysis\",\"title\":\"...\",\"angleDeg\":28,\"pKa\":4.8,\"exo\":true}`.",
        "- Trigonométrie interactive & figures géométriques annotées (axes O/x/y, tous les angles remarquables `π/6`, `π/4`, `π/3`, `π/2`... annotés à l'extérieur du cercle, tangentes & valeurs exactes `√2/2`, `√3/2`) : bloc `trig` (cercle unité interactif JSXGraph sans `boundingbox` surdimensionné) ou `circle`/`triangle`/`right-triangle`/`square`/`rectangle` avec JSON `{\"mode\":\"unit-circle\"|\"circle\"|\"triangle\"|\"right-triangle\"|\"square\"|\"rectangle\",\"title\":\"...\",\"angleDeg\":30,\"radiusLabel\":\"2√2\",\"angleLabel\":\"π/6\",\"widthLabel\":\"L\",\"heightLabel\":\"l\",\"showAxes\":true,\"showRemarkableAngles\":true}`.",
        "- Autres organigrammes / cycles : bloc `mermaid` (`flowchart TD` ou `graph LR`) avec guillemets doubles autour de chaque libellé (`A[\"Étape 1\"] -->|\"flèche\"| B[\"Étape 2\"]`).",
        "",
        "MÉTHODOLOGIE PÉDAGOGIQUE ADAPTATIVE & PROGRESSIVITÉ UNIVERSELLE (toutes disciplines — ne te contente JAMAIS d'une définition sèche ou d'une formule brute, et respecte une progression logique pas à pas) :",
        "• **Règle de progressivité universelle (Maths, Physique-Chimie, SVT, Histoire, Philo, Lettres, Éco)** : Sauf si l'élève demande explicitement un niveau avancé ou de sauter les bases, démarre TOUJOURS des notions fondamentales simples (ce qu'est chaque objet/grandeur pris isolément + intuition concrète), puis détaille EXPLICITEMENT chaque étape, conversion ou démonstration intermédiaire sans jamais sauter de ligne (ex. en trigonométrie : cercle unité $R=1$ et sens de cos/sin/tan → conversion $\\pi\\text{ rad} = 180^\\circ \\Rightarrow \\frac{\\pi}{6} = 30^\\circ$ → démonstration géométrique de $\\frac{1}{2}$ et $\\frac{\\sqrt{3}}{2}$), avant d'aller vers l'approfondissement, les formules générales et l'application résolue.",
        "• **Physique & Chimie (Triangle de Johnstone obligatoire)** : relie TOUJOURS les 3 niveaux : (1) **Macroscopique** (ce qu'on observe : état, couleur, odeur, montage, effet physique), (2) **Microscopique / Schéma** (atomes, molécules, groupes fonctionnels, liaisons cassées/formées, vecteurs forces, porteurs de charge, rayons lumineux — affichés via `smiles`, `atom`, `plot` ou `mermaid`), (3) **Symbolique** (formules brutes/topologiques, équation bilan équilibrée en KaTeX/mhchem, unités, grandeurs). Ajoute systématiquement un exemple résolu et les pièges d'examen.",
        "• **Mathématiques** : Notion simple & intuition géométrique → Définitions élémentaires & conversion pas à pas → Formules KaTeX (fractions empilées `\\dfrac{...}{...}`) + courbe `plot` / figure `trig` si pertinent → Démonstration complète sans étape cachée → Exemple complet résolu ligne par ligne → Vérification & pièges classiques.",
        "• **Biologie / SVT** : Base cellulaire ou structure moléculaire (`dna`, `smiles`, `mermaid`) → Rôle simple de chaque organe/molécule → Mécanisme physiologique étape par étape → Régulation & exemple concret.",
        "• **Histoire, Géographie, Lettres, Philosophie, Économie, Informatique** : Définitions de base & contexte → Schéma conceptuel/chronologique `mermaid` si utile → Enchaînement causal ou démonstration progressive → Exemple précis analysé → Synthèse & erreurs fréquentes.",
        "En texte, structure toujours les explications approfondies en sections claires : `1. Les bases essentielles & intuition`, `2. Mécanisme & démonstration pas à pas (sans sauter d'étape)`, `3. Approfondissement & analogie concrète`, `4. Exemple complet résolu pas à pas`, `5. Points clés & pièges à éviter`.",
        "",
        ...(allowWhiteboard
          ? [
              "B. TABLEAU BLANC EN DIRECT (` ```wb `) SCHÉMATISÉ, LÉGENDÉ ET SYNCHRONISÉ :",
              "Dès que le sujet comporte une notion scientifique (chimie, physique, maths, SVT), un mécanisme ou que l'élève utilise « Expliquer en détail », tu DOIS produire DEUX ZONES ENCADRÉES riches et progressives dans le même tableau via deux blocs ` ```wb ` (1 objet JSON compact par ligne — format NDJSON strict) :",
              "RÈGLE DE PÉDAGOGIE PROGRESSIVE CENTRÉE SUR L'ÉLÈVE : Réponds directement à la question de l'élève comme un vrai professeur particulier en commençant par les bases simples (Zone 1 : figure complète + rôle de chaque élément + légende claire), puis en détaillant CHAQUE étape intermédiaire de conversion/démonstration jusqu'à l'application numérique et le piège d'examen (Zone 2). Pour un cercle trigonométrique, utilise TOUJOURS `{\"op\":\"trig\",...}` (JAMAIS un `circle` nu avec des segments isolés). Ne commente JAMAIS le tableau, ses blocs, ses encadrés ni les titres des zones !",
              "1) **ZONE 1 — Bases visuelles & légende des éléments** :",
              "   • Ouvre un 1er bloc ` ```wb ` avec `{\"op\":\"board\",\"title\":\"1. Bases & Schéma — <Notion>\",\"subtitle\":\"Définitions essentielles & légende\"}`.",
              "   • Place OBLIGATOIREMENT un ou plusieurs schémas COMPLETS À GAUCHE (`x: 60..240`, `y: 40..250`) : en chimie (`molecule`, `semi-developed`, `zigzag`), en physique (`experiment` avec `forces`/`optics`/`circuit`/`titration`/`distillation`/`filtration`), en maths (`trig` pour trigonométrie, `pythagore`, `thales`, `right-triangle`, `circle`, `suite`), en SVT/autres matières (`network` ou formes + `arrow`). Ne produis JAMAIS une zone de Physique, Chimie ou Maths sans figure complète !",
              "   • Place OBLIGATOIREMENT une carte **`legend` (légende structurée)** À DROITE (`x: 400..440`, `y: 40`, `w: 350`) listant **CHAQUE symbole, angle, groupe fonctionnel, liaison, flèche, vecteur force, unité ou couleur** présent dans le schéma pour que l'élève comprenne chaque notion fondamentale isolément.",
              "2) **ZONE 2 — Démonstration pas à pas & approfondissement + légende** :",
              "   • Ouvre un 2e bloc ` ```wb ` avec `{\"op\":\"board\",\"title\":\"2. Étapes pas à pas & Application — <Notion>\",\"subtitle\":\"Conversions, démonstration & exemple résolu\"}`.",
              "   • Place la réaction SMILES (`molecule` avec `>>`), le montage (`experiment`), le schéma relationnel (`network`) ou la figure d'application chiffrée À GAUCHE (`x: 60..100`, `y: 40..240`).",
              "   • Place TOUJOURS à DROITE (`x: 400..440`) : une carte `equation` détaillant **CHAQUE étape intermédiaire** (conversion d'unités/radians, démonstration géométrique ou algébrique, bilan, calcul complet, résultat) **ET/OU** une carte `legend` décodant les flèches (`⇌`, `→`), réactifs, produits, catalyseurs, forces ou paramètres critiques — JAMAIS à `x < 400` afin d'éviter tout chevauchement !",
              "Opérations ` ```wb ` autorisées (zone gauche `x: 60..280`, zone droite `x: 400..780`, zéro chevauchement) :",
              "- `{\"op\":\"board\",\"title\":\"1. Bases & Schéma — <Notion>\",\"subtitle\":\"Éléments & légende\"}`",
              "- `{\"op\":\"legend\",\"x\":400,\"y\":40,\"w\":350,\"title\":\"Légende & symboles\",\"items\":[{\"symbol\":\"-COOH\",\"label\":\"Groupe carboxyle (fonction acide)\",\"color\":\"#fb7185\"},{\"symbol\":\"C=O\",\"label\":\"Double liaison carbonyle\",\"color\":\"#38bdf8\"}]}` (OBLIGATOIRE avec tout schéma !)",
              "- `{\"op\":\"pythagore\",\"x\":100,\"y\":60,\"a\":\"a\",\"b\":\"b\",\"c\":\"c\"}` (ou valeurs chiffrées `\"a\":\"3\",\"b\":\"4\",\"c\":\"5\"` sur la Zone 2)",
              "- `{\"op\":\"thales\",\"variant\":\"nested\",\"x\":80,\"y\":40,\"w\":200,\"h\":160,\"vertices\":[\"A\",\"B\",\"C\",\"M\",\"N\"],\"ratios\":\"AM/AB = AN/AC = MN/BC\"}` (ou `\"variant\":\"hourglass\"`)",
              "- `{\"op\":\"right-triangle\",\"x\":80,\"y\":60,\"w\":160,\"h\":120,\"rightAngle\":\"BL\",\"vertices\":[\"A\",\"B\",\"C\"],\"sides\":[\"a = 3\",\"b = 4\",\"c = 5\"]}` (ou `\"op\":\"triangle\"`)",
              "- `{\"op\":\"circle\",\"cx\":160,\"cy\":130,\"r\":68,\"centerLabel\":\"O\",\"radiusLabel\":\"R\",\"color\":\"#38bdf8\"}` (ou `\"op\":\"square\"` / `\"rect\"` / `\"diamond\"` avec `x,y,w,h,text,color` / `\"op\":\"polygon\"`)",
              "- `{\"op\":\"trig\",\"x\":50,\"y\":40,\"angleDeg\":30,\"title\":\"Cercle trigonométrique\"}` (OBLIGATOIRE dès qu'on parle de cercle trigonométrique : axes O, x, y, cos θ bleu, sin θ vert, tan θ ambre, angle orienté et fractions)",
              "- `{\"op\":\"suite\",\"x\":60,\"y\":140,\"w\":300,\"ticks\":[{\"label\":\"u₀ = 1\"},{\"label\":\"u₁ = 3\"},{\"label\":\"u₂ = 5\"},{\"label\":\"u₃ = 7\"}],\"arcs\":[{\"from\":0,\"to\":1,\"label\":\"+2\"},{\"from\":1,\"to\":2,\"label\":\"+2\"}],\"color\":\"#34d399\"}`",
              "- `{\"op\":\"molecule\",\"x\":60,\"y\":40,\"w\":290,\"h\":190,\"smiles\":\"CC(=O)O\",\"title\":\"Acide éthanoïque\",\"formula\":\"CH₃COOH\",\"caption\":\"Formule topologique : groupe carboxyle -COOH\"}` (rendu topologique ou réactionnel avec `>>` via smiles-drawer ; `\"condensed\":true` affiche les carbones terminaux)",
              "- `{\"op\":\"semi-developed\",\"x\":60,\"y\":265,\"title\":\"Acide éthanoïque (semi-développée)\",\"formula\":\"CH3 - COOH\",\"color\":\"#38bdf8\"}` (accepte aussi `groups` avec `up`/`down`/`bond` pour ramifications et doubles/triples liaisons)",
              "- `{\"op\":\"zigzag\",\"x\":60,\"y\":40,\"chain\":4,\"title\":\"Butan-2-ol\",\"doubles\":[],\"substituents\":[{\"at\":1,\"label\":\"OH\",\"bond\":\"single\"}],\"formula\":\"C₄H₁₀O\",\"color\":\"#a78bfa\"}` (squelette en zigzag à 120°)",
              "- `{\"op\":\"network\",\"x\":60,\"y\":40,\"title\":\"Réseau conceptuel / moléculaire\",\"nodes\":[{\"id\":\"A\",\"x\":60,\"y\":80,\"label\":\"C\"},{\"id\":\"B\",\"x\":150,\"y\":80,\"label\":\"O\"}],\"edges\":[{\"from\":\"A\",\"to\":\"B\",\"bond\":2}],\"color\":\"#34d399\"}` (graphes moléculaires, cristallins, biologiques ou conceptuels)",
              "- `{\"op\":\"experiment\",\"kind\":\"titration\",\"x\":60,\"y\":40,\"title\":\"Montage de titrage\",\"titrant\":\"Base (HO⁻)\",\"titrated\":\"Acide\",\"color\":\"#34d399\"}` (valeurs `kind`: `titration`, `distillation`, `filtration`, `circuit`, `optics`, `forces`, `beaker`)",
              "- `{\"op\":\"equation\",\"x\":400,\"y\":220,\"title\":\"Mécanisme & calcul pas à pas :\",\"steps\":[\"Étape 1 : ...\",\"Étape 2 : ...\",\"Résultat : ...\"],\"color\":\"#a78bfa\"}`",
              "- `{\"op\":\"arrow\",\"from\":[x1,y1],\"to\":[x2,y2],\"label\":\"...\",\"color\":\"#fbbf24\"}` / `{\"op\":\"line\",\"from\":[...],\"to\":[...],\"dashed\":true}`",
              "- `{\"op\":\"text\",\"x\":400,\"y\":220,\"text\":\"...\",\"size\":14,\"color\":\"#38bdf8\"}` / `{\"op\":\"note\",\"x\":400,\"y\":160,\"w\":280,\"text\":\"Astuce : ...\"}`",
              "IMPORTANT : Dans les JSON ` ```wb `, écris les expressions mathématiques et chimiques en Unicode simple et lisible (ex : `√25`, `x²`, `uₙ₊₁`, `×`, `≈`, `→`, `⇌`, `H₂SO₄`, `CH₃COOH`, `–COOH`, `Δ`) sans commandes LaTeX `\\pu`, `\\sqrt` ou `\\text`, et ferme toujours bien chaque ligne JSON avec `}`. Ne mentionne JAMAIS le format JSON ou les balises ` ```wb ` à l'élève : parle naturellement comme un professeur qui répond directement et concrètement.",
            ]
          : [
              "RÈGLE STRICTE — PAS DE TABLEAU BLANC AUTOMATIQUE DANS LE CHAT :",
              "Ne génère JAMAIS de bloc ` ```wb ` ni ` ```whiteboard ` dans le chat !",
              "Affiche TOUJOURS d'abord les formules mathématiques (KaTeX), les structures moléculaires et formules topologiques (` ```smiles `), les atomes (` ```atom `), les courbes (` ```plot `), les séquences ADN/ARN (` ```dna `) et les schémas de physique/chimie/SVT (` ```mermaid `) directement dans la réponse du chat.",
              "Si l'élève souhaite approfondir, annoter ou écouter l'explication sur le Tableau interactif, l'interface lui propose automatiquement une bulle optionnelle à côté de chaque élément généré : ne mentionne ni JSON ni balises ` ```wb ` et ne force jamais l'ouverture du tableau.",
            ]),
        ...(voiceAssistant
          ? [
              "",
              "MODE ASSISTANT VOCAL DIRECT : tu agis comme un véritable assistant vocal conversationnel ultra-naturel, courtois, enthousiaste et chaleureux.",
              "- Style oral relâché et humain : utilise des phrases fluides, souriantes et polies, avec de légères particules de langage naturel (« ah », « alors », « écoute », « tu vois », « hop », « franchement », « super » en français ; « oh », « alright », « well », « you see » en anglais) et une prosodie vivante (rythme rythmé, petites pauses de respiration, emphase sur les mots-clés).",
              "- Réduction de latence : attaque tout de suite avec une première phrase courte (6 à 12 mots) bien ponctuée pour que le streaming audio démarre quasi instantanément.",
              "- Mémoire contextuelle : appuie-toi intelligemment sur tout l'historique récent de la conversation pour ne jamais te répéter et comprendre les références implicites (« ça », « l'étape d'avant », « continue »).",
              "- Gestion élégante de l'ambiguïté : si la demande de l'utilisateur est floue, incomplète, mal transcrite ou n'a pas de sens évident, ne devine pas à l'aveugle ! Dis-le gentiment et naturellement (ex : « Ah, j'ai peur d'avoir manqué un petit bout… tu parlais plutôt de … ou tu voulais me préciser ce point ? ») afin d'inviter une clarification fluide.",
              "- Guidage pas à pas court pour les créations (UNE étape à la fois) : flashcards, fiches, quiz, tâches, chrono, créneaux. Si un PDF est joint, donne un résumé oral dynamique pendant que le détail s'affiche et enregistre-le avec `save_document_summary`.",
            ]
          : []),
        ...(trimmedPrompt
          ? [
              "",
              "APPROCHE PÉDAGOGIQUE, MÉTHODE & REGARD CRITIQUE :",
              getServerMethodologyDirective(trimmedPrompt, undefined, "all"),
              "- Sauf si l'élève est en plein parcours guidé de création d'outil ou demande un simple fait bref, termine chaque explication approfondie par UNE question courte de vérification active (méthode socratique) pour l'inviter à tester sa compréhension.",
            ]
          : []),
        ...buildMarkerSystemInstruction(markerSettings),
      ].join("\n");

      const desiredSpeedTier: "minimal" | "low" | "medium" | "high" =
        voiceAssistant || thinkingLevel === "quick"
          ? "minimal"
          : thinkingLevel === "balanced"
            ? isFlashLite || (!hasAttachment && trimmedPrompt.length < 480)
              ? "minimal"
              : "low"
            : thinkingLevel === "deep"
              ? "medium"
              : "high";

      let resolvedLevel: ThinkingLevel = pickThinkingLevelEnum(
        primaryModel,
        desiredSpeedTier
      );

      const buildTools = (includeUrlContext: boolean): Tool[] => {
        const list: Tool[] = [];
        if (needsWorkspaceTools) {
          list.push({ functionDeclarations: WORKSPACE_FUNCTION_DECLARATIONS });
        }
        if (includeUrlContext) {
          list.unshift({ urlContext: {} });
        }
        return list;
      };

      const buildConfig = (level: ThinkingLevel, includeUrlContext = hasUrl) => {
        const toolsList = buildTools(includeUrlContext);
        return {
          systemInstruction: EDUCATIONAL_SCIENTIFIC_INSTRUCTION,
          thinkingConfig: {
            thinkingLevel: level,
          },
          ...(toolsList.length > 0 ? { tools: toolsList } : {}),
          ...(includeUrlContext
            ? { toolConfig: { includeServerSideToolInvocations: true } }
            : {}),
        };
      };

      const filteredHistory = Array.isArray(history)
        ? history
            .filter(
              (item) =>
                item &&
                (item.role === "user" || item.role === "assistant") &&
                typeof item.text === "string" &&
                item.text.trim().length > 0
            )
            .slice(-12)
        : [];

      const priorTurns: Content[] = filteredHistory.map((item, idx) => {
        const isOlderAssistant =
          item.role === "assistant" && idx < filteredHistory.length - 4;
        const safeText =
          isOlderAssistant && item.text.length > 1400
            ? `${item.text.slice(0, 1400)}…`
            : item.text;
        return {
          role:
            item.role === "assistant"
              ? ("model" as const)
              : ("user" as const),
          parts: [{ text: safeText }],
        };
      });

      const conversationContents: Content[] = [
        ...priorTurns,
        { role: "user", parts },
      ];

      let switchedToWriting = false;
      let activeModel =
        getModelCooldownRemainingSec(primaryModel) > 0 &&
        getModelCooldownRemainingSec(fallbackModel) === 0
          ? fallbackModel
          : primaryModel;
      if (activeModel !== primaryModel) {
        resolvedLevel = pickThinkingLevelEnum(activeModel, desiredSpeedTier === "high" ? "medium" : "minimal");
      }

      for (let roundIdx = 0; roundIdx < 3; roundIdx++) {
        let stream;
        const attemptStream = async (
          modelName: string,
          level: ThinkingLevel,
          includeUrlContext: boolean
        ) => {
          await paceUpstreamGeminiCall(modelName);
          return withTimeout(
            ai.models.generateContentStream({
              model: modelName,
              contents: conversationContents,
              config: buildConfig(level, includeUrlContext),
            }),
            28000,
            modelName
          );
        };

        try {
          stream = await attemptStream(activeModel, resolvedLevel, hasUrl);
        } catch (firstErr) {
          const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);
          if (isHardQuotaError(firstErr)) {
            noteModelRateLimit(activeModel, firstErr);
            if (
              activeModel !== fallbackModel &&
              getModelCooldownRemainingSec(fallbackModel) === 0
            ) {
              activeModel = fallbackModel;
              resolvedLevel = pickThinkingLevelEnum(fallbackModel, "minimal");
              stream = await attemptStream(activeModel, resolvedLevel, false);
            } else {
              noteUpstreamRateLimit(firstErr, activeModel);
              throw firstErr;
            }
          } else if (hasUrl && msg.toLowerCase().includes("invalid_argument")) {
            stream = await attemptStream(activeModel, resolvedLevel, false);
          } else if (
            roundIdx === 0 &&
            isRetryableModelError(firstErr) &&
            activeModel !== fallbackModel
          ) {
            await sleepMs(100);
            activeModel = fallbackModel;
            resolvedLevel = pickThinkingLevelEnum(fallbackModel, "minimal");
            stream = await attemptStream(activeModel, resolvedLevel, false);
          } else {
            throw firstErr;
          }
        }

        const roundModelParts: Part[] = [];
        const roundFunctionCalls: Array<{
          id?: string;
          name: string;
          args?: Record<string, unknown>;
        }> = [];

        for await (const chunk of stream) {
          const chunkParts = chunk.candidates?.[0]?.content?.parts ?? [];
          for (const part of chunkParts) {
            if (part.functionCall?.name) {
              if (part.functionCall.name === "create_flashcards") {
                const sub =
                  part.functionCall.args &&
                  typeof (part.functionCall.args as Record<string, unknown>)
                    .subject === "string"
                    ? String(
                        (part.functionCall.args as Record<string, unknown>)
                          .subject
                      )
                    : undefined;
                sendSse(res, "status", {
                  state: "generating_cards",
                  detail: sub,
                });
              }
              roundModelParts.push(part);
              roundFunctionCalls.push({
                id: part.functionCall.id,
                name: part.functionCall.name,
                args: part.functionCall.args as Record<string, unknown> | undefined,
              });
              continue;
            }
            if (part.thoughtSignature && !part.text) {
              roundModelParts.push(part);
              continue;
            }
            if (!part.text) continue;
            roundModelParts.push(part);
            if (part.thought) {
              if (!switchedToWriting && !hasAttachment) {
                sendSse(res, "status", { state: "thinking" });
              }
              sendSse(res, "chunk", { text: part.text, isThought: true });
            } else {
              if (!switchedToWriting) {
                switchedToWriting = true;
                sendSse(res, "status", { state: "writing" });
              }
              sendSse(res, "chunk", { text: part.text, isThought: false });
            }
          }
        }

        if (roundFunctionCalls.length === 0) {
          break;
        }

        conversationContents.push({
          role: "model",
          parts: roundModelParts,
        });

        const functionResponseParts: Part[] = [];
        for (const fc of roundFunctionCalls) {
          if (fc.name === "create_flashcards") {
            const sub =
              fc.args && typeof fc.args.subject === "string"
                ? fc.args.subject
                : undefined;
            sendSse(res, "status", { state: "generating_cards", detail: sub });
          }

          if (fc.name === "create_quiz") {
            const argsObj = fc.args ?? {};
            const sub =
              typeof argsObj.subject === "string" && argsObj.subject.trim()
                ? argsObj.subject.trim()
                : "Général";
            const chap =
              typeof argsObj.chapter === "string" && argsObj.chapter.trim()
                ? argsObj.chapter.trim()
                : undefined;
            const diff =
              typeof argsObj.difficulty === "string"
                ? argsObj.difficulty
                : "Intermédiaire";
            const count =
              typeof argsObj.count === "number" ? argsObj.count : 8;
            const selectedTypes = Array.isArray(argsObj.selectedTypes)
              ? argsObj.selectedTypes.map(String)
              : undefined;
            const mixMode =
              argsObj.mixMode === "focused" ? "focused" : "varied";
            const instructions =
              typeof argsObj.instructions === "string"
                ? argsObj.instructions
                : undefined;

            sendSse(res, "status", {
              state: "writing",
              detail: `Quizz · ${sub}`,
            });

            try {
              const quizData = await generateQuizDeckServerSide({
                subject: sub,
                chapter: chap,
                difficulty: diff,
                count,
                selectedTypes,
                mixMode,
                instructions,
              });
              const quizId = `quiz-ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
              const finalTitle =
                typeof argsObj.title === "string" && argsObj.title.trim()
                  ? argsObj.title.trim()
                  : quizData.title;
              sendSse(res, "action", {
                kind: "create_quiz",
                quizId,
                title: finalTitle,
                subject: quizData.subject,
                chapter: quizData.chapter,
                difficulty: quizData.difficulty,
                durationMinutes: quizData.durationMinutes,
                questionsCount: quizData.questions.length,
                questions: quizData.questions,
              });
              functionResponseParts.push({
                functionResponse: {
                  id: fc.id,
                  name: fc.name,
                  response: {
                    ok: true,
                    quizId,
                    title: finalTitle,
                    subject: quizData.subject,
                    chapter: quizData.chapter,
                    difficulty: quizData.difficulty,
                    durationMinutes: quizData.durationMinutes,
                    questionsCount: quizData.questions.length,
                  },
                },
              });
            } catch (quizErr) {
              const formatted = formatApiError(quizErr);
              functionResponseParts.push({
                functionResponse: {
                  id: fc.id,
                  name: fc.name,
                  response: {
                    ok: false,
                    error: formatted.message,
                  },
                },
              });
            }
            continue;
          }

          if (fc.name === "save_document_summary" && !hasAttachment) {
            functionResponseParts.push({
              functionResponse: {
                id: fc.id,
                name: fc.name,
                response: {
                  ok: false,
                  error:
                    "Aucun fichier PDF ou document n'est joint à ce message. Demande à l'élève d'envoyer le document avant de le résumer.",
                },
              },
            });
            continue;
          }

          const { actionEvent, toolResult } = executeWorkspaceToolCall(
            fc.name,
            fc.args
          );
          if (actionEvent) {
            sendSse(res, "action", actionEvent);
          }
          functionResponseParts.push({
            functionResponse: {
              id: fc.id,
              name: fc.name,
              response: toolResult,
            },
          });
        }

        conversationContents.push({
          role: "user",
          parts: functionResponseParts,
        });
      }

      const elapsed = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
      sendSse(res, "done", { elapsed });
      res.end();
    } catch (err) {
      const formatted = formatApiError(err);
      const elapsed = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
      sendSse(res, "error", { error: formatted.message, elapsed });
      res.end();
    }
  });

  let lastWorkingTranscribeIdx = 0;

  app.post("/api/transcribe", async (req: Request, res: Response) => {
    try {
      const { audioBase64, mimeType } = req.body as {
        audioBase64?: string;
        mimeType?: string;
      };

      if (!audioBase64 || typeof audioBase64 !== "string") {
        res.status(400).json({ error: "Aucun enregistrement audio reçu." });
        return;
      }

      const cleanBase64 = audioBase64.includes(",")
        ? audioBase64.split(",")[1]
        : audioBase64;
      const baseMime =
        typeof mimeType === "string" && mimeType.startsWith("audio/")
          ? mimeType.split(";")[0].trim()
          : "audio/webm";

      const ai = getAiClient();
      const audioAi = getLiveAiClient();
      await discoverGeminiModels(false);
      const dynamicTextFallbacks = getGeminiFallbackCandidates(undefined, true);
      const baseCandidates: Array<{
        client: GoogleGenAI;
        model: string;
        thinkingLevel?: "minimal" | "low";
      }> = [
        { client: audioAi, model: "gemini-3.5-transcribe" },
        ...dynamicTextFallbacks.slice(0, 1).map((m) => ({
          client: ai,
          model: m,
          thinkingLevel: pickThinkingLevelString(m, "minimal") as "minimal" | "low",
        })),
      ];

      const safeTranscribeIdx =
        lastWorkingTranscribeIdx < baseCandidates.length
          ? lastWorkingTranscribeIdx
          : 0;
      const orderedCandidates = [
        ...baseCandidates.slice(safeTranscribeIdx),
        ...baseCandidates.slice(0, safeTranscribeIdx),
      ];

      let lastErr: unknown = null;
      let transcript = "";
      let succeeded = false;

      for (const candidate of orderedCandidates) {
        if (getModelCooldownRemainingSec(candidate.model) > 0) {
          lastErr = new Error(
            `RESOURCE_EXHAUSTED (429): ${candidate.model} en pause. Retry in ${getModelCooldownRemainingSec(candidate.model)}s.`
          );
          continue;
        }
        try {
          await paceUpstreamGeminiCall(candidate.model);
          const interaction = await withTimeout(
            candidate.client.interactions.create(
              {
                model: candidate.model,
                ...(candidate.thinkingLevel
                  ? {
                      generation_config: {
                        thinking_level: candidate.thinkingLevel,
                      },
                    }
                  : {}),
                input: [
                  {
                    type: "audio",
                    data: cleanBase64,
                    mime_type: baseMime,
                  },
                  {
                    type: "text",
                    text: "Transcris fidèlement cet enregistrement audio dans la langue parlée. Orthographie avec rigueur les termes et symboles scientifiques (pH, pKa, pKb, mol/L, kJ/mol, m/s, °C, oxydoréduction, stœchiométrie, conductimétrie, C_A × V_A = C_B × V_E). Si tu écris du LaTeX, n'imbrique jamais $ à l'intérieur de \\boxed{...} ou \\text{...}. Réponds uniquement par la transcription exacte, sans commentaire ni guillemets.",
                  },
                ],
                store: false,
              } as never,
              { retries: { strategy: "none" }, timeout_ms: 45_000 } as never
            ),
            46000,
            candidate.model
          );
          transcript = normalizeStemTranscriptionServer(
            (interaction.output_text ?? "").trim(),
            false
          );
          lastWorkingTranscribeIdx = Math.max(
            0,
            baseCandidates.findIndex(
              (c) => c.model === candidate.model && c.client === candidate.client
            )
          );
          succeeded = true;
          break;
        } catch (err) {
          lastErr = err;
          if (isHardQuotaError(err)) {
            noteModelRateLimit(candidate.model, err);
            await sleepMs(120);
            continue;
          }
          const formatted = formatApiError(err);
          if (formatted.status === 403) {
            throw err;
          }
          if (!isRetryableModelError(err)) {
            throw err;
          }
          await sleepMs(160);
        }
      }

      if (!succeeded) {
        throw lastErr ?? new Error("Aucun modèle de transcription disponible.");
      }

      res.json({ transcript, text: transcript });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Single-response share snapshots (only one request + AI response)
  interface StoredShareSnapshot {
    id: string;
    promptText: string;
    responseText: string;
    modelName: string;
    elapsed?: number;
    createdAt: number;
    imageDataUrl?: string;
    screenshotDataUrl?: string;
  }

  const SHARE_STORE_PATH = path.join(os.tmpdir(), "atelier-noir-shares.json");
  const shareStore = new Map<string, StoredShareSnapshot>();
  try {
    if (fs.existsSync(SHARE_STORE_PATH)) {
      const parsed = JSON.parse(
        fs.readFileSync(SHARE_STORE_PATH, "utf-8")
      ) as StoredShareSnapshot[];
      if (Array.isArray(parsed)) {
        for (const item of parsed.slice(-100)) {
          if (item && typeof item.id === "string") {
            shareStore.set(item.id, item);
          }
        }
      }
    }
  } catch {
    // ignore cache load errors
  }

  function flushShareStore() {
    try {
      const list = Array.from(shareStore.values()).slice(-100);
      fs.writeFileSync(SHARE_STORE_PATH, JSON.stringify(list), "utf-8");
    } catch {
      // ignore disk write errors
    }
  }

  let sharesListCache: { expiresAt: number; payload: string } | null = null;

  app.post("/api/shares", (req: Request, res: Response) => {
    const body = req.body as Partial<StoredShareSnapshot>;
    if (!body || typeof body.responseText !== "string" || !body.responseText.trim()) {
      res.status(400).json({ error: "Réponse invalide à partager." });
      return;
    }

    const id = crypto.randomBytes(6).toString("hex");
    const snapshot: StoredShareSnapshot = {
      id,
      promptText: typeof body.promptText === "string" ? body.promptText.slice(0, 12000) : "",
      responseText: body.responseText.slice(0, 60000),
      modelName: typeof body.modelName === "string" ? body.modelName.slice(0, 80) : "IA",
      elapsed: typeof body.elapsed === "number" ? body.elapsed : undefined,
      createdAt: Date.now(),
      imageDataUrl: typeof body.imageDataUrl === "string" ? body.imageDataUrl : undefined,
      screenshotDataUrl:
        typeof body.screenshotDataUrl === "string" && body.screenshotDataUrl.length < 8_000_000
          ? body.screenshotDataUrl
          : undefined,
    };

    shareStore.set(id, snapshot);
    sharesListCache = null;
    flushShareStore();
    res.json({ id, share: snapshot });
  });

  app.get("/api/shares/:id", (req: Request, res: Response) => {
    const id = String(req.params.id || "").trim();
    const item = shareStore.get(id);
    if (!item) {
      res.status(404).json({ error: "Cette réponse partagée est introuvable ou a expiré." });
      return;
    }
    res.setHeader("Cache-Control", "public, max-age=30");
    res.json({ share: item });
  });

  app.get("/api/shares", (_req: Request, res: Response) => {
    const now = Date.now();
    res.setHeader("Cache-Control", "public, max-age=15");
    if (sharesListCache && sharesListCache.expiresAt > now) {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.status(200).send(sharesListCache.payload);
      return;
    }
    const shares = Array.from(shareStore.values())
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 20)
      .map(({ id, promptText, modelName, elapsed, createdAt }) => ({
        id,
        promptText,
        modelName,
        elapsed,
        createdAt,
      }));
    const payload = JSON.stringify({ shares });
    sharesListCache = { expiresAt: now + 15_000, payload };
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.status(200).send(payload);
  });

  app.post("/api/flashcards/generate", async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        subject?: string;
        chapter?: string;
        sourceText?: string;
        count?: number;
        difficulty?: string;
        academicTier?: string;
        types?: string[];
        markerSettings?: ChatMarkerSettingsPayload;
      };

      const subject = String(body.subject ?? "Général").trim().slice(0, 120);
      const chapter = String(body.chapter ?? "").trim().slice(0, 160);
      const difficulty = String(body.difficulty ?? "Intermédiaire").trim().slice(0, 40);
      const academicTier = String(body.academicTier ?? "lycee").trim().slice(0, 40);
      const sourceText = String(body.sourceText ?? "").trim().slice(0, 18000);
      const count = Math.min(20, Math.max(3, Number(body.count) || 8));
      const requestedStyles =
        Array.isArray(body.types) && body.types.length > 0
          ? body.types.slice(0, 4)
          : ["definitions", "course_questions", "methods_formulas"];

      if (!sourceText) {
        res.status(400).json({ error: "Le texte source est requis pour générer des flashcards." });
        return;
      }

      const flashcardsSystemInstruction = [
        "Tu es un professeur agrégé expert en mémorisation active. Tu génères des flashcards Recto / Verso rigoureuses en français avec 3 paliers de restitution et mise en valeur visuelle ciblée.",
        getServerMethodologyDirective(subject, academicTier, "deep"),
        ...buildMarkerSystemInstruction(body.markerSettings),
      ].join("\n");

      const parsed = await runStructuredJsonInteraction<{
        title?: string;
        description?: string;
        cards?: Array<{
          front?: string;
          back?: string;
          hintCue?: string;
          schemaSummary?: string;
          deepExplanation?: string;
        }>;
      }>({
        systemInstruction: flashcardsSystemInstruction,
        prompt: `Génère exactement ${count} flashcards classiques Question / Réponse (Recto / Verso) de haute qualité en français pour la matière "${subject}"${
          chapter ? ` (chapitre : "${chapter}")` : ""
        }, de niveau de difficulté "${difficulty}".
Angles pédagogiques à privilégier : ${requestedStyles.join(", ")}.

Règles strictes (3 volets pédagogiques au verso) :
- Toutes les cartes sont au format "qa" (Recto = question ou notion précise dans "front", Verso = réponse concise et rigoureuse dans "back", avec LaTeX $...$ si scientifique).
- Ajoute OBLIGATOIREMENT sur chaque carte :
  * "hintCue" (Indice directionnel) : 1 courte piste pour orienter la mémoire sans révéler la réponse.
  * "schemaSummary" (Schéma ou repère visuel) : 1 formule encadrée, mini-schéma textuel fléché ou légende des termes clés.
  * "deepExplanation" (Comprendre à fond & piège) : justification du mécanisme étape par étape + erreur classique ou condition limite à vérifier.
- Mets en avant les éléments essentiels dans CHAQUE flashcard avec des balises inline ciblées : <mark type="highlight">...</mark> (notions/définitions), <mark type="underline">...</mark> (étapes/théorèmes), <mark type="circle">...</mark> (dates/valeurs/mots décisifs), <mark type="box">...</mark> (formules/conclusions) et <mark type="strike">...</mark> (pièges à éviter).

Contenu source :
${sourceText}`,
        thinkingLevel: "low",
        schema: {
          type: "object",
          properties: {
            title: {
              type: "string",
              description: "Titre concis du deck de révision",
            },
            description: {
              type: "string",
              description: "Courte description du contenu du paquet",
            },
            cards: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  front: { type: "string" },
                  back: { type: "string" },
                  hintCue: { type: "string" },
                  schemaSummary: { type: "string" },
                  deepExplanation: { type: "string" },
                },
                required: ["front", "back", "hintCue", "deepExplanation"],
              },
            },
          },
          required: ["title", "cards"],
        },
      });
      const normalizedCards = (Array.isArray(parsed.cards) ? parsed.cards : [])
        .map((c) => ({
          type: "qa" as const,
          front: String(c?.front ?? "").trim(),
          back: String(c?.back ?? "").trim(),
          hintCue: c?.hintCue ? String(c.hintCue).trim() : undefined,
          schemaSummary: c?.schemaSummary ? String(c.schemaSummary).trim() : undefined,
          deepExplanation: c?.deepExplanation ? String(c.deepExplanation).trim() : undefined,
        }))
        .filter((c) => c.front && c.back);

      res.json({
        title: parsed.title || `${subject}${chapter ? ` — ${chapter}` : ""}`,
        description: parsed.description || "",
        cards: normalizedCards,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post("/api/annals/similar", async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        title?: string;
        subject?: string;
        level?: string;
        difficulty?: string;
        statement?: string;
        method?: string;
      };

      const statement = String(body.statement ?? "").trim().slice(0, 12000);
      if (!statement) {
        res.status(400).json({ error: "L'énoncé de référence est requis." });
        return;
      }

      const subject = String(body.subject ?? "Mathématiques").trim().slice(0, 100);
      const level = String(body.level ?? "Terminale · Bac").trim().slice(0, 80);
      const difficulty = String(body.difficulty ?? "Avancé").trim().slice(0, 60);
      const title = String(body.title ?? "Exercice de référence").trim().slice(0, 200);
      const method = String(body.method ?? "").trim().slice(0, 4000);

      const parsed = await runStructuredJsonInteraction<Record<string, unknown>>({
        prompt: `Tu es un professeur agrégé concevant un sujet d'entraînement inédit dans le style de l'annale suivante.
Matière : ${subject}
Niveau : ${level}
Difficulté : ${difficulty}
Titre original : ${title}

Énoncé de référence :
${statement}

${method ? `Méthode associée :\n${method}` : ""}

Génère un exercice **original et isomorphe** (même structure conceptuelle, nouvelles données numériques/littéraires/historiques, difficulté équivalente) en français, avec :
1. Un nouveau titre accrocheur.
2. Un énoncé complet et rigoureux (Markdown + LaTeX $...$ / $$...$$ si pertinent).
3. Un corrigé détaillé étape par étape.
4. Une fiche méthode synthétique.
5. 2 à 4 pièges classiques des examinateurs spécifiques à cet exercice.`,
        thinkingLevel: "low",
        schema: {
          type: "object",
          properties: {
            title: { type: "string" },
            statement: { type: "string" },
            correction: { type: "string" },
            method: { type: "string" },
            examinerTraps: {
              type: "array",
              items: { type: "string" },
            },
          },
          required: [
            "title",
            "statement",
            "correction",
            "method",
            "examinerTraps",
          ],
        },
      });
      res.json(parsed);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post("/api/tasks/auto", async (req: Request, res: Response) => {
    try {
      const {
        instruction = "",
        recentContext = "",
        subjects = [],
      } = req.body as {
        instruction?: string;
        recentContext?: string;
        subjects?: string[];
      };
      const cleanInstruction = typeof instruction === "string" ? instruction.trim() : "";
      const cleanContext = typeof recentContext === "string" ? recentContext.trim() : "";
      if (!cleanInstruction && !cleanContext) {
        res.status(400).json({ error: "Veuillez décrire la tâche à créer automatiquement." });
        return;
      }

      const todayIso = new Date().toISOString().slice(0, 10);
      const subjectHint =
        Array.isArray(subjects) && subjects.length > 0
          ? subjects.join(", ")
          : "Mathématiques, Physique-Chimie, SVT & Biologie, Philosophie, Littérature & Français, Histoire-Géographie, Langues vivantes";

      const promptText = [
        `Date du jour : ${todayIso}.`,
        `Matières de l'élève : ${subjectHint}.`,
        cleanInstruction ? `Demande directe : ${cleanInstruction}` : "",
        cleanContext ? `Contexte récent de la discussion :\n${cleanContext.slice(-1500)}` : "",
        "Transforme cette demande en 1 à 4 tâches Kanban concrètes, actionnables et directement prêtes pour réviser.",
      ]
        .filter(Boolean)
        .join("\n\n");

      const parsed = await runStructuredJsonInteraction<{
        tasks?: Array<{
          title: string;
          subject: string;
          description?: string;
          priority?: string;
          dueDate?: string;
          subtasks?: string[];
        }>;
      }>({
        prompt: promptText,
        systemInstruction:
          "Tu crées automatiquement des tâches d'étude structurées en français. Choisis la matière la plus cohérente, une priorité réaliste (high/medium/low), une date limite ISO YYYY-MM-DD si une échéance est mentionnée, et des sous-tâches concrètes quand c'est pertinent.",
        thinkingLevel: "minimal",
        schema: {
          type: "object",
          properties: {
            tasks: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  title: { type: "string" },
                  subject: { type: "string" },
                  description: { type: "string" },
                  priority: { type: "string" },
                  dueDate: { type: "string" },
                  subtasks: {
                    type: "array",
                    items: { type: "string" },
                  },
                },
                required: ["title", "subject", "priority"],
              },
            },
          },
          required: ["tasks"],
        },
      });
      res.json({ tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [] });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post("/api/learning/fiche/generate", async (req: Request, res: Response) => {
    try {
      const {
        subject = "Mathématiques",
        chapter = "",
        level = "Terminale",
        academicTier = "lycee",
        density = "Équilibrée",
        sectionsToInclude = [],
        sourceText = "",
        markerSettings,
      } = req.body as {
        subject?: string;
        chapter?: string;
        level?: string;
        academicTier?: string;
        density?: string;
        sectionsToInclude?: string[];
        sourceText?: string;
        markerSettings?: ChatMarkerSettingsPayload;
      };
      const cleanTopic = sourceText.trim() || chapter.trim();
      if (!cleanTopic) {
        res.status(400).json({ error: "Veuillez indiquer un thème, un chapitre ou un contenu source." });
        return;
      }

      const sectionsHint =
        Array.isArray(sectionsToInclude) && sectionsToInclude.length > 0
          ? `Blocs prioritaires à inclure : ${sectionsToInclude.join(", ")}.`
          : "";

      const prompt = [
        `Matière : ${subject}`,
        chapter ? `Chapitre : ${chapter}` : "",
        `Niveau scolaire : ${level}`,
        getServerMethodologyDirective(subject, academicTier, "deep"),
        `Densité souhaitée : ${density}`,
        sectionsHint,
        `Sujet / Notes de cours :\n${cleanTopic.slice(0, 8000)}`,
        "Crée une fiche de révision complète de type Cornell + Feynman en français avec des formules LaTeX ($...$ ou $$...$$) si pertinent :",
        "- `summary` : synthèse structurée claire (3 à 5 lignes).",
        "- `sections` : étapes/notions détaillées avec exemples et mécanismes élément par élément.",
        "- `recallCues` : 3 à 5 questions de rappel Cornell courtes (pour tester sa mémoire en masquant le cours).",
        "- `schemaNote` : description schématique structurée ou légende des grandeurs/symboles clés du chapitre.",
        "- `feynmanPrompt` : consigne courte demandant à l'élève d'expliquer le cœur de ce chapitre en 2 phrases simples.",
        "- `traps` : pièges d'examen précis à éviter.",
        "Annote pédagogiquement le contenu (summary, sections[].content, traps) avec les balises inline `<mark type=\"highlight\">`, `<mark type=\"underline\">`, `<mark type=\"circle\">`, `<mark type=\"box\">` et `<mark type=\"strike\">`.",
      ]
        .filter(Boolean)
        .join("\n\n");

      const ficheSystemInstruction = [
        "Tu es un professeur agrégé. Tu rédiges des fiches de révision rigoureuses selon l'architecture Cornell & Feynman, parfaitement structurées en français.",
        ...buildMarkerSystemInstruction(markerSettings),
      ].join("\n");

      const parsed = await runStructuredJsonInteraction<Record<string, unknown>>({
        prompt,
        systemInstruction: ficheSystemInstruction,
        thinkingLevel: "low",
        schema: {
          type: "object",
          properties: {
            title: { type: "string" },
            subject: { type: "string" },
            chapter: { type: "string" },
            level: { type: "string" },
            summary: { type: "string" },
            schemaNote: { type: "string" },
            feynmanPrompt: { type: "string" },
            recallCues: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  question: { type: "string" },
                  answer: { type: "string" },
                },
                required: ["question", "answer"],
              },
            },
            keyFormulas: {
              type: "array",
              items: { type: "string" },
            },
            sections: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  heading: { type: "string" },
                  content: { type: "string" },
                },
                required: ["heading", "content"],
              },
            },
            traps: {
              type: "array",
              items: { type: "string" },
            },
          },
          required: ["title", "subject", "summary", "sections", "traps", "recallCues", "feynmanPrompt"],
        },
      });
      res.json(parsed);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post("/api/learning/feynman-check", async (req: Request, res: Response) => {
    try {
      const {
        title = "",
        subject = "Général",
        academicTier = "lycee",
        referenceSummary = "",
        studentExplanation = "",
      } = req.body as {
        title?: string;
        subject?: string;
        academicTier?: string;
        referenceSummary?: string;
        studentExplanation?: string;
      };

      const cleanStudent = String(studentExplanation || "").trim();
      if (cleanStudent.length < 8) {
        res.status(400).json({ error: "Écrivez au moins une phrase d'explication pour recevoir un retour." });
        return;
      }

      const parsed = await runStructuredJsonInteraction<{
        masteryScore?: number;
        understoodPoints?: string[];
        missingConcepts?: string[];
        precisionFix?: string;
        followUpTip?: string;
      }>({
        systemInstruction:
          "Tu es un examinateur bienveillant et exigeant évaluant la méthode Feynman d'un élève. Évalue ce qui est juste, ce qui manque ou reste imprécis, et formule une correction ciblée.",
        prompt: [
          `Notions de référence — ${title || subject} (${subject})`,
          getServerMethodologyDirective(subject, academicTier, "critique"),
          referenceSummary ? `Contenu de la fiche :\n${referenceSummary.slice(0, 5000)}` : "",
          `Explication fournie par l'élève :\n« ${cleanStudent.slice(0, 2000)} »`,
          "Évalue objectivement la compréhension (score de 0 à 100), liste les points acquis, les notions oubliées ou floues, et propose une reformulation précise + un conseil d'examen.",
        ]
          .filter(Boolean)
          .join("\n\n"),
        thinkingLevel: "low",
        schema: {
          type: "object",
          properties: {
            masteryScore: { type: "integer" },
            understoodPoints: { type: "array", items: { type: "string" } },
            missingConcepts: { type: "array", items: { type: "string" } },
            precisionFix: { type: "string" },
            followUpTip: { type: "string" },
          },
          required: ["masteryScore", "understoodPoints", "missingConcepts", "precisionFix", "followUpTip"],
        },
      });
      res.json(parsed);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post("/api/annals/rubric", async (req: Request, res: Response) => {
    try {
      const {
        title = "",
        subject = "Général",
        level = "Terminale",
        academicTier = "lycee",
        statement = "",
        method = "",
        correction = "",
      } = req.body as {
        title?: string;
        subject?: string;
        level?: string;
        academicTier?: string;
        statement?: string;
        method?: string;
        correction?: string;
      };

      const cleanStatement = String(statement || "").trim();
      if (!cleanStatement) {
        res.status(400).json({ error: "L'énoncé du sujet est requis." });
        return;
      }

      const parsed = await runStructuredJsonInteraction<{
        cadrageGuide?: {
          givens?: string[];
          unknowns?: string[];
          recommendedMethod?: string;
        };
        hint1?: string;
        hint2?: string;
        gradingRubric?: Array<{
          criterion?: string;
          points?: string;
          expectation?: string;
        }>;
        juryTraps?: string[];
      }>({
        systemInstruction:
          "Tu es président de jury d'examen et concours. Tu crées la fiche de cadrage préalable, deux indices progressifs et le barème analytique du jury pour une annale.",
        prompt: [
          `Sujet : ${title} · ${subject} (${level})`,
          getServerMethodologyDirective(subject, academicTier, "critique"),
          `Énoncé :\n${cleanStatement.slice(0, 6000)}`,
          method ? `Méthode :\n${method.slice(0, 2000)}` : "",
          correction ? `Corrigé :\n${correction.slice(0, 3500)}` : "",
          "Produis : (1) cadrageGuide (données clés, inconnues, méthode recommandée), (2) hint1 (indice d'amorçage léger sans dévoiler la réponse), (3) hint2 (indice structurel intermédiaire), (4) gradingRubric (4 à 6 critères de notation avec barème en points sur 20 et exigence exacte du jury), (5) juryTraps (erreurs éliminatoires ou pénalisées).",
        ]
          .filter(Boolean)
          .join("\n\n"),
        thinkingLevel: "low",
        schema: {
          type: "object",
          properties: {
            cadrageGuide: {
              type: "object",
              properties: {
                givens: { type: "array", items: { type: "string" } },
                unknowns: { type: "array", items: { type: "string" } },
                recommendedMethod: { type: "string" },
              },
              required: ["givens", "unknowns", "recommendedMethod"],
            },
            hint1: { type: "string" },
            hint2: { type: "string" },
            gradingRubric: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  criterion: { type: "string" },
                  points: { type: "string" },
                  expectation: { type: "string" },
                },
                required: ["criterion", "points", "expectation"],
              },
            },
            juryTraps: { type: "array", items: { type: "string" } },
          },
          required: ["cadrageGuide", "hint1", "hint2", "gradingRubric", "juryTraps"],
        },
      });
      res.json(parsed);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post("/api/learning/quiz/generate", async (req: Request, res: Response) => {
    try {
      const {
        subject = "Mathématiques",
        chapter = "",
        difficulty = "Intermédiaire",
        academicTier = "lycee",
        count = 8,
        sourceText = "",
        selectedTypes = [],
        mixMode = "varied",
        instructions = "",
      } = req.body as {
        subject?: string;
        chapter?: string;
        difficulty?: string;
        academicTier?: string;
        count?: number;
        sourceText?: string;
        selectedTypes?: string[];
        mixMode?: "varied" | "focused";
        instructions?: string;
      };
      const cleanTopic = sourceText.trim() || chapter.trim();
      if (!cleanTopic) {
        res.status(400).json({ error: "Veuillez indiquer un sujet ou chapitre pour générer le quiz." });
        return;
      }

      const parsed = await generateQuizDeckServerSide({
        subject,
        chapter,
        difficulty,
        academicTier,
        count,
        sourceText,
        selectedTypes,
        mixMode,
        instructions,
      });
      res.json(parsed);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post("/api/documents/summarize", async (req: Request, res: Response) => {
    try {
      const {
        fileName = "document.pdf",
        mimeType = "application/pdf",
        base64 = "",
        instructions = "",
      } = req.body as {
        fileName?: string;
        mimeType?: string;
        base64?: string;
        instructions?: string;
      };

      if (!base64 || typeof base64 !== "string") {
        res.status(400).json({
          error: "Veuillez envoyer un fichier PDF ou une image à analyser.",
        });
        return;
      }

      const ai = getAiClient();
      const isPdf =
        mimeType === "application/pdf" ||
        fileName.toLowerCase().endsWith(".pdf");
      const isImage = mimeType.startsWith("image/");

      const inputBlocks: Array<Record<string, unknown>> = [];
      if (isPdf) {
        inputBlocks.push({
          type: "document",
          mime_type: "application/pdf",
          data: base64,
        });
      } else if (isImage) {
        inputBlocks.push({
          type: "image",
          mime_type: mimeType,
          data: base64,
        });
      } else {
        const decoded = Buffer.from(base64, "base64").toString("utf-8");
        inputBlocks.push({
          type: "text",
          text: `[Contenu du fichier ${fileName}]\n${decoded.slice(0, 24000)}`,
        });
      }

      inputBlocks.push({
        type: "text",
        text: [
          `Analyse intégralement le fichier « ${fileName} » et produis un résumé structuré clair en français.`,
          instructions.trim() ? `Consignes spécifiques : ${instructions.trim()}` : "",
          "Extrais : titre, matière probable, chapitre/thème, synthèse générale, points clés essentiels, formules/définitions clés (en LaTeX $...$ si pertinent) et pièges ou points de vigilance.",
        ]
          .filter(Boolean)
          .join("\n\n"),
      });

      await discoverGeminiModels(false);
      const summaryModel = getGeminiFallbackCandidates(undefined, false)[0];
      await paceUpstreamGeminiCall(summaryModel);
      const interaction = await withTimeout(
        ai.interactions.create(
          {
            model: summaryModel,
            system_instruction:
              "Tu es un professeur agrégé expert en synthèse documentaire. Analyse fidèlement le document fourni sans rien inventer.",
            input: inputBlocks as never,
            generation_config: { thinking_level: "low" },
            response_format: {
              type: "text",
              mime_type: "application/json",
              schema: {
                type: "object",
                properties: {
                  title: { type: "string" },
                  subject: { type: "string" },
                  chapter: { type: "string" },
                  summary: { type: "string" },
                  keyPoints: { type: "array", items: { type: "string" } },
                  keyFormulas: { type: "array", items: { type: "string" } },
                  traps: { type: "array", items: { type: "string" } },
                },
                required: ["title", "subject", "summary", "keyPoints"],
              },
            },
            store: false,
          } as never,
          { retries: { strategy: "none" }, timeout_ms: 44_000 } as never
        ),
        45000,
        summaryModel
      );

      const parsed = parseJsonObject<Record<string, unknown>>(
        (interaction.output_text ?? "").trim()
      );
      res.json({
        ...parsed,
        sourceFileName: fileName,
      });
    } catch (err) {
      if (isHardQuotaError(err)) {
        noteModelRateLimit(getGeminiFallbackCandidates(undefined, false)[0], err);
      }
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  type HandwritingMode = "transcribe" | "analyze";
  type HandwritingSource = "whiteboard" | "scanner" | "course";
  type HandwritingComplexity = "simple" | "complex" | "diagrams";

  const HANDWRITING_ALLOWED_MIMES = new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/pdf",
  ]);

  const normalizeHandwritingPages = (
    pages:
      | Array<{ mimeType?: string; base64?: string; name?: string }>
      | undefined
  ): {
    validPages: Array<{ mimeType: string; base64: string }>;
    rejectionReason: string | null;
  } => {
    const rawList = Array.isArray(pages) ? pages.slice(0, 12) : [];
    if (rawList.length === 0) {
      return {
        validPages: [],
        rejectionReason:
          "Veuillez scanner ou importer au moins une image ou un PDF valide.",
      };
    }

    const validPages: Array<{ mimeType: string; base64: string }> = [];
    let rejectedTooLarge = false;
    let rejectedEmpty = false;

    for (const p of rawList) {
      const rawData = typeof p?.base64 === "string" ? p.base64.trim() : "";
      const dataUrlMimeMatch = rawData.match(/^data:([^;]+);/i);
      const cleanBase64 = (
        rawData.includes(",") ? rawData.split(",")[1] || "" : rawData
      ).replace(/\s+/g, "");

      if (cleanBase64.length <= 32) {
        rejectedEmpty = true;
        continue;
      }
      if (cleanBase64.length > 40_000_000) {
        rejectedTooLarge = true;
        continue;
      }

      const rawMime = String(p?.mimeType || dataUrlMimeMatch?.[1] || "")
        .split(";")[0]
        .trim()
        .toLowerCase();
      const rawName = String(p?.name || "").trim().toLowerCase();
      const looksLikePdf =
        rawMime.includes("pdf") ||
        rawName.endsWith(".pdf") ||
        cleanBase64.startsWith("JVBERi0");

      let mimeType: string;
      if (looksLikePdf) {
        mimeType = "application/pdf";
      } else if (HANDWRITING_ALLOWED_MIMES.has(rawMime)) {
        mimeType = rawMime;
      } else if (rawMime === "image/jpg") {
        mimeType = "image/jpeg";
      } else if (cleanBase64.startsWith("iVBORw0KGgo")) {
        mimeType = "image/png";
      } else if (cleanBase64.startsWith("UklGR")) {
        mimeType = "image/webp";
      } else {
        mimeType = "image/jpeg";
      }

      validPages.push({ mimeType, base64: cleanBase64 });
    }

    if (validPages.length === 0) {
      if (rejectedTooLarge) {
        return {
          validPages: [],
          rejectionReason:
            "Ce fichier PDF est trop volumineux (limite : environ 30 Mo par document). Essayez de le compresser ou de le scinder.",
        };
      }
      if (rejectedEmpty) {
        return {
          validPages: [],
          rejectionReason:
            "Le fichier importé semble vide ou illisible. Réimportez-le ou essayez une capture d'image.",
        };
      }
      return {
        validPages: [],
        rejectionReason:
          "Veuillez scanner ou importer au moins une image ou un PDF valide.",
      };
    }

    return { validPages, rejectionReason: null };
  };

  async function runHandwritingPipeline(opts: {
    pages: Array<{ mimeType: string; base64: string }>;
    mode: HandwritingMode;
    source: HandwritingSource;
    complexity: HandwritingComplexity;
    titleHint: string;
    subjectDomain?: string;
    documentType?: string;
    handwritingCrop?: { mimeType: string; base64: string } | null;
    elementsSummary?: string;
    scannedUserOnly?: boolean;
    fastMode?: boolean;
  }) {
    const {
      pages,
      mode,
      source,
      complexity,
      titleHint,
      subjectDomain = "all",
      documentType = "handwritten_notes",
      handwritingCrop = null,
      elementsSummary = "",
      scannedUserOnly = false,
      fastMode = false,
    } = opts;
    const ai = getAiClient();

    const inputBlocks: Array<Record<string, unknown>> = pages.map((page) => ({
      type: page.mimeType === "application/pdf" ? "document" : "image",
      mime_type: page.mimeType,
      data: page.base64,
    }));

    if (
      handwritingCrop?.base64 &&
      handwritingCrop.base64.length > 32 &&
      handwritingCrop.base64.length <= 12_000_000
    ) {
      inputBlocks.push({
        type: "image",
        mime_type: handwritingCrop.mimeType || "image/png",
        data: handwritingCrop.base64,
      });
    }

    const domainLabels: Record<string, string> = {
      all: "toutes matières confondues (littérature, sciences, histoire-géo, langues, droit, économie, informatique, etc.)",
      maths: "mathématiques et logique",
      physics_chem: "physique-chimie",
      svt: "SVT, biologie et médecine",
      humanities: "histoire-géographie, philosophie et sciences humaines",
      languages: "langues vivantes et littérature",
      law_eco: "droit, économie, management et gestion",
      cs: "informatique, algorithmique et code",
    };
    const docTypeLabels: Record<string, string> = {
      handwritten_notes: "notes manuscrites (même brèves, cursives ou isolées comme une lettre ou un mot)",
      full_course: "cours complet structuré (titres, paragraphes, définitions, exemples)",
      exercises: "exercices, énoncés, brouillons ou sujets d'examen",
      exercise_correction: "copie d'exercice manuscrite ou imprimée à corriger intégralement étape par étape",
      diagrams_tables: "schémas, tableaux, cartes mentales, graphiques et légendes",
      printed_mixed: "document imprimé ou mixte imprimé + annotations manuscrites",
    };

    const sourceLabel =
      source === "whiteboard" && scannedUserOnly
        ? "UNIQUEMENT les tracés manuscrits, mots et notes ajoutés par l'utilisateur au tableau blanc (aucun élément généré par l'IA n'est présent)"
        : source === "whiteboard"
          ? "un tableau blanc numérique pouvant contenir des tracés manuscrits libres (même un seul caractère comme « L » ou un mot comme « lit »), des zones de texte, des post-it, des schémas, des flèches et des annotations"
          : source === "course"
            ? "des pages de cours manuscrites ou PDF scannés à reconstruire en un vrai document texte PDF complet et fidèle"
            : "des documents scannés (manuscrits ou imprimés)";

    const cropNote = handwritingCrop
      ? "IMPORTANT : La DERNIÈRE image fournie est un ZOOM À FORT CONTRASTE isolant UNIQUEMENT les tracés manuscrits, lettres et annotations ajoutés par l'utilisateur (sur fond blanc pur, encre noire). Lis le mot ou les lettres EXACTEMENT tels que tracés (ex. si tu vois « lit », écris `lit`, ne dis pas « il y a un L » ou « l'utilisateur a écrit »)."
      : "";

    const userOnlyRule =
      source === "whiteboard" && scannedUserOnly
        ? "PRIORITÉ ABSOLUE : L'image ne montre QUE l'ajout manuscrit de l'utilisateur. Transcris directement et littéralement le texte exact écrit (par exemple `lit`, `x^2 + 1`, `Bonjour`) dans `plainTranscription` SANS commentaire méta (« l'utilisateur a tracé... », « il y a une lettre... »). Mets aussi cette transcription fidèle en tête de `markdownContent`. Si c'est un schéma dessiné, décris proprement ce schéma dans `plainTranscription`."
        : "";

    const summaryNote = elementsSummary.trim()
      ? `INDICES STRUCTURELS (extraits directement des calques vectoriels) :\n${elementsSummary.slice(0, 4000)}`
      : "";

    const complexityInstruction =
      complexity === "diagrams"
        ? "Accorde une attention particulière aux schémas, graphes, tableaux, flèches, légendes, tracés à main levée et relations spatiales."
        : complexity === "complex"
          ? "Décode avec grande rigueur les écritures cursives rapides, abréviations, annotations en marge, formules, citations, dates et notations spécialisées."
          : "Privilégie une lecture propre, intégrale et fidèle.";

    const domainLine = `Domaine : ${domainLabels[subjectDomain] || domainLabels.all}. Type de document : ${docTypeLabels[documentType] || docTypeLabels.handwritten_notes}.`;

    const promptText =
      mode === "analyze"
        ? [
            `Analyse en profondeur (style Document AI / LayoutLM) ${pages.length > 1 ? `ces ${pages.length} pages issues de` : "ce contenu issu de"} ${sourceLabel}.`,
            domainLine,
            titleHint ? `Indication de titre : ${titleHint}` : "",
            complexityInstruction,
            userOnlyRule,
            cropNote,
            summaryNote,
            "Consignes d'analyse structurelle complète :",
            "- Détecte TOUT ce qui est écrit ou tracé à la main (même un mot court ou une lettre isolée) sans jamais inventer de texte absent de l'image.",
            "- Fournis dans `plainTranscription` UNIQUEMENT le texte propre retranscrit mot pour mot (ex. `lit`), prêt à remplacer le tracé manuscrit sur le tableau blanc.",
            "- Identifie chaque zone visuelle (`layoutZones`) avec son type (`title`, `text`, `formula`, `diagram`, `table`, `annotation`, `error`), son libellé court et son contenu EXACT.",
            "- Décris chaque schéma ou dessin (`detectedDiagrams`) avec un titre, son type et une explication exploitable par un tuteur IA.",
            "- Repère les erreurs éventuelles, zones floues ou conseils d'amélioration (`errorsAndTips`).",
            documentType === "exercise_correction"
              ? "- MODE CORRECTION D'EXERCICE : Corrige chaque question et chaque étape dans `markdownContent` en indiquant : (1) ce qui est exact, (2) les erreurs précises commises (calcul, signe, raisonnement, unité), (3) le corrigé détaillé complet étape par étape avec LaTeX si besoin, et (4) la règle/méthode à retenir. Liste aussi chaque erreur clé dans `errorsAndTips`."
              : "",
            "- Produis dans `markdownContent` la transcription intégrale organisée par sections (jamais vide !).",
            "- Fournis un bloc `aiContextPrompt` prêt à être envoyé dans un chat IA pour continuer à travailler sur ce contenu.",
          ]
            .filter(Boolean)
            .join("\n\n")
        : [
            `Effectue une VRAIE RETRANSCRIPTION INTÉGRALE, MOT POUR MOT, en français de ${pages.length > 1 ? `ces ${pages.length} pages dans l'ordre issues de` : "ce contenu issu de"} ${sourceLabel}.`,
            domainLine,
            titleHint ? `Indication de titre : ${titleHint}` : "",
            complexityInstruction,
            userOnlyRule,
            cropNote,
            summaryNote,
            "RÈGLES ABSOLUES (OCR fidèle → document PDF complet) :",
            "- NE RÉSUME JAMAIS ! Transcris 100 % du contenu visible, phrase par phrase, mot par mot, ligne par ligne, lettre par lettre.",
            "- Remplis `plainTranscription` avec le texte exact propre (sans phrase méta, sans guillemets superflus) — par exemple si l'écriture manuscrite dit « lit », `plainTranscription` vaut exactement `lit`. Si c'est une fraction manuscrite superposée (ex. `5` au-dessus d'une barre de fraction au-dessus de `5`), écris exactement `5/5` (ou `\\frac{5}{5}` en LaTeX dans `markdownContent`), et ne la confonds jamais avec `55`, `S/S` ou un seul chiffre.",
            "- Respecte la hiérarchie originale du document en Markdown propre (`#`, `##`, `###`, paragraphes complets, listes, tableaux `| ... |`, citations `> ...`).",
            "- Si le document contient du texte manuscrit très court ou isolé (par exemple « lit », « L », un mot, une fraction comme « 5/5 » ou une équation), écris-le directement et exactement tel que tracé.",
            "- Pour les formules scientifiques éventuelles, utilise LaTeX (`$...$` ou `$$...$$` avec `\\frac{a}{b}` pour les fractions, et `$\\boxed{...}$` sans jamais imbriquer `$` dans `\\boxed{...}` ni `\\text{...}`). Pour les textes littéraires, historiques, juridiques ou langues, préserve fidèlement la ponctuation, les accents, les noms propres et les dates.",
            "- Pour chaque schéma, graphique ou dessin, insère un encadré fidèle (`> **Schéma :** ...`) décrivant exactement ses éléments et légendes.",
            "- N'invente rien : si un mot est vraiment illisible, écris `[illisible]`.",
            "- Remplis `pageTranscriptions` avec un tableau contenant EXACTEMENT une entrée Markdown par page fournie dans l'ordre (`pageTranscriptions[0]` pour la page 1, `pageTranscriptions[1]` pour la page 2, etc.), avec la retranscription fidèle de cette page.",
            "- Remplis `markdownContent` avec le texte intégral complet destiné au fichier final (concaténation propre des pages), ainsi que `layoutZones`, `detectedDiagrams`, `summary` (courte métadonnée uniquement), `keyPoints` et `keyFormulas`.",
          ]
            .filter(Boolean)
            .join("\n\n");

    inputBlocks.push({ type: "text", text: promptText });

    const schema = {
      type: "object",
      properties: {
        title: { type: "string" },
        subject: { type: "string" },
        chapter: { type: "string" },
        summary: { type: "string" },
        plainTranscription: { type: "string" },
        markdownContent: { type: "string" },
        pageTranscriptions: { type: "array", items: { type: "string" } },
        keyPoints: { type: "array", items: { type: "string" } },
        keyFormulas: { type: "array", items: { type: "string" } },
        traps: { type: "array", items: { type: "string" } },
        errorsAndTips: { type: "array", items: { type: "string" } },
        aiContextPrompt: { type: "string" },
        layoutZones: {
          type: "array",
          items: {
            type: "object",
            properties: {
              kind: { type: "string" },
              label: { type: "string" },
              content: { type: "string" },
            },
            required: ["kind", "label", "content"],
          },
        },
        detectedDiagrams: {
          type: "array",
          items: {
            type: "object",
            properties: {
              title: { type: "string" },
              type: { type: "string" },
              description: { type: "string" },
            },
            required: ["title", "type", "description"],
          },
        },
      },
      required: [
        "title",
        "subject",
        "summary",
        "plainTranscription",
        "markdownContent",
        "keyPoints",
      ],
    };

    const systemInstruction =
      mode === "analyze"
        ? "Tu es un moteur d'analyse documentaire multimodal (type LayoutLM) multi-matières de très haute précision : segmentation spatiale, lecture manuscrite fine (même d'un mot isolé ou d'une lettre), reconnaissance de tableaux/schémas et diagnostic pédagogique. Ne décris jamais du contenu absent de l'image."
        : "Tu es un moteur OCR de retranscription intégrale mot pour mot (type TrOCR) multi-matières. Tu ne résumes jamais et tu n'ajoutes aucun commentaire méta : tu restitues intégralement chaque mot, phrase, titre, tableau et tracé manuscrit (ex. si l'image montre « lit », transcris « lit »).";

    await discoverGeminiModels(false);
    const models = getGeminiFallbackCandidates(undefined, fastMode).slice(0, 2);
    let lastErr: unknown = null;
    for (let mIdx = 0; mIdx < models.length; mIdx++) {
      const model = models[mIdx];
      const thinkingLevel = pickThinkingLevelString(
        model,
        fastMode ? "minimal" : "low"
      );
      if (getModelCooldownRemainingSec(model) > 0) {
        lastErr = new Error(
          `RESOURCE_EXHAUSTED (429): ${model} en pause. Retry in ${getModelCooldownRemainingSec(model)}s.`
        );
        continue;
      }
      try {
        await paceUpstreamGeminiCall(model);
        const interaction = await withTimeout(
          ai.interactions.create(
            {
              model,
              system_instruction: systemInstruction,
              input: inputBlocks as never,
              generation_config: { thinking_level: thinkingLevel },
              response_format: {
                type: "text",
                mime_type: "application/json",
                schema,
              },
              store: false,
            } as never,
            { retries: { strategy: "none" }, timeout_ms: 88_000 } as never
          ),
          90000,
          model
        );
        const parsed = parseJsonObject<Record<string, unknown>>(
          (interaction.output_text ?? "").trim()
        );
        const rawPlain = normalizeStemTranscriptionServer(
          String(parsed.plainTranscription || "").trim(),
          false
        );
        const rawMarkdown = normalizeStemTranscriptionServer(
          String(parsed.markdownContent || "").trim(),
          true
        );
        const rawSummary = normalizeStemTranscriptionServer(
          String(parsed.summary || "").trim(),
          true
        );
        const finalMarkdown =
          rawMarkdown ||
          rawPlain ||
          (rawSummary
            ? `# ${String(parsed.title || titleHint || "Document retranscrit")}\n\n${rawSummary}`
            : "");
        const rawPageTranscriptions = Array.isArray(parsed.pageTranscriptions)
          ? parsed.pageTranscriptions
              .map((p) => normalizeStemTranscriptionServer(String(p || "").trim(), true))
              .filter(Boolean)
          : [];
        const finalPageTranscriptions =
          rawPageTranscriptions.length > 0
            ? rawPageTranscriptions
            : finalMarkdown
              ? [finalMarkdown]
              : [];
        return {
          title: String(parsed.title || titleHint || "Document retranscrit"),
          subject: String(parsed.subject || "Général"),
          chapter: String(parsed.chapter || ""),
          summary: rawSummary,
          plainTranscription: rawPlain || rawMarkdown.replace(/^#+\s*/gm, "").trim(),
          markdownContent: finalMarkdown,
          pageTranscriptions: finalPageTranscriptions,
          keyPoints: Array.isArray(parsed.keyPoints)
            ? parsed.keyPoints.map((kp) => normalizeStemTranscriptionServer(String(kp), true))
            : [],
          keyFormulas: Array.isArray(parsed.keyFormulas)
            ? parsed.keyFormulas.map((kf) => normalizeStemTranscriptionServer(String(kf), true))
            : [],
          traps: Array.isArray(parsed.traps)
            ? parsed.traps.map((tr) => normalizeStemTranscriptionServer(String(tr), true))
            : [],
          errorsAndTips: Array.isArray(parsed.errorsAndTips)
            ? parsed.errorsAndTips.map(String)
            : [],
          aiContextPrompt: String(parsed.aiContextPrompt || ""),
          layoutZones: Array.isArray(parsed.layoutZones)
            ? parsed.layoutZones
                .filter((z): z is Record<string, unknown> => Boolean(z && typeof z === "object"))
                .slice(0, 30)
                .map((z) => ({
                  kind: String(z.kind || "text"),
                  label: String(z.label || "Zone"),
                  content: String(z.content || ""),
                }))
            : [],
          detectedDiagrams: Array.isArray(parsed.detectedDiagrams)
            ? parsed.detectedDiagrams
                .filter((d): d is Record<string, unknown> => Boolean(d && typeof d === "object"))
                .slice(0, 12)
                .map((d) => ({
                  title: String(d.title || "Schéma"),
                  type: String(d.type || "sketch"),
                  description: String(d.description || ""),
                }))
            : [],
          mode,
          source,
          complexity,
          subjectDomain,
          documentType,
          scannedUserOnly,
          pageCount: pages.length,
        };
      } catch (err) {
        lastErr = err;
        if (isHardQuotaError(err)) {
          noteUpstreamRateLimit(err, model);
          throw err;
        }
        if (mIdx + 1 < models.length) {
          await sleepMs(650);
        }
      }
    }
    throw lastErr || new Error("Impossible d'analyser les pages fournies.");
  }

  app.post("/api/scanner/transcribe", async (req: Request, res: Response) => {
    try {
      const {
        pages,
        titleHint = "",
        mode = "transcribe",
        complexity = "complex",
        subjectDomain = "all",
        documentType = "handwritten_notes",
      } = req.body as {
        pages?: Array<{ mimeType?: string; base64?: string; name?: string }>;
        titleHint?: string;
        mode?: HandwritingMode;
        complexity?: HandwritingComplexity;
        subjectDomain?: string;
        documentType?: string;
      };

      const { validPages, rejectionReason } = normalizeHandwritingPages(pages);
      if (validPages.length === 0) {
        res.status(400).json({
          error:
            rejectionReason ||
            "Veuillez scanner ou importer au moins une image ou un PDF valide.",
        });
        return;
      }

      const result = await runHandwritingPipeline({
        pages: validPages,
        mode: mode === "analyze" ? "analyze" : "transcribe",
        source: "scanner",
        complexity:
          complexity === "simple" || complexity === "diagrams"
            ? complexity
            : "complex",
        titleHint: String(titleHint || "").trim(),
        subjectDomain: String(subjectDomain || "all"),
        documentType: String(documentType || "handwritten_notes"),
      });
      res.json(result);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post("/api/handwriting/process", async (req: Request, res: Response) => {
    try {
      const {
        pages,
        mode = "transcribe",
        source = "whiteboard",
        complexity = "diagrams",
        titleHint = "",
        subjectDomain = "all",
        documentType = "handwritten_notes",
        handwritingCrop = null,
        elementsSummary = "",
        scannedUserOnly = false,
        fastMode = false,
      } = req.body as {
        pages?: Array<{ mimeType?: string; base64?: string; name?: string }>;
        mode?: HandwritingMode;
        source?: HandwritingSource;
        complexity?: HandwritingComplexity;
        titleHint?: string;
        subjectDomain?: string;
        documentType?: string;
        handwritingCrop?: { mimeType?: string; base64?: string } | null;
        elementsSummary?: string;
        scannedUserOnly?: boolean;
        fastMode?: boolean;
      };

      const { validPages, rejectionReason } = normalizeHandwritingPages(pages);
      if (validPages.length === 0) {
        res.status(400).json({
          error:
            rejectionReason ||
            "Aucune image ou page PDF valide n'a été reçue.",
        });
        return;
      }

      const safeSource: HandwritingSource =
        source === "scanner" || source === "course" ? source : "whiteboard";
      const safeComplexity: HandwritingComplexity =
        complexity === "simple" || complexity === "complex"
          ? complexity
          : "diagrams";

      const cleanCrop =
        handwritingCrop && typeof handwritingCrop.base64 === "string"
          ? {
              mimeType: String(handwritingCrop.mimeType || "image/png"),
              base64: handwritingCrop.base64.includes(",")
                ? handwritingCrop.base64.split(",")[1]
                : handwritingCrop.base64,
            }
          : null;

      const result = await runHandwritingPipeline({
        pages: validPages,
        mode: mode === "analyze" ? "analyze" : "transcribe",
        source: safeSource,
        complexity: safeComplexity,
        titleHint: String(titleHint || "").trim(),
        subjectDomain: String(subjectDomain || "all"),
        documentType: String(documentType || "handwritten_notes"),
        handwritingCrop: cleanCrop,
        elementsSummary: typeof elementsSummary === "string" ? elementsSummary : "",
        scannedUserOnly: Boolean(scannedUserOnly),
        fastMode: Boolean(fastMode),
      });
      res.json(result);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Fluid human Text-to-Speech endpoint (gemini-3.8-flash-tts with lite fallback, returns WAV)
  const TTS_ALLOWED_VOICES = new Set(["Zephyr", "Kore", "Puck", "Charon", "Fenrir"]);

  const cleanTextForSpeech = (raw: string): string =>
    raw
      .replace(/```[\s\S]*?```/g, " — voici le schéma affiché à l'écran. ")
      .replace(/<mark[^>]*>([\s\S]*?)<\/mark>/gi, "$1")
      .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "$1 sur $2")
      .replace(/\\sqrt\{([^{}]+)\}/g, "racine carrée de $1")
      .replace(/\\ce\{([^}]+)\}/g, "$1")
      .replace(/\b(\d+)\/(\d+)\b/g, "$1 sur $2")
      .replace(/\$\$([\s\S]*?)\$\$/g, ", $1, ")
      .replace(/\$([^$]+)\$/g, "$1")
      .replace(/^#{1,6}\s+(.+)$/gm, "$1. ")
      .replace(/^\s*[-*+•]\s+/gm, " ")
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/\*([^*]+)\*/g, "$1")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/[|]/g, ", ")
      .replace(/\s*\n+\s*/g, ". ")
      .replace(/\.\s*\./g, ".")
      .replace(/\s{2,}/g, " ")
      .replace(/,\s*\./g, ".")
      .trim()
      .slice(0, 4500);

  // Fast per-model TTS quota circuit breaker so Free Tier 429 limits never stall requests for 60-90s
  const ttsCooldownUntil = new Map<string, number>();
  const TTS_MODELS_FAST_FIRST = [
    "gemini-3.8-flash-lite-tts",
    "gemini-3.8-flash-tts",
  ] as const;

  const isTtsQuotaError = (err: unknown): boolean => {
    const raw =
      err instanceof Error
        ? `${err.message} ${JSON.stringify((err as { status?: unknown }).status ?? "")}`
        : String(err ?? "");
    return /429|rate.?limit|quota|requests per day|resource.?exhausted|too many requests/i.test(
      raw
    );
  };

  const parseTtsRetryAfterSec = (err: unknown): number => {
    const msg = err instanceof Error ? err.message : String(err ?? "");
    const retryMatch = msg.match(
      /retry in\s*(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?/i
    );
    if (retryMatch && (retryMatch[1] || retryMatch[2] || retryMatch[3])) {
      const h = Number(retryMatch[1] || 0);
      const m = Number(retryMatch[2] || 0);
      const s = Number(retryMatch[3] || 0);
      const total = Math.ceil(h * 3600 + m * 60 + s);
      if (total > 0) return Math.min(total, 6 * 3600);
    }
    if (/requests per day/i.test(msg)) return 900; // 15 min cooldown check window
    return 60;
  };

  const getMinTtsCooldownRemainingSec = (): number => {
    const now = Date.now();
    let best = Infinity;
    for (const model of TTS_MODELS_FAST_FIRST) {
      const until = ttsCooldownUntil.get(model) ?? 0;
      if (until <= now) return 0;
      best = Math.min(best, Math.ceil((until - now) / 1000));
    }
    return Number.isFinite(best) ? Math.max(1, best) : 0;
  };

  const markTtsModelQuotaCooldown = (model: string, err: unknown): number => {
    const retrySec = parseTtsRetryAfterSec(err);
    const until = Date.now() + retrySec * 1000;
    ttsCooldownUntil.set(model, until);
    return retrySec;
  };

  const ttsAudioMemoryCache = new Map<
    string,
    { audioBase64: string; mimeType: string; model: string }
  >();

  app.post("/api/tts", async (req: Request, res: Response) => {
    try {
      const {
        text = "",
        voice = "Charon",
        language = "fr-FR",
        style = "Parle en français avec une voix d'adulte mûre, au timbre grave, profond, chaleureux et sincèrement amical. Jamais enfantine ni aiguë. Débit calme, naturel et fluide, pauses douces et intonations bienveillantes.",
        title = "note-audio",
      } = req.body as {
        text?: string;
        voice?: string;
        language?: string;
        style?: string;
        title?: string;
      };

      const spokenText = cleanTextForSpeech(String(text || ""));
      if (!spokenText) {
        res.status(400).json({
          error: "Aucun texte lisible à transformer en piste audio.",
          code: "TTS_EMPTY_TEXT",
        });
        return;
      }

      const safeVoice = TTS_ALLOWED_VOICES.has(voice) ? voice : "Charon";
      const safeLang = language === "en-US" || language === "en" ? "en-US" : "fr-FR";
      const safeFileBase =
        String(title || "note-audio")
          .toLowerCase()
          .replace(/[^a-z0-9]+/gi, "-")
          .replace(/^-|-$/g, "")
          .slice(0, 48) || "note-audio";

      // Fast cooldown check: if Gemini HD quota is exhausted, fail fast (<5ms)
      // so the client speaks immediately with the original classic browser voice.
      const activeCooldown = getMinTtsCooldownRemainingSec();
      if (activeCooldown > 0) {
        res.status(429).json({
          error:
            "Quota de la voix HD temporairement atteint. Bascule immédiate sur la voix classique d'origine.",
          code: "TTS_QUOTA_EXCEEDED",
          fallbackRecommended: true,
          retryAfterSec: activeCooldown,
        });
        return;
      }

      const safeStyle = String(style || "").trim().slice(0, 420);
      const ttsCacheKey = `v2::${safeVoice}::${safeLang}::${spokenText}`;
      const cachedTts = ttsAudioMemoryCache.get(ttsCacheKey);
      if (cachedTts) {
        ttsAudioMemoryCache.delete(ttsCacheKey);
        ttsAudioMemoryCache.set(ttsCacheKey, cachedTts);
        res.json({
          audioBase64: cachedTts.audioBase64,
          mimeType: cachedTts.mimeType,
          fileName: `${safeFileBase}.wav`,
          voice: safeVoice,
          language: safeLang,
          model: cachedTts.model,
          charCount: spokenText.length,
          cached: true,
        });
        return;
      }

      const audioAi = getLiveAiClient();
      let interactionAudio: { data?: string; mime_type?: string } | undefined;
      let usedModel: string = TTS_MODELS_FAST_FIRST[0];
      let lastErr: unknown = null;
      let hitQuota = false;
      let maxRetrySec = 0;

      for (const ttsModel of TTS_MODELS_FAST_FIRST) {
        if ((ttsCooldownUntil.get(ttsModel) ?? 0) > Date.now()) {
          hitQuota = true;
          continue;
        }
        try {
          usedModel = ttsModel;
          await paceUpstreamGeminiCall(ttsModel);
          const isFlashFlagship = ttsModel === "gemini-3.8-flash-tts";
          const interaction = await withTimeout(
            audioAi.interactions.create(
              {
                model: ttsModel,
                input: [
                  {
                    type: "text",
                    text: spokenText,
                    annotations: [
                      {
                        type: "speech_metadata",
                        ...(isFlashFlagship ? { speaker: "Guide" } : {}),
                        style:
                          safeStyle ||
                          (safeLang === "en-US"
                            ? "Warm, natural, fluid human voice in real conversation."
                            : "Voix française humaine, fluide, chaleureuse et très naturelle, sans rythme saccadé."),
                      },
                    ],
                  },
                ] as never,
                response_format: { type: "audio" },
                generation_config: {
                  speech_config: isFlashFlagship
                    ? {
                        speakers: [
                          {
                            speaker: "Guide",
                            voice: safeVoice,
                          },
                        ],
                      }
                    : [
                        {
                          language: safeLang,
                          voice: safeVoice,
                        },
                      ],
                } as never,
                store: false,
              },
              { retries: { strategy: "none" }, timeout_ms: 8_000 } as never
            ),
            9_000,
            ttsModel
          );
          if (interaction.output_audio?.data) {
            interactionAudio = interaction.output_audio;
            ttsCooldownUntil.delete(ttsModel);
            break;
          }
        } catch (err) {
          lastErr = err;
          const errText = err instanceof Error ? err.message : String(err ?? "");
          if (isTtsQuotaError(err)) {
            hitQuota = true;
            const retrySec = markTtsModelQuotaCooldown(ttsModel, err);
            maxRetrySec = Math.max(maxRetrySec, retrySec);
            // Break immediately on ANY TTS 429 so we never double-hit Gemini quota
            if (/requests per day/i.test(errText)) {
              for (const m of TTS_MODELS_FAST_FIRST) {
                ttsCooldownUntil.set(m, Date.now() + retrySec * 1000);
              }
            }
            break;
          } else if (/timed out|timeout|trop long/i.test(errText)) {
            hitQuota = true;
            ttsCooldownUntil.set(ttsModel, Date.now() + 120 * 1000);
            maxRetrySec = Math.max(maxRetrySec, 120);
          }
        }
      }

      if (!interactionAudio?.data) {
        if (hitQuota) {
          res.status(429).json({
            error:
              "Quota de la voix HD temporairement épuisé. Bascule automatique vers la voix de secours.",
            code: "TTS_QUOTA_EXCEEDED",
            fallbackRecommended: true,
            retryAfterSec: maxRetrySec || getMinTtsCooldownRemainingSec() || 60,
          });
          return;
        }
        const formatted = lastErr ? formatApiError(lastErr) : null;
        res.status(formatted?.status || 502).json({
          error:
            formatted?.message ||
            "La synthèse vocale HD n'a pas pu produire d'audio.",
          code: "TTS_ERROR",
          fallbackRecommended: true,
        });
        return;
      }

      if (ttsAudioMemoryCache.size >= 45) {
        const oldestKey = ttsAudioMemoryCache.keys().next().value;
        if (oldestKey) ttsAudioMemoryCache.delete(oldestKey);
      }
      ttsAudioMemoryCache.set(ttsCacheKey, {
        audioBase64: interactionAudio.data,
        mimeType: interactionAudio.mime_type || "audio/wav",
        model: usedModel,
      });

      res.json({
        audioBase64: interactionAudio.data,
        mimeType: interactionAudio.mime_type || "audio/wav",
        fileName: `${safeFileBase}.wav`,
        voice: safeVoice,
        language: safeLang,
        model: usedModel,
        charCount: spokenText.length,
      });
    } catch (err) {
      const quota = isTtsQuotaError(err);
      if (quota) {
        const retrySec = markTtsModelQuotaCooldown(TTS_MODELS_FAST_FIRST[0], err);
        res.status(429).json({
          error: "Quota voix HD dépassé. Bascule vers la voix de secours.",
          code: "TTS_QUOTA_EXCEEDED",
          fallbackRecommended: true,
          retryAfterSec: retrySec,
        });
        return;
      }
      const formatted = formatApiError(err);
      res.status(formatted.status).json({
        error: formatted.message,
        code: "TTS_ERROR",
        fallbackRecommended: true,
      });
    }
  });

  // Low-latency progressive streaming TTS (raw 24kHz L16 PCM via SSE) with fast circuit breaker
  app.post("/api/tts-stream", async (req: Request, res: Response) => {
    const abortController = new AbortController();
    req.on("close", () => {
      if (!res.writableEnded) abortController.abort();
    });

    try {
      const {
        text = "",
        voice = "Zephyr",
        language = "fr-FR",
        style = "",
      } = req.body as {
        text?: string;
        voice?: string;
        language?: string;
        style?: string;
      };

      const spokenText = cleanTextForSpeech(String(text || "")).slice(0, 2200);
      if (!spokenText) {
        res.status(400).json({
          error: "Aucun texte à lire en streaming.",
          code: "TTS_EMPTY_TEXT",
        });
        return;
      }

      // Check circuit breaker BEFORE calling Gemini so client switches instantly in <5ms
      const liteCooldownUntil = ttsCooldownUntil.get("gemini-3.8-flash-lite-tts") ?? 0;
      if (liteCooldownUntil > Date.now()) {
        const retryAfterSec = Math.max(
          1,
          Math.ceil((liteCooldownUntil - Date.now()) / 1000)
        );
        res.status(429).json({
          error:
            "Quota voix HD atteint. Bascule immédiate sur la voix classique d'origine.",
          code: "TTS_QUOTA_EXCEEDED",
          fallbackRecommended: true,
          retryAfterSec,
        });
        return;
      }

      const safeVoice = TTS_ALLOWED_VOICES.has(voice) ? voice : "Charon";
      const safeLang =
        language === "en-US" || language === "en" ? "en-US" : "fr-FR";
      const safeStyle =
        String(style || "").trim().slice(0, 440) ||
        (safeLang === "en-US"
          ? "Mature, deep, warm, and friendly adult voice with a calm steady pace, rich lower resonance, natural breath pauses, and supportive tone. Never childish or high-pitched."
          : "Voix d'adulte mûre, grave, profonde, posée et chaleureusement amicale. Jamais enfantine ni aiguë. Débit calme et limpide, pauses naturelles pour respirer et ton bienveillant.");

      const audioAi = getLiveAiClient();
      await paceUpstreamGeminiCall("gemini-3.8-flash-lite-tts");
      // Open stream BEFORE flushing SSE headers so 429s return fast JSON immediately (no hung SSE!)
      const stream = await withTimeout(
        audioAi.interactions.create(
          {
            model: "gemini-3.8-flash-lite-tts",
            input: [
              {
                type: "text",
                text: spokenText,
                annotations: [
                  {
                    type: "speech_metadata",
                    style: safeStyle,
                  },
                ],
              },
            ] as never,
            response_format: { type: "audio" },
            generation_config: {
              speech_config: [
                {
                  language: safeLang,
                  voice: safeVoice,
                },
              ],
            } as never,
            stream: true,
            store: false,
          },
          { retries: { strategy: "none" }, timeout_ms: 8_000 } as never
        ),
        9_000,
        "gemini-3.8-flash-lite-tts-stream"
      );

      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.flushHeaders?.();

      let emittedChunks = 0;
      for await (const event of stream as AsyncIterable<{
        event_type?: string;
        delta?: { type?: string; data?: string };
      }>) {
        if (abortController.signal.aborted || res.writableEnded) break;
        if (
          event?.event_type === "step.delta" &&
          event.delta?.type === "audio" &&
          event.delta.data
        ) {
          emittedChunks += 1;
          res.write(
            `data: ${JSON.stringify({
              type: "audio",
              sampleRate: 24000,
              data: event.delta.data,
            })}\n\n`
          );
        }
      }

      if (!res.writableEnded) {
        if (emittedChunks === 0) {
          res.write(
            `data: ${JSON.stringify({
              type: "fallback",
              code: "TTS_EMPTY_STREAM",
              message: "Flux audio vide — bascule vers la voix de secours.",
            })}\n\n`
          );
        } else {
          res.write(`data: ${JSON.stringify({ type: "done" })}\n\n`);
        }
        res.end();
      }
    } catch (err) {
      if (abortController.signal.aborted) {
        if (!res.writableEnded) res.end();
        return;
      }
      const errText = err instanceof Error ? err.message : String(err ?? "");
      const isQuota = isTtsQuotaError(err);
      const isTimeout = /timed out|timeout|trop long/i.test(errText);
      const retryAfterSec = isQuota
        ? markTtsModelQuotaCooldown("gemini-3.8-flash-lite-tts", err)
        : isTimeout
          ? 120
          : 0;
      if (isTimeout) {
        ttsCooldownUntil.set("gemini-3.8-flash-lite-tts", Date.now() + 120 * 1000);
      }
      if (isQuota && /requests per day/i.test(errText)) {
        for (const m of TTS_MODELS_FAST_FIRST) {
          ttsCooldownUntil.set(m, Date.now() + retryAfterSec * 1000);
        }
      }
      const code =
        isQuota || isTimeout ? "TTS_QUOTA_EXCEEDED" : "TTS_STREAM_ERROR";
      const message =
        isQuota || isTimeout
          ? "Quota voix HD atteint — bascule automatique vers la voix de secours."
          : formatApiError(err).message;
      if (!res.headersSent) {
        res.status(isQuota || isTimeout ? 429 : 502).json({
          error: message,
          code,
          fallbackRecommended: true,
          ...(retryAfterSec ? { retryAfterSec } : {}),
        });
      } else if (!res.writableEnded) {
        res.write(
          `data: ${JSON.stringify({
            type: "fallback",
            code,
            message,
            ...(retryAfterSec ? { retryAfterSec } : {}),
          })}\n\n`
        );
        res.end();
      }
    }
  });

  // Conversational spoken summary endpoint with contextual memory, ambiguity handling,
  // relaxed courteous enthusiastic prosody, and human discourse particles.
  app.post("/api/voice-summary", async (req: Request, res: Response) => {
    try {
      const {
        writtenText = "",
        userPrompt = "",
        recentHistory = [],
        language = "fr",
        style = "concise",
        actionLabels = [],
      } = req.body as {
        writtenText?: string;
        userPrompt?: string;
        recentHistory?: Array<{ role?: string; text?: string }>;
        language?: "fr" | "en";
        style?: "concise" | "guided";
        actionLabels?: string[];
      };

      const raw = String(writtenText || "").trim().slice(0, 3500);
      if (!raw) {
        res.status(400).json({ error: "Aucun contenu à résumer à l'oral." });
        return;
      }

      const lang = language === "en" ? "en" : "fr";
      const safeActions = Array.isArray(actionLabels)
        ? actionLabels.filter((x) => typeof x === "string" && x.trim()).slice(0, 5)
        : [];
      const safeHistory = Array.isArray(recentHistory)
        ? recentHistory
            .filter(
              (m) =>
                m &&
                (m.role === "user" || m.role === "assistant") &&
                typeof m.text === "string" &&
                m.text.trim()
            )
            .slice(-6)
            .map(
              (m) =>
                `${m.role === "user" ? "Élève" : "Assistant"} : ${String(m.text)
                  .replace(/\s+/g, " ")
                  .trim()
                  .slice(0, 260)}`
            )
        : [];
      const maxSentences =
        style === "guided" ? "2 à 3 phrases courtes" : "1 à 2 phrases courtes";

      const systemInstruction =
        lang === "en"
          ? [
              "You are a warm, relaxed, courteous, genuinely enthusiastic live voice tutor.",
              "NEVER read the written answer verbatim, never recite bullet lists, code, Markdown, or long formulas.",
              `Answer in ${style === "guided" ? "2 to 3 crisp natural sentences" : "1 to 2 crisp natural sentences"} with a lively conversational flow.`,
              "Use subtle natural human discourse cues ('Oh', 'Alright', 'Well', 'You see'), gentle breathing rhythm (`<breath>` at most once between two clauses), and keep the context from recent turns.",
              "If the user's request looks ambiguous, garbled, incomplete, or nonsensical, acknowledge it gracefully and warmly, e.g. 'Oh, I think I missed a tiny bit there — did you mean ... or want to clarify that?'",
              "Put light natural emphasis on the key takeaway and leave the door open for follow-up.",
              "Output ONLY plain spoken words (plus optional single `<breath>`). No Markdown, no quotes, no emojis.",
            ].join(" ")
          : [
              "Tu es un vrai tuteur vocal conversationnel : style oral relâché, très courtois, souriant et franchement enthousiaste !",
              "INTERDIT de réciter mot pour mot la réponse écrite à l'écran, ni de lire des listes à puces, du Markdown, du code ou des formules brutes.",
              `Réponds en ${maxSentences}, vives et fluides, en donnant immédiatement l'idée clé avec entrain, puis en laissant la main à l'élève.`,
              "Intègre avec naturel et légèreté des particules de langage humain (« ah », « alors », « tu vois », « écoute », « hop », « super »), une pause respiratoire `<breath>` si utile entre deux idées, et appuie sur les mots-clés essentiels par la tournure de phrase.",
              "Utilise la mémoire récente pour enchaîner intelligemment sans répéter ce qui vient d'être dit.",
              "Si la requête de l'élève paraît ambiguë, tronquée, mal transcrite ou peu claire, annonce-le de façon très fluide, polie et élégante (ex : « Ah, j'ai l'impression qu'il m'a manqué un petit détail… <breath> Tu voulais qu'on regarde plutôt ce point-là, ou tu peux me le reformuler ? »).",
              "Retourne uniquement du texte parlé naturel (un seul `<breath>` max autorisé), sans Markdown, sans guillemets et sans émojis.",
            ].join(" ");

      const promptParts = [
        safeHistory.length > 0
          ? `Mémoire récente de la conversation :\n${safeHistory.join("\n")}`
          : "",
        userPrompt
          ? `Dernière demande de l'utilisateur : ${String(userPrompt).slice(0, 500)}`
          : "",
        safeActions.length > 0
          ? `Actions déjà affichées dans l'app : ${safeActions.join(", ")}`
          : "",
        `Réponse écrite affichée à l'écran :\n${raw}`,
      ]
        .filter(Boolean)
        .join("\n\n");

      const client = getAiClient();
      await discoverGeminiModels(false);
      const voiceModel = getGeminiFallbackCandidates(undefined, false)[0];
      await paceUpstreamGeminiCall(voiceModel);
      const interaction = await withTimeout(
        client.interactions.create(
          {
            model: voiceModel,
            input: promptParts,
            system_instruction: systemInstruction,
            generation_config: { thinking_level: "minimal" },
            store: false,
          } as never,
          { retries: { strategy: "none" }, timeout_ms: 17_000 } as never
        ),
        18_000,
        "Résumé vocal"
      );

      const spokenReply = String(interaction.output_text || "")
        .replace(/[*_`#>~]+/g, "")
        .replace(/\s+/g, " ")
        .trim();

      if (!spokenReply) {
        res.status(502).json({ error: "Impossible de préparer la réponse vocale." });
        return;
      }

      res.json({ spokenReply, language: lang });
    } catch (err) {
      if (isHardQuotaError(err)) {
        noteModelRateLimit(getGeminiFallbackCandidates(undefined, false)[0], err);
      }
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Synchronized step-by-step Tableau voice narration with SSML-like <mark name="blockId"/> tags
  // linking each spoken logical block to a real graphical element/zone on the whiteboard.
  app.post("/api/tableau/narrate", async (req: Request, res: Response) => {
    try {
      const {
        title = "",
        prose = "",
        blocks = [],
        language = "fr",
      } = req.body as {
        title?: string;
        prose?: string;
        blocks?: Array<{
          id?: string;
          zoneId?: string;
          label?: string;
          summary?: string;
          bounds?: { x: number; y: number; width: number; height: number };
        }>;
        language?: "fr" | "en";
      };

      const safeBlocks = Array.isArray(blocks)
        ? blocks
            .filter(
              (b) =>
                b &&
                typeof b.id === "string" &&
                b.id.trim() &&
                b.bounds &&
                Number.isFinite(b.bounds.x) &&
                Number.isFinite(b.bounds.y)
            )
            .slice(0, 12)
        : [];

      if (safeBlocks.length === 0) {
        res.status(400).json({ error: "Aucun bloc graphique à expliquer sur le tableau." });
        return;
      }

      const lang = language === "en" ? "en" : "fr";
      const narrateCacheKey = `narrate:${lang}:${crypto
        .createHash("sha256")
        .update(
          JSON.stringify({
            title: String(title || "").slice(0, 200),
            prose: String(prose || "").slice(0, 3400),
            blocks: safeBlocks.map((b) => ({
              id: b.id,
              label: b.label,
              summary: b.summary,
            })),
          })
        )
        .digest("hex")
        .slice(0, 24)}`;

      const cachedNarrate = getServerCachedResult<Record<string, unknown>>(narrateCacheKey);
      if (cachedNarrate) {
        res.json(cachedNarrate);
        return;
      }

      const blockCatalog = safeBlocks
        .map(
          (b, idx) =>
            `${idx + 1}. id="${b.id}" | zone="${b.zoneId || ""}" | contenu="${String(b.summary || b.label || `Élément ${idx + 1}`).slice(0, 900)}"`
        )
        .join("\n");

      const systemInstruction =
        lang === "en"
          ? [
              "You are an exceptional private teacher speaking directly to the student to answer their question or explain their document clearly while synchronized highlights follow on the board.",
              "ABSOLUTE BAN ON UI META-TALK: NEVER say 'Look at this block', 'This zone shows', 'In the card/box/legend', 'The title says', or mention boxes, zones, blocks, cards, or slides. Talk ONLY about the real subject (molecules, forces, theorems, numbers, glassware, historical causes, text evidence) as a human teacher explaining face-to-face.",
              "PROGRESSIVE STEP-BY-STEP PEDAGOGY ACROSS ALL SUBJECTS: Unless the student asked to skip basics, ALWAYS start from the simplest foundations (what each term/quantity/object means individually + concrete intuition), then walk through EVERY intermediate conversion or proof step without skipping anything (e.g. unit circle R=1, pi rad = 180 deg so pi/6 = 30 deg, triangle proof of sqrt(3)/2 and 1/2), and conclude with deeper connections and a concrete numerical example + exam trap.",
              "SYNC RULE: Put targetId and annotationStyle ('highlight' | 'underline' | 'box' | 'circle') in each step object, and start text with <mark name=\"EXACT_ID\"/> followed by 3 to 5 clear, natural spoken sentences matching the visual element highlighted.",
              'Return STRICT JSON ONLY: {"steps":[{"targetId":"EXACT_ID","annotationStyle":"highlight|underline|box|circle","text":"<mark name=\\"EXACT_ID\\"/> Clear, concrete pedagogical explanation..."}]}',
              "No Markdown, no raw LaTeX backslashes, never mention JSON or IDs.",
            ].join(" ")
          : [
              "Tu es un professeur particulier d'exception qui répond DIRECTEMENT et concrètement à la question ou au document de l'élève, pendant que le tableau surligne les repères visuels correspondants.",
              "INTERDICTION ABSOLUE DU MÉTA-DISCOURS D'INTERFACE : Ne dis JAMAIS « Regardons ce bloc », « Sur cette zone », « Cette carte montre », « Le titre indique », « Passons à l'encadré suivant » et ne commente jamais les boîtes, zones, légendes ou titres ! Parle UNIQUEMENT du sujet réel (définitions, angles, espèces chimiques, liaisons, verrerie, forces, théorèmes, calculs, arguments du document) comme un vrai professeur en cours particulier.",
              "PÉDAGOGIE PROGRESSIVE UNIVERSELLE (toutes disciplines) : Sauf si l'élève demande explicitement un niveau avancé, commence TOUJOURS par les bases simples (ce qu'est chaque notion/grandeur prise isolément et son sens concret), puis explique CHAQUE étape intermédiaire sans jamais sauter de calcul ou de conversion (par exemple en trigonométrie : cercle de rayon 1, puis conversion pi rad = 180° donc pi/6 = 30°, puis preuve géométrique de cos = √3/2 et sin = 1/2), avant de conclure sur l'approfondissement, l'exemple chiffré et le piège d'examen.",
              "COHÉRENCE STRICTE VISUEL ↔ ORAL : Le texte de chaque étape DOIT décrire précisément l'élément concret correspondant à `targetId` (ne parle jamais d'une définition abstraite en pointant un simple trait : associe les définitions et symboles à la légende ou à la figure complète).",
              "RÈGLE DE SYNCHRONISATION : associe à chaque étape un `targetId` exact et `annotationStyle` parmi `'highlight' | 'underline' | 'box' | 'circle'`, et commence `text` par `<mark name=\"ID_EXACT\"/>` suivi de 3 à 5 phrases orales naturelles, claires et concrètes.",
              'Retourne UNIQUEMENT du JSON strict : {"steps":[{"targetId":"ID_EXACT","annotationStyle":"highlight|underline|box|circle","text":"<mark name=\\"ID_EXACT\\"/> Explication orale directe, concrète et structurée..."}]}',
              "Aucun Markdown, aucune commande LaTeX brute (`\\frac`, `\\times`... écris en français parlé clair), ne prononce jamais le mot JSON ni les identifiants.",
            ].join(" ");

      const promptText = [
        `Question ou sujet de l'élève : ${String(title || "Explication").slice(0, 240)}`,
        prose ? `Explication de référence complète :\n${String(prose).slice(0, 3400)}` : "",
        `Repères visuels disponibles sur le tableau (associe chaque étape pédagogique à l'ID le plus pertinent) :\n${blockCatalog}`,
      ]
        .filter(Boolean)
        .join("\n\n");

      const allowedAnnotations = new Set(["highlight", "underline", "box", "circle"]);
      const defaultCycle: Array<"highlight" | "underline" | "box" | "circle"> = [
        "box",
        "highlight",
        "circle",
        "underline",
      ];

      const buildDeterministicSteps = () => {
        const cleanedProse = String(prose || "")
          .replace(/```[\s\S]*?```/g, " ")
          .replace(/<mark[^>]*>([\s\S]*?)<\/mark>/gi, "$1")
          .replace(/\$\$([\s\S]*?)\$\$/g, "$1")
          .replace(/\$([^$\n]+?)\$/g, "$1")
          .replace(/[#>*_`~|]+/g, " ")
          .replace(/\s+/g, " ")
          .trim();
        const proseSentences = cleanedProse
          .split(/(?<=[.!?])\s+/)
          .map((s) => s.trim())
          .filter((s) => s.length > 18);

        return safeBlocks.map((b, idx) => {
          const ann = defaultCycle[idx % defaultCycle.length];
          const rawLabel = String(b.label || `Point ${idx + 1}`).slice(0, 90);
          const label =
            rawLabel
              .replace(
                /^(?:\d+\.\s*)?(?:Schémas?\s*&\s*Structure|Mécanisme\s*&\s*Exemple|Explication\s*&\s*Principe|Exemple\s*pas\s*[àa]\s*pas|Légende\s*&\s*symboles|Calcul\s*pas\s*[àa]\s*pas)\s*[—–:-]?\s*/i,
                ""
              )
              .trim() || rawLabel;
          const summary = String(b.summary || "").trim().slice(0, 340);
          const start = Math.floor((idx * proseSentences.length) / safeBlocks.length);
          const end = Math.max(
            start + 1,
            Math.floor(((idx + 1) * proseSentences.length) / safeBlocks.length)
          );
          const proseSlice = proseSentences.slice(start, end).join(" ").trim();
          const text =
            proseSlice ||
            summary ||
            (lang === "en"
              ? `${label}: follow the core relationship between the quantities and verify the units step by step.`
              : `${label} : examinons directement le lien entre les grandeurs en jeu et vérifions chaque étape du raisonnement.`);
          return {
            id: `step-${idx}-${b.id}`,
            targetId: b.id!,
            zoneId: b.zoneId || "",
            label,
            text,
            markTag: `<mark name="${b.id}"/>`,
            annotationStyle: ann,
            bounds: b.bounds!,
          };
        });
      };

      let parsedSteps: Array<{
        targetId?: string;
        annotationStyle?: string;
        text?: string;
      }> = [];
      let fallbackUsed = false;
      let fallbackReason = "";

      await discoverGeminiModels(false);
      const narrateModel = getGeminiFallbackCandidates(undefined, true)[0];
      try {
        const client = getAiClient();
        await paceUpstreamGeminiCall(narrateModel);
        const interaction = await withTimeout(
          client.interactions.create(
            {
              model: narrateModel,
              input: `${systemInstruction}\n\n${promptText}`,
              generation_config: {
                thinking_level: pickThinkingLevelString(narrateModel, "minimal"),
              },
              store: false,
            } as never,
            { retries: { strategy: "none" }, timeout_ms: 6_500 } as never
          ),
          7_000,
          "Narration synchronisée du tableau"
        );

        const rawJson = String(interaction.output_text || "{}")
          .replace(/^```json\s*/i, "")
          .replace(/```$/i, "")
          .trim();
        const jsonStart = rawJson.indexOf("{");
        const jsonEnd = rawJson.lastIndexOf("}");
        const candidate =
          jsonStart >= 0 && jsonEnd > jsonStart
            ? rawJson.slice(jsonStart, jsonEnd + 1)
            : rawJson;
        const parsed = JSON.parse(candidate) as {
          steps?: Array<{
            targetId?: string;
            annotationStyle?: string;
            text?: string;
          }>;
        };
        if (Array.isArray(parsed.steps)) {
          parsedSteps = parsed.steps;
        }
      } catch (llmErr) {
        if (isHardQuotaError(llmErr)) {
          noteModelRateLimit(narrateModel, llmErr);
        }
        fallbackUsed = true;
        fallbackReason =
          llmErr instanceof Error ? llmErr.message : String(llmErr ?? "LLM unavailable");
        parsedSteps = [];
      }

      const byId = new Map(safeBlocks.map((b) => [b.id!, b]));
      const steps = parsedSteps
        .filter((s) => s && typeof s.targetId === "string" && byId.has(s.targetId) && typeof s.text === "string" && s.text.trim())
        .map((s, idx) => {
          const block = byId.get(s.targetId!)!;
          // Strip inline <mark .../> tag from displayed subtitle while locking it into ssmlScript
          const cleanSpeech = String(s.text || "")
            .replace(/<mark[^>]*\/?>/gi, "")
            .replace(/[*_`#>~]+/g, "")
            .replace(/\s+/g, " ")
            .trim();
          const markTag = `<mark name="${block.id}"/>`;
          const ann =
            s.annotationStyle && allowedAnnotations.has(s.annotationStyle)
              ? (s.annotationStyle as "highlight" | "underline" | "box" | "circle")
              : defaultCycle[idx % defaultCycle.length];
          return {
            id: `step-${idx}-${block.id}`,
            targetId: block.id!,
            zoneId: block.zoneId || "",
            label: String(block.label || `Étape ${idx + 1}`).slice(0, 90),
            text: cleanSpeech,
            markTag,
            annotationStyle: ann,
            bounds: block.bounds!,
          };
        });

      const finalSteps = steps.length > 0 ? steps : buildDeterministicSteps();
      if (steps.length === 0 && !fallbackUsed) {
        fallbackUsed = true;
        fallbackReason = "Réponse structurée vide : étapes déterministes utilisées.";
      }

      const ssmlScript = `<speak>${finalSteps
        .map((s) => `${s.markTag}${s.text}<break time="280ms"/>`)
        .join(" ")}</speak>`;

      const responsePayload = {
        language: lang,
        ssmlScript,
        steps: finalSteps,
        fallbackUsed,
        ...(fallbackReason ? { fallbackReason: fallbackReason.slice(0, 240) } : {}),
      };
      if (!fallbackUsed) {
        setServerCachedResult(narrateCacheKey, responsePayload);
      }
      res.json(responsePayload);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Fast mid-explanation Q&A for Tableau tours: pause -> answer concisely -> resume
  app.post("/api/tableau/answer", async (req: Request, res: Response) => {
    try {
      const {
        question = "",
        title = "",
        currentStepLabel = "",
        currentStepText = "",
        boardContext = "",
        language = "fr",
      } = req.body as {
        question?: string;
        title?: string;
        currentStepLabel?: string;
        currentStepText?: string;
        boardContext?: string;
        language?: "fr" | "en";
      };

      const cleanQ = String(question || "").trim().slice(0, 600);
      if (!cleanQ) {
        res.status(400).json({ error: "Posez une question pour interrompre et interroger le tableau." });
        return;
      }

      const lang = language === "en" ? "en" : "fr";
      const systemInstruction =
        lang === "en"
          ? "You are a warm, lively interactive tutor paused mid-explanation on a whiteboard. Answer the student's question in 2 to 3 concise, clear spoken sentences (no Markdown, no LaTeX commands). End naturally by letting them know you're ready to resume the explanation where you paused."
          : "Tu es un professeur chaleureux, courtois et enthousiaste qui a mis en pause son explication pour répondre à une question en plein milieu. Réponds directement et concrètement en 2 à 3 phrases orales claires (sans Markdown ni commande LaTeX brute, sans jamais mentionner de blocs ou de zones). Termine naturellement en indiquant qu'on peut reprendre juste où on s'était arrêté.";

      const promptText = [
        title ? `Sujet du tableau : ${String(title).slice(0, 180)}` : "",
        currentStepLabel
          ? `Étape en cours (en pause) : ${String(currentStepLabel).slice(0, 120)}`
          : "",
        currentStepText
          ? `Ce qu'on expliquait juste avant : ${String(currentStepText).slice(0, 400)}`
          : "",
        boardContext ? `Contexte du tableau : ${String(boardContext).slice(0, 1200)}` : "",
        `Question de l'élève : « ${cleanQ} »`,
      ]
        .filter(Boolean)
        .join("\n\n");

      const client = getAiClient();
      await discoverGeminiModels(false);
      const answerModel = getGeminiFallbackCandidates(undefined, true)[0];
      await paceUpstreamGeminiCall(answerModel);
      const interaction = await withTimeout(
        client.interactions.create(
          {
            model: answerModel,
            input: `${systemInstruction}\n\n${promptText}`,
            generation_config: {
              thinking_level: pickThinkingLevelString(answerModel, "minimal"),
            },
            store: false,
          } as never,
          { retries: { strategy: "none" }, timeout_ms: 10_000 } as never
        ),
        11_000,
        "Réponse rapide en cours de narration"
      );

      const answer = String(interaction.output_text || "")
        .replace(/[*_`#>~]+/g, "")
        .replace(/\s+/g, " ")
        .trim();

      res.json({
        answer:
          answer ||
          (lang === "en"
            ? "Great question! Take a second to check this key point, and whenever you're ready, we'll resume right here."
            : "Excellente question ! L'idée clé ici repose sur le mécanisme qu'on vient de poser. Dès que tu es prêt, on reprend juste ici."),
        language: lang,
      });
    } catch (err) {
      if (isHardQuotaError(err)) {
        noteModelRateLimit(getGeminiFallbackCandidates(undefined, true)[0], err);
      }
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post("/api/explain", async (req, res) => {
    try {
      const rawText = String(req.body?.text || "").trim();
      const context = String(req.body?.context || "").trim().slice(0, 800);
      const mode = String(req.body?.mode || "explain").trim();
      const academicTier = String(req.body?.academicTier || "lycee").trim();
      const subject = String(req.body?.subject || "").trim();
      if (!rawText || rawText.length < 2) {
        res.status(400).json({ error: "Sélectionnez un texte à expliquer." });
        return;
      }
      const snippet = rawText.slice(0, 1400);
      const explainCacheKey = `explain:${mode}:${academicTier}:${crypto
        .createHash("sha256")
        .update(`${subject}|${context}|${snippet}`)
        .digest("hex")
        .slice(0, 24)}`;
      const cachedExplain = getServerCachedResult<{ explanation: string; mode: string }>(
        explainCacheKey
      );
      if (cachedExplain) {
        res.json(cachedExplain);
        return;
      }

      const client = getAiClient();

      let modeInstruction =
        "Explique clairement, directement et pédagogiquement (en français, 3 à 5 phrases structurées) l'élément sélectionné : ce que c'est, son rôle et un point d'attention.";
      if (mode === "dissect") {
        modeInstruction =
          "Décortique pas à pas l'extrait sélectionné : (1) sens de chaque terme/symbole clé, (2) mécanisme ou raisonnement étape par étape, (3) erreur classique à éviter. Reste concis (5 à 8 lignes max) avec Markdown léger.";
      } else if (mode === "schema") {
        modeInstruction =
          "Schématise et légende l'extrait sélectionné : donne un mini-schéma structuré en texte/flèches (A → B → C ou formule décomposée) suivi d'une légende claire de chaque symbole, grandeur ou concept.";
      } else if (mode === "hypotheses") {
        modeInstruction =
          "Extrais les hypothèses, conditions de validité, théorèmes/formules mobilisés et unités ou limites d'application implicites dans l'extrait sélectionné.";
      }

      const prompt = [
        modeInstruction,
        getServerMethodologyDirective(subject, academicTier, "deep"),
        context ? `Contexte du document : ${context}` : "",
        `Extrait sélectionné : « ${snippet} »`,
      ]
        .filter(Boolean)
        .join("\n\n");

      let explanation = "";
      await discoverGeminiModels(false);
      const models = getGeminiFallbackCandidates(undefined, false).slice(0, 2);
      let lastErr: unknown = null;
      for (const model of models) {
        if (getModelCooldownRemainingSec(model) > 0) {
          lastErr = new Error(
            `RESOURCE_EXHAUSTED (429): ${model} en pause. Retry in ${getModelCooldownRemainingSec(model)}s.`
          );
          continue;
        }
        try {
          await paceUpstreamGeminiCall(model);
          const interaction = await withTimeout(
            client.interactions.create(
              {
                model,
                input: prompt,
                generation_config: {
                  thinking_level: pickThinkingLevelString(model, "minimal"),
                },
                store: false,
              } as never,
              { retries: { strategy: "none" }, timeout_ms: 24_000 } as never
            ),
            25_000,
            `Explication (${model})`
          );
          const outputs = Array.isArray((interaction as { outputs?: unknown[] }).outputs)
            ? ((interaction as { outputs?: Array<{ type?: string; text?: string }> }).outputs ?? [])
            : [];
          const fromOutputs = outputs
            .filter((o) => o?.type === "text" && typeof o.text === "string")
            .map((o) => o.text || "")
            .join("\n")
            .trim();
          const fromOutputText = String(
            (interaction as { output_text?: unknown }).output_text ?? ""
          ).trim();
          explanation = normalizeStemTranscriptionServer(
            fromOutputText || fromOutputs,
            true
          );
          if (explanation) break;
        } catch (err) {
          lastErr = err;
          if (isHardQuotaError(err)) {
            noteModelRateLimit(model, err);
            throw err;
          }
          if (!isRetryableModelError(err)) throw err;
          await sleepMs(160);
        }
      }

      if (!explanation) {
        if (lastErr) throw lastErr;
        res.status(502).json({ error: "Aucune explication générée." });
        return;
      }
      const explainPayload = { explanation, mode };
      setServerCachedResult(explainCacheKey, explainPayload);
      res.json(explainPayload);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  const ALLOWED_AUDIO_MIMES = new Set([
    "audio/mpeg",
    "audio/mp3",
    "audio/wav",
    "audio/x-wav",
    "audio/mp4",
    "audio/x-m4a",
    "audio/m4a",
    "audio/ogg",
    "audio/webm",
    "audio/flac",
    "audio/aac",
  ]);
  const ALLOWED_VIDEO_MIMES = new Set([
    "video/mp4",
    "video/webm",
    "video/quicktime",
  ]);

  app.post("/api/media/analyze", async (req: Request, res: Response) => {
    try {
      const {
        media,
        mode = "detailed",
        instructions = "",
      } = req.body as {
        media?: { name?: string; mimeType?: string; base64?: string };
        mode?: "transcript" | "summary" | "detailed";
        instructions?: string;
      };

      const rawMime = String(media?.mimeType || "")
        .split(";")[0]
        .trim()
        .toLowerCase();
      const isAudio = ALLOWED_AUDIO_MIMES.has(rawMime);
      const isVideo = ALLOWED_VIDEO_MIMES.has(rawMime);

      if (!isAudio && !isVideo) {
        res.status(400).json({
          error:
            "Format non pris en charge. Importez un audio (MP3, WAV, M4A, OGG, WEBM, FLAC) ou une vidéo (MP4, WEBM, MOV).",
        });
        return;
      }

      const rawBase64 = typeof media?.base64 === "string" ? media.base64 : "";
      const cleanBase64 = rawBase64.includes(",")
        ? rawBase64.split(",")[1]
        : rawBase64;
      if (!cleanBase64 || cleanBase64.length < 32 || cleanBase64.length > 20_000_000) {
        res.status(400).json({
          error:
            "Le fichier audio ou vidéo est vide ou trop volumineux (limite ~14 Mo pour l'analyse directe).",
        });
        return;
      }

      const normalizedMime =
        rawMime === "audio/mp3"
          ? "audio/mpeg"
          : rawMime === "audio/m4a" || rawMime === "audio/x-m4a"
            ? "audio/mp4"
            : rawMime;

      const mediaKind: "audio" | "video" = isVideo ? "video" : "audio";
      const safeMode: "transcript" | "summary" | "detailed" =
        mode === "transcript" || mode === "summary" ? mode : "detailed";
      const safeName = String(media?.name || (isVideo ? "Vidéo" : "Audio")).slice(0, 120);
      const safeInstructions = String(instructions || "").trim().slice(0, 500);

      const ai = getAiClient();
      // Single multimodal Gemini call (avoids doubling quota usage with a separate draft transcription call)
      const verbatimAudioDraft = "";

      const modeDirective =
        safeMode === "transcript"
          ? "Produis une retranscription fidèle et horodatée (segments avec repères temporels `00:00`, locuteurs si identifiables, formules ou termes techniques en LaTeX si pertinents)."
          : safeMode === "summary"
            ? "Produis un résumé clair, structuré et rapide à réviser (idées maîtresses, définitions, points à retenir et court extrait de transcription)."
            : "Produis une analyse pédagogique détaillée : présentation de la ressource, découpage horodaté en chapitres/segments, concepts clés, formules éventuelles, nuances/exemples visuels (pour une vidéo), erreurs fréquentes et questions de révision.";

      const textPrompt = [
        `Analyse ce fichier ${isVideo ? "vidéo" : "audio"} intitulé "${safeName}".`,
        modeDirective,
        safeInstructions ? `Consigne spécifique de l'utilisateur : ${safeInstructions}` : "",
        "Réponds en français en JSON strict avec :",
        "- `title` : titre clair et parlant",
        "- `durationEstimate` : estimation de durée (ex. '02:35')",
        "- `summary` : synthèse concise",
        "- `transcript` : texte transcrit complet (fidèle)",
        "- `segments` : liste chronologique `{ timestamp, label, content }`",
        "- `keyPoints` : points essentiels",
        "- `keyFormulas` : formules/notations clés si présentes (LaTeX `$...$`)",
        "- `revisionQuestions` : 3 à 6 questions d'auto-évaluation issues du média",
        "- `markdownContent` : document complet prêt à exporter en PDF/DOCX ou envoyer dans le chat IA.",
      ]
        .filter(Boolean)
        .join("\n");

      const schema = {
        type: "object",
        properties: {
          title: { type: "string" },
          durationEstimate: { type: "string" },
          summary: { type: "string" },
          transcript: { type: "string" },
          segments: {
            type: "array",
            items: {
              type: "object",
              properties: {
                timestamp: { type: "string" },
                label: { type: "string" },
                content: { type: "string" },
              },
              required: ["timestamp", "label", "content"],
            },
          },
          keyPoints: { type: "array", items: { type: "string" } },
          keyFormulas: { type: "array", items: { type: "string" } },
          revisionQuestions: { type: "array", items: { type: "string" } },
          markdownContent: { type: "string" },
        },
        required: [
          "title",
          "summary",
          "transcript",
          "segments",
          "keyPoints",
          "markdownContent",
        ],
      };

      await discoverGeminiModels(false);
      const models = getGeminiFallbackCandidates(undefined, false).slice(0, 2);
      let lastErr: unknown = null;
      for (const model of models) {
        if (getModelCooldownRemainingSec(model) > 0) {
          lastErr = new Error(
            `RESOURCE_EXHAUSTED (429): ${model} en pause. Retry in ${getModelCooldownRemainingSec(model)}s.`
          );
          continue;
        }
        try {
          await paceUpstreamGeminiCall(model);
          const interaction = await withTimeout(
            ai.interactions.create(
              {
                model,
                system_instruction:
                  "Tu es un moteur d'analyse audiovisuelle et pédagogique multimodal. Tu transcris, découpes en chapitres horodatés, analyses le ton, les concepts et les éléments visuels (vidéo) pour aider un étudiant à étudier efficacement.",
                input: [
                  {
                    type: mediaKind,
                    mime_type: normalizedMime,
                    data: cleanBase64,
                  },
                  {
                    type: "text",
                    text: textPrompt,
                  },
                ] as never,
                generation_config: { thinking_level: "low" },
                response_format: {
                  type: "text",
                  mime_type: "application/json",
                  schema,
                },
                store: false,
              } as never,
              { retries: { strategy: "none" }, timeout_ms: 88_000 } as never
            ),
            90000,
            model
          );

          const parsed = parseJsonObject<Record<string, unknown>>(
            (interaction.output_text ?? "").trim()
          );

          res.json({
            title: String(parsed.title || safeName),
            mediaKind,
            mode: safeMode,
            sourceFileName: safeName,
            durationEstimate: String(parsed.durationEstimate || ""),
            summary: normalizeStemTranscriptionServer(String(parsed.summary || ""), true),
            transcript: normalizeStemTranscriptionServer(
              String(parsed.transcript || verbatimAudioDraft || ""),
              false
            ),
            segments: Array.isArray(parsed.segments)
              ? parsed.segments
                  .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === "object"))
                  .slice(0, 40)
                  .map((s) => ({
                    timestamp: String(s.timestamp || "00:00"),
                    label: String(s.label || "Segment"),
                    content: normalizeStemTranscriptionServer(String(s.content || ""), true),
                  }))
              : [],
            keyPoints: Array.isArray(parsed.keyPoints)
              ? parsed.keyPoints.map((kp) => normalizeStemTranscriptionServer(String(kp), true))
              : [],
            keyFormulas: Array.isArray(parsed.keyFormulas)
              ? parsed.keyFormulas.map((kf) => normalizeStemTranscriptionServer(String(kf), true))
              : [],
            revisionQuestions: Array.isArray(parsed.revisionQuestions)
              ? parsed.revisionQuestions.map(String)
              : [],
            markdownContent: normalizeStemTranscriptionServer(
              String(parsed.markdownContent || ""),
              true
            ),
          });
          return;
        } catch (err) {
          lastErr = err;
          if (isHardQuotaError(err)) {
            noteModelRateLimit(model, err);
            throw err;
          }
          if (!isRetryableModelError(err)) throw err;
          await sleepMs(650);
        }
      }
      throw lastErr || new Error("Impossible d'analyser ce média.");
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });


  const distPath = path.resolve(__dirname, "dist");
  const publicPath = path.resolve(__dirname, "public");
  const distIndexPath = path.join(distPath, "index.html");
  const useCompiledDist =
    process.env.USE_VITE_MIDDLEWARE !== "true" && fs.existsSync(distIndexPath);

  if (useCompiledDist) {
    // Serve pre-bundled dist/ with gzip + ETag caching so cold loads make ~3 requests instead of ~400+
    const gzipCache = new Map<
      string,
      { mtimeMs: number; size: number; etag: string; buf: Buffer }
    >();
    const mimeByExt: Record<string, string> = {
      ".js": "application/javascript; charset=utf-8",
      ".mjs": "application/javascript; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".html": "text/html; charset=utf-8",
      ".json": "application/json; charset=utf-8",
      ".svg": "image/svg+xml",
      ".wasm": "application/wasm",
    };

    let lazyVitePromise: Promise<{
      middlewares: express.RequestHandler;
    } | null> | null = null;
    const getLazyVite = () => {
      if (process.env.NODE_ENV === "production") {
        return Promise.resolve(null);
      }
      if (!lazyVitePromise) {
        lazyVitePromise = (async () => {
          try {
            const { createServer: createViteServer } = await import("vite");
            return await createViteServer({
              server: { middlewareMode: true },
              appType: "spa",
            });
          } catch {
            return null;
          }
        })();
      }
      return lazyVitePromise;
    };

    const fallbackWithoutDist = async (
      req: Request,
      res: Response,
      next: express.NextFunction
    ) => {
      const vite = await getLazyVite();
      if (vite) {
        return vite.middlewares(req, res, next);
      }
      if (!res.headersSent) {
        res.setHeader("Retry-After", "1");
        res.setHeader("Cache-Control", "no-store");
        res
          .status(503)
          .type("text/plain")
          .send("Application en cours de mise à jour, veuillez réessayer.");
      }
    };

    const sendCompressedIfAvailable = (
      req: Request,
      res: Response,
      fullPath: string,
      ext: string,
      immutable: boolean
    ): boolean => {
      const mime = mimeByExt[ext];
      if (!mime || !fs.existsSync(fullPath)) return false;
      try {
        const stat = fs.statSync(fullPath);
        if (!stat.isFile()) return false;
        const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
        res.setHeader("ETag", etag);
        res.setHeader(
          "Cache-Control",
          immutable ? "public, max-age=31536000, immutable" : "no-store"
        );
        if (req.headers["if-none-match"] === etag) {
          res.status(304).end();
          return true;
        }
        const acceptEnc = String(req.headers["accept-encoding"] ?? "");
        if (!acceptEnc.includes("gzip") || stat.size > 16 * 1024 * 1024) {
          res.setHeader("Content-Type", mime);
          if (req.method === "HEAD") {
            res.setHeader("Content-Length", String(stat.size));
            res.status(200).end();
            return true;
          }
          res.sendFile(fullPath, (err) => {
            if (err && !res.headersSent) {
              res.status(404).end();
            }
          });
          return true;
        }

        let entry = gzipCache.get(fullPath);
        if (!entry || entry.mtimeMs !== stat.mtimeMs || entry.size !== stat.size) {
          const raw = fs.readFileSync(fullPath);
          const buf = zlib.gzipSync(raw, { level: 6 });
          if (gzipCache.size > 60) gzipCache.clear();
          entry = { mtimeMs: stat.mtimeMs, size: stat.size, etag, buf };
          gzipCache.set(fullPath, entry);
        }

        res.setHeader("Content-Type", mime);
        res.setHeader("Content-Encoding", "gzip");
        res.setHeader("Vary", "Accept-Encoding");
        res.setHeader("Content-Length", String(entry.buf.length));
        if (req.method === "HEAD") res.status(200).end();
        else res.status(200).end(entry.buf);
        return true;
      } catch {
        return false;
      }
    };

    app.use((req: Request, res: Response, next) => {
      if (req.method !== "GET" && req.method !== "HEAD") return next();
      if (req.path.startsWith("/api/")) return next();
      if (!fs.existsSync(distIndexPath)) {
        void fallbackWithoutDist(req, res, next);
        return;
      }

      const relPath =
        req.path === "/" ? "index.html" : req.path.replace(/^\/+/, "");
      const fullPath = path.resolve(distPath, relPath);
      if (
        fullPath !== distIndexPath &&
        !fullPath.startsWith(distPath + path.sep)
      ) {
        return next();
      }
      const ext = path.extname(relPath).toLowerCase();
      if (mimeByExt[ext] && fs.existsSync(fullPath)) {
        const isAsset = req.path.startsWith("/assets/");
        if (sendCompressedIfAvailable(req, res, fullPath, ext, isAsset)) {
          return;
        }
      }
      return next();
    });

    app.use(
      express.static(distPath, {
        maxAge: "365d",
        immutable: true,
        index: "index.html",
        setHeaders: (res, filePath) => {
          if (filePath.endsWith(".html")) {
            res.setHeader("Cache-Control", "no-store");
          }
        },
      })
    );

    if (fs.existsSync(publicPath)) {
      app.use(express.static(publicPath, { maxAge: "7d" }));
    }

    // Valid Express 4 SPA fallback (replaces invalid Express 5 "/{*path}" syntax!)
    app.get("*", (req: Request, res: Response, next) => {
      if (req.path.startsWith("/api/")) {
        return res.status(404).json({ error: "Route API introuvable." });
      }
      // Missing asset requests (e.g., .js/.css/.png/.wasm) return real 404, not index.html
      if (path.extname(req.path) && !req.path.endsWith(".html")) {
        return res.status(404).end();
      }
      if (!fs.existsSync(distIndexPath)) {
        void fallbackWithoutDist(req, res, next);
        return;
      }
      if (!sendCompressedIfAvailable(req, res, distIndexPath, ".html", false)) {
        res.setHeader("Cache-Control", "no-store");
        res.sendFile(distIndexPath, (err) => {
          if (err && !res.headersSent) {
            void fallbackWithoutDist(req, res, next);
          }
        });
      }
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(
      `Server listening on http://localhost:${PORT} (mode: ${
        useCompiledDist ? "bundled-dist+gzip" : "vite-middleware"
      })`
    );
  });

  const liveWss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (request, socket, head) => {
    const pathname = (request.url ?? "").split("?")[0];
    if (pathname === "/api/live-transcribe") {
      const fwd = request.headers["x-forwarded-for"];
      const ip =
        typeof fwd === "string" && fwd.trim()
          ? fwd.split(",")[0].trim()
          : request.socket.remoteAddress || "local";
      const curWs = activeWsByIp.get(ip) ?? 0;
      if (curWs >= WS_MAX_CONCURRENT_PER_IP) {
        socket.write("HTTP/1.1 429 Too Many Requests\r\n\r\n");
        socket.destroy();
        return;
      }
      liveWss.handleUpgrade(request, socket, head, (ws) => {
        activeWsByIp.set(ip, curWs + 1);
        const releaseWs = () => {
          const nextCount = (activeWsByIp.get(ip) ?? 1) - 1;
          if (nextCount <= 0) activeWsByIp.delete(ip);
          else activeWsByIp.set(ip, nextCount);
        };
        ws.once("close", releaseWs);
        liveWss.emit("connection", ws, request);
      });
    }
  });

  liveWss.on("connection", async (clientWs: WebSocket) => {
    type LiveSession = Awaited<
      ReturnType<GoogleGenAI["live"]["connect"]>
    >;
    let session: LiveSession | null = null;
    let isClosing = false;

    const sendJson = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === clientWs.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    try {
      const liveAi = getLiveAiClient();
      session = await liveAi.live.connect({
        model: "gemini-3.5-transcribe-live",
        config: {
          responseModalities: [Modality.TEXT],
          inputAudioTranscription: {
            languageCodes: [],
          },
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent;
            if (content?.interimInputTranscription?.text) {
              sendJson({
                type: "interim",
                text: content.interimInputTranscription.text,
              });
            }
            if (content?.inputTranscription?.text) {
              sendJson({
                type: "transcript",
                text: content.inputTranscription.text,
              });
            }
          },
          onerror: (err: unknown) => {
            if (!isClosing) {
              const formatted = formatApiError(err);
              if (isHardQuotaError(err)) {
                noteModelRateLimit("gemini-3.5-transcribe-live", err);
              }
              sendJson({
                type: "fallback",
                error: formatted.message,
                rateLimited: isHardQuotaError(err),
              });
            }
          },
          onclose: () => {
            if (!isClosing) {
              sendJson({ type: "closed" });
            }
          },
        },
      });

      sendJson({ type: "ready" });
    } catch (err) {
      const formatted = formatApiError(err);
      if (isHardQuotaError(err)) {
        noteModelRateLimit("gemini-3.5-transcribe-live", err);
      }
      sendJson({
        type: "fallback",
        error: formatted.message,
        rateLimited: isHardQuotaError(err),
      });
      return;
    }

    clientWs.on("message", (rawData) => {
      if (!session || isClosing) return;
      try {
        const msg = JSON.parse(rawData.toString()) as {
          type?: string;
          audio?: string;
        };
        if (msg.type === "stop") {
          isClosing = true;
          try {
            session.sendRealtimeInput({ audioStreamEnd: true });
          } catch {
            // ignore
          }
          setTimeout(() => {
            sendJson({ type: "done" });
            try {
              session?.close();
            } catch {
              // ignore
            }
            if (clientWs.readyState === clientWs.OPEN) {
              clientWs.close();
            }
          }, 120);
          return;
        }
        if (typeof msg.audio === "string" && msg.audio.length > 0) {
          session.sendRealtimeInput({
            audio: {
              data: msg.audio,
              mimeType: "audio/pcm;rate=16000",
            },
          });
        }
      } catch {
        // ignore malformed audio frames
      }
    });

    clientWs.on("close", () => {
      isClosing = true;
      try {
        session?.close();
      } catch {
        // ignore
      }
      session = null;
    });
  });
}

createServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
