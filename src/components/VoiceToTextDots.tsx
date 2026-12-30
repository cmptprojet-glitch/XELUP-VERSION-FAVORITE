"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { renderSafeKatexHtml } from "../lib/scienceLibraries";
import { formatStackedFractionsOffline } from "../lib/offlineDocFormatter";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  X,
} from "lucide-react";

export interface VoiceToTextDotsProps {
  /** Text currently being explained / tracked word-by-word */
  text: string;
  /** Optional sender / header title above the card */
  title?: string;
  /** Subtle subtitle after the title (e.g. "Voix HD", "Étape 2 / 5") */
  meta?: string;
  /** Optional chip below the transcript (omitted when undefined/empty) */
  chipLabel?: string;
  /** True when audio is actively playing */
  isPlaying: boolean;
  /** True while preparing audio / narration */
  isLoading?: boolean;
  /** Optional error message */
  error?: string | null;
  /** Controlled active token index (0-based) */
  currentWordIdx: number;
  /** Optional clock display override; otherwise computed from tokens / speed */
  currentSec?: number;
  totalSec?: number;
  /** Speed label (e.g. "1.25×") and click handler to cycle speeds */
  speedLabel?: string;
  onCycleSpeed?: () => void;
  /** Playback controls */
  onTogglePlayPause: () => void;
  onStepBack: () => void;
  onStepForward: () => void;
  canStepBack?: boolean;
  canStepForward?: boolean;
  onRestart?: () => void;
  onClose?: () => void;
  /** Jump directly to a specific word or percentage ratio (0..1) */
  onSeekWord?: (wordIdx: number) => void;
  onSeekRatio?: (ratio: number) => void;
  /** Controlled transcript expansion toggle */
  defaultExpanded?: boolean;
  /** Optional theme flag matching the app's pure black / light mode */
  isLight?: boolean;
  /** Optional custom accent override (defaults to signature Voice-to-Text coral #F2542D) */
  accentHex?: string;
  /** Optional className for container positioning */
  className?: string;
}

export interface SpeechToken {
  raw: string;
  isMath: boolean;
  displayMode: boolean;
  latex?: string;
  startChar: number;
}

const BARS = 32;
const CORAL = "#F2542D";
const CORAL_INK_LIGHT = "#C23E1C";
const CORAL_INK_DARK = "#FF8E72";

/**
 * Tokenizes prose while keeping inline math (`$...$`, `\(...\)`, `\[...\]`, `$$...$$`)
 * intact as atomic KaTeX tokens so formulas are always formatted cleanly and never
 * split mid-expression during karaoke word tracking.
 */
export function tokenizeSpeechText(input: string): SpeechToken[] {
  const tokens: SpeechToken[] = [];
  if (!input) return tokens;
  const mathRegex = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$([^$\n]+?)\$/g;
  let lastIndex = 0;

  const pushPlainWords = (chunk: string, baseChar: number) => {
    const wordRegex = /\S+/g;
    let m: RegExpExecArray | null;
    while ((m = wordRegex.exec(chunk)) !== null) {
      tokens.push({
        raw: m[0],
        isMath: false,
        displayMode: false,
        startChar: baseChar + m.index,
      });
    }
  };

  let match: RegExpExecArray | null;
  while ((match = mathRegex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      pushPlainWords(input.slice(lastIndex, match.index), lastIndex);
    }
    const latex = (match[1] ?? match[2] ?? match[3] ?? match[4] ?? "").trim();
    if (latex) {
      tokens.push({
        raw: match[0],
        isMath: true,
        displayMode: false,
        latex,
        startChar: match.index,
      });
    }
    lastIndex = mathRegex.lastIndex;
  }
  if (lastIndex < input.length) {
    pushPlainWords(input.slice(lastIndex), lastIndex);
  }
  return tokens;
}

function renderInlineMath(latex: string): string {
  try {
    return renderSafeKatexHtml(latex, false);
  } catch {
    return latex;
  }
}

function buildSeededBarHeights(seedInput: string): number[] {
  let seed = 9;
  for (let i = 0; i < seedInput.length; i += 1) {
    seed = (seed * 31 + seedInput.charCodeAt(i)) % 2147483647;
  }
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  return Array.from({ length: BARS }, (_, i) => {
    const envelope = 0.45 + 0.55 * Math.sin((Math.PI * (i + 0.5)) / BARS);
    return Math.max(6, Math.round(((8 + random() * 30) * envelope) / 2) * 2);
  });
}

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const s = Math.floor(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export const VoiceToTextDots: React.FC<VoiceToTextDotsProps> = ({
  text,
  title = "Explication orale",
  meta,
  chipLabel,
  isPlaying,
  isLoading = false,
  error = null,
  currentWordIdx,
  currentSec,
  totalSec,
  speedLabel,
  onCycleSpeed,
  onTogglePlayPause,
  onStepBack,
  onStepForward,
  canStepBack = true,
  canStepForward = true,
  onRestart,
  onClose,
  onSeekWord,
  onSeekRatio,
  defaultExpanded = true,
  isLight = false,
  accentHex = CORAL,
  className = "",
}) => {
  const reduced = useReducedMotion();
  const [showTranscript, setShowTranscript] = useState(defaultExpanded);
  const [waveTick, setWaveTick] = useState(0);

  const formattedText = useMemo(
    () => formatStackedFractionsOffline(text.trim()),
    [text]
  );
  const tokens = useMemo(() => tokenizeSpeechText(formattedText), [formattedText]);
  const mathHtmlByIndex = useMemo(() => {
    const map = new Map<number, string>();
    tokens.forEach((tok, idx) => {
      if (tok.isMath && tok.latex) {
        map.set(idx, renderInlineMath(tok.latex));
      }
    });
    return map;
  }, [tokens]);

  const barHeights = useMemo(
    () => buildSeededBarHeights(text || "voice-to-text-dots"),
    [text]
  );

  const safeIdx = Math.max(0, Math.min(Math.max(0, tokens.length - 1), currentWordIdx));
  const progress =
    tokens.length > 1
      ? Math.max(0, Math.min(1, safeIdx / (tokens.length - 1)))
      : isPlaying
        ? 0.5
        : 0;

  const computedTotal = totalSec ?? (tokens.length > 0 ? Math.max(1, tokens.length / 3.4) : 0);
  const computedCurrent = currentSec ?? progress * computedTotal;

  // Smooth wave bounce tick while playing in collapsed waveform mode
  useEffect(() => {
    if (!isPlaying || reduced || showTranscript) return;
    let raf = 0;
    const loop = (now: number) => {
      setWaveTick(now / 1000);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, reduced, showTranscript]);

  // Karaoke highlight pill tracking & strict 2-line progressive downward scroll
  const transcriptRef = useRef<HTMLDivElement>(null);
  const wordRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [pillRect, setPillRect] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);

  useEffect(() => {
    if (!showTranscript || tokens.length === 0) {
      setPillRect(null);
      return;
    }
    const container = transcriptRef.current;
    const syncPill = () => {
      const btn = wordRefs.current[safeIdx];
      if (!container || !btn) {
        setPillRect(null);
        return;
      }
      setPillRect({
        left: btn.offsetLeft - 5,
        top: btn.offsetTop - 1,
        width: btn.offsetWidth + 10,
        height: btn.offsetHeight + 2,
      });

      const lineH = Math.max(28, btn.offsetHeight + 2);
      const maxScrollTop = Math.max(0, container.scrollHeight - container.clientHeight);
      const desiredTop = Math.min(maxScrollTop, Math.max(0, btn.offsetTop - lineH * 0.15));
      if (
        btn.offsetTop < container.scrollTop ||
        btn.offsetTop + btn.offsetHeight > container.scrollTop + container.clientHeight - 2
      ) {
        container.scrollTo({
          top: desiredTop,
          behavior: reduced ? "auto" : "smooth",
        });
      }
    };

    syncPill();
    let ro: ResizeObserver | null = null;
    if (container && typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => syncPill());
      ro.observe(container);
    }
    return () => {
      ro?.disconnect();
    };
  }, [safeIdx, showTranscript, tokens.length, tokens, reduced]);

  const handleTrackClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    if (onSeekRatio) {
      onSeekRatio(ratio);
    } else if (onSeekWord && tokens.length > 0) {
      onSeekWord(Math.min(tokens.length - 1, Math.floor(ratio * tokens.length)));
    }
  };

  // Quantized dot-track filled width (snaps to 12px pitch like the Voice-to-Text Dots spec)
  const litColumns = Math.max(0, Math.min(BARS, Math.round(progress * BARS)));
  const activeColor = accentHex || CORAL;
  const currentWordColor = isLight ? CORAL_INK_LIGHT : CORAL_INK_DARK;
  const pillBg = isLight ? "#FFF0EB" : "rgba(242, 84, 45, 0.2)";
  const unlitDotColor = isLight ? "#E4E4E8" : "rgba(255, 255, 255, 0.14)";
  const unplayedBarColor = isLight ? "rgb(200, 200, 205)" : "rgba(255, 255, 255, 0.22)";

  return (
    <div className={`w-full max-w-[720px] ${className}`}>
      {/* Meta line above the card matching Voice to Text (Dots) */}
      <div
        className={`mb-1.5 flex items-center justify-between px-1.5 text-[12.5px] leading-5 ${
          isLight ? "text-[#8E8E93]" : "text-white/55"
        }`}
      >
        <div className="flex min-w-0 items-center gap-1 truncate">
          <span
            className={`font-medium ${
              isLight ? "text-[#111111]" : "text-white"
            }`}
          >
            {title}
          </span>
          {meta && <span className="truncate"> · {meta}</span>}
        </div>
        {speedLabel && onCycleSpeed && (
          <button
            type="button"
            onClick={onCycleSpeed}
            title="Changer la vitesse de lecture"
            className={`shrink-0 cursor-pointer rounded-full border px-2 py-0.5 text-[11px] font-medium tabular-nums transition-colors ${
              isLight
                ? "border-black/10 bg-white text-[#111111] hover:bg-[#F3F3F4]"
                : "border-white/15 bg-black text-white/85 hover:border-white/35"
            }`}
          >
            {speedLabel}
          </button>
        )}
      </div>

      {/* Main flat card — pure white in light mode, pure #000000 black in dark mode */}
      <motion.div
        layout
        transition={reduced ? { duration: 0 } : { duration: 0.28, ease: [0.65, 0, 0.35, 1] }}
        className="relative overflow-hidden rounded-[20px] px-4 py-3 sm:px-5 sm:py-3.5"
        style={{
          backgroundColor: isLight ? "#FFFFFF" : "#000000",
          boxShadow: isLight
            ? "0 1px 2px rgba(20, 20, 30, 0.04), 0 12px 32px -18px rgba(20, 20, 30, 0.14)"
            : "0 20px 44px -18px rgba(0, 0, 0, 0.95)",
          border: isLight ? "1px solid rgba(17, 17, 17, 0.08)" : "1px solid rgba(255, 255, 255, 0.15)",
        }}
      >
        {error ? (
          <div className="flex items-center justify-between gap-3 py-1 text-[13px] text-rose-500">
            <span>{error}</span>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer"
                className="cursor-pointer rounded-full p-1 opacity-70 hover:opacity-100"
              >
                <X className="size-4" />
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Control row: [ < ] [ Play/Pause ] [ > ] | Dots Track / Waveform | Time | Tt | Restart | Close */}
            <div className="flex items-center gap-2 sm:gap-2.5">
              {/* Centered Play/Pause between Back and Forward arrows */}
              <div
                className="flex shrink-0 items-center gap-1.5"
                role="group"
                aria-label="Contrôles de lecture"
              >
                <button
                  type="button"
                  disabled={!canStepBack || isLoading}
                  onClick={onStepBack}
                  aria-label="Revenir en arrière dans le texte"
                  title="Précédent"
                  className={`flex size-8 cursor-pointer items-center justify-center rounded-full border transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-30 ${
                    isLight
                      ? "border-black/10 bg-[#F3F3F4] text-[#111111] hover:bg-black/10"
                      : "border-white/20 bg-black text-white/90 hover:border-white/45 hover:text-white"
                  }`}
                >
                  <ChevronLeft className="size-4" />
                </button>

                <button
                  type="button"
                  disabled={isLoading}
                  onClick={onTogglePlayPause}
                  aria-label={isPlaying ? "Mettre en pause" : "Lire"}
                  className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-[14px] transition-transform hover:scale-[1.03] active:scale-[0.94] disabled:cursor-wait disabled:opacity-70 sm:size-11 sm:rounded-[15px]"
                  style={{
                    backgroundColor: isLight ? "#111111" : "#FFFFFF",
                    color: isLight ? "#FFFFFF" : "#000000",
                  }}
                >
                  {isLoading ? (
                    <Loader2 className="size-4 animate-spin sm:size-[18px]" />
                  ) : isPlaying ? (
                    <Pause className="size-4 fill-current sm:size-[18px]" />
                  ) : (
                    <Play className="size-4 translate-x-[1px] fill-current sm:size-[18px]" />
                  )}
                </button>

                <button
                  type="button"
                  disabled={!canStepForward || isLoading}
                  onClick={onStepForward}
                  aria-label="Avancer dans le texte"
                  title="Suivant"
                  className={`flex size-8 cursor-pointer items-center justify-center rounded-full border transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-30 ${
                    isLight
                      ? "border-black/10 bg-[#F3F3F4] text-[#111111] hover:bg-black/10"
                      : "border-white/20 bg-black text-white/90 hover:border-white/45 hover:text-white"
                  }`}
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>

              {/* Dots Waveform (collapsed) OR 32×5 Dots Progress Track (expanded) */}
              <div
                role="slider"
                aria-label="Position de lecture"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progress * 100)}
                tabIndex={0}
                onClick={handleTrackClick}
                className="relative flex h-10 min-w-0 flex-1 cursor-pointer items-center select-none"
              >
                {showTranscript ? (
                  <div className="relative h-10 w-full overflow-hidden">
                    <div
                      aria-hidden="true"
                      className="absolute inset-0"
                      style={{
                        background: `radial-gradient(circle at center, ${unlitDotColor} 1.6px, transparent 2.1px) 0 0 / 12px 8px`,
                      }}
                    />
                    <div
                      aria-hidden="true"
                      className="absolute top-[17px] left-0 h-[6px] transition-[width] duration-150"
                      style={{
                        width: `${(litColumns / BARS) * 100}%`,
                        background: `radial-gradient(circle at center, ${activeColor} 2.75px, transparent 3.15px) 0 0 / 12px 6px repeat-x`,
                      }}
                    >
                      <span
                        className="absolute top-[-2px] right-[-5px] size-[10px] rounded-full"
                        style={{
                          backgroundColor: isLight ? "#111111" : "#FFFFFF",
                          boxShadow: isLight
                            ? "0 0 0 2.5px #FFFFFF, 0 0 0 4px rgba(17, 17, 17, 0.22)"
                            : "0 0 0 2.5px #000000, 0 0 0 4px rgba(242, 84, 45, 0.45)",
                        }}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="flex h-10 w-full items-center justify-between gap-[2px] px-0.5">
                    {barHeights.map((baseH, i) => {
                      const barPos = i / Math.max(1, BARS - 1);
                      const played = barPos <= progress;
                      const dist = Math.abs(barPos - progress);
                      const bounce =
                        isPlaying && !reduced && dist < 0.14
                          ? 1 +
                            0.28 *
                              Math.exp(-Math.pow(dist / 0.06, 2)) *
                              Math.sin(waveTick * 18 + i * 1.7)
                          : 1;
                      const h = Math.max(6, Math.min(38, baseH * bounce));
                      return (
                        <span
                          key={i}
                          className="shrink-0 transition-colors duration-150"
                          style={{
                            width: "6px",
                            height: `${h}px`,
                            backgroundColor: played ? activeColor : unplayedBarColor,
                            WebkitMask:
                              "radial-gradient(circle at center, #000 2.75px, transparent 3.05px) center / 8px 7px space",
                            mask:
                              "radial-gradient(circle at center, #000 2.75px, transparent 3.05px) center / 8px 7px space",
                          }}
                        />
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Tabular time readout */}
              <span
                className={`hidden shrink-0 text-[12.5px] tabular-nums sm:inline ${
                  isLight ? "text-[#8E8E93]" : "text-white/55"
                }`}
              >
                {formatClock(computedCurrent)} / {formatClock(computedTotal)}
              </span>

              {/* Tt morph toggle button */}
              <button
                type="button"
                onClick={() => setShowTranscript((prev) => !prev)}
                aria-pressed={showTranscript}
                aria-label={showTranscript ? "Masquer la transcription" : "Afficher la transcription"}
                title="Transcription en direct"
                className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-all active:scale-95 sm:size-9"
                style={{
                  backgroundColor: showTranscript
                    ? isLight
                      ? "#111111"
                      : "#FFFFFF"
                    : isLight
                      ? "#F3F3F4"
                      : "#000000",
                  borderColor: showTranscript
                    ? "transparent"
                    : isLight
                      ? "rgba(17,17,17,0.08)"
                      : "rgba(255,255,255,0.22)",
                  color: showTranscript
                    ? isLight
                      ? "#FFFFFF"
                      : "#000000"
                    : isLight
                      ? "#111111"
                      : "#FFFFFF",
                }}
              >
                <svg
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="size-[17px]"
                  aria-hidden="true"
                >
                  <path d="M3 5h9M7.5 5v11M12 10h5M14.5 10v6" />
                </svg>
              </button>

              {onRestart && (
                <button
                  type="button"
                  onClick={onRestart}
                  aria-label="Recommencer"
                  title="Recommencer"
                  className={`hidden size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors sm:flex ${
                    isLight
                      ? "border-black/10 text-[#111111]/70 hover:bg-[#F3F3F4] hover:text-[#111111]"
                      : "border-white/20 text-white/75 hover:border-white/40 hover:text-white"
                  }`}
                >
                  <RotateCcw className="size-3.5" />
                </button>
              )}

              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Fermer"
                  title="Fermer"
                  className={`flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors ${
                    isLight
                      ? "text-[#8E8E93] hover:bg-[#F3F3F4] hover:text-[#111111]"
                      : "text-white/65 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <X className="size-4" />
                </button>
              )}
            </div>

            {/* Strictly 2-line progressive karaoke transcript with formatted KaTeX math */}
            <AnimatePresence initial={false}>
              {showTranscript && (
                <motion.div
                  key="dots-transcript"
                  initial={reduced ? { opacity: 1 } : { opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                  transition={{ duration: 0.24, ease: [0.65, 0, 0.35, 1] }}
                  className="overflow-hidden"
                >
                  <div
                    ref={transcriptRef}
                    className="no-scrollbar science-prose-compact relative mt-2.5 h-[62px] max-h-[62px] overflow-y-auto px-1 py-0.5 text-[16.5px] leading-[30px] tracking-[-0.012em] sm:text-[17.5px]"
                  >
                    {pillRect && (
                      <motion.span
                        aria-hidden="true"
                        animate={{
                          left: pillRect.left,
                          top: pillRect.top,
                          width: pillRect.width,
                          height: pillRect.height,
                        }}
                        transition={
                          reduced
                            ? { duration: 0 }
                            : { type: "spring", stiffness: 520, damping: 38 }
                        }
                        className="pointer-events-none absolute rounded-full"
                        style={{ backgroundColor: pillBg }}
                      />
                    )}
                    <div className="relative flex flex-wrap items-baseline gap-x-[5px] gap-y-0">
                      {tokens.length === 0 ? (
                        <span
                          className={`text-[14px] ${
                            isLight ? "text-[#8E8E93]" : "text-white/50"
                          }`}
                        >
                          {isLoading ? "Préparation de l'explication orale…" : "Aucun texte à afficher."}
                        </span>
                      ) : (
                        tokens.map((tok, idx) => {
                          const isCurrent = idx === safeIdx;
                          const isSpoken = idx < safeIdx;
                          const mathHtml = tok.isMath ? mathHtmlByIndex.get(idx) : undefined;
                          return (
                            <button
                              key={`${idx}-${tok.raw}`}
                              ref={(el) => {
                                wordRefs.current[idx] = el;
                              }}
                              type="button"
                              onClick={() => onSeekWord?.(idx)}
                              className={`rounded-full text-left leading-[30px] transition-colors duration-150 ${
                                onSeekWord ? "cursor-pointer" : "cursor-default"
                              } ${tok.isMath ? "inline px-0.5 align-baseline" : ""}`}
                              style={{
                                color: isCurrent
                                  ? currentWordColor
                                  : isSpoken
                                    ? isLight
                                      ? "#111111"
                                      : "#FFFFFF"
                                    : isLight
                                      ? "rgb(173, 173, 178)"
                                      : "rgba(255, 255, 255, 0.36)",
                                fontWeight: isCurrent ? 500 : 400,
                              }}
                            >
                              {mathHtml ? (
                                <span
                                  className="katex-inline-wrap align-baseline"
                                  dangerouslySetInnerHTML={{ __html: mathHtml }}
                                />
                              ) : (
                                tok.raw
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {chipLabel && chipLabel.trim().length > 0 && (
                    <div className="mt-2 flex items-center justify-between gap-2 px-0.5">
                      <span
                        className="inline-flex h-6 items-center rounded-full px-2.5 text-[11.5px] font-normal whitespace-nowrap"
                        style={{
                          backgroundColor: isLight ? "#EFEFF1" : "rgba(255,255,255,0.08)",
                          color: isLight ? "#77777C" : "rgba(255,255,255,0.68)",
                        }}
                      >
                        {chipLabel}
                      </span>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </>
        )}
      </motion.div>
    </div>
  );
};

export default VoiceToTextDots;
