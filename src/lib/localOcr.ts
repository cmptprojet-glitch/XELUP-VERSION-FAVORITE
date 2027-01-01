/**
 * Lecture de texte sur l'appareil, sans IA ni envoi sur internet.
 * Le moteur (Tesseract) et ses dictionnaires sont servis par XELUP et chargés à la première lecture.
 */
import coreUrl from "tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url";
import workerUrl from "tesseract.js/dist/worker.min.js?url";
import type { Worker } from "tesseract.js";
import { linesToMarkdown, type OcrLine } from "./ocrLayout.ts";

export interface OcrPage {
  text: string;
  markdown: string;
  /** De 0 à 100. Sous 60, le document est sûrement manuscrit ou flou. */
  confidence: number;
}

let worker: Promise<Worker> | null = null;
let idle: ReturnType<typeof setTimeout> | undefined;
let onStep: ((progress: number) => void) | null = null;

const absolute = (url: string) => new URL(url, location.href).href;

async function start(): Promise<Worker> {
  const { createWorker, OEM, PSM } = await import("tesseract.js");
  const created = await createWorker(
    ["fra", "eng"],
    OEM.LSTM_ONLY,
    {
      workerPath: absolute(workerUrl),
      corePath: absolute(coreUrl),
      // Dictionnaires de public/ocr (licence Apache 2.0), gardés ensuite sur l'appareil.
      langPath: absolute("/ocr"),
      workerBlobURL: false,
      logger: (m) => {
        if (m.status === "recognizing text") onStep?.(m.progress);
      },
    }
  );
  await created.setParameters({ tessedit_pageseg_mode: PSM.AUTO, preserve_interword_spaces: "1" });
  return created;
}

/** Agrandit ou réduit l'image, puis la passe en gris contrasté : la lecture est bien meilleure. */
async function prepare(dataUrl: string): Promise<HTMLCanvasElement> {
  const image = new Image();
  image.src = dataUrl;
  await image.decode();
  const long = Math.max(image.naturalWidth, image.naturalHeight);
  const scale = Math.min(2.5, Math.max(0.3, 2200 / long));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.naturalWidth * scale);
  canvas.height = Math.round(image.naturalHeight * scale);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const px = frame.data;
  const counts = new Uint32Array(256);
  for (let i = 0; i < px.length; i += 4) {
    const grey = (px[i] * 77 + px[i + 1] * 150 + px[i + 2] * 29) >> 8;
    px[i] = grey;
    counts[grey]++;
  }
  // Étire les gris entre le 2e et le 98e centile, et inverse une page sombre.
  const total = px.length / 4;
  const at = (share: number) => {
    let seen = 0;
    for (let v = 0; v < 256; v++) if ((seen += counts[v]) >= total * share) return v;
    return 255;
  };
  const low = at(0.02);
  const range = Math.max(1, at(0.98) - low);
  const dark = at(0.5) < 110;
  for (let i = 0; i < px.length; i += 4) {
    const v = Math.min(255, Math.max(0, ((px[i] - low) * 255) / range));
    px[i] = px[i + 1] = px[i + 2] = dark ? 255 - v : v;
  }
  ctx.putImageData(frame, 0, 0);
  return canvas;
}

export async function readImages(images: string[], onProgress?: (share: number) => void): Promise<OcrPage[]> {
  clearTimeout(idle);
  worker ??= start().catch((err) => {
    worker = null;
    throw err;
  });
  const engine = await worker;
  const pages: OcrPage[] = [];
  try {
    for (const [i, image] of images.entries()) {
      onStep = (p) => onProgress?.((i + p) / images.length);
      const { data } = await engine.recognize(await prepare(image), {}, { text: true, blocks: true });
      const lines: OcrLine[] = (data.blocks ?? []).flatMap((block, b) =>
        block.paragraphs.flatMap((paragraph, p) =>
          paragraph.lines.map((line) => ({
            text: line.text.trim(),
            height: line.bbox.y1 - line.bbox.y0,
            group: `${b}.${p}`,
            confidence: line.confidence,
          }))
        )
      );
      pages.push({ text: data.text.trim(), markdown: linesToMarkdown(lines), confidence: Math.round(data.confidence) });
    }
  } finally {
    onStep = null;
    // Libère la mémoire (environ 100 Mo) si rien n'est scanné pendant deux minutes.
    idle = setTimeout(() => {
      const old = worker;
      worker = null;
      void old?.then((w) => w.terminate());
    }, 120_000);
  }
  return pages;
}
