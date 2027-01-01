"use client";

/**
 * Centralized Voice Orchestrator:
 * - Validates and sanitizes text before synthesis.
 * - Routes through Gemini low-latency streaming TTS -> Gemini unary WAV TTS.
 * - On quota exhaustion (429 / Free Tier daily cap), timeout, or network failure:
 *   trips a fast client-side circuit breaker, logs a clean diagnostic entry,
 *   emits a non-blocking visual notice (rate-limited per cooldown window),
 *   and seamlessly switches to a persona-tuned browser SpeechSynthesis backup
 *   so all 5 voices (Lyra, Nysa, Orion, Solan, Kael) ALWAYS speak immediately!
 * - Provides Web Audio API StereoPannerNode spatialized acoustic cues to guide
 *   the user's gaze toward left / center / right regions of the Tableau.
 */

import {
  detectSpokenLanguage,
  getActiveAssistantVoice,
  getAssistantVoiceById,
  loadAssistantVoicePrefs,
  type AssistantVoiceId,
  type AssistantVoiceOption,
} from "./assistantVoiceStore";
import { apiFetch } from "./requestGuard";
import {
  buildVoiceAudioCacheKey,
  encodePcm16ToWav,
  getCachedVoiceAudio,
  setCachedVoiceAudio,
} from "./voiceAudioCache";

export type VoiceEngineKind =
  | "gemini-stream"
  | "gemini-unary"
  | "browser-backup";

export type VoiceOrchestratorPhase =
  | "idle"
  | "validating"
  | "synthesizing"
  | "playing"
  | "fallback_playing"
  | "paused"
  | "interrupted"
  | "error";

export interface VoiceDiagnosticEntry {
  at: number;
  phase: VoiceOrchestratorPhase;
  engine?: VoiceEngineKind;
  voiceId?: AssistantVoiceId;
  code?: string;
  message: string;
}

export interface VoiceNoticePayload {
  id: string;
  kind: "fallback" | "error" | "info";
  title: string;
  message: string;
  voiceName?: string;
  engine?: VoiceEngineKind;
  createdAt: number;
}

export interface OrchestratorSnapshot {
  phase: VoiceOrchestratorPhase;
  activeEngine: VoiceEngineKind | null;
  activeVoiceId: AssistantVoiceId | null;
  quotaCooldownUntil: number;
  lastError: string | null;
  diagnostics: VoiceDiagnosticEntry[];
}

export interface OrchestrateVoiceOptions {
  text: string;
  voiceId?: AssistantVoiceId;
  language?: "fr" | "en" | "auto";
  style?: string;
  title?: string;
  signal?: AbortSignal;
  preferStream?: boolean;
  /** Optional stereo pan (-1 left .. +1 right) for spatialized acoustic cue */
  spatialPan?: number;
  /** Emit a soft directional stereo cue right before speech starts */
  playSpatialCue?: boolean;
  /** Skip HD TTS and read immediately with the original base standard voice */
  forceBaseVoice?: boolean;
  /** Optional playback speed multiplier (default 1.0, applied on top of fast 1.22x base) */
  rateMultiplier?: number;
  onStart?: (engine: VoiceEngineKind) => void;
  onBoundary?: (charIndex: number) => void;
  onProgress?: (info: {
    currentSec: number;
    totalSec: number;
    ratio: number;
    charIndex: number;
  }) => void;
  onFallback?: (reason: string, voice: AssistantVoiceOption) => void;
  onEnd?: () => void;
  onError?: (err: Error) => void;
}

export interface OrchestratedVoiceHandle {
  done: Promise<void>;
  stop: () => void;
  pause: () => void;
  resume: () => void;
  getEngine: () => VoiceEngineKind | null;
}

export const VOICE_NOTICE_EVENT = "edulia-voice-notice";

const MAX_DIAGNOSTICS = 24;
const NOTICE_DEDUP_MS = 18_000;
const VOICE_FAILURE_LOG_KEY = "edulia_voice_failure_log_v1";

export interface VoiceFailureRecord {
  at: number;
  source: string;
  code: string;
  message: string;
  voiceId?: AssistantVoiceId;
  fallbackEngine: VoiceEngineKind;
}

export function getVoiceFailureLog(): VoiceFailureRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(VOICE_FAILURE_LOG_KEY);
    return raw ? (JSON.parse(raw) as VoiceFailureRecord[]) : [];
  } catch {
    return [];
  }
}

export function recordVoiceFailure(
  record: Omit<VoiceFailureRecord, "at">
): void {
  if (typeof window === "undefined") return;
  try {
    const prev = getVoiceFailureLog();
    const next: VoiceFailureRecord[] = [
      { ...record, at: Date.now() },
      ...prev,
    ].slice(0, 40);
    window.localStorage.setItem(VOICE_FAILURE_LOG_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Unlock the original standard browser speechSynthesis engine inside a user gesture
 * so fallback playback never stalls silently on Safari/Chrome autoplay policies.
 */
export function unlockBaseSpeechSynthesis(): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    const synth = window.speechSynthesis;
    if (synth.paused) synth.resume();
    const primer = new SpeechSynthesisUtterance("");
    primer.volume = 0;
    synth.speak(primer);
  } catch {
    // ignore gesture unlock errors
  }
}

let currentPhase: VoiceOrchestratorPhase = "idle";
let currentEngine: VoiceEngineKind | null = null;
let currentVoiceId: AssistantVoiceId | null = null;
let geminiCooldownUntil = 0;
let lastErrorMsg: string | null = null;
let lastNoticeByKey = new Map<string, number>();
let diagnosticsLog: VoiceDiagnosticEntry[] = [];
const stateListeners = new Set<(snap: OrchestratorSnapshot) => void>();

let activeStopper: (() => void) | null = null;

function notifyState() {
  const snap: OrchestratorSnapshot = getVoiceOrchestratorSnapshot();
  stateListeners.forEach((cb) => {
    try {
      cb(snap);
    } catch {
      // ignore listener errors
    }
  });
}

function pushDiagnostic(entry: Omit<VoiceDiagnosticEntry, "at">) {
  const full: VoiceDiagnosticEntry = { ...entry, at: Date.now() };
  diagnosticsLog = [full, ...diagnosticsLog].slice(0, MAX_DIAGNOSTICS);
  if (entry.phase === "error" || entry.code?.includes("QUOTA") || entry.code?.includes("FALLBACK")) {
    console.warn(`[VoiceOrchestrator] ${entry.code ?? entry.phase}: ${entry.message}`);
    recordVoiceFailure({
      source: entry.engine ?? "orchestrator",
      code: entry.code ?? entry.phase,
      message: entry.message,
      voiceId: entry.voiceId,
      fallbackEngine: "browser-backup",
    });
  }
}

export function getVoiceOrchestratorSnapshot(): OrchestratorSnapshot {
  return {
    phase: currentPhase,
    activeEngine: currentEngine,
    activeVoiceId: currentVoiceId,
    quotaCooldownUntil: geminiCooldownUntil,
    lastError: lastErrorMsg,
    diagnostics: [...diagnosticsLog],
  };
}

export function subscribeVoiceOrchestrator(
  listener: (snap: OrchestratorSnapshot) => void
): () => void {
  stateListeners.add(listener);
  return () => {
    stateListeners.delete(listener);
  };
}

export function resetTtsQuotaCooldown(): void {
  geminiCooldownUntil = 0;
  lastErrorMsg = null;
  lastNoticeByKey.clear();
  pushDiagnostic({
    phase: "idle",
    code: "COOLDOWN_RESET",
    message: "Réinitialisation du délai de quota TTS HD.",
  });
  notifyState();
}

export function isGeminiTtsInCooldown(): boolean {
  return geminiCooldownUntil > Date.now();
}

export function emitVoiceNotice(
  notice: Omit<VoiceNoticePayload, "id" | "createdAt">,
  dedupKey?: string
): void {
  if (typeof window === "undefined") return;
  const now = Date.now();
  const key = dedupKey || `${notice.kind}:${notice.title}`;
  const prev = lastNoticeByKey.get(key) ?? 0;
  if (now - prev < NOTICE_DEDUP_MS) return;
  lastNoticeByKey.set(key, now);

  const payload: VoiceNoticePayload = {
    ...notice,
    id: `vn-${now}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: now,
  };
  window.dispatchEvent(
    new CustomEvent<VoiceNoticePayload>(VOICE_NOTICE_EVENT, { detail: payload })
  );
}

/**
 * Clean text strictly for speech engines so they never pronounce Markdown,
 * LaTeX commands, or internal SSML `<breath>` / `<mark>` tags aloud.
 */
export function sanitizeTextForSpeech(raw: string, stripBreathTags = false): string {
  let out = String(raw || "")
    .replace(/<mark[^>]*\/?>/gi, " ")
    .replace(/<break[^>]*\/?>/gi, ", ")
    .replace(/```[\s\S]*?```/g, " Schéma ou bloc technique. ")
    .replace(/\$\$[\s\S]*?\$\$/g, " formule mathématique ")
    .replace(/\$([^$]+)\$/g, "$1")
    .replace(/\\ce\{([^}]+)\}/g, "$1")
    .replace(/\\pu\{([^}]+)\}/g, "$1")
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, "$1 sur $2")
    .replace(/\\sqrt\{([^}]+)\}/g, "racine carrée de $1")
    .replace(/\\times/g, " fois ")
    .replace(/\\div/g, " divisé par ")
    .replace(/\\pm/g, " plus ou moins ")
    .replace(/\\approx/g, " environ égal à ")
    .replace(/\\leq/g, " inférieur ou égal à ")
    .replace(/\\geq/g, " supérieur ou égal à ")
    .replace(/\\neq/g, " différent de ")
    .replace(/\\[a-zA-Z]+/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[#*_`>|~]+/g, " ");

  if (stripBreathTags) {
    out = out.replace(/<\/?(?:breath|speak|prosody|emphasis)[^>]*>/gi, ", ");
  }

  return out
    .replace(/\s*,\s*,+/g, ", ")
    .replace(/\s+/g, " ")
    .replace(/^[\s,.;:!?-]+(?=[A-Za-zÀ-ÿ0-9])/g, "")
    .trim();
}

/**
 * Persona-tuned prosody profiles for the backup browser SpeechSynthesis engine
 * so all 5 selectable voices remain distinctly recognizable immediately.
 */
const BACKUP_PERSONA_PROFILES: Record<
  AssistantVoiceId,
  { pitch: number; rateMult: number; gender: "female" | "male" }
> = {
  lyra: { pitch: 0.91, rateMult: 0.98, gender: "female" },
  nysa: { pitch: 0.85, rateMult: 0.96, gender: "female" },
  orion: { pitch: 0.78, rateMult: 0.95, gender: "male" },
  solan: { pitch: 0.83, rateMult: 0.99, gender: "male" },
  kael: { pitch: 0.7, rateMult: 0.94, gender: "male" },
};

function getAvailableBrowserVoices(): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return Promise.resolve([]);
  }
  const existing = window.speechSynthesis.getVoices();
  if (existing.length > 0) return Promise.resolve(existing);

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.speechSynthesis.removeEventListener("voiceschanged", onChange);
      resolve(window.speechSynthesis.getVoices());
    };
    const onChange = () => finish();
    window.speechSynthesis.addEventListener("voiceschanged", onChange);
    window.setTimeout(finish, 260);
  });
}

function pickBestBrowserVoice(
  voices: SpeechSynthesisVoice[],
  lang: "fr" | "en",
  voiceOpt: AssistantVoiceOption
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const langPrefix = lang === "en" ? "en" : "fr";
  const sameLang = voices.filter((v) =>
    v.lang.toLowerCase().startsWith(langPrefix)
  );
  const pool = sameLang.length > 0 ? sameLang : voices;

  const femaleHints =
    /female|amelie|amélie|aurelie|aurélie|celine|céline|denise|julie|lea|léa|marie|samantha|victoria|karen|zira|hortense|audrey|elise|élise|vivienne|coralie|natural.*f/i;
  const maleHints =
    /male|thomas|henri|paul|nicolas|mathieu|antoine|jean|daniel|alex|david|mark|george|oliver|remy|rémy|alain|claude|bernard|sebastien|sébastien|natural.*m/i;

  const scoreVoice = (v: SpeechSynthesisVoice): number => {
    const name = `${v.name} ${v.voiceURI}`.toLowerCase();
    let score = 0;
    if (v.lang.toLowerCase() === (lang === "en" ? "en-us" : "fr-fr")) score += 6;
    if (/natural|neural|enhanced|premium|online|google|microsoft/i.test(name)) score += 8;
    if (/compact|espeak/i.test(name)) score -= 6;
    if (voiceOpt.gender === "female") {
      if (femaleHints.test(name)) score += 7;
      if (maleHints.test(name) && !femaleHints.test(name)) score -= 4;
    } else {
      if (maleHints.test(name)) score += 7;
      if (femaleHints.test(name) && !maleHints.test(name)) score -= 4;
    }
    return score;
  };

  return [...pool].sort((a, b) => scoreVoice(b) - scoreVoice(a))[0] ?? null;
}

function splitSpeechChunks(text: string, maxLen = 220): string[] {
  if (text.length <= maxLen) return [text];
  const sentences = text.match(/[^.!?]+[.!?]*/g) || [text];
  const chunks: string[] = [];
  let buf = "";
  for (const s of sentences) {
    const trimmed = s.trim();
    if (!trimmed) continue;
    if ((buf + " " + trimmed).trim().length <= maxLen) {
      buf = (buf + " " + trimmed).trim();
    } else {
      if (buf) chunks.push(buf);
      if (trimmed.length > maxLen) {
        const words = trimmed.split(/\s+/);
        let wBuf = "";
        for (const w of words) {
          if ((wBuf + " " + w).trim().length <= maxLen) {
            wBuf = (wBuf + " " + w).trim();
          } else {
            if (wBuf) chunks.push(wBuf);
            wBuf = w;
          }
        }
        buf = wBuf;
      } else {
        buf = trimmed;
      }
    }
  }
  if (buf) chunks.push(buf);
  return chunks;
}

/**
 * Spatialized Web Audio API acoustic focus cue using StereoPannerNode.
 * Soft, pleasant directional chime that gently steers the student's gaze
 * toward the active block on the Tableau (left -0.65 .. center 0 .. right +0.65).
 */
export function playSpatialFocusCue(pan = 0, accentFreq = 523.25): void {
  if (typeof window === "undefined") return;
  try {
    const AudioCtxCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtxCtor) return;
    const ctx = new AudioCtxCtor();
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    const clampedPan = Math.max(-0.78, Math.min(0.78, pan));
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(accentFreq, now);
    osc.frequency.exponentialRampToValueAtTime(accentFreq * 1.18, now + 0.085);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.045, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    if (typeof ctx.createStereoPanner === "function") {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(clampedPan, now);
      osc.connect(gain);
      gain.connect(panner);
      panner.connect(ctx.destination);
    } else {
      osc.connect(gain);
      gain.connect(ctx.destination);
    }

    osc.start(now);
    osc.stop(now + 0.18);
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 320);
  } catch {
    // Non-critical spatial cue; ignore audio context restrictions
  }
}

function playBrowserBackupSpeech(opts: {
  text: string;
  voice: AssistantVoiceOption;
  lang: "fr" | "en";
  speakingRate: number;
  signal: AbortSignal;
  onStart?: () => void;
  onBoundary?: (charIndex: number) => void;
}): {
  done: Promise<void>;
  stop: () => void;
  pause: () => void;
  resume: () => void;
} {
  let stopped = false;
  const stop = () => {
    stopped = true;
    try {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // ignore
    }
  };

  const pause = () => {
    try {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.pause();
      }
    } catch {
      // ignore
    }
  };

  const resume = () => {
    try {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.resume();
      }
    } catch {
      // ignore
    }
  };

  const done = (async () => {
    if (
      stopped ||
      opts.signal.aborted ||
      typeof window === "undefined" ||
      !("speechSynthesis" in window)
    ) {
      throw new Error("La synthèse vocale du navigateur est indisponible.");
    }

    const cleanBackup = sanitizeTextForSpeech(opts.text, true);
    if (!cleanBackup) return;

    const voices = await getAvailableBrowserVoices();
    if (stopped || opts.signal.aborted) return;

    const chosen = pickBestBrowserVoice(voices, opts.lang, opts.voice);
    const profile = BACKUP_PERSONA_PROFILES[opts.voice.id];
    const finalRate = Math.min(
      1.55,
      Math.max(0.88, opts.speakingRate * profile.rateMult)
    );
    const chunks = splitSpeechChunks(cleanBackup, 210);

    // Clear any stale stuck utterances before speaking
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }

    let startedFired = false;
    let charOffset = 0;
    for (const chunk of chunks) {
      if (stopped || opts.signal.aborted) break;
      const chunkBaseOffset = charOffset;
      charOffset += chunk.length + 1;
      await new Promise<void>((resolve) => {
        const utt = new SpeechSynthesisUtterance(chunk);
        utt.lang = opts.lang === "en" ? "en-US" : "fr-FR";
        if (chosen) utt.voice = chosen;
        utt.pitch = profile.pitch;
        utt.rate = finalRate;
        utt.volume = 1.0;

        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          resolve();
        };

        const safetyMs = Math.max(4500, chunk.length * 115);
        const safetyTimer = window.setTimeout(finish, safetyMs);

        utt.onstart = () => {
          if (!startedFired) {
            startedFired = true;
            opts.onStart?.();
          }
        };
        utt.onboundary = (event) => {
          if (typeof event.charIndex === "number" && event.charIndex >= 0) {
            opts.onBoundary?.(chunkBaseOffset + event.charIndex);
          }
        };
        utt.onend = () => {
          window.clearTimeout(safetyTimer);
          finish();
        };
        utt.onerror = () => {
          window.clearTimeout(safetyTimer);
          finish();
        };

        try {
          window.speechSynthesis.speak(utt);
          // Chrome/Safari quirk: if speechSynthesis gets paused silently, nudge resume
          window.setTimeout(() => {
            if (!startedFired && !stopped && window.speechSynthesis.paused) {
              window.speechSynthesis.resume();
            }
          }, 80);
        } catch {
          window.clearTimeout(safetyTimer);
          finish();
        }
      });
    }
  })();

  return { done, stop, pause, resume };
}

/**
 * Stop any currently active orchestrated speech globally (used on barge-in or view switch).
 */
export function stopAllOrchestratedSpeech(): void {
  if (activeStopper) {
    const fn = activeStopper;
    activeStopper = null;
    fn();
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
  currentPhase = "interrupted";
  currentEngine = null;
  notifyState();
}

/**
 * Main entry point for ALL voice generation across the entire app:
 * Profile previews, Chat live voice, Message read-aloud, Selection tooltips,
 * inline OCR playback, and Tableau synchronized narration.
 */
export function orchestrateVoiceSpeak(
  opts: OrchestrateVoiceOptions
): OrchestratedVoiceHandle {
  const prefs = loadAssistantVoicePrefs();
  const voice = opts.voiceId
    ? getAssistantVoiceById(opts.voiceId)
    : getActiveAssistantVoice();
  const lang = detectSpokenLanguage(opts.text, opts.language ?? prefs.language);
  const voiceStyle =
    opts.style || (lang === "en" ? voice.styleEn : voice.styleFr);
  const baseRate =
    typeof prefs.speakingRate === "number" &&
    Number.isFinite(prefs.speakingRate) &&
    prefs.speakingRate >= 0.8
      ? prefs.speakingRate
      : 0.98;
  const mult = typeof opts.rateMultiplier === "number" && Number.isFinite(opts.rateMultiplier) ? opts.rateMultiplier : 1;
  const playbackRate = Math.min(1.35, Math.max(0.8, baseRate * mult));
  const preferStream = opts.preferStream !== false;

  // Cancel any prior active voice playback cleanly so two voices never collide
  if (activeStopper) {
    const prevStop = activeStopper;
    activeStopper = null;
    prevStop();
  }

  const internalAbort = new AbortController();
  const onExternalAbort = () => internalAbort.abort();
  if (opts.signal) {
    if (opts.signal.aborted) {
      internalAbort.abort();
    } else {
      opts.signal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  let stopped = false;
  let paused = false;
  let activeEngine: VoiceEngineKind | null = null;
  let audioCtx: AudioContext | null = null;
  let nextPlayTime = 0;
  let leftoverByte: number | null = null;
  const scheduledSources = new Set<AudioBufferSourceNode>();
  let fallbackAudio: HTMLAudioElement | null = null;
  let fallbackUrl: string | null = null;
  let backupHandle: ReturnType<typeof playBrowserBackupSpeech> | null = null;
  let progressRaf = 0;

  const stopProgressLoop = () => {
    if (progressRaf) {
      window.cancelAnimationFrame(progressRaf);
      progressRaf = 0;
    }
  };

  /**
   * Maps a playback time ratio [0..1] onto exact character offsets weighted by
   * word length and punctuation pauses for ultra-accurate word cursor sync.
   */
  const estimateCharIndexAtRatio = (spokenText: string, ratio: number): number => {
    const clamped = Math.max(0, Math.min(1, ratio));
    const matches = Array.from(spokenText.matchAll(/\S+/g));
    if (matches.length === 0) return 0;
    const weights: number[] = [];
    let totalWeight = 0;
    for (const m of matches) {
      const w = m[0];
      const punctPause = /[.!?…]$/.test(w) ? 3.2 : /[,;:]$/.test(w) ? 1.5 : 0;
      const weight = Math.max(2, w.length) + punctPause;
      weights.push(weight);
      totalWeight += weight;
    }
    const target = clamped * totalWeight;
    let acc = 0;
    for (let i = 0; i < matches.length; i += 1) {
      acc += weights[i];
      if (acc >= target) {
        return matches[i].index ?? 0;
      }
    }
    return matches[matches.length - 1].index ?? 0;
  };

  const stop = () => {
    if (stopped) return;
    stopped = true;
    stopProgressLoop();
    try {
      internalAbort.abort();
    } catch {
      // ignore
    }
    for (const src of scheduledSources) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // ignore
      }
    }
    scheduledSources.clear();
    if (fallbackAudio) {
      try {
        fallbackAudio.pause();
        fallbackAudio.src = "";
      } catch {
        // ignore
      }
      fallbackAudio = null;
    }
    if (fallbackUrl) {
      try {
        URL.revokeObjectURL(fallbackUrl);
      } catch {
        // ignore
      }
      fallbackUrl = null;
    }
    if (audioCtx) {
      void audioCtx.close().catch(() => {});
      audioCtx = null;
    }
    if (backupHandle) {
      backupHandle.stop();
      backupHandle = null;
    }
    if (activeStopper === stop) activeStopper = null;
    if (currentPhase !== "idle") {
      currentPhase = "interrupted";
      currentEngine = null;
      notifyState();
    }
  };

  const pause = () => {
    if (stopped || paused) return;
    paused = true;
    if (audioCtx && audioCtx.state === "running") {
      void audioCtx.suspend().catch(() => {});
    }
    if (fallbackAudio) {
      try {
        fallbackAudio.pause();
      } catch {
        // ignore
      }
    }
    backupHandle?.pause();
    currentPhase = "paused";
    notifyState();
  };

  const resume = () => {
    if (stopped || !paused) return;
    paused = false;
    if (audioCtx && audioCtx.state === "suspended") {
      void audioCtx.resume().catch(() => {});
    }
    if (fallbackAudio) {
      void fallbackAudio.play().catch(() => {});
    }
    backupHandle?.resume();
    currentPhase = activeEngine === "browser-backup" ? "fallback_playing" : "playing";
    notifyState();
  };

  activeStopper = stop;

  const schedulePcmBase64 = (
    b64: string,
    sampleRate: number,
    onFirstChunk: () => void,
    pcmCollector?: Uint8Array[]
  ): number => {
    if (stopped || !b64) return 0;
    if (!audioCtx) {
      const AudioCtxCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtxCtor) return 0;
      audioCtx = new AudioCtxCtor({ sampleRate });
      nextPlayTime = audioCtx.currentTime + 0.025;
    }
    if (audioCtx.state === "suspended" && !paused) {
      void audioCtx.resume().catch(() => {});
    }

    const bin = atob(b64);
    const totalLen = bin.length + (leftoverByte !== null ? 1 : 0);
    const usableBytes = totalLen - (totalLen % 2);
    if (!usableBytes) {
      if (bin.length === 1) leftoverByte = bin.charCodeAt(0);
      return 0;
    }

    const rawBytes = new Uint8Array(usableBytes);
    let writeIdx = 0;
    let readIdx = 0;
    if (leftoverByte !== null) {
      rawBytes[writeIdx++] = leftoverByte;
      leftoverByte = null;
    }
    while (writeIdx < usableBytes && readIdx < bin.length) {
      rawBytes[writeIdx++] = bin.charCodeAt(readIdx++);
    }
    if (readIdx < bin.length) {
      leftoverByte = bin.charCodeAt(readIdx);
    }
    if (pcmCollector) {
      pcmCollector.push(rawBytes);
    }

    const sampleCount = usableBytes / 2;
    const buffer = audioCtx.createBuffer(1, sampleCount, sampleRate);
    const channel = buffer.getChannelData(0);
    const view = new DataView(rawBytes.buffer);
    for (let i = 0; i < sampleCount; i++) {
      channel[i] = view.getInt16(i * 2, true) / 32768;
    }

    const src = audioCtx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = playbackRate;

    if (
      typeof opts.spatialPan === "number" &&
      Math.abs(opts.spatialPan) > 0.05 &&
      typeof audioCtx.createStereoPanner === "function"
    ) {
      const panner = audioCtx.createStereoPanner();
      panner.pan.value = Math.max(-0.68, Math.min(0.68, opts.spatialPan));
      src.connect(panner);
      panner.connect(audioCtx.destination);
    } else {
      src.connect(audioCtx.destination);
    }

    const startAt = Math.max(audioCtx.currentTime + 0.01, nextPlayTime);
    const playedDur = buffer.duration / playbackRate;
    nextPlayTime = startAt + playedDur;
    scheduledSources.add(src);
    src.onended = () => {
      scheduledSources.delete(src);
    };
    src.start(startAt);
    onFirstChunk();
    return playedDur;
  };

  const tripCooldown = (retryAfterSec?: number) => {
    const secs = Math.max(45, Math.min(3600, Number(retryAfterSec) || 600));
    geminiCooldownUntil = Math.max(geminiCooldownUntil, Date.now() + secs * 1000);
  };

  const runBrowserBackup = async (reason: string, notifyUser: boolean) => {
    if (stopped || internalAbort.signal.aborted) return;
    activeEngine = "browser-backup";
    currentEngine = "browser-backup";
    currentVoiceId = voice.id;
    currentPhase = "fallback_playing";
    pushDiagnostic({
      phase: "fallback_playing",
      engine: "browser-backup",
      voiceId: voice.id,
      code: "BACKUP_ACTIVATED",
      message: `${reason} — Voix de secours ${voice.name} activée.`,
    });
    notifyState();
    opts.onFallback?.(reason, voice);

    if (notifyUser) {
      emitVoiceNotice(
        {
          kind: "fallback",
          title: `Voix classique d'origine active`,
          message: reason,
          voiceName: voice.name,
          engine: "browser-backup",
        },
        "tts-quota-fallback"
      );
    }

    backupHandle = playBrowserBackupSpeech({
      text: opts.text,
      voice,
      lang,
      speakingRate: playbackRate,
      signal: internalAbort.signal,
      onStart: () => opts.onStart?.("browser-backup"),
      onBoundary: (charIndex) => opts.onBoundary?.(charIndex),
    });
    await backupHandle.done;
    backupHandle = null;
  };

  const done = (async () => {
    try {
      // Phase 1: Validate & sanitize text
      currentPhase = "validating";
      currentVoiceId = voice.id;
      lastErrorMsg = null;
      notifyState();

      const validatedText = sanitizeTextForSpeech(opts.text, false);
      if (!validatedText) {
        const err = new Error("Aucun texte exploitable à lire à voix haute.");
        lastErrorMsg = err.message;
        currentPhase = "error";
        pushDiagnostic({
          phase: "error",
          voiceId: voice.id,
          code: "EMPTY_TEXT",
          message: err.message,
        });
        notifyState();
        emitVoiceNotice(
          {
            kind: "error",
            title: "Lecture vocale vide",
            message: "Le texte à énoncer est vide ou illisible.",
          },
          "tts-empty"
        );
        opts.onError?.(err);
        return;
      }

      if (stopped || internalAbort.signal.aborted) return;

      // Optional subtle spatial acoustic cue before speech starts
      if (opts.playSpatialCue && typeof opts.spatialPan === "number") {
        playSpatialFocusCue(opts.spatialPan);
      }

      // If caller requested the base standard voice directly OR HD TTS is in cooldown:
      // speak immediately with the original base voice (0ms latency!)
      if (opts.forceBaseVoice) {
        await runBrowserBackup(
          "Lecture assurée directement avec la voix standard de base.",
          false
        );
        if (!stopped) opts.onEnd?.();
        return;
      }

      const ttsLangCode = lang === "en" ? "en-US" : "fr-FR";
      const audioCacheKey = buildVoiceAudioCacheKey(
        voice.geminiVoice,
        ttsLangCode,
        validatedText
      );

      const playBlobAudioWithProgress = async (
        blob: Blob,
        engineKind: VoiceEngineKind
      ) => {
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audio.preload = "auto";
        audio.playbackRate = playbackRate;
        if (stopped || internalAbort.signal.aborted) {
          URL.revokeObjectURL(url);
          return;
        }
        fallbackAudio = audio;
        fallbackUrl = url;
        activeEngine = engineKind;
        currentEngine = engineKind;
        currentPhase = "playing";
        notifyState();

        const estWordCount = Math.max(1, validatedText.split(/\s+/).length);
        const fallbackDurSec = Math.max(1.2, estWordCount / (2.75 * playbackRate));
        let lastEmittedChar = -1;

        const syncAudioProgress = () => {
          if (stopped) return;
          if (!paused && !audio.paused) {
            const rawDur =
              Number.isFinite(audio.duration) && audio.duration > 0.2
                ? audio.duration
                : fallbackDurSec;
            const totalSec = rawDur / playbackRate;
            const currentSec = Math.min(totalSec, audio.currentTime / playbackRate);
            const ratio = Math.max(0, Math.min(1, audio.currentTime / Math.max(0.2, rawDur)));
            const charIndex = estimateCharIndexAtRatio(validatedText, ratio);
            opts.onProgress?.({ currentSec, totalSec, ratio, charIndex });
            if (charIndex !== lastEmittedChar) {
              lastEmittedChar = charIndex;
              opts.onBoundary?.(charIndex);
            }
          }
          if (!stopped) {
            progressRaf = window.requestAnimationFrame(syncAudioProgress);
          }
        };

        await new Promise<void>((resolve) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            stopProgressLoop();
            resolve();
          };
          audio.onplaying = () => {
            if (!progressRaf) {
              opts.onStart?.(engineKind);
              progressRaf = window.requestAnimationFrame(syncAudioProgress);
            }
          };
          audio.onended = finish;
          audio.onerror = finish;
          void audio.play().catch(finish);
        });
      };

      // Check persistent local audio cache FIRST (zero quota & 0ms startup, even if offline or during cooldown!)
      const cachedAudio = await getCachedVoiceAudio(audioCacheKey);
      if (cachedAudio && !stopped && !internalAbort.signal.aborted) {
        await playBlobAudioWithProgress(cachedAudio.blob, "gemini-unary");
        if (!stopped) opts.onEnd?.();
        return;
      }

      if (isGeminiTtsInCooldown()) {
        await runBrowserBackup(
          "Voix HD indisponible : bascule immédiate sur la voix classique d'origine.",
          true
        );
        if (!stopped) opts.onEnd?.();
        return;
      }

      // Phase 2: Try Gemini HD Streaming TTS (if preferred)
      currentPhase = "synthesizing";
      notifyState();

      let geminiSucceeded = false;
      let fallbackReason = "";
      let shouldSkipUnary = false;

      if (preferStream) {
        try {
          const streamRes = await apiFetch("/api/tts-stream", {
            method: "POST",
            signal: internalAbort.signal,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              text: validatedText.slice(0, 2200),
              voice: voice.geminiVoice,
              language: ttsLangCode,
              style: voiceStyle,
            }),
          });

          if (!streamRes.ok || !streamRes.body) {
            let errBody: { error?: string; code?: string; retryAfterSec?: number; rateLimited?: boolean } = {};
            try {
              errBody = (await streamRes.json()) as typeof errBody;
            } catch {
              // ignore non-json error body
            }
            if (
              streamRes.status === 429 ||
              streamRes.status === 503 ||
              errBody.rateLimited ||
              errBody.code === "TTS_QUOTA_EXCEEDED"
            ) {
              tripCooldown(errBody.retryAfterSec ?? 25);
              shouldSkipUnary = true;
              fallbackReason =
                "Voix HD momentanément limitée : lecture fluide avec la voix classique d'origine.";
            }
            throw new Error(errBody.error || `Stream TTS HTTP ${streamRes.status}`);
          }

          const reader = streamRes.body.getReader();
          const decoder = new TextDecoder();
          let sseBuffer = "";
          let sampleRate = 24000;
          let receivedAnyChunk = false;
          let firstNotified = false;
          let streamStartCtxTime = 0;
          let streamCompleted = false;
          const pcmCollector: Uint8Array[] = [];
          const estWords = Math.max(1, validatedText.split(/\s+/).length);
          const baselineTotalSec = Math.max(1.2, estWords / (2.75 * playbackRate));
          let lastEmittedStreamChar = -1;

          const syncStreamProgress = () => {
            if (stopped) return;
            const ctx = audioCtx as AudioContext | null;
            if (ctx && !paused && firstNotified) {
              const elapsedSec = Math.max(0, ctx.currentTime - streamStartCtxTime);
              const queuedDur = Math.max(0, nextPlayTime - streamStartCtxTime);
              const totalSec = streamCompleted
                ? Math.max(0.5, queuedDur)
                : Math.max(queuedDur, baselineTotalSec);
              const ratio = Math.max(0, Math.min(1, elapsedSec / Math.max(0.4, totalSec)));
              const charIndex = estimateCharIndexAtRatio(validatedText, ratio);
              opts.onProgress?.({
                currentSec: Math.min(totalSec, elapsedSec),
                totalSec,
                ratio,
                charIndex,
              });
              if (charIndex !== lastEmittedStreamChar) {
                lastEmittedStreamChar = charIndex;
                opts.onBoundary?.(charIndex);
              }
            }
            if (!stopped) {
              progressRaf = window.requestAnimationFrame(syncStreamProgress);
            }
          };

          while (!stopped) {
            const { value, done: readerDone } = await reader.read();
            if (readerDone) break;
            sseBuffer += decoder.decode(value, { stream: true });
            const events = sseBuffer.split("\n\n");
            sseBuffer = events.pop() ?? "";
            for (const block of events) {
              for (const line of block.split("\n")) {
                if (!line.startsWith("data:")) continue;
                const rawJson = line.slice(5).trim();
                if (!rawJson || rawJson === "[DONE]") continue;
                const payload = JSON.parse(rawJson) as {
                  type?: string;
                  data?: string;
                  sampleRate?: number;
                  code?: string;
                  message?: string;
                  error?: string;
                  retryAfterSec?: number;
                };
                if (payload.type === "fallback" || payload.type === "error") {
                  if (payload.code === "TTS_QUOTA_EXCEEDED") {
                    tripCooldown(payload.retryAfterSec);
                    shouldSkipUnary = true;
                    fallbackReason =
                      "Quota journalier de la voix HD atteint : lecture fluide en voix de secours.";
                  }
                  throw new Error(payload.message || payload.error || "TTS fallback requested");
                }
                if (payload.sampleRate && Number.isFinite(payload.sampleRate)) {
                  sampleRate = payload.sampleRate;
                }
                if (payload.type === "audio" && payload.data) {
                  receivedAnyChunk = true;
                  activeEngine = "gemini-stream";
                  currentEngine = "gemini-stream";
                  schedulePcmBase64(
                    payload.data,
                    sampleRate,
                    () => {
                      if (!firstNotified) {
                        firstNotified = true;
                        streamStartCtxTime = audioCtx ? audioCtx.currentTime : 0;
                        currentPhase = "playing";
                        notifyState();
                        opts.onStart?.("gemini-stream");
                        progressRaf = window.requestAnimationFrame(syncStreamProgress);
                      }
                    },
                    pcmCollector
                  );
                }
              }
            }
          }

          streamCompleted = true;
          if (pcmCollector.length > 0 && !stopped) {
            const wavBlob = encodePcm16ToWav(pcmCollector, sampleRate);
            void setCachedVoiceAudio({
              key: audioCacheKey,
              blob: wavBlob,
              mimeType: "audio/wav",
            });
          }

          if (receivedAnyChunk && !stopped) {
            geminiSucceeded = true;
            while (!stopped) {
              if (paused) {
                await new Promise((r) => window.setTimeout(r, 80));
                continue;
              }
              const ctx = audioCtx as AudioContext | null;
              if (!ctx || nextPlayTime <= ctx.currentTime + 0.03) break;
              await new Promise((r) => window.setTimeout(r, 40));
            }
            stopProgressLoop();
          } else if (!stopped) {
            stopProgressLoop();
            throw new Error("Aucun bloc audio reçu en streaming.");
          }
        } catch (streamErr) {
          stopProgressLoop();
          if (stopped || (streamErr as Error)?.name === "AbortError") return;
          shouldSkipUnary = true;
          pushDiagnostic({
            phase: "synthesizing",
            engine: "gemini-stream",
            voiceId: voice.id,
            code: "STREAM_FALLBACK",
            message: streamErr instanceof Error ? streamErr.message : String(streamErr),
          });
        }
      }

      // Phase 3: Try Gemini Unary WAV TTS (skipped immediately if quota already tripped)
      if (!geminiSucceeded && !shouldSkipUnary && !stopped && !internalAbort.signal.aborted) {
        try {
          const unaryRes = await apiFetch("/api/tts", {
            method: "POST",
            signal: internalAbort.signal,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              text: validatedText.slice(0, 2600),
              voice: voice.geminiVoice,
              language: ttsLangCode,
              style: voiceStyle,
              title: opts.title || `assistant-${voice.id}`,
            }),
          });
          const data = (await unaryRes.json()) as {
            audioBase64?: string;
            mimeType?: string;
            error?: string;
            code?: string;
            retryAfterSec?: number;
          };
          if (!unaryRes.ok || !data.audioBase64) {
            if (unaryRes.status === 429 || data.code === "TTS_QUOTA_EXCEEDED") {
              tripCooldown(data.retryAfterSec);
              fallbackReason =
                "Quota de la voix HD atteint : lecture fluide avec la voix classique d'origine.";
            }
            throw new Error(data.error || `TTS HTTP ${unaryRes.status}`);
          }

          const binary = atob(String(data.audioBase64));
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
          }
          const mimeType = data.mimeType || "audio/wav";
          const blob = new Blob([bytes], { type: mimeType });
          void setCachedVoiceAudio({
            key: audioCacheKey,
            blob,
            mimeType,
          });
          geminiSucceeded = true;
          await playBlobAudioWithProgress(blob, "gemini-unary");
        } catch (unaryErr) {
          stopProgressLoop();
          if (stopped || (unaryErr as Error)?.name === "AbortError") return;
          pushDiagnostic({
            phase: "synthesizing",
            engine: "gemini-unary",
            voiceId: voice.id,
            code: "UNARY_FALLBACK",
            message: unaryErr instanceof Error ? unaryErr.message : String(unaryErr),
          });
        }
      }

      // Phase 4: Instant persona-tuned original classic browser SpeechSynthesis backup
      if (!geminiSucceeded && !stopped && !internalAbort.signal.aborted) {
        await runBrowserBackup(
          fallbackReason ||
            "Synthèse vocale HD indisponible : bascule automatique sur la voix classique d'origine.",
          true
        );
      }

      if (!stopped) {
        opts.onEnd?.();
      }
    } catch (finalErr) {
      if (stopped || (finalErr as Error)?.name === "AbortError") return;
      const errObj =
        finalErr instanceof Error
          ? finalErr
          : new Error("La synthèse vocale est temporairement indisponible.");
      lastErrorMsg = errObj.message;
      currentPhase = "error";
      pushDiagnostic({
        phase: "error",
        voiceId: voice.id,
        code: "ORCHESTRATOR_ERROR",
        message: errObj.message,
      });
      notifyState();
      emitVoiceNotice(
        {
          kind: "error",
          title: "Synthèse vocale perturbée",
          message: "L'explication écrite reste pleinement disponible.",
        },
        "tts-hard-error"
      );
      opts.onError?.(errObj);
    } finally {
      if (opts.signal) {
        opts.signal.removeEventListener("abort", onExternalAbort);
      }
      if (fallbackUrl) {
        URL.revokeObjectURL(fallbackUrl);
        fallbackUrl = null;
      }
      if (audioCtx) {
        void audioCtx.close().catch(() => {});
        audioCtx = null;
      }
      if (activeStopper === stop) activeStopper = null;
      if (!stopped) {
        currentPhase = "idle";
        currentEngine = null;
        notifyState();
      }
    }
  })();

  return {
    done,
    stop,
    pause,
    resume,
    getEngine: () => activeEngine,
  };
}
