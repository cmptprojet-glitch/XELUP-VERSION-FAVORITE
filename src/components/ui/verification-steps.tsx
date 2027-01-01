"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowUpRight,
  BookOpen,
  Check,
  CheckCircle2,
  Pause,
  Timer,
  XCircle,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { getSubjectColor } from "../../lib/subjectColors";
import {
  computeTimedScoreTier,
  evaluateTaskCompletion,
  formatTimerClock,
  getCooldownRemainingSec,
  getTaskXpRecord,
  loadTaskXpLedger,
  previewTaskScore,
  registerToggleAttempt,
  saveTaskXpLedger,
  TASK_MIN_TIMER_SECONDS,
  type TaskXpLedgerState,
} from "../../lib/taskXpAntiCheat";

export interface VerificationTaskStep {
  id: string;
  label: string;
  description: string;
  subject?: string;
  colorHex?: string;
  icon?: ComponentType<{ className?: string }>;
  done?: boolean;
  status?: "backlog" | "progress" | "done";
}

const ROW_H = 54;
const RING_C = 2 * Math.PI * 18;

export interface VerificationStepsProps {
  title?: string;
  subtitle?: string;
  steps: VerificationTaskStep[];
  subjectColors?: Record<string, string>;
  accentHex?: string;
  isLight?: boolean;
  compact?: boolean;
  initialActive?: number;
  onToggleTask?: (taskId: string) => void;
  onAwardXp?: (amount: number) => void;
  onOpenAll?: () => void;
  onComplete?: () => void;
  className?: string;
}

export function VerificationSteps({
  title = "Tâches",
  subtitle,
  steps,
  subjectColors,
  accentHex = "#38bdf8",
  isLight = false,
  compact = false,
  initialActive,
  onToggleTask,
  onAwardXp,
  onOpenAll,
  onComplete,
  className,
}: VerificationStepsProps) {
  const [selectedSubject, setSelectedSubject] = useState<string>("Toutes");

  const subjects = useMemo(() => {
    const names = Array.from(
      new Set(
        steps
          .map((s) => s.subject?.trim())
          .filter((v): v is string => Boolean(v && v.length > 0))
      )
    );
    return names.map((name) => {
      const explicit = subjectColors?.[name.toLowerCase()];
      const tok = getSubjectColor(name);
      return {
        name,
        color: explicit || (isLight ? tok.lightHex : tok.hex),
      };
    });
  }, [steps, subjectColors, isLight]);

  const activeSubjectFilter =
    selectedSubject !== "Toutes" &&
    subjects.some((s) => s.name.toLowerCase() === selectedSubject.toLowerCase())
      ? selectedSubject
      : "Toutes";

  const visibleSteps = useMemo(() => {
    if (activeSubjectFilter === "Toutes") return steps;
    return steps.filter(
      (s) =>
        (s.subject?.trim().toLowerCase() ?? "") ===
        activeSubjectFilter.trim().toLowerCase()
    );
  }, [steps, activeSubjectFilter]);

  const firstOpenIdx = useMemo(
    () => visibleSteps.findIndex((s) => !s.done),
    [visibleSteps]
  );

  const [active, setActive] = useState(
    initialActive ?? (firstOpenIdx === -1 ? 0 : firstOpenIdx)
  );
  const [ledger, setLedger] = useState<TaskXpLedgerState>(() =>
    loadTaskXpLedger()
  );
  const [feedback, setFeedback] = useState<{
    text: string;
    tone: "xp" | "warn" | "muted";
  } | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const [, setCooldownTick] = useState(0);

  const listRef = useRef<HTMLDivElement | null>(null);
  const rowRefs = useRef<(HTMLDivElement | null)[]>([]);
  const shouldFocusRef = useRef(false);
  const activeRef = useRef(active);
  const visibleLenRef = useRef(visibleSteps.length);
  const wheelAccumRef = useRef(0);
  const wheelResetTimerRef = useRef<number | null>(null);
  const dragStartYRef = useRef<number | null>(null);
  const dragStartActiveRef = useRef(0);
  const dragMovedRef = useRef(false);

  activeRef.current = active;
  visibleLenRef.current = visibleSteps.length;

  const updateLedger = useCallback((next: TaskXpLedgerState) => {
    setLedger(next);
    saveTaskXpLedger(next);
  }, []);

  const showFeedback = useCallback(
    (text: string, tone: "xp" | "warn" | "muted") => {
      setFeedback({ text, tone });
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
      feedbackTimerRef.current = window.setTimeout(() => {
        setFeedback(null);
        feedbackTimerRef.current = null;
      }, 3600);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  // Verified 1-second tick for active task timer (anti-cheat: increments strictly by +1s while tab runs)
  const isTimerRunning = Boolean(ledger.activeTimer?.running);
  useEffect(() => {
    if (!isTimerRunning) return;
    const id = window.setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }
      setLedger((prev) => {
        if (!prev.activeTimer || !prev.activeTimer.running) return prev;
        const next: TaskXpLedgerState = {
          ...prev,
          activeTimer: {
            ...prev.activeTimer,
            verifiedSeconds: prev.activeTimer.verifiedSeconds + 1,
          },
        };
        saveTaskXpLedger(next);
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isTimerRunning]);

  // Refresh cooldown readout while locked
  const currentTaskId = visibleSteps[active]?.id;
  const activeCooldownLeft = currentTaskId
    ? getCooldownRemainingSec(ledger, currentTaskId)
    : 0;
  useEffect(() => {
    if (activeCooldownLeft <= 0) return;
    const id = window.setInterval(() => setCooldownTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [activeCooldownLeft > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (visibleSteps.length === 0) {
      setActive(0);
      return;
    }
    setActive((prev) => Math.max(0, Math.min(visibleSteps.length - 1, prev)));
  }, [visibleSteps.length]);

  useEffect(() => {
    const idx = visibleSteps.findIndex((s) => !s.done);
    setActive(idx === -1 ? 0 : idx);
  }, [activeSubjectFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (shouldFocusRef.current) {
      shouldFocusRef.current = false;
      rowRefs.current[active]?.focus({ preventScroll: true });
    }
  }, [active]);

  // Native non-passive wheel listener so scrolling cycles tasks smoothly
  // without scrolling the outer dashboard page.
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      const len = visibleLenRef.current;
      if (len <= 1) return;
      if (Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;

      e.preventDefault();
      e.stopPropagation();

      const scale = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 120 : 1;
      wheelAccumRef.current += e.deltaY * scale;

      const threshold = 32;
      const stepDelta = Math.trunc(wheelAccumRef.current / threshold);
      if (stepDelta !== 0) {
        wheelAccumRef.current -= stepDelta * threshold;
        setActive((prev) => Math.max(0, Math.min(len - 1, prev + stepDelta)));
      }

      if (wheelResetTimerRef.current !== null) {
        window.clearTimeout(wheelResetTimerRef.current);
      }
      wheelResetTimerRef.current = window.setTimeout(() => {
        wheelAccumRef.current = 0;
        wheelResetTimerRef.current = null;
      }, 160);
    };

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", handleWheel);
      if (wheelResetTimerRef.current !== null) {
        window.clearTimeout(wheelResetTimerRef.current);
        wheelResetTimerRef.current = null;
      }
    };
  }, [visibleSteps.length]);

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (visibleSteps.length <= 1) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('[data-checkbox="true"]')) return;
    dragStartYRef.current = e.clientY;
    dragStartActiveRef.current = activeRef.current;
    dragMovedRef.current = false;
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    const dy = dragStartYRef.current - e.clientY;
    if (Math.abs(dy) > 6) {
      dragMovedRef.current = true;
    }
    const stepDelta = Math.round(dy / 40);
    const next = Math.max(
      0,
      Math.min(visibleSteps.length - 1, dragStartActiveRef.current + stepDelta)
    );
    if (next !== activeRef.current) {
      setActive(next);
    }
  };

  const handlePointerEnd = () => {
    dragStartYRef.current = null;
    if (dragMovedRef.current) {
      window.setTimeout(() => {
        dragMovedRef.current = false;
      }, 0);
    }
  };

  const doneCount = visibleSteps.filter((s) => s.done).length;
  const totalCount = visibleSteps.length;
  const pct = totalCount ? (doneCount / totalCount) * 100 : 0;
  const current = visibleSteps[active];

  const activeAccentHex = useMemo(() => {
    if (activeSubjectFilter !== "Toutes") {
      const match = subjects.find(
        (s) => s.name.toLowerCase() === activeSubjectFilter.toLowerCase()
      );
      if (match) return match.color;
    }
    return accentHex;
  }, [activeSubjectFilter, subjects, accentHex]);

  const getStepColor = (step: VerificationTaskStep): string => {
    if (step.colorHex) return step.colorHex;
    const key = step.subject?.trim().toLowerCase();
    if (key && subjectColors?.[key]) return subjectColors[key];
    if (step.subject?.trim()) {
      const tok = getSubjectColor(step.subject);
      return isLight ? tok.lightHex : tok.hex;
    }
    return accentHex;
  };

  const move = useCallback((to: number, focusRow = false) => {
    if (visibleLenRef.current === 0) return;
    shouldFocusRef.current = focusRow;
    setActive(Math.max(0, Math.min(visibleLenRef.current - 1, to)));
  }, []);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      move(active + 1, true);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      move(active - 1, true);
    } else if (e.key === "Home") {
      e.preventDefault();
      move(0, true);
    } else if (e.key === "End") {
      e.preventDefault();
      move(visibleSteps.length - 1, true);
    }
  };

  const applyTaskCompletion = useCallback(
    (step: VerificationTaskStep, markDone: boolean) => {
      // Anti-cheat rapid-toggle guard
      const guard = registerToggleAttempt(ledger, step.id);
      if (guard.blockedSeconds > 0 && guard.nextLedger === ledger) {
        showFeedback(
          `Anti-triche : patientez ${guard.blockedSeconds}s`,
          "warn"
        );
        return;
      }

      if (markDone === Boolean(step.done)) {
        return;
      }

      if (markDone) {
        const timerForTask =
          guard.nextLedger.activeTimer?.taskId === step.id
            ? guard.nextLedger.activeTimer
            : null;
        const verifiedSeconds = timerForTask?.verifiedSeconds ?? 0;
        const isTimedCompletion = Boolean(timerForTask && verifiedSeconds > 0);
        const evalRes = evaluateTaskCompletion({
          ledger: guard.nextLedger,
          taskId: step.id,
          title: step.label,
          verifiedTimerSeconds: verifiedSeconds,
          isTimedCompletion,
        });
        updateLedger(evalRes.nextLedger);
        if (evalRes.xpAwarded > 0) {
          onAwardXp?.(evalRes.xpAwarded);
          showFeedback(`+${evalRes.xpAwarded} XP`, "xp");
        } else if (evalRes.badge === "cap") {
          showFeedback("Plafond atteint", "warn");
        } else if (evalRes.badge === "too-short") {
          showFeedback("Chrono trop court (< 2 min)", "warn");
        }
        onToggleTask?.(step.id);

        const stepIdx = visibleSteps.findIndex((s) => s.id === step.id);
        const fromIdx = stepIdx !== -1 ? stepIdx : active;
        const after = visibleSteps.findIndex(
          (s, i) => i > fromIdx && s.id !== step.id && !s.done
        );
        const anyOpen = visibleSteps.findIndex(
          (s) => s.id !== step.id && !s.done
        );
        const target = after !== -1 ? after : anyOpen;
        if (target === -1) {
          onComplete?.();
        } else {
          setActive(target);
        }
      } else {
        // Unchecking a task: never refunds or grants XP; pauses its timer if running
        const nextLedger: TaskXpLedgerState = {
          ...guard.nextLedger,
          activeTimer:
            guard.nextLedger.activeTimer?.taskId === step.id
              ? { ...guard.nextLedger.activeTimer, running: false }
              : guard.nextLedger.activeTimer,
        };
        updateLedger(nextLedger);
        onToggleTask?.(step.id);
        showFeedback("Non faite", "muted");
      }

      if (guard.blockedSeconds > 0) {
        showFeedback(`Pause ${guard.blockedSeconds}s`, "warn");
      }
    },
    [active, ledger, onAwardXp, onComplete, onToggleTask, showFeedback, updateLedger, visibleSteps]
  );

  const handleToggleTimer = useCallback(
    (step: VerificationTaskStep) => {
      const rec = getTaskXpRecord(ledger, step.id, step.label);
      const isThisTimer = ledger.activeTimer?.taskId === step.id;

      // If timer is already active for this task -> toggle running/paused
      if (isThisTimer && ledger.activeTimer) {
        const nextRunning = !ledger.activeTimer.running;
        updateLedger({
          ...ledger,
          activeTimer: {
            ...ledger.activeTimer,
            running: nextRunning,
            startedAt: Date.now(),
          },
        });
        showFeedback(
          nextRunning ? "Chrono repris" : "Chrono en pause",
          "muted"
        );
        return;
      }

      // If task was already done without timed XP, automatically uncheck it for timed upgrade!
      const forTimedUpgrade = Boolean(step.done) && !rec.timedAwarded;
      if (step.done) {
        if (rec.timedAwarded) {
          showFeedback("Bonus chrono déjà validé pour cette tâche", "muted");
        } else {
          onToggleTask?.(step.id);
          showFeedback(
            "Décochée pour chronométrage · bonus XP déblocable",
            "xp"
          );
        }
      } else {
        showFeedback("Chrono lancé · min. 2 min pour le bonus XP", "muted");
      }

      updateLedger({
        ...ledger,
        activeTimer: {
          taskId: step.id,
          startedAt: Date.now(),
          verifiedSeconds: 0,
          running: true,
          forTimedUpgrade,
        },
      });
    },
    [ledger, onToggleTask, showFeedback, updateLedger]
  );

  const viewportH = compact ? 142 : 212;
  const offset = viewportH / 2 - (active * ROW_H + ROW_H / 2);

  const currentTimer =
    current && ledger.activeTimer?.taskId === current.id
      ? ledger.activeTimer
      : null;
  const currentTimerSec = currentTimer?.verifiedSeconds ?? 0;
  const currentScorePreview = current
    ? previewTaskScore(ledger, current.id, current.label, currentTimerSec)
    : null;
  const currentTier = currentTimer
    ? computeTimedScoreTier(currentTimerSec)
    : null;

  return (
    <div
      className={cn(
        "flex h-full min-h-0 w-full flex-col justify-between overflow-hidden rounded-3xl p-2",
        isLight
          ? "bg-transparent text-slate-900"
          : "bg-transparent text-[var(--foreground)]",
        className
      )}
    >
      {/* Header with step count, title, and animated completion ring */}
      <div className="flex shrink-0 items-start justify-between gap-2 px-3 pt-2 pb-1.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="text-[10.5px] font-medium uppercase tracking-wider text-[var(--foreground-faint)]">
              {totalCount > 0
                ? `Étape ${Math.min(active + 1, totalCount)} sur ${totalCount}`
                : "Aucune tâche"}
            </p>
            {onOpenAll && (
              <button
                type="button"
                data-no-drag="true"
                onClick={onOpenAll}
                className="inline-flex cursor-pointer items-center gap-0.5 text-[10.5px] font-medium text-[var(--foreground-muted)] transition-colors hover:text-[var(--foreground)]"
              >
                Tout voir
                <ArrowUpRight className="size-3" />
              </button>
            )}
          </div>
          <h3 className="mt-0.5 truncate text-[16px] font-semibold tracking-tight text-[var(--foreground)]">
            {title}
          </h3>
          {subtitle && (
            <p className="truncate text-[11.5px] text-[var(--foreground-muted)]">
              {subtitle}
            </p>
          )}
        </div>

        <div className="relative grid size-11 shrink-0 place-items-center">
          <svg viewBox="0 0 44 44" className="absolute inset-0 -rotate-90">
            <circle
              cx="22"
              cy="22"
              r="18"
              fill="none"
              strokeWidth="3"
              className={isLight ? "stroke-black/10" : "stroke-white/12"}
            />
            <motion.circle
              cx="22"
              cy="22"
              r="18"
              fill="none"
              strokeWidth="3"
              strokeLinecap="round"
              style={{ stroke: activeAccentHex }}
              initial={false}
              strokeDasharray={RING_C}
              animate={{ strokeDashoffset: RING_C * (1 - pct / 100) }}
              transition={{ type: "spring", stiffness: 120, damping: 20 }}
            />
          </svg>
          <span className="text-[11px] font-semibold tabular-nums text-[var(--foreground)]">
            {doneCount}/{totalCount}
          </span>
        </div>
      </div>

      {/* Subject filter chips (par matière) */}
      {subjects.length > 0 && (
        <div
          data-no-drag="true"
          className="no-scrollbar flex shrink-0 items-center gap-1.5 overflow-x-auto px-3 pb-1.5"
        >
          <button
            type="button"
            onClick={() => setSelectedSubject("Toutes")}
            className={cn(
              "inline-flex h-6 shrink-0 cursor-pointer items-center rounded-full border px-2.5 text-[11px] font-medium whitespace-nowrap transition-colors",
              activeSubjectFilter === "Toutes"
                ? isLight
                  ? "border-transparent bg-slate-900 text-white"
                  : "border-transparent bg-white text-black"
                : isLight
                  ? "border-black/10 bg-white/70 text-slate-600 hover:text-slate-900"
                  : "border-white/12 bg-white/5 text-white/65 hover:text-white"
            )}
          >
            Toutes
          </button>
          {subjects.map((sub) => {
            const isSelected =
              activeSubjectFilter.toLowerCase() === sub.name.toLowerCase();
            return (
              <button
                key={sub.name}
                type="button"
                onClick={() => setSelectedSubject(sub.name)}
                style={
                  isSelected
                    ? {
                        borderColor: `${sub.color}88`,
                        backgroundColor: `${sub.color}22`,
                        color: sub.color,
                      }
                    : undefined
                }
                className={cn(
                  "inline-flex h-6 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-medium whitespace-nowrap transition-colors",
                  isSelected
                    ? "font-semibold"
                    : isLight
                      ? "border-black/10 bg-white/70 text-slate-600 hover:text-slate-900"
                      : "border-white/12 bg-white/5 text-white/65 hover:text-white"
                )}
              >
                <span
                  aria-hidden="true"
                  className="size-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: sub.color }}
                />
                <span>{sub.name}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Masked Drum List */}
      {totalCount === 0 ? (
        <div className="flex min-h-[120px] flex-1 flex-col items-center justify-center gap-1.5 px-4 text-center">
          <CheckCircle2 className="size-6 text-[var(--foreground-faint)]" />
          <p className="text-xs font-medium text-[var(--foreground-muted)]">
            Aucune tâche dans cette matière
          </p>
        </div>
      ) : (
        <div
          ref={listRef}
          role="group"
          aria-label="Liste des tâches"
          onKeyDown={onKeyDown}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          onPointerLeave={handlePointerEnd}
          data-no-drag="true"
          className="relative min-h-[112px] flex-1 touch-none overflow-hidden select-none"
          style={{
            height: viewportH,
            maskImage:
              "linear-gradient(to bottom, transparent, black 22%, black 78%, transparent)",
            WebkitMaskImage:
              "linear-gradient(to bottom, transparent, black 22%, black 78%, transparent)",
          }}
        >
          <motion.ul
            className="absolute inset-x-0 top-0 px-2"
            initial={false}
            animate={{ y: offset }}
            transition={{ type: "spring", stiffness: 260, damping: 30 }}
          >
            {/* Active Floating Highlight Pill */}
            <motion.div
              aria-hidden
              className={cn(
                "absolute inset-x-2 top-0 rounded-2xl border shadow-sm",
                isLight
                  ? "border-black/10 bg-white shadow-[0_6px_20px_-8px_rgba(15,23,42,0.16)]"
                  : "border-white/15 bg-white/[0.08] shadow-[0_8px_24px_-8px_rgba(0,0,0,0.6)]"
              )}
              style={{
                height: ROW_H,
                borderColor: current ? `${getStepColor(current)}45` : undefined,
              }}
              initial={false}
              animate={{ y: active * ROW_H, scale: 1.01 }}
              transition={{ type: "spring", stiffness: 260, damping: 30 }}
            />

            {visibleSteps.map((s, i) => {
              const dist = Math.abs(i - active);
              const isActive = i === active;
              const Icon = s.icon ?? BookOpen;
              const color = getStepColor(s);

              return (
                <li
                  key={s.id}
                  style={{ height: ROW_H }}
                  className="relative flex items-center"
                >
                  <motion.div
                    ref={(el) => {
                      rowRefs.current[i] = el;
                    }}
                    role="button"
                    tabIndex={isActive ? 0 : -1}
                    aria-current={isActive ? "step" : undefined}
                    aria-label={`${s.label}${s.done ? ", terminée" : ""}`}
                    onClick={() => {
                      if (dragMovedRef.current) return;
                      move(i, true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        e.stopPropagation();
                        applyTaskCompletion(s, !s.done);
                      }
                    }}
                    initial={false}
                    animate={{
                      opacity: isActive ? 1 : Math.max(0.2, 1 - dist * 0.3),
                      scale: isActive ? 1.01 : 1 - Math.min(dist, 3) * 0.025,
                    }}
                    transition={{ type: "spring", stiffness: 300, damping: 28 }}
                    className="relative flex h-full w-full cursor-pointer items-center gap-3 rounded-2xl px-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-white/25"
                  >
                    <span
                      className={cn(
                        "grid size-8.5 shrink-0 place-items-center rounded-xl border transition-[filter]",
                        s.done && !isActive && "grayscale opacity-65"
                      )}
                      style={{
                        backgroundColor: `${color}1c`,
                        borderColor: `${color}40`,
                        color,
                      }}
                    >
                      <Icon className="size-4" />
                    </span>

                    <span className="min-w-0 flex-1">
                      <span
                        className={cn(
                          "block truncate text-[13px] font-medium",
                          s.done && !isActive
                            ? "text-[var(--foreground-faint)] line-through"
                            : "text-[var(--foreground)]"
                        )}
                      >
                        {s.label}
                      </span>
                      <span className="flex items-center gap-1.5 truncate text-[11px] text-[var(--foreground-muted)]">
                        <span className="truncate">{s.description}</span>
                        {ledger.activeTimer?.taskId === s.id && (
                          <span
                            className="inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-px font-mono text-[9.5px] font-semibold tabular-nums"
                            style={{
                              backgroundColor: `${activeAccentHex}24`,
                              color: activeAccentHex,
                            }}
                          >
                            <Timer className="size-2.5" />
                            {formatTimerClock(ledger.activeTimer.verifiedSeconds)}
                          </span>
                        )}
                      </span>
                    </span>

                    <button
                      type="button"
                      role="checkbox"
                      data-checkbox="true"
                      data-no-drag="true"
                      aria-checked={Boolean(s.done)}
                      aria-label={
                        s.done
                          ? `Décocher « ${s.label} »`
                          : `Marquer « ${s.label} » comme faite`
                      }
                      title={
                        s.done
                          ? "Cliquer pour décocher"
                          : "Marquer comme faite"
                      }
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        applyTaskCompletion(s, !s.done);
                      }}
                      className="group/check flex shrink-0 cursor-pointer items-center justify-center rounded-full p-1 transition-transform active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                    >
                      <AnimatePresence mode="popLayout" initial={false}>
                        {s.done ? (
                          <motion.span
                            key="done"
                            initial={{ scale: 0, rotate: -30 }}
                            animate={{ scale: 1, rotate: 0 }}
                            exit={{ scale: 0 }}
                            transition={{
                              type: "spring",
                              stiffness: 500,
                              damping: 22,
                            }}
                            style={{ backgroundColor: color }}
                            className="grid size-5 shrink-0 place-items-center rounded-full text-black transition-opacity group-hover/check:opacity-80"
                          >
                            <Check className="size-3" strokeWidth={3} />
                          </motion.span>
                        ) : isActive ? (
                          <motion.span
                            key="now"
                            initial={{ opacity: 0, x: 4 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0 }}
                            style={{
                              backgroundColor: `${color}22`,
                              color,
                            }}
                            className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold transition-opacity group-hover/check:opacity-80"
                          >
                            {s.status === "progress" ? "En cours" : "À faire"}
                          </motion.span>
                        ) : (
                          <motion.span
                            key="todo"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className={cn(
                              "size-5 shrink-0 rounded-full border border-dashed transition-colors",
                              isLight
                                ? "border-black/25 group-hover/check:border-slate-700"
                                : "border-white/25 group-hover/check:border-white/70"
                            )}
                          />
                        )}
                      </AnimatePresence>
                    </button>
                  </motion.div>
                </li>
              );
            })}
          </motion.ul>
        </div>
      )}

      {/* Bottom Scoring + Anti-cheat + 3 Action Buttons (Fait / Non fait / Chronométrer) */}
      <div
        data-no-drag="true"
        className={cn(
          "mt-1 flex shrink-0 flex-col gap-1.5 rounded-2xl border p-2.5",
          isLight
            ? "border-black/8 bg-white/90"
            : "border-white/10 bg-white/[0.04]"
        )}
      >
        {/* Minimal Score / XP feedback / Live Timer strip */}
        <div className="flex min-w-0 items-center justify-between gap-2 px-0.5">
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            {feedback ? (
              <span
                className={cn(
                  "truncate text-[11px] font-semibold tabular-nums",
                  feedback.tone === "xp"
                    ? "text-emerald-400"
                    : feedback.tone === "warn"
                      ? "text-amber-400"
                      : "text-[var(--foreground-muted)]"
                )}
              >
                {feedback.text}
              </span>
            ) : currentTimer ? (
              <span className="truncate text-[10.5px] font-medium text-[var(--foreground)]">
                <span className="font-mono font-semibold tabular-nums">
                  {formatTimerClock(currentTimerSec)}
                </span>{" "}
                ·{" "}
                <span
                  className={
                    currentTier?.eligible
                      ? "text-emerald-400"
                      : "text-[var(--foreground-muted)]"
                  }
                >
                  {currentTier?.eligible
                    ? `+${currentScorePreview?.timedXpPotential ?? 0} XP`
                    : `Min. ${formatTimerClock(TASK_MIN_TIMER_SECONDS)}`}
                </span>
              </span>
            ) : current && currentScorePreview ? (
              <span className="truncate text-[10.5px] text-[var(--foreground-muted)]">
                {currentScorePreview.alreadyTimed ? (
                  "Score max obtenu"
                ) : (
                  <>
                    <strong className="font-semibold text-[var(--foreground)]">
                      +{currentScorePreview.simpleXp} XP
                    </strong>
                    {" · "}Chrono{" "}
                    <strong className="font-semibold text-emerald-400">
                      +{currentScorePreview.timedXpPotential} XP
                    </strong>
                  </>
                )}
              </span>
            ) : (
              <span className="truncate text-[10.5px] text-[var(--foreground-faint)]">
                Ajoutez une tâche
              </span>
            )}
          </div>

          {activeCooldownLeft > 0 && (
            <span className="shrink-0 font-mono text-[10px] font-semibold text-amber-400 tabular-nums">
              {activeCooldownLeft}s
            </span>
          )}
        </div>

        {/* 3 Clear Action Buttons: Fait / Non fait / Chronométrer */}
        <div className="grid grid-cols-3 gap-1.5">
          <motion.button
            type="button"
            disabled={!current || Boolean(current.done) || activeCooldownLeft > 0}
            onClick={() => current && applyTaskCompletion(current, true)}
            whileTap={{ scale: 0.96 }}
            style={
              current && !current.done && activeCooldownLeft <= 0
                ? {
                    backgroundColor: activeAccentHex,
                    color: "#0b0d12",
                  }
                : undefined
            }
            className={cn(
              "inline-flex h-8 cursor-pointer items-center justify-center gap-1 rounded-xl px-2 text-[11.5px] font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-35",
              (!current || current.done || activeCooldownLeft > 0) &&
                (isLight
                  ? "border border-black/10 bg-black/[0.04] text-slate-600"
                  : "border border-white/10 bg-white/[0.05] text-white/60")
            )}
          >
            <Check className="size-3.5 shrink-0" strokeWidth={2.6} />
            <span className="truncate">Fait</span>
          </motion.button>

          <motion.button
            type="button"
            disabled={!current || !current.done || activeCooldownLeft > 0}
            onClick={() => current && applyTaskCompletion(current, false)}
            whileTap={{ scale: 0.96 }}
            className={cn(
              "inline-flex h-8 cursor-pointer items-center justify-center gap-1 rounded-xl border px-2 text-[11.5px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-35",
              isLight
                ? "border-black/12 bg-white text-slate-800 hover:bg-black/5"
                : "border-white/14 bg-white/[0.06] text-white/90 hover:bg-white/12"
            )}
          >
            <XCircle className="size-3.5 shrink-0" />
            <span className="truncate">Non fait</span>
          </motion.button>

          <motion.button
            type="button"
            disabled={!current || activeCooldownLeft > 0}
            onClick={() => current && handleToggleTimer(current)}
            whileTap={{ scale: 0.96 }}
            className={cn(
              "inline-flex h-8 cursor-pointer items-center justify-center gap-1 rounded-xl border px-2 text-[11.5px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-35",
              currentTimer?.running
                ? "border-emerald-400/50 bg-emerald-500/18 text-emerald-400 hover:bg-emerald-500/25"
                : isLight
                  ? "border-black/12 bg-white text-slate-800 hover:bg-black/5"
                  : "border-white/14 bg-white/[0.06] text-white hover:bg-white/12"
            )}
          >
            {currentTimer?.running ? (
              <Pause className="size-3.5 shrink-0" />
            ) : (
              <Timer className="size-3.5 shrink-0" />
            )}
            <span className="truncate tabular-nums">
              {currentTimer?.running
                ? formatTimerClock(currentTimerSec)
                : currentTimer
                  ? "Reprendre"
                  : "Chrono"}
            </span>
          </motion.button>
        </div>
      </div>
    </div>
  );
}

export default VerificationSteps;
