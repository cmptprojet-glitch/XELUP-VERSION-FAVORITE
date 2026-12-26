import {
  differenceInCalendarDays,
  differenceInMinutes,
  format,
  isSameDay,
  startOfDay,
} from "date-fns";
import { fr } from "date-fns/locale";
import {
  loadSubjects,
  type SubjectFolder,
} from "../components/SubjectsManager";
import {
  inferSubjectColor,
  inferSubjectLabel,
  type CalendarData,
  type CalendarEvent,
} from "../components/ui/fullscreen-calendar";
import { type KanbanCard } from "../components/ui/kanban-board";
import {
  ANNALS_CATALOG,
  loadGeneratedAnnals,
  loadSavedAnnalIds,
} from "../data/annalsCatalog";
import { type ChatSession } from "../types/chat";
import { isCardDue, loadFlashcardDecks } from "../types/flashcards";
import { loadQuizzes, loadRevisionSheets } from "../types/learningSpace";
import { computeStudyAnalytics } from "./studyAnalytics";

export interface SmartFocusRecommendation {
  id: string;
  subject: string;
  colorHex: string;
  taskId?: string;
  taskTitle: string;
  recommendedMinutes: number;
  score: number;
  reasons: string[];
  signals: {
    pendingTasks: number;
    scheduledSlots: number;
    dueCards: number;
    savedAnnals: number;
  };
}

export interface SmartFocusPlan {
  primary: SmartFocusRecommendation;
  alternatives: SmartFocusRecommendation[];
  activeFactorsSummary: string;
}

export interface OverviewScheduleSlotSummary {
  id: number;
  name: string;
  subject: string;
  colorHex: string;
  time: string;
  endTime?: string;
  day: Date;
  isToday: boolean;
  relativeLabel: string;
  durationMinutes: number;
}

export interface OverviewWorkspaceSummary {
  focusPlan: SmartFocusPlan;
  chat: {
    totalSessions: number;
    activeSessions: number;
    totalMessages: number;
    latestSession: {
      id: string;
      title: string;
      preview: string;
      updatedAt: number;
      messageCount: number;
    } | null;
    recentSessions: Array<{
      id: string;
      title: string;
      preview: string;
      updatedAt: number;
      messageCount: number;
    }>;
  };
  subjects: {
    totalSubjects: number;
    totalChapters: number;
    totalCourses: number;
    totalExercises: number;
    topSubjects: Array<{
      id: string;
      name: string;
      group: string;
      colorHex: string;
      chaptersCount: number;
      docsCount: number;
    }>;
  };
  tasks: {
    pendingCount: number;
    inProgressCount: number;
    highCount: number;
    doneCount: number;
    totalCount: number;
    topPending: KanbanCard[];
  };
  learning: {
    dueCards: number;
    totalCards: number;
    decksCount: number;
    sheetsCount: number;
    quizzesCount: number;
    priorityDeckTitle: string | null;
    priorityDeckSubject: string | null;
    recentDecks: Array<{
      id: string;
      title: string;
      subject: string;
      dueCount: number;
      totalCount: number;
    }>;
    recentSheets: Array<{
      id: string;
      title: string;
      subject: string;
      updatedAt: number;
    }>;
    recentQuizzes: Array<{
      id: string;
      title: string;
      subject: string;
      bestScorePercent?: number;
      attemptsCount: number;
    }>;
    averageQuizScore: number | null;
  };
  schedule: {
    todayCount: number;
    upcomingCount: number;
    nextEvent: OverviewScheduleSlotSummary | null;
    upcomingEvents: OverviewScheduleSlotSummary[];
  };
  analytics: {
    studyScore: number;
    scoreDeltaPoints: number;
    weekTotalMinutes: number;
    weekMinutes: number[];
    todayRounds: number;
    todayMinutes: number;
    streakDays: number;
    completionRate: number;
  };
  annals: {
    totalCount: number;
    savedCount: number;
    latestAnnal: {
      id: string;
      title: string;
      subject: string;
      year: number;
      level: string;
    } | null;
    recentAnnals: Array<{
      id: string;
      title: string;
      subject: string;
      year: number;
      level: string;
      isSaved: boolean;
    }>;
  };
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function canonicalizeSubject(raw: string, knownSubjects: SubjectFolder[]): string {
  const clean = raw.trim();
  const low = normalizeText(clean);

  // Match explicit known subject folder first
  for (const folder of knownSubjects) {
    const fLow = normalizeText(folder.name);
    if (low === fLow || low.includes(fLow) || fLow.includes(low)) {
      return folder.name;
    }
  }

  // Merge Physics / Chemistry under "Physique-Chimie" when present or combined
  const hasPhysicsChemistryFolder = knownSubjects.some((f) =>
    normalizeText(f.name).includes("physique")
  );
  if (
    low.includes("physique") ||
    low.includes("chimie") ||
    low.includes("titrage") ||
    low.includes("redox") ||
    low.includes("oxydoreduction") ||
    low.includes("acide") ||
    low.includes("optique") ||
    low.includes("newton") ||
    low.includes("meca")
  ) {
    if (hasPhysicsChemistryFolder) {
      const folder = knownSubjects.find((f) =>
        normalizeText(f.name).includes("physique")
      );
      if (folder) return folder.name;
    }
    return "Physique-Chimie";
  }

  if (
    low.includes("math") ||
    low.includes("deriv") ||
    low.includes("integr") ||
    low.includes("suite") ||
    low.includes("probabil") ||
    low.includes("geometr") ||
    low.includes("algebr")
  ) {
    const folder = knownSubjects.find((f) =>
      normalizeText(f.name).includes("math")
    );
    return folder?.name ?? "Mathématiques";
  }

  if (
    low.includes("svt") ||
    low.includes("bio") ||
    low.includes("adn") ||
    low.includes("arn") ||
    low.includes("genet") ||
    low.includes("cellul")
  ) {
    const folder = knownSubjects.find(
      (f) =>
        normalizeText(f.name).includes("svt") ||
        normalizeText(f.name).includes("bio")
    );
    return folder?.name ?? "SVT & Biologie";
  }

  if (low.includes("philo") || low.includes("dialect") || low.includes("dissert")) {
    const folder = knownSubjects.find((f) =>
      normalizeText(f.name).includes("philo")
    );
    return folder?.name ?? "Philosophie";
  }

  if (low.includes("hist") || low.includes("geo")) {
    const folder = knownSubjects.find((f) =>
      normalizeText(f.name).includes("hist")
    );
    return folder?.name ?? "Histoire-Géo";
  }

  if (low.includes("nsi") || low.includes("info") || low.includes("python") || low.includes("algo")) {
    const folder = knownSubjects.find(
      (f) =>
        normalizeText(f.name).includes("nsi") ||
        normalizeText(f.name).includes("info")
    );
    return folder?.name ?? "Informatique / NSI";
  }

  if (low.includes("angl") || low.includes("esp") || low.includes("allem")) {
    const folder = knownSubjects.find((f) =>
      normalizeText(f.name).includes("lang")
    );
    return folder?.name ?? "Langues";
  }

  const inferred = inferSubjectLabel(clean);
  if (inferred === "Physique" || inferred === "Chimie") {
    return "Physique-Chimie";
  }
  return inferred !== "Autre matière" ? inferred : clean || "Révision générale";
}

function parseClockMinutes(timeStr?: string): number | null {
  if (!timeStr) return null;
  const match = timeStr.trim().match(/^(\d{1,2})[h:](\d{2})$/i);
  if (!match) return null;
  const h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  if (Number.isNaN(h) || Number.isNaN(m) || h > 23 || m > 59) return null;
  return h * 60 + m;
}

function parseEventDateTime(day: Date, timeStr?: string): Date {
  const base = startOfDay(day);
  const mins = parseClockMinutes(timeStr);
  if (mins === null) {
    base.setHours(9, 0, 0, 0);
    return base;
  }
  base.setHours(Math.floor(mins / 60), mins % 60, 0, 0);
  return base;
}

function computeSlotDurationMinutes(ev: CalendarEvent): number {
  const start = parseClockMinutes(ev.time);
  const end = parseClockMinutes(ev.endTime);
  if (start !== null && end !== null && end > start) {
    return Math.max(15, Math.min(90, end - start));
  }
  return 45;
}

function formatRelativeSlotLabel(eventStart: Date, now: Date): string {
  const diffDays = differenceInCalendarDays(eventStart, now);
  if (diffDays === 0) {
    const diffMins = differenceInMinutes(eventStart, now);
    if (diffMins >= -45 && diffMins <= 5) return "Maintenant";
    if (diffMins > 5 && diffMins < 60) return `Dans ${diffMins} min`;
    if (diffMins >= 60) {
      const h = Math.floor(diffMins / 60);
      const m = diffMins % 60;
      return m > 0 ? `Aujourd'hui · dans ${h}h${String(m).padStart(2, "0")}` : `Aujourd'hui · dans ${h}h`;
    }
    return "Aujourd'hui";
  }
  if (diffDays === 1) return "Demain";
  if (diffDays > 1 && diffDays <= 6) {
    return format(eventStart, "EEEE", { locale: fr });
  }
  return format(eventStart, "d MMM", { locale: fr });
}

interface SubjectAccumulator {
  subject: string;
  score: number;
  pendingTasks: KanbanCard[];
  scheduledSlots: OverviewScheduleSlotSummary[];
  dueCards: number;
  savedAnnals: number;
  weakQuizCount: number;
  recentChatHits: number;
  coursesCount: number;
}

export function buildOverviewWorkspaceSummary(params: {
  kanbanCards: KanbanCard[];
  calendarData: CalendarData[];
  sessions: ChatSession[];
  xp: number;
  level: number;
  xpProgressPercent: number;
}): OverviewWorkspaceSummary {
  const { kanbanCards, calendarData, sessions, xp, level, xpProgressPercent } =
    params;
  const now = new Date();
  const nowMs = now.getTime();
  const subjects = loadSubjects();
  const decks = loadFlashcardDecks();
  const sheets = loadRevisionSheets();
  const quizzes = loadQuizzes();
  const savedAnnalIds = new Set(loadSavedAnnalIds());
  const generatedAnnals = loadGeneratedAnnals();
  const allAnnals = [...generatedAnnals, ...ANNALS_CATALOG];

  const analyticsSnapshot = computeStudyAnalytics({
    kanbanCards,
    calendarData,
    sessions,
    xp,
    level,
    xpProgressPercent,
    modelNames: {},
  });

  // 1. Gather upcoming schedule events
  const allScheduled: OverviewScheduleSlotSummary[] = [];
  for (const entry of calendarData) {
    for (const ev of entry.events) {
      const dt = parseEventDateTime(entry.day, ev.time);
      const subject = canonicalizeSubject(ev.category || ev.name, subjects);
      allScheduled.push({
        id: ev.id,
        name: ev.name,
        subject,
        colorHex: inferSubjectColor(subject),
        time: ev.time || "09:00",
        endTime: ev.endTime,
        day: entry.day,
        isToday: isSameDay(entry.day, now),
        relativeLabel: formatRelativeSlotLabel(dt, now),
        durationMinutes: computeSlotDurationMinutes(ev),
      });
    }
  }

  allScheduled.sort((a, b) => {
    const da = parseEventDateTime(a.day, a.time).getTime();
    const db = parseEventDateTime(b.day, b.time).getTime();
    return da - db;
  });

  const upcomingEvents = allScheduled.filter((slot) => {
    const startMs = parseEventDateTime(slot.day, slot.time).getTime();
    return startMs >= nowMs - 45 * 60 * 1000;
  });

  const todayEventsCount = allScheduled.filter((s) => s.isToday).length;
  const nextEvent = upcomingEvents[0] ?? allScheduled[0] ?? null;

  // 2. Gather Kanban pending tasks
  const pendingCards = kanbanCards.filter((c) => c.columnId !== "done");
  const priorityWeight: Record<KanbanCard["priority"], number> = {
    high: 3,
    medium: 2,
    low: 1,
  };
  const statusWeight: Record<string, number> = {
    progress: 3,
    review: 2,
    backlog: 1,
  };

  const sortedPending = [...pendingCards].sort((a, b) => {
    const pa = priorityWeight[a.priority] ?? 1;
    const pb = priorityWeight[b.priority] ?? 1;
    if (pa !== pb) return pb - pa;
    const sa = statusWeight[a.columnId] ?? 0;
    const sb = statusWeight[b.columnId] ?? 0;
    if (sa !== sb) return sb - sa;
    return (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999");
  });

  // 3. Score subjects across tasks, schedule, flashcards, annals, quizzes & recent chat
  const buckets = new Map<string, SubjectAccumulator>();
  const ensureBucket = (rawSubject: string): SubjectAccumulator => {
    const canonical = canonicalizeSubject(rawSubject, subjects);
    const existing = buckets.get(canonical);
    if (existing) return existing;
    const created: SubjectAccumulator = {
      subject: canonical,
      score: 0,
      pendingTasks: [],
      scheduledSlots: [],
      dueCards: 0,
      savedAnnals: 0,
      weakQuizCount: 0,
      recentChatHits: 0,
      coursesCount: 0,
    };
    buckets.set(canonical, created);
    return created;
  };

  for (const folder of subjects) {
    const b = ensureBucket(folder.name);
    const docs = folder.chapters.reduce(
      (acc, ch) => acc + ch.files.length + (ch.exercises?.length ?? 0),
      0
    );
    b.coursesCount += docs;
    b.score += Math.min(8, docs);
  }

  for (const card of sortedPending) {
    const b = ensureBucket(card.tag || card.title);
    b.pendingTasks.push(card);
    let pts = card.priority === "high" ? 36 : card.priority === "medium" ? 20 : 10;
    if (card.columnId === "review") pts += 14;
    else if (card.columnId === "progress") pts += 12;
    else pts += 6;

    if (card.dueDate) {
      const dueMs = new Date(card.dueDate).getTime();
      if (!Number.isNaN(dueMs)) {
        const hoursLeft = (dueMs - nowMs) / 3600000;
        if (hoursLeft <= 24) pts += 34;
        else if (hoursLeft <= 72) pts += 18;
      }
    }
    b.score += pts;
  }

  for (const slot of upcomingEvents) {
    const b = ensureBucket(slot.subject);
    b.scheduledSlots.push(slot);
    const startMs = parseEventDateTime(slot.day, slot.time).getTime();
    const hoursAway = (startMs - nowMs) / 3600000;
    if (hoursAway <= 6) b.score += 65;
    else if (slot.isToday) b.score += 46;
    else if (hoursAway <= 48) b.score += 32;
    else if (hoursAway <= 120) b.score += 18;
    else b.score += 8;
  }

  let totalDueCards = 0;
  let totalCards = 0;
  let priorityDeckTitle: string | null = null;
  let priorityDeckSubject: string | null = null;
  let maxDeckDue = -1;

  for (const deck of decks) {
    totalCards += deck.cards.length;
    const dueInDeck = deck.cards.filter((c) => isCardDue(c, nowMs)).length;
    totalDueCards += dueInDeck;
    if (dueInDeck > maxDeckDue && deck.cards.length > 0) {
      maxDeckDue = dueInDeck;
      priorityDeckTitle = deck.title ?? null;
      priorityDeckSubject = deck.subject ?? null;
    }
    if (dueInDeck > 0 && deck.subject) {
      const b = ensureBucket(deck.subject);
      b.dueCards += dueInDeck;
      b.score += Math.min(24, dueInDeck * 2);
    }
  }

  for (const annal of allAnnals) {
    if (savedAnnalIds.has(annal.id)) {
      const b = ensureBucket(annal.subject);
      b.savedAnnals += 1;
      b.score += 10;
    }
  }

  for (const quiz of quizzes) {
    if (quiz.bestScorePercent !== undefined && quiz.bestScorePercent < 70) {
      const b = ensureBucket(quiz.subject);
      b.weakQuizCount += 1;
      b.score += 12;
    }
  }

  const twoDaysAgo = nowMs - 48 * 3600 * 1000;
  for (const sess of sessions) {
    if (sess.archived || sess.updatedAt < twoDaysAgo) continue;
    const textSample = `${sess.title} ${sess.messages[sess.messages.length - 1]?.text ?? ""}`;
    const matched = canonicalizeSubject(textSample, subjects);
    if (matched !== "Révision générale") {
      const b = ensureBucket(matched);
      b.recentChatHits += 1;
      b.score += 7;
    }
  }

  // Synergy multiplier: tasks + schedule (or tasks + due flashcards/annals) boost!
  const recs: SmartFocusRecommendation[] = [];
  for (const b of buckets.values()) {
    let finalScore = b.score;
    const hasTasks = b.pendingTasks.length > 0;
    const hasSchedule = b.scheduledSlots.length > 0;
    const hasDueCards = b.dueCards > 0;

    if (hasTasks && hasSchedule) {
      finalScore += 28;
    }
    if (hasTasks && (hasDueCards || b.savedAnnals > 0)) {
      finalScore += 12;
    }

    const topTask = b.pendingTasks[0];
    const nextSlot = b.scheduledSlots[0];
    const taskTitle =
      topTask?.title ??
      nextSlot?.name ??
      (b.dueCards > 0
        ? `Réviser ${b.dueCards} flashcards · ${b.subject}`
        : `Session focus · ${b.subject}`);

    const recommendedMinutes = nextSlot
      ? Math.max(20, Math.min(60, nextSlot.durationMinutes))
      : topTask?.priority === "high" || b.savedAnnals > 0
        ? 45
        : b.dueCards >= 10
          ? 25
          : 30;

    const reasons: string[] = [];
    if (topTask) {
      const prioTag =
        topTask.priority === "high"
          ? "Tâche prioritaire"
          : topTask.columnId === "progress"
            ? "Tâche en cours"
            : "Tâche à traiter";
      reasons.push(`${prioTag} : ${topTask.title}`);
    }
    if (nextSlot) {
      reasons.push(
        `Créneau prévu (${nextSlot.relativeLabel.toLowerCase()} à ${nextSlot.time})`
      );
    }
    if (b.dueCards > 0) {
      reasons.push(
        `${b.dueCards} carte${b.dueCards > 1 ? "s" : ""} à réviser`
      );
    }
    if (reasons.length < 3 && b.savedAnnals > 0) {
      reasons.push(
        `${b.savedAnnals} annale${b.savedAnnals > 1 ? "s" : ""} enregistrée${b.savedAnnals > 1 ? "s" : ""}`
      );
    }
    if (reasons.length < 3 && b.weakQuizCount > 0) {
      reasons.push("Quiz récent à consolider");
    }
    if (reasons.length === 0) {
      reasons.push(`Matière active (${b.coursesCount} documents)`);
    }

    recs.push({
      id: `smart-${normalizeText(b.subject).replace(/[^a-z0-9]+/g, "-")}`,
      subject: b.subject,
      colorHex: inferSubjectColor(b.subject),
      taskId: topTask?.id,
      taskTitle,
      recommendedMinutes,
      score: finalScore,
      reasons: reasons.slice(0, 3),
      signals: {
        pendingTasks: b.pendingTasks.length,
        scheduledSlots: b.scheduledSlots.length,
        dueCards: b.dueCards,
        savedAnnals: b.savedAnnals,
      },
    });
  }

  recs.sort((a, b) => b.score - a.score);

  const fallbackPrimary: SmartFocusRecommendation = {
    id: "smart-general",
    subject: "Physique-Chimie",
    colorHex: inferSubjectColor("Physique-Chimie"),
    taskTitle: "Session de révision ciblée",
    recommendedMinutes: 25,
    score: 10,
    reasons: ["Prêt à démarrer une séance Pomodoro"],
    signals: {
      pendingTasks: 0,
      scheduledSlots: 0,
      dueCards: 0,
      savedAnnals: 0,
    },
  };

  const primary = recs[0] ?? fallbackPrimary;
  const alternatives = recs.slice(0, 4);

  const factorsUsed: string[] = [];
  if (primary.signals.pendingTasks > 0) factorsUsed.push("tâches");
  if (primary.signals.scheduledSlots > 0) factorsUsed.push("emploi du temps");
  if (primary.signals.dueCards > 0) factorsUsed.push("flashcards");
  if (primary.signals.savedAnnals > 0) factorsUsed.push("annales");

  const activeFactorsSummary =
    factorsUsed.length > 0
      ? `Priorisé selon : ${factorsUsed.join(" + ")}`
      : "Prêt pour une séance de concentration";

  // 4. Chat summary
  const activeSessions = sessions.filter((s) => !s.archived);
  const sortedSessions = [...activeSessions].sort(
    (a, b) => b.updatedAt - a.updatedAt
  );
  const totalMessages = sessions.reduce((acc, s) => acc + s.messages.length, 0);

  // 5. Subjects summary
  const totalChapters = subjects.reduce((acc, s) => acc + s.chapters.length, 0);
  const totalCourses = subjects.reduce(
    (acc, s) =>
      acc + s.chapters.reduce((cAcc, ch) => cAcc + ch.files.length, 0),
    0
  );
  const totalExercises = subjects.reduce(
    (acc, s) =>
      acc +
      s.chapters.reduce((eAcc, ch) => eAcc + (ch.exercises?.length ?? 0), 0),
    0
  );

  const topSubjects = [...subjects]
    .map((s) => {
      const docsCount = s.chapters.reduce(
        (acc, ch) => acc + ch.files.length + (ch.exercises?.length ?? 0),
        0
      );
      return {
        id: s.id,
        name: s.name,
        group: s.group,
        colorHex: inferSubjectColor(s.name),
        chaptersCount: s.chapters.length,
        docsCount,
      };
    })
    .sort((a, b) => {
      const aPrimary = a.name === primary.subject ? 1000 : 0;
      const bPrimary = b.name === primary.subject ? 1000 : 0;
      return bPrimary + b.docsCount - (aPrimary + a.docsCount);
    })
    .slice(0, 8);

  // 6. Annals & Learning detail lists
  const savedAnnalItems = allAnnals.filter((a) => savedAnnalIds.has(a.id));
  const latestAnnalRaw = savedAnnalItems[0] ?? allAnnals[0] ?? null;
  const recentAnnals = [...savedAnnalItems, ...allAnnals.filter((a) => !savedAnnalIds.has(a.id))]
    .slice(0, 6)
    .map((a) => ({
      id: a.id,
      title: a.title,
      subject: a.subject,
      year: a.year,
      level: a.level,
      isSaved: savedAnnalIds.has(a.id),
    }));

  const recentSessions = sortedSessions.slice(0, 5).map((s) => ({
    id: s.id,
    title: s.title,
    preview:
      s.messages[s.messages.length - 1]?.text.replace(/\s+/g, " ").trim() ||
      "Nouvelle conversation prête",
    updatedAt: s.updatedAt,
    messageCount: s.messages.length,
  }));

  const recentDecks = [...decks]
    .map((d) => ({
      id: d.id,
      title: d.title || "Paquet sans titre",
      subject: d.subject || "Général",
      dueCount: d.cards.filter((c) => isCardDue(c, nowMs)).length,
      totalCount: d.cards.length,
    }))
    .sort((a, b) => b.dueCount - a.dueCount || b.totalCount - a.totalCount)
    .slice(0, 5);

  const recentSheets = [...sheets]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 6)
    .map((sh) => ({
      id: sh.id,
      title: sh.title,
      subject: sh.subject || "Général",
      updatedAt: sh.updatedAt,
    }));

  const recentQuizzes = [...quizzes]
    .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
    .slice(0, 6)
    .map((q) => ({
      id: q.id,
      title: q.title,
      subject: q.subject || "Général",
      bestScorePercent: q.bestScorePercent,
      attemptsCount: q.attemptsCount ?? 0,
    }));

  const scoredQuizzes = quizzes.filter(
    (q) => typeof q.bestScorePercent === "number"
  );
  const averageQuizScore =
    scoredQuizzes.length > 0
      ? Math.round(
          scoredQuizzes.reduce((acc, q) => acc + (q.bestScorePercent ?? 0), 0) /
            scoredQuizzes.length
        )
      : null;

  return {
    focusPlan: {
      primary,
      alternatives: alternatives.length > 0 ? alternatives : [primary],
      activeFactorsSummary,
    },
    chat: {
      totalSessions: sessions.length,
      activeSessions: activeSessions.length,
      totalMessages,
      latestSession: recentSessions[0] ?? null,
      recentSessions,
    },
    subjects: {
      totalSubjects: subjects.length,
      totalChapters,
      totalCourses,
      totalExercises,
      topSubjects,
    },
    tasks: {
      pendingCount: pendingCards.length,
      inProgressCount: pendingCards.filter((c) => c.columnId === "progress")
        .length,
      highCount: pendingCards.filter((c) => c.priority === "high").length,
      doneCount: kanbanCards.length - pendingCards.length,
      totalCount: kanbanCards.length,
      topPending: sortedPending.slice(0, 8),
    },
    learning: {
      dueCards: totalDueCards,
      totalCards,
      decksCount: decks.length,
      sheetsCount: sheets.length,
      quizzesCount: quizzes.length,
      priorityDeckTitle,
      priorityDeckSubject,
      recentDecks,
      recentSheets,
      recentQuizzes,
      averageQuizScore,
    },
    schedule: {
      todayCount: todayEventsCount,
      upcomingCount: upcomingEvents.length,
      nextEvent,
      upcomingEvents: upcomingEvents.slice(0, 7),
    },
    analytics: {
      studyScore: analyticsSnapshot.studyScore,
      scoreDeltaPoints: analyticsSnapshot.scoreDeltaPoints,
      weekTotalMinutes: analyticsSnapshot.pomodoro.weekTotalMinutes,
      weekMinutes: analyticsSnapshot.pomodoro.weekMinutes,
      todayRounds: analyticsSnapshot.pomodoro.todayRounds,
      todayMinutes: Math.max(
        analyticsSnapshot.pomodoro.todayRounds *
          analyticsSnapshot.pomodoro.focusMinutes,
        analyticsSnapshot.pomodoro.weekMinutes[
          analyticsSnapshot.pomodoro.weekMinutes.length - 1
        ] ?? 0
      ),
      streakDays: analyticsSnapshot.flashcards.streakDays,
      completionRate: analyticsSnapshot.tasks.completionRate,
    },
    annals: {
      totalCount: allAnnals.length,
      savedCount: savedAnnalItems.length,
      latestAnnal: latestAnnalRaw
        ? {
            id: latestAnnalRaw.id,
            title: latestAnnalRaw.title,
            subject: latestAnnalRaw.subject,
            year: latestAnnalRaw.year,
            level: latestAnnalRaw.level,
          }
        : null,
      recentAnnals,
    },
  };
}
