import { downloadFile, removeFile, uploadFile } from "../cloud/files.ts";

const DB_NAME = "xelup_pdf_store_v1";
const STORE_NAME = "course_binaries";

function openDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveCourseBinary(id: string, dataUrl: string): Promise<void> {
  await saveLocalBinary(id, dataUrl);
  await uploadFile(id, dataUrl);
}

async function saveLocalBinary(id: string, dataUrl: string): Promise<void> {
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(dataUrl, id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadCourseBinary(id: string): Promise<string | null> {
  const local = await loadLocalBinary(id);
  if (local) return local;
  const remote = await downloadFile(id);
  if (remote) await saveLocalBinary(id, remote);
  return remote;
}

export async function loadLocalBinary(id: string): Promise<string | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () =>
        resolve(typeof req.result === "string" ? req.result : null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function deleteCourseBinary(id: string): Promise<void> {
  void removeFile(id);
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function dataUrlToBlobUrl(dataUrl: string): string | null {
  try {
    if (!dataUrl.startsWith("data:")) return dataUrl;
    const commaIdx = dataUrl.indexOf(",");
    if (commaIdx === -1) return null;
    const meta = dataUrl.slice(5, commaIdx);
    const mime = meta.split(";")[0] || "application/pdf";
    const isBase64 = meta.includes(";base64");
    const raw = dataUrl.slice(commaIdx + 1);
    let bytes: Uint8Array;
    if (isBase64) {
      const binStr = window.atob(raw);
      bytes = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i++) {
        bytes[i] = binStr.charCodeAt(i);
      }
    } else {
      bytes = new TextEncoder().encode(decodeURIComponent(raw));
    }
    const copyBuffer = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(copyBuffer).set(bytes);
    const blob = new Blob([copyBuffer], { type: mime });
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}
