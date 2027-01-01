/**
 * Strict, progressive client-side API guard & scheduler:
 * - In-memory + sessionStorage response cache with TTL & LRU eviction
 * - Universal in-flight request deduplication for identical GET & POST calls
 *   (including large payloads via fast sampled fingerprinting)
 * - Progressive FIFO pacing queue (smoothly sequences bursts instead of
 *   firing simultaneous requests or slamming instant 429 errors)
 * - Automatic server Retry-After cooldown tracking per bucket
 * - AbortSignal-aware queueing so cancelled requests never waste quota
 */

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
  staleUntil: number;
  storedAt: number;
  lastAccessedAt: number;
}

interface StoredHttpResponse {
  status: number;
  statusText: string;
  contentType: string;
  bodyText: string;
  expiresAt: number;
  staleUntil: number;
  storedAt: number;
  lastAccessedAt: number;
}

type RateBucket =
  | "api"
  | "ai"
  | "chat"
  | "studio"
  | "tableau"
  | "vision"
  | "tools"
  | "tts"
  | "transcribe"
  | "read";

interface BucketConfig {
  max: number;
  windowMs: number;
  minGapMs: number;
  maxConcurrent?: number;
  maxQueueWaitMs: number;
}

const MAX_CACHE_ENTRIES = 240;
const SESSION_CACHE_PREFIX = "edulia_apicache_v3:";
const SESSION_JSON_PREFIX = "edulia_jsoncache_v1:";

const jsonCache = new Map<string, CacheEntry<unknown>>();
const httpCache = new Map<string, StoredHttpResponse>();
const missingPersistedKeys = new Set<string>();
const inFlightGets = new Map<string, Promise<unknown>>();
const inFlightHttp = new Map<string, Promise<Response>>();
const bgRevalidations = new Set<string>();
const requestTimestamps = new Map<RateBucket, number[]>();
const lastRequestAt = new Map<RateBucket, number>();
const bucketCooldownUntil = new Map<RateBucket, number>();
const activeConcurrent = new Map<RateBucket, number>();
const bucketWaitQueue = new Map<RateBucket, Promise<void>>();

let guardInstalled = false;

/**
 * Preventive limits intentionally tuned slightly below server & Gemini RPM caps
 * so bursts are smoothly paced before ever hitting a hard 429, while keeping
 * interactive latency crisp.
 */
const PRE_LIMITS: Record<RateBucket, BucketConfig> = {
  api: { max: 42, windowMs: 60_000, minGapMs: 80, maxQueueWaitMs: 12_000 },
  read: { max: 28, windowMs: 60_000, minGapMs: 100, maxQueueWaitMs: 10_000 },
  ai: {
    max: 12,
    windowMs: 60_000,
    minGapMs: 700,
    maxConcurrent: 2,
    maxQueueWaitMs: 16_000,
  },
  chat: {
    max: 9,
    windowMs: 60_000,
    minGapMs: 900,
    maxConcurrent: 1,
    maxQueueWaitMs: 16_000,
  },
  studio: {
    max: 4,
    windowMs: 60_000,
    minGapMs: 1800,
    maxConcurrent: 1,
    maxQueueWaitMs: 14_000,
  },
  tableau: {
    max: 5,
    windowMs: 60_000,
    minGapMs: 1400,
    maxConcurrent: 1,
    maxQueueWaitMs: 14_000,
  },
  vision: {
    max: 4,
    windowMs: 60_000,
    minGapMs: 1800,
    maxConcurrent: 1,
    maxQueueWaitMs: 14_000,
  },
  tools: {
    max: 5,
    windowMs: 60_000,
    minGapMs: 1200,
    maxConcurrent: 1,
    maxQueueWaitMs: 12_000,
  },
  transcribe: {
    max: 5,
    windowMs: 60_000,
    minGapMs: 2200,
    maxConcurrent: 1,
    maxQueueWaitMs: 14_000,
  },
  tts: {
    max: 5,
    windowMs: 60_000,
    minGapMs: 2500,
    maxConcurrent: 1,
    maxQueueWaitMs: 12_000,
  },
};

const CACHEABLE_POST_TTL_MS: Array<{
  prefix: string;
  ttlMs: number;
  persist?: boolean;
  maxBodyForCache?: number;
}> = [
  { prefix: "/api/tts", ttlMs: 60 * 60_000, persist: false, maxBodyForCache: 24_000 },
  { prefix: "/api/voice-summary", ttlMs: 30 * 60_000, persist: true, maxBodyForCache: 24_000 },
  { prefix: "/api/explain", ttlMs: 120 * 60_000, persist: true, maxBodyForCache: 24_000 },
  { prefix: "/api/documents/summarize", ttlMs: 30 * 60_000, persist: true, maxBodyForCache: 80_000 },
  { prefix: "/api/annals/similar", ttlMs: 30 * 60_000, persist: true, maxBodyForCache: 32_000 },
  { prefix: "/api/annals/rubric", ttlMs: 45 * 60_000, persist: true, maxBodyForCache: 40_000 },
  { prefix: "/api/tableau/narrate", ttlMs: 45 * 60_000, persist: false, maxBodyForCache: 64_000 },
  { prefix: "/api/tableau/answer", ttlMs: 20 * 60_000, persist: false, maxBodyForCache: 24_000 },
  { prefix: "/api/learning/feynman-check", ttlMs: 15 * 60_000, persist: false, maxBodyForCache: 32_000 },
  { prefix: "/api/handwriting/process", ttlMs: 10 * 60_000, persist: false, maxBodyForCache: 500_000 },
  { prefix: "/api/scanner/transcribe", ttlMs: 10 * 60_000, persist: false, maxBodyForCache: 1_500_000 },
];

const AI_PATH_PREFIXES = [
  "/api/chat",
  "/api/tasks/auto",
  "/api/learning/",
  "/api/handwriting/",
  "/api/scanner/",
  "/api/media/",
  "/api/annals/",
  "/api/explain",
  "/api/voice-summary",
  "/api/tableau/",
  "/api/flashcards/generate",
  "/api/documents/summarize",
];

function fnv1aHash(input: string): string {
  let hash = 0x811c9dc5;
  // For very large strings (e.g. base64 images), sample deterministically across the body
  const step = input.length > 48_000 ? Math.floor(input.length / 24_000) : 1;
  for (let i = 0; i < input.length; i += step) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  hash ^= input.length;
  hash = Math.imul(hash, 0x01000193);
  return `${input.length.toString(36)}_${(hash >>> 0).toString(36)}`;
}

function evictOldestIfNeeded<V extends { storedAt: number; lastAccessedAt?: number }>(
  map: Map<string, V>
): void {
  if (map.size < MAX_CACHE_ENTRIES) return;
  let oldestKey: string | null = null;
  let oldestScore = Infinity;
  for (const [k, v] of map.entries()) {
    const score = v.lastAccessedAt ?? v.storedAt;
    if (score < oldestScore) {
      oldestScore = score;
      oldestKey = k;
    }
  }
  if (oldestKey) map.delete(oldestKey);
}

function readPersistedHttp(key: string): StoredHttpResponse | null {
  if (missingPersistedKeys.has(key)) return null;
  try {
    const raw = sessionStorage.getItem(SESSION_CACHE_PREFIX + key);
    if (!raw) {
      missingPersistedKeys.add(key);
      return null;
    }
    const parsed = JSON.parse(raw) as StoredHttpResponse;
    const now = Date.now();
    const maxValid = parsed?.staleUntil ?? parsed?.expiresAt ?? 0;
    if (!parsed || maxValid <= now) {
      sessionStorage.removeItem(SESSION_CACHE_PREFIX + key);
      missingPersistedKeys.add(key);
      return null;
    }
    return {
      ...parsed,
      staleUntil: maxValid,
      lastAccessedAt: now,
    };
  } catch {
    missingPersistedKeys.add(key);
    return null;
  }
}

function writePersistedHttp(key: string, entry: StoredHttpResponse): void {
  try {
    if (entry.bodyText.length > 80_000) return;
    missingPersistedKeys.delete(key);
    sessionStorage.setItem(SESSION_CACHE_PREFIX + key, JSON.stringify(entry));
  } catch {
    // Ignore quota limits
  }
}

function readPersistedJson<T>(url: string): CacheEntry<T> | null {
  const key = SESSION_JSON_PREFIX + url;
  if (missingPersistedKeys.has(key)) return null;
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) {
      missingPersistedKeys.add(key);
      return null;
    }
    const parsed = JSON.parse(raw) as CacheEntry<T>;
    const now = Date.now();
    const maxValid = parsed?.staleUntil ?? parsed?.expiresAt ?? 0;
    if (!parsed || maxValid <= now) {
      sessionStorage.removeItem(key);
      missingPersistedKeys.add(key);
      return null;
    }
    return { ...parsed, staleUntil: maxValid, lastAccessedAt: now };
  } catch {
    missingPersistedKeys.add(key);
    return null;
  }
}

function writePersistedJson<T>(url: string, entry: CacheEntry<T>): void {
  const key = SESSION_JSON_PREFIX + url;
  try {
    const serialized = JSON.stringify(entry);
    if (serialized.length > 80_000) return;
    missingPersistedKeys.delete(key);
    sessionStorage.setItem(key, serialized);
  } catch {
    // Ignore quota limits
  }
}

function pruneTimestamps(bucket: RateBucket, windowMs: number): number[] {
  const now = Date.now();
  const list = (requestTimestamps.get(bucket) ?? []).filter(
    (ts) => now - ts < windowMs
  );
  requestTimestamps.set(bucket, list);
  return list;
}

function computeWaitMsForBucket(bucket: RateBucket): {
  waitMs: number;
  reason?: "quota" | "gap" | "concurrent" | "cooldown";
} {
  const cfg = PRE_LIMITS[bucket];
  const now = Date.now();

  const cooldownUntil = bucketCooldownUntil.get(bucket) ?? 0;
  if (cooldownUntil > now) {
    return { waitMs: cooldownUntil - now, reason: "cooldown" };
  }

  const active = activeConcurrent.get(bucket) ?? 0;
  if (cfg.maxConcurrent !== undefined && active >= cfg.maxConcurrent) {
    return { waitMs: Math.max(300, cfg.minGapMs), reason: "concurrent" };
  }

  const prevAt = lastRequestAt.get(bucket) ?? 0;
  if (cfg.minGapMs > 0 && now - prevAt < cfg.minGapMs) {
    return { waitMs: cfg.minGapMs - (now - prevAt), reason: "gap" };
  }

  const list = pruneTimestamps(bucket, cfg.windowMs);
  if (list.length >= cfg.max) {
    const oldest = list[0];
    return {
      waitMs: Math.max(250, oldest + cfg.windowMs - now),
      reason: "quota",
    };
  }

  return { waitMs: 0 };
}

function sleepAbortable(ms: number, signal?: AbortSignal | null): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("The operation was aborted.", "AbortError"));
      return;
    }
    const timer = window.setTimeout(() => {
      if (signal) signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException("The operation was aborted.", "AbortError"));
    };
    if (signal) {
      signal.addEventListener("abort", onAbort, { once: true });
    }
  });
}

export function checkClientPreLimit(bucket: RateBucket): {
  allowed: boolean;
  retryAfterSeconds: number;
  reason?: "quota" | "gap" | "concurrent" | "cooldown";
} {
  const { waitMs, reason } = computeWaitMsForBucket(bucket);
  if (waitMs <= 0) {
    return { allowed: true, retryAfterSeconds: 0 };
  }
  return {
    allowed: false,
    retryAfterSeconds: Math.max(1, Math.ceil(waitMs / 1000)),
    reason,
  };
}

export function recordClientRequest(bucket: RateBucket): void {
  const cfg = PRE_LIMITS[bucket];
  const now = Date.now();
  const list = pruneTimestamps(bucket, cfg.windowMs);
  list.push(now);
  requestTimestamps.set(bucket, list);
  lastRequestAt.set(bucket, now);
}

function noteServerRateLimit(bucket: RateBucket, res: Response): number {
  if (res.status !== 429) return 0;
  const retryHeader = res.headers.get("Retry-After");
  let retrySec = retryHeader ? Number(retryHeader) : 0;
  if (!Number.isFinite(retrySec) || retrySec <= 0) {
    retrySec = bucket === "tts" ? 30 : bucket === "read" || bucket === "api" ? 6 : 12;
  }
  retrySec = Math.max(4, Math.min(90, Math.ceil(retrySec)));
  const until = Date.now() + retrySec * 1000;
  const prev = bucketCooldownUntil.get(bucket) ?? 0;
  if (until > prev) {
    bucketCooldownUntil.set(bucket, until);
  }
  if (
    bucket === "chat" ||
    bucket === "studio" ||
    bucket === "tableau" ||
    bucket === "vision" ||
    bucket === "tools"
  ) {
    const aiUntil = Date.now() + Math.min(retrySec, 8) * 1000;
    const prevAi = bucketCooldownUntil.get("ai") ?? 0;
    if (aiUntil > prevAi) bucketCooldownUntil.set("ai", aiUntil);
  }
  return retrySec;
}

function makeThrottledResponse(
  retryAfterSeconds: number,
  reason?: "quota" | "gap" | "concurrent" | "cooldown"
): Response {
  const message =
    reason === "concurrent"
      ? "Une autre analyse IA est déjà en cours. Patientez un instant."
      : reason === "cooldown"
        ? `Limite temporaire atteinte pour protéger le quota. Réessayez dans ${retryAfterSeconds}s.`
        : reason === "gap"
          ? "Patientez un instant avant de relancer la requête."
          : `Trop de requêtes envoyées récemment. Réessayez dans ${retryAfterSeconds}s.`;
  return new Response(
    JSON.stringify({
      error: message,
      rateLimited: true,
      retryAfterSeconds,
    }),
    {
      status: 429,
      statusText: "Too Many Requests",
      headers: {
        "Content-Type": "application/json",
        "Retry-After": String(retryAfterSeconds),
      },
    }
  );
}

function buildResponseFromEntry(
  entry: StoredHttpResponse,
  cacheHeader: "HIT" | "STALE" = "HIT"
): Response {
  return new Response(entry.bodyText, {
    status: entry.status,
    statusText: entry.statusText,
    headers: {
      "Content-Type": entry.contentType || "application/json",
      "X-Client-Cache": cacheHeader,
    },
  });
}

function resolveAiEnvBucket(pathname: string): RateBucket {
  if (pathname.startsWith("/api/chat")) return "chat";
  if (
    pathname.startsWith("/api/flashcards/generate") ||
    pathname.startsWith("/api/learning/")
  ) {
    return "studio";
  }
  if (pathname.startsWith("/api/tableau/")) return "tableau";
  if (
    pathname.startsWith("/api/scanner/") ||
    pathname.startsWith("/api/handwriting/") ||
    pathname.startsWith("/api/media/") ||
    pathname.startsWith("/api/documents/summarize")
  ) {
    return "vision";
  }
  if (
    pathname.startsWith("/api/explain") ||
    pathname.startsWith("/api/voice-summary") ||
    pathname.startsWith("/api/tasks/auto") ||
    pathname.startsWith("/api/annals/")
  ) {
    return "tools";
  }
  return "ai";
}

function classifyApiPath(
  pathname: string,
  method: string
): {
  bucket: RateBucket;
  isAiEnv: boolean;
  cacheTtlMs: number;
  staleTtlMs: number;
  persist: boolean;
  maxBodyForCache: number;
} {
  if (pathname.startsWith("/api/tts")) {
    return {
      bucket: "tts",
      isAiEnv: false,
      cacheTtlMs: pathname === "/api/tts-stream" ? 0 : 60 * 60_000,
      staleTtlMs: 0,
      persist: false,
      maxBodyForCache: 24_000,
    };
  }
  if (method === "GET") {
    const isModels = pathname.startsWith("/api/models");
    return {
      bucket: "read",
      isAiEnv: false,
      cacheTtlMs: isModels ? 5 * 60_000 : 120_000,
      staleTtlMs: isModels ? 30 * 60_000 : 10 * 60_000,
      persist: true,
      maxBodyForCache: 0,
    };
  }
  for (const cfg of CACHEABLE_POST_TTL_MS) {
    if (pathname.startsWith(cfg.prefix)) {
      const envBucket = pathname.startsWith("/api/tts")
        ? "tts"
        : resolveAiEnvBucket(pathname);
      return {
        bucket: envBucket,
        isAiEnv: envBucket !== "tts",
        cacheTtlMs: cfg.ttlMs,
        staleTtlMs: 0,
        persist: Boolean(cfg.persist),
        maxBodyForCache: cfg.maxBodyForCache ?? 24_000,
      };
    }
  }
  if (pathname.startsWith("/api/transcribe")) {
    return {
      bucket: "transcribe",
      isAiEnv: false,
      cacheTtlMs: 0,
      staleTtlMs: 0,
      persist: false,
      maxBodyForCache: 0,
    };
  }
  const isAi = AI_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  return {
    bucket: isAi ? resolveAiEnvBucket(pathname) : "api",
    isAiEnv: isAi,
    cacheTtlMs: 0,
    staleTtlMs: 0,
    persist: false,
    maxBodyForCache: 0,
  };
}

/**
 * Progressive FIFO slot acquirer: queues calls cleanly within `maxQueueWaitMs`
 * instead of failing fast with 429 during brief user bursts.
 */
async function acquireBucketSlot(
  bucket: RateBucket,
  signal?: AbortSignal | null
): Promise<
  | { ok: true }
  | { ok: false; retryAfterSeconds: number; reason?: "quota" | "gap" | "concurrent" | "cooldown" }
> {
  if (signal?.aborted) {
    throw new DOMException("The operation was aborted.", "AbortError");
  }
  // Zero-latency fast path when no queue backlog and bucket is immediately clear
  if (!bucketWaitQueue.has(bucket) && computeWaitMsForBucket(bucket).waitMs <= 0) {
    return { ok: true };
  }
  const cfg = PRE_LIMITS[bucket];
  const startedAt = Date.now();
  const prevTail = bucketWaitQueue.get(bucket) ?? Promise.resolve();

  let releaseTurn!: () => void;
  const myTurn = new Promise<void>((resolve) => {
    releaseTurn = resolve;
  });
  bucketWaitQueue.set(bucket, prevTail.then(() => myTurn, () => myTurn));

  try {
    await prevTail.catch(() => undefined);
    while (true) {
      if (signal?.aborted) {
        throw new DOMException("The operation was aborted.", "AbortError");
      }
      const { waitMs, reason } = computeWaitMsForBucket(bucket);
      if (waitMs <= 0) {
        return { ok: true };
      }
      const elapsed = Date.now() - startedAt;
      // Fail gracefully instead of freezing the UI when cooldown/quota wait is long
      if (reason === "cooldown" && waitMs > 4_000) {
        return {
          ok: false,
          retryAfterSeconds: Math.max(1, Math.ceil(waitMs / 1000)),
          reason,
        };
      }
      if (elapsed + Math.min(waitMs, 500) > cfg.maxQueueWaitMs) {
        return {
          ok: false,
          retryAfterSeconds: Math.max(1, Math.ceil(waitMs / 1000)),
          reason,
        };
      }
      await sleepAbortable(Math.min(waitMs + 40, 1_500), signal);
    }
  } finally {
    releaseTurn();
    if (bucketWaitQueue.get(bucket) === myTurn) {
      bucketWaitQueue.delete(bucket);
    }
  }
}

const nativeFetchRef: typeof window.fetch | null =
  typeof window !== "undefined" && typeof window.fetch === "function"
    ? window.fetch.bind(window)
    : null;

/**
 * Guarded fetch wrapper for same-origin /api/* calls:
 * - Serves cached responses immediately (0 upstream calls)
 * - Deduplicates ALL identical concurrent GET/POST calls
 * - Progressively paces calls through a FIFO queue so rate limits are respected
 * - Syncs server Retry-After cooldowns across the whole app
 */
export async function apiFetch(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  const baseFetch = nativeFetchRef ?? window.fetch.bind(window);
  const rawUrl =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.toString()
        : input.url;

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl, window.location.origin);
  } catch {
    return baseFetch(input, init);
  }

  if (
    parsedUrl.origin !== window.location.origin ||
    !parsedUrl.pathname.startsWith("/api/") ||
    parsedUrl.pathname === "/api/health"
  ) {
    return baseFetch(input, init);
  }

  const method = (
    init?.method ||
    (typeof input !== "string" && !(input instanceof URL) ? input.method : "GET")
  ).toUpperCase();

  const { bucket, isAiEnv, cacheTtlMs, staleTtlMs, persist, maxBodyForCache } =
    classifyApiPath(parsedUrl.pathname, method);

  const bodyStr = typeof init?.body === "string" ? init.body : null;
  const dedupKey =
    method === "GET"
      ? `GET:${parsedUrl.pathname}${parsedUrl.search}`
      : bodyStr !== null
        ? `POST:${parsedUrl.pathname}:${fnv1aHash(bodyStr)}`
        : null;

  const canCache =
    cacheTtlMs > 0 &&
    dedupKey !== null &&
    (method === "GET" || (bodyStr !== null && bodyStr.length <= maxBodyForCache));
  const cacheKey = canCache ? dedupKey : null;

  const triggerBackgroundRefresh = (key: string) => {
    if (
      method !== "GET" ||
      bgRevalidations.has(key) ||
      inFlightHttp.has(key) ||
      (bucketCooldownUntil.get(bucket) ?? 0) > Date.now()
    ) {
      return;
    }
    bgRevalidations.add(key);
    void baseFetch(input, { ...init, signal: undefined })
      .then(async (res) => {
        if (res.status === 429) {
          noteServerRateLimit(bucket, res);
          return;
        }
        if (!res.ok) return;
        const contentType = res.headers.get("Content-Type") || "";
        if (
          contentType.includes("event-stream") ||
          (!contentType.includes("json") && !contentType.startsWith("text/"))
        ) {
          return;
        }
        const bodyText = await res.text();
        if (bodyText.length === 0 || bodyText.length > 2_500_000) return;
        const now = Date.now();
        const entry: StoredHttpResponse = {
          status: res.status,
          statusText: res.statusText,
          contentType,
          bodyText,
          expiresAt: now + cacheTtlMs,
          staleUntil: now + cacheTtlMs + staleTtlMs,
          storedAt: now,
          lastAccessedAt: now,
        };
        evictOldestIfNeeded(httpCache);
        httpCache.set(key, entry);
        if (persist) writePersistedHttp(key, entry);
      })
      .catch(() => undefined)
      .finally(() => {
        bgRevalidations.delete(key);
      });
  };

  // 1) Serve immediately from cache (fresh HIT or stale-while-revalidate STALE)
  if (cacheKey) {
    const now = Date.now();
    let hit = httpCache.get(cacheKey);
    if (!hit && persist) {
      const persisted = readPersistedHttp(cacheKey);
      if (persisted) {
        evictOldestIfNeeded(httpCache);
        httpCache.set(cacheKey, persisted);
        hit = persisted;
      }
    }
    if (hit) {
      if (hit.expiresAt > now) {
        hit.lastAccessedAt = now;
        return buildResponseFromEntry(hit, "HIT");
      }
      if (staleTtlMs > 0 && hit.staleUntil > now) {
        hit.lastAccessedAt = now;
        triggerBackgroundRefresh(cacheKey);
        return buildResponseFromEntry(hit, "STALE");
      }
    }
  }

  // 2) Deduplicate identical concurrent calls (even non-cached POSTs like double-clicks!)
  if (dedupKey) {
    const inFlight = inFlightHttp.get(dedupKey);
    if (inFlight) {
      const res = await inFlight;
      return res.clone();
    }
  }

  // 3) Check cooldown fast-path before entering queue
  const preCooldown = bucketCooldownUntil.get(bucket) ?? 0;
  if (preCooldown > Date.now() + 4_000) {
    return makeThrottledResponse(
      Math.max(1, Math.ceil((preCooldown - Date.now()) / 1000)),
      "cooldown"
    );
  }

  // 4) Progressively acquire paced slots (per-environment + global AI + API)
  const slot = await acquireBucketSlot(bucket, init?.signal);
  if (!slot.ok) {
    return makeThrottledResponse(slot.retryAfterSeconds, slot.reason);
  }
  if (isAiEnv && bucket !== "ai") {
    const aiSlot = await acquireBucketSlot("ai", init?.signal);
    if (!aiSlot.ok) {
      return makeThrottledResponse(aiSlot.retryAfterSeconds, aiSlot.reason);
    }
  }
  if (bucket !== "api" && computeWaitMsForBucket("api").waitMs > 0) {
    const apiSlot = await acquireBucketSlot("api", init?.signal);
    if (!apiSlot.ok) {
      return makeThrottledResponse(apiSlot.retryAfterSeconds, apiSlot.reason);
    }
  }

  recordClientRequest("api");
  if (isAiEnv && bucket !== "ai") recordClientRequest("ai");
  if (bucket !== "api") recordClientRequest(bucket);

  const tracksConcurrency =
    PRE_LIMITS[bucket].maxConcurrent !== undefined;
  if (tracksConcurrency) {
    activeConcurrent.set(bucket, (activeConcurrent.get(bucket) ?? 0) + 1);
  }
  if (isAiEnv && bucket !== "ai") {
    activeConcurrent.set("ai", (activeConcurrent.get("ai") ?? 0) + 1);
  }

  const executePromise = (async (): Promise<Response> => {
    try {
      const res = await baseFetch(input, init);
      if (res.status === 429) {
        // Record cooldown immediately — never auto-retry on 429 to avoid amplifying rate-limit storms
        noteServerRateLimit(bucket, res);
      }
      if (cacheKey && res.ok) {
        const contentType = res.headers.get("Content-Type") || "";
        if (
          !contentType.includes("event-stream") &&
          (contentType.includes("json") || contentType.startsWith("text/"))
        ) {
          const clone = res.clone();
          const bodyText = await clone.text();
          if (bodyText.length > 0 && bodyText.length <= 2_500_000) {
            const now = Date.now();
            const entry: StoredHttpResponse = {
              status: res.status,
              statusText: res.statusText,
              contentType,
              bodyText,
              expiresAt: now + cacheTtlMs,
              staleUntil: now + cacheTtlMs + staleTtlMs,
              storedAt: now,
              lastAccessedAt: now,
            };
            evictOldestIfNeeded(httpCache);
            httpCache.set(cacheKey, entry);
            if (persist) {
              writePersistedHttp(cacheKey, entry);
            }
          }
        }
      }
      return res;
    } finally {
      if (tracksConcurrency) {
        const next = Math.max(0, (activeConcurrent.get(bucket) ?? 1) - 1);
        activeConcurrent.set(bucket, next);
      }
      if (isAiEnv && bucket !== "ai") {
        const nextAi = Math.max(0, (activeConcurrent.get("ai") ?? 1) - 1);
        activeConcurrent.set("ai", nextAi);
      }
      if (dedupKey) {
        inFlightHttp.delete(dedupKey);
      }
    }
  })();

  const isStreaming =
    parsedUrl.pathname.includes("/api/chat") ||
    parsedUrl.pathname.includes("/api/tts-stream");
  const isSharedDedup = Boolean(dedupKey && !isStreaming);

  if (isSharedDedup && dedupKey) {
    inFlightHttp.set(dedupKey, executePromise);
  }

  const response = await executePromise;
  return isSharedDedup ? response.clone() : response;
}

/**
 * Safely attempts to install apiFetch on window.fetch when the host allows it.
 * Never throws when window.fetch is exposed as a getter-only property.
 */
export function installGlobalApiGuard(): void {
  if (guardInstalled || typeof window === "undefined") return;
  guardInstalled = true;

  try {
    const desc =
      Object.getOwnPropertyDescriptor(window, "fetch") ??
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(window), "fetch");

    if (desc && desc.configurable === false) {
      return;
    }

    Object.defineProperty(window, "fetch", {
      value: apiFetch,
      configurable: true,
      writable: true,
    });
  } catch {
    // Host environment locks window.fetch — callers using apiFetch remain protected.
  }
}

export async function cachedFetchJson<T>(
  url: string,
  ttlMs = 120_000,
  staleTtlMs = 600_000
): Promise<T | null> {
  const now = Date.now();
  let cached = jsonCache.get(url) as CacheEntry<T> | undefined;
  if (!cached) {
    const persisted = readPersistedJson<T>(url);
    if (persisted) {
      evictOldestIfNeeded(jsonCache);
      jsonCache.set(url, persisted);
      cached = persisted;
    }
  }

  const startFetch = (): Promise<T | null> => {
    const existing = inFlightGets.get(url);
    if (existing) {
      return existing as Promise<T | null>;
    }
    const promise = apiFetch(url)
      .then(async (res) => {
        if (!res.ok) return null;
        const data = (await res.json()) as T;
        const ts = Date.now();
        const entry: CacheEntry<T> = {
          data,
          expiresAt: ts + ttlMs,
          staleUntil: ts + ttlMs + staleTtlMs,
          storedAt: ts,
          lastAccessedAt: ts,
        };
        evictOldestIfNeeded(jsonCache);
        jsonCache.set(url, entry);
        writePersistedJson(url, entry);
        return data;
      })
      .catch(() => null)
      .finally(() => {
        inFlightGets.delete(url);
      });
    inFlightGets.set(url, promise);
    return promise;
  };

  if (cached) {
    cached.lastAccessedAt = now;
    if (cached.expiresAt > now) {
      return cached.data;
    }
    if (cached.staleUntil > now) {
      void startFetch();
      return cached.data;
    }
  }

  return startFetch();
}

export function invalidateCachedUrl(url: string): void {
  jsonCache.delete(url);
  httpCache.delete(`GET:${url}`);
  missingPersistedKeys.delete(`GET:${url}`);
  missingPersistedKeys.delete(SESSION_JSON_PREFIX + url);
  try {
    sessionStorage.removeItem(SESSION_CACHE_PREFIX + `GET:${url}`);
    sessionStorage.removeItem(SESSION_JSON_PREFIX + url);
  } catch {
    // ignore
  }
}

export function invalidateCachedPrefix(prefix: string): void {
  for (const key of Array.from(jsonCache.keys())) {
    if (key.startsWith(prefix)) invalidateCachedUrl(key);
  }
  for (const key of Array.from(httpCache.keys())) {
    if (key.startsWith(`GET:${prefix}`) || key.startsWith(`POST:${prefix}`)) {
      httpCache.delete(key);
      missingPersistedKeys.delete(key);
    }
  }
}

export function clearApiCaches(): void {
  jsonCache.clear();
  httpCache.clear();
  missingPersistedKeys.clear();
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (
        k &&
        (k.startsWith(SESSION_CACHE_PREFIX) || k.startsWith(SESSION_JSON_PREFIX))
      ) {
        toRemove.push(k);
      }
    }
    toRemove.forEach((k) => sessionStorage.removeItem(k));
  } catch {
    // ignore
  }
}
