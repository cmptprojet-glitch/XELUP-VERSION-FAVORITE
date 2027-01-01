/**
 * Sauvegarde en ligne du stockage local.
 *
 * L'application continue de lire et d'écrire dans localStorage. Ce module note chaque
 * clé modifiée, puis l'envoie au serveur. Chaque clé a un numéro de version : si un
 * autre appareil l'a changée entre-temps, rien n'est écrasé sans demander.
 */
import { cloudFetch } from "./net.ts";

// Hors des préfixes de l'application, pour survivre à ses propres nettoyages.
const META_KEY = "cloud:xelup:meta";
const FLUSH_DELAY_MS = 2500;
const RETRY_DELAY_MS = 30_000;
const PREFIXES = ["atelier_noir_", "xelup_", "edulia_"];

/** Caches, réglages propres à l'appareil, et données qui ne doivent pas quitter le navigateur. */
const LOCAL_ONLY = [
  "atelier_noir_api_connections_v1",
  "atelier_noir_security_prefs_v1",
  "atelier_noir_billing_prefs_v1",
  "atelier_noir_schedule_notifs_",
  "edulia_apicache_",
  "edulia_jsoncache_",
  "edulia_tableau_oral_cache_",
  "edulia_tableau_failure_log_",
  "edulia_voice_",
  "xelup_device_permissions_",
  "xelup_offline_sync_queue_",
  "xelup_pending_scan_",
];

export interface Meta {
  owner: string | null;
  ownerEmail: string;
  versions: Record<string, number>;
  dirty: string[];
  files: string[];
}

export type Notice =
  | { kind: "conflict"; keys: string[] }
  | { kind: "error"; text: string }
  | null;

const isAppKey = (key: string) => PREFIXES.some((p) => key.startsWith(p));
export const isSyncedKey = (key: string) =>
  isAppKey(key) && /^[\w.:-]{1,190}$/.test(key) && !LOCAL_ONLY.some((p) => key.startsWith(p));

export function readMeta(): Meta {
  try {
    const raw = JSON.parse(localStorage.getItem(META_KEY) ?? "{}") as Partial<Meta>;
    return {
      owner: raw.owner ?? null,
      ownerEmail: raw.ownerEmail ?? "",
      versions: raw.versions ?? {},
      dirty: raw.dirty ?? [],
      files: raw.files ?? [],
    };
  } catch {
    return { owner: null, ownerEmail: "", versions: {}, dirty: [], files: [] };
  }
}

let nativeSet: Storage["setItem"] | null = null;
let nativeRemove: Storage["removeItem"] | null = null;
const rawSet = (k: string, v: string) => (nativeSet ?? localStorage.setItem).call(localStorage, k, v);
const rawRemove = (k: string) => (nativeRemove ?? localStorage.removeItem).call(localStorage, k);

export function updateMeta(change: (meta: Meta) => void): Meta {
  const meta = readMeta();
  change(meta);
  rawSet(META_KEY, JSON.stringify(meta));
  return meta;
}

const localKeys = () =>
  Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!).filter(Boolean);

let notice: Notice = null;
const listeners = new Set<() => void>();
export const getNotice = () => notice;
export function subscribeNotice(fn: () => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
function setNotice(next: Notice) {
  if (JSON.stringify(next) === JSON.stringify(notice)) return;
  notice = next;
  listeners.forEach((fn) => fn());
}

const syncUrl = (key: string) => `/api/sync/${encodeURIComponent(key)}`;
async function inParallel<T>(items: T[], run: (item: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: 5 }, async () => {
      for (let item = queue.shift(); item !== undefined; item = queue.shift()) await run(item);
    })
  );
}

/** Efface de cet appareil les données de l'application (à la déconnexion). */
export function clearLocalData() {
  for (const key of localKeys()) if (isAppKey(key)) rawRemove(key);
  rawRemove(META_KEY);
}

/** Récupère ce qui a changé en ligne. À appeler avant de démarrer l'application. */
export async function pull(userId: string, email: string): Promise<{ isNewAccount: boolean }> {
  const res = await cloudFetch("/api/sync/");
  if (!res.ok) throw new Error(`sync ${res.status}`);
  const { entries } = (await res.json()) as {
    entries: Array<{ key: string; version: number; deleted: boolean }>;
  };

  const firstTime = readMeta().owner !== userId;
  updateMeta((m) => {
    if (!firstTime) return;
    Object.assign(m, { owner: userId, ownerEmail: email, versions: {}, files: [] });
    // Données déjà présentes sur l'appareil avant le premier compte : elles sont gardées.
    m.dirty = entries.length === 0 ? localKeys().filter(isSyncedKey) : [];
  });

  const { versions, dirty } = readMeta();
  await inParallel(
    entries.filter((e) => isSyncedKey(e.key) && versions[e.key] !== e.version && !dirty.includes(e.key)),
    async ({ key, version, deleted }) => {
      if (deleted) {
        rawRemove(key);
        updateMeta((m) => void (m.versions[key] = version));
        return;
      }
      const item = await cloudFetch(syncUrl(key));
      if (!item.ok) throw new Error(`sync ${item.status}`);
      rawSet(key, await item.text());
      const got = Number(item.headers.get("X-Version")) || version;
      updateMeta((m) => void (m.versions[key] = got));
    }
  );
  return { isNewAccount: entries.length === 0 };
}

let timer: ReturnType<typeof setTimeout> | undefined;
function schedule(delay = FLUSH_DELAY_MS) {
  clearTimeout(timer);
  timer = setTimeout(() => void flush(), delay);
}

function markDirty(key: string) {
  const meta = readMeta();
  if (!meta.dirty.includes(key)) updateMeta((m) => void m.dirty.push(key));
  schedule();
}

/** Envoie les changements en attente. Renvoie vrai si tout est enregistré en ligne. */
export function flush(): Promise<boolean> {
  clearTimeout(timer);
  // Un seul envoi à la fois, même avec plusieurs onglets ouverts.
  return navigator.locks
    ? (navigator.locks.request("xelup-sync", doFlush) as Promise<boolean>)
    : doFlush();
}

async function doFlush(): Promise<boolean> {
  const conflicts: string[] = [];
  let error: string | null = null;
  let retry = false;

  await inParallel(readMeta().dirty, async (key) => {
    const value = localStorage.getItem(key);
    const base = readMeta().versions[key] ?? 0;
    if (value === null && base === 0) {
      updateMeta((m) => void (m.dirty = m.dirty.filter((k) => k !== key)));
      return;
    }
    let res: Response;
    try {
      res = await cloudFetch(`${syncUrl(key)}?base=${base}`, {
        method: value === null ? "DELETE" : "PUT",
        body: value ?? undefined,
      });
    } catch {
      retry = true;
      return;
    }
    if (res.ok) {
      const { version } = (await res.json()) as { version: number };
      updateMeta((m) => {
        m.versions[key] = version;
        // Modifiée pendant l'envoi : elle reste à envoyer.
        if (localStorage.getItem(key) === value) m.dirty = m.dirty.filter((k) => k !== key);
        else retry = true;
      });
    } else if (res.status === 409) conflicts.push(key);
    else if (res.status === 401) error = "Ta session a expiré. Recharge la page pour te reconnecter.";
    else if (res.status === 413)
      error = "Une donnée est trop lourde pour être sauvegardée en ligne. Elle reste sur cet appareil.";
    else if (res.status === 507) error = "L'espace en ligne de ce compte est plein.";
    else retry = true;
  });

  if (conflicts.length) setNotice({ kind: "conflict", keys: conflicts });
  else setNotice(error ? { kind: "error", text: error } : null);
  if (retry) schedule(RETRY_DELAY_MS);
  return !retry && !error && conflicts.length === 0;
}

/** Après un conflit : garder la version de cet appareil, ou prendre celle en ligne. */
export async function resolveConflict(keep: "local" | "online", keys: string[]) {
  const res = await cloudFetch("/api/sync/");
  if (!res.ok) return;
  const { entries } = (await res.json()) as { entries: Array<{ key: string; version: number }> };
  updateMeta((m) => {
    for (const key of keys) {
      if (keep === "online") m.dirty = m.dirty.filter((k) => k !== key);
      else m.versions[key] = entries.find((e) => e.key === key)?.version ?? 0;
    }
  });
  if (keep === "online") location.reload();
  else await flush();
}

/** Surveille localStorage et envoie les changements. */
export function startSync() {
  if (nativeSet) return;
  nativeSet = Storage.prototype.setItem;
  nativeRemove = Storage.prototype.removeItem;
  const set = nativeSet;
  const remove = nativeRemove;
  Storage.prototype.setItem = function (key: string, value: string) {
    const watched = this === localStorage && isSyncedKey(key);
    const before = watched ? this.getItem(key) : null;
    set.call(this, key, value);
    if (watched && before !== String(value)) markDirty(key);
  };
  Storage.prototype.removeItem = function (key: string) {
    const watched = this === localStorage && isSyncedKey(key) && this.getItem(key) !== null;
    remove.call(this, key);
    if (watched) markDirty(key);
  };
  window.addEventListener("online", () => schedule(500));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && readMeta().dirty.length) void flush();
  });
  if (readMeta().dirty.length) schedule(500);
}
