"use client";

import {
  isCardMastered,
  loadFlashcardDecks,
} from "../types/flashcards";
import { loadQuizzes, loadRevisionSheets } from "../types/learningSpace";
import { type KanbanCard } from "../components/ui/kanban-board";
import { type ChatSession } from "../types/chat";

export const PROGRESSION_STORAGE_KEY = "edulia_progression_state_v1";
export const PROGRESSION_EVENT = "edulia-progression-updated";

export type DivisionId = "bronze" | "argent" | "or" | "emeraude" | "diamant";

export interface DivisionMeta {
  id: DivisionId;
  name: string;
  order: number;
  hex: string;
  softRgb: string;
  minTotalXp: number;
  weeklyScale: number;
  headStartFirst: number;
  headStartSecond: number;
  tagline: string;
  subLevels: Array<{ name: string; points: number }>;
}

export const DIVISIONS: DivisionMeta[] = [
  {
    id: "bronze",
    name: "Bronze",
    order: 0,
    hex: "#cd7f32",
    softRgb: "205,127,50",
    minTotalXp: 0,
    weeklyScale: 1,
    headStartFirst: 150,
    headStartSecond: 75,
    tagline: "",
    subLevels: [
      { name: "Bronze III", points: 0 },
      { name: "Bronze II", points: 150 },
      { name: "Bronze I", points: 320 },
    ],
  },
  {
    id: "argent",
    name: "Argent",
    order: 1,
    hex: "#94a3b8",
    softRgb: "148,163,184",
    minTotalXp: 500,
    weeklyScale: 1.45,
    headStartFirst: 200,
    headStartSecond: 100,
    tagline: "",
    subLevels: [
      { name: "Argent III", points: 500 },
      { name: "Argent II", points: 780 },
      { name: "Argent I", points: 1060 },
    ],
  },
  {
    id: "or",
    name: "Or",
    order: 2,
    hex: "#f59e0b",
    softRgb: "245,158,11",
    minTotalXp: 1350,
    weeklyScale: 2.0,
    headStartFirst: 260,
    headStartSecond: 130,
    tagline: "",
    subLevels: [
      { name: "Or III", points: 1350 },
      { name: "Or II", points: 1750 },
      { name: "Or I", points: 2150 },
    ],
  },
  {
    id: "emeraude",
    name: "Émeraude",
    order: 3,
    hex: "#10b981",
    softRgb: "16,185,129",
    minTotalXp: 2600,
    weeklyScale: 2.65,
    headStartFirst: 320,
    headStartSecond: 160,
    tagline: "",
    subLevels: [
      { name: "Émeraude III", points: 2600 },
      { name: "Émeraude II", points: 3200 },
      { name: "Émeraude I", points: 3800 },
    ],
  },
  {
    id: "diamant",
    name: "Diamant",
    order: 4,
    hex: "#38bdf8",
    softRgb: "56,189,248",
    minTotalXp: 4500,
    weeklyScale: 3.4,
    headStartFirst: 400,
    headStartSecond: 200,
    tagline: "",
    subLevels: [
      { name: "Diamant III", points: 4500 },
      { name: "Diamant II", points: 5500 },
      { name: "Diamant I", points: 6600 },
    ],
  },
];

export function getDivisionById(id: DivisionId): DivisionMeta {
  return DIVISIONS.find((d) => d.id === id) ?? DIVISIONS[0];
}

export function getDivisionForXp(totalXp: number): DivisionMeta {
  const safeXp = Number.isFinite(totalXp) ? Math.max(0, Math.round(totalXp)) : 0;
  let matched = DIVISIONS[0];
  for (const div of DIVISIONS) {
    if (safeXp >= div.minTotalXp) {
      matched = div;
    }
  }
  return matched;
}

export function getDivisionSubLevelForXp(totalXp: number): {
  division: DivisionMeta;
  subLevelName: string;
  nextSubLevelName: string | null;
  xpToNextSubLevel: number;
  xpToNextDivision: number;
  nextDivision: DivisionMeta | null;
} {
  const safeXp = Number.isFinite(totalXp) ? Math.max(0, Math.round(totalXp)) : 0;
  const division = getDivisionForXp(safeXp);
  const subs = division.subLevels;
  let matchedIdx = 0;
  for (let i = 0; i < subs.length; i++) {
    if (safeXp >= subs[i].points) {
      matchedIdx = i;
    }
  }
  const nextSub = subs[matchedIdx + 1] ?? null;
  const nextDivision = DIVISIONS[division.order + 1] ?? null;
  const nextTargetPoints = nextSub
    ? nextSub.points
    : nextDivision
      ? nextDivision.minTotalXp
      : subs[matchedIdx]?.points ?? safeXp;
  return {
    division,
    subLevelName: subs[matchedIdx]?.name ?? division.name,
    nextSubLevelName: nextSub?.name ?? nextDivision?.name ?? null,
    xpToNextSubLevel: Math.max(0, nextTargetPoints - safeXp),
    xpToNextDivision: nextDivision ? Math.max(0, nextDivision.minTotalXp - safeXp) : 0,
    nextDivision,
  };
}

export interface PointsSubLevelTimeline {
  name: string;
  points: number;
}

export interface PointsLevelTimeline {
  id: string;
  key?: string;
  name: string;
  description?: string;
  badgeUrl?: string | null;
  points: number;
  accentHex?: string;
  subLevels?: PointsSubLevelTimeline[];
}

export function buildDivisionTimelineLevels(): PointsLevelTimeline[] {
  return DIVISIONS.map((d) => ({
    id: d.id,
    key: d.id,
    name: d.name,
    description: d.tagline,
    points: d.minTotalXp,
    accentHex: d.hex,
    subLevels: d.subLevels,
  }));
}

export type PointsLevelListIconType =
  | "beginner"
  | "novice"
  | "intermediate"
  | "professional"
  | "expert"
  | "master"
  | "grand-master"
  | "enlightened";

export interface PointsSubLevelList {
  name: string;
  points: number;
}

export interface PointsLevelList {
  id: string;
  key?: string;
  name: string;
  description?: string;
  badgeUrl?: string | null;
  points: number;
  iconType?: PointsLevelListIconType;
  levelRange?: string;
  minLevel?: number;
  maxLevel?: number;
  accentHex?: string;
  subLevels?: PointsSubLevelList[];
}

export const XP_PER_LEVEL = 200;
export const MAX_LEVEL = 500;

export const LEVEL_RANKS: PointsLevelList[] = [
  {
    id: "beginner",
    key: "beginner",
    name: "Beginner",
    description: "Vos premiers pas et la découverte de votre rythme d'étude",
    points: 0,
    iconType: "beginner",
    levelRange: "Niv. 1–5",
    minLevel: 1,
    maxLevel: 5,
    accentHex: "#94a3b8",
    subLevels: [
      { name: "Niv. 1", points: 0 },
      { name: "Niv. 2", points: 200 },
      { name: "Niv. 3", points: 400 },
      { name: "Niv. 4", points: 600 },
    ],
  },
  {
    id: "novice",
    key: "novice",
    name: "Novice",
    description: "Les bonnes habitudes prennent forme semaine après semaine",
    points: 800,
    iconType: "novice",
    levelRange: "Niv. 5–10",
    minLevel: 5,
    maxLevel: 10,
    accentHex: "#cd7f32",
    subLevels: [
      { name: "Niv. 5", points: 800 },
      { name: "Niv. 7", points: 1200 },
      { name: "Niv. 9", points: 1600 },
    ],
  },
  {
    id: "intermediate",
    key: "intermediate",
    name: "Intermédiaire",
    description: "Une maîtrise régulière de vos révisions et exercices",
    points: 1800,
    iconType: "intermediate",
    levelRange: "Niv. 10–20",
    minLevel: 10,
    maxLevel: 20,
    accentHex: "#38bdf8",
    subLevels: [
      { name: "Niv. 10", points: 1800 },
      { name: "Niv. 14", points: 2600 },
      { name: "Niv. 18", points: 3400 },
    ],
  },
  {
    id: "professional",
    key: "professional",
    name: "Professionnel",
    description: "Organisation solide et progression mesurable sur la durée",
    points: 3800,
    iconType: "professional",
    levelRange: "Niv. 20–40",
    minLevel: 20,
    maxLevel: 40,
    accentHex: "#10b981",
    subLevels: [
      { name: "Niv. 20", points: 3800 },
      { name: "Niv. 28", points: 5400 },
      { name: "Niv. 36", points: 7000 },
    ],
  },
  {
    id: "expert",
    key: "expert",
    name: "Expert",
    description: "Vous enchaînez les sessions complexes avec constance",
    points: 7800,
    iconType: "expert",
    levelRange: "Niv. 40–80",
    minLevel: 40,
    maxLevel: 80,
    accentHex: "#8b5cf6",
    subLevels: [
      { name: "Niv. 40", points: 7800 },
      { name: "Niv. 55", points: 10800 },
      { name: "Niv. 70", points: 13800 },
    ],
  },
  {
    id: "master",
    key: "master",
    name: "Maître",
    description: "Un niveau d'excellence rare, bâti par la discipline",
    points: 15800,
    iconType: "master",
    levelRange: "Niv. 80–150",
    minLevel: 80,
    maxLevel: 150,
    accentHex: "#f59e0b",
    subLevels: [
      { name: "Niv. 80", points: 15800 },
      { name: "Niv. 105", points: 20800 },
      { name: "Niv. 130", points: 25800 },
    ],
  },
  {
    id: "grand-master",
    key: "grand-master",
    name: "Grand Maître",
    description: "Un engagement exceptionnel qui inspire la constance",
    points: 29800,
    iconType: "grand-master",
    levelRange: "Niv. 150–300",
    minLevel: 150,
    maxLevel: 300,
    accentHex: "#f43f5e",
    subLevels: [
      { name: "Niv. 150", points: 29800 },
      { name: "Niv. 200", points: 39800 },
      { name: "Niv. 250", points: 49800 },
    ],
  },
  {
    id: "enlightened",
    key: "enlightened",
    name: "Éclairé",
    description: "Le sommet absolu de l'apprentissage jusqu'au niveau 500",
    points: 59800,
    iconType: "enlightened",
    levelRange: "Niv. 300–500",
    minLevel: 300,
    maxLevel: MAX_LEVEL,
    accentHex: "#fbbf24",
    subLevels: [
      { name: "Niv. 300", points: 59800 },
      { name: "Niv. 400", points: 79800 },
      { name: "Niv. 500", points: 99800 },
    ],
  },
];

export function buildLevelSystemList(): PointsLevelList[] {
  return LEVEL_RANKS;
}

export function getRankForLevel(level: number): PointsLevelList {
  let matched = LEVEL_RANKS[0];
  for (const rank of LEVEL_RANKS) {
    if (level >= (rank.minLevel ?? 1)) {
      matched = rank;
    }
  }
  return matched;
}

export function computeLevelMetrics(totalXp: number): {
  totalXp: number;
  level: number;
  nextLevel: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  xpProgressPercent: number;
  rank: PointsLevelList;
} {
  const safeXp = Number.isFinite(totalXp) ? Math.max(0, Math.round(totalXp)) : 0;
  const level = Math.min(MAX_LEVEL, Math.floor(safeXp / XP_PER_LEVEL) + 1);
  const nextLevel = Math.min(MAX_LEVEL, level + 1);
  const isMax = level >= MAX_LEVEL;
  const xpIntoLevel = isMax ? XP_PER_LEVEL : safeXp % XP_PER_LEVEL;
  const xpProgressPercent = isMax
    ? 100
    : Math.round((xpIntoLevel / XP_PER_LEVEL) * 100);
  return {
    totalXp: safeXp,
    level,
    nextLevel,
    xpIntoLevel,
    xpForNextLevel: XP_PER_LEVEL,
    xpProgressPercent,
    rank: getRankForLevel(level),
  };
}

export interface ProgressionState {
  activeDates: string[];
  weeklyXp: Record<string, number>;
  longestStreak: number;
  lastCheckInDate: string | null;
  currentDivisionId: DivisionId;
  headStartBonusXp: number;
  lastEvaluatedWeekKey: string | null;
  lastPromotionNote: string | null;
}

export interface LeaderboardRanking {
  userId: string;
  userName: string;
  rank: number;
  value: number;
  avatarInitials?: string;
}

export interface LeaderboardRankingItem extends LeaderboardRanking {
  byline?: string;
  displayed?: boolean;
  isCurrentUser?: boolean;
  zone?: "head-start" | "promotion" | "stay" | "relegation";
  headStartBonus?: number;
}

export interface LeaderboardRunOption {
  id: string;
  label: string;
}

export interface LeaderboardRunData {
  id: string;
  label: string;
  divisionId: DivisionId;
  fromDate: string;
  toDate: string;
  podiumRankings: LeaderboardRanking[];
  rankings: LeaderboardRankingItem[];
  userHeadStartXp: number;
}

export type MilestoneTrigger =
  | "streak"
  | "xp"
  | "tasks"
  | "flashcards"
  | "quiz"
  | "fiches"
  | "sessions"
  | "division"
  | "metric";

export interface MilestoneStage {
  value: number;
  label: string;
  tier: 1 | 2 | 3;
  special?: boolean;
}

export interface UserMilestone {
  id: string;
  name: string;
  description: string;
  environmentLabel: string;
  trigger: MilestoneTrigger;
  achievedAt?: string | null;
  progress: number;
  rarity: number;
  currentValue: number;
  targetValue: number;
  unitLabel: string;
  /** 0 = verrouillé, 1 = Niv. I (Bronze), 2 = Niv. II (Argent), 3 = Niv. III (Or) */
  currentTier: 0 | 1 | 2 | 3;
  maxTier: 3;
  tierLabel: string;
  stages: MilestoneStage[];
  completedStages: number;
  stageBadgeText: string;
}

export interface StreakPeriod {
  periodStart: string;
  periodEnd: string;
}

export interface StreakTier {
  days: number;
  label: string;
  rewardXp: number;
}

export const STREAK_TIERS: StreakTier[] = [
  { days: 3, label: "Élan", rewardXp: 50 },
  { days: 7, label: "Régulier", rewardXp: 120 },
  { days: 14, label: "Assidu", rewardXp: 250 },
  { days: 30, label: "Inébranlable", rewardXp: 500 },
  { days: 60, label: "Maître", rewardXp: 900 },
  { days: 100, label: "Légende", rewardXp: 1500 },
];

export function formatIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getStartOfIsoWeek(date: Date): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = copy.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return copy;
}

export function addDays(date: Date, days: number): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() + days);
  return copy;
}

function parseIsoLocal(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y || 2026, (m || 1) - 1, d || 1);
}

function isValidDivisionId(val: unknown): val is DivisionId {
  return (
    val === "bronze" ||
    val === "argent" ||
    val === "or" ||
    val === "emeraude" ||
    val === "diamant"
  );
}

const XP_APP_STORAGE_KEY = "atelier_noir_xp_v1";

function readStoredTotalXpSafe(): number | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(XP_APP_STORAGE_KEY);
    if (raw === null) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : null;
  } catch {
    return null;
  }
}

function loadRawState(): ProgressionState {
  const todayDate = new Date();
  const today = formatIsoDate(todayDate);
  const currentWeekKey = formatIsoDate(getStartOfIsoWeek(todayDate));
  const storedTotalXp = readStoredTotalXpSafe();
  const xpDerivedDivisionId =
    storedTotalXp !== null ? getDivisionForXp(storedTotalXp).id : "bronze";
  const fallback: ProgressionState = {
    activeDates: [today],
    weeklyXp: {},
    longestStreak: 1,
    lastCheckInDate: today,
    currentDivisionId: xpDerivedDivisionId,
    headStartBonusXp: 0,
    lastEvaluatedWeekKey: currentWeekKey,
    lastPromotionNote: null,
  };
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(PROGRESSION_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ProgressionState>;
    const activeDates = Array.isArray(parsed.activeDates)
      ? Array.from(
          new Set(
            parsed.activeDates.filter(
              (d): d is string =>
                typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)
            )
          )
        ).sort()
      : [today];
    const weeklyXp: Record<string, number> = {};
    if (parsed.weeklyXp && typeof parsed.weeklyXp === "object") {
      for (const [k, v] of Object.entries(parsed.weeklyXp)) {
        if (
          /^\d{4}-\d{2}-\d{2}$/.test(k) &&
          typeof v === "number" &&
          Number.isFinite(v)
        ) {
          weeklyXp[k] = Math.max(0, Math.round(v));
        }
      }
    }
    const storedDivision = isValidDivisionId(parsed.currentDivisionId)
      ? parsed.currentDivisionId
      : "bronze";
    const resolvedDivisionId =
      storedTotalXp !== null ? xpDerivedDivisionId : storedDivision;
    return {
      activeDates: activeDates.length > 0 ? activeDates : [today],
      weeklyXp,
      longestStreak:
        typeof parsed.longestStreak === "number" &&
        Number.isFinite(parsed.longestStreak)
          ? Math.max(1, Math.round(parsed.longestStreak))
          : 1,
      lastCheckInDate:
        typeof parsed.lastCheckInDate === "string"
          ? parsed.lastCheckInDate
          : today,
      currentDivisionId: resolvedDivisionId,
      headStartBonusXp:
        typeof parsed.headStartBonusXp === "number" &&
        Number.isFinite(parsed.headStartBonusXp)
          ? Math.max(0, Math.round(parsed.headStartBonusXp))
          : 0,
      lastEvaluatedWeekKey:
        typeof parsed.lastEvaluatedWeekKey === "string"
          ? parsed.lastEvaluatedWeekKey
          : currentWeekKey,
      lastPromotionNote:
        typeof parsed.lastPromotionNote === "string"
          ? parsed.lastPromotionNote
          : null,
    };
  } catch {
    return fallback;
  }
}

function saveRawState(state: ProgressionState) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PROGRESSION_STORAGE_KEY, JSON.stringify(state));
    window.dispatchEvent(new CustomEvent(PROGRESSION_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function loadProgressionState(): ProgressionState {
  return loadRawState();
}

export function syncProgressionDivisionWithXp(totalXp: number): ProgressionState {
  const raw = loadRawState();
  const targetDivisionId = getDivisionForXp(totalXp).id;
  if (raw.currentDivisionId === targetDivisionId) {
    return raw;
  }
  const nextState: ProgressionState = {
    ...raw,
    currentDivisionId: targetDivisionId,
  };
  saveRawState(nextState);
  return nextState;
}

export function computeCurrentStreak(activeDates: string[]): number {
  if (activeDates.length === 0) return 0;
  const set = new Set(activeDates);
  const today = new Date();
  let cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (!set.has(formatIsoDate(cursor))) {
    cursor = addDays(cursor, -1);
    if (!set.has(formatIsoDate(cursor))) return 0;
  }
  let streak = 0;
  while (set.has(formatIsoDate(cursor))) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function computeLongestStreakFromDates(activeDates: string[]): number {
  if (activeDates.length === 0) return 0;
  const sorted = Array.from(new Set(activeDates)).sort();
  let best = 1;
  let run = 1;
  for (let i = 1; i < sorted.length; i++) {
    const prev = parseIsoLocal(sorted[i - 1]);
    const curr = parseIsoLocal(sorted[i]);
    const diffDays = Math.round(
      (curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24)
    );
    if (diffDays === 1) {
      run += 1;
      if (run > best) best = run;
    } else if (diffDays > 1) {
      run = 1;
    }
  }
  return best;
}

function evaluateWeeklyDivisionRollover(
  state: ProgressionState,
  currentWeekKey: string
): ProgressionState {
  if (
    !state.lastEvaluatedWeekKey ||
    state.lastEvaluatedWeekKey === currentWeekKey
  ) {
    return state.lastEvaluatedWeekKey
      ? state
      : { ...state, lastEvaluatedWeekKey: currentWeekKey };
  }

  const prevWeekKey = state.lastEvaluatedWeekKey;
  const prevWeekXp = state.weeklyXp[prevWeekKey] ?? 0;
  const currentDiv = getDivisionById(state.currentDivisionId);

  // Compute user's rank in the previous week's division
  const prevPeers = buildDivisionPeerScores(currentDiv, 1);
  const rank =
    prevPeers.filter((score) => score > prevWeekXp).length + 1;

  const storedTotalXp = readStoredTotalXpSafe();
  const xpFloorDiv =
    storedTotalXp !== null ? getDivisionForXp(storedTotalXp) : currentDiv;

  let nextDivisionId: DivisionId = xpFloorDiv.id;
  let nextHeadStart = 0;
  let note: string | null = null;

  if (rank <= 5 && currentDiv.order < DIVISIONS.length - 1) {
    const promoted = DIVISIONS[currentDiv.order + 1];
    nextDivisionId =
      promoted.order >= xpFloorDiv.order ? promoted.id : xpFloorDiv.id;
    if (rank === 1) {
      nextHeadStart = currentDiv.headStartFirst;
    } else if (rank === 2) {
      nextHeadStart = currentDiv.headStartSecond;
    }
  } else if (rank >= 8 && currentDiv.order > xpFloorDiv.order) {
    nextDivisionId = DIVISIONS[currentDiv.order - 1].id;
  }

  return {
    ...state,
    currentDivisionId: nextDivisionId,
    headStartBonusXp: nextHeadStart,
    lastEvaluatedWeekKey: currentWeekKey,
    lastPromotionNote: note,
  };
}

export function recordDailyCheckIn(): ProgressionState {
  const raw = loadRawState();
  const todayDate = new Date();
  const today = formatIsoDate(todayDate);
  const currentWeekKey = formatIsoDate(getStartOfIsoWeek(todayDate));
  const rolled = evaluateWeeklyDivisionRollover(raw, currentWeekKey);
  const hasToday = rolled.activeDates.includes(today);
  const nextDates = hasToday
    ? rolled.activeDates
    : Array.from(new Set([...rolled.activeDates, today])).sort();
  const computedLongest = Math.max(
    rolled.longestStreak,
    computeLongestStreakFromDates(nextDates)
  );
  if (
    !hasToday ||
    computedLongest !== rolled.longestStreak ||
    rolled.lastEvaluatedWeekKey !== raw.lastEvaluatedWeekKey
  ) {
    const nextState: ProgressionState = {
      ...rolled,
      activeDates: nextDates,
      longestStreak: computedLongest,
      lastCheckInDate: today,
    };
    saveRawState(nextState);
    return nextState;
  }
  return rolled;
}

export function recordWeeklyXp(amount: number): ProgressionState {
  if (!Number.isFinite(amount) || amount <= 0) return loadRawState();
  const raw = loadRawState();
  const today = new Date();
  const todayIso = formatIsoDate(today);
  const weekKey = formatIsoDate(getStartOfIsoWeek(today));
  const rolled = evaluateWeeklyDivisionRollover(raw, weekKey);
  const nextDates = rolled.activeDates.includes(todayIso)
    ? rolled.activeDates
    : Array.from(new Set([...rolled.activeDates, todayIso])).sort();
  const nextWeeklyXp = {
    ...rolled.weeklyXp,
    [weekKey]: (rolled.weeklyXp[weekKey] ?? 0) + Math.round(amount),
  };
  const nextState: ProgressionState = {
    ...rolled,
    activeDates: nextDates,
    weeklyXp: nextWeeklyXp,
    longestStreak: Math.max(
      rolled.longestStreak,
      computeLongestStreakFromDates(nextDates)
    ),
    lastCheckInDate: todayIso,
  };
  saveRawState(nextState);
  return nextState;
}

export function dismissPromotionNote() {
  const state = loadRawState();
  if (!state.lastPromotionNote) return;
  saveRawState({ ...state, lastPromotionNote: null });
}

export function buildStreakPeriods(activeDates: string[]): StreakPeriod[] {
  const sorted = Array.from(new Set(activeDates)).sort();
  if (sorted.length === 0) return [];
  const periods: StreakPeriod[] = [];
  let start = sorted[0];
  let end = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    const prev = parseIsoLocal(end);
    const curr = parseIsoLocal(sorted[i]);
    const diff = Math.round(
      (curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24)
    );
    if (diff === 1) {
      end = sorted[i];
    } else if (diff > 1) {
      periods.push({ periodStart: start, periodEnd: end });
      start = sorted[i];
      end = sorted[i];
    }
  }
  periods.push({ periodStart: start, periodEnd: end });
  return periods;
}

export function computeStreakSummary(state: ProgressionState) {
  const currentStreak = computeCurrentStreak(state.activeDates);
  const longestStreak = Math.max(
    state.longestStreak,
    currentStreak,
    computeLongestStreakFromDates(state.activeDates)
  );
  const totalActiveDays = state.activeDates.length;
  const streakPeriods = buildStreakPeriods(state.activeDates);
  const nextTier =
    STREAK_TIERS.find((t) => t.days > currentStreak) ??
    STREAK_TIERS[STREAK_TIERS.length - 1];
  return {
    currentStreak,
    longestStreak,
    totalActiveDays,
    streakPeriods,
    nextTier,
  };
}

const DIVISION_ROSTERS: Record<DivisionId, string[]> = {
  bronze: [
    "Camille Laurent",
    "Lucas Moreau",
    "Inès Benali",
    "Hugo Lefèvre",
    "Chloé Girard",
    "Théo Bernard",
    "Manon Petit",
    "Nathan Roux",
    "Léa Dupont",
  ],
  argent: [
    "Emma Chevalier",
    "Raphaël Fontaine",
    "Jade Mercier",
    "Louis Blanc",
    "Zoé Garnier",
    "Arthur Faure",
    "Lina Roussel",
    "Gabriel Morin",
    "Mila Gauthier",
  ],
  or: [
    "Sofia Haddad",
    "Mathis Robert",
    "Clara Noel",
    "Jules Fabre",
    "Eva Lambert",
    "Adam Bonnet",
    "Alice Marchand",
    "Enzo Caron",
    "Romane Colin",
  ],
  emeraude: [
    "Salma Toumi",
    "Paul Lefort",
    "Louise Perrin",
    "Noah André",
    "Agathe Vidal",
    "Sacha Clement",
    "Margaux Henry",
    "Tom Barbier",
    "Ambre Arnaud",
  ],
  diamant: [
    "Yasmine Kaci",
    "Victor Lemoine",
    "Nora Delacroix",
    "Eliott Meyer",
    "Éléonore Roy",
    "Bastien Renaud",
    "Anaïs Dumas",
    "Marius Gaillard",
    "Rose Boyer",
  ],
};

const BASE_PEER_SCORES = [760, 650, 560, 470, 390, 315, 250, 185, 125];

function buildDivisionPeerScores(
  division: DivisionMeta,
  weeksAgo: number
): number[] {
  const weekMult =
    weeksAgo === 0 ? 1 : weeksAgo === 1 ? 0.94 : weeksAgo === 2 ? 0.87 : 0.82;
  return BASE_PEER_SCORES.map((base, idx) => {
    const jitter = ((idx * 29 + weeksAgo * 43 + division.order * 17) % 60) - 25;
    return Math.max(
      40,
      Math.round(base * division.weeklyScale * weekMult + jitter)
    );
  });
}

export function formatFrenchShortDate(iso: string): string {
  try {
    const dt = parseIsoLocal(iso);
    return dt.toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "short",
    });
  } catch {
    return iso;
  }
}

export function buildLeaderboardRuns(params: {
  state: ProgressionState;
  divisionId: DivisionId;
  totalXp: number;
  level: number;
  currentUserName?: string;
}): LeaderboardRunData[] {
  const {
    state,
    divisionId,
    totalXp,
    level,
    currentUserName = "Vous",
  } = params;
  const division = getDivisionById(divisionId);
  const xpDerivedDivisionId = getDivisionForXp(totalXp).id;
  const userActualDivisionId =
    getDivisionById(xpDerivedDivisionId).order >= getDivisionById(state.currentDivisionId).order
      ? xpDerivedDivisionId
      : state.currentDivisionId;
  const isUserDivision = divisionId === userActualDivisionId;
  const now = new Date();
  const thisMonday = getStartOfIsoWeek(now);
  const currentUserId = "current-user";
  const peerNames = DIVISION_ROSTERS[divisionId];

  const makeRun = (
    weeksAgo: number,
    id: string,
    labelOverride?: string
  ): LeaderboardRunData => {
    const start = addDays(thisMonday, -7 * weeksAgo);
    const end = addDays(start, 6);
    const weekKey = formatIsoDate(start);
    const endKey = formatIsoDate(end);

    const peerScores = buildDivisionPeerScores(division, weeksAgo);
    const entries: Array<{
      userId: string;
      userName: string;
      value: number;
      byline: string;
      isCurrentUser: boolean;
    }> = peerNames.map((name, idx) => ({
      userId: `${divisionId}-peer-${idx + 1}`,
      userName: name,
      value: peerScores[idx],
      byline: `Division ${division.name} · Niv. ${Math.max(
        2,
        division.order * 4 + (10 - idx)
      )}`,
      isCurrentUser: false,
    }));

    const headStartBonus =
      isUserDivision && weeksAgo === 0 ? state.headStartBonusXp : 0;

    if (isUserDivision) {
      const recordedWeekXp = state.weeklyXp[weekKey];
      const baseUserWeekXp =
        weeksAgo === 0
          ? Math.max(
              recordedWeekXp ?? 0,
              Math.min(totalXp, recordedWeekXp ?? totalXp)
            )
          : recordedWeekXp ?? 0;

      entries.push({
        userId: currentUserId,
        userName: currentUserName,
        value: baseUserWeekXp + headStartBonus,
        byline:
          headStartBonus > 0
            ? `Division ${division.name} · Niv. ${level} · +${headStartBonus} XP d'avance`
            : `Division ${division.name} · Niv. ${level}`,
        isCurrentUser: true,
      });
    } else {
      // Include a 10th division peer so non-user divisions always display 10 ranked rows
      entries.push({
        userId: `${divisionId}-peer-10`,
        userName: "Thibault Martin",
        value: Math.max(25, Math.round(85 * division.weeklyScale)),
        byline: `Division ${division.name} · Niv. ${Math.max(1, division.order * 4 + 1)}`,
        isCurrentUser: false,
      });
    }

    entries.sort((a, b) => {
      if (b.value !== a.value) return b.value - a.value;
      return a.isCurrentUser ? -1 : b.isCurrentUser ? 1 : 0;
    });

    const isTopDivision = division.order === DIVISIONS.length - 1;
    const isBottomDivision = division.order === 0;

    const ranked: LeaderboardRankingItem[] = entries.map((entry, idx) => {
      const rank = idx + 1;
      let zone: LeaderboardRankingItem["zone"] = "stay";
      let headStartForRank: number | undefined;
      if (rank <= 2) {
        zone = "head-start";
        headStartForRank =
          rank === 1 ? division.headStartFirst : division.headStartSecond;
      } else if (rank <= 5) {
        zone = isTopDivision ? "stay" : "promotion";
      } else if (rank >= 8) {
        zone = isBottomDivision ? "stay" : "relegation";
      }

      return {
        userId: entry.userId,
        userName: entry.userName,
        rank,
        value: entry.value,
        byline: entry.byline,
        displayed: idx < 6 || entry.isCurrentUser || rank >= 8,
        isCurrentUser: entry.isCurrentUser,
        zone,
        headStartBonus: headStartForRank,
      };
    });

    const podiumRankings: LeaderboardRanking[] = ranked
      .slice(0, 3)
      .map((r) => ({
        userId: r.userId,
        userName: r.userName,
        rank: r.rank,
        value: r.value,
      }));

    const label =
      labelOverride ??
      `${formatFrenchShortDate(weekKey)} – ${formatFrenchShortDate(endKey)}`;

    return {
      id,
      label,
      divisionId,
      fromDate: weekKey,
      toDate: endKey,
      podiumRankings,
      rankings: ranked,
      userHeadStartXp: headStartBonus,
    };
  };

  return [
    makeRun(0, "this-week", "Cette semaine"),
    makeRun(1, "last-week", "Semaine dernière"),
    makeRun(2, "2-weeks-ago"),
    makeRun(3, "3-weeks-ago"),
  ];
}

function buildEvolvingMilestone(params: {
  id: string;
  name: string;
  description: string;
  environmentLabel: string;
  trigger: MilestoneTrigger;
  currentValue: number;
  unitLabel: string;
  rarityBase: number;
  stages: MilestoneStage[];
  nowIso: string;
}): UserMilestone {
  const {
    id,
    name,
    description,
    environmentLabel,
    trigger,
    currentValue,
    unitLabel,
    rarityBase,
    stages,
    nowIso,
  } = params;

  const completed = stages.filter((s) => currentValue >= s.value);
  const completedStages = completed.length;
  const lastCompleted = completed[completed.length - 1] ?? null;
  const nextStage = stages[completedStages] ?? null;

  // Determine 3 mastery levels (Niv. I / II / III) based on reached stage tier
  const tier1Stages = stages.filter((s) => s.tier === 1);
  const tier2Stages = stages.filter((s) => s.tier === 2);
  const tier3Stages = stages.filter((s) => s.tier === 3);

  const tier1Done =
    tier1Stages.length > 0 && currentValue >= tier1Stages[0].value;
  const tier2Done =
    tier2Stages.length > 0 && currentValue >= tier2Stages[0].value;
  const tier3Done =
    tier3Stages.length > 0 &&
    currentValue >= tier3Stages[tier3Stages.length - 1].value;

  let currentTier: 0 | 1 | 2 | 3 = 0;
  if (tier3Done || (tier3Stages.length > 0 && currentValue >= tier3Stages[0].value)) {
    currentTier = 3;
  } else if (tier2Done) {
    currentTier = 2;
  } else if (tier1Done) {
    currentTier = 1;
  }

  const tierLabel =
    currentTier === 3
      ? "Niv. III"
      : currentTier === 2
        ? "Niv. II"
        : currentTier === 1
          ? "Niv. I"
          : "Verrouillé";

  const targetValue = nextStage
    ? nextStage.value
    : stages[stages.length - 1].value;

  const prevValue = lastCompleted ? lastCompleted.value : 0;
  const span = Math.max(1, targetValue - prevValue);
  const progress = nextStage
    ? Math.min(100, Math.max(0, Math.round(((currentValue - prevValue) / span) * 100)))
    : 100;

  const rarity = Math.max(
    1,
    Math.round(rarityBase / Math.max(1, 1 + currentTier * 0.85 + completedStages * 0.2))
  );

  const stageBadgeText = lastCompleted
    ? lastCompleted.label
    : `Objectif : ${stages[0].label}`;

  return {
    id,
    name,
    description,
    environmentLabel,
    trigger,
    achievedAt: completedStages > 0 ? nowIso : null,
    progress,
    rarity,
    currentValue,
    targetValue,
    unitLabel,
    currentTier,
    maxTier: 3,
    tierLabel,
    stages,
    completedStages,
    stageBadgeText,
  };
}

export function computeUserMilestones(params: {
  xp: number;
  level: number;
  state: ProgressionState;
  kanbanCards: KanbanCard[];
  sessions: ChatSession[];
}): {
  highlightedMilestones: UserMilestone[];
  milestones: UserMilestone[];
} {
  const { xp, level, state, kanbanCards, sessions } = params;
  const { currentStreak, longestStreak, totalActiveDays } =
    computeStreakSummary(state);
  const bestStreak = Math.max(currentStreak, longestStreak);

  const decks = loadFlashcardDecks();
  const quizzes = loadQuizzes();
  const fiches = loadRevisionSheets();

  const masteredCards = decks.reduce(
    (sum, deck) =>
      sum + deck.cards.filter((card) => isCardMastered(card)).length,
    0
  );
  const doneTasks = kanbanCards.filter((c) => c.columnId === "done").length;
  const completedQuizzes = quizzes.filter(
    (q) => typeof q.bestScorePercent === "number"
  ).length;
  const divisionOrder = getDivisionForXp(xp).order + 1;
  const nowIso = new Date().toISOString();

  // Streak stages: every 5 days + special milestones (3j, 1re semaine 7j, 1er mois 30j, 6 mois 180j, 1 an 365j)
  const streakStages: MilestoneStage[] = [
    { value: 3, label: "3j · Élan", tier: 1, special: true },
    { value: 5, label: "5 jours", tier: 1 },
    { value: 7, label: "7j · 1re sem.", tier: 1, special: true },
    { value: 10, label: "10 jours", tier: 2 },
    { value: 15, label: "15 jours", tier: 2 },
    { value: 20, label: "20 jours", tier: 2 },
    { value: 25, label: "25 jours", tier: 2 },
    { value: 30, label: "30j · 1er mois", tier: 2, special: true },
    { value: 35, label: "35 jours", tier: 3 },
    { value: 40, label: "40 jours", tier: 3 },
    { value: 45, label: "45 jours", tier: 3 },
    { value: 50, label: "50 jours", tier: 3 },
    { value: 60, label: "60 jours", tier: 3 },
    { value: 75, label: "75 jours", tier: 3 },
    { value: 100, label: "100 jours", tier: 3, special: true },
    { value: 180, label: "180j · 6 mois", tier: 3, special: true },
    { value: 365, label: "365j · 1 an", tier: 3, special: true },
  ];

  const list: UserMilestone[] = [
    buildEvolvingMilestone({
      id: "env-streak",
      name: "Premier Élan",
      description:
        "Badge évolutif de série : un palier tous les 5 jours, plus 1re semaine, 1er mois, 6 mois et 1 an d'affilée.",
      environmentLabel: "Séries",
      trigger: "streak",
      currentValue: bestStreak,
      unitLabel: "jours",
      rarityBase: 48,
      stages: streakStages,
      nowIso,
    }),
    buildEvolvingMilestone({
      id: "env-active-days",
      name: "Présence Durable",
      description:
        "Cumulez des jours actifs dans l'application, même non consécutifs, pour faire évoluer ce badge.",
      environmentLabel: "Assiduité",
      trigger: "streak",
      currentValue: totalActiveDays,
      unitLabel: "jours",
      rarityBase: 42,
      stages: [
        { value: 5, label: "5 jours", tier: 1 },
        { value: 10, label: "10 jours", tier: 1 },
        { value: 15, label: "15 jours", tier: 1 },
        { value: 20, label: "20 jours", tier: 2 },
        { value: 30, label: "30j · 1 mois", tier: 2, special: true },
        { value: 50, label: "50 jours", tier: 2 },
        { value: 100, label: "100 jours", tier: 3, special: true },
        { value: 180, label: "180j · 6 mois", tier: 3, special: true },
        { value: 365, label: "365j · 1 an", tier: 3, special: true },
      ],
      nowIso,
    }),
    buildEvolvingMilestone({
      id: "env-xp",
      name: "Stratège XP",
      description:
        "Accumulez de l'expérience grâce à toutes vos sessions, quiz, flashcards et tâches.",
      environmentLabel: "Expérience",
      trigger: "xp",
      currentValue: xp,
      unitLabel: "XP",
      rarityBase: 44,
      stages: [
        { value: 200, label: "200 XP", tier: 1 },
        { value: 800, label: "800 XP", tier: 1 },
        { value: 1800, label: "1 800 XP", tier: 1 },
        { value: 3800, label: "3 800 XP", tier: 2 },
        { value: 7800, label: "7 800 XP", tier: 2 },
        { value: 15800, label: "15 800 XP", tier: 2 },
        { value: 29800, label: "29 800 XP", tier: 3, special: true },
        { value: 59800, label: "59 800 XP", tier: 3, special: true },
        { value: 99800, label: "99 800 XP", tier: 3, special: true },
      ],
      nowIso,
    }),
    buildEvolvingMilestone({
      id: "env-levels",
      name: "Maître des Niveaux",
      description:
        "Grimpez du rang Beginner jusqu'au sommet Éclairé (niveau 500).",
      environmentLabel: "Niveaux",
      trigger: "metric",
      currentValue: level,
      unitLabel: "niv.",
      rarityBase: 39,
      stages: [
        { value: 5, label: "Niv. 5 · Novice", tier: 1 },
        { value: 10, label: "Niv. 10 · Inter.", tier: 1 },
        { value: 20, label: "Niv. 20 · Pro", tier: 1, special: true },
        { value: 40, label: "Niv. 40 · Expert", tier: 2 },
        { value: 80, label: "Niv. 80 · Maître", tier: 2 },
        { value: 150, label: "Niv. 150 · G. Maître", tier: 3, special: true },
        { value: 300, label: "Niv. 300 · Éclairé", tier: 3, special: true },
        { value: 500, label: "Niv. 500 · Max", tier: 3, special: true },
      ],
      nowIso,
    }),
    buildEvolvingMilestone({
      id: "env-divisions",
      name: "Ascendant",
      description:
        "Progressez dans les 5 divisions hebdomadaires du classement, de Bronze à Diamant.",
      environmentLabel: "Classement",
      trigger: "division",
      currentValue: divisionOrder,
      unitLabel: "div.",
      rarityBase: 46,
      stages: [
        { value: 1, label: "Bronze", tier: 1 },
        { value: 2, label: "Argent", tier: 1 },
        { value: 3, label: "Or", tier: 2, special: true },
        { value: 4, label: "Émeraude", tier: 3 },
        { value: 5, label: "Diamant", tier: 3, special: true },
      ],
      nowIso,
    }),
    buildEvolvingMilestone({
      id: "env-tasks",
      name: "Objectifs Validés",
      description:
        "Terminez vos tâches dans le tableau Kanban ou le chronomètre de focus.",
      environmentLabel: "Tâches",
      trigger: "tasks",
      currentValue: doneTasks,
      unitLabel: "tâches",
      rarityBase: 36,
      stages: [
        { value: 5, label: "5 tâches", tier: 1 },
        { value: 10, label: "10 tâches", tier: 1 },
        { value: 20, label: "20 tâches", tier: 2 },
        { value: 35, label: "35 tâches", tier: 2 },
        { value: 50, label: "50 tâches", tier: 2, special: true },
        { value: 100, label: "100 tâches", tier: 3, special: true },
        { value: 200, label: "200 tâches", tier: 3, special: true },
      ],
      nowIso,
    }),
    buildEvolvingMilestone({
      id: "env-flashcards",
      name: "Mémoire Vive",
      description:
        "Maîtrisez un nombre croissant de flashcards dans l'espace Apprentissage.",
      environmentLabel: "Flashcards",
      trigger: "flashcards",
      currentValue: masteredCards,
      unitLabel: "cartes",
      rarityBase: 32,
      stages: [
        { value: 5, label: "5 cartes", tier: 1 },
        { value: 10, label: "10 cartes", tier: 1 },
        { value: 25, label: "25 cartes", tier: 2 },
        { value: 50, label: "50 cartes", tier: 2, special: true },
        { value: 100, label: "100 cartes", tier: 3 },
        { value: 250, label: "250 cartes", tier: 3, special: true },
        { value: 500, label: "500 cartes", tier: 3, special: true },
      ],
      nowIso,
    }),
    buildEvolvingMilestone({
      id: "env-quiz",
      name: "Esprit Vif",
      description:
        "Complétez des quiz pour valider vos connaissances et débloquer les paliers supérieurs.",
      environmentLabel: "Quiz",
      trigger: "quiz",
      currentValue: completedQuizzes,
      unitLabel: "quiz",
      rarityBase: 30,
      stages: [
        { value: 1, label: "1 quiz", tier: 1 },
        { value: 3, label: "3 quiz", tier: 1 },
        { value: 5, label: "5 quiz", tier: 1 },
        { value: 10, label: "10 quiz", tier: 2 },
        { value: 20, label: "20 quiz", tier: 2, special: true },
        { value: 50, label: "50 quiz", tier: 3, special: true },
        { value: 100, label: "100 quiz", tier: 3, special: true },
      ],
      nowIso,
    }),
    buildEvolvingMilestone({
      id: "env-fiches",
      name: "Synthèse Claire",
      description:
        "Rédigez et structurez vos fiches de révision pour ancrer les notions clés.",
      environmentLabel: "Fiches",
      trigger: "fiches",
      currentValue: fiches.length,
      unitLabel: "fiches",
      rarityBase: 34,
      stages: [
        { value: 1, label: "1 fiche", tier: 1 },
        { value: 3, label: "3 fiches", tier: 1 },
        { value: 5, label: "5 fiches", tier: 1 },
        { value: 10, label: "10 fiches", tier: 2 },
        { value: 20, label: "20 fiches", tier: 2, special: true },
        { value: 35, label: "35 fiches", tier: 3 },
        { value: 50, label: "50 fiches", tier: 3, special: true },
      ],
      nowIso,
    }),
    buildEvolvingMilestone({
      id: "env-sessions",
      name: "Curiosité Active",
      description:
        "Lancez des sessions d'étude guidées avec l'assistant pour explorer chaque matière.",
      environmentLabel: "Chat IA",
      trigger: "sessions",
      currentValue: sessions.length,
      unitLabel: "sessions",
      rarityBase: 35,
      stages: [
        { value: 5, label: "5 sessions", tier: 1 },
        { value: 10, label: "10 sessions", tier: 1 },
        { value: 20, label: "20 sessions", tier: 2 },
        { value: 40, label: "40 sessions", tier: 2 },
        { value: 75, label: "75 sessions", tier: 3 },
        { value: 120, label: "120 sessions", tier: 3, special: true },
        { value: 200, label: "200 sessions", tier: 3, special: true },
      ],
      nowIso,
    }),
  ];

  const sortedForSpotlight = [...list].sort((a, b) => {
    if (b.currentTier !== a.currentTier) return b.currentTier - a.currentTier;
    if (b.completedStages !== a.completedStages) {
      return b.completedStages - a.completedStages;
    }
    return b.progress - a.progress;
  });

  return {
    highlightedMilestones: sortedForSpotlight.slice(0, 3),
    milestones: list,
  };
}
