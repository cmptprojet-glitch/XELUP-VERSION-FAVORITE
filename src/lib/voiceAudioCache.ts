"use client";

/**
 * Persistent client-side TTS audio cache (in-memory + IndexedDB).
 * Replaying, pausing/resuming, or revisiting any explanation with identical
 * spoken text, voice, and language consumes 0 TTS API quota and 0 LLM quota.
 */

export interface CachedVoiceAudio {
  key: string;
  blob: Blob;
  mimeType: string;
  durationSec?: number;
  savedAt: number;
}

const DB_NAME = "edulia_voice_audio_cache_v1";
const STORE_NAME = "audio";
const MAX_CACHE_ENTRIES = 45;

const memoryAudioCache = new Map<string, CachedVoiceAudio>();

export function buildVoiceAudioCacheKey(
  voiceId: string,
  lang: string,
  text: string
): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  let hash = 2166136261;
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `${voiceId}::${lang}::${normalized.length}::${(hash >>> 0).toString(36)}`;
}

function openAudioCacheDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || typeof indexedDB === "undefined") {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: "key" });
          store.createIndex("savedAt", "savedAt", { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function getCachedVoiceAudio(
  key: string
): Promise<CachedVoiceAudio | null> {
  const mem = memoryAudioCache.get(key);
  if (mem) {
    memoryAudioCache.delete(key);
    memoryAudioCache.set(key, { ...mem, savedAt: Date.now() });
    return mem;
  }
  const db = await openAudioCacheDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        const entry = req.result as CachedVoiceAudio | undefined;
        if (entry && entry.blob instanceof Blob && entry.blob.size > 44) {
          memoryAudioCache.set(key, entry);
          resolve(entry);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function setCachedVoiceAudio(
  entry: Omit<CachedVoiceAudio, "savedAt">
): Promise<void> {
  if (!(entry.blob instanceof Blob) || entry.blob.size <= 44) return;
  const full: CachedVoiceAudio = { ...entry, savedAt: Date.now() };
  if (memoryAudioCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = memoryAudioCache.keys().next().value;
    if (oldest) memoryAudioCache.delete(oldest);
  }
  memoryAudioCache.set(full.key, full);

  const db = await openAudioCacheDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    store.put(full);
    const countReq = store.count();
    countReq.onsuccess = () => {
      const total = countReq.result || 0;
      if (total > MAX_CACHE_ENTRIES) {
        const excess = total - MAX_CACHE_ENTRIES;
        const idx = store.index("savedAt");
        let removed = 0;
        const cursorReq = idx.openCursor();
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (cursor && removed < excess) {
            cursor.delete();
            removed += 1;
            cursor.continue();
          }
        };
      }
    };
  } catch {
    // ignore IndexedDB quota errors
  }
}

export function encodePcm16ToWav(
  pcmChunks: Uint8Array[],
  sampleRate = 24000
): Blob {
  let totalDataBytes = 0;
  for (const chunk of pcmChunks) {
    totalDataBytes += chunk.byteLength;
  }
  const buffer = new ArrayBuffer(44 + totalDataBytes);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + totalDataBytes, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, "data");
  view.setUint32(40, totalDataBytes, true);

  const out = new Uint8Array(buffer, 44);
  let offset = 0;
  for (const chunk of pcmChunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new Blob([buffer], { type: "audio/wav" });
}
