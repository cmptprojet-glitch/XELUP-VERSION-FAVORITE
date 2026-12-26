"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { createPortal } from "react-dom";
import {
  orchestrateVoiceSpeak,
  sanitizeTextForSpeech,
  unlockBaseSpeechSynthesis,
  type OrchestratedVoiceHandle,
} from "../lib/voiceOrchestrator";
import { VoiceToTextDots } from "./VoiceToTextDots";

export interface VoiceExplanationPlayerProps {
  open: boolean;
  title?: string;
  text: string;
  accentRgb: string;
  isLight?: boolean;
  onClose: () => void;
}

const SPEED_OPTIONS = [1, 1.25, 1.5] as const;

export const VoiceExplanationPlayer: React.FC<VoiceExplanationPlayerProps> = ({
  open,
  title = "Explication orale",
  text,
  accentRgb: _accentRgb,
  isLight = false,
  onClose,
}) => {
  const reduced = useReducedMotion();
  const cleanText = useMemo(() => sanitizeTextForSpeech(text, true), [text]);
  const words = useMemo(
    () => (cleanText ? cleanText.split(/\s+/).filter(Boolean) : []),
    [cleanText]
  );

  const wordStarts = useMemo(() => {
    const starts: number[] = [];
    let cursor = 0;
    for (const w of words) {
      starts.push(cursor);
      cursor += w.length + 1;
    }
    return starts;
  }, [words]);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentWordIdx, setCurrentWordIdx] = useState(0);
  const [speedIdx, setSpeedIdx] = useState(1); // default 1.25×
  const [engineLabel, setEngineLabel] = useState("Lecture fluide");

  const speedMult = SPEED_OPTIONS[speedIdx];
  const baseWordsPerSec = 3.25 * speedMult;
  const totalSec = words.length > 0 ? Math.max(1, words.length / baseWordsPerSec) : 0;
  const currentSec = words.length > 0 ? (currentWordIdx / words.length) * totalSec : 0;

  const handleRef = useRef<OrchestratedVoiceHandle | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const boundarySeenRef = useRef(false);

  const stopSpeech = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (handleRef.current) {
      handleRef.current.stop();
      handleRef.current = null;
    }
  }, []);

  const startFromWord = useCallback(
    (wordIndex: number, rateOverride?: number) => {
      stopSpeech();
      if (!words.length) return;
      unlockBaseSpeechSynthesis();

      const clampedIdx = Math.max(0, Math.min(words.length - 1, wordIndex));
      boundarySeenRef.current = false;
      setCurrentWordIdx(clampedIdx);

      const sliceText = words.slice(clampedIdx).join(" ");
      if (!sliceText) return;

      const controller = new AbortController();
      abortRef.current = controller;
      setIsPlaying(true);

      const effectiveRate = rateOverride ?? speedMult;
      const handle = orchestrateVoiceSpeak({
        text: sliceText.slice(0, 2600),
        signal: controller.signal,
        rateMultiplier: effectiveRate,
        title: `voice-player-${clampedIdx}`,
        onStart: (eng) => {
          if (controller.signal.aborted) return;
          setIsPlaying(true);
          setEngineLabel(eng === "browser-backup" ? "Voix rapide" : "Voix HD");
        },
        onBoundary: (charIndex) => {
          if (controller.signal.aborted) return;
          boundarySeenRef.current = true;
          const baseChar = wordStarts[clampedIdx] ?? 0;
          const absChar = baseChar + charIndex;
          let found = clampedIdx;
          for (let i = clampedIdx; i < wordStarts.length; i += 1) {
            if (wordStarts[i] <= absChar) found = i;
            else break;
          }
          setCurrentWordIdx(found);
        },
        onEnd: () => {
          if (controller.signal.aborted) return;
          setIsPlaying(false);
          setCurrentWordIdx(Math.max(0, words.length - 1));
        },
        onError: () => {
          if (controller.signal.aborted) return;
          setIsPlaying(false);
        },
      });
      handleRef.current = handle;
    },
    [speedMult, stopSpeech, wordStarts, words]
  );

  useEffect(() => {
    if (!open) {
      stopSpeech();
      setIsPlaying(false);
      return;
    }
    if (words.length > 0) {
      startFromWord(0);
    }
    return () => {
      stopSpeech();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, cleanText]);

  // Smooth RAF tracker fallback when HD streaming doesn't emit per-word onBoundary events
  useEffect(() => {
    if (!open || !isPlaying || words.length === 0) return;
    let raf = 0;
    let lastMs = performance.now();
    let floatWord = currentWordIdx;

    const tick = (nowMs: number) => {
      const dt = Math.min(0.1, (nowMs - lastMs) / 1000);
      lastMs = nowMs;
      if (!boundarySeenRef.current) {
        floatWord = Math.min(words.length - 1, floatWord + dt * baseWordsPerSec);
        const rounded = Math.floor(floatWord);
        if (rounded !== currentWordIdx) {
          setCurrentWordIdx(rounded);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isPlaying, baseWordsPerSec, words.length]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        stopSpeech();
        onClose();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        startFromWord(currentWordIdx - 6);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        startFromWord(currentWordIdx + 6);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, currentWordIdx, onClose, startFromWord, stopSpeech]);

  if (!open || typeof document === "undefined") return null;

  const togglePlayPause = () => {
    if (isPlaying) {
      if (handleRef.current) {
        handleRef.current.pause();
        setIsPlaying(false);
      } else {
        stopSpeech();
        setIsPlaying(false);
      }
    } else if (handleRef.current && currentWordIdx < words.length - 1) {
      handleRef.current.resume();
      setIsPlaying(true);
    } else {
      startFromWord(currentWordIdx >= words.length - 1 ? 0 : currentWordIdx);
    }
  };

  const handleCycleSpeed = () => {
    const nextIdx = (speedIdx + 1) % SPEED_OPTIONS.length;
    setSpeedIdx(nextIdx);
    if (isPlaying) {
      startFromWord(currentWordIdx, SPEED_OPTIONS[nextIdx]);
    }
  };

  return createPortal(
    <AnimatePresence>
      <motion.div
        key="voice-dots-overlay"
        initial={reduced ? { opacity: 1 } : { opacity: 0, y: 18, filter: "blur(8px)" }}
        animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
        exit={reduced ? { opacity: 0 } : { opacity: 0, y: 12, filter: "blur(6px)" }}
        transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none fixed inset-x-0 bottom-5 z-[120] flex justify-center px-4"
      >
        <div className="pointer-events-auto w-full max-w-[720px]">
          <VoiceToTextDots
            title={title}
            meta={engineLabel}
            text={cleanText}
            isPlaying={isPlaying}
            currentWordIdx={currentWordIdx}
            currentSec={currentSec}
            totalSec={totalSec}
            speedLabel={`${speedMult}×`}
            onCycleSpeed={handleCycleSpeed}
            onTogglePlayPause={togglePlayPause}
            onStepBack={() => startFromWord(currentWordIdx - 6)}
            onStepForward={() => startFromWord(currentWordIdx + 6)}
            canStepBack={currentWordIdx > 0}
            canStepForward={currentWordIdx < Math.max(0, words.length - 1)}
            onRestart={() => startFromWord(0)}
            onSeekWord={(idx) => startFromWord(idx)}
            onSeekRatio={(ratio) =>
              startFromWord(Math.min(Math.max(0, words.length - 1), Math.floor(ratio * words.length)))
            }
            onClose={() => {
              stopSpeech();
              onClose();
            }}
            isLight={isLight}
            defaultExpanded
          />
        </div>
      </motion.div>
    </AnimatePresence>,
    document.body
  );
};

export default VoiceExplanationPlayer;
