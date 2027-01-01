"use client";

import * as React from "react";
import { useSyncExternalStore } from "react";
import {
  AlertTriangle,
  CalendarClock,
  Check,
  Download,
  ListChecks,
  Plus,
  Timer,
  Trash2,
  X,
} from "lucide-react";
import { cn } from "../../lib/utils";
import {
  enqueueOfflineAction,
  getEntitySyncStatus,
  getOfflineSyncSnapshot,
  isCurrentlyOffline,
  subscribeOfflineSync,
} from "../../lib/offlineSyncQueue";
import { OfflineRowSyncBadge } from "../OfflineSyncCapsule";
import { ExpandingSearch, type ExpandingSearchItem } from "./expanding-search";
import { ExpandOnHoverButton } from "./ExpandOnHoverButton";
import {
  getThemeActionColors,
  SIDEBAR_THEME_PRESETS,
  type SidebarThemePalette,
} from "../../types/sidebarTheme";
import { type ColorThemeMode } from "../../types/themeMode";
import { loadSubjects } from "../SubjectsManager";
import { findMatchingSubjectColor } from "../../types/flashcards";
import { getSubjectColor } from "../../lib/subjectColors";
import CrestlyPomodoroTimer, {
  type PomodoroActivationRequest,
  type PomodoroRound,
} from "./crestly-pomodoro";
import { DocumentDownloadModal } from "../DocumentDownloadModal";
import { type FormatFileProps } from "./file-card-collections";
import {
  inferSmartFormatsForDocument,
  type ExportableDocument,
} from "../../lib/documentExport";

export type KanbanAccent = "sky" | "violet" | "amber" | "emerald" | "rose";
export type KanbanPriority = "low" | "medium" | "high";

export type KanbanSubtask = {
  id: string;
  title: string;
  done: boolean;
};

export type KanbanColumn = {
  id: string;
  title: string;
  accent?: KanbanAccent;
};

export type KanbanCard = {
  id: string;
  title: string;
  description?: string;
  columnId: string;
  previousColumnId?: string;
  priority: KanbanPriority;
  tag?: string;
  progress?: number;
  subtasks?: KanbanSubtask[];
  dueDate?: string; // ISO YYYY-MM-DD or YYYY-MM-DDTHH:MM
  focusedMinutes?: number;
  assignedTimerMinutes?: number;
};

export type KanbanBoardProps = {
  columns?: KanbanColumn[];
  cards: KanbanCard[];
  title?: string;
  description?: string;
  onCardsChange?: (cards: KanbanCard[]) => void;
  themePalette?: SidebarThemePalette;
  themeMode?: ColorThemeMode;
  pomodoroActivation?: PomodoroActivationRequest | null;
  onTriggerPomodoro?: (req: PomodoroActivationRequest) => void;
  onPomodoroRound?: (round: PomodoroRound) => void;
  className?: string;
};

export const DEFAULT_KANBAN_COLUMNS: KanbanColumn[] = [
  { id: "backlog", title: "À faire", accent: "sky" },
  { id: "progress", title: "En cours", accent: "violet" },
  { id: "done", title: "Terminé", accent: "emerald" },
];

export const VISIBLE_TASKS_BEFORE_SCROLL = 5;

export const DEFAULT_KANBAN_CARDS: KanbanCard[] = [
  {
    id: "card-1",
    title: "Revoir les dérivées et limites",
    description:
      "Reprendre les théorèmes de convergence, les formes indéterminées et faire 3 exercices types bac.",
    columnId: "backlog",
    priority: "medium",
    tag: "Mathématiques",
    subtasks: [
      { id: "st-1", title: "Tableau des dérivées usuelles", done: true },
      { id: "st-2", title: "Formes indéterminées", done: false },
      { id: "st-3", title: "3 exercices d'annales", done: false },
    ],
    progress: 33,
  },
  {
    id: "card-3",
    title: "Équations d'oxydoréduction",
    description:
      "Équilibrer 5 couples redox en milieu acide et vérifier la conservation des atomes et des charges.",
    columnId: "backlog",
    priority: "high",
    tag: "Physique-Chimie",
    dueDate: new Date(Date.now() + 14 * 3600 * 1000).toISOString().slice(0, 16),
  },
  {
    id: "card-4",
    title: "Titrage pH-métrique complet",
    description:
      "Tracer la courbe dérivée dpH/dV, repérer le volume équivalent et calculer la concentration inconnue.",
    columnId: "progress",
    priority: "high",
    tag: "Physique-Chimie",
    subtasks: [
      { id: "st-4", title: "Méthode des tangentes", done: true },
      { id: "st-5", title: "Calcul de C_a", done: true },
      { id: "st-6", title: "Choix de l'indicateur coloré", done: false },
    ],
    progress: 67,
  },
  {
    id: "card-5",
    title: "Suites numériques par récurrence",
    description:
      "Initialisation, hérédité et rédaction rigoureuse de la conclusion pour les suites arithmético-géométriques.",
    columnId: "progress",
    priority: "medium",
    tag: "Mathématiques",
    progress: 42,
  },
  {
    id: "card-7",
    title: "Flashcards Lois de Newton",
    description:
      "Révision rapide des 3 principes fondamentaux de la dynamique en référentiel galiléen.",
    columnId: "done",
    priority: "low",
    tag: "Physique-Chimie",
  },
];

const COLUMN_ACCENTS: Record<KanbanAccent, string> = {
  sky: "text-sky-600 dark:text-sky-300",
  violet: "text-violet-600 dark:text-violet-300",
  amber: "text-amber-600 dark:text-amber-300",
  emerald: "text-emerald-600 dark:text-emerald-300",
  rose: "text-rose-600 dark:text-rose-300",
};

const PRIORITY_RANK: Record<KanbanPriority, number> = {
  high: 3,
  medium: 2,
  low: 1,
};

const PRIORITY_STYLES: Record<
  KanbanPriority,
  { badge: string; label: string; bar: string }
> = {
  low: {
    badge:
      "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
    label: "Basse",
    bar: "bg-emerald-500 dark:bg-emerald-400",
  },
  medium: {
    badge:
      "border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300",
    label: "Moyenne",
    bar: "bg-amber-500 dark:bg-amber-400",
  },
  high: {
    badge:
      "border-rose-500/40 bg-rose-500/14 text-rose-700 dark:text-rose-300",
    label: "Haute",
    bar: "bg-rose-500 dark:bg-rose-400",
  },
};

function computeSubtaskProgress(
  subtasks?: KanbanSubtask[],
  fallback?: number
): number | undefined {
  if (subtasks && subtasks.length > 0) {
    const doneCount = subtasks.filter((s) => s.done).length;
    return Math.round((doneCount / subtasks.length) * 100);
  }
  return fallback;
}

function getDueStatus(dueDate?: string): {
  isWithin24h: boolean;
  isOverdue: boolean;
  label: string;
} | null {
  if (!dueDate) return null;
  const parsed = new Date(dueDate);
  if (Number.isNaN(parsed.getTime())) return null;
  const diffMs = parsed.getTime() - Date.now();
  const hours = Math.round(diffMs / 3600000);
  const formatted = parsed.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
    ...(dueDate.includes("T") ? { hour: "2-digit", minute: "2-digit" } : {}),
  });

  if (diffMs < 0) {
    return {
      isWithin24h: true,
      isOverdue: true,
      label: `Échéance dépassée (${formatted})`,
    };
  }
  if (diffMs <= 24 * 3600 * 1000) {
    return {
      isWithin24h: true,
      isOverdue: false,
      label: `Rappel J-1 · Dans ${Math.max(1, hours)}h`,
    };
  }
  return {
    isWithin24h: false,
    isOverdue: false,
    label: formatted,
  };
}

type TaskViewScope = "weekly" | "daily" | "all";

function getWeekBounds(now: Date): { start: Date; end: Date } {
  const start = new Date(now);
  const day = start.getDay(); // 0 = Sun, 1 = Mon, ...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  start.setDate(start.getDate() + diffToMonday);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  end.setHours(23, 59, 59, 999);
  return { start, end };
}

function matchesTaskScope(
  card: KanbanCard,
  scope: TaskViewScope,
  now: Date
): boolean {
  if (scope === "all") return true;
  if (!card.dueDate) {
    // Keep undated tasks visible in Weekly view; in Daily view show active in-progress ones
    return scope === "weekly" || card.columnId === "progress";
  }
  const parsed = new Date(card.dueDate);
  if (Number.isNaN(parsed.getTime())) {
    return scope === "weekly";
  }
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);

  // Overdue unfinished tasks remain visible in both Daily and Weekly views
  if (parsed < startOfToday && card.columnId !== "done") {
    return true;
  }

  if (scope === "daily") {
    return parsed >= startOfToday && parsed <= endOfToday;
  }

  const { start, end } = getWeekBounds(now);
  return parsed >= start && parsed <= end;
}

export function KanbanBoard({
  columns = DEFAULT_KANBAN_COLUMNS,
  cards,
  title = "Tâches",
  description = "",
  onCardsChange,
  themePalette,
  themeMode = "dark",
  pomodoroActivation,
  onTriggerPomodoro,
  onPomodoroRound,
  className,
}: KanbanBoardProps) {
  const isLight = themeMode === "light";
  const resolvedPalette = themePalette ?? SIDEBAR_THEME_PRESETS.orange;
  const themeActionColors = React.useMemo(
    () => getThemeActionColors(resolvedPalette, themeMode),
    [resolvedPalette, themeMode]
  );
  const edgeCss = themeActionColors.edgeCss;
  const hotCss = resolvedPalette.hotRgb.replace(/ /g, ",");
  const accentHex = themeActionColors.accentHex;

  const [addingIn, setAddingIn] = React.useState<string | null>(null);
  const [draftTitle, setDraftTitle] = React.useState("");
  const [draftDesc, setDraftDesc] = React.useState("");
  const [draftTag, setDraftTag] = React.useState("Mathématiques");
  const [draftPriority, setDraftPriority] =
    React.useState<KanbanPriority>("medium");
  const [draftDueDate, setDraftDueDate] = React.useState("");

  const [searchQuery, setSearchQuery] = React.useState("");
  const [taskScope, setTaskScope] = React.useState<TaskViewScope>("weekly");
  const [subjectFilter, setSubjectFilter] = React.useState<string>("all");
  const [priorityFilter, setPriorityFilter] = React.useState<
    "all" | KanbanPriority
  >("all");

  const [selectedCardId, setSelectedCardId] = React.useState<string | null>(
    null
  );
  const [newSubtaskTitle, setNewSubtaskTitle] = React.useState("");
  const [modalTimerMinutes, setModalTimerMinutes] = React.useState<number>(25);
  const [localActivation, setLocalActivation] =
    React.useState<PomodoroActivationRequest | null>(null);
  const [draggedCardId, setDraggedCardId] = React.useState<string | null>(
    null
  );
  const [dragOverColumnId, setDragOverColumnId] = React.useState<string | null>(
    null
  );
  const timerSectionRef = React.useRef<HTMLDivElement>(null);
  const [exportTarget, setExportTarget] = React.useState<{
    doc: ExportableDocument;
    formats: FormatFileProps[];
  } | null>(null);

  const openTasksExportModal = () => {
    const colLabel = (id: string) =>
      columns.find((c) => c.id === id)?.title ?? id;
    const rows = cards.map((card) => ({
      Titre: card.title,
      Statut: colLabel(card.columnId),
      Priorité: card.priority,
      Matière: card.tag ?? "Général",
      Échéance: card.dueDate ?? "",
      Progression: `${computeSubtaskProgress(card.subtasks, card.progress) ?? 0}%`,
      Sous_tâches: (card.subtasks ?? [])
        .map((s) => `${s.done ? "[x]" : "[ ]"} ${s.title}`)
        .join(" ; "),
      Description: card.description ?? "",
    }));
    const markdown = [
      `# Plan d'étude & Tâches`,
      `Export de ${cards.length} tâche(s).`,
      "",
      ...columns.map((col) => {
        const colCards = cards.filter((c) => c.columnId === col.id);
        if (colCards.length === 0) return "";
        return [
          `## ${col.title} (${colCards.length})`,
          ...colCards.map(
            (c) =>
              `- **${c.title}** [${c.priority}]${c.tag ? ` (${c.tag})` : ""}${c.dueDate ? ` · Échéance : ${c.dueDate}` : ""}${c.description ? `\n  ${c.description}` : ""}`
          ),
        ].join("\n");
      }),
    ]
      .filter(Boolean)
      .join("\n\n");

    const doc: ExportableDocument = {
      title: "Mes tâches et planning d'étude",
      subtitle: `${cards.length} tâche(s) sur ${columns.length} colonnes`,
      category: "Export Tâches",
      content: markdown,
      markdown,
      rows,
      jsonPayload: { columns, cards },
    };
    setExportTarget({
      doc,
      formats: inferSmartFormatsForDocument(doc, "tasks"),
    });
  };

  const effectiveActivation = pomodoroActivation ?? localActivation;

  const subjectFolders = React.useMemo(() => {
    try {
      return loadSubjects();
    } catch {
      return [];
    }
  }, [cards]);

  const availableSubjects = React.useMemo(() => {
    const set = new Set<string>();
    for (const s of subjectFolders) {
      if (s.name?.trim()) set.add(s.name.trim());
    }
    for (const c of cards) {
      if (c.tag?.trim()) set.add(c.tag.trim());
    }
    return Array.from(set);
  }, [cards, subjectFolders]);

  // Only subjects that actually exist on current tasks (no hardcoded default suggestion chips)
  const taskFilterSubjects = React.useMemo(() => {
    const set = new Set<string>();
    for (const c of cards) {
      if (c.tag?.trim()) set.add(c.tag.trim());
    }
    return Array.from(set);
  }, [cards]);

  const resolveTaskSubjectColor = React.useCallback(
    (subject: string): string => {
      const matched = findMatchingSubjectColor(subject, subjectFolders);
      const token = getSubjectColor(subject);
      if (matched) {
        return isLight
          ? matched.palette.b2 || token.lightHex
          : matched.palette.b1 || token.hex;
      }
      return isLight ? token.lightHex : token.hex;
    },
    [subjectFolders, isLight]
  );

  const pomodoroTaskOptions = React.useMemo(
    () =>
      cards
        .filter((c) => c.columnId !== "done")
        .map((c) => ({
          id: c.id,
          title: c.title,
          subject: c.tag,
          columnId: c.columnId,
          subtasks: c.subtasks ?? [],
        })),
    [cards]
  );

  const urgentDeadlines = React.useMemo(() => {
    return cards
      .filter((c) => c.columnId !== "done")
      .map((c) => ({ card: c, status: getDueStatus(c.dueDate) }))
      .filter(
        (entry): entry is { card: KanbanCard; status: NonNullable<ReturnType<typeof getDueStatus>> } =>
          Boolean(entry.status?.isWithin24h)
      );
  }, [cards]);

  const [deadlineAlertDismissed, setDeadlineAlertDismissed] =
    React.useState(false);
  const urgentSignature = urgentDeadlines.map((u) => u.card.id).join("|");
  const prevUrgentSigRef = React.useRef(urgentSignature);
  React.useEffect(() => {
    if (urgentSignature && urgentSignature !== prevUrgentSigRef.current) {
      setDeadlineAlertDismissed(false);
    }
    prevUrgentSigRef.current = urgentSignature;
  }, [urgentSignature]);

  const scopeFilteredCards = React.useMemo(() => {
    const now = new Date();
    return cards.filter((c) => matchesTaskScope(c, taskScope, now));
  }, [cards, taskScope]);

  const filteredCards = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopeFilteredCards.filter((c) => {
      if (subjectFilter !== "all" && (c.tag ?? "Général") !== subjectFilter) {
        return false;
      }
      if (priorityFilter !== "all" && c.priority !== priorityFilter) {
        return false;
      }
      if (!q) return true;
      const inTitle = c.title.toLowerCase().includes(q);
      const inDesc = (c.description ?? "").toLowerCase().includes(q);
      const inTag = (c.tag ?? "").toLowerCase().includes(q);
      const inSubs = (c.subtasks ?? []).some((s) =>
        s.title.toLowerCase().includes(q)
      );
      return inTitle || inDesc || inTag || inSubs;
    });
  }, [scopeFilteredCards, searchQuery, subjectFilter, priorityFilter]);

  const taskSearchItems = React.useMemo<ExpandingSearchItem[]>(() => {
    const colTitleMap = new Map(columns.map((col) => [col.id, col.title]));
    return cards.map((card) => ({
      id: card.id,
      label: card.title,
      description: `${card.tag || "Général"} · ${colTitleMap.get(card.columnId) ?? card.columnId}`,
      group: colTitleMap.get(card.columnId) ?? "Tâches",
      badge: card.priority.toUpperCase(),
      keywords: [
        card.description ?? "",
        card.tag ?? "",
        ...(card.subtasks?.map((s) => s.title) ?? []),
      ],
    }));
  }, [cards, columns]);

  const grouped = React.useMemo(() => {
    const map: Record<string, KanbanCard[]> = {};
    for (const col of columns) map[col.id] = [];
    for (const card of filteredCards) {
      if (!map[card.columnId]) map[card.columnId] = [];
      map[card.columnId].push(card);
    }
    // Automatic importance ranking (High -> Medium -> Low), then urgent deadline first
    for (const colId of Object.keys(map)) {
      map[colId].sort((a, b) => {
        const diff = PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
        if (diff !== 0) return diff;
        if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
        if (a.dueDate) return -1;
        if (b.dueDate) return 1;
        return 0;
      });
    }
    return map;
  }, [columns, filteredCards]);

  const selectedCard = React.useMemo(
    () => cards.find((c) => c.id === selectedCardId) ?? null,
    [cards, selectedCardId]
  );

  const updateCard = (
    cardId: string,
    patch: Partial<Omit<KanbanCard, "id">>
  ) => {
    const next = cards.map((c) => {
      if (c.id !== cardId) return c;
      const merged = { ...c, ...patch };
      const computedProg = computeSubtaskProgress(
        merged.subtasks,
        merged.progress
      );
      return { ...merged, progress: computedProg };
    });
    onCardsChange?.(next);
  };

  const syncSnap = useSyncExternalStore(
    subscribeOfflineSync,
    getOfflineSyncSnapshot,
    getOfflineSyncSnapshot
  );

  const toggleCardDone = (card: KanbanCard) => {
    if (card.columnId === "done") {
      const restoreTo =
        card.previousColumnId && card.previousColumnId !== "done"
          ? card.previousColumnId
          : "backlog";
      updateCard(card.id, {
        columnId: restoreTo,
        previousColumnId: undefined,
      });
    } else {
      if (isCurrentlyOffline()) {
        enqueueOfflineAction({
          kind: "task",
          entityId: card.id,
          label: card.title,
          xpDelta: 15,
        });
      }
      updateCard(card.id, {
        previousColumnId: card.columnId,
        columnId: "done",
      });
    }
  };

  const removeCard = (cardId: string) => {
    const next = cards.filter((c) => c.id !== cardId);
    onCardsChange?.(next);
    if (selectedCardId === cardId) setSelectedCardId(null);
  };

  const submitDraft = (columnId: string) => {
    const cleanTitle = draftTitle.trim();
    if (!cleanTitle) {
      setAddingIn(null);
      return;
    }
    const created: KanbanCard = {
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: cleanTitle,
      description: draftDesc.trim() || undefined,
      columnId,
      priority: draftPriority,
      tag: draftTag,
      dueDate: draftDueDate || undefined,
    };
    onCardsChange?.([...cards, created]);
    setDraftTitle("");
    setDraftDesc("");
    setDraftPriority("medium");
    setDraftDueDate("");
    setAddingIn(null);
  };

  const handleAddSubtask = (card: KanbanCard) => {
    const clean = newSubtaskTitle.trim();
    if (!clean) return;
    const nextSubtasks: KanbanSubtask[] = [
      ...(card.subtasks ?? []),
      { id: `st-${Date.now()}`, title: clean, done: false },
    ];
    updateCard(card.id, { subtasks: nextSubtasks });
    setNewSubtaskTitle("");
  };

  const handleToggleSubtask = (card: KanbanCard, subId: string) => {
    const nextSubtasks = (card.subtasks ?? []).map((st) =>
      st.id === subId ? { ...st, done: !st.done } : st
    );
    updateCard(card.id, { subtasks: nextSubtasks });
  };

  const handleDeleteSubtask = (card: KanbanCard, subId: string) => {
    const nextSubtasks = (card.subtasks ?? []).filter((st) => st.id !== subId);
    updateCard(card.id, {
      subtasks: nextSubtasks,
      progress:
        nextSubtasks.length > 0
          ? computeSubtaskProgress(nextSubtasks)
          : undefined,
    });
  };

  const launchTimerForCard = (
    card: KanbanCard,
    durationMinutes?: number,
    autoStart = true
  ) => {
    const taskLabel = card.tag ? `${card.tag} · ${card.title}` : card.title;
    const req: PomodoroActivationRequest = {
      id: Date.now(),
      taskId: card.id,
      task: taskLabel,
      durationMinutes,
      autoStart,
    };
    if (onTriggerPomodoro) {
      onTriggerPomodoro(req);
    } else {
      setLocalActivation(req);
    }
    if (card.columnId === "backlog") {
      updateCard(card.id, { columnId: "progress" });
    }
    setSelectedCardId(null);
    window.requestAnimationFrame(() => {
      timerSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    });
  };

  const handleCreateTaskFromTimer = (payload: {
    title: string;
    subject: string;
    columnId: "backlog" | "progress";
  }) => {
    const newCard: KanbanCard = {
      id: `timer-task-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      title: payload.title,
      tag: payload.subject,
      columnId: payload.columnId,
      priority: "medium",
    };
    onCardsChange?.([newCard, ...cards]);
    return { id: newCard.id, title: newCard.title, subject: newCard.tag };
  };

  const handleStartFocusWithTask = (payload: {
    taskId?: string;
    taskLabel: string;
  }) => {
    const target = cards.find((c) => {
      if (payload.taskId && c.id === payload.taskId) return true;
      const expected = c.tag ? `${c.tag} · ${c.title}` : c.title;
      return (
        c.columnId !== "done" &&
        (expected === payload.taskLabel || c.title === payload.taskLabel)
      );
    });
    if (target && target.columnId === "backlog") {
      updateCard(target.id, { columnId: "progress" });
    }
  };

  const handlePomodoroRoundWithCardAttribution = (round: PomodoroRound) => {
    onPomodoroRound?.(round);
    // Only add focus time when focus mode was genuinely timed (> 0 minutes)
    if (round.mode === "focus" && round.minutes > 0 && round.task) {
      const target = cards.find((c) => {
        const expected = c.tag ? `${c.tag} · ${c.title}` : c.title;
        return expected === round.task || c.title === round.task;
      });
      if (target) {
        updateCard(target.id, {
          focusedMinutes: (target.focusedMinutes ?? 0) + round.minutes,
        });
      }
    }
  };

  return (
    <div className="no-scrollbar relative flex h-full w-full flex-1 flex-col items-center overflow-y-auto bg-[var(--background)] px-4 py-6 sm:px-8 sm:py-8">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 right-16 h-[380px] w-[520px] rounded-full opacity-55 transition-colors duration-500"
        style={{
          background: `radial-gradient(closest-side, rgba(${edgeCss}, 0.08), transparent 72%)`,
        }}
      />
      <div className="relative z-10 flex w-full max-w-5xl flex-col gap-6 pb-8">
        {/* Urgent 24h Deadline Alert Banner */}
        {urgentDeadlines.length > 0 && !deadlineAlertDismissed && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-800 dark:text-rose-200">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="size-4 shrink-0 text-rose-500 dark:text-rose-300" />
              <div>
                <span className="font-semibold">
                  Alerte échéance J-1 ({urgentDeadlines.length} tâche
                  {urgentDeadlines.length > 1 ? "s" : ""} urgente
                  {urgentDeadlines.length > 1 ? "s" : ""}) :
                </span>{" "}
                <span className="opacity-90">
                  {urgentDeadlines
                    .slice(0, 2)
                    .map((u) => u.card.title)
                    .join(" · ")}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedCardId(urgentDeadlines[0].card.id)}
                className="cursor-pointer rounded-lg border border-rose-500/35 bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold transition-colors hover:bg-rose-500/25"
              >
                Ouvrir la priorité
              </button>
              <button
                type="button"
                onClick={() => setDeadlineAlertDismissed(true)}
                aria-label="Fermer l'alerte d'échéance"
                title="Masquer cette alerte"
                className="inline-flex size-7 cursor-pointer items-center justify-center rounded-lg text-rose-700 transition-colors hover:bg-rose-500/15 dark:text-rose-200"
              >
                <X className="size-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Centered Kanban Component Container */}
        <div
          data-slot="kanban-board"
          style={{
            borderColor: `rgba(${edgeCss}, 0.22)`,
            boxShadow: isLight
              ? "0 20px 50px rgba(18, 20, 26, 0.08)"
              : `0 28px 70px rgba(0,0,0,0.8), inset 0 1px 0 rgba(${hotCss}, 0.12)`,
          }}
          className={cn(
            "flex w-full flex-col overflow-hidden rounded-[26px] border bg-[var(--surface)] p-5 text-[var(--foreground)] transition-[border-color,box-shadow] duration-500",
            className
          )}
        >
          <div className="mb-4 flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-[var(--border-subtle)] pb-3.5">
            <div className="flex min-w-0 flex-wrap items-center gap-2.5">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="size-2 rounded-full"
                    style={{
                      backgroundColor: accentHex,
                      boxShadow: `0 0 8px rgba(${edgeCss}, 0.6)`,
                    }}
                  />
                  <h1 className="text-base font-semibold tracking-tight whitespace-nowrap text-[var(--foreground)]">
                    {title}
                  </h1>
                  <span className="font-mono text-[11px] font-medium text-[var(--foreground-muted)] tabular-nums">
                    ·{" "}
                    {taskScope === "all"
                      ? `${cards.length} tâche${cards.length > 1 ? "s" : ""}`
                      : `${scopeFilteredCards.length}/${cards.length}`}
                  </span>
                </div>
                {description && (
                  <p className="mt-0.5 text-xs text-[var(--foreground-muted)]">
                    {description}
                  </p>
                )}
              </div>

              {/* Primary View Mode Switcher: Hebdomadaire (default) | Journalier | Toutes */}
              <div
                role="tablist"
                aria-label="Affichage temporel des tâches"
                className="inline-flex h-8 shrink-0 items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-0.5 text-[11px]"
              >
                {(
                  [
                    { id: "weekly", label: "Hebdomadaire" },
                    { id: "daily", label: "Journalier" },
                    { id: "all", label: "Toutes" },
                  ] as const
                ).map((tab) => {
                  const active = taskScope === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setTaskScope(tab.id)}
                      className={cn(
                        "h-full cursor-pointer rounded-[9px] px-2.5 font-medium whitespace-nowrap transition-colors",
                        active
                          ? "bg-[var(--surface-elevated)] font-semibold text-[var(--foreground)] shadow-sm"
                          : "text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                      )}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* Retractable Expanding Search right on header row */}
              <ExpandingSearch
                items={taskSearchItems}
                value={searchQuery}
                onValueChange={setSearchQuery}
                onSelect={(item) => setSelectedCardId(item.id)}
                placeholder="Rechercher une tâche…"
                emptyText="Aucune tâche correspondante"
                collapsedWidth={34}
                expandedWidth={240}
                anchor="start"
                themeMode={themeMode}
                accentRgb={edgeCss}
                ariaLabel="Rechercher une tâche"
                className="[&_button]:h-8 [&_input]:h-8"
              />

            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums">
              {(
                [
                  {
                    id: "high",
                    label: "Haute",
                    dot: "bg-rose-500 dark:bg-rose-400",
                    activeCls:
                      "border-rose-500/50 bg-rose-500/15 text-rose-600 dark:text-rose-300",
                  },
                  {
                    id: "medium",
                    label: "Moyenne",
                    dot: "bg-amber-500 dark:bg-amber-400",
                    activeCls:
                      "border-amber-500/50 bg-amber-500/15 text-amber-600 dark:text-amber-300",
                  },
                  {
                    id: "low",
                    label: "Basse",
                    dot: "bg-emerald-500 dark:bg-emerald-400",
                    activeCls:
                      "border-emerald-500/50 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300",
                  },
                ] as const
              ).map((prio) => {
                const isActive = priorityFilter === prio.id;
                return (
                  <button
                    key={prio.id}
                    type="button"
                    aria-pressed={isActive}
                    title={
                      isActive
                        ? `Retirer le filtre ${prio.label}`
                        : `Filtrer par priorité ${prio.label}`
                    }
                    onClick={() =>
                      setPriorityFilter((prev) =>
                        prev === prio.id ? "all" : prio.id
                      )
                    }
                    className={cn(
                      "inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-lg border px-2 font-medium whitespace-nowrap transition-colors",
                      isActive
                        ? prio.activeCls
                        : "border-transparent text-[var(--foreground-muted)] hover:border-[var(--border-subtle)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
                    )}
                  >
                    <span className={cn("size-2 rounded-sm", prio.dot)} />
                    <span>{prio.label}</span>
                  </button>
                );
              })}

              <ExpandOnHoverButton
                type="button"
                onClick={openTasksExportModal}
                icon={<Download className="size-3.5" />}
                label="Exporter"
                className="ml-1 h-8 min-w-8 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2 text-xs font-semibold text-[var(--foreground)] hover:border-[var(--border-strong)] hover:px-2.5"
              />
            </div>
          </div>

          {/* Direct Subject Filter Bar with Tout button */}
          <div
            role="group"
            aria-label="Filtrer les tâches par matière"
            className="no-scrollbar mb-3.5 flex shrink-0 items-center gap-1.5 overflow-x-auto pb-0.5"
          >
            <button
              type="button"
              aria-pressed={subjectFilter === "all"}
              onClick={() => setSubjectFilter("all")}
              className={cn(
                "inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2",
                subjectFilter === "all"
                  ? "border-[var(--foreground)] bg-[var(--foreground)] text-[var(--background)] shadow-xs"
                  : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--foreground-muted)] hover:border-[var(--border-strong)] hover:text-[var(--foreground)]"
              )}
            >
              <span>Tout</span>
              <span className="font-mono text-[10.5px] opacity-75 tabular-nums">
                {cards.length}
              </span>
            </button>

            {taskFilterSubjects.map((sub) => {
              const active = subjectFilter === sub;
              const subColor = resolveTaskSubjectColor(sub);
              const count = cards.filter(
                (c) => (c.tag ?? "Général") === sub
              ).length;
              return (
                <button
                  key={sub}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    setSubjectFilter((prev) => (prev === sub ? "all" : sub))
                  }
                  style={
                    active
                      ? {
                          borderColor: `${subColor}77`,
                          backgroundColor: `${subColor}1a`,
                          color: isLight ? "var(--foreground)" : subColor,
                        }
                      : undefined
                  }
                  className={cn(
                    "inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2",
                    active
                      ? "font-semibold shadow-xs"
                      : "border-[var(--border-subtle)] bg-[var(--surface-subtle)]/70 text-[var(--foreground-muted)] hover:border-[var(--border-strong)] hover:text-[var(--foreground)]"
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: subColor }}
                  />
                  <span className="max-w-[160px] truncate">{sub}</span>
                  <span className="font-mono text-[10.5px] opacity-70 tabular-nums">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* 3-Column Grid: each column shows up to 5 tasks visually before scrolling down */}
          <div className="grid grid-cols-1 gap-3.5 md:h-[580px] lg:h-[600px] md:grid-cols-3">
            {columns.map((column) => {
              const columnCards = grouped[column.id] ?? [];
              const isDropTarget = dragOverColumnId === column.id;
              const accentText = COLUMN_ACCENTS[column.accent ?? "sky"];

              return (
                <section
                  key={column.id}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dragOverColumnId !== column.id) {
                      setDragOverColumnId(column.id);
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverColumnId === column.id) {
                      setDragOverColumnId(null);
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (draggedCardId) {
                      updateCard(draggedCardId, { columnId: column.id });
                    }
                    setDraggedCardId(null);
                    setDragOverColumnId(null);
                  }}
                  className={cn(
                    "flex h-[340px] min-h-0 flex-col rounded-2xl border p-3 transition-colors md:h-full",
                    isDropTarget
                      ? "border-[var(--border-strong)] bg-[var(--surface-elevated)]"
                      : "border-[var(--border-subtle)] bg-[var(--surface-subtle)]"
                  )}
                >
                  <div className="mb-2.5 flex shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-0.5 pb-2">
                    <h2 className={cn("text-xs font-semibold", accentText)}>
                      {column.title}
                    </h2>
                    <span className="font-mono text-[11px] text-[var(--foreground-muted)] tabular-nums">
                      {columnCards.length}
                    </span>
                  </div>

                  <div className="relative flex min-h-0 flex-1 flex-col">
                    <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-1 [scrollbar-width:thin]">
                    {columnCards.map((card) => {
                      const prio = PRIORITY_STYLES[card.priority];
                      const due = getDueStatus(card.dueDate);
                      const computedProgress = computeSubtaskProgress(
                        card.subtasks,
                        card.progress
                      );
                      const subtasksDone = (card.subtasks ?? []).filter(
                        (s) => s.done
                      ).length;
                      const subtasksTotal = (card.subtasks ?? []).length;

                      return (
                        <article
                          key={card.id}
                          draggable
                          onDragStart={() => setDraggedCardId(card.id)}
                          onDragEnd={() => {
                            setDraggedCardId(null);
                            setDragOverColumnId(null);
                          }}
                          className={cn(
                            "group relative flex flex-col gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3 text-left transition-colors hover:border-[var(--border-strong)]",
                            draggedCardId === card.id && "opacity-45"
                          )}
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedCardId(card.id)}
                            aria-label={`Ouvrir la tâche ${card.title}`}
                            className="absolute inset-0 z-0 cursor-pointer rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]"
                          />
                          <div className="pointer-events-none relative z-10 flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-1.5 text-[10px]">
                              <span
                                className={cn(
                                  "inline-flex items-center rounded border px-1.5 py-0.5 font-semibold",
                                  prio.badge
                                )}
                              >
                                {prio.label}
                              </span>
                              {card.tag && (() => {
                                const tagHex = resolveTaskSubjectColor(card.tag);
                                return (
                                  <span
                                    className="inline-flex min-w-0 items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold"
                                    style={{
                                      borderColor: `${tagHex}44`,
                                      backgroundColor: `${tagHex}16`,
                                      color: tagHex,
                                    }}
                                  >
                                    <span
                                      aria-hidden="true"
                                      className="size-1.5 shrink-0 rounded-full"
                                      style={{ backgroundColor: tagHex }}
                                    />
                                    <span className="truncate">{card.tag}</span>
                                  </span>
                                );
                              })()}
                            </div>

                            <div className="pointer-events-auto flex items-center gap-1">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  launchTimerForCard(card, undefined, true);
                                }}
                                title="Lancer le chronomètre sur cette tâche"
                                aria-label={`Lancer le chronomètre pour ${card.title}`}
                                className="cursor-pointer rounded p-0.5 opacity-0 transition-opacity hover:bg-[var(--surface-subtle)] focus-visible:opacity-100 group-hover:opacity-100"
                                style={{
                                  color:
                                    isLight && themePalette?.id === "monochrome"
                                      ? "#12141a"
                                      : accentHex,
                                }}
                              >
                                <Timer className="size-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  removeCard(card.id);
                                }}
                                aria-label={`Supprimer ${card.title}`}
                                className="cursor-pointer rounded p-0.5 text-[var(--foreground-faint)] opacity-0 transition-opacity hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)] focus-visible:opacity-100 group-hover:opacity-100"
                              >
                                <X className="size-3" />
                              </button>
                            </div>
                          </div>

                          <div className="pointer-events-none relative z-10 flex items-start gap-2 pt-0.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleCardDone(card);
                              }}
                              aria-label={
                                card.columnId === "done"
                                  ? `Marquer « ${card.title} » comme à faire`
                                  : `Marquer « ${card.title} » comme terminée`
                              }
                              aria-pressed={card.columnId === "done"}
                              className={cn(
                                "pointer-events-auto mt-0.5 grid size-4 shrink-0 cursor-pointer place-items-center rounded-[5px] border transition-colors",
                                card.columnId === "done"
                                  ? "border-emerald-500 bg-emerald-500 text-white"
                                  : "border-[var(--border-strong)] bg-transparent text-transparent hover:border-emerald-500/70"
                              )}
                            >
                              <Check className="size-3 stroke-[2.6]" />
                            </button>
                            <h3
                              className={cn(
                                "min-w-0 flex-1 text-[13px] font-medium leading-snug transition-colors",
                                card.columnId === "done"
                                  ? "text-[var(--foreground-muted)] line-through opacity-75"
                                  : "text-[var(--foreground)]"
                              )}
                            >
                              {card.title}
                            </h3>
                            <OfflineRowSyncBadge
                              status={getEntitySyncStatus(syncSnap, card.id)}
                            />
                          </div>

                          {card.description && (
                            <p className="pointer-events-none relative z-10 line-clamp-2 text-[11px] leading-relaxed text-[var(--foreground-muted)]">
                              {card.description}
                            </p>
                          )}

                          {/* Deadline & Subtask count row */}
                          {(due ||
                            subtasksTotal > 0 ||
                            (card.assignedTimerMinutes ?? 0) > 0 ||
                            (card.focusedMinutes ?? 0) > 0) && (
                            <div className="pointer-events-none relative z-10 flex flex-wrap items-center gap-2 pt-0.5 text-[10.5px]">
                              {due && card.columnId !== "done" && (
                                <span
                                  className={cn(
                                    "inline-flex items-center gap-1 font-medium",
                                    due.isWithin24h
                                      ? "text-rose-600 dark:text-rose-300"
                                      : "text-[var(--foreground-faint)]"
                                  )}
                                >
                                  <CalendarClock className="size-3" />
                                  <span>{due.label}</span>
                                </span>
                              )}
                              {subtasksTotal > 0 && (
                                <span className="inline-flex items-center gap-1 font-mono text-[var(--foreground-muted)] tabular-nums">
                                  <ListChecks className="size-3" />
                                  <span>
                                    {subtasksDone}/{subtasksTotal}
                                  </span>
                                </span>
                              )}
                              {(card.assignedTimerMinutes ?? 0) > 0 && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    launchTimerForCard(
                                      card,
                                      card.assignedTimerMinutes,
                                      true
                                    );
                                  }}
                                  title="Démarrer le chronomètre assigné à cette tâche"
                                  className="pointer-events-auto inline-flex cursor-pointer items-center gap-1 rounded-full border border-sky-500/30 bg-sky-500/12 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-600 tabular-nums transition-colors hover:bg-sky-500/20 dark:text-sky-300"
                                >
                                  <Timer className="size-2.5" />
                                  <span>{card.assignedTimerMinutes} min</span>
                                </button>
                              )}
                              {(card.focusedMinutes ?? 0) > 0 && (
                                <span className="inline-flex items-center gap-1 font-mono text-[var(--foreground-faint)] tabular-nums">
                                  <Timer className="size-3" />
                                  <span>{card.focusedMinutes}m</span>
                                </span>
                              )}
                            </div>
                          )}

                          {computedProgress !== undefined && (
                            <div className="flex items-center gap-2 pt-0.5">
                              <div className="h-1 flex-1 overflow-hidden rounded-full bg-[var(--surface-elevated)]">
                                <div
                                  className={cn(
                                    "h-full rounded-full transition-all",
                                    prio.bar
                                  )}
                                  style={{ width: `${computedProgress}%` }}
                                />
                              </div>
                              <span className="font-mono text-[10px] text-[var(--foreground-muted)] tabular-nums">
                                {computedProgress}%
                              </span>
                            </div>
                          )}
                        </article>
                      );
                    })}

                    {columnCards.length === 0 && (
                      <div className="flex min-h-20 items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] px-3 text-center text-[11px] text-[var(--foreground-faint)]">
                        Aucune tâche
                      </div>
                    )}
                    </div>
                    {columnCards.length > VISIBLE_TASKS_BEFORE_SCROLL && (
                      <div className="pointer-events-none mt-1 flex items-center justify-center text-[10px] font-medium text-[var(--foreground-faint)] tabular-nums">
                        ↓ Défiler ({columnCards.length - VISIBLE_TASKS_BEFORE_SCROLL} de plus)
                      </div>
                    )}
                  </div>

                  <div className="mt-2.5 border-t border-[var(--border-subtle)] pt-2">
                    {addingIn === column.id ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          submitDraft(column.id);
                        }}
                        className="flex flex-col gap-1.5"
                      >
                        <input
                          autoFocus
                          value={draftTitle}
                          onChange={(e) => setDraftTitle(e.target.value)}
                          placeholder="Titre de la tâche..."
                          className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--foreground)] placeholder:text-[var(--foreground-faint)] focus:outline-none"
                        />
                        <textarea
                          rows={2}
                          value={draftDesc}
                          onChange={(e) => setDraftDesc(e.target.value)}
                          placeholder="Détails (optionnel)..."
                          className="w-full resize-none rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--foreground)] placeholder:text-[var(--foreground-faint)] focus:outline-none"
                        />
                        <div className="grid grid-cols-2 gap-1.5">
                          <select
                            value={draftTag}
                            onChange={(e) => setDraftTag(e.target.value)}
                            aria-label="Matière"
                            className="rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-2 py-1 text-[11px] text-[var(--foreground)] focus:outline-none"
                          >
                            {availableSubjects.map((sub) => (
                              <option key={sub} value={sub}>
                                {sub}
                              </option>
                            ))}
                            <option value="Général">Général</option>
                          </select>
                          <select
                            value={draftPriority}
                            onChange={(e) =>
                              setDraftPriority(e.target.value as KanbanPriority)
                            }
                            aria-label="Priorité"
                            className="rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-2 py-1 text-[11px] text-[var(--foreground)] focus:outline-none"
                          >
                            <option value="low">Basse</option>
                            <option value="medium">Moyenne</option>
                            <option value="high">Haute</option>
                          </select>
                        </div>
                        <label className="flex flex-col gap-0.5 text-[10px] text-[var(--foreground-muted)]">
                          <span>Échéance (alerte J-1)</span>
                          <input
                            type="datetime-local"
                            value={draftDueDate}
                            onChange={(e) => setDraftDueDate(e.target.value)}
                            className="rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-2 py-1 text-[11px] text-[var(--foreground)] focus:outline-none"
                          />
                        </label>
                        <div className="flex items-center gap-1.5 pt-0.5">
                          <button
                            type="submit"
                            className="cursor-pointer rounded-lg bg-[var(--foreground)] px-2.5 py-1 text-xs font-semibold text-[var(--background)] hover:opacity-90"
                          >
                            Ajouter
                          </button>
                          <button
                            type="button"
                            onClick={() => setAddingIn(null)}
                            className="cursor-pointer rounded-lg px-2 py-1 text-xs text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
                          >
                            Annuler
                          </button>
                        </div>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setAddingIn(column.id);
                          setDraftTitle("");
                          setDraftDesc("");
                          setDraftDueDate("");
                        }}
                        title="Ajouter une tâche"
                        className="flex w-full cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium text-[var(--foreground-muted)] transition-colors hover:bg-[var(--surface)] hover:text-[var(--foreground)]"
                      >
                        <Plus className="size-3.5" />
                        <span>Ajouter une tâche</span>
                      </button>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        </div>

        {/* Pomodoro Revision Timer Directly Below Kanban Board */}
        <div ref={timerSectionRef} className="w-full">
          <CrestlyPomodoroTimer
            theme={themeMode}
            themePalette={themePalette}
            availableTasks={pomodoroTaskOptions}
            availableSubjects={taskFilterSubjects}
            activationRequest={effectiveActivation}
            onToggleTaskSubtask={(taskId, subtaskId) => {
              const target = cards.find((c) => c.id === taskId);
              if (target) handleToggleSubtask(target, subtaskId);
            }}
            onToggleTaskComplete={(taskId) => {
              const target = cards.find((c) => c.id === taskId);
              if (target) toggleCardDone(target);
            }}
            onCreateTaskFromTimer={handleCreateTaskFromTimer}
            onStartFocusWithTask={handleStartFocusWithTask}
            onRound={handlePomodoroRoundWithCardAttribution}
          />
        </div>
      </div>

      {/* Click-to-View Full Task Details Modal with Subtasks, Due Date & Timer */}
      {selectedCard && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setSelectedCardId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="no-scrollbar flex max-h-[90vh] w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-6 text-[var(--foreground)] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={cn(
                    "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold",
                    PRIORITY_STYLES[selectedCard.priority].badge
                  )}
                >
                  {PRIORITY_STYLES[selectedCard.priority].label}
                </span>
                {selectedCard.tag && (() => {
                  const tagHex = resolveTaskSubjectColor(selectedCard.tag);
                  return (
                    <span
                      className="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-semibold"
                      style={{
                        borderColor: `${tagHex}4d`,
                        backgroundColor: `${tagHex}18`,
                        color: tagHex,
                      }}
                    >
                      <span
                        aria-hidden="true"
                        className="size-1.5 rounded-full"
                        style={{ backgroundColor: tagHex }}
                      />
                      <span>{selectedCard.tag}</span>
                    </span>
                  );
                })()}
              </div>
              <button
                type="button"
                onClick={() => setSelectedCardId(null)}
                aria-label="Fermer les détails"
                className="cursor-pointer rounded-full p-1 text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-start gap-2.5">
                <button
                  type="button"
                  onClick={() => toggleCardDone(selectedCard)}
                  aria-label={
                    selectedCard.columnId === "done"
                      ? "Marquer comme non terminée"
                      : "Marquer comme terminée"
                  }
                  aria-pressed={selectedCard.columnId === "done"}
                  className={cn(
                    "mt-0.5 grid size-5 shrink-0 cursor-pointer place-items-center rounded-md border transition-colors",
                    selectedCard.columnId === "done"
                      ? "border-emerald-500 bg-emerald-500 text-white"
                      : "border-[var(--border-strong)] bg-transparent text-transparent hover:border-emerald-500/70"
                  )}
                >
                  <Check className="size-3.5 stroke-[2.6]" />
                </button>
                <div className="min-w-0 flex-1">
                  <h3
                    className={cn(
                      "text-base font-semibold leading-snug",
                      selectedCard.columnId === "done"
                        ? "text-[var(--foreground-muted)] line-through opacity-80"
                        : "text-[var(--foreground)]"
                    )}
                  >
                    {selectedCard.title}
                  </h3>
                  <span className="text-[11px] font-medium text-[var(--foreground-faint)]">
                    {selectedCard.columnId === "done"
                      ? "Tâche terminée — cliquez pour rouvrir"
                      : "Cliquez sur la case pour marquer comme terminée"}
                  </span>
                </div>
              </div>
              <p className="text-sm leading-relaxed text-[var(--foreground-muted)] whitespace-pre-wrap">
                {selectedCard.description ||
                  "Aucune description détaillée renseignée pour cette tâche."}
              </p>
            </div>

            {/* Subtasks Checklist + Dynamic Progress Bar */}
            <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-semibold text-[var(--foreground)]">
                  <ListChecks className="size-3.5" style={{ color: accentHex }} />
                  <span>Sous-tâches</span>
                </span>
                {selectedCard.subtasks && selectedCard.subtasks.length > 0 && (
                  <span className="font-mono text-[11px] text-[var(--foreground-muted)] tabular-nums">
                    {computeSubtaskProgress(selectedCard.subtasks, 0)}%
                  </span>
                )}
              </div>

              {selectedCard.subtasks && selectedCard.subtasks.length > 0 && (
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-elevated)]">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all",
                      PRIORITY_STYLES[selectedCard.priority].bar
                    )}
                    style={{
                      width: `${computeSubtaskProgress(selectedCard.subtasks, 0) ?? 0}%`,
                    }}
                  />
                </div>
              )}

              <div className="space-y-1.5">
                {(selectedCard.subtasks ?? []).map((st) => (
                  <div
                    key={st.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1.5"
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleSubtask(selectedCard, st.id)}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left text-xs"
                    >
                      <span
                        className={cn(
                          "flex size-4 shrink-0 items-center justify-center rounded border transition-colors",
                          st.done
                            ? "border-emerald-500 bg-emerald-500 text-white"
                            : "border-[var(--border-strong)]"
                        )}
                      >
                        {st.done && <Check className="size-2.5" />}
                      </span>
                      <span
                        className={cn(
                          "truncate",
                          st.done
                            ? "text-[var(--foreground-faint)] line-through"
                            : "text-[var(--foreground)]"
                        )}
                      >
                        {st.title}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSubtask(selectedCard, st.id)}
                      aria-label="Supprimer cette sous-tâche"
                      className="cursor-pointer rounded p-0.5 text-[var(--foreground-faint)] hover:text-rose-500"
                    >
                      <X className="size-3" />
                    </button>
                  </div>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAddSubtask(selectedCard);
                }}
                className="flex items-center gap-2 pt-1"
              >
                <input
                  type="text"
                  value={newSubtaskTitle}
                  onChange={(e) => setNewSubtaskTitle(e.target.value)}
                  placeholder="Ajouter une sous-tâche..."
                  className="min-w-0 flex-1 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--foreground)] placeholder:text-[var(--foreground-faint)] focus:outline-none"
                />
                <button
                  type="submit"
                  className="cursor-pointer rounded-lg bg-[var(--foreground)] px-3 py-1.5 text-xs font-semibold text-[var(--background)] hover:opacity-90"
                >
                  +
                </button>
              </form>
            </div>

            <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
              {/* Due date & Alert */}
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs text-[var(--foreground-muted)]">
                  <span>Échéance (alerte automatique à J-1)</span>
                  {selectedCard.dueDate && (
                    <button
                      type="button"
                      onClick={() =>
                        updateCard(selectedCard.id, { dueDate: undefined })
                      }
                      className="cursor-pointer text-[11px] hover:underline"
                    >
                      Effacer
                    </button>
                  )}
                </div>
                <input
                  type="datetime-local"
                  value={selectedCard.dueDate ?? ""}
                  onChange={(e) =>
                    updateCard(selectedCard.id, {
                      dueDate: e.target.value || undefined,
                    })
                  }
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs text-[var(--foreground)] focus:outline-none"
                />
              </div>

              <div>
                <div className="mb-1.5 text-xs text-[var(--foreground-muted)]">
                  Statut
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {columns.map((col) => {
                    const active = selectedCard.columnId === col.id;
                    return (
                      <button
                        key={col.id}
                        type="button"
                        onClick={() =>
                          updateCard(selectedCard.id, { columnId: col.id })
                        }
                        className={cn(
                          "cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors",
                          active
                            ? "border-transparent bg-[var(--foreground)] text-[var(--background)]"
                            : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                        )}
                      >
                        {col.title}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-1.5 text-xs text-[var(--foreground-muted)]">
                  Priorité
                </div>
                <div className="flex gap-2">
                  {(["low", "medium", "high"] as KanbanPriority[]).map((p) => {
                    const active = selectedCard.priority === p;
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() =>
                          updateCard(selectedCard.id, { priority: p })
                        }
                        className={cn(
                          "cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors",
                          active
                            ? PRIORITY_STYLES[p].badge
                            : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                        )}
                      >
                        {PRIORITY_STYLES[p].label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Launch Revision Timer directly from Task Modal */}
              <div
                className="rounded-xl border p-3"
                style={{
                  borderColor: `rgba(${edgeCss}, 0.25)`,
                  backgroundColor: `rgba(${edgeCss}, 0.08)`,
                }}
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--foreground)]">
                    <Timer className="size-3.5" style={{ color: accentHex }} />
                    <span>Réviser avec le chronomètre</span>
                  </span>
                  <div className="flex items-center gap-1">
                    {[15, 25, 45, 60].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setModalTimerMinutes(m)}
                        className={cn(
                          "cursor-pointer rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold transition-colors",
                          modalTimerMinutes === m
                            ? "bg-[var(--foreground)] text-[var(--background)]"
                            : "bg-[var(--surface)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                        )}
                      >
                        {m}m
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1.5">
                    <input
                      type="number"
                      min={1}
                      max={180}
                      value={modalTimerMinutes}
                      onChange={(e) => {
                        const v = parseInt(e.target.value, 10);
                        if (!Number.isNaN(v)) {
                          setModalTimerMinutes(Math.max(1, Math.min(180, v)));
                        }
                      }}
                      aria-label="Durée de révision en minutes"
                      className="w-11 bg-transparent text-center font-mono text-xs font-semibold text-[var(--foreground)] focus:outline-none"
                    />
                    <span className="text-[11px] text-[var(--foreground-muted)]">
                      min
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      launchTimerForCard(selectedCard, modalTimerMinutes, true)
                    }
                    style={{
                      backgroundColor: themeActionColors.buttonBg,
                      color: themeActionColors.buttonText,
                    }}
                    className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-opacity hover:opacity-90"
                  >
                    <Timer className="size-3.5" />
                    <span>Démarrer ({modalTimerMinutes} min)</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
              <button
                type="button"
                onClick={() => removeCard(selectedCard.id)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-500/10 dark:text-rose-300"
              >
                <Trash2 className="size-3.5" />
                <span>Supprimer</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedCardId(null)}
                className="cursor-pointer rounded-xl bg-[var(--foreground)] px-4 py-2 text-xs font-semibold text-[var(--background)] hover:opacity-90"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      <DocumentDownloadModal
        open={Boolean(exportTarget)}
        documentData={exportTarget?.doc ?? null}
        formats={exportTarget?.formats ?? []}
        accentHex={accentHex}
        onClose={() => setExportTarget(null)}
      />
    </div>
  );
}

export default KanbanBoard;
