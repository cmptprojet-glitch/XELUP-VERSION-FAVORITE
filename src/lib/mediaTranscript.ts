import { apiFetch } from "./requestGuard";

/** Une minute de son par envoi, et cinq minutes au plus : chaque minute compte dans la limite du jour. */
const SLICE_SECONDS = 60;
const RATE = 16_000;
export const MAX_MEDIA_SECONDS = 5 * 60;

export const clock = (seconds: number) =>
  `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

/** Fichier WAV mono 16 bits, le format le plus simple à relire pour la reconnaissance vocale. */
export function toWav(samples: Float32Array, rate = RATE): Uint8Array {
  const out = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (at: number, value: string) => [...value].forEach((c, i) => out.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  out.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVEfmt ");
  out.setUint32(16, 16, true);
  out.setUint16(20, 1, true);
  out.setUint16(22, 1, true);
  out.setUint32(24, rate, true);
  out.setUint32(28, rate * 2, true);
  out.setUint16(32, 2, true);
  out.setUint16(34, 16, true);
  text(36, "data");
  out.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 0x7fff, true));
  return new Uint8Array(out.buffer);
}

function base64(bytes: Uint8Array): string {
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

/** Écrit le texte d'un enregistrement. Le son est préparé sur l'appareil : la vidéo n'est jamais envoyée. */
export async function transcribeMedia(
  file: Blob,
  onProgress: (done: number, total: number) => void
): Promise<{ seconds: number; segments: { at: string; text: string }[] }> {
  const context = new OfflineAudioContext(1, RATE, RATE);
  const decoded = await context.decodeAudioData(await file.arrayBuffer()).catch(() => {
    throw new Error("Ton navigateur ne sait pas lire le son de ce fichier. Essaie en MP3 ou en M4A.");
  });
  if (decoded.duration > MAX_MEDIA_SECONDS + 5) {
    throw new Error(`Cet enregistrement dure ${clock(decoded.duration)}. Coupe-le en morceaux de 5 minutes au plus.`);
  }
  const mono = new OfflineAudioContext(1, Math.ceil(Math.min(decoded.duration, MAX_MEDIA_SECONDS) * RATE), RATE);
  const source = mono.createBufferSource();
  source.buffer = decoded;
  source.connect(mono.destination);
  source.start();
  const samples = (await mono.startRendering()).getChannelData(0);

  const size = SLICE_SECONDS * RATE;
  const total = Math.ceil(samples.length / size);
  const segments: { at: string; text: string }[] = [];
  for (let i = 0; i < total; i++) {
    onProgress(i, total);
    const res = await apiFetch("/api/transcribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ audioBase64: base64(toWav(samples.subarray(i * size, (i + 1) * size))), mimeType: "audio/wav" }),
    });
    const data = (await res.json().catch(() => null)) as { transcript?: string; error?: string } | null;
    if (!res.ok) throw new Error(data?.error || "La retranscription n'a pas marché. Réessaie dans un instant.");
    if (data?.transcript?.trim()) segments.push({ at: clock(i * SLICE_SECONDS), text: data.transcript.trim() });
  }
  if (!segments.length) throw new Error("Aucune parole reconnue dans ce fichier.");
  return { seconds: decoded.duration, segments };
}
