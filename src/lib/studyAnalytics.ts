import { isAfter, isSameDay, startOfDay, startOfToday } from "date-fns";
import { loadSubjects, type SubjectFolder } from "../components/SubjectsManager";
import { type CalendarData } from "../components/ui/fullscreen-calendar";
import { type KanbanCard } from "../components/ui/kanban-board";
import { type ChatSession } from "../types/chat";
import {
  isCardDue,
  isCardMastered,
  loadFlashcardDecks,
  loadFlashcardReviews,
  type FlashcardDeck,
} from "../types/flashcards";
import {
  loadQuizzes,
  loadRevisionSheets,
  type QuizDeck,
  type RevisionSheet,
} from "../types/learningSpace";
import {
  ANNALS_CATALOG,
  loadGeneratedAnnals,
  loadSavedAnnalIds,
} from "../data/annalsCatalog";

export type AnalyticsRubricId =
  | "global"
  | "tasks"
  | "subjects"
  | "schedule"
  | "flashcards"
  | "chat";

export type AnalyticsRangeId = "7d" | "30d" | "all";

export interface StoredPomodoroSnapshot {
  task: string;
  focusMinutes: number;
  week: number[];
  todayRounds: number;
}

export interface FlashcardsEmptyReadyMetrics {
  decksCount: number;
  cardsCount: number;
  reviewedToday: number;
  masteredCount: number;
  dueCount: number;
  retentionRate: number | null;
  streakDays: number;
  weekReviews: number[];
  isModuleAvailable: boolean;
  decks: FlashcardDeck[];
}

export interface BarDatum {
  label: string;
  shortLabel: string;
  value: number;
  secondaryValue?: number;
  secondaryLabel?: string;
  meta: string;
  isForecast?: boolean;
}

export interface SplinePoint {
  label: string;
  shortLabel: string;
  primary: number;
  baseline: number;
  meta: string;
}

export interface DonutPart {
  label: string;
  value: number;
  emptyNote?: string;
}

export interface SubjectChapterDetail {
  id: string;
  number: number;
  title: string;
  coursesCount: number;
  courseNames: string[];
  exercisesCount: number;
  exerciseNames: string[];
}

export interface SubjectAnalyticsItem {
  id: string;
  name: string;
  group: string;
  chaptersCount: number;
  coursesCount: number;
  exercisesCount: number;
  fichesCount: number;
  quizzesCount: number;
  annalsCount: number;
  tasksCount: number;
  doneTasksCount: number;
  inProgressTasksCount: number;
  highPriorityCount: number;
  workScore: number; // 0..100 composite evolution for that subject
  masteryStars: number; // 1..5
  colorHex: string;
  chapters: SubjectChapterDetail[];
}

export interface SubjectProgressionPoint {
  label: string;
  shortLabel: string;
  overall: number;
  tasksAndCourses: number;
  flashcardsAndRetention: number;
  eventsCount: number;
  meta: string;
}

export interface SubjectProgressionSeries {
  id: string;
  name: string;
  group: string;
  colorHex: string;
  currentOverall: number;
  currentTasksAndCourses: number;
  currentFlashcards: number;
  deltaPoints: number;
  flashcardsCount: number;
  masteredCount: number;
  dueCount: number;
  retentionPercent: number | null;
  points: SubjectProgressionPoint[];
}

export interface AnalyticsRowItem {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  metricLabel: string;
  statusLabel: string;
  statusTone: "up" | "warn" | "primary" | "sea" | "muted" | "down";
  progressRatio: number;
  steps: Array<{ label: string; done: boolean }>;
  details: Array<{ label: string; value: string }>;
  targetPage:
    | "tasks"
    | "subjects"
    | "schedule"
    | "flashcards"
    | "chat"
    | "annals";
  targetLabel: string;
}

export interface AnalyticsSnapshot {
  studyScore: number;
  scoreDeltaPoints: number; // signed: can be negative when falling behind
  scoreHeadline: string;
  scoreSummary: string;
  xp: number;
  level: number;
  xpProgressPercent: number;

  // 7-day cross-workspace trend for global DualSplineAreaChart
  weeklyTrend: SplinePoint[];

  tasks: {
    total: number;
    backlog: number;
    progress: number;
    review: number;
    done: number;
    completionRate: number;
    taskDeltaPoints: number;
    highPriority: number;
    mediumPriority: number;
    lowPriority: number;
    bySubject: Array<{ subject: string; total: number; done: number }>;
  };

  pomodoro: {
    focusMinutes: number;
    weekMinutes: number[];
    weekTotalMinutes: number;
    todayRounds: number;
    dailyGoal: number;
    activeTask: string;
    focusTrendDelta: number; // signed % change recent 3d vs prior 4d
    consistencySegments: Array<{ label: string; ratio: number; minutes: number }>;
  };

  subjects: {
    totalSubjects: number;
    totalChapters: number;
    totalCourses: number;
    totalExercises: number;
    sciencesCount: number;
    humanitiesCount: number;
    domainCounts: Array<{ domain: string; count: number }>;
    averageCoverage: number;
    items: SubjectAnalyticsItem[];
    progressionLabels: Array<{ label: string; shortLabel: string }>;
    progressionSeries: SubjectProgressionSeries[];
  };

  schedule: {
    totalSlots: number;
    todaySlots: number;
    upcomingSlots: number;
    pastSlots: number;
    slotsByDayOfWeek: number[];
    upcomingList: Array<{
      id: number;
      name: string;
      dateStr: string;
      time: string;
      isToday: boolean;
    }>;
  };

  flashcards: FlashcardsEmptyReadyMetrics;

  learning: {
    fichesCount: number;
    fichesSectionsCount: number;
    quizzesCount: number;
    quizQuestionsCount: number;
    quizAttemptsCount: number;
    bestQuizAvgPercent: number | null;
    annalsTotalCount: number;
    annalsSavedCount: number;
    annalsGeneratedCount: number;
    sheets: RevisionSheet[];
    quizzes: QuizDeck[];
  };

  chat: {
    totalSessions: number;
    activeSessions: number;
    archivedSessions: number;
    userMessages: number;
    assistantMessages: number;
    attachmentsCount: number;
    actionsTriggeredCount: number;
    messagesLast7Days: number[];
    userMessagesLast7Days: number[];
    assistantMessagesLast7Days: number[];
    topModels: Array<{ modelName: string; count: number }>;
    automationsByKind: {
      tasks: number;
      schedule: number;
      timer: number;
      flashcards: number;
    };
  };

  heatmap: {
    matrix: number[][];
    maxCell: number;
    busiestLabel: string;
  };
}

const POMODORO_STORAGE_KEY = "atelier_noir_pomodoro_state_v1";

export const WEEKDAY_LABELS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
export const DAYPART_LABELS = [
  "00h – 08h",
  "08h – 12h",
  "12h – 17h",
  "17h – 00h",
];
export const DAYPART_SHORT = ["0–8h", "8–12h", "12–17h", "17–0h"];

export function loadPomodoroSnapshot(): StoredPomodoroSnapshot {
  const fallback: StoredPomodoroSnapshot = {
    task: "",
    focusMinutes: 25,
    week: [0, 0, 0, 0, 0, 0, 0],
    todayRounds: 0,
  };
  try {
    const raw = localStorage.getItem(POMODORO_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<StoredPomodoroSnapshot>;
    const week =
      Array.isArray(parsed.week) && parsed.week.length === 7
        ? parsed.week.map((v) => (Number.isFinite(v) && v >= 0 ? v : 0))
        : fallback.week;
    return {
      task: typeof parsed.task === "string" ? parsed.task : "",
      focusMinutes:
        typeof parsed.focusMinutes === "number" && parsed.focusMinutes > 0
          ? parsed.focusMinutes
          : 25,
      week,
      todayRounds:
        typeof parsed.todayRounds === "number" && parsed.todayRounds >= 0
          ? parsed.todayRounds
          : 0,
    };
  } catch {
    return fallback;
  }
}

export function loadFlashcardsSnapshot(): FlashcardsEmptyReadyMetrics {
  const decks = loadFlashcardDecks();
  const reviews = loadFlashcardReviews();
  const now = Date.now();
  const todayStart = startOfToday();

  const allCards = decks.flatMap((d) => d.cards);
  const cardsCount = allCards.length;
  const masteredCount = allCards.filter((c) => isCardMastered(c)).length;
  const dueCount = allCards.filter((c) => isCardDue(c, now)).length;

  const reviewedToday = reviews.filter((r) =>
    isSameDay(new Date(r.reviewedAt), todayStart)
  ).length;

  let retentionRate: number | null = null;
  if (reviews.length > 0) {
    const correctCount = reviews.filter((r) => r.correct).length;
    retentionRate = correctCount / reviews.length;
  } else {
    const totalPrevReviews = allCards.reduce((acc, c) => acc + c.totalReviews, 0);
    const totalPrevCorrect = allCards.reduce(
      (acc, c) => acc + c.correctReviews,
      0
    );
    if (totalPrevReviews > 0) {
      retentionRate = totalPrevCorrect / totalPrevReviews;
    }
  }

  // Last 7 days reviews array (index 6 = today)
  const weekReviews = [0, 0, 0, 0, 0, 0, 0];
  for (const rev of reviews) {
    const revDay = startOfDay(new Date(rev.reviewedAt));
    const diffDays = Math.floor(
      (todayStart.getTime() - revDay.getTime()) / 86_400_000
    );
    if (diffDays >= 0 && diffDays < 7) {
      weekReviews[6 - diffDays] += 1;
    }
  }

  let streakDays = 0;
  for (let i = weekReviews.length - 1; i >= 0; i--) {
    if (weekReviews[i] > 0) {
      streakDays += 1;
    } else if (i < weekReviews.length - 1) {
      break;
    }
  }

  return {
    decksCount: decks.length,
    cardsCount,
    reviewedToday,
    masteredCount,
    dueCount,
    retentionRate,
    streakDays,
    weekReviews,
    isModuleAvailable: true,
    decks,
  };
}

function mondayIndexFromJsDay(jsDay: number): number {
  return (jsDay + 6) % 7;
}

function hourToDaypartIndex(hour: number): number {
  if (hour < 8) return 0;
  if (hour < 12) return 1;
  if (hour < 17) return 2;
  return 3;
}

function parseSlotHour(timeStr: string): number {
  const match = /^(\d{1,2})/.exec(timeStr.trim());
  if (!match) return 14;
  const h = parseInt(match[1], 10);
  if (Number.isNaN(h)) return 14;
  return Math.max(0, Math.min(23, h));
}

export function computeStudyAnalytics(params: {
  kanbanCards: KanbanCard[];
  calendarData: CalendarData[];
  sessions: ChatSession[];
  xp: number;
  level: number;
  xpProgressPercent: number;
  modelNames: Record<string, string>;
  range?: AnalyticsRangeId;
  subjectsOverride?: SubjectFolder[];
}): AnalyticsSnapshot {
  const {
    kanbanCards,
    calendarData,
    sessions,
    xp,
    level,
    xpProgressPercent,
    modelNames,
    range = "30d",
  } = params;

  const subjectsList = params.subjectsOverride ?? loadSubjects();
  const pomodoro = loadPomodoroSnapshot();
  const flashcards = loadFlashcardsSnapshot();
  const allFlashcardReviews = loadFlashcardReviews();
  const revisionSheets = loadRevisionSheets();
  const quizzes = loadQuizzes();
  const generatedAnnals = loadGeneratedAnnals();
  const savedAnnalIds = loadSavedAnnalIds();
  const allAnnals = [...ANNALS_CATALOG, ...generatedAnnals];

  // 1. Tasks metrics
  const totalTasks = kanbanCards.length;
  const backlog = kanbanCards.filter((c) => c.columnId === "backlog").length;
  const progress = kanbanCards.filter((c) => c.columnId === "progress").length;
  const review = kanbanCards.filter((c) => c.columnId === "review").length;
  const done = kanbanCards.filter((c) => c.columnId === "done").length;
  const completionRate = totalTasks > 0 ? done / totalTasks : 0;

  const highPriority = kanbanCards.filter((c) => c.priority === "high").length;
  const mediumPriority = kanbanCards.filter(
    (c) => c.priority === "medium"
  ).length;
  const lowPriority = kanbanCards.filter((c) => c.priority === "low").length;

  const pendingHighPriority = kanbanCards.filter(
    (c) => c.columnId !== "done" && c.priority === "high"
  ).length;

  const taskDeltaPoints =
    totalTasks === 0
      ? 0
      : done - backlog - pendingHighPriority > 0
        ? Math.min(18, Math.round(((done - backlog * 0.4) / totalTasks) * 18))
        : -Math.min(
            24,
            Math.max(2, Math.round(((backlog + pendingHighPriority - done) / totalTasks) * 20))
          );

  const subjectTaskMap = new Map<string, { total: number; done: number }>();
  for (const card of kanbanCards) {
    const key = (card.tag || "Général").trim();
    const cur = subjectTaskMap.get(key) ?? { total: 0, done: 0 };
    cur.total += 1;
    if (card.columnId === "done") cur.done += 1;
    subjectTaskMap.set(key, cur);
  }
  const bySubject = Array.from(subjectTaskMap.entries()).map(
    ([subject, stats]) => ({
      subject,
      total: stats.total,
      done: stats.done,
    })
  );

  // 2. Pomodoro metrics & consistency
  const weekTotalMinutes = pomodoro.week.reduce((a, b) => a + b, 0);
  const dailyGoal = 100;
  const priorAvg =
    pomodoro.week.slice(0, 4).reduce((a, b) => a + b, 0) / 4;
  const recentAvg =
    pomodoro.week.slice(4, 7).reduce((a, b) => a + b, 0) / 3;
  const focusTrendDelta =
    priorAvg <= 0 && recentAvg <= 0
      ? -8 // idle decay signal when no focus recorded
      : priorAvg <= 0
        ? 18
        : Math.round(((recentAvg - priorAvg) / Math.max(10, priorAvg)) * 100);

  const todayJs = new Date().getDay();
  const consistencySegments = pomodoro.week.map((mins, idx) => {
    const offset = pomodoro.week.length - 1 - idx;
    const dIdx = mondayIndexFromJsDay((todayJs - offset + 7) % 7);
    const lbl = WEEKDAY_LABELS[dIdx];
    return {
      label: idx === pomodoro.week.length - 1 ? `${lbl} (Auj.)` : lbl,
      ratio: Math.min(1, mins / dailyGoal),
      minutes: mins,
    };
  });

  const matchesSubject = (candidate: string, subjectName: string) => {
    const c = candidate.trim().toLowerCase();
    const s = subjectName.trim().toLowerCase();
    if (!c || !s) return false;
    const firstWord = s.split(/[\s·&-]+/)[0] ?? s;
    return s.includes(c) || c.includes(s) || (firstWord.length >= 3 && c.includes(firstWord));
  };

  // 3. Subjects, Courses & Exercises metrics (with chapter details + learning links)
  const totalChapters = subjectsList.reduce(
    (acc, s) => acc + s.chapters.length,
    0
  );
  const totalCourses = subjectsList.reduce(
    (acc, s) =>
      acc + s.chapters.reduce((cAcc, ch) => cAcc + ch.files.length, 0),
    0
  );
  const totalExercises = subjectsList.reduce(
    (acc, s) =>
      acc +
      s.chapters.reduce((eAcc, ch) => eAcc + (ch.exercises?.length ?? 0), 0),
    0
  );
  const domainMap = new Map<string, number>();
  for (const s of subjectsList) {
    const dom = s.group || "Autres";
    domainMap.set(dom, (domainMap.get(dom) ?? 0) + 1);
  }
  const domainCounts = Array.from(domainMap.entries()).map(([domain, count]) => ({
    domain,
    count,
  }));
  const sciencesCount = subjectsList.filter(
    (s) => s.group === "Sciences"
  ).length;
  const humanitiesCount = subjectsList.filter(
    (s) => s.group === "Lettres & Humanités"
  ).length;

  const subjectItems: SubjectAnalyticsItem[] = subjectsList.map((sub) => {
    const chaptersCount = sub.chapters.length;
    const coursesCount = sub.chapters.reduce(
      (acc, ch) => acc + ch.files.length,
      0
    );
    const exercisesCount = sub.chapters.reduce(
      (acc, ch) => acc + (ch.exercises?.length ?? 0),
      0
    );
    const fichesCount = revisionSheets.filter((sh) =>
      matchesSubject(sh.subject, sub.name)
    ).length;
    const quizzesCount = quizzes.filter((q) =>
      matchesSubject(q.subject, sub.name)
    ).length;
    const annalsCount = allAnnals.filter((a) =>
      matchesSubject(a.subject, sub.name)
    ).length;

    const matchingTasks = kanbanCards.filter((card) =>
      matchesSubject(card.tag ?? "", sub.name)
    );
    const doneTasksCount = matchingTasks.filter(
      (t) => t.columnId === "done"
    ).length;
    const inProgressTasksCount = matchingTasks.filter(
      (t) => t.columnId === "progress" || t.columnId === "review"
    ).length;
    const highPriorityCount = matchingTasks.filter(
      (t) => t.priority === "high" && t.columnId !== "done"
    ).length;

    const chapProgress = Math.min(1, chaptersCount / 4) * 25;
    const resourceUnits = coursesCount + exercisesCount * 0.85;
    const courseProgress = Math.min(1, resourceUnits / 5) * 30;
    const learningProgress = Math.min(1, (fichesCount + quizzesCount) / 3) * 15;
    const taskProgress =
      matchingTasks.length > 0
        ? ((doneTasksCount + inProgressTasksCount * 0.45) /
            matchingTasks.length) *
          30
        : resourceUnits > 0 || fichesCount > 0 || quizzesCount > 0
          ? 15
          : 0;
    const workScore = Math.round(
      Math.max(
        0,
        Math.min(
          100,
          chapProgress + courseProgress + learningProgress + taskProgress
        )
      )
    );
    const masteryStars = Math.max(
      1,
      Math.min(5, Math.round(workScore / 20))
    );

    const chapters: SubjectChapterDetail[] = sub.chapters.map((ch) => ({
      id: ch.id,
      number: ch.number,
      title: ch.title,
      coursesCount: ch.files.length,
      courseNames: ch.files.map((f) => f.name),
      exercisesCount: ch.exercises?.length ?? 0,
      exerciseNames: (ch.exercises ?? []).map((ex) => ex.name),
    }));

    return {
      id: sub.id,
      name: sub.name,
      group: sub.group || "Autres",
      chaptersCount,
      coursesCount,
      exercisesCount,
      fichesCount,
      quizzesCount,
      annalsCount,
      tasksCount: matchingTasks.length,
      doneTasksCount,
      inProgressTasksCount,
      highPriorityCount,
      workScore,
      masteryStars,
      colorHex: sub.palette.b1,
      chapters,
    };
  });

  const averageCoverage =
    subjectItems.length > 0
      ? Math.round(
          subjectItems.reduce((acc, s) => acc + s.workScore, 0) /
            subjectItems.length
        )
      : 0;

  // 3b. Interactive per-subject progression timeline across 7 buckets matching range
  const todayBase = startOfToday();
  const bucketSpanDays = range === "7d" ? 1 : range === "30d" ? 4 : 7;
  const bucketCount = 7;
  const progressionBuckets = Array.from({ length: bucketCount }, (_, i) => {
    const offsetBuckets = bucketCount - 1 - i;
    const endMs = todayBase.getTime() - offsetBuckets * bucketSpanDays * 86_400_000 + 86_400_000 - 1;
    const startMs = endMs - bucketSpanDays * 86_400_000 + 1;
    const endDate = new Date(endMs);
    const shortLabel =
      bucketSpanDays === 1
        ? WEEKDAY_LABELS[mondayIndexFromJsDay(endDate.getDay())]
        : endDate.toLocaleDateString("fr-FR", { day: "2-digit", month: "short" });
    const label =
      i === bucketCount - 1
        ? `${shortLabel} (Auj.)`
        : bucketSpanDays === 1
          ? shortLabel
          : `Jusqu'au ${shortLabel}`;
    return { startMs, endMs, shortLabel, label };
  });

  const progressionLabels = progressionBuckets.map((b) => ({
    label: b.label,
    shortLabel: b.shortLabel,
  }));

  const progressionSeries: SubjectProgressionSeries[] = subjectItems.map((subItem) => {
    const matchingDecks = flashcards.decks.filter((d) =>
      matchesSubject(d.subject, subItem.name)
    );
    const matchingSheets = revisionSheets.filter((sh) =>
      matchesSubject(sh.subject, subItem.name)
    );
    const matchingQuizzes = quizzes.filter((q) =>
      matchesSubject(q.subject, subItem.name)
    );
    const deckCards = matchingDecks.flatMap((d) => d.cards);
    const flashcardsCount = deckCards.length;
    const masteredCount = deckCards.filter((c) => isCardMastered(c)).length;
    const dueCount = deckCards.filter((c) => isCardDue(c, Date.now())).length;

    const matchingReviews = allFlashcardReviews.filter((r) =>
      matchesSubject(r.subject, subItem.name)
    );
    let retentionPercent: number | null = null;
    if (matchingReviews.length > 0) {
      const ok = matchingReviews.filter((r) => r.correct).length;
      retentionPercent = Math.round((ok / matchingReviews.length) * 100);
    } else if (deckCards.length > 0) {
      const totalRev = deckCards.reduce((acc, c) => acc + c.totalReviews, 0);
      const totalOk = deckCards.reduce((acc, c) => acc + c.correctReviews, 0);
      if (totalRev > 0) {
        retentionPercent = Math.round((totalOk / totalRev) * 100);
      }
    }

    const bestQuizScores = matchingQuizzes
      .map((q) => q.bestScorePercent)
      .filter((s): s is number => typeof s === "number");
    const quizAvg =
      bestQuizScores.length > 0
        ? Math.round(
            bestQuizScores.reduce((a, b) => a + b, 0) / bestQuizScores.length
          )
        : null;

    const flashcardScore =
      flashcardsCount > 0
        ? Math.round(
            (masteredCount / flashcardsCount) * 55 +
              ((retentionPercent ?? 60) / 100) * 45
          )
        : 0;
    const sheetQuizBonus = Math.min(
      100,
      matchingSheets.length * 22 +
        matchingQuizzes.length * 18 +
        (quizAvg !== null ? Math.round(quizAvg * 0.35) : 0)
    );
    const currentFlashcards =
      flashcardsCount > 0
        ? Math.min(100, Math.round(flashcardScore * 0.8 + sheetQuizBonus * 0.2))
        : sheetQuizBonus;

    const currentTasksAndCourses = subItem.workScore;
    const currentOverall =
      flashcardsCount > 0 || matchingSheets.length > 0 || matchingQuizzes.length > 0
        ? Math.round(currentTasksAndCourses * 0.65 + currentFlashcards * 0.35)
        : currentTasksAndCourses;

    // Count real activity events per bucket for this subject (reviews, fiches, quizzes, scheduled slots, chat mentions)
    const bucketEvents = progressionBuckets.map((b) => {
      let count = 0;
      for (const r of matchingReviews) {
        if (r.reviewedAt >= b.startMs && r.reviewedAt <= b.endMs) count += 1;
      }
      for (const sh of matchingSheets) {
        if (sh.updatedAt >= b.startMs && sh.updatedAt <= b.endMs) count += 1;
      }
      for (const q of matchingQuizzes) {
        if (q.updatedAt >= b.startMs && q.updatedAt <= b.endMs) count += 1;
      }
      for (const entry of calendarData) {
        const ts = startOfDay(entry.day).getTime() + 43_200_000;
        if (ts >= b.startMs && ts <= b.endMs) {
          count += entry.events.filter((e) =>
            matchesSubject(e.name, subItem.name)
          ).length;
        }
      }
      for (const sess of sessions) {
        for (const m of sess.messages) {
          const ts = m.createdAt ?? sess.updatedAt;
          if (ts >= b.startMs && ts <= b.endMs && matchesSubject(m.text, subItem.name)) {
            count += 1;
          }
        }
      }
      return count;
    });

    const totalBucketEvents = bucketEvents.reduce((a, b) => a + b, 0);
    // Distribute progression trajectory up to current live metrics using activity distribution
    let cumulativeEvents = 0;
    const points: SubjectProgressionPoint[] = progressionBuckets.map((b, idx) => {
      cumulativeEvents += bucketEvents[idx];
      const linearStep = (idx + 1) / bucketCount;
      const eventRatio =
        totalBucketEvents > 0
          ? 0.45 + 0.55 * (cumulativeEvents / totalBucketEvents)
          : 0.62 + 0.38 * linearStep;
      const ratio = idx === bucketCount - 1 ? 1 : Math.min(0.98, Math.max(0.35, eventRatio));

      const overall = Math.round(currentOverall * ratio);
      const tasksAndCourses = Math.round(currentTasksAndCourses * ratio);
      const flashcardsAndRetention = Math.round(currentFlashcards * ratio);

      return {
        label: b.label,
        shortLabel: b.shortLabel,
        overall,
        tasksAndCourses,
        flashcardsAndRetention,
        eventsCount: bucketEvents[idx],
        meta: `${subItem.chaptersCount} chap. · ${subItem.coursesCount + subItem.exercisesCount} docs · ${subItem.doneTasksCount}/${subItem.tasksCount} tâches · ${flashcardsCount} cartes`,
      };
    });

    const firstVal = points[0]?.overall ?? 0;
    const lastVal = points[points.length - 1]?.overall ?? 0;

    return {
      id: subItem.id,
      name: subItem.name,
      group: subItem.group,
      colorHex: subItem.colorHex,
      currentOverall,
      currentTasksAndCourses,
      currentFlashcards,
      deltaPoints: lastVal - firstVal,
      flashcardsCount,
      masteredCount,
      dueCount,
      retentionPercent,
      points,
    };
  });

  // 4. Schedule metrics
  const today = startOfToday();
  const slotsByDayOfWeek = [0, 0, 0, 0, 0, 0, 0];
  let totalSlots = 0;
  let todaySlots = 0;
  let upcomingSlots = 0;
  let pastSlots = 0;
  const upcomingList: AnalyticsSnapshot["schedule"]["upcomingList"] = [];

  for (const entry of calendarData) {
    const dayStart = startOfDay(entry.day);
    const weekdayIdx = mondayIndexFromJsDay(dayStart.getDay());
    const slotCount = entry.events.length;
    totalSlots += slotCount;
    slotsByDayOfWeek[weekdayIdx] += slotCount;

    if (isSameDay(dayStart, today)) {
      todaySlots += slotCount;
    } else if (isAfter(dayStart, today)) {
      upcomingSlots += slotCount;
    } else {
      pastSlots += slotCount;
    }

    if (isSameDay(dayStart, today) || isAfter(dayStart, today)) {
      for (const evt of entry.events) {
        upcomingList.push({
          id: evt.id,
          name: evt.name,
          dateStr: dayStart.toLocaleDateString("fr-FR", {
            weekday: "short",
            day: "numeric",
            month: "short",
          }),
          time: evt.time,
          isToday: isSameDay(dayStart, today),
        });
      }
    }
  }
  upcomingList.sort((a, b) =>
    a.isToday === b.isToday ? 0 : a.isToday ? -1 : 1
  );

  // 5. Chat & Automation metrics
  const nowMs = Date.now();
  const rangeWindowMs =
    range === "7d"
      ? 7 * 86_400_000
      : range === "30d"
        ? 30 * 86_400_000
        : Infinity;

  const activeSessions = sessions.filter((s) => !s.archived).length;
  const archivedSessions = sessions.filter((s) => s.archived).length;

  let userMessages = 0;
  let assistantMessages = 0;
  let attachmentsCount = 0;
  let actionsTriggeredCount = 0;
  const automationsByKind = {
    tasks: 0,
    schedule: 0,
    timer: 0,
    flashcards: 0,
  };
  const messagesLast7Days = [0, 0, 0, 0, 0, 0, 0];
  const userMessagesLast7Days = [0, 0, 0, 0, 0, 0, 0];
  const assistantMessagesLast7Days = [0, 0, 0, 0, 0, 0, 0];
  const modelCounts = new Map<string, number>();

  for (const session of sessions) {
    const sessionInRange =
      rangeWindowMs === Infinity || nowMs - session.updatedAt <= rangeWindowMs;
    if (sessionInRange) {
      const mLabel = modelNames[session.modelId] ?? session.modelId;
      modelCounts.set(mLabel, (modelCounts.get(mLabel) ?? 0) + 1);
    }

    for (const msg of session.messages) {
      const created = msg.createdAt ?? session.updatedAt;
      if (rangeWindowMs !== Infinity && nowMs - created > rangeWindowMs) {
        continue;
      }
      if (msg.role === "user") {
        userMessages += 1;
        attachmentsCount += msg.attachments?.length ?? 0;
      } else {
        assistantMessages += 1;
        const acts = msg.actions ?? [];
        actionsTriggeredCount += acts.length;
        for (const a of acts) {
          if (a.kind === "create_tasks") automationsByKind.tasks += 1;
          else if (a.kind === "schedule_slots") automationsByKind.schedule += 1;
          else if (a.kind === "start_timer") automationsByKind.timer += 1;
          else if (a.kind === "create_flashcards")
            automationsByKind.flashcards += 1;
        }
      }
      const msgDay = startOfDay(new Date(created));
      const diffDays = Math.floor(
        (today.getTime() - msgDay.getTime()) / 86_400_000
      );
      if (diffDays >= 0 && diffDays < 7) {
        const idx = 6 - diffDays;
        messagesLast7Days[idx] += 1;
        if (msg.role === "user") userMessagesLast7Days[idx] += 1;
        else assistantMessagesLast7Days[idx] += 1;
      }
    }
  }

  const topModels = Array.from(modelCounts.entries())
    .map(([modelName, count]) => ({ modelName, count }))
    .sort((a, b) => b.count - a.count);

  // 6. Heatmap (4 dayparts x 7 weekdays Lun..Dim)
  const matrix = [
    [0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0],
  ];

  for (const entry of calendarData) {
    const col = mondayIndexFromJsDay(entry.day.getDay());
    for (const evt of entry.events) {
      const row = hourToDaypartIndex(parseSlotHour(evt.time));
      matrix[row][col] += 1;
    }
  }

  for (const session of sessions) {
    for (const msg of session.messages) {
      const ts = msg.createdAt ?? session.updatedAt;
      if (rangeWindowMs !== Infinity && nowMs - ts > rangeWindowMs) continue;
      const d = new Date(ts);
      const col = mondayIndexFromJsDay(d.getDay());
      const row = hourToDaypartIndex(d.getHours());
      matrix[row][col] += 1;
    }
  }

  pomodoro.week.forEach((mins, idx) => {
    if (mins <= 0) return;
    const offsetFromToday = pomodoro.week.length - 1 - idx;
    const targetJsDay = (todayJs - offsetFromToday + 7) % 7;
    const col = mondayIndexFromJsDay(targetJsDay);
    const blocks = Math.max(1, Math.round(mins / 25));
    matrix[2][col] += blocks;
  });

  let maxCell = 0;
  let bestRow = 2;
  let bestCol = 0;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 7; c++) {
      if (matrix[r][c] > maxCell) {
        maxCell = matrix[r][c];
        bestRow = r;
        bestCol = c;
      }
    }
  }
  const busiestLabel =
    maxCell > 0
      ? `${WEEKDAY_LABELS[bestCol]} · ${DAYPART_LABELS[bestRow]} (${maxCell})`
      : "Aucune activité enregistrée";

  // 7. 7-day cross-workspace trend (Pomodoro + Schedule + Chat + Flashcards vs Baseline Goal)
  const weeklyTrend: SplinePoint[] = Array.from({ length: 7 }, (_, i) => {
    const offset = 6 - i;
    const dIdx = mondayIndexFromJsDay((todayJs - offset + 7) % 7);
    const lbl = WEEKDAY_LABELS[dIdx];
    const focusPts = Math.round((pomodoro.week[i] ?? 0) / 10);
    const chatPts = (messagesLast7Days[i] ?? 0) * 2;
    const schedPts = (slotsByDayOfWeek[dIdx] ?? 0) * 4;
    const cardPts = flashcards.weekReviews[i] ?? 0;
    const totalActivity = focusPts + chatPts + schedPts + cardPts;
    const baseline = 12;
    return {
      label: i === 6 ? `${lbl} (Auj.)` : lbl,
      shortLabel: lbl,
      primary: totalActivity,
      baseline,
      meta: `${pomodoro.week[i] ?? 0}m focus · ${slotsByDayOfWeek[dIdx] ?? 0} créneau(x) · ${cardPts} carte(s) · ${messagesLast7Days[i] ?? 0} msg`,
    };
  });

  // 8. Real composite Study Score (0..100) + signed scoreDeltaPoints
  const taskScore =
    totalTasks > 0
      ? Math.round(
          ((done + progress * 0.45 + review * 0.65) / totalTasks) * 35
        )
      : 0;
  const focusScore = Math.min(30, Math.round((weekTotalMinutes / 210) * 30));
  const scheduleScore = Math.min(
    20,
    Math.round(((todaySlots + upcomingSlots) / 6) * 20)
  );
  const engagementScore = Math.min(
    15,
    Math.round(
      (Math.min(totalCourses + totalExercises, 14) / 14) * 6 +
        (Math.min(revisionSheets.length + quizzes.length + savedAnnalIds.length, 10) /
          10) *
          5 +
        (Math.min(userMessages, 10) / 10) * 4
    )
  );
  const studyScore = Math.max(
    0,
    Math.min(100, taskScore + focusScore + scheduleScore + engagementScore)
  );

  // Genuine signed evolution delta: turns negative when backlog/urgency outweighs progress or score < 50
  const backlogDrag = Math.round(
    (backlog * 1.4 + pendingHighPriority * 2.2) - done * 1.8
  );
  const focusBonus =
    weekTotalMinutes >= 90
      ? Math.round(weekTotalMinutes / 45)
      : weekTotalMinutes === 0 && totalTasks > 0
        ? -4
        : 0;

  let scoreDeltaPoints = focusBonus - backlogDrag + pomodoro.todayRounds;
  if (studyScore < 25 && scoreDeltaPoints >= 0) {
    scoreDeltaPoints = Math.min(-5, -(Math.max(5, backlog + pendingHighPriority)));
  } else if (studyScore < 50 && scoreDeltaPoints > 0 && pendingHighPriority > done) {
    scoreDeltaPoints = -Math.max(2, pendingHighPriority - done);
  }
  scoreDeltaPoints = Math.max(-30, Math.min(30, scoreDeltaPoints));

  let scoreHeadline = "Espace prêt pour vos révisions";
  let scoreSummary =
    "Ajoutez des tâches, planifiez vos créneaux ou lancez une session Pomodoro pour voir votre score progresser.";
  if (studyScore >= 75) {
    scoreHeadline = "Rythme d'étude solide";
    scoreSummary =
      "Vos tâches progressent régulièrement, votre emploi du temps est structuré et vos blocs de concentration restent constants.";
  } else if (studyScore >= 50) {
    scoreHeadline = "Progression régulière";
    scoreSummary =
      "Votre base de cours et vos créneaux sont en place. Poursuivez vos cycles Pomodoro pour dépasser le palier des 75 pts.";
  } else if (studyScore > 25) {
    scoreHeadline = "Progression fragilisée (< 50 %)";
    scoreSummary =
      "Plusieurs tâches restent en attente ou le temps de focus hebdomadaire est inférieur à l'objectif. Finalisez une priorité haute.";
  } else {
    scoreHeadline = "Alerte progression critique (≤ 25 %)";
    scoreSummary =
      "Votre indice est très bas. Terminez une tâche prioritaire et lancez un bloc Pomodoro de 25 min pour inverser la tendance.";
  }

  const fichesSectionsCount = revisionSheets.reduce(
    (acc, sh) => acc + sh.sections.length,
    0
  );
  const quizQuestionsCount = quizzes.reduce(
    (acc, q) => acc + q.questions.length,
    0
  );
  const quizAttemptsCount = quizzes.reduce(
    (acc, q) => acc + q.attemptsCount,
    0
  );
  const quizScores = quizzes
    .map((q) => q.bestScorePercent)
    .filter((v): v is number => typeof v === "number");
  const bestQuizAvgPercent =
    quizScores.length > 0
      ? Math.round(quizScores.reduce((a, b) => a + b, 0) / quizScores.length)
      : null;

  return {
    studyScore,
    scoreDeltaPoints,
    scoreHeadline,
    scoreSummary,
    xp,
    level,
    xpProgressPercent,
    weeklyTrend,
    tasks: {
      total: totalTasks,
      backlog,
      progress,
      review,
      done,
      completionRate,
      taskDeltaPoints,
      highPriority,
      mediumPriority,
      lowPriority,
      bySubject,
    },
    pomodoro: {
      focusMinutes: pomodoro.focusMinutes,
      weekMinutes: pomodoro.week,
      weekTotalMinutes,
      todayRounds: pomodoro.todayRounds,
      dailyGoal,
      activeTask: pomodoro.task,
      focusTrendDelta,
      consistencySegments,
    },
    subjects: {
      totalSubjects: subjectsList.length,
      totalChapters,
      totalCourses,
      totalExercises,
      sciencesCount,
      humanitiesCount,
      domainCounts,
      averageCoverage,
      items: subjectItems,
      progressionLabels,
      progressionSeries,
    },
    schedule: {
      totalSlots,
      todaySlots,
      upcomingSlots,
      pastSlots,
      slotsByDayOfWeek,
      upcomingList,
    },
    flashcards,
    learning: {
      fichesCount: revisionSheets.length,
      fichesSectionsCount,
      quizzesCount: quizzes.length,
      quizQuestionsCount,
      quizAttemptsCount,
      bestQuizAvgPercent,
      annalsTotalCount: allAnnals.length,
      annalsSavedCount: savedAnnalIds.length,
      annalsGeneratedCount: generatedAnnals.length,
      sheets: revisionSheets,
      quizzes,
    },
    chat: {
      totalSessions: sessions.length,
      activeSessions,
      archivedSessions,
      userMessages,
      assistantMessages,
      attachmentsCount,
      actionsTriggeredCount,
      messagesLast7Days,
      userMessagesLast7Days,
      assistantMessagesLast7Days,
      topModels,
      automationsByKind,
    },
    heatmap: {
      matrix,
      maxCell,
      busiestLabel,
    },
  };
}

export function getRubricBarData(
  snap: AnalyticsSnapshot,
  rubric: AnalyticsRubricId
): {
  title: string;
  subtitle: string;
  unit: string;
  bars: BarDatum[];
  avgValue: number;
  emptyText?: string;
} {
  if (rubric === "tasks") {
    const todayJs = new Date().getDay();
    const bars: BarDatum[] = snap.pomodoro.weekMinutes.map((mins, i) => {
      const offset = snap.pomodoro.weekMinutes.length - 1 - i;
      const dIdx = mondayIndexFromJsDay((todayJs - offset + 7) % 7);
      const lbl = WEEKDAY_LABELS[dIdx];
      return {
        label: i === snap.pomodoro.weekMinutes.length - 1 ? `${lbl} (Auj.)` : lbl,
        shortLabel: lbl,
        value: mins,
        meta: `${mins} min · Objectif ${snap.pomodoro.dailyGoal} min`,
      };
    });
    const avgValue =
      bars.reduce((acc, b) => acc + b.value, 0) / Math.max(1, bars.length);
    return {
      title: "Concentration Pomodoro (7 jours)",
      subtitle: `${snap.pomodoro.weekTotalMinutes} min au total cette semaine`,
      unit: "min",
      bars,
      avgValue,
    };
  }

  if (rubric === "subjects") {
    const bars: BarDatum[] = snap.subjects.items.map((item) => ({
      label: item.name,
      shortLabel: item.name.slice(0, 5),
      value: item.workScore,
      secondaryValue: item.coursesCount,
      secondaryLabel: "Cours",
      meta: `Évolution ${item.workScore}% · ${item.coursesCount} cours · ${item.doneTasksCount}/${item.tasksCount} tâches`,
    }));
    const avgValue =
      bars.reduce((acc, b) => acc + b.value, 0) / Math.max(1, bars.length);
    return {
      title: "Indice de travail par matière",
      subtitle: `${snap.subjects.averageCoverage}% de couverture moyenne sur ${snap.subjects.totalSubjects} matières`,
      unit: "%",
      bars,
      avgValue,
    };
  }

  if (rubric === "schedule") {
    const bars: BarDatum[] = WEEKDAY_LABELS.map((lbl, idx) => {
      const count = snap.schedule.slotsByDayOfWeek[idx] ?? 0;
      return {
        label: lbl,
        shortLabel: lbl,
        value: count,
        meta: `${count} créneau${count > 1 ? "x" : ""} planifié${count > 1 ? "s" : ""}`,
      };
    });
    const avgValue =
      bars.reduce((acc, b) => acc + b.value, 0) / Math.max(1, bars.length);
    return {
      title: "Charge hebdomadaire planifiée",
      subtitle: `${snap.schedule.totalSlots} créneaux dans l'emploi du temps`,
      unit: "créneaux",
      bars,
      avgValue,
    };
  }

  if (rubric === "flashcards") {
    const todayJsFc = new Date().getDay();
    const bars: BarDatum[] = snap.flashcards.weekReviews.map((count, i) => {
      const offset = snap.flashcards.weekReviews.length - 1 - i;
      const dIdx = mondayIndexFromJsDay((todayJsFc - offset + 7) % 7);
      const lbl = WEEKDAY_LABELS[dIdx];
      return {
        label: i === snap.flashcards.weekReviews.length - 1 ? `${lbl} (Auj.)` : lbl,
        shortLabel: lbl,
        value: count,
        meta: `${count} carte${count > 1 ? "s" : ""} révisée${count > 1 ? "s" : ""}`,
      };
    });
    const avgValue =
      bars.reduce((acc, b) => acc + b.value, 0) / Math.max(1, bars.length);
    return {
      title: "Révisions Flashcards (7 jours)",
      subtitle: `${snap.flashcards.cardsCount} carte(s) · ${snap.flashcards.dueCount} à revoir · ${snap.flashcards.masteredCount} maîtrisée(s)`,
      unit: "cartes",
      bars,
      avgValue,
    };
  }

  if (rubric === "chat") {
    const todayJs2 = new Date().getDay();
    const bars: BarDatum[] = snap.chat.messagesLast7Days.map((count, i) => {
      const offset = snap.chat.messagesLast7Days.length - 1 - i;
      const dIdx = mondayIndexFromJsDay((todayJs2 - offset + 7) % 7);
      const lbl = WEEKDAY_LABELS[dIdx];
      return {
        label: i === snap.chat.messagesLast7Days.length - 1 ? `${lbl} (Auj.)` : lbl,
        shortLabel: lbl,
        value: count,
        meta: `${count} message${count > 1 ? "s" : ""} échangé${count > 1 ? "s" : ""}`,
      };
    });
    const avgValue =
      bars.reduce((acc, b) => acc + b.value, 0) / Math.max(1, bars.length);
    return {
      title: "Échanges IA sur 7 jours",
      subtitle: `${snap.chat.userMessages + snap.chat.assistantMessages} messages · ${snap.chat.actionsTriggeredCount} automatisation(s)`,
      unit: "msg",
      bars,
      avgValue,
    };
  }

  const bars: BarDatum[] = [
    {
      label: "Tâches",
      shortLabel: "Tâches",
      value: snap.tasks.total,
      meta: `${snap.tasks.done} terminée(s) sur ${snap.tasks.total}`,
    },
    {
      label: "Chapitres",
      shortLabel: "Chap.",
      value: snap.subjects.totalChapters,
      meta: `${snap.subjects.totalChapters} chapitres dans ${snap.subjects.totalSubjects} matières`,
    },
    {
      label: "Cours & Exos",
      shortLabel: "Cours",
      value: snap.subjects.totalCourses + snap.subjects.totalExercises,
      meta: `${snap.subjects.totalCourses} cours · ${snap.subjects.totalExercises} exercice(s)`,
    },
    {
      label: "Créneaux",
      shortLabel: "Agenda",
      value: snap.schedule.totalSlots,
      meta: `${snap.schedule.upcomingSlots + snap.schedule.todaySlots} à venir`,
    },
    {
      label: "Flashcards",
      shortLabel: "Cartes",
      value: snap.flashcards.cardsCount,
      meta: `${snap.flashcards.cardsCount} carte(s) · ${snap.flashcards.dueCount} à revoir`,
    },
    {
      label: "Fiches & Quizz",
      shortLabel: "Fiches",
      value: snap.learning.fichesCount + snap.learning.quizzesCount,
      meta: `${snap.learning.fichesCount} fiche(s) · ${snap.learning.quizzesCount} quiz`,
    },
    {
      label: "Annales",
      shortLabel: "Annales",
      value: snap.learning.annalsSavedCount + snap.learning.annalsGeneratedCount,
      meta: `${snap.learning.annalsSavedCount} favori(s) · ${snap.learning.annalsGeneratedCount} généré(s) · ${snap.learning.annalsTotalCount} au catalogue`,
    },
    {
      label: "Échanges IA",
      shortLabel: "Chat",
      value: snap.chat.userMessages,
      meta: `${snap.chat.userMessages} question(s) posée(s)`,
    },
  ];
  const avgValue =
    bars.reduce((acc, b) => acc + b.value, 0) / Math.max(1, bars.length);

  return {
    title: "Volume d'activité par rubrique",
    subtitle: "Vue transversale de votre espace d'étude",
    unit: "éléments",
    bars,
    avgValue,
  };
}

export function getRubricDonutData(
  snap: AnalyticsSnapshot,
  rubric: AnalyticsRubricId
): {
  title: string;
  tip: string;
  total: number;
  totalLabel: string;
  parts: DonutPart[];
  isEmpty?: boolean;
} {
  if (rubric === "tasks") {
    const parts: DonutPart[] = [
      { label: "Haute priorité", value: snap.tasks.highPriority },
      { label: "Moyenne priorité", value: snap.tasks.mediumPriority },
      { label: "Basse priorité", value: snap.tasks.lowPriority },
    ];
    return {
      title: "Priorités des tâches",
      tip: "Répartition de vos tâches par niveau d'urgence.",
      total: snap.tasks.total,
      totalLabel: "tâches au total",
      parts,
      isEmpty: snap.tasks.total === 0,
    };
  }

  if (rubric === "subjects") {
    const domainTotals = new Map<string, number>();
    for (const s of snap.subjects.items) {
      const dom = s.group || "Autres";
      const val = s.coursesCount + s.exercisesCount;
      domainTotals.set(dom, (domainTotals.get(dom) ?? 0) + val);
    }
    const parts: DonutPart[] = Array.from(domainTotals.entries())
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value);
    const total = parts.reduce((acc, p) => acc + p.value, 0);
    return {
      title: "Équilibre des domaines",
      tip: "Répartition dynamique des cours et exercices selon vos domaines de matières.",
      total,
      totalLabel: "documents enregistrés",
      parts: parts.length > 0 ? parts : [{ label: "Aucun domaine", value: 0 }],
      isEmpty: total === 0,
    };
  }

  if (rubric === "schedule") {
    return {
      title: "État des créneaux",
      tip: "Répartition entre créneaux du jour, à venir et passés.",
      total: snap.schedule.totalSlots,
      totalLabel: "créneaux au total",
      parts: [
        { label: "Aujourd'hui", value: snap.schedule.todaySlots },
        { label: "À venir", value: snap.schedule.upcomingSlots },
        { label: "Passés", value: snap.schedule.pastSlots },
      ],
      isEmpty: snap.schedule.totalSlots === 0,
    };
  }

  if (rubric === "flashcards") {
    const learningCount = Math.max(
      0,
      snap.flashcards.cardsCount -
        snap.flashcards.masteredCount -
        snap.flashcards.dueCount
    );
    return {
      title: "Maîtrise de l'apprentissage",
      tip: "Répartition entre cartes maîtrisées, à revoir, fiches et quizz.",
      total:
        snap.flashcards.cardsCount +
        snap.learning.fichesCount +
        snap.learning.quizzesCount,
      totalLabel: "ressources actives",
      parts: [
        { label: "Cartes maîtrisées", value: snap.flashcards.masteredCount },
        { label: "Cartes à revoir", value: snap.flashcards.dueCount },
        { label: "En consolidation", value: learningCount },
        {
          label: "Fiches & Quizz",
          value: snap.learning.fichesCount + snap.learning.quizzesCount,
        },
      ],
      isEmpty:
        snap.flashcards.cardsCount +
          snap.learning.fichesCount +
          snap.learning.quizzesCount ===
        0,
    };
  }

  if (rubric === "chat") {
    const parts: DonutPart[] =
      snap.chat.topModels.length > 0
        ? snap.chat.topModels.slice(0, 4).map((m) => ({
            label: m.modelName,
            value: m.count,
          }))
        : [{ label: "Aucune session", value: 0 }];
    return {
      title: "Modèles IA utilisés",
      tip: "Répartition de vos sessions de discussion par modèle.",
      total: snap.chat.totalSessions,
      totalLabel: "conversations",
      parts,
      isEmpty: snap.chat.totalSessions === 0,
    };
  }

  const parts: DonutPart[] = [
    { label: "Tâches terminées", value: snap.tasks.done },
    {
      label: "Tâches actives",
      value: snap.tasks.progress + snap.tasks.review,
    },
    {
      label: "Créneaux à venir",
      value: snap.schedule.todaySlots + snap.schedule.upcomingSlots,
    },
    {
      label: "Cours & Exercices",
      value: snap.subjects.totalCourses + snap.subjects.totalExercises,
    },
    {
      label: "Fiches & Quizz",
      value: snap.learning.fichesCount + snap.learning.quizzesCount,
    },
  ];
  const total = parts.reduce((acc, p) => acc + p.value, 0);
  return {
    title: "Répartition de l'effort",
    tip: "Éléments actifs répartis entre tâches, planning, bibliothèque et espace d'apprentissage.",
    total,
    totalLabel: "éléments suivis",
    parts,
    isEmpty: total === 0,
  };
}

export function getRubricRows(
  snap: AnalyticsSnapshot,
  rubric: AnalyticsRubricId,
  kanbanCards: KanbanCard[],
  sessions: ChatSession[],
  modelNames: Record<string, string>
): AnalyticsRowItem[] {
  if (rubric === "tasks") {
    return kanbanCards.map((c) => {
      const doneStep = c.columnId === "done";
      const reviewStep = c.columnId === "review" || doneStep;
      const progressStep = c.columnId === "progress" || reviewStep;
      const statusMap: Record<
        string,
        { label: string; tone: AnalyticsRowItem["statusTone"]; ratio: number }
      > = {
        backlog: { label: "À faire", tone: "warn", ratio: 0.25 },
        progress: { label: "En cours", tone: "primary", ratio: 0.55 },
        review: { label: "À réviser", tone: "sea", ratio: 0.8 },
        done: { label: "Terminé", tone: "up", ratio: 1 },
      };
      const st = statusMap[c.columnId] ?? statusMap.backlog;
      const prioLabel =
        c.priority === "high"
          ? "Haute"
          : c.priority === "medium"
            ? "Moyenne"
            : "Basse";

      return {
        id: c.id,
        title: c.title,
        subtitle: c.description || "Aucune description détaillée",
        category: c.tag || "Général",
        metricLabel: `Priorité ${prioLabel}`,
        statusLabel: st.label,
        statusTone: st.tone,
        progressRatio:
          typeof c.progress === "number" ? c.progress / 100 : st.ratio,
        steps: [
          { label: "Créée", done: true },
          { label: "En cours", done: progressStep },
          { label: "Révision", done: reviewStep },
          { label: "Terminée", done: doneStep },
        ],
        details: [
          { label: "Matière", value: c.tag || "Général" },
          { label: "Priorité", value: prioLabel },
          { label: "Statut", value: st.label },
        ],
        targetPage: "tasks",
        targetLabel: "Ouvrir dans Tâches",
      };
    });
  }

  if (rubric === "subjects") {
    return snap.subjects.items.map((item) => ({
      id: item.id,
      title: item.name,
      subtitle: `${item.chaptersCount} chap. · ${item.coursesCount} cours · ${item.exercisesCount} exo(s) · ${item.fichesCount} fiche(s) · ${item.quizzesCount} quiz`,
      category: item.group,
      metricLabel: `${item.workScore}%`,
      statusLabel:
        item.workScore >= 60
          ? "Avancement solide"
          : item.workScore > 25
            ? "En progression"
            : "À renforcer",
      statusTone:
        item.workScore >= 60
          ? "up"
          : item.workScore > 25
            ? "warn"
            : "down",
      progressRatio: item.workScore / 100,
      steps: [
        { label: "Matière", done: true },
        { label: "Chapitres", done: item.chaptersCount > 0 },
        { label: "Cours & Exos", done: item.coursesCount + item.exercisesCount > 0 },
        {
          label: "Fiches / Quizz",
          done: item.fichesCount + item.quizzesCount > 0,
        },
      ],
      details: [
        { label: "Domaine", value: item.group },
        { label: "Chapitres", value: String(item.chaptersCount) },
        { label: "Cours", value: String(item.coursesCount) },
        { label: "Exercices", value: String(item.exercisesCount) },
        { label: "Fiches de révision", value: String(item.fichesCount) },
        { label: "Quizz", value: String(item.quizzesCount) },
        { label: "Annales liées", value: String(item.annalsCount) },
        {
          label: "Tâches liées",
          value: `${item.doneTasksCount}/${item.tasksCount}`,
        },
      ],
      targetPage: "subjects",
      targetLabel: "Ouvrir Matières et cours",
    }));
  }

  if (rubric === "schedule") {
    return snap.schedule.upcomingList.map((slot) => ({
      id: `slot-${slot.id}`,
      title: slot.name,
      subtitle: `${slot.dateStr} à ${slot.time}`,
      category: slot.isToday ? "Aujourd'hui" : "À venir",
      metricLabel: slot.time,
      statusLabel: slot.isToday ? "Prévu aujourd'hui" : "Planifié",
      statusTone: slot.isToday ? "primary" : "sea",
      progressRatio: slot.isToday ? 0.85 : 0.45,
      steps: [
        { label: "Créé", done: true },
        { label: "Planifié", done: true },
        { label: "Jour J", done: slot.isToday },
        { label: "Validé", done: false },
      ],
      details: [
        { label: "Date", value: slot.dateStr },
        { label: "Horaire", value: slot.time },
        { label: "Statut", value: slot.isToday ? "Aujourd'hui" : "À venir" },
      ],
      targetPage: "schedule",
      targetLabel: "Ouvrir Emploi du temps",
    }));
  }

  if (rubric === "flashcards") {
    const deckRows: AnalyticsRowItem[] = snap.flashcards.decks.map((deck) => {
      const mastered = deck.cards.filter((c) => isCardMastered(c)).length;
      const due = deck.cards.filter((c) => isCardDue(c)).length;
      const reviewsTotal = deck.cards.reduce((a, c) => a + c.totalReviews, 0);
      const correctTotal = deck.cards.reduce((a, c) => a + c.correctReviews, 0);
      const retentionPct =
        reviewsTotal > 0 ? Math.round((correctTotal / reviewsTotal) * 100) : null;
      const progressRatio =
        deck.cards.length > 0 ? mastered / deck.cards.length : 0;

      return {
        id: deck.id,
        title: deck.title || `${deck.subject}${deck.chapter ? ` · ${deck.chapter}` : ""}`,
        subtitle: `Flashcards · ${deck.cards.length} carte(s) · ${due} à revoir · ${mastered} maîtrisée(s)`,
        category: deck.subject,
        metricLabel: `${deck.cards.length} cartes`,
        statusLabel:
          due === 0 && deck.cards.length > 0
            ? "À jour"
            : `${due} à revoir`,
        statusTone:
          due === 0 && deck.cards.length > 0
            ? "up"
            : reviewsTotal > 0
              ? "primary"
              : "warn",
        progressRatio,
        steps: [
          { label: "Paquet créé", done: true },
          { label: "1ère révision", done: reviewsTotal > 0 },
          { label: "En cours", done: due < deck.cards.length },
          { label: "Maîtrisé", done: deck.cards.length > 0 && mastered === deck.cards.length },
        ],
        details: [
          { label: "Type", value: "Flashcards" },
          { label: "Matière", value: deck.subject },
          { label: "Cartes", value: String(deck.cards.length) },
          { label: "À revoir", value: String(due) },
          {
            label: "Rétention",
            value: retentionPct === null ? "Aucune passe" : `${retentionPct}%`,
          },
        ],
        targetPage: "flashcards",
        targetLabel: "Ouvrir l'espace d'apprentissage",
      };
    });

    const sheetRows: AnalyticsRowItem[] = snap.learning.sheets.map((sheet) => ({
      id: `sheet-${sheet.id}`,
      title: sheet.title,
      subtitle: `Fiche de révision · ${sheet.sections.length} section(s) · ${sheet.keyFormulas.length} formule(s)`,
      category: sheet.subject,
      metricLabel: `${sheet.sections.length} sec.`,
      statusLabel: "Fiche prête",
      statusTone: "sea",
      progressRatio: Math.min(1, sheet.sections.length / 4),
      steps: [
        { label: "Fiche créée", done: true },
        { label: "Sections", done: sheet.sections.length > 0 },
        { label: "Formules & Pièges", done: sheet.keyFormulas.length + sheet.traps.length > 0 },
      ],
      details: [
        { label: "Type", value: "Fiche de révision" },
        { label: "Matière", value: sheet.subject },
        { label: "Sections", value: String(sheet.sections.length) },
        { label: "Formules clés", value: String(sheet.keyFormulas.length) },
        { label: "Pièges signalés", value: String(sheet.traps.length) },
      ],
      targetPage: "flashcards",
      targetLabel: "Ouvrir les fiches",
    }));

    const quizRows: AnalyticsRowItem[] = snap.learning.quizzes.map((quiz) => ({
      id: `quiz-${quiz.id}`,
      title: quiz.title,
      subtitle: `Quiz · ${quiz.questions.length} question(s) · ${quiz.durationMinutes} min · ${quiz.attemptsCount} essai(s)`,
      category: quiz.subject,
      metricLabel:
        typeof quiz.bestScorePercent === "number"
          ? `${quiz.bestScorePercent}%`
          : `${quiz.questions.length} Q`,
      statusLabel:
        typeof quiz.bestScorePercent === "number"
          ? `Meilleur score : ${quiz.bestScorePercent}%`
          : "À tenter",
      statusTone:
        typeof quiz.bestScorePercent === "number"
          ? quiz.bestScorePercent >= 70
            ? "up"
            : "warn"
          : "primary",
      progressRatio:
        typeof quiz.bestScorePercent === "number"
          ? quiz.bestScorePercent / 100
          : 0.2,
      steps: [
        { label: "Quiz prêt", done: quiz.questions.length > 0 },
        { label: "Tenté", done: quiz.attemptsCount > 0 },
        {
          label: "Score ≥ 70 %",
          done: (quiz.bestScorePercent ?? 0) >= 70,
        },
      ],
      details: [
        { label: "Type", value: "Quiz" },
        { label: "Matière", value: quiz.subject },
        { label: "Questions", value: String(quiz.questions.length) },
        { label: "Durée", value: `${quiz.durationMinutes} min` },
        { label: "Tentatives", value: String(quiz.attemptsCount) },
      ],
      targetPage: "flashcards",
      targetLabel: "Ouvrir les quizz",
    }));

    return [...deckRows, ...sheetRows, ...quizRows];
  }

  if (rubric === "chat") {
    return sessions.map((s) => {
      const mCount = s.messages.length;
      const actCount = s.messages.reduce(
        (acc, m) => acc + (m.actions?.length ?? 0),
        0
      );
      return {
        id: s.id,
        title: s.title,
        subtitle: `${modelNames[s.modelId] ?? s.modelId} · ${mCount} message(s)`,
        category: s.archived ? "Archivée" : "Active",
        metricLabel: `${mCount} msg`,
        statusLabel:
          actCount > 0
            ? `${actCount} action(s) IA`
            : s.archived
              ? "Archivée"
              : "Active",
        statusTone: actCount > 0 ? "up" : s.archived ? "muted" : "primary",
        progressRatio: Math.min(1, mCount / 8),
        steps: [
          { label: "Ouverte", done: true },
          { label: "Question", done: mCount >= 1 },
          { label: "Synthèse", done: mCount >= 2 },
          { label: "Action espace", done: actCount > 0 },
        ],
        details: [
          { label: "Modèle", value: modelNames[s.modelId] ?? s.modelId },
          { label: "Messages", value: String(mCount) },
          { label: "Actions espace", value: String(actCount) },
          { label: "État", value: s.archived ? "Archivée" : "Active" },
        ],
        targetPage: "chat",
        targetLabel: "Ouvrir dans le Chat",
      };
    });
  }

  return [
    {
      id: "mod-tasks",
      title: "Tâches & Chronomètre",
      subtitle: `${snap.tasks.done} terminée(s) · ${snap.tasks.progress} en cours · ${snap.pomodoro.weekTotalMinutes} min focus`,
      category: "Organisation",
      metricLabel: `${Math.round(snap.tasks.completionRate * 100)}%`,
      statusLabel:
        snap.tasks.total > 0
          ? `${snap.tasks.done}/${snap.tasks.total} finies`
          : "Aucune tâche",
      statusTone:
        snap.tasks.completionRate >= 0.5
          ? "up"
          : snap.tasks.completionRate > 0.25
            ? "warn"
            : "down",
      progressRatio: snap.tasks.completionRate,
      steps: [
        { label: "À faire", done: snap.tasks.total > 0 },
        { label: "En cours", done: snap.tasks.progress > 0 || snap.tasks.done > 0 },
        { label: "Chrono", done: snap.pomodoro.weekTotalMinutes > 0 },
        { label: "Terminées", done: snap.tasks.done > 0 },
      ],
      details: [
        { label: "Tâches totales", value: String(snap.tasks.total) },
        { label: "Terminées", value: String(snap.tasks.done) },
        { label: "Priorité haute", value: String(snap.tasks.highPriority) },
        {
          label: "Focus semaine",
          value: `${snap.pomodoro.weekTotalMinutes} min`,
        },
      ],
      targetPage: "tasks",
      targetLabel: "Ouvrir Tâches",
    },
    {
      id: "mod-subjects",
      title: "Matières, cours & exercices",
      subtitle: `${snap.subjects.totalSubjects} dossiers · ${snap.subjects.totalChapters} chapitres · ${snap.subjects.totalCourses} cours · ${snap.subjects.totalExercises} exo(s)`,
      category: "Ressources",
      metricLabel: `${snap.subjects.averageCoverage}%`,
      statusLabel: "Bibliothèque active",
      statusTone: "up",
      progressRatio: snap.subjects.averageCoverage / 100,
      steps: [
        { label: "Matières", done: snap.subjects.totalSubjects > 0 },
        { label: "Chapitres", done: snap.subjects.totalChapters > 0 },
        { label: "Cours & Exos", done: snap.subjects.totalCourses + snap.subjects.totalExercises > 0 },
        { label: "Révisions", done: snap.tasks.total > 0 },
      ],
      details: [
        { label: "Matières", value: String(snap.subjects.totalSubjects) },
        { label: "Chapitres", value: String(snap.subjects.totalChapters) },
        { label: "Cours importés", value: String(snap.subjects.totalCourses) },
        { label: "Exercices", value: String(snap.subjects.totalExercises) },
      ],
      targetPage: "subjects",
      targetLabel: "Ouvrir Matières et cours",
    },
    {
      id: "mod-schedule",
      title: "Emploi du temps",
      subtitle: `${snap.schedule.todaySlots} créneau(x) aujourd'hui · ${snap.schedule.upcomingSlots} à venir`,
      category: "Planification",
      metricLabel: `${snap.schedule.totalSlots} créneaux`,
      statusLabel:
        snap.schedule.todaySlots > 0 ? "Actif aujourd'hui" : "Planifié",
      statusTone: snap.schedule.todaySlots > 0 ? "primary" : "sea",
      progressRatio: Math.min(1, snap.schedule.totalSlots / 8),
      steps: [
        { label: "Agenda", done: true },
        { label: "Créneaux", done: snap.schedule.totalSlots > 0 },
        { label: "Aujourd'hui", done: snap.schedule.todaySlots > 0 },
        { label: "Régularité", done: snap.schedule.upcomingSlots > 0 },
      ],
      details: [
        { label: "Total créneaux", value: String(snap.schedule.totalSlots) },
        { label: "Aujourd'hui", value: String(snap.schedule.todaySlots) },
        { label: "À venir", value: String(snap.schedule.upcomingSlots) },
      ],
      targetPage: "schedule",
      targetLabel: "Ouvrir Emploi du temps",
    },
    {
      id: "mod-learning",
      title: "Espace d'apprentissage",
      subtitle: `${snap.flashcards.cardsCount} flashcards · ${snap.learning.fichesCount} fiche(s) · ${snap.learning.quizzesCount} quiz`,
      category: "Mémorisation",
      metricLabel:
        snap.flashcards.retentionRate === null
          ? `${snap.flashcards.cardsCount + snap.learning.fichesCount + snap.learning.quizzesCount} élém.`
          : `${Math.round(snap.flashcards.retentionRate * 100)}% rét.`,
      statusLabel:
        snap.flashcards.dueCount === 0 && snap.flashcards.cardsCount > 0
          ? "À jour"
          : `${snap.flashcards.dueCount} carte(s) à revoir`,
      statusTone:
        snap.flashcards.dueCount === 0 && snap.flashcards.cardsCount > 0
          ? "up"
          : snap.flashcards.reviewedToday > 0 || snap.learning.quizAttemptsCount > 0
            ? "primary"
            : "warn",
      progressRatio:
        snap.flashcards.cardsCount > 0
          ? snap.flashcards.masteredCount / snap.flashcards.cardsCount
          : Math.min(1, (snap.learning.fichesCount + snap.learning.quizzesCount) / 6),
      steps: [
        { label: "Paquets & Fiches", done: snap.flashcards.decksCount + snap.learning.fichesCount > 0 },
        { label: "Quizz créés", done: snap.learning.quizzesCount > 0 },
        { label: "Révisions auj.", done: snap.flashcards.reviewedToday > 0 },
        { label: "Rétention ≥ 70%", done: (snap.flashcards.retentionRate ?? 0) >= 0.7 },
      ],
      details: [
        { label: "Paquets flashcards", value: String(snap.flashcards.decksCount) },
        { label: "Cartes", value: String(snap.flashcards.cardsCount) },
        { label: "Fiches de révision", value: String(snap.learning.fichesCount) },
        { label: "Quizz", value: `${snap.learning.quizzesCount} (${snap.learning.quizAttemptsCount} essai(s))` },
        {
          label: "Taux de rétention",
          value:
            snap.flashcards.retentionRate === null
              ? "—"
              : `${Math.round(snap.flashcards.retentionRate * 100)}%`,
        },
      ],
      targetPage: "flashcards",
      targetLabel: "Ouvrir Espace d'apprentissage",
    },
    {
      id: "mod-annals",
      title: "Annales & Sujets d'examen",
      subtitle: `${snap.learning.annalsTotalCount} sujet(s) · ${snap.learning.annalsSavedCount} favori(s) · ${snap.learning.annalsGeneratedCount} généré(s) par IA`,
      category: "Entraînement",
      metricLabel: `${snap.learning.annalsSavedCount} fav.`,
      statusLabel:
        snap.learning.annalsGeneratedCount > 0 ? "Catalogue enrichi" : "Catalogue prêt",
      statusTone: snap.learning.annalsSavedCount > 0 ? "sea" : "muted",
      progressRatio: Math.min(
        1,
        (snap.learning.annalsSavedCount + snap.learning.annalsGeneratedCount) / 6
      ),
      steps: [
        { label: "Catalogue actif", done: snap.learning.annalsTotalCount > 0 },
        { label: "Favoris", done: snap.learning.annalsSavedCount > 0 },
        { label: "Sujets générés", done: snap.learning.annalsGeneratedCount > 0 },
      ],
      details: [
        { label: "Catalogue total", value: String(snap.learning.annalsTotalCount) },
        { label: "Sauvegardées", value: String(snap.learning.annalsSavedCount) },
        { label: "Générées", value: String(snap.learning.annalsGeneratedCount) },
      ],
      targetPage: "annals",
      targetLabel: "Ouvrir les Annales",
    },
    {
      id: "mod-chat",
      title: "Chat IA & Automatisations",
      subtitle: `${snap.chat.totalSessions} conversation(s) · ${snap.chat.userMessages} question(s) · ${snap.chat.actionsTriggeredCount} action(s)`,
      category: "Assistant",
      metricLabel: `${snap.chat.userMessages + snap.chat.assistantMessages} msg`,
      statusLabel: snap.chat.totalSessions > 0 ? "Actif" : "Vide",
      statusTone: snap.chat.userMessages > 0 ? "primary" : "muted",
      progressRatio: Math.min(1, snap.chat.userMessages / 10),
      steps: [
        { label: "Session", done: snap.chat.totalSessions > 0 },
        { label: "Questions", done: snap.chat.userMessages > 0 },
        { label: "Pièces jointes", done: snap.chat.attachmentsCount > 0 },
        { label: "Actions IA", done: snap.chat.actionsTriggeredCount > 0 },
      ],
      details: [
        { label: "Sessions actives", value: String(snap.chat.activeSessions) },
        { label: "Questions posées", value: String(snap.chat.userMessages) },
        { label: "Pièces jointes", value: String(snap.chat.attachmentsCount) },
        {
          label: "Actions déclenchées",
          value: String(snap.chat.actionsTriggeredCount),
        },
      ],
      targetPage: "chat",
      targetLabel: "Ouvrir le Chat",
    },
  ];
}
