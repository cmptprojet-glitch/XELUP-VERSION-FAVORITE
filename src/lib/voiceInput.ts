/**
 * Dictée : d'abord celle du navigateur, sans IA. L'enregistrement envoyé au serveur
 * (/api/transcribe) ne sert qu'aux navigateurs qui n'en ont pas, comme Firefox.
 */

import { hasBrowserSpeech, startBrowserDictation } from "./browserSpeech";
import { apiFetch } from "./requestGuard";
import {
  detectSpokenLanguage,
  getActiveAssistantVoice,
  getAssistantVoiceById,
  loadAssistantVoicePrefs,
  type AssistantVoiceId,
} from "./assistantVoiceStore";
import { orchestrateVoiceSpeak } from "./voiceOrchestrator";

export interface ActiveVoiceRecording {
  stop: () => Promise<string>;
  cancel: () => void;
}

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
    "audio/ogg",
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // ignore unsupported checks
    }
  }
  return "";
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const base64 = result.includes(",") ? result.split(",")[1] || "" : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error("Impossible de lire l'audio enregistré."));
    reader.readAsDataURL(blob);
  });
}

export async function startVoiceRecording(): Promise<ActiveVoiceRecording> {
  if (hasBrowserSpeech()) {
    return startBrowserDictation({
      lang: loadAssistantVoicePrefs().language === "en" ? "en-US" : "fr-FR",
    });
  }
  if (
    typeof navigator === "undefined" ||
    !navigator.mediaDevices?.getUserMedia ||
    typeof MediaRecorder === "undefined"
  ) {
    throw new Error("Le microphone n'est pas disponible sur ce navigateur.");
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
  } catch (err) {
    const name = err instanceof DOMException ? err.name : "";
    if (
      name === "NotAllowedError" ||
      name === "PermissionDeniedError" ||
      name === "SecurityError"
    ) {
      throw new Error(
        "Accès au microphone refusé. Autorisez le micro dans les réglages du navigateur (ordinateur, iPhone/iPad ou Android) ou dans Paramètres > Autorisations."
      );
    }
    if (name === "NotFoundError") {
      throw new Error("Aucun microphone détecté sur cet appareil.");
    }
    throw new Error(
      "Impossible d'activer le microphone pour le moment. Vérifiez qu'il n'est pas déjà utilisé par une autre application."
    );
  }
  const mimeType = pickSupportedAudioMime();
  const recorder = mimeType
    ? new MediaRecorder(stream, { mimeType })
    : new MediaRecorder(stream);

  const chunks: Blob[] = [];
  let cancelled = false;
  let stopped = false;

  recorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) {
      chunks.push(event.data);
    }
  };

  recorder.start(250);

  const cleanupStream = () => {
    stream.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        // ignore
      }
    });
  };

  return {
    cancel: () => {
      if (cancelled || stopped) return;
      cancelled = true;
      try {
        if (recorder.state !== "inactive") recorder.stop();
      } catch {
        // ignore
      }
      cleanupStream();
    },
    stop: () =>
      new Promise<string>((resolve, reject) => {
        if (cancelled) {
          resolve("");
          return;
        }
        if (stopped) {
          resolve("");
          return;
        }
        stopped = true;
        recorder.onstop = async () => {
          cleanupStream();
          try {
            const finalMime = (recorder.mimeType || mimeType || "audio/webm")
              .split(";")[0]
              .trim();
            const blob = new Blob(chunks, { type: finalMime });
            if (blob.size < 256) {
              resolve("");
              return;
            }
            const audioBase64 = await blobToBase64(blob);
            const res = await apiFetch("/api/transcribe", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                audioBase64,
                mimeType: finalMime,
              }),
            });
            const data = await res.json();
            if (!res.ok) {
              throw new Error(
                data?.error || "Impossible de transcrire votre voix."
              );
            }
            resolve(String(data?.transcript ?? data?.text ?? "").trim());
          } catch (err) {
            reject(
              err instanceof Error
                ? err
                : new Error("Erreur pendant la transcription vocale.")
            );
          }
        };
        try {
          if (recorder.state !== "inactive") {
            recorder.stop();
          } else {
            cleanupStream();
            resolve("");
          }
        } catch (err) {
          cleanupStream();
          reject(err);
        }
      }),
  };
}

/**
 * Legacy fallback export kept in sync with the default voice name ("Lyra" -> Zephyr).
 */
export const UNIFIED_TTS_VOICE = "Zephyr";

export function resolveCurrentTtsConfig(overrideVoiceId?: AssistantVoiceId | string) {
  const prefs = loadAssistantVoicePrefs();
  const voice = overrideVoiceId
    ? getAssistantVoiceById(overrideVoiceId)
    : getActiveAssistantVoice();
  return { prefs, voice };
}

/**
 * Play fluid human TTS audio synthesized by /api/tts using the user's selected
 * AI assistant voice everywhere across the application.
 */
export async function playHumanTts(opts: {
  text: string;
  voice?: string;
  voiceId?: AssistantVoiceId;
  style?: string;
  language?: "fr" | "en" | "auto";
  title?: string;
  signal?: AbortSignal;
}): Promise<{ audio: HTMLAudioElement; url: string }> {
  const prefs = loadAssistantVoicePrefs();
  const selectedVoice = opts.voiceId
    ? getAssistantVoiceById(opts.voiceId)
    : getActiveAssistantVoice();
  const lang = detectSpokenLanguage(opts.text, opts.language ?? prefs.language);
  const geminiVoice =
    opts.voiceId || !opts.voice
      ? selectedVoice.geminiVoice
      : opts.voice;
  const voiceStyle =
    opts.style || (lang === "en" ? selectedVoice.styleEn : selectedVoice.styleFr);

  const res = await apiFetch("/api/tts", {
    method: "POST",
    signal: opts.signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text: opts.text,
      voice: geminiVoice,
      language: lang === "en" ? "en-US" : "fr-FR",
      style: voiceStyle,
      title: opts.title || `assistant-${selectedVoice.id}`,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || "Synthèse vocale indisponible.");
  }
  const binary = atob(String(data.audioBase64 || ""));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], {
    type: String(data.mimeType || "audio/wav"),
  });
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  audio.preload = "auto";
  audio.playbackRate = prefs.speakingRate || 1.0;
  return { audio, url };
}

export interface StreamingVoicePlaybackHandle {
  /** Promise resolves when all streamed PCM chunks finish playing or stops early. */
  done: Promise<void>;
  /** Stops playback and cancels the SSE network stream instantaneously (barge-in). */
  stop: () => void;
  /** Optional callback fired as soon as the first audio chunk begins playing. */
  onFirstAudio?: () => void;
}

/**
 * Low-latency progressive streaming TTS playback via /api/tts-stream.
 * Uses AudioContext to decode and schedule headerless 24kHz L16 PCM chunks as they arrive
 * so the AI starts speaking in milliseconds instead of waiting for the full clip.
 */
export function streamPlayHumanTts(opts: {
  text: string;
  voiceId?: AssistantVoiceId;
  style?: string;
  language?: "fr" | "en" | "auto";
  signal?: AbortSignal;
  spatialPan?: number;
  playSpatialCue?: boolean;
  onStart?: () => void;
  onError?: (err: Error) => void;
}): StreamingVoicePlaybackHandle {
  const handle = orchestrateVoiceSpeak({
    text: opts.text,
    voiceId: opts.voiceId,
    style: opts.style,
    language: opts.language,
    signal: opts.signal,
    preferStream: true,
    spatialPan: opts.spatialPan,
    playSpatialCue: opts.playSpatialCue,
    onStart: () => opts.onStart?.(),
    onError: (err) => opts.onError?.(err),
  });
  return {
    done: handle.done,
    stop: handle.stop,
  };
}

/**
 * Generates a natural conversational spoken summary of a written AI reply
 * (never reading Markdown/code/lists verbatim — like Gemini Live).
 * Includes recent conversational memory and graceful ambiguity handling.
 */
export async function requestSpokenAssistantSummary(opts: {
  writtenText: string;
  userPrompt?: string;
  recentHistory?: Array<{ role: "user" | "assistant"; text: string }>;
  language?: "fr" | "en" | "auto";
  style?: "concise" | "guided";
  hasActions?: boolean;
  actionLabels?: string[];
  signal?: AbortSignal;
}): Promise<string> {
  const prefs = loadAssistantVoicePrefs();
  const lang = detectSpokenLanguage(
    opts.userPrompt || opts.writtenText,
    opts.language ?? prefs.language
  );
  return localSpokenSummary(opts.writtenText, lang, opts.actionLabels ?? []);
}

/** Résumé à lire à voix haute, tiré du texte lui-même : les deux ou trois premières phrases utiles. */
export function localSpokenSummary(written: string, lang: "fr" | "en", actions: string[] = []): string {
  const plain = written
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\$\$[\s\S]*?\$\$/g, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/^\s*(#+|[-*]|\d+\.)\s+/gm, "")
    .replace(/[*_`|]/g, "")
    .replace(/\$([^$]+)\$/g, (_, f: string) => speakFormula(f))
    .replace(/\s+/g, " ")
    .trim();
  const sentences = plain.match(/[^.!?]+[.!?]+(?=\s|$)/g) ?? [plain];
  let out = "";
  for (const sentence of sentences) {
    if (out && out.length + sentence.length > 320) break;
    out += sentence;
  }
  if (!out.trim() && actions.length) {
    return lang === "en" ? `Done: ${actions.join(", ")}.` : `C'est prêt : ${actions.join(", ")}.`;
  }
  return out.trim().slice(0, 600);
}

/** Lecture simple des formules courtes. */
export const speakFormula = (tex: string) =>
  tex
    .replace(/\\d?frac\{([^{}]+)\}\{([^{}]+)\}/g, "$1 sur $2")
    .replace(/\\sqrt\{([^{}]+)\}/g, "racine de $1")
    .replace(/\^\{?2\}?/g, " au carré")
    .replace(/\^\{?3\}?/g, " au cube")
    .replace(/\^\{?([^{}\s]+)\}?/g, " puissance $1")
    .replace(/_\{?([^{}\s]+)\}?/g, " $1")
    .replace(/\\(times|cdot)/g, " fois ")
    .replace(/\\(leq?|leqslant)\b/g, " inférieur ou égal à ")
    .replace(/\\(geq?|geqslant)\b/g, " supérieur ou égal à ")
    .replace(/=/g, " égale ")
    .replace(/\\(text|mathrm|ce|mathbb|vec|overrightarrow)\b/g, "")
    .replace(/\\([a-zA-Z]+)/g, " $1 ")
    .replace(/[{}\\]/g, "")
    .replace(/\s+/g, " ")
    .trim();

export interface TableauNarrationBlockInput {
  id: string;
  zoneId: string;
  label: string;
  summary: string;
  bounds: { x: number; y: number; width: number; height: number };
}

export type TableauAnnotationStyle = "highlight" | "underline" | "box" | "circle";

export interface TableauNarrationStep {
  id: string;
  targetId: string;
  zoneId: string;
  label: string;
  text: string;
  markTag: string;
  annotationStyle?: TableauAnnotationStyle;
  bounds: { x: number; y: number; width: number; height: number };
}

export interface TableauNarrationResult {
  language: "fr" | "en";
  ssmlScript: string;
  steps: TableauNarrationStep[];
  fallbackUsed?: boolean;
  fallbackReason?: string;
}

export async function requestTableauNarration(opts: {
  title: string;
  prose: string;
  blocks: TableauNarrationBlockInput[];
  language?: "fr" | "en" | "auto";
  signal?: AbortSignal;
}): Promise<TableauNarrationResult> {
  const prefs = loadAssistantVoicePrefs();
  const lang = detectSpokenLanguage(
    `${opts.title} ${opts.prose}`,
    opts.language ?? prefs.language
  );
  return localTableauNarration(opts.blocks, opts.prose, lang);
}

const STYLES: TableauAnnotationStyle[] = ["highlight", "underline", "box", "circle"];

/**
 * Leçon orale construite à partir du tableau : une étape par élément, dans l'ordre de lecture.
 * Tout se fait sur l'appareil, donc la leçon démarre aussitôt et fonctionne sans IA.
 */
export function localTableauNarration(
  blocks: TableauNarrationBlockInput[],
  prose: string,
  lang: "fr" | "en"
): TableauNarrationResult {
  const ordered = blocks
    .filter((b) => b.id && b.bounds && (b.summary.trim() || b.label.trim()))
    .sort(
      (a, b) =>
        a.zoneId.localeCompare(b.zoneId, undefined, { numeric: true }) ||
        Math.round(a.bounds.x / 300) - Math.round(b.bounds.x / 300) ||
        a.bounds.y - b.bounds.y
    )
    .slice(0, 12);
  if (!ordered.length) throw new Error("Aucun élément à expliquer sur le tableau.");
  const links = lang === "en" ? ["First,", "Then,", "Next,"] : ["D'abord,", "Ensuite,", "Puis,"];
  const last = lang === "en" ? "Finally," : "Pour finir,";
  const intro = localSpokenSummary(prose, lang);
  const steps = ordered.map((b, i): TableauNarrationStep => {
    const body = speakFormula(b.summary.trim() || b.label.trim()).slice(0, 320);
    const link = i === 0 ? links[0] : i === ordered.length - 1 ? last : links[1 + ((i - 1) % 2)];
    const text = `${i === 0 && intro ? `${intro} ` : ""}${link} ${body}`;
    return {
      id: `step-${i + 1}`,
      targetId: b.id,
      zoneId: b.zoneId,
      label: b.label,
      text: /[.!?]$/.test(text) ? text : `${text}.`,
      markTag: `mark-${i + 1}`,
      annotationStyle: /=|→/.test(b.summary) ? "box" : STYLES[i % STYLES.length],
      bounds: b.bounds,
    };
  });
  return {
    language: lang,
    ssmlScript: `<speak>${steps.map((s) => `<mark name="${s.markTag}"/>${s.text.replace(/[<&]/g, " ")}`).join(" ")}</speak>`,
    steps,
  };
}

export async function requestTableauQuickAnswer(opts: {
  question: string;
  title: string;
  currentStepLabel?: string;
  currentStepText?: string;
  boardContext?: string;
  language?: "fr" | "en" | "auto";
  signal?: AbortSignal;
}): Promise<string> {
  const prefs = loadAssistantVoicePrefs();
  const lang = detectSpokenLanguage(
    `${opts.question} ${opts.title}`,
    opts.language ?? prefs.language
  );
  const res = await apiFetch("/api/tableau/answer", {
    method: "POST",
    signal: opts.signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      question: opts.question.slice(0, 600),
      title: opts.title.slice(0, 180),
      currentStepLabel: (opts.currentStepLabel || "").slice(0, 120),
      currentStepText: (opts.currentStepText || "").slice(0, 400),
      boardContext: (opts.boardContext || "").slice(0, 1200),
      language: lang,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || "Réponse rapide indisponible.");
  }
  return String(data?.answer || "").trim();
}
