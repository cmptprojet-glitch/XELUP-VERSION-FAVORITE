"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, ListChecks, Pause, Play, RotateCcw, X } from "lucide-react";
import {
  finishPomodoroRound,
  getLengthsForState,
  getPomodoroModeLabel,
  getPomodoroRemainingSeconds,
  getPomodoroStoreSnapshot,
  pickPomodoroMode,
  POMODORO_MODES,
  registerPomodoroRoundHandler,
  resetPomodoroTimer,
  setPomodoroConcentrationOpen,
  subscribePomodoroStore,
  togglePomodoroRunning,
  type PomodoroRound,
} from "../lib/pomodoroStore";
import { type SidebarThemePalette } from "../types/sidebarTheme";
import {
  IntervalRingTimer,
  resolveIntervalColors,
} from "./ui/interval-ring-timer";

const pad = (n: number) => String(n).padStart(2, "0");
const formatClock = (s: number) =>
  `${pad(Math.floor(s / 60))}:${pad(Math.floor(s % 60))}`;

export interface FullscreenTaskLite {
  id: string;
  title: string;
  tag?: string;
  subtasks?: Array<{ id: string; title: string; done: boolean }>;
}

export interface GlobalPomodoroExperienceProps {
  xp: number;
  level: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  xpProgressPercent: number;
  themePalette: SidebarThemePalette;
  onPomodoroRound: (round: PomodoroRound) => void;
  onOpenMobileSidebar?: () => void;
  suppressFloatingBubble?: boolean;
  tasks?: FullscreenTaskLite[];
  onToggleTaskSubtask?: (taskId: string, subtaskId: string) => void;
}

export const GlobalPomodoroExperience: React.FC<GlobalPomodoroExperienceProps> = ({
  themePalette,
  onPomodoroRound,
  tasks = [],
  onToggleTaskSubtask,
}) => {
  const store = useSyncExternalStore(
    subscribePomodoroStore,
    getPomodoroStoreSnapshot,
    getPomodoroStoreSnapshot
  );

  const [now, setNow] = useState(() => Date.now());
  const {
    mode,
    round,
    rounds,
    focusMinutes,
    breakMinutes,
    endsAt,
    left,
    task,
    selectedTaskId,
    isConcentrationOpen,
  } = store;

  const lengths = getLengthsForState(focusMinutes, breakMinutes);
  const total = lengths[mode] * 60;
  const running = endsAt !== null;
  const secs = getPomodoroRemainingSeconds(store, now);
  const shown = Math.ceil(secs - 0.001);
  const prog = total > 0 ? Math.max(0, Math.min(1, secs / total)) : 0;

  useEffect(() => {
    return registerPomodoroRoundHandler(onPomodoroRound);
  }, [onPomodoroRound]);

  useEffect(() => {
    if (endsAt === null) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [endsAt]);

  useEffect(() => {
    if (endsAt !== null && now >= endsAt) {
      finishPomodoroRound(true);
      setNow(Date.now());
    }
  }, [endsAt, now]);

  useEffect(() => {
    if (!isConcentrationOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPomodoroConcentrationOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isConcentrationOpen]);

  const { focusHex: accentHex, breakHex } = resolveIntervalColors(
    themePalette,
    false,
    themePalette.id === "monochrome" ? "#ffffff" : themePalette.hex
  );
  const toneHex = mode === "focus" ? accentHex : breakHex;
  const toneTextOnButton =
    toneHex.toLowerCase() === "#ffffff" ? "#0b0b0e" : "#ffffff";

  const trimmedTask = task.trim();
  const activeTask =
    tasks.find((item) => {
      if (selectedTaskId && item.id === selectedTaskId) return true;
      const expected = item.tag ? `${item.tag} · ${item.title}` : item.title;
      return (
        trimmedTask.length > 0 &&
        (expected === trimmedTask || item.title === trimmedTask)
      );
    }) ?? null;
  const activeSubtasks = activeTask?.subtasks ?? [];
  const doneSubtasksCount = activeSubtasks.filter((st) => st.done).length;
  const activeRounds = Math.max(1, rounds || 4);
  const inCycle = ((Math.max(1, round) - 1) % activeRounds) + 1;

  return (
    <AnimatePresence>
      {isConcentrationOpen && (
        <motion.div
          key="concentration-pure-black-stage"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          role="dialog"
          aria-modal="true"
          aria-label="Mode Concentration plein écran"
          className="fixed inset-0 z-[90] flex flex-col justify-between overflow-y-auto bg-[#000000] px-6 py-6 text-white sm:px-10 sm:py-8"
        >
          {/* Minimal Top Control: Quit button only */}
          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={() => setPomodoroConcentrationOpen(false)}
              aria-label="Quitter le mode Concentration"
              title="Quitter le mode Concentration (Échap)"
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-3.5 text-xs font-medium text-white/75 transition-colors hover:bg-white/[0.1] hover:text-white"
            >
              <X className="size-3.5" />
              <span>Quitter</span>
            </button>
          </div>

          {/* Center Stage: Timer centered (with task name between mode bar and ring), Subtasks side-by-side on desktop */}
          <div className="mx-auto my-auto flex w-full max-w-4xl flex-col items-center justify-center gap-8 py-4 lg:flex-row lg:items-center lg:justify-center lg:gap-14">
            <div className="flex w-full max-w-sm flex-col items-center justify-center gap-5">
              <div
                className="relative grid w-full grid-cols-3 rounded-full border border-white/10 bg-white/[0.04] p-1"
                role="radiogroup"
                aria-label="Modes de concentration"
              >
                {POMODORO_MODES.map((m) => {
                  const isActive = mode === m.id;
                  const activeTone = m.id === "focus" ? accentHex : breakHex;
                  const activeText =
                    activeTone.toLowerCase() === "#ffffff" ? "#0b0b0e" : "#ffffff";
                  return (
                    <button
                      key={m.id}
                      type="button"
                      role="radio"
                      aria-checked={isActive}
                      onClick={() => {
                        pickPomodoroMode(m.id);
                        setNow(Date.now());
                      }}
                      style={
                        isActive
                          ? { backgroundColor: activeTone, color: activeText }
                          : undefined
                      }
                      className={`h-9 cursor-pointer rounded-full px-2 text-xs font-semibold transition-all ${
                        isActive
                          ? "shadow-sm"
                          : "text-white/55 hover:text-white"
                      }`}
                    >
                      <span className="whitespace-nowrap">{m.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Active Task / Chapter Title placed clearly between mode switcher and ring */}
              {trimmedTask ? (
                <p className="max-w-sm truncate px-2 text-center text-sm font-medium text-white/85">
                  {trimmedTask}
                </p>
              ) : (
                <div className="h-5" aria-hidden="true" />
              )}

              <IntervalRingTimer
                mode={mode}
                progress={prog}
                currentRound={round}
                totalRounds={activeRounds}
                focusMinutes={lengths.focus}
                breakMinutes={lengths.short}
                longBreakMinutes={lengths.long}
                focusColor={accentHex}
                breakColor={breakHex}
                statusLabel={
                  running
                    ? getPomodoroModeLabel(mode)
                    : shown < total
                      ? "En pause"
                      : getPomodoroModeLabel(mode)
                }
                timeText={formatClock(shown)}
                subtitle={`Cycle ${inCycle} sur ${activeRounds}`}
                size={276}
                className="w-64 sm:w-72"
                ariaLabel={`${getPomodoroModeLabel(mode)}: ${formatClock(shown)} restant`}
              />

              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    resetPomodoroTimer();
                    setNow(Date.now());
                  }}
                  disabled={!running && left >= total}
                  aria-label="Réinitialiser"
                  className="grid size-11 cursor-pointer place-items-center rounded-full border border-white/12 bg-white/[0.04] text-white/75 transition-colors hover:bg-white/[0.1] hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <RotateCcw className="size-4" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    togglePomodoroRunning({ allowWithoutTask: true });
                    setNow(Date.now());
                  }}
                  style={{
                    backgroundColor: toneHex,
                    color: toneTextOnButton,
                  }}
                  className="inline-flex h-12 min-w-[172px] cursor-pointer items-center justify-center gap-2 rounded-full px-7 text-sm font-semibold transition-transform hover:scale-[1.02] active:scale-[0.98]"
                >
                  {running ? (
                    <>
                      <Pause className="size-4" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="size-4" />
                      <span>{left < total ? "Reprendre" : "Démarrer"}</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Active task subtasks placed on the side on desktop so there is zero scrolling */}
            {activeTask && activeSubtasks.length > 0 && (
              <aside className="w-full max-w-sm shrink-0 rounded-2xl border border-white/10 bg-white/[0.04] p-4 lg:w-80">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[12px] font-semibold text-white/90">
                    <ListChecks
                      className="size-3.5"
                      style={{ color: toneHex }}
                      aria-hidden="true"
                    />
                    <span>Sous-tâches</span>
                  </div>
                  <span className="font-mono text-[11px] font-semibold text-white/60 tabular-nums">
                    {doneSubtasksCount}/{activeSubtasks.length}
                  </span>
                </div>

                <div className="mb-3 h-1 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.round(
                        (doneSubtasksCount / activeSubtasks.length) * 100
                      )}%`,
                      backgroundColor: toneHex,
                    }}
                  />
                </div>

                <div className="no-scrollbar max-h-64 space-y-1.5 overflow-y-auto pr-0.5">
                  {activeSubtasks.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => onToggleTaskSubtask?.(activeTask.id, st.id)}
                      className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-left text-xs transition-colors hover:bg-white/[0.08]"
                    >
                      <span
                        className={`flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors ${
                          st.done
                            ? "border-emerald-500 bg-emerald-500 text-white"
                            : "border-white/35 bg-transparent"
                        }`}
                      >
                        {st.done && <Check className="size-2.5" strokeWidth={3} />}
                      </span>
                      <span
                        className={`min-w-0 flex-1 truncate ${
                          st.done
                            ? "text-white/45 line-through"
                            : "font-medium text-white/90"
                        }`}
                      >
                        {st.title}
                      </span>
                    </button>
                  ))}
                </div>
              </aside>
            )}
          </div>

          <div className="h-2" aria-hidden="true" />
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default GlobalPomodoroExperience;
