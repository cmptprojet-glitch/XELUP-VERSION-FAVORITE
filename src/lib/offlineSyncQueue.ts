export type OfflineQueueItemKind = "task" | "flashcard" | "xp";

export type OfflineSyncPhase = "online" | "offline" | "back-online" | "all-synced";

export interface OfflineQueueItem {
  id: string;
  kind: OfflineQueueItemKind;
  entityId: string;
  label: string;
  xpDelta: number;
  createdAt: number;
  status: "waiting" | "synced";
}

export interface OfflineSyncSnapshot {
  isOnline: boolean;
  phase: OfflineSyncPhase;
  items: OfflineQueueItem[];
  waitingCount: number;
  pendingXp: number;
  lastSyncedAt: number | null;
  lastSyncedCount: number;
}

const STORAGE_KEY = "xelup_offline_sync_queue_v1";
export const OFFLINE_SYNC_EVENT = "xelup-offline-sync-updated";
export const OFFLINE_XP_FLUSH_EVENT = "xelup-offline-xp-flush";

let memoryQueue: OfflineQueueItem[] | null = null;
let currentPhase: OfflineSyncPhase =
  typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "online";
let lastSyncedAt: number | null = null;
let lastSyncedCount = 0;
let listenersBound = false;
let syncTimerA: number | null = null;
let syncTimerB: number | null = null;
let cachedSnapshot: OfflineSyncSnapshot | null = null;

function readStorage(): OfflineQueueItem[] {
  if (memoryQueue !== null) return memoryQueue;
  if (typeof localStorage === "undefined") {
    memoryQueue = [];
    return memoryQueue;
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      memoryQueue = [];
      return memoryQueue;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      memoryQueue = [];
      return memoryQueue;
    }
    memoryQueue = parsed.filter(
      (item): item is OfflineQueueItem =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as OfflineQueueItem).id === "string" &&
        typeof (item as OfflineQueueItem).entityId === "string"
    );
    return memoryQueue;
  } catch {
    memoryQueue = [];
    return memoryQueue;
  }
}

function writeStorage(items: OfflineQueueItem[]) {
  memoryQueue = items;
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(-80)));
    } catch {
      // ignore quota errors
    }
  }
}

function computeSnapshot(): OfflineSyncSnapshot {
  const isOnline = typeof navigator !== "undefined" ? navigator.onLine : true;
  const items = readStorage();
  const waiting = items.filter((i) => i.status === "waiting");
  const pendingXp = waiting.reduce((sum, i) => sum + (Number(i.xpDelta) || 0), 0);
  return {
    isOnline,
    phase: currentPhase,
    items,
    waitingCount: waiting.length,
    pendingXp,
    lastSyncedAt,
    lastSyncedCount,
  };
}

function emitUpdate() {
  cachedSnapshot = computeSnapshot();
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(OFFLINE_SYNC_EVENT));
  }
}

function clearSyncTimers() {
  if (typeof window === "undefined") return;
  if (syncTimerA !== null) {
    window.clearTimeout(syncTimerA);
    syncTimerA = null;
  }
  if (syncTimerB !== null) {
    window.clearTimeout(syncTimerB);
    syncTimerB = null;
  }
}

export function flushOfflineSyncQueue() {
  const items = readStorage();
  const waiting = items.filter((i) => i.status === "waiting");
  if (waiting.length === 0) {
    currentPhase = "online";
    emitUpdate();
    return;
  }

  clearSyncTimers();
  currentPhase = "back-online";
  emitUpdate();

  const totalXp = waiting.reduce((sum, i) => sum + (Number(i.xpDelta) || 0), 0);
  const count = waiting.length;

  // Step 1: dots fly back and rows flip to "Synchronisé"
  syncTimerA = window.setTimeout(() => {
    syncTimerA = null;
    const syncedItems = readStorage().map((item) =>
      item.status === "waiting" ? { ...item, status: "synced" as const } : item
    );
    writeStorage(syncedItems);
    lastSyncedAt = Date.now();
    lastSyncedCount = count;
    currentPhase = "all-synced";
    if (totalXp > 0 && typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent(OFFLINE_XP_FLUSH_EVENT, {
          detail: { xpDelta: totalXp, count },
        })
      );
    }
    emitUpdate();

    // Step 2: settle back cleanly to quiet online state
    syncTimerB = window.setTimeout(() => {
      syncTimerB = null;
      const now = Date.now();
      const pruned = readStorage().filter(
        (item) => item.status === "waiting" || now - item.createdAt < 4500
      );
      writeStorage(pruned);
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        currentPhase = "offline";
      } else {
        currentPhase = "online";
      }
      emitUpdate();
    }, 2400);
  }, 680);
}

export function ensureOfflineSyncListeners() {
  if (listenersBound || typeof window === "undefined") return;
  listenersBound = true;

  const handleOffline = () => {
    clearSyncTimers();
    currentPhase = "offline";
    emitUpdate();
  };

  const handleOnline = () => {
    const waiting = readStorage().filter((i) => i.status === "waiting");
    if (waiting.length > 0) {
      flushOfflineSyncQueue();
    } else {
      currentPhase = "online";
      emitUpdate();
    }
  };

  window.addEventListener("offline", handleOffline);
  window.addEventListener("online", handleOnline);

  // Flush any leftover offline items from a previous session if currently online
  if (navigator.onLine) {
    const waiting = readStorage().filter((i) => i.status === "waiting");
    if (waiting.length > 0) {
      window.setTimeout(() => flushOfflineSyncQueue(), 850);
    }
  }
}

export function enqueueOfflineAction(input: {
  kind: OfflineQueueItemKind;
  entityId: string;
  label: string;
  xpDelta?: number;
}) {
  ensureOfflineSyncListeners();
  const items = readStorage();
  const xpDelta = Math.max(0, Math.round(input.xpDelta ?? 0));
  const entry: OfflineQueueItem = {
    id: `off-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    kind: input.kind,
    entityId: input.entityId,
    label: input.label,
    xpDelta,
    createdAt: Date.now(),
    status: "waiting",
  };
  writeStorage([...items.filter((i) => i.entityId !== input.entityId || i.kind !== input.kind), entry]);
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    currentPhase = "offline";
  }
  emitUpdate();
}

export function getOfflineSyncSnapshot(): OfflineSyncSnapshot {
  ensureOfflineSyncListeners();
  if (!cachedSnapshot) {
    cachedSnapshot = computeSnapshot();
  }
  return cachedSnapshot;
}

export function subscribeOfflineSync(callback: () => void): () => void {
  ensureOfflineSyncListeners();
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener(OFFLINE_SYNC_EVENT, handler);
  return () => window.removeEventListener(OFFLINE_SYNC_EVENT, handler);
}

export function getEntitySyncStatus(
  snapshot: OfflineSyncSnapshot,
  entityId: string
): "waiting" | "synced" | null {
  for (let i = snapshot.items.length - 1; i >= 0; i--) {
    if (snapshot.items[i].entityId === entityId) {
      return snapshot.items[i].status;
    }
  }
  return null;
}

export function isCurrentlyOffline(): boolean {
  return typeof navigator !== "undefined" && !navigator.onLine;
}
