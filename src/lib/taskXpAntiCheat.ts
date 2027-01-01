/**
 * Task XP scoring & anti-cheat ledger.
 *
 * Rules:
 * - Untimed ("simple") completion: +10 XP (drastically lower than timed).
 * - Timed completion: +35 XP (≥ 2 min, x1.0), +50 XP (≥ 10 min, x1.4), +70 XP (≥ 25 min, x2.0).
 * - Re-checking an already rewarded untimed task without a valid timer grants 0 XP.
 * - Unchecking an untimed task specifically to time it unlocks ONLY the XP difference
 *   (timedXp - alreadyAwarded) once the timer hits the minimum anti-cheat threshold.
 * - Rapid toggle spam triggers a cooldown lock.
 * - Daily XP cap prevents farming by creating dummy tasks.
 */

export const TASK_XP_SIMPLE = 10;
export const TASK_XP_TIMED_BASE = 35;
export const TASK_XP_TIMED_MID = 50;
export const TASK_XP_TIMED_DEEP = 70;
export const TASK_DAILY_XP_CAP = 300;
export const TASK_MIN_TIMER_SECONDS = 120; // 2 min minimum for timed XP
export const TASK_MID_TIMER_SECONDS = 600; // 10 min for 1.4x
export const TASK_DEEP_TIMER_SECONDS = 1500; // 25 min for 2.0x
const TOGGLE_WINDOW_MS = 10_000;
const TOGGLE_SPAM_THRESHOLD = 4;
const COOLDOWN_DURATION_MS = 15_000;

const LEDGER_STORAGE_KEY = "xelup_task_xp_ledger_v1";

export interface TaskXpRecord {
  taskId: string;
  fingerprint: string;
  simpleAwarded: boolean;
  timedAwarded: boolean;
  totalXpAwarded: number;
  bestTimedSeconds: number;
  unlockedForTimedUpgrade: boolean;
  lastAwardedAt: number;
}

export interface ActiveTaskTimer {
  taskId: string;
  startedAt: number; // wall clock at start/last resume
  verifiedSeconds: number; // monotonic tick-verified elapsed seconds
  running: boolean;
  forTimedUpgrade: boolean;
}

export interface TaskXpLedgerState {
  recordsById: Record<string, TaskXpRecord>;
  rewardedByFingerprint: Record<
    string,
    { simpleAwarded: boolean; timedAwarded: boolean; totalXpAwarded: number }
  >;
  dailyXp: {
    dateKey: string;
    earned: number;
  };
  recentToggles: Record<string, number[]>;
  cooldownUntilByTask: Record<string, number>;
  activeTimer: ActiveTaskTimer | null;
}

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

export function normalizeTaskFingerprint(title: string): string {
  return title
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .slice(0, 100);
}

function emptyState(): TaskXpLedgerState {
  return {
    recordsById: {},
    rewardedByFingerprint: {},
    dailyXp: { dateKey: todayKey(), earned: 0 },
    recentToggles: {},
    cooldownUntilByTask: {},
    activeTimer: null,
  };
}

export function loadTaskXpLedger(): TaskXpLedgerState {
  if (typeof window === "undefined") return emptyState();
  try {
    const raw = window.localStorage.getItem(LEDGER_STORAGE_KEY);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw) as Partial<TaskXpLedgerState>;
    const currentDay = todayKey();
    const daily =
      parsed.dailyXp && parsed.dailyXp.dateKey === currentDay
        ? parsed.dailyXp
        : { dateKey: currentDay, earned: 0 };
    return {
      recordsById: parsed.recordsById ?? {},
      rewardedByFingerprint: parsed.rewardedByFingerprint ?? {},
      dailyXp: daily,
      recentToggles: parsed.recentToggles ?? {},
      cooldownUntilByTask: parsed.cooldownUntilByTask ?? {},
      activeTimer: parsed.activeTimer ?? null,
    };
  } catch {
    return emptyState();
  }
}

export function saveTaskXpLedger(state: TaskXpLedgerState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LEDGER_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function computeTimedScoreTier(verifiedSeconds: number): {
  xp: number;
  multiplierLabel: string;
  tierLabel: string;
  eligible: boolean;
} {
  if (verifiedSeconds < TASK_MIN_TIMER_SECONDS) {
    return {
      xp: TASK_XP_SIMPLE,
      multiplierLabel: "x0.3",
      tierLabel: "Trop court (< 2 min)",
      eligible: false,
    };
  }
  if (verifiedSeconds >= TASK_DEEP_TIMER_SECONDS) {
    return {
      xp: TASK_XP_TIMED_DEEP,
      multiplierLabel: "x2.0",
      tierLabel: "Focus profond (25+ min)",
      eligible: true,
    };
  }
  if (verifiedSeconds >= TASK_MID_TIMER_SECONDS) {
    return {
      xp: TASK_XP_TIMED_MID,
      multiplierLabel: "x1.4",
      tierLabel: "Focus soutenu (10+ min)",
      eligible: true,
    };
  }
  return {
    xp: TASK_XP_TIMED_BASE,
    multiplierLabel: "x1.0",
    tierLabel: "Chronométrée (2+ min)",
    eligible: true,
  };
}

export function getTaskXpRecord(
  ledger: TaskXpLedgerState,
  taskId: string,
  title: string
): TaskXpRecord {
  const fp = normalizeTaskFingerprint(title);
  const existing = ledger.recordsById[taskId];
  if (existing) return existing;
  const fpRec = fp ? ledger.rewardedByFingerprint[fp] : undefined;
  return {
    taskId,
    fingerprint: fp,
    simpleAwarded: fpRec?.simpleAwarded ?? false,
    timedAwarded: fpRec?.timedAwarded ?? false,
    totalXpAwarded: fpRec?.totalXpAwarded ?? 0,
    bestTimedSeconds: 0,
    unlockedForTimedUpgrade: false,
    lastAwardedAt: 0,
  };
}

export function getCooldownRemainingSec(
  ledger: TaskXpLedgerState,
  taskId: string,
  now = Date.now()
): number {
  const until = ledger.cooldownUntilByTask[taskId] ?? 0;
  if (until <= now) return 0;
  return Math.ceil((until - now) / 1000);
}

export function registerToggleAttempt(
  ledger: TaskXpLedgerState,
  taskId: string,
  now = Date.now()
): { nextLedger: TaskXpLedgerState; blockedSeconds: number } {
  const cooldownLeft = getCooldownRemainingSec(ledger, taskId, now);
  if (cooldownLeft > 0) {
    return { nextLedger: ledger, blockedSeconds: cooldownLeft };
  }
  const prevHits = (ledger.recentToggles[taskId] ?? []).filter(
    (ts) => now - ts < TOGGLE_WINDOW_MS
  );
  const nextHits = [...prevHits, now];
  const nextCooldowns = { ...ledger.cooldownUntilByTask };
  let blockedSeconds = 0;
  if (nextHits.length >= TOGGLE_SPAM_THRESHOLD) {
    nextCooldowns[taskId] = now + COOLDOWN_DURATION_MS;
    blockedSeconds = Math.ceil(COOLDOWN_DURATION_MS / 1000);
  }
  return {
    nextLedger: {
      ...ledger,
      recentToggles: {
        ...ledger.recentToggles,
        [taskId]: nextHits,
      },
      cooldownUntilByTask: nextCooldowns,
    },
    blockedSeconds,
  };
}

export function previewTaskScore(
  ledger: TaskXpLedgerState,
  taskId: string,
  title: string,
  activeTimerSeconds = 0
): {
  simpleXp: number;
  timedXpPotential: number;
  alreadySimple: boolean;
  alreadyTimed: boolean;
  dailyRemaining: number;
  multiplierLabel: string;
} {
  const rec = getTaskXpRecord(ledger, taskId, title);
  const currentDay = todayKey();
  const dailyEarned =
    ledger.dailyXp.dateKey === currentDay ? ledger.dailyXp.earned : 0;
  const dailyRemaining = Math.max(0, TASK_DAILY_XP_CAP - dailyEarned);

  const simpleRaw = rec.simpleAwarded || rec.timedAwarded ? 0 : TASK_XP_SIMPLE;
  const tier =
    activeTimerSeconds > 0
      ? computeTimedScoreTier(activeTimerSeconds)
      : { xp: TASK_XP_TIMED_BASE, multiplierLabel: "x1.0" };
  const timedTarget = Math.max(TASK_XP_TIMED_BASE, tier.xp);
  const timedRaw = rec.timedAwarded
    ? 0
    : Math.max(0, timedTarget - rec.totalXpAwarded);

  return {
    simpleXp: Math.min(simpleRaw, dailyRemaining),
    timedXpPotential: Math.min(timedRaw, dailyRemaining),
    alreadySimple: rec.simpleAwarded,
    alreadyTimed: rec.timedAwarded,
    dailyRemaining,
    multiplierLabel: tier.multiplierLabel,
  };
}

export function evaluateTaskCompletion(params: {
  ledger: TaskXpLedgerState;
  taskId: string;
  title: string;
  verifiedTimerSeconds: number;
  isTimedCompletion: boolean;
  now?: number;
}): {
  nextLedger: TaskXpLedgerState;
  xpAwarded: number;
  reason: string;
  badge: "simple" | "timed" | "upgrade" | "none" | "cap" | "too-short";
} {
  const now = params.now ?? Date.now();
  const currentDay = todayKey();
  const dailyEarned =
    params.ledger.dailyXp.dateKey === currentDay ? params.ledger.dailyXp.earned : 0;
  const dailyRemaining = Math.max(0, TASK_DAILY_XP_CAP - dailyEarned);
  const rec = getTaskXpRecord(params.ledger, params.taskId, params.title);
  const fp = normalizeTaskFingerprint(params.title);

  // If timer used, verify minimum duration anti-cheat rule
  if (params.isTimedCompletion) {
    const tier = computeTimedScoreTier(params.verifiedTimerSeconds);
    if (!tier.eligible) {
      if (rec.simpleAwarded || rec.timedAwarded) {
        return {
          nextLedger: params.ledger,
          xpAwarded: 0,
          reason: "Chrono trop court (< 2 min) · aucun XP ajouté",
          badge: "too-short",
        };
      }
      const clamped = Math.min(TASK_XP_SIMPLE, dailyRemaining);
      const nextRec: TaskXpRecord = {
        ...rec,
        simpleAwarded: true,
        totalXpAwarded: rec.totalXpAwarded + clamped,
        unlockedForTimedUpgrade: false,
        lastAwardedAt: now,
      };
      return {
        nextLedger: commitRecord(params.ledger, nextRec, fp, currentDay, dailyEarned + clamped),
        xpAwarded: clamped,
        reason:
          clamped > 0
            ? `Chrono < 2 min · score simple (+${clamped} XP)`
            : "Plafond XP quotidien atteint",
        badge: clamped > 0 ? "too-short" : "cap",
      };
    }

    if (rec.timedAwarded) {
      return {
        nextLedger: params.ledger,
        xpAwarded: 0,
        reason: "Bonus chrono déjà réclamé pour cette tâche",
        badge: "none",
      };
    }

    const deltaRaw = Math.max(0, tier.xp - rec.totalXpAwarded);
    const clamped = Math.min(deltaRaw, dailyRemaining);
    const wasUpgrade = rec.simpleAwarded && rec.totalXpAwarded > 0;
    const nextRec: TaskXpRecord = {
      ...rec,
      simpleAwarded: true,
      timedAwarded: true,
      totalXpAwarded: rec.totalXpAwarded + clamped,
      bestTimedSeconds: Math.max(rec.bestTimedSeconds, params.verifiedTimerSeconds),
      unlockedForTimedUpgrade: false,
      lastAwardedAt: now,
    };

    return {
      nextLedger: commitRecord(
        { ...params.ledger, activeTimer: null },
        nextRec,
        fp,
        currentDay,
        dailyEarned + clamped
      ),
      xpAwarded: clamped,
      reason:
        clamped > 0
          ? wasUpgrade
            ? `Bonus chrono débloqué (+${clamped} XP · ${tier.multiplierLabel})`
            : `Tâche chronométrée (+${clamped} XP · ${tier.multiplierLabel})`
          : "Plafond XP quotidien atteint",
      badge: clamped > 0 ? (wasUpgrade ? "upgrade" : "timed") : "cap",
    };
  }

  // Untimed completion
  if (rec.simpleAwarded || rec.timedAwarded) {
    return {
      nextLedger: params.ledger,
      xpAwarded: 0,
      reason: "Déjà comptabilisée · utilisez Chronométrer pour le bonus",
      badge: "none",
    };
  }

  const clamped = Math.min(TASK_XP_SIMPLE, dailyRemaining);
  const nextRec: TaskXpRecord = {
    ...rec,
    simpleAwarded: true,
    totalXpAwarded: rec.totalXpAwarded + clamped,
    unlockedForTimedUpgrade: false,
    lastAwardedAt: now,
  };

  return {
    nextLedger: commitRecord(
      params.ledger,
      nextRec,
      fp,
      currentDay,
      dailyEarned + clamped
    ),
    xpAwarded: clamped,
    reason:
      clamped > 0
        ? `Tâche faite sans chrono (+${clamped} XP)`
        : "Plafond XP quotidien atteint",
    badge: clamped > 0 ? "simple" : "cap",
  };
}

function commitRecord(
  ledger: TaskXpLedgerState,
  rec: TaskXpRecord,
  fp: string,
  dateKey: string,
  dailyEarned: number
): TaskXpLedgerState {
  const nextFpMap = { ...ledger.rewardedByFingerprint };
  if (fp) {
    nextFpMap[fp] = {
      simpleAwarded: rec.simpleAwarded,
      timedAwarded: rec.timedAwarded,
      totalXpAwarded: rec.totalXpAwarded,
    };
  }
  return {
    ...ledger,
    recordsById: {
      ...ledger.recordsById,
      [rec.taskId]: rec,
    },
    rewardedByFingerprint: nextFpMap,
    dailyXp: { dateKey, earned: dailyEarned },
  };
}

export function formatTimerClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}
