"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  BellOff,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Coffee,
  ListChecks,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Target,
  Volume2,
  X,
} from "lucide-react";
import { getSubjectColor } from "../../lib/subjectColors";
import { playPomodoroSound, POMODORO_SOUNDS } from "../../lib/pomodoroSounds";
import {
  activatePomodoroFromRequest,
  applyPomodoroWizardConfig,
  finishPomodoroRound,
  getLengthsForState,
  getPomodoroModeLabel,
  getPomodoroRemainingSeconds,
  getPomodoroStoreSnapshot,
  pickPomodoroMode,
  POMODORO_MODES,
  resetPomodoroTimer,
  setPomodoroConcentrationOpen,
  setPomodoroTask,
  subscribePomodoroStore,
  togglePomodoroMuted,
  togglePomodoroRunning,
  type PomodoroActivationRequest,
  type PomodoroLengths,
  type PomodoroMode,
  type PomodoroRound,
} from "../../lib/pomodoroStore";
import { type SidebarThemePalette } from "../../types/sidebarTheme";
import {
  IntervalRingTimer,
  resolveIntervalColors,
} from "./interval-ring-timer";

export type {
  PomodoroActivationRequest,
  PomodoroLengths,
  PomodoroMode,
  PomodoroRound,
};

export interface PomodoroSubtaskOption {
  id: string;
  title: string;
  done: boolean;
}

export interface PomodoroTaskOption {
  id: string;
  title: string;
  subject?: string;
  columnId?: string;
  subtasks?: PomodoroSubtaskOption[];
}

export interface CrestlyPomodoroTimerProps {
  theme?: "light" | "dark";
  themePalette?: SidebarThemePalette;
  lengths?: Partial<PomodoroLengths>;
  rounds?: number;
  task?: string;
  availableTasks?: PomodoroTaskOption[];
  availableSubjects?: string[];
  week?: number[];
  dailyGoal?: number;
  accent?: string;
  breakAccent?: string;
  autoContinue?: boolean;
  sound?: boolean;
  activationRequest?: PomodoroActivationRequest | null;
  onRound?: (round: PomodoroRound) => void;
  onToggleTaskSubtask?: (taskId: string, subtaskId: string) => void;
  onToggleTaskComplete?: (taskId: string) => void;
  onCreateTaskFromTimer?: (payload: {
    title: string;
    subject: string;
    columnId: "backlog" | "progress";
  }) => { id: string; title: string; subject?: string } | void;
  onStartFocusWithTask?: (payload: {
    taskId?: string;
    taskLabel: string;
  }) => void;
  className?: string;
}

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
const MODES = POMODORO_MODES;
const DOW = ["Di", "Lu", "Ma", "Me", "Je", "Ve", "Sa"];
const WIZARD_PLAN_PRESETS = [
  { id: "2x45", label: "2 × 45 min", focus: 45, pause: 5, rounds: 2, tag: "Bloc intense" },
  { id: "3x25", label: "3 × 25 min", focus: 25, pause: 5, rounds: 3, tag: "Rythmé" },
  { id: "3x40", label: "3 × 40 min", focus: 40, pause: 10, rounds: 3, tag: "Endurance" },
];

const pad = (n: number) => String(n).padStart(2, "0");
const clock = (s: number) =>
  `${pad(Math.floor(s / 60))}:${pad(Math.floor(s % 60))}`;
const hm = (m: number) =>
  m < 60
    ? `${m}m`
    : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}`;
const modeName = getPomodoroModeLabel;

function onColour(hex: string) {
  const clean = hex.startsWith("#") && hex.length >= 7 ? hex : "#ff8a4c";
  const c = [1, 3, 5]
    .map((i) => parseInt(clean.slice(i, i + 2), 16) / 255)
    .map((x) =>
      x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
    );
  const L = 0.2126 * (c[0] ?? 0) + 0.7152 * (c[1] ?? 0) + 0.0722 * (c[2] ?? 0);
  return (L + 0.05) / 0.0629 >= 1.05 / (L + 0.05) ? "#0b0b0e" : "#ffffff";
}

const CSS = `
.cp-root{
  --background:#f5f5f2;
  --foreground:#12141a;
  --card:#ffffff;
  --card-foreground:#12141a;
  --muted:#ecece6;
  --muted-foreground:#525866;
  --border:rgba(18,20,26,0.1);
  --cp-focus-text:color-mix(in oklab,var(--cp-focus) 72%,var(--foreground));
  --cp-break-text:color-mix(in oklab,var(--cp-break) 72%,var(--foreground));
  --cp-tone:var(--cp-focus);--cp-tone-text:var(--cp-focus-text);
  --cp-glass:#ffffff;
  --cp-well:rgba(18,20,26,0.04);
  --cp-line:rgba(18,20,26,0.1);
  --cp-edge:rgba(18,20,26,0.1);
  --cp-shadow:0 24px 60px rgba(18,20,26,0.08);
  font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
  font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased;color-scheme:light;
}
.cp-root.dark{
  --background:#000000;
  --foreground:#ececee;
  --card:#0e0e11;
  --card-foreground:#ececee;
  --muted:#16161b;
  --muted-foreground:rgba(236,236,238,0.55);
  --border:rgba(255,255,255,0.08);
  --cp-edge:rgba(255,255,255,0.1);
  --cp-glass:#0e0e11;
  --cp-well:rgba(255,255,255,0.035);
  --cp-line:rgba(255,255,255,0.09);
  --cp-shadow:0 28px 70px rgba(0,0,0,0.8);
  color-scheme:dark;
}
.cp-root{--cp-on:var(--cp-focus-on)}
.cp-root[data-mode=short],.cp-root[data-mode=long]{--cp-tone:var(--cp-break);--cp-tone-text:var(--cp-break-text);--cp-on:var(--cp-break-on)}
.cp-glass{background:var(--cp-glass);-webkit-backdrop-filter:blur(22px) saturate(1.4);backdrop-filter:blur(22px) saturate(1.4)}
.cp-root :focus-visible{outline:2px solid var(--cp-tone);outline-offset:2px}
.cp-field{box-shadow:inset 0 0 0 1px var(--cp-line);transition:box-shadow .3s}
.cp-field:focus-within{box-shadow:inset 0 0 0 1.5px var(--cp-tone)}
.cp-field input:focus-visible{outline:0}
.cp-arc{transition:stroke-dashoffset .3s linear,stroke .8s ease}
.cp-arc.is-jump{transition:stroke-dashoffset .7s cubic-bezier(.22,1,.36,1),stroke .8s ease}
.cp-tick{stroke:var(--cp-line);transition:stroke .8s ease}
.cp-tick.on{stroke:color-mix(in oklab,var(--cp-tone) 60%,transparent)}
.cp-now{animation:cp-breathe 2.4s ease-in-out infinite}
@keyframes cp-breathe{50%{opacity:.45}}
@media (prefers-reduced-motion:reduce){.cp-now{animation:none}.cp-arc,.cp-arc.is-jump{transition:none}}
`;

function Digits({ text }: { text: string }) {
  return (
    <span className="inline-flex" aria-hidden="true">
      {text.split("").map((ch, i) => (
        <span
          key={i}
          className="relative inline-block overflow-hidden"
          style={{ width: ch === ":" ? "0.32em" : "0.6em" }}
        >
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={ch}
              className="inline-block w-full text-center"
              initial={{ y: "45%", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: "-45%", opacity: 0 }}
              transition={{ duration: 0.35, ease: EASE }}
            >
              {ch}
            </motion.span>
          </AnimatePresence>
        </span>
      ))}
    </span>
  );
}

export default function CrestlyPomodoroTimer({
  theme = "dark",
  themePalette,
  lengths: lengthsIn,
  rounds = 4,
  availableTasks = [],
  availableSubjects = [],
  dailyGoal = 100,
  accent,
  breakAccent,
  activationRequest = null,
  onToggleTaskSubtask,
  onToggleTaskComplete,
  onCreateTaskFromTimer,
  onStartFocusWithTask,
  className = "",
}: CrestlyPomodoroTimerProps) {
  const uid = useId();
  const isLight = theme === "light";
  const [completedFreeTasks, setCompletedFreeTasks] = useState<string[]>([]);

  const store = useSyncExternalStore(
    subscribePomodoroStore,
    getPomodoroStoreSnapshot,
    getPomodoroStoreSnapshot
  );

  const {
    mode,
    round,
    rounds: storeRounds,
    focusMinutes,
    breakMinutes,
    soundId,
    muted,
    task,
    selectedTaskId,
    endsAt,
    left,
    week,
    todayRounds: today,
    lastAnnouncement: say,
  } = store;
  const activeRounds = storeRounds || rounds;

  const { focusHex: resolvedAccent, breakHex: resolvedBreakAccent } =
    resolveIntervalColors(themePalette, isLight, accent, breakAccent);

  const edgeCss = themePalette
    ? themePalette.edgeRgb.replace(/ /g, ",")
    : "255,138,76";
  const hotCss = themePalette
    ? themePalette.hotRgb.replace(/ /g, ",")
    : "255,214,150";

  const baseLengths = getLengthsForState(focusMinutes, breakMinutes);
  const lengths: PomodoroLengths = {
    focus: baseLengths.focus,
    short: lengthsIn?.short ?? baseLengths.short,
    long: lengthsIn?.long ?? baseLengths.long,
  };

  const [now, setNow] = useState(() => Date.now());
  const [jump, setJump] = useState(false);
  const [tip, setTip] = useState<number | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [wizardTask, setWizardTask] = useState("");
  const [wizardTaskId, setWizardTaskId] = useState<string | null>(null);
  const [wizardSubjectFilter, setWizardSubjectFilter] = useState<string>("Tout");
  const [wizardCarouselIdx, setWizardCarouselIdx] = useState<number>(0);
  const [wizardFocus, setWizardFocus] = useState(focusMinutes === 25 && activeRounds === 4 ? 45 : focusMinutes || 45);
  const [wizardBreak, setWizardBreak] = useState(breakMinutes || 5);
  const [wizardRounds, setWizardRounds] = useState(focusMinutes === 25 && activeRounds === 4 ? 2 : activeRounds || 2);
  const [wizardSoundId, setWizardSoundId] = useState(soundId || 1);
  const [wizardMuted, setWizardMuted] = useState(muted);
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

  const openWizard = () => {
    const isFreshDefault = !task.trim() || (focusMinutes === 25 && activeRounds === 4);
    const nextFocus = isFreshDefault ? 45 : focusMinutes || 45;
    const nextRounds = isFreshDefault ? 2 : activeRounds || 2;
    const nextBreak = isFreshDefault ? 5 : breakMinutes || 5;
    const matchedIdx = WIZARD_PLAN_PRESETS.findIndex(
      (p) => p.focus === nextFocus && p.rounds === nextRounds
    );
    setWizardTask(task.trim());
    setWizardTaskId(selectedTaskId);
    setWizardSubjectFilter("Tout");
    setWizardCarouselIdx(matchedIdx >= 0 ? matchedIdx : 0);
    setWizardFocus(nextFocus);
    setWizardBreak(nextBreak);
    setWizardRounds(nextRounds);
    setWizardSoundId(soundId || 1);
    setWizardMuted(muted);
    setWizardStep(1);
    setWizardOpen(true);
  };

  const selectRhythmSlide = (nextIdx: number) => {
    const len = WIZARD_PLAN_PRESETS.length;
    const wrapped = ((nextIdx % len) + len) % len;
    const preset = WIZARD_PLAN_PRESETS[wrapped];
    setWizardCarouselIdx(wrapped);
    if (preset) {
      setWizardRounds(preset.rounds);
      setWizardFocus(preset.focus);
      setWizardBreak(preset.pause);
    }
  };

  useEffect(() => {
    if (!pickerOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!pickerRef.current?.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPickerOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [pickerOpen]);

  const total = lengths[mode] * 60;
  const running = endsAt !== null;
  const secs = getPomodoroRemainingSeconds(store, now);
  const shown = Math.ceil(secs - 0.001);

  const snap = useCallback(() => {
    setJump(true);
    window.setTimeout(() => setJump(false), 750);
  }, []);

  useEffect(() => {
    if (!activationRequest) return;
    activatePomodoroFromRequest(activationRequest);
    setNow(Date.now());
    snap();
  }, [activationRequest, snap]);

  const finish = useCallback(
    (completed: boolean) => {
      finishPomodoroRound(completed);
      setNow(Date.now());
      snap();
    },
    [snap]
  );

  useEffect(() => {
    if (endsAt === null) return;
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [endsAt]);

  const toggle = () => {
    if (endsAt === null && mode === "focus" && !task.trim()) {
      openWizard();
      return;
    }
    const ok = togglePomodoroRunning({
      onRequireTask: () => openWizard(),
      onStartFocusWithTask,
    });
    if (ok) {
      setNow(Date.now());
    }
  };

  const reset = () => {
    resetPomodoroTimer();
    snap();
  };

  const pick = (m: PomodoroMode) => {
    if (m === "focus") {
      pickPomodoroMode("focus", { openConcentration: true });
      snap();
      return;
    }
    if (m === mode) return;
    pickPomodoroMode(m);
    snap();
  };

  const prog = total ? secs / total : 0;

  const top = Math.max(dailyGoal, ...week, 1);
  const max = Math.ceil(top / 30) * 30;
  const d0 = new Date();
  const labels = week.map(
    (_, i) => DOW[(d0.getDay() - (week.length - 1 - i) + 70) % 7]
  );
  const weekTotal = week.reduce((a, b) => a + b, 0);
  const inCycle = ((round - 1) % activeRounds) + 1;

  const trimmedTask = task.trim();
  const activeTaskOption =
    availableTasks.find((item) => {
      if (selectedTaskId && item.id === selectedTaskId) return true;
      const expected = item.subject ? `${item.subject} · ${item.title}` : item.title;
      return (
        trimmedTask.length > 0 &&
        (expected === trimmedTask || item.title === trimmedTask)
      );
    }) ?? null;

  const isSessionActive = running || left < total;
  const activeSubtasks = activeTaskOption?.subtasks ?? [];
  const doneSubtasksCount = activeSubtasks.filter((st) => st.done).length;
  const hasActiveTask = trimmedTask.length > 0 || Boolean(activeTaskOption);
  const isActiveTaskDone = activeTaskOption
    ? activeTaskOption.columnId === "done"
    : trimmedTask.length > 0 && completedFreeTasks.includes(trimmedTask);

  const handleConfirmTaskDone = () => {
    if (!hasActiveTask) return;
    if (activeTaskOption && onToggleTaskComplete) {
      onToggleTaskComplete(activeTaskOption.id);
      return;
    }
    if (trimmedTask) {
      setCompletedFreeTasks((prev) =>
        prev.includes(trimmedTask)
          ? prev.filter((item) => item !== trimmedTask)
          : [...prev, trimmedTask]
      );
    }
  };

  const handleExitActiveTask = () => {
    if (!hasActiveTask && !isSessionActive) return;
    if (isSessionActive) {
      resetPomodoroTimer();
      setNow(Date.now());
      snap();
    }
    setPomodoroTask("", null);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="w-full">
        <section
          className={`cp-root ${theme === "dark" ? "dark" : ""} cp-glass relative w-full max-w-5xl rounded-[26px] border p-5 text-[var(--foreground)] transition-[border-color,box-shadow] duration-500 sm:p-6 ${className}`}
          data-mode={mode}
          style={
            {
              "--cp-focus": resolvedAccent,
              "--cp-break": resolvedBreakAccent,
              "--cp-focus-on": onColour(resolvedAccent),
              "--cp-break-on": onColour(resolvedBreakAccent),
              borderColor: `rgba(${edgeCss}, 0.22)`,
              boxShadow: isLight
                ? "0 20px 50px rgba(18, 20, 26, 0.08)"
                : `0 28px 70px rgba(0,0,0,0.8), inset 0 1px 0 rgba(${hotCss}, 0.12)`,
            } as CSSProperties
          }
          aria-label="Chronomètre Pomodoro de révision"
        >
          <style>{CSS}</style>
          <span className="sr-only" aria-live="polite">
            {say}
          </span>

        <AnimatePresence mode="wait" initial={false}>
        {wizardOpen ? (
          <motion.div
            key="pomodoro-setup-wizard"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.24, ease: EASE }}
            className="flex min-h-[360px] flex-col justify-between gap-4"
          >
            {/* Wizard Top Header + Stepper */}
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-[var(--foreground)] sm:text-[26px]">
                    {wizardStep === 1
                      ? "Que révisons-nous ?"
                      : wizardStep === 2
                        ? "Focus, pause & intervalles"
                        : "Choisissez votre sonnerie"}
                  </h2>
                  <p className="mt-0.5 text-[13px] text-[var(--muted-foreground)]">
                    {wizardStep === 1
                      ? "Sélectionnez une tâche ou une matière pour démarrer la session."
                      : wizardStep === 2
                        ? "Choisissez un rythme prédéfini ou réglez vos propres durées et intervalles."
                        : "Sélectionnez le signal audio de fin de session avant de passer en plein écran."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setWizardOpen(false)}
                  aria-label="Fermer l'assistant de session"
                  className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-full bg-[var(--cp-well)] text-[var(--muted-foreground)] shadow-[inset_0_0_0_1px_var(--cp-line)] transition-colors hover:text-[var(--foreground)]"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {[
                  { n: 1 as const, label: "1. Tâche" },
                  { n: 2 as const, label: "2. Rythme" },
                  { n: 3 as const, label: "3. Sonnerie" },
                ].map((st) => {
                  const done = wizardStep > st.n;
                  const current = wizardStep === st.n;
                  return (
                    <button
                      key={st.n}
                      type="button"
                      disabled={st.n > 1 && availableTasks.length > 0 && !wizardTask.trim()}
                      onClick={() => setWizardStep(st.n)}
                      className={`flex cursor-pointer flex-col gap-1.5 text-left transition-opacity disabled:cursor-not-allowed disabled:opacity-40`}
                    >
                      <span
                        className={`h-1.5 w-full rounded-full transition-colors ${
                          done || current ? "bg-[var(--cp-focus)]" : "bg-[var(--cp-line)]"
                        }`}
                      />
                      <span
                        className={`text-[11.5px] font-semibold ${
                          current
                            ? "text-[var(--foreground)]"
                            : done
                              ? "text-[var(--cp-tone-text)]"
                              : "text-[var(--muted-foreground)]"
                        }`}
                      >
                        {st.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step Body */}
            <div className="flex-1">
              {wizardStep === 1 && (() => {
                // Uniquement les matières présentes dans les tâches existantes
                const taskSubjects = Array.from(
                  new Set([
                    ...availableSubjects.filter((s) =>
                      availableTasks.some(
                        (t) => (t.subject ?? "").trim().toLowerCase() === s.trim().toLowerCase()
                      )
                    ),
                    ...availableTasks
                      .map((t) => t.subject?.trim())
                      .filter((s): s is string => Boolean(s)),
                  ])
                );
                const filteredTasks =
                  wizardSubjectFilter === "Tout"
                    ? availableTasks
                    : availableTasks.filter(
                        (t) =>
                          (t.subject ?? "").trim().toLowerCase() ===
                          wizardSubjectFilter.trim().toLowerCase()
                      );
                return (
                  <div className="space-y-3.5">
                    {taskSubjects.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setWizardSubjectFilter("Tout")}
                          className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-[12px] font-semibold transition-colors ${
                            wizardSubjectFilter === "Tout"
                              ? "border-transparent bg-[var(--cp-focus)] text-[var(--cp-focus-on)]"
                              : "border-[var(--cp-line)] bg-[var(--cp-well)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                          }`}
                        >
                          <span>Tout</span>
                          <span className="font-mono text-[10.5px] opacity-75">
                            {availableTasks.length}
                          </span>
                        </button>
                        {taskSubjects.map((sub) => {
                          const active = wizardSubjectFilter === sub;
                          const subTok = getSubjectColor(sub);
                          const subHex = isLight ? subTok.lightHex : subTok.hex;
                          return (
                            <button
                              key={sub}
                              type="button"
                              onClick={() => setWizardSubjectFilter(sub)}
                              style={
                                active
                                  ? {
                                      borderColor: `${subHex}77`,
                                      backgroundColor: `${subHex}1f`,
                                      color: subHex,
                                    }
                                  : undefined
                              }
                              className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-[12px] font-medium transition-colors ${
                                active
                                  ? "font-semibold"
                                  : "border-[var(--cp-line)] bg-[var(--cp-well)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className="size-2 shrink-0 rounded-full"
                                style={{ backgroundColor: subHex }}
                              />
                              <span>{sub}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div className="no-scrollbar grid max-h-[250px] gap-2.5 overflow-y-auto pr-0.5 sm:grid-cols-2">
                      {filteredTasks.length > 0 ? (
                        filteredTasks.map((item) => {
                          const label = item.subject
                            ? `${item.subject} · ${item.title}`
                            : item.title;
                          const active =
                            wizardTaskId === item.id || wizardTask.trim() === label;
                          const colLabel =
                            item.columnId === "progress"
                              ? "En cours"
                              : "À faire";
                          const subName = item.subject?.trim() || "Général";
                          const subTok = getSubjectColor(subName);
                          const subHex = isLight ? subTok.lightHex : subTok.hex;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                setWizardTask(label);
                                setWizardTaskId(item.id);
                              }}
                              className={`flex cursor-pointer flex-col items-start gap-1.5 rounded-2xl border p-3.5 text-left transition-all ${
                                active
                                  ? "border-[var(--cp-focus)] bg-[var(--cp-focus)]/10 shadow-[0_0_0_1px_var(--cp-focus)]"
                                  : "border-[var(--cp-line)] bg-[var(--cp-well)] hover:border-[var(--muted-foreground)]/40"
                              }`}
                            >
                              <div className="flex w-full items-center justify-between gap-2">
                                <span
                                  className="inline-flex min-w-0 items-center gap-1.5 rounded-md border px-1.5 py-0.5 text-[10.5px] font-semibold"
                                  style={{
                                    borderColor: `${subHex}45`,
                                    backgroundColor: `${subHex}16`,
                                    color: subHex,
                                  }}
                                >
                                  <span
                                    aria-hidden="true"
                                    className="size-1.5 shrink-0 rounded-full"
                                    style={{ backgroundColor: subHex }}
                                  />
                                  <span className="truncate">{subName}</span>
                                </span>
                                <span className="shrink-0 text-[10.5px] text-[var(--muted-foreground)]">
                                  {colLabel}
                                </span>
                              </div>
                              <span className="line-clamp-2 text-[13.5px] font-semibold text-[var(--foreground)]">
                                {item.title}
                              </span>
                            </button>
                          );
                        })
                      ) : (
                        <div className="col-span-full flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--cp-line)] bg-[var(--cp-well)] px-4 py-8 text-center">
                          <p className="text-[13px] font-medium text-[var(--foreground)]">
                            Aucune tâche active dans cette vue
                          </p>
                          <p className="mt-1 text-[12px] text-[var(--muted-foreground)]">
                            Ajoutez une tâche dans le tableau Kanban ci-dessus ou continuez directement pour lancer une séance libre.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {wizardStep === 2 && (() => {
                const activeSlide = WIZARD_PLAN_PRESETS[wizardCarouselIdx] ?? WIZARD_PLAN_PRESETS[0];
                const matchesSlide =
                  wizardRounds === activeSlide.rounds &&
                  wizardFocus === activeSlide.focus;
                const totalEst =
                  wizardRounds * wizardFocus +
                  Math.max(0, wizardRounds - 1) * wizardBreak;

                return (
                  <div className="space-y-4">
                    {/* Carrousel de rythme modifiable directement par écrit */}
                    <div className="rounded-2xl border border-[var(--cp-line)] bg-[var(--cp-well)] p-4">
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <span className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                          Rythme de concentration
                        </span>
                        <div className="flex items-center gap-2 text-[11.5px]">
                          <span className="font-semibold text-[var(--cp-tone-text)]">
                            {matchesSlide ? activeSlide.tag : "Personnalisé"}
                          </span>
                          <span className="text-[var(--muted-foreground)]">·</span>
                          <span className="font-mono font-medium text-[var(--muted-foreground)] tabular-nums">
                            ≈ {hm(totalEst)}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 sm:gap-3">
                        <button
                          type="button"
                          onClick={() => selectRhythmSlide(wizardCarouselIdx - 1)}
                          aria-label="Rythme précédent"
                          className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-xl border border-[var(--cp-line)] bg-[var(--card)] text-[var(--foreground)] transition-colors hover:border-[var(--muted-foreground)]/50"
                        >
                          <ChevronLeft size={16} />
                        </button>

                        <motion.div
                          key={wizardCarouselIdx}
                          drag="x"
                          dragConstraints={{ left: 0, right: 0 }}
                          dragElastic={0.18}
                          onDragEnd={(_e, info) => {
                            if (info.offset.x < -36) {
                              selectRhythmSlide(wizardCarouselIdx + 1);
                            } else if (info.offset.x > 36) {
                              selectRhythmSlide(wizardCarouselIdx - 1);
                            }
                          }}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.2, ease: EASE }}
                          className="flex flex-1 flex-wrap items-center justify-center gap-2.5 rounded-2xl border border-[var(--cp-focus)]/45 bg-[var(--card)] px-3 py-3.5 shadow-xs"
                        >
                          <div className="flex items-center gap-1 rounded-xl border border-[var(--cp-line)] bg-[var(--cp-well)] px-2 py-1">
                            <button
                              type="button"
                              onClick={() => setWizardRounds((r) => Math.max(1, r - 1))}
                              aria-label="Diminuer le nombre de cycles"
                              className="grid size-7 cursor-pointer place-items-center rounded-lg text-sm font-bold text-[var(--muted-foreground)] hover:bg-[var(--card)] hover:text-[var(--foreground)]"
                            >
                              −
                            </button>
                            <input
                              type="number"
                              min={1}
                              max={12}
                              value={wizardRounds}
                              onChange={(e) => {
                                const n = parseInt(e.target.value, 10);
                                if (!Number.isNaN(n)) {
                                  setWizardRounds(Math.max(1, Math.min(12, n)));
                                }
                              }}
                              aria-label="Nombre de cycles"
                              className="w-10 bg-transparent text-center font-mono text-[22px] font-bold text-[var(--foreground)] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => setWizardRounds((r) => Math.min(12, r + 1))}
                              aria-label="Augmenter le nombre de cycles"
                              className="grid size-7 cursor-pointer place-items-center rounded-lg text-sm font-bold text-[var(--muted-foreground)] hover:bg-[var(--card)] hover:text-[var(--foreground)]"
                            >
                              +
                            </button>
                          </div>

                          <span className="font-mono text-lg font-bold text-[var(--muted-foreground)]">
                            ×
                          </span>

                          <div className="flex items-center gap-1 rounded-xl border border-[var(--cp-line)] bg-[var(--cp-well)] px-2 py-1">
                            <button
                              type="button"
                              onClick={() => setWizardFocus((v) => Math.max(5, v - 5))}
                              aria-label="Diminuer la durée de focus"
                              className="grid size-7 cursor-pointer place-items-center rounded-lg text-sm font-bold text-[var(--muted-foreground)] hover:bg-[var(--card)] hover:text-[var(--foreground)]"
                            >
                              −
                            </button>
                            <input
                              type="number"
                              min={1}
                              max={180}
                              value={wizardFocus}
                              onChange={(e) => {
                                const n = parseInt(e.target.value, 10);
                                if (!Number.isNaN(n)) {
                                  setWizardFocus(Math.max(1, Math.min(180, n)));
                                }
                              }}
                              aria-label="Durée de concentration en minutes"
                              className="w-14 bg-transparent text-center font-mono text-[22px] font-bold text-[var(--foreground)] focus:outline-none"
                            />
                            <span className="pr-1 text-[13px] font-semibold text-[var(--muted-foreground)]">
                              min
                            </span>
                            <button
                              type="button"
                              onClick={() => setWizardFocus((v) => Math.min(180, v + 5))}
                              aria-label="Augmenter la durée de focus"
                              className="grid size-7 cursor-pointer place-items-center rounded-lg text-sm font-bold text-[var(--muted-foreground)] hover:bg-[var(--card)] hover:text-[var(--foreground)]"
                            >
                              +
                            </button>
                          </div>
                        </motion.div>

                        <button
                          type="button"
                          onClick={() => selectRhythmSlide(wizardCarouselIdx + 1)}
                          aria-label="Rythme suivant"
                          className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-xl border border-[var(--cp-line)] bg-[var(--card)] text-[var(--foreground)] transition-colors hover:border-[var(--muted-foreground)]/50"
                        >
                          <ChevronRight size={16} />
                        </button>
                      </div>

                      <div className="mt-3 flex items-center justify-center gap-2">
                        {WIZARD_PLAN_PRESETS.map((preset, idx) => {
                          const isCurrent = idx === wizardCarouselIdx;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => selectRhythmSlide(idx)}
                              aria-label={`Rythme ${preset.label}`}
                              className={`cursor-pointer rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold transition-all ${
                                isCurrent
                                  ? "bg-[var(--cp-focus)] text-[var(--cp-focus-on)]"
                                  : "bg-[var(--card)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                              }`}
                            >
                              {preset.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Pauses modifiables */}
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--cp-line)] bg-[var(--cp-well)] p-4">
                      <div className="flex items-center gap-2.5">
                        <div className="grid size-9 place-items-center rounded-xl border border-[var(--cp-line)] bg-[var(--card)] text-[var(--cp-break-text)]">
                          <Coffee size={16} />
                        </div>
                        <div>
                          <div className="text-[13px] font-semibold text-[var(--foreground)]">
                            Pauses
                          </div>
                          <div className="text-[11.5px] text-[var(--muted-foreground)]">
                            Durée de récupération entre les cycles (en minutes)
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 rounded-xl border border-[var(--cp-line)] bg-[var(--card)] px-2 py-1">
                        <button
                          type="button"
                          onClick={() => setWizardBreak((v) => Math.max(1, v - 1))}
                          aria-label="Diminuer la durée de pause"
                          className="grid size-8 cursor-pointer place-items-center rounded-lg font-bold text-[var(--muted-foreground)] hover:bg-[var(--cp-well)] hover:text-[var(--foreground)]"
                        >
                          −
                        </button>
                        <input
                          type="number"
                          min={1}
                          max={60}
                          value={wizardBreak}
                          onChange={(e) => {
                            const n = parseInt(e.target.value, 10);
                            if (!Number.isNaN(n)) {
                              setWizardBreak(Math.max(1, Math.min(60, n)));
                            }
                          }}
                          aria-label="Durée de pause en minutes"
                          className="w-12 bg-transparent text-center font-mono text-[19px] font-bold text-[var(--foreground)] focus:outline-none"
                        />
                        <span className="pr-1 text-[12px] font-semibold text-[var(--muted-foreground)]">
                          min
                        </span>
                        <button
                          type="button"
                          onClick={() => setWizardBreak((v) => Math.min(60, v + 1))}
                          aria-label="Augmenter la durée de pause"
                          className="grid size-8 cursor-pointer place-items-center rounded-lg font-bold text-[var(--muted-foreground)] hover:bg-[var(--cp-well)] hover:text-[var(--foreground)]"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {wizardStep === 3 && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--cp-line)] bg-[var(--cp-well)] px-4 py-3 text-[13px]">
                    <div className="min-w-0">
                      <span className="font-semibold text-[var(--foreground)]">
                        {wizardTask.trim()}
                      </span>
                      <span className="mx-2 text-[var(--muted-foreground)]">·</span>
                      <span className="font-mono text-[12.5px] font-semibold text-[var(--cp-tone-text)]">
                        {wizardRounds} × {wizardFocus} min
                      </span>
                      <span className="text-[var(--muted-foreground)]">
                        {" "}
                        / {wizardBreak} min pause
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setWizardMuted((m) => !m)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--cp-line)] bg-[var(--card)] px-3 py-1 text-[11.5px] font-semibold text-[var(--foreground)]"
                    >
                      {wizardMuted ? <BellOff size={13} /> : <Bell size={13} />}
                      <span>{wizardMuted ? "Silencieux" : "Sonnerie active"}</span>
                    </button>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    {POMODORO_SOUNDS.map((s) => {
                      const active = wizardSoundId === s.id;
                      return (
                        <div
                          key={s.id}
                          className={`flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 transition-all ${
                            active
                              ? "border-[var(--cp-focus)] bg-[var(--cp-focus)]/12 shadow-[0_0_0_1px_var(--cp-focus)]"
                              : "border-[var(--cp-line)] bg-[var(--cp-well)] hover:border-[var(--muted-foreground)]/40"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setWizardSoundId(s.id);
                              setWizardMuted(false);
                              playPomodoroSound(s.id);
                            }}
                            className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left focus-visible:outline-none"
                          >
                            <span
                              className={`grid size-6 shrink-0 place-items-center rounded-full font-mono text-[11px] font-bold ${
                                active
                                  ? "bg-[var(--cp-focus)] text-[var(--cp-focus-on)]"
                                  : "bg-[var(--card)] text-[var(--muted-foreground)]"
                              }`}
                            >
                              {active ? <Check size={12} strokeWidth={2.5} /> : s.id}
                            </span>
                            <span className="truncate text-[13px] font-medium text-[var(--foreground)]">
                              {s.name}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setWizardSoundId(s.id);
                              playPomodoroSound(s.id);
                            }}
                            aria-label={`Écouter ${s.name}`}
                            className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[var(--cp-line)] bg-[var(--card)] px-2 text-[11px] font-semibold text-[var(--foreground)] hover:opacity-80"
                          >
                            <Volume2 size={12} />
                            <span>Écouter</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Footer Controls */}
            <div className="flex items-center justify-between gap-3 border-t border-[var(--cp-line)] pt-4">
              <button
                type="button"
                onClick={() => {
                  if (wizardStep === 1) {
                    setWizardOpen(false);
                  } else {
                    setWizardStep((s) => (s === 3 ? 2 : 1));
                  }
                }}
                className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--cp-well)] px-4 text-[13px] font-semibold text-[var(--foreground)] shadow-[inset_0_0_0_1px_var(--cp-line)] transition-opacity hover:opacity-90"
              >
                <ArrowLeft size={15} />
                <span>{wizardStep === 1 ? "Annuler" : "Précédent"}</span>
              </button>

              {wizardStep < 3 ? (
                <button
                  type="button"
                  disabled={wizardStep === 1 && availableTasks.length > 0 && !wizardTask.trim()}
                  onClick={() => {
                    if (wizardStep === 1) {
                      if (availableTasks.length > 0 && !wizardTask.trim()) return;
                      if (!wizardTask.trim()) setWizardTask("Séance libre");
                    }
                    setWizardStep((s) => (s === 1 ? 2 : 3));
                  }}
                  className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--cp-focus)] px-5 text-[13px] font-semibold text-[var(--cp-focus-on)] transition-all hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <span>Continuer</span>
                  <ArrowRight size={15} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    const cleanLabel = wizardTask.trim() || "Séance libre";
                    applyPomodoroWizardConfig({
                      task: cleanLabel,
                      selectedTaskId: wizardTaskId,
                      focusMinutes: wizardFocus,
                      breakMinutes: wizardBreak,
                      rounds: wizardRounds,
                      soundId: wizardSoundId,
                      muted: wizardMuted,
                      autoStart: true,
                    });
                    if (cleanLabel) {
                      onStartFocusWithTask?.({
                        taskId: wizardTaskId ?? undefined,
                        taskLabel: cleanLabel,
                      });
                    }
                    setWizardOpen(false);
                    setNow(Date.now());
                    snap();
                  }}
                  className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-full bg-[var(--cp-focus)] px-6 text-[13.5px] font-semibold text-[var(--cp-focus-on)] shadow-[0_12px_26px_-10px_var(--cp-focus)] transition-all hover:brightness-105"
                >
                  <Play size={16} strokeWidth={2.2} />
                  <span>Démarrer en plein écran</span>
                </button>
              )}
            </div>
          </motion.div>
        ) : (
        <motion.div
          key="pomodoro-main-dashboard"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: EASE }}
          className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] md:gap-8"
        >
          {/* Left: Countdown Ring + Mode Switcher + Controls */}
          <div className="flex flex-col items-center">
            <div
              className="relative grid w-full max-w-sm grid-cols-3 rounded-full bg-[var(--cp-well)] p-1 shadow-[inset_0_0_0_1px_var(--cp-line)]"
              role="radiogroup"
              aria-label="Mode du chronomètre"
            >
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={mode === m.id}
                  onClick={() => pick(m.id)}
                  className={`relative h-9 cursor-pointer rounded-full px-2 text-[12.5px] font-semibold transition-colors duration-300 ${
                    mode === m.id
                      ? "text-[var(--cp-on)]"
                      : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                  }`}
                >
                  {mode === m.id && (
                    <motion.span
                      layoutId={`${uid}-thumb`}
                      className="absolute inset-0 rounded-full bg-[var(--cp-tone)] shadow-[0_6px_16px_-8px_var(--cp-tone)]"
                      transition={{ type: "spring", bounce: 0, duration: 0.45 }}
                    />
                  )}
                  <span className="relative whitespace-nowrap">{m.label}</span>
                </button>
              ))}
            </div>

            <IntervalRingTimer
              mode={mode}
              progress={prog}
              currentRound={round}
              totalRounds={activeRounds}
              focusMinutes={lengths.focus}
              breakMinutes={lengths.short}
              longBreakMinutes={lengths.long}
              focusColor={resolvedAccent}
              breakColor={resolvedBreakAccent}
              statusLabel={
                running
                  ? modeName(mode)
                  : shown < total
                    ? "En pause"
                    : modeName(mode)
              }
              digitsNode={<Digits text={clock(shown)} />}
              subtitle={`Cycle ${inCycle} sur ${activeRounds}`}
              size={272}
              animateJump={jump}
              trackColor="var(--cp-well)"
              tickColor="var(--cp-line)"
              textPrimaryColor="var(--foreground)"
              textMutedColor="var(--muted-foreground)"
              className="mt-4 w-full max-w-[258px]"
              ariaLabel={`${modeName(mode)}: ${clock(shown)} restant`}
            />

            <div className="mt-4 flex items-center gap-3">
              <button
                type="button"
                onClick={reset}
                disabled={!running && left >= total}
                aria-label="Réinitialiser la session"
                className="grid h-10 w-10 cursor-pointer place-items-center rounded-full bg-[var(--cp-well)] text-[var(--foreground)] opacity-85 shadow-[inset_0_0_0_1px_var(--cp-line)] transition-opacity hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <RotateCcw size={17} strokeWidth={1.8} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={toggle}
                className="inline-flex h-11 min-w-[152px] cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--cp-tone)] px-6 text-[14px] font-semibold text-[var(--cp-on)] shadow-[0_12px_24px_-12px_var(--cp-tone)] transition-[background-color,filter] duration-500 hover:brightness-105"
              >
                {running ? (
                  <Pause size={17} strokeWidth={2} aria-hidden="true" />
                ) : (
                  <Play size={17} strokeWidth={2} aria-hidden="true" />
                )}
                {running ? "Pause" : left < total ? "Reprendre" : "Démarrer"}
              </button>
              <button
                type="button"
                onClick={() => finish(false)}
                aria-label={
                  mode === "focus"
                    ? "Passer à la pause"
                    : "Passer à la concentration"
                }
                className="grid h-10 w-10 cursor-pointer place-items-center rounded-full bg-[var(--cp-well)] text-[var(--foreground)] opacity-85 shadow-[inset_0_0_0_1px_var(--cp-line)] transition-opacity hover:opacity-100"
              >
                <SkipForward size={17} strokeWidth={1.8} aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Right: Header (Concentration + Bell + Exit X) + Task Completion + Subtasks + Weekly Focus */}
          <div className="flex min-w-0 flex-col gap-3">
            <div className="flex items-center justify-end gap-1">
              <div className="mr-1.5 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPomodoroConcentrationOpen(true)}
                  aria-label="Ouvrir le mode Concentration plein écran"
                  title="Mode Concentration plein écran"
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-[11.5px] font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--cp-well)] hover:text-[var(--foreground)]"
                >
                  <Maximize2 size={15} strokeWidth={1.8} aria-hidden="true" />
                  <span className="hidden sm:inline">Concentration</span>
                </button>
                <button
                  type="button"
                  aria-pressed={!muted}
                  aria-label="Sonnerie de fin de session"
                  title="Sonnerie de fin de session"
                  onClick={() => togglePomodoroMuted()}
                  className="grid h-9 w-9 flex-none cursor-pointer place-items-center rounded-full text-[var(--muted-foreground)] transition-colors hover:bg-[var(--cp-well)] hover:text-[var(--foreground)]"
                >
                  {muted ? (
                    <BellOff size={17} strokeWidth={1.8} aria-hidden="true" />
                  ) : (
                    <Bell size={17} strokeWidth={1.8} aria-hidden="true" />
                  )}
                </button>
              </div>
              <button
                type="button"
                onClick={handleExitActiveTask}
                disabled={!hasActiveTask && !isSessionActive}
                aria-label="Quitter la tâche en cours"
                title={
                  hasActiveTask || isSessionActive
                    ? "Quitter la tâche en cours"
                    : "Aucune tâche active"
                }
                className="grid h-9 w-9 flex-none cursor-pointer place-items-center rounded-full bg-[var(--cp-well)] text-[var(--muted-foreground)] shadow-[inset_0_0_0_1px_var(--cp-line)] transition-colors hover:bg-rose-500/12 hover:text-rose-500 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-[var(--cp-well)] disabled:hover:text-[var(--muted-foreground)]"
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>

            {/* Active Task Card with Direct Completion Confirmation */}
            <AnimatePresence initial={false}>
              {hasActiveTask && (
                <motion.div
                  key={`active-task-${activeTaskOption?.id ?? trimmedTask}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.2, ease: EASE }}
                  className={`flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 transition-colors ${
                    isActiveTaskDone
                      ? isLight
                        ? "border-emerald-500/35 bg-emerald-50 text-emerald-950"
                        : "border-emerald-500/35 bg-emerald-500/12 text-emerald-50"
                      : "border-[var(--cp-line)] bg-[var(--cp-well)] text-[var(--foreground)]"
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    {isActiveTaskDone ? (
                      <CheckCircle2
                        size={17}
                        className="shrink-0 text-emerald-500"
                        aria-hidden="true"
                      />
                    ) : (
                      <Target
                        size={16}
                        className="shrink-0 text-[var(--cp-tone-text)]"
                        aria-hidden="true"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p
                        className={`truncate text-[12.5px] font-semibold leading-tight ${
                          isActiveTaskDone ? "line-through opacity-75" : ""
                        }`}
                      >
                        {activeTaskOption?.title ?? trimmedTask}
                      </p>
                      <p
                        className={`mt-0.5 truncate text-[11px] font-medium ${
                          isActiveTaskDone
                            ? isLight
                              ? "text-emerald-700"
                              : "text-emerald-300"
                            : "text-[var(--muted-foreground)]"
                        }`}
                      >
                        {isActiveTaskDone
                          ? "Tâche confirmée comme terminée"
                          : activeTaskOption?.subject
                            ? activeTaskOption.subject
                            : "Tâche en cours"}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleConfirmTaskDone}
                    aria-pressed={isActiveTaskDone}
                    className={`inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[11.5px] font-semibold whitespace-nowrap transition-colors ${
                      isActiveTaskDone
                        ? isLight
                          ? "border-emerald-500/40 bg-white text-emerald-700 hover:bg-emerald-100/70"
                          : "border-emerald-500/40 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30"
                        : isLight
                          ? "border-emerald-600/30 bg-emerald-600 text-white hover:bg-emerald-700"
                          : "border-emerald-500/40 bg-emerald-500 text-emerald-950 hover:bg-emerald-400"
                    }`}
                  >
                    <Check size={13} strokeWidth={2.5} aria-hidden="true" />
                    <span>
                      {isActiveTaskDone ? "Terminée" : "Terminer la tâche"}
                    </span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Interactive Subtasks Checklist when selected task has subtasks */}
            <AnimatePresence initial={false}>
              {activeTaskOption && activeSubtasks.length > 0 && (
                <motion.div
                  key={`subtasks-${activeTaskOption.id}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.2, ease: EASE }}
                  className="rounded-2xl bg-[var(--cp-well)] p-3 shadow-[inset_0_0_0_1px_var(--cp-line)]"
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--foreground)]">
                      <ListChecks
                        size={14}
                        className="text-[var(--cp-tone-text)]"
                        aria-hidden="true"
                      />
                      <span>Sous-tâches de la tâche en cours</span>
                    </div>
                    <span className="font-mono text-[11px] font-semibold text-[var(--muted-foreground)] tabular-nums">
                      {doneSubtasksCount}/{activeSubtasks.length}
                    </span>
                  </div>

                  <div className="mb-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--cp-line)]">
                    <div
                      className="h-full rounded-full bg-[var(--cp-tone)] transition-all duration-300"
                      style={{
                        width: `${Math.round(
                          (doneSubtasksCount / activeSubtasks.length) * 100
                        )}%`,
                      }}
                    />
                  </div>

                  <div className="no-scrollbar max-h-36 space-y-1.5 overflow-y-auto pr-0.5">
                    {activeSubtasks.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() =>
                          onToggleTaskSubtask?.(activeTaskOption.id, st.id)
                        }
                        className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--cp-line)] bg-[var(--card)]/70 px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-[var(--card)]"
                      >
                        <span
                          className={`flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors ${
                            st.done
                              ? "border-emerald-500 bg-emerald-500 text-white"
                              : "border-[var(--muted-foreground)]/50 bg-transparent"
                          }`}
                        >
                          {st.done && <Check size={10} strokeWidth={2.8} />}
                        </span>
                        <span
                          className={`min-w-0 flex-1 truncate ${
                            st.done
                              ? "text-[var(--muted-foreground)] line-through opacity-70"
                              : "font-medium text-[var(--foreground)]"
                          }`}
                        >
                          {st.title}
                        </span>
                      </button>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Weekly Focus Bar Chart */}
            <div className="flex flex-1 flex-col rounded-[20px] bg-[var(--cp-well)] p-4 shadow-[inset_0_0_0_1px_var(--cp-line)]">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[12px] font-semibold text-[var(--muted-foreground)]">
                  Concentration cette semaine
                </span>
                <span className="text-[12px] font-semibold text-[var(--foreground)]">
                  {hm(weekTotal)} · {today} {today <= 1 ? "cycle" : "cycles"}{" "}
                  aujourd&apos;hui
                </span>
              </div>
              <div
                className="relative mt-3 min-h-[105px] flex-1"
                onPointerLeave={() => setTip(null)}
              >
                <motion.div
                  aria-hidden="true"
                  className="absolute inset-x-0 z-[1] border-t border-dashed border-[var(--cp-focus-text)] opacity-60"
                  style={{
                    bottom: `calc(20px + (100% - 20px) * ${dailyGoal / max})`,
                  }}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.8, ease: EASE, delay: 0.3 }}
                >
                  <span className="absolute -top-[18px] right-0 text-[10px] font-semibold text-[var(--cp-focus-text)]">
                    objectif {hm(dailyGoal)}
                  </span>
                </motion.div>
                <div
                  className="absolute inset-0 grid grid-cols-7 gap-2"
                  role="group"
                  aria-label="Minutes de concentration sur 7 jours"
                >
                  {week.map((v, i) => {
                    const isToday = i === week.length - 1;
                    return (
                      <button
                        key={i}
                        type="button"
                        className="group relative flex h-full cursor-pointer flex-col items-center justify-end gap-1.5 rounded-lg"
                        aria-label={`${isToday ? "Aujourd'hui" : labels[i]}: ${hm(v)}`}
                        onPointerEnter={() => setTip(i)}
                        onFocus={() => setTip(i)}
                        onBlur={() => setTip(null)}
                      >
                        <span className="relative flex w-full max-w-[26px] flex-1 items-end">
                          <motion.i
                            className={`block w-full rounded-[7px] ${
                              isToday
                                ? "bg-[var(--cp-focus)]"
                                : isLight
                                  ? "bg-black/[0.12] group-hover:bg-black/[0.2]"
                                  : "bg-white/[0.14] group-hover:bg-white/[0.24]"
                            }`}
                            initial={{ height: 0 }}
                            animate={{
                              height: `${Math.max(4, (v / max) * 100)}%`,
                            }}
                            transition={{
                              duration: 0.7,
                              ease: EASE,
                              delay: 0.1 + i * 0.05,
                            }}
                          />
                        </span>
                        <small
                          className={`h-[14px] text-[11px] font-semibold leading-[14px] ${
                            isToday
                              ? "text-[var(--foreground)]"
                              : "text-[var(--muted-foreground)]"
                          }`}
                        >
                          {labels[i]}
                        </small>
                      </button>
                    );
                  })}
                </div>
                <AnimatePresence>
                  {tip !== null && (
                    <motion.span
                      key="tip"
                      className={`pointer-events-none absolute z-[2] -translate-x-1/2 whitespace-nowrap rounded-lg px-2 py-1 text-[11px] font-semibold shadow-md ${
                        isLight
                          ? "bg-[#12141a] text-white"
                          : "bg-white text-black"
                      }`}
                      style={{
                        left: `${((tip + 0.5) / 7) * 100}%`,
                        bottom: `calc(26px + (100% - 20px) * ${Math.min(1, week[tip] / max)})`,
                      }}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.15 }}
                    >
                      {hm(week[tip])}
                    </motion.span>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </motion.div>
        )}
        </AnimatePresence>
        </section>
      </div>
    </MotionConfig>
  );
}
