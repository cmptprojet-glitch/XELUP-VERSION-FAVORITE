export const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export const fail = (status: number, error: string, extra: object = {}) =>
  json({ error, ...extra }, status);

/** Lit le corps sans dépasser la limite, même si la taille annoncée est fausse. */
export async function readLimited(request: Request, max: number): Promise<Uint8Array | null> {
  if (Number(request.headers.get("Content-Length") ?? 0) > max) return null;
  if (!request.body) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const body = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    body.set(c, at);
    at += c.byteLength;
  }
  return body;
}

export type Json = Record<string, unknown>;

/** Corps JSON limité en taille ; null s'il est trop gros ou illisible. */
export async function readJson(request: Request, max: number): Promise<Json | null> {
  const body = await readLimited(request, max);
  if (!body) return null;
  try {
    const value: unknown = JSON.parse(new TextDecoder().decode(body) || "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Json) : null;
  } catch {
    return null;
  }
}

export const str = (value: unknown, max: number, fallback = "") =>
  (typeof value === "string" ? value.trim().slice(0, max) : "") || fallback;

export const list = (value: unknown, max: number): unknown[] =>
  Array.isArray(value) ? value.slice(0, max) : [];
