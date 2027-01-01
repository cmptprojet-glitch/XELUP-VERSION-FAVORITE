/** Vrai dans la version Cloudflare ; faux dans la version AI Studio (server.ts). */
export const IS_CLOUD = import.meta.env?.VITE_CLOUD === "1";

// Pris avant l'installation de requestGuard, dont la file d'attente est prévue pour l'IA.
const nativeFetch: typeof fetch = globalThis.fetch.bind(globalThis);

export const cloudFetch = (path: string, init?: RequestInit) =>
  nativeFetch(path, { credentials: "same-origin", ...init });
