import { playPomodoroSound } from "./pomodoroSounds";

export type PomodoroMode = "focus" | "short" | "long";

export type PomodoroLengths = Record<PomodoroMode, number>;

export interface PomodoroRound {
  mode: PomodoroMode;
  minutes: number;
  task: string;
  completed: boolean;
}

export interface PomodoroActivationRequest {
  id: number;
  taskId?: string;
  task: string;
  durationMinutes?: number;
  autoStart?: boolean;
}

export const POMODORO_STORAGE_KEY = "atelier_noir_pomodoro_state_v1";

export const POMODORO_MODES: { id: PomodoroMode; label: string }[] = [
  { id: "focus", label: "Concentration" },
  { id: "short", label: "Pause courte" },
  { id: "long", label: "Pause longue" },
];

export function autoBreakForFocus(focusMins: number): number {
  if (focusMins <= 30) return 5;
  if (focusMins < 60) return 15;
  return 20;
}

export function getTodayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

export function getPomodoroModeLabel(mode: PomodoroMode): string {
  return POMODORO_MODES.find((m) => m.id === mode)?.label ?? "Concentration";
}

export function getLengthsForState(
  focusMinutes: number,
  breakMinutes: number
): PomodoroLengths {
  return {
    focus: focusMinutes,
    short: breakMinutes,
    long: Math.max(15, breakMinutes),
  };
}

export interface PomodoroStoreState {
  mode: PomodoroMode;
  round: number;
  rounds: number;
  focusMinutes: number;
  breakMinutes: number;
  soundId: number;
  muted: boolean;
  task: string;
  selectedTaskId: string | null;
  endsAt: number | null;
  left: number;
  week: number[];
  todayRounds: number;
  dayKey: string;
  isConcentrationOpen: boolean;
  lastActivationId: number | null;
  lastAnnouncement: string;
}

interface PersistedPomodoroPayload {
  task: string;
  selectedTaskId?: string | null;
  focusMinutes: number;
  breakMinutes: number;
  rounds?: number;
  soundId: number;
  muted?: boolean;
  week: number[];
  todayRounds: number;
  dayKey: string;
  mode?: PomodoroMode;
  round?: number;
  endsAt?: number | null;
  left?: number;
}

const DEFAULT_WEEK = [45, 75, 60, 90, 50, 80, 25];

function loadInitialPomodoroState(): PomodoroStoreState {
  const todayKey = getTodayKey();
  let focusMinutes = 25;
  let breakMinutes = 5;
  let rounds = 4;
  let soundId = 1;
  let muted = false;
  let task = "";
  let selectedTaskId: string | null = null;
  let week = [...DEFAULT_WEEK];
  let todayRounds = 0;
  let mode: PomodoroMode = "focus";
  let round = 1;
  let endsAt: number | null = null;
  let left = focusMinutes * 60;

  try {
    const raw = localStorage.getItem(POMODORO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedPomodoroPayload>;
      if (
        typeof parsed.focusMinutes === "number" &&
        parsed.focusMinutes >= 1 &&
        parsed.focusMinutes <= 180
      ) {
        focusMinutes = Math.round(parsed.focusMinutes);
      }
      if (
        typeof parsed.breakMinutes === "number" &&
        parsed.breakMinutes >= 1 &&
        parsed.breakMinutes <= 60
      ) {
        breakMinutes = Math.round(parsed.breakMinutes);
      } else {
        breakMinutes = autoBreakForFocus(focusMinutes);
      }
      if (
        typeof parsed.rounds === "number" &&
        parsed.rounds >= 1 &&
        parsed.rounds <= 12
      ) {
        rounds = Math.round(parsed.rounds);
      }
      if (
        typeof parsed.soundId === "number" &&
        parsed.soundId >= 1 &&
        parsed.soundId <= 10
      ) {
        soundId = Math.round(parsed.soundId);
      }
      if (typeof parsed.muted === "boolean") {
        muted = parsed.muted;
      }
      if (typeof parsed.task === "string") {
        task = parsed.task;
      }
      if (typeof parsed.selectedTaskId === "string" || parsed.selectedTaskId === null) {
        selectedTaskId = parsed.selectedTaskId ?? null;
      }
      if (Array.isArray(parsed.week) && parsed.week.length === 7) {
        week = parsed.week.map((v) => (Number.isFinite(v) && v >= 0 ? v : 0));
      }
      const sameDay = parsed.dayKey === todayKey;
      if (sameDay && typeof parsed.todayRounds === "number") {
        todayRounds = parsed.todayRounds;
      }
      if (
        parsed.mode === "focus" ||
        parsed.mode === "short" ||
        parsed.mode === "long"
      ) {
        mode = parsed.mode;
      }
      if (typeof parsed.round === "number" && parsed.round >= 1) {
        round = Math.round(parsed.round);
      }
      const lengths = getLengthsForState(focusMinutes, breakMinutes);
      const modeTotal = lengths[mode] * 60;
      if (typeof parsed.endsAt === "number" && parsed.endsAt > Date.now()) {
        endsAt = parsed.endsAt;
        left = Math.max(0, (parsed.endsAt - Date.now()) / 1000);
      } else if (
        typeof parsed.left === "number" &&
        parsed.left >= 0 &&
        parsed.left <= modeTotal
      ) {
        left = parsed.left;
      } else {
        left = modeTotal;
      }
    }
  } catch {
    // ignore storage errors
  }

  return {
    mode,
    round,
    rounds,
    focusMinutes,
    breakMinutes,
    soundId,
    muted,
    task,
    selectedTaskId,
    endsAt,
    left,
    week,
    todayRounds,
    dayKey: todayKey,
    isConcentrationOpen: false,
    lastActivationId: null,
    lastAnnouncement: "",
  };
}

let state: PomodoroStoreState = loadInitialPomodoroState();
const listeners = new Set<() => void>();
const roundHandlers = new Set<(round: PomodoroRound) => void>();

function persistState(s: PomodoroStoreState) {
  try {
    const payload: PersistedPomodoroPayload = {
      task: s.task,
      selectedTaskId: s.selectedTaskId,
      focusMinutes: s.focusMinutes,
      breakMinutes: s.breakMinutes,
      rounds: s.rounds,
      soundId: s.soundId,
      muted: s.muted,
      week: s.week,
      todayRounds: s.todayRounds,
      dayKey: getTodayKey(),
      mode: s.mode,
      round: s.round,
      endsAt: s.endsAt,
      left: s.left,
    };
    localStorage.setItem(POMODORO_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage errors
  }
}

function setState(updater: (prev: PomodoroStoreState) => PomodoroStoreState) {
  const next = updater(state);
  if (next === state) return;
  state = next;
  persistState(state);
  listeners.forEach((l) => l());
}

export function subscribePomodoroStore(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getPomodoroStoreSnapshot(): PomodoroStoreState {
  return state;
}

export function registerPomodoroRoundHandler(
  handler: (round: PomodoroRound) => void
): () => void {
  roundHandlers.add(handler);
  return () => roundHandlers.delete(handler);
}

export function getPomodoroRemainingSeconds(
  s: PomodoroStoreState,
  nowMs: number = Date.now()
): number {
  if (s.endsAt !== null) {
    return Math.max(0, (s.endsAt - nowMs) / 1000);
  }
  return s.left;
}

export function setPomodoroConcentrationOpen(open: boolean) {
  setState((prev) =>
    prev.isConcentrationOpen === open
      ? prev
      : { ...prev, isConcentrationOpen: open }
  );
}

export function setPomodoroTask(
  task: string,
  selectedTaskId?: string | null
) {
  setState((prev) => ({
    ...prev,
    task,
    selectedTaskId:
      selectedTaskId !== undefined ? selectedTaskId : prev.selectedTaskId,
  }));
}

export function setPomodoroSoundId(soundId: number) {
  setState((prev) => ({ ...prev, soundId }));
}

export function setPomodoroRounds(nextRounds: number) {
  const clamped = Math.max(1, Math.min(12, Math.round(nextRounds)));
  setState((prev) => ({
    ...prev,
    rounds: clamped,
    round: Math.min(prev.round, clamped),
  }));
}

export function applyPomodoroWizardConfig(config: {
  task: string;
  selectedTaskId?: string | null;
  focusMinutes: number;
  breakMinutes: number;
  rounds: number;
  soundId: number;
  muted?: boolean;
  autoStart?: boolean;
}) {
  const focus = Math.max(1, Math.min(180, Math.round(config.focusMinutes)));
  const pause = Math.max(1, Math.min(60, Math.round(config.breakMinutes)));
  const totalRounds = Math.max(1, Math.min(12, Math.round(config.rounds)));
  const nextSeconds = focus * 60;
  const nowMs = Date.now();
  const shouldStart = Boolean(config.autoStart);
  setState((prev) => ({
    ...prev,
    mode: "focus",
    round: 1,
    rounds: totalRounds,
    focusMinutes: focus,
    breakMinutes: pause,
    soundId: config.soundId,
    muted: config.muted !== undefined ? config.muted : prev.muted,
    task: config.task.trim(),
    selectedTaskId:
      config.selectedTaskId !== undefined ? config.selectedTaskId : null,
    left: nextSeconds,
    endsAt: shouldStart ? nowMs + nextSeconds * 1000 : null,
    isConcentrationOpen: shouldStart,
    lastAnnouncement: shouldStart
      ? `Session démarrée : ${config.task.trim() || "Concentration"}`
      : "Configuration enregistrée",
  }));
}

export function togglePomodoroMuted() {
  setState((prev) => ({ ...prev, muted: !prev.muted }));
}

export function applyPomodoroFocusDuration(nextMinutes: number) {
  const clamped = Math.max(1, Math.min(180, Math.round(nextMinutes)));
  const autoBreak = autoBreakForFocus(clamped);
  setState((prev) => {
    const running = prev.endsAt !== null;
    if (running) {
      return { ...prev, focusMinutes: clamped, breakMinutes: autoBreak };
    }
    const lengths = getLengthsForState(clamped, autoBreak);
    return {
      ...prev,
      focusMinutes: clamped,
      breakMinutes: autoBreak,
      left: lengths[prev.mode] * 60,
    };
  });
}

export function applyPomodoroBreakPreset(mins: number) {
  setState((prev) => {
    const running = prev.endsAt !== null;
    if (running) {
      return { ...prev, breakMinutes: mins };
    }
    const lengths = getLengthsForState(prev.focusMinutes, mins);
    return {
      ...prev,
      breakMinutes: mins,
      left: prev.mode !== "focus" ? lengths[prev.mode] * 60 : prev.left,
    };
  });
}

export function pickPomodoroMode(
  mode: PomodoroMode,
  options?: { openConcentration?: boolean }
) {
  setState((prev) => {
    const lengths = getLengthsForState(prev.focusMinutes, prev.breakMinutes);
    const shouldSwitch = prev.mode !== mode;
    return {
      ...prev,
      mode,
      endsAt: shouldSwitch ? null : prev.endsAt,
      left: shouldSwitch ? lengths[mode] * 60 : prev.left,
      isConcentrationOpen:
        options?.openConcentration !== undefined
          ? options.openConcentration
          : prev.isConcentrationOpen,
    };
  });
}

export function resetPomodoroTimer() {
  setState((prev) => {
    const lengths = getLengthsForState(prev.focusMinutes, prev.breakMinutes);
    return {
      ...prev,
      endsAt: null,
      left: lengths[prev.mode] * 60,
      lastAnnouncement: "Chronomètre réinitialisé",
    };
  });
}

export function togglePomodoroRunning(options?: {
  allowWithoutTask?: boolean;
  onRequireTask?: () => void;
  onStartFocusWithTask?: (payload: {
    taskId?: string;
    taskLabel: string;
  }) => void;
}): boolean {
  const nowMs = Date.now();
  const running = state.endsAt !== null;
  if (running) {
    const secs = getPomodoroRemainingSeconds(state, nowMs);
    setState((prev) => ({
      ...prev,
      left: secs,
      endsAt: null,
      lastAnnouncement: "En pause",
    }));
    return true;
  }

  if (
    state.mode === "focus" &&
    !state.task.trim() &&
    !options?.allowWithoutTask
  ) {
    options?.onRequireTask?.();
    setState((prev) => ({
      ...prev,
      lastAnnouncement:
        "Veuillez d'abord sélectionner une tâche ou une matière.",
    }));
    return false;
  }

  if (state.mode === "focus" && state.task.trim()) {
    options?.onStartFocusWithTask?.({
      taskId: state.selectedTaskId ?? undefined,
      taskLabel: state.task.trim(),
    });
  }

  setState((prev) => ({
    ...prev,
    endsAt: nowMs + prev.left * 1000,
    isConcentrationOpen: true,
    lastAnnouncement: `${getPomodoroModeLabel(prev.mode)} démarré`,
  }));
  return true;
}

export function finishPomodoroRound(completed: boolean) {
  const prev = state;
  const lengths = getLengthsForState(prev.focusMinutes, prev.breakMinutes);
  const total = lengths[prev.mode] * 60;
  const secs = getPomodoroRemainingSeconds(prev, Date.now());
  const spent = completed ? total : total - secs;
  const minutes = Math.max(0, Math.round(spent / 60));
  const running = prev.endsAt !== null;

  if (completed && !prev.muted) {
    playPomodoroSound(prev.soundId);
  }

  const finishedRound: PomodoroRound = {
    mode: prev.mode,
    minutes,
    task: prev.task.trim(),
    completed,
  };

  let nextMode: PomodoroMode = "focus";
  let nextRound = prev.round;
  let nextWeek = prev.week;
  let nextToday = prev.todayRounds;

  if (prev.mode === "focus") {
    if (minutes > 0 && (completed || running || prev.left < total)) {
      nextWeek = prev.week.map((v, i) =>
        i === prev.week.length - 1 ? v + minutes : v
      );
      nextToday = prev.todayRounds + 1;
    }
    nextMode = prev.round % prev.rounds === 0 ? "long" : "short";
  } else {
    nextRound = prev.round + 1;
  }

  setState((curr) => ({
    ...curr,
    mode: nextMode,
    round: nextRound,
    week: nextWeek,
    todayRounds: nextToday,
    dayKey: getTodayKey(),
    left: getLengthsForState(curr.focusMinutes, curr.breakMinutes)[nextMode] * 60,
    endsAt: null,
    lastAnnouncement: `${getPomodoroModeLabel(prev.mode)} ${
      completed ? "terminé" : "passé"
    }. ${getPomodoroModeLabel(nextMode)} ensuite.`,
  }));

  roundHandlers.forEach((h) => h(finishedRound));
}

export function activatePomodoroFromRequest(req: PomodoroActivationRequest) {
  if (state.lastActivationId === req.id) return;
  const mins =
    typeof req.durationMinutes === "number" &&
    req.durationMinutes >= 1 &&
    req.durationMinutes <= 180
      ? Math.round(req.durationMinutes)
      : state.focusMinutes;
  const nextSeconds = mins * 60;
  const autoBreak = autoBreakForFocus(mins);
  const nowMs = Date.now();
  const shouldAutoStart = Boolean(req.autoStart && req.task.trim().length > 0);

  setState((prev) => ({
    ...prev,
    mode: "focus",
    task: req.task,
    selectedTaskId: req.taskId ?? prev.selectedTaskId,
    focusMinutes: mins,
    breakMinutes: autoBreak,
    left: nextSeconds,
    endsAt: shouldAutoStart ? nowMs + nextSeconds * 1000 : null,
    isConcentrationOpen: shouldAutoStart ? true : prev.isConcentrationOpen,
    lastActivationId: req.id,
    lastAnnouncement: shouldAutoStart
      ? `Session démarrée pour ${req.task}`
      : `Chronomètre prêt pour ${req.task}`,
  }));
}
