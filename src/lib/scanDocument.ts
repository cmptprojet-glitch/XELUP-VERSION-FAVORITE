/**
 * Point d'entrée unique du scan. La lecture se fait d'abord sur l'appareil ; l'assistant
 * n'intervient que pour une analyse, ou pour un texte que l'appareil lit mal.
 */
import type { OcrPage } from "./localOcr.ts";
import { describeText } from "./ocrLayout.ts";
import { apiFetch } from "./requestGuard.ts";
import { decideSubject } from "./subjectScoring.ts";

export interface ScanPage {
  mimeType: string;
  base64: string;
  name?: string;
}

interface ScanOptions {
  route: "/api/scanner/transcribe" | "/api/handwriting/process";
  signal?: AbortSignal;
  onProgress?: (share: number) => void;
  /** Autres champs envoyés à l'assistant (mode, documentType, titleHint…). */
  body?: Record<string, unknown>;
}

const MAX_AI_PAGES = 4;
const WELL_READ = 72;
const clean = (b64: string) => (b64.includes(",") ? b64.slice(b64.indexOf(",") + 1) : b64).replace(/\s+/g, "");
const toUrl = (p: ScanPage) => `data:${p.mimeType || "image/jpeg"};base64,${clean(p.base64)}`;

/** Image légère pour l'envoi : 1 600 points au plus, environ 300 Ko. */
async function shrink(dataUrl: string): Promise<ScanPage> {
  const image = new Image();
  image.src = dataUrl;
  await image.decode();
  const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.naturalWidth * scale);
  canvas.height = Math.round(image.naturalHeight * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return { mimeType: "image/jpeg", base64: clean(canvas.toDataURL("image/jpeg", 0.82)) };
}

/** Lit chaque page : texte du PDF quand il existe, sinon lecture de l'image. */
async function readLocally(pages: ScanPage[], onProgress?: (share: number) => void) {
  const images: string[] = [];
  const slots: (OcrPage | number)[] = [];
  for (const page of pages) {
    if (!page.mimeType.includes("pdf")) {
      slots.push(images.push(toUrl(page)) - 1);
      continue;
    }
    const { extractPdfPagesText, renderPdfPagesToDataUrls } = await import("../components/ui/pdf-viewer.tsx");
    const raw = Uint8Array.from(atob(clean(page.base64)), (c) => c.charCodeAt(0));
    const texts = await extractPdfPagesText(raw.slice().buffer).catch(() => []);
    const readable = texts.length > 0 && texts.join("").length / texts.length > 60;
    if (readable) {
      for (const text of texts) slots.push({ text, markdown: text.replace(/\r?\n(?=\p{Ll})/gu, " "), confidence: 99 });
    } else {
      for (const url of await renderPdfPagesToDataUrls(raw.slice().buffer, 10)) slots.push(images.push(url) - 1);
    }
  }
  const read = images.length ? await (await import("./localOcr.ts")).readImages(images, onProgress) : [];
  return { images, pages: slots.map((s) => (typeof s === "number" ? read[s] : s)) };
}

export type ScanResult = Record<string, unknown> & { local: boolean; notice?: string };

export async function scanDocument(input: ScanPage[], opts: ScanOptions): Promise<ScanResult> {
  let local: Awaited<ReturnType<typeof readLocally>> | null = null;
  let localError: unknown;
  try {
    local = await readLocally(input, opts.onProgress);
  } catch (err) {
    localError = err;
  }
  opts.signal?.throwIfAborted();

  const pages = local?.pages ?? [];
  const confidence = pages.length ? Math.round(pages.reduce((n, p) => n + p.confidence, 0) / pages.length) : 0;
  const text = pages.map((p) => p.text).join("\n\n");
  const analyse = opts.body?.mode !== "transcribe";
  const askAi = analyse || confidence < WELL_READ || text.length < 15;
  let aiError = "";

  if (askAi) {
    try {
      const sources = local?.images.length ? local.images : input.filter((p) => !p.mimeType.includes("pdf")).map(toUrl);
      const images = sources.length <= MAX_AI_PAGES ? await Promise.all(sources.map(shrink)) : [];
      const res = await apiFetch(opts.route, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: opts.signal,
        body: JSON.stringify({ ...opts.body, pages: images, localText: text.slice(0, 20_000) }),
      });
      const data = (await res.json()) as Record<string, unknown>;
      if (res.ok) return { ...data, local: false };
      aiError = String(data.error ?? "");
    } catch (err) {
      if (opts.signal?.aborted) throw err;
      aiError = "L'assistant est injoignable.";
    }
  }

  if (!text.trim()) {
    if (localError) console.error("Lecture sur l'appareil", localError);
    throw new Error(
      localError instanceof Error && !local
        ? localError.message
        : "Aucun texte lisible. Reprends la photo bien à plat, avec plus de lumière."
    );
  }
  const markdownContent = pages.map((p) => p.markdown || p.text).filter(Boolean).join("\n\n---\n\n");
  const about = describeText(markdownContent, String(opts.body?.titleHint || "Document scanné"));
  const subject = decideSubject(about.title, text) ?? "";
  return {
    ...about,
    subject,
    chapter: "",
    plainTranscription: text,
    markdownContent,
    pageTranscriptions: pages.map((p) => p.markdown || p.text),
    traps: [],
    errorsAndTips: [],
    layoutZones: [],
    detectedDiagrams: [],
    aiContextPrompt: "",
    mode: opts.body?.mode ?? "transcribe",
    source: "device",
    pageCount: pages.length,
    local: true,
    notice: [
      analyse && aiError ? `${aiError} Voici le texte lu sur ton appareil.` : "",
      confidence < WELL_READ ? "Lecture difficile : relis et corrige le texte, surtout s'il est manuscrit." : "",
    ]
      .filter(Boolean)
      .join(" ") || undefined,
  };
}
