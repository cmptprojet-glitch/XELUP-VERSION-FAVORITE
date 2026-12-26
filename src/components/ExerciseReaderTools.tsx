"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  ScanLine,
  Timer,
  Upload,
  X,
} from "lucide-react";
import { sendLocalNotification } from "../lib/permissions";

interface StoredExerciseTimerState {
  totalSec: number;
  remainSec: number;
  updatedAt: number;
}

const TIMER_STORAGE_PREFIX = "xelup_ex_timer_v1:";

function readStoredTimer(key: string): StoredExerciseTimerState | null {
  try {
    const raw = localStorage.getItem(TIMER_STORAGE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredExerciseTimerState;
    if (
      !parsed ||
      !Number.isFinite(parsed.totalSec) ||
      !Number.isFinite(parsed.remainSec)
    ) {
      return null;
    }
    return {
      totalSec: Math.max(60, Math.min(240 * 60, Math.round(parsed.totalSec))),
      remainSec: Math.max(0, Math.min(240 * 60, Math.round(parsed.remainSec))),
      updatedAt: Number(parsed.updatedAt) || Date.now(),
    };
  } catch {
    return null;
  }
}

function writeStoredTimer(key: string, state: StoredExerciseTimerState): void {
  try {
    localStorage.setItem(TIMER_STORAGE_PREFIX + key, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function formatExerciseClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export interface ExerciseReaderToolsProps {
  /** Unique key per exercise file so its timer remembers its own duration/progress */
  exerciseKey: string;
  exerciseTitle: string;
  accentHex: string;
  isLight?: boolean;
  isCorrecting?: boolean;
  disabled?: boolean;
  onUploadCopyForCorrection: (file: File) => void;
  /** Layout variant: inline header strip (Document reader) or floating bar (PDF reader) */
  variant?: "inline" | "floating";
  className?: string;
}

const PRESET_MINUTES = [5, 10, 15, 30, 45];

export const ExerciseReaderTools: React.FC<ExerciseReaderToolsProps> = ({
  exerciseKey,
  exerciseTitle,
  accentHex,
  isLight = false,
  isCorrecting = false,
  disabled = false,
  onUploadCopyForCorrection,
  variant = "inline",
  className = "",
}) => {
  const [panelOpen, setPanelOpen] = useState(false);
  const [correctMenuOpen, setCorrectMenuOpen] = useState(false);
  const [totalSec, setTotalSec] = useState(15 * 60);
  const [remainSec, setRemainSec] = useState(15 * 60);
  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(false);
  const [customMinutes, setCustomMinutes] = useState("20");

  const scanInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  // Restore saved duration/remaining time whenever the opened exercise changes
  useEffect(() => {
    const stored = readStoredTimer(exerciseKey);
    const nextTotal = stored ? stored.totalSec : 15 * 60;
    const nextRemain = stored ? stored.remainSec : 15 * 60;
    setTotalSec(nextTotal);
    setRemainSec(nextRemain > 0 ? nextRemain : nextTotal);
    setRunning(false);
    setFinished(false);
    setCustomMinutes(String(Math.max(1, Math.round(nextTotal / 60))));
    setPanelOpen(false);
  }, [exerciseKey]);

  // Persist timer state lightly
  useEffect(() => {
    writeStoredTimer(exerciseKey, {
      totalSec,
      remainSec,
      updatedAt: Date.now(),
    });
  }, [exerciseKey, totalSec, remainSec]);

  // Countdown tick
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setRemainSec((prev) => {
        if (prev <= 1) {
          setRunning(false);
          setFinished(true);
          sendLocalNotification("Temps écoulé !", {
            body: `Votre minuteur pour « ${exerciseTitle} » est terminé.`,
            tag: "xelup-exercise-timer",
          });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, exerciseTitle]);

  // Close popovers on outside click
  useEffect(() => {
    if (!panelOpen && !correctMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node)
      ) {
        setPanelOpen(false);
        setCorrectMenuOpen(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [panelOpen, correctMenuOpen]);

  const startPreset = (minutes: number) => {
    const safeMin = Math.max(1, Math.min(240, Math.round(minutes)));
    setTotalSec(safeMin * 60);
    setRemainSec(safeMin * 60);
    setCustomMinutes(String(safeMin));
    setFinished(false);
    setRunning(true);
  };

  const toggleRun = () => {
    if (remainSec <= 0) {
      setRemainSec(totalSec);
      setFinished(false);
    }
    setRunning((r) => !r);
  };

  const resetTimer = () => {
    setRunning(false);
    setFinished(false);
    setRemainSec(totalSec);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    onUploadCopyForCorrection(file);
  };

  const containerCls =
    variant === "floating"
      ? `pointer-events-auto inline-flex items-center gap-1 rounded-full border px-2 py-1 backdrop-blur-xl ${
          isLight
            ? "border-black/15 bg-white/92 text-[#12141a] shadow-[0_8px_24px_rgba(18,20,26,0.14)]"
            : "border-white/15 bg-[#16161b]/92 text-white shadow-[0_10px_28px_rgba(0,0,0,0.65)]"
        }`
      : "inline-flex items-center gap-1";

  const clockActive = running || remainSec !== totalSec || finished;

  return (
    <div ref={popoverRef} className={`relative ${className}`}>
      <input
        ref={scanInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleFileChange}
      />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,application/pdf"
        className="hidden"
        onChange={handleFileChange}
      />

      <div className={containerCls} role="group" aria-label="Outils d'exercice">
        {/* Timer trigger / live countdown */}
        <button
          type="button"
          onClick={() => setPanelOpen((o) => !o)}
          aria-expanded={panelOpen}
          title="Minuteur d'exercice"
          className={`inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-semibold transition-colors ${
            finished
              ? "border-rose-500/50 bg-rose-500/15 text-rose-500"
              : clockActive || panelOpen
                ? "border-[var(--border-strong)] bg-[var(--surface-elevated)] text-[var(--foreground)]"
                : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--foreground)] hover:bg-[var(--surface-elevated)]"
          }`}
        >
          <Timer
            className="size-3.5 shrink-0"
            style={
              running && !finished
                ? { color: accentHex }
                : undefined
            }
          />
          <span className="font-mono tabular-nums">
            {clockActive ? formatExerciseClock(remainSec) : "Minuteur"}
          </span>
        </button>

        {/* Quick Play/Pause right in the bar once started */}
        {(running || (remainSec > 0 && remainSec < totalSec)) && (
          <button
            type="button"
            onClick={toggleRun}
            aria-label={running ? "Mettre en pause" : "Reprendre le minuteur"}
            title={running ? "Pause" : "Reprendre"}
            className="inline-flex size-7 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--foreground)] hover:bg-[var(--surface-elevated)]"
          >
            {running ? <Pause className="size-3" /> : <Play className="size-3" />}
          </button>
        )}

        {/* Unified Corriger button with scan icon opening 2 choices */}
        <button
          type="button"
          disabled={isCorrecting || disabled}
          aria-expanded={correctMenuOpen}
          onClick={() => {
            setPanelOpen(false);
            setCorrectMenuOpen((o) => !o);
          }}
          style={{
            borderColor: `${accentHex}55`,
            color: accentHex,
          }}
          title="Corriger ma copie"
          className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full border bg-[var(--surface-subtle)] px-2.5 text-[11px] font-semibold transition-colors hover:bg-[var(--surface-elevated)] disabled:opacity-45"
        >
          {isCorrecting ? (
            <Loader2 className="size-3.5 animate-spin shrink-0" />
          ) : (
            <ScanLine className="size-3.5 shrink-0" />
          )}
          <span>{isCorrecting ? "Correction…" : "Corriger"}</span>
        </button>
      </div>

      {/* Corriger 2-option menu */}
      {correctMenuOpen && (
        <div
          role="menu"
          aria-label="Options de correction"
          className={`absolute z-50 w-60 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-1.5 text-[var(--foreground)] shadow-2xl ${
            variant === "floating" ? "top-11 right-0" : "top-9 right-0"
          }`}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setCorrectMenuOpen(false);
              scanInputRef.current?.click();
            }}
            className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-elevated)]"
          >
            <Camera className="size-4 shrink-0" style={{ color: accentHex }} />
            <span>Prendre en photo</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setCorrectMenuOpen(false);
              fileInputRef.current?.click();
            }}
            className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-elevated)]"
          >
            <Upload className="size-4 shrink-0" style={{ color: accentHex }} />
            <span>Envoyer depuis l&apos;appareil</span>
          </button>
        </div>
      )}

      {/* Exercise Timer Popover */}
      {panelOpen && (
        <div
          className={`absolute z-50 w-72 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-3.5 text-[var(--foreground)] shadow-2xl ${
            variant === "floating" ? "top-11 left-0" : "top-9 right-0"
          }`}
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <Timer className="size-3.5" style={{ color: accentHex }} />
              <span>Minuteur · Exercice</span>
            </div>
            <button
              type="button"
              onClick={() => setPanelOpen(false)}
              aria-label="Fermer le minuteur"
              className="cursor-pointer rounded-md p-1 text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
            >
              <X className="size-3.5" />
            </button>
          </div>

          <div className="mb-3 flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2.5">
            <span
              className={`font-mono text-2xl font-bold tracking-tight tabular-nums ${
                finished ? "text-rose-500" : "text-[var(--foreground)]"
              }`}
            >
              {formatExerciseClock(remainSec)}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleRun}
                aria-label={running ? "Pause" : "Démarrer"}
                className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg bg-[var(--foreground)] text-[var(--background)] hover:opacity-90"
              >
                {running ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
              </button>
              <button
                type="button"
                onClick={resetTimer}
                aria-label="Réinitialiser"
                className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
              >
                <RotateCcw className="size-3.5" />
              </button>
            </div>
          </div>

          {finished && (
            <p className="mb-2.5 rounded-lg bg-rose-500/12 px-2.5 py-1.5 text-[11px] font-semibold text-rose-500">
              Temps écoulé ! Pensez à corriger votre copie.
            </p>
          )}

          <div className="mb-2.5 flex flex-wrap gap-1.5">
            {PRESET_MINUTES.map((min) => {
              const active = totalSec === min * 60;
              return (
                <button
                  key={min}
                  type="button"
                  onClick={() => startPreset(min)}
                  style={active ? { borderColor: accentHex, color: accentHex } : undefined}
                  className="cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--foreground)] tabular-nums hover:border-[var(--border-strong)]"
                >
                  {min}m
                </button>
              );
            })}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const val = Number(customMinutes);
              if (Number.isFinite(val) && val > 0) {
                startPreset(val);
              }
            }}
            className="flex items-center gap-1.5 border-t border-[var(--border-subtle)] pt-2.5"
          >
            <input
              type="number"
              min={1}
              max={240}
              value={customMinutes}
              onChange={(e) => setCustomMinutes(e.target.value)}
              aria-label="Durée personnalisée en minutes"
              placeholder="Min"
              className="h-8 w-16 rounded-lg border border-[var(--border-subtle)] bg-[var(--background)] px-2 font-mono text-xs text-[var(--foreground)] tabular-nums focus:outline-none"
            />
            <span className="text-[11px] text-[var(--foreground-muted)]">min</span>
            <button
              type="submit"
              className="ml-auto h-8 cursor-pointer rounded-lg bg-[var(--foreground)] px-3 text-[11px] font-semibold text-[var(--background)] hover:opacity-90"
            >
              Démarrer
            </button>
          </form>

          <div className="mt-2.5 grid grid-cols-1 gap-1.5 border-t border-[var(--border-subtle)] pt-2.5">
            <button
              type="button"
              disabled={isCorrecting || disabled}
              onClick={() => {
                setPanelOpen(false);
                scanInputRef.current?.click();
              }}
              className="inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2 text-[11px] font-medium text-[var(--foreground)] hover:bg-[var(--surface-elevated)] disabled:opacity-45"
            >
              <Camera className="size-3.5" />
              <span>Prendre en photo</span>
            </button>
            <button
              type="button"
              disabled={isCorrecting || disabled}
              onClick={() => {
                setPanelOpen(false);
                fileInputRef.current?.click();
              }}
              className="inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2 text-[11px] font-medium text-[var(--foreground)] hover:bg-[var(--surface-elevated)] disabled:opacity-45"
            >
              <Upload className="size-3.5" />
              <span>Envoyer depuis l&apos;appareil</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
