"use client";

import React, {
  useEffect,
  useMemo,
  useState,
} from "react";
import { SHOW_EXAMPLES } from "../lib/examples.ts";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowUpRight,
  Award,
  BarChart3,
  BookOpen,
  CalendarClock,
  Check,
  CheckSquare,
  ChevronDown,
  FileText,
  Flame,
  GraduationCap,
  HelpCircle,
  LayoutGrid,
  MessageSquare,
  PenTool,
  Plus,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import {
  DraggableWidgetGrid,
  type WidgetItem,
  type WidgetSize,
} from "./ui/draggable-widget-grid";
import {
  CoverflowCarousel,
  type CoverflowSlide,
} from "./ui/coverflow-carousel";
import { PagedCarousel } from "./ui/paged-carousel";
import {
  VerificationSteps,
  type VerificationTaskStep,
} from "./ui/verification-steps";
import {
  CourseDesignCard,
  type CourseCardData,
} from "./ui/course-design-cards";
import { ShelfFolderIcon } from "./shelf/ShelfFolderIcon";
import { getSubjectSwatch } from "./TableauGalleryCard";
import { loadSubjects, type SubjectFolder } from "../lib/subjectsStore.ts";
import { type SidebarNavId } from "./SafelightSidebar";
import { type CalendarData } from "../lib/calendarData.ts";
import { calendarDataToManagerEvents, UpcomingScheduleSlotsCard } from "./ui/fullscreen-calendar";
import { type KanbanCard } from "./ui/kanban-board";
import { type ChatSession } from "../types/chat";
import {
  findMatchingSubjectColor,
  isCardDue,
  isCardMastered,
  loadFlashcardDecks,
  resolveCardColorClassFromSubjects,
  type FlashcardDeck,
} from "../types/flashcards";
import { getSubjectColor, inferTableauSubject } from "../lib/subjectColors";
import {
  loadQuizzes,
  loadRevisionSheets,
  type QuizDeck,
  type RevisionSheet,
} from "../types/learningSpace";
import {
  getThemeActionColors,
  type SidebarThemePalette,
} from "../types/sidebarTheme";
import { type ColorThemeMode } from "../types/themeMode";
import { buildOverviewWorkspaceSummary } from "../lib/smartFocusRecommendation";
import { type LearningZoneId } from "./LearningSpace";
import { MarqueeText } from "./ui/marquee-text";
import {
  computeStreakSummary,
  getDivisionForXp,
  getDivisionSubLevelForXp,
  loadProgressionState,
} from "../lib/progressionStore";
import FluidOrb from "./ui/fluid-orb";
import { LevelUpTrendBadge } from "./ui/LevelUpTrendBadge";

export interface OverviewWidgetsDashboardProps {
  kanbanCards: KanbanCard[];
  calendarData: CalendarData[];
  sessions: ChatSession[];
  xp: number;
  level: number;
  xpProgressPercent: number;
  themePalette: SidebarThemePalette;
  themeMode: ColorThemeMode;
  onNavigate: (nav: SidebarNavId) => void;
  onOpenLearningZone: (zone: LearningZoneId) => void;
  onOpenSubject: (subjectName: string) => void;
  onResumeChatSession: (sessionId: string) => void;
  onNewChatSession: () => void;
  onStartVoiceChat?: () => void;
  onToggleTaskDone: (cardId: string) => void;
  onAwardXp?: (amount: number) => void;
  onLaunchSmartFocus: (payload: {
    taskId?: string;
    task: string;
    durationMinutes: number;
  }) => void;
}

const OVERVIEW_LAYOUT_STORAGE_KEY = "atelier_noir_overview_widgets_layout_v2";

interface WidgetCatalogEntry {
  id: string;
  label: string;
  description: string;
  category: "productivite" | "cours" | "ia" | "suivi";
  defaultSize: WidgetSize;
  icon: React.ComponentType<{ className?: string }>;
}

const WIDGET_CATALOG: WidgetCatalogEntry[] = [
  {
    id: "tasks",
    label: "Tâches & priorités",
    description:
      "Cochez vos tâches urgentes et démarrez un minuteur ciblé en un clic.",
    category: "productivite",
    defaultSize: "wide",
    icon: CheckSquare,
  },
  {
    id: "schedule",
    label: "Emploi du temps",
    description:
      "Prochains cours et sessions planifiés aujourd'hui et cette semaine.",
    category: "productivite",
    defaultSize: "wide",
    icon: CalendarClock,
  },
  {
    id: "subjects",
    label: "Matières & cours",
    description:
      "Accès direct à tes chapitres, fiches de cours et exercices.",
    category: "cours",
    defaultSize: "wide",
    icon: BookOpen,
  },
  {
    id: "chat",
    label: "Chat IA",
    description:
      "Reprenez votre dernière discussion ou lancez une nouvelle conversation.",
    category: "ia",
    defaultSize: "sm",
    icon: MessageSquare,
  },
  {
    id: "tableau",
    label: "Tableau interactif",
    description:
      "Accès rapide au tableau blanc, schémas et retranscription manuscrite.",
    category: "ia",
    defaultSize: "sm",
    icon: PenTool,
  },
  {
    id: "learning",
    label: "Espace d'apprentissage",
    description: "Flashcards, fiches et quizz classés par matière (min. 2×1).",
    category: "cours",
    defaultSize: "wide",
    icon: GraduationCap,
  },
  {
    id: "analytics",
    label: "Analytics & régularité",
    description:
      "Score d'étude sur 100, série de jours et minutes des 7 derniers jours.",
    category: "suivi",
    defaultSize: "sm",
    icon: BarChart3,
  },
  {
    id: "progression",
    label: "Progression",
    description:
      "Ta division actuelle (Bronze…), niveau, barre XP et série en un coup d'œil.",
    category: "suivi",
    defaultSize: "sm",
    icon: Flame,
  },
];

const DEFAULT_OVERVIEW_WIDGETS: WidgetItem[] = [
  { id: "tasks", size: "wide", label: "Tâches & priorités" },
  { id: "schedule", size: "wide", label: "Emploi du temps" },
  { id: "subjects", size: "wide", label: "Matières & cours" },
  { id: "chat", size: "sm", label: "Chat IA" },
  { id: "progression", size: "sm", label: "Progression" },
  { id: "tableau", size: "sm", label: "Tableau interactif" },
  { id: "learning", size: "wide", label: "Espace d'apprentissage" },
  { id: "analytics", size: "sm", label: "Analytics & régularité" },
];

const VALID_SIZES = new Set<WidgetSize>(["sm", "wide", "tall", "lg"]);

function enforceWidgetSizeConstraint(id: string, size: WidgetSize): WidgetSize {
  if (id === "learning" && (size === "sm" || size === "tall")) {
    return "wide";
  }
  return size;
}

function loadSavedWidgetLayout(): WidgetItem[] {
  try {
    const raw = localStorage.getItem(OVERVIEW_LAYOUT_STORAGE_KEY);
    if (!raw) return DEFAULT_OVERVIEW_WIDGETS;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return DEFAULT_OVERVIEW_WIDGETS;
    const catalogMap = new Map(WIDGET_CATALOG.map((c) => [c.id, c]));
    const restored: WidgetItem[] = [];
    const seen = new Set<string>();

    for (const entry of parsed) {
      if (
        entry &&
        typeof entry === "object" &&
        typeof (entry as { id?: unknown }).id === "string"
      ) {
        const { id, size } = entry as { id: string; size?: unknown };
        const spec = catalogMap.get(id);
        if (!spec || seen.has(id)) continue;
        seen.add(id);
        const rawSize =
          typeof size === "string" && VALID_SIZES.has(size as WidgetSize)
            ? (size as WidgetSize)
            : spec.defaultSize;
        restored.push({
          id,
          size: enforceWidgetSizeConstraint(id, rawSize),
          label: spec.label,
        });
      }
    }
    const finalLayout =
      restored.length > 0 ? restored : DEFAULT_OVERVIEW_WIDGETS;
    try {
      const migratedFlag = "atelier_noir_overview_tableau_added_v1";
      if (
        !seen.has("tableau") &&
        localStorage.getItem(migratedFlag) !== "1"
      ) {
        finalLayout.push({
          id: "tableau",
          size: "sm",
          label: "Tableau interactif",
        });
        localStorage.setItem(migratedFlag, "1");
      }
      const progFlag = "atelier_noir_overview_progression_added_v1";
      if (!seen.has("progression") && localStorage.getItem(progFlag) !== "1") {
        const chatIdx = finalLayout.findIndex((w) => w.id === "chat");
        const entry: WidgetItem = {
          id: "progression",
          size: "sm",
          label: "Progression",
        };
        if (chatIdx >= 0) finalLayout.splice(chatIdx + 1, 0, entry);
        else finalLayout.push(entry);
        localStorage.setItem(progFlag, "1");
      }
    } catch {
      // ignore storage errors
    }
    return finalLayout;
  } catch {
    return DEFAULT_OVERVIEW_WIDGETS;
  }
}

function saveWidgetLayout(items: WidgetItem[]) {
  try {
    localStorage.setItem(
      OVERVIEW_LAYOUT_STORAGE_KEY,
      JSON.stringify(items.map((i) => ({ id: i.id, size: i.size })))
    );
  } catch {
    // ignore storage errors
  }
}

export const OverviewWidgetsDashboard: React.FC<
  OverviewWidgetsDashboardProps
> = ({
  kanbanCards,
  calendarData,
  sessions,
  xp,
  level,
  xpProgressPercent,
  themePalette,
  themeMode,
  onNavigate,
  onOpenLearningZone,
  onOpenSubject,
  onResumeChatSession,
  onNewChatSession,
  onStartVoiceChat,
  onToggleTaskDone,
  onAwardXp,
}) => {
  const actionColors = useMemo(
    () => getThemeActionColors(themePalette, themeMode),
    [themePalette, themeMode]
  );
  const isMono = themePalette.id === "monochrome";

  const [widgetItems, setWidgetItems] = useState<WidgetItem[]>(() =>
    loadSavedWidgetLayout()
  );
  const [gridResetVersion, setGridResetVersion] = useState(0);
  const [bankOpen, setBankOpen] = useState(false);
  const [pendingDeleteWidget, setPendingDeleteWidget] = useState<{
    id: string;
    label: string;
  } | null>(null);
  const [pendingBankSizes, setPendingBankSizes] = useState<
    Record<string, WidgetSize>
  >({});
  const [bankSearch, setBankSearch] = useState("");
  const [bankCategory, setBankCategory] = useState<
    "all" | WidgetCatalogEntry["category"]
  >("all");

  const [subjectFolders, setSubjectFolders] = useState<SubjectFolder[]>(() =>
    loadSubjects()
  );
  const [flashcardDecks, setFlashcardDecks] = useState<FlashcardDeck[]>(() =>
    loadFlashcardDecks()
  );
  const [revisionSheets, setRevisionSheets] = useState<RevisionSheet[]>(() =>
    loadRevisionSheets()
  );
  const [quizzes, setQuizzes] = useState<QuizDeck[]>(() => loadQuizzes());
  const [tableauRev, setTableauRev] = useState(0);
  const [learningTab, setLearningTab] = useState<LearningZoneId>("flashcards");
  const [learningSubjectFilter, setLearningSubjectFilter] =
    useState<string>("Toutes");
  const [learningSubjectMenuOpen, setLearningSubjectMenuOpen] = useState(false);

  useEffect(() => {
    if (!learningSubjectMenuOpen) return;
    const closeMenu = () => setLearningSubjectMenuOpen(false);
    window.addEventListener("pointerdown", closeMenu);
    return () => window.removeEventListener("pointerdown", closeMenu);
  }, [learningSubjectMenuOpen]);

  useEffect(() => {
    const syncSubjects = () => setSubjectFolders(loadSubjects());
    const syncLearning = () => {
      setFlashcardDecks(loadFlashcardDecks());
      setRevisionSheets(loadRevisionSheets());
      setQuizzes(loadQuizzes());
    };
    const syncTableaux = () => setTableauRev((v) => v + 1);
    const handleStorage = (e: StorageEvent) => {
      syncSubjects();
      syncLearning();
      if (
        e.key === null ||
        e.key === "edulia_tableau_history_v1" ||
        e.key === "edulia_tableau_workspace_v1"
      ) {
        syncTableaux();
      }
    };
    window.addEventListener("xelup-subjects-updated", syncSubjects);
    window.addEventListener("xelup-learning-updated", syncLearning);
    window.addEventListener("xelup-tableau-updated", syncTableaux);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("xelup-subjects-updated", syncSubjects);
      window.removeEventListener("xelup-learning-updated", syncLearning);
      window.removeEventListener("xelup-tableau-updated", syncTableaux);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const managerEvents = useMemo(
    () => calendarDataToManagerEvents(calendarData, actionColors.accentHex),
    [calendarData, actionColors.accentHex]
  );

  const summary = useMemo(
    () =>
      buildOverviewWorkspaceSummary({
        kanbanCards,
        calendarData,
        sessions,
        xp,
        level,
        xpProgressPercent,
      }),
    [kanbanCards, calendarData, sessions, xp, level, xpProgressPercent]
  );

  const isCustomLayout = useMemo(
    () =>
      widgetItems.length !== DEFAULT_OVERVIEW_WIDGETS.length ||
      widgetItems.some(
        (item, idx) =>
          item.id !== DEFAULT_OVERVIEW_WIDGETS[idx]?.id ||
          item.size !== DEFAULT_OVERVIEW_WIDGETS[idx]?.size
      ),
    [widgetItems]
  );

  const handleWidgetsChange = (next: WidgetItem[]) => {
    setWidgetItems(next);
    saveWidgetLayout(next);
  };

  const confirmRemoveWidget = (id: string) => {
    if (widgetItems.length <= 1) return;
    const next = widgetItems.filter((w) => w.id !== id);
    setWidgetItems(next);
    saveWidgetLayout(next);
  };

  const requestRemoveWidget = (id: string) => {
    if (widgetItems.length <= 1) return;
    const found = widgetItems.find((w) => w.id === id);
    const catalog = WIDGET_CATALOG.find((c) => c.id === id);
    setPendingDeleteWidget({
      id,
      label: found?.label ?? catalog?.label ?? "ce widget",
    });
  };

  const handleAddWidgetFromBank = (entry: WidgetCatalogEntry) => {
    if (widgetItems.some((w) => w.id === entry.id)) {
      requestRemoveWidget(entry.id);
      return;
    }
    const chosenSize: WidgetSize = enforceWidgetSizeConstraint(
      entry.id,
      pendingBankSizes[entry.id] ?? entry.defaultSize
    );
    const next: WidgetItem[] = [
      ...widgetItems,
      { id: entry.id, size: chosenSize, label: entry.label },
    ];
    setWidgetItems(next);
    saveWidgetLayout(next);
  };

  const handleResizeWidgetInBank = (id: string, size: WidgetItem["size"]) => {
    const safeSize = enforceWidgetSizeConstraint(id, size);
    setPendingBankSizes((prev) => ({ ...prev, [id]: safeSize }));
    if (widgetItems.some((w) => w.id === id)) {
      const next = widgetItems.map((w) =>
        w.id === id ? { ...w, size: safeSize } : w
      );
      setWidgetItems(next);
      saveWidgetLayout(next);
    }
  };

  const handleResetLayout = () => {
    setWidgetItems(DEFAULT_OVERVIEW_WIDGETS);
    saveWidgetLayout(DEFAULT_OVERVIEW_WIDGETS);
    setGridResetVersion((v) => v + 1);
  };

  const todayFormatted = useMemo(() => {
    const raw = format(new Date(), "EEEE d MMMM", { locale: fr });
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }, []);

  const filteredCatalog = useMemo(() => {
    const q = bankSearch.trim().toLowerCase();
    return WIDGET_CATALOG.filter((entry) => {
      if (bankCategory !== "all" && entry.category !== bankCategory) {
        return false;
      }
      if (!q) return true;
      return (
        entry.label.toLowerCase().includes(q) ||
        entry.description.toLowerCase().includes(q)
      );
    });
  }, [bankCategory, bankSearch]);

  const activeWidgetIds = useMemo(
    () => new Set(widgetItems.map((w) => w.id)),
    [widgetItems]
  );

  const renderWidget = (item: WidgetItem, size: WidgetSize) => {
    const isWide = size === "wide" || size === "lg";
    const isTall = size === "tall" || size === "lg";
    const isLarge = size === "lg";

    switch (item.id) {
      case "tasks": {
        const subjectColorMap: Record<string, string> = {};
        for (const sf of subjectFolders) {
          subjectColorMap[sf.name.trim().toLowerCase()] = sf.palette.accent;
        }
        for (const ts of summary.subjects.topSubjects) {
          const key = ts.name.trim().toLowerCase();
          if (!subjectColorMap[key]) {
            subjectColorMap[key] = ts.colorHex;
          }
        }

        const taskSteps: VerificationTaskStep[] = kanbanCards.map((c) => {
          const status =
            c.columnId === "done"
              ? "done"
              : c.columnId === "progress"
                ? "progress"
                : "backlog";
          const statusLabel =
            status === "done"
              ? "Terminée"
              : status === "progress"
                ? "En cours"
                : "À faire";
          const subName = c.tag?.trim() || "Général";
          return {
            id: c.id,
            label: c.title,
            description: `${subName} · ${statusLabel}`,
            subject: c.tag?.trim() || undefined,
            colorHex:
              subjectColorMap[subName.toLowerCase()] ?? undefined,
            icon: status === "done" ? CheckSquare : BookOpen,
            done: status === "done",
            status,
          };
        });

        return (
          <VerificationSteps
            title="Tâches"
            steps={taskSteps}
            subjectColors={subjectColorMap}
            accentHex={actionColors.accentHex}
            isLight={themeMode === "light"}
            compact={size === "sm" || size === "wide"}
            onToggleTask={onToggleTaskDone}
            onAwardXp={onAwardXp}
            onOpenAll={() => onNavigate("tasks")}
          />
        );
      }

      case "schedule": {
        const maxItems = isLarge ? 10 : isTall ? 8 : isWide ? 4 : 3;
        return (
          <UpcomingScheduleSlotsCard
            events={managerEvents}
            accentHex={actionColors.accentHex}
            embedded
            maxItems={maxItems}
            onEventClick={() => onNavigate("schedule")}
            onCreateSlot={() => onNavigate("schedule")}
          />
        );
      }

      case "subjects": {
        const isMultiCol = isWide || isLarge;
        const visibleSlots = isMultiCol ? 3 : 1;
        const subjectPages: SubjectFolder[][] = [];
        for (let i = 0; i < subjectFolders.length; i += visibleSlots) {
          subjectPages.push(subjectFolders.slice(i, i + visibleSlots));
        }

        return (
          <section className="@container flex h-full min-h-0 flex-col justify-between gap-1.5 overflow-hidden p-3.5 pb-3 @[360px]:p-4 @[360px]:pb-3.5">
            <header className="flex shrink-0 items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <BookOpen className="size-4 shrink-0 text-[var(--foreground-muted)]" />
                <h2 className="truncate text-[13px] font-semibold text-[var(--foreground)]">
                  Matières &amp; cours
                </h2>
              </div>
              <button
                type="button"
                data-no-drag="true"
                onClick={() => onNavigate("subjects")}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-medium whitespace-nowrap text-[var(--foreground-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
              >
                Tout voir
                <ArrowUpRight className="size-3.5" />
              </button>
            </header>

            {subjectFolders.length === 0 ? (
              <div className="flex flex-1 items-center justify-center">
                <p className="text-[12px] text-[var(--foreground-muted)]">
                  Aucune matière enregistrée.
                </p>
              </div>
            ) : (
              <div className="flex min-h-0 w-full min-w-0 flex-1 items-center justify-center">
                <PagedCarousel
                  pageCount={subjectPages.length}
                  resetKey={`subjects-${size}-${subjectFolders.length}`}
                  ariaLabel="Matières et cours"
                  minHeight={96}
                  renderPage={(pageIdx, viewport) => {
                    const page = subjectPages[pageIdx] ?? [];
                    const colGap = isMultiCol ? 8 : 0;
                    const slotW =
                      (viewport.width - colGap * (visibleSlots - 1)) /
                      visibleSlots;
                    const rawFolderW = 154;
                    const rawFolderH = 132;
                    const labelReserve = isLarge || isTall ? 34 : 28;
                    const maxScaleW = Math.max(0.28, (slotW - 10) / rawFolderW);
                    const maxScaleH = Math.max(
                      0.28,
                      (viewport.height - labelReserve) / rawFolderH
                    );
                    const capScale = isLarge ? 0.68 : isTall ? 0.78 : isWide ? 0.62 : 0.64;
                    const folderScale = Math.min(maxScaleW, maxScaleH, capScale);
                    const scaledWidth = Math.ceil(rawFolderW * folderScale);
                    const scaledHeight = Math.ceil(rawFolderH * folderScale);

                    return (
                      <div
                        className={`grid h-full w-full min-w-0 items-center ${
                          isMultiCol ? "grid-cols-3 gap-2" : "grid-cols-1"
                        }`}
                      >
                        {page.map((sub) => (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => onOpenSubject(sub.name)}
                            className="group flex h-full w-full min-w-0 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl px-1 py-1 text-center transition-colors hover:bg-[var(--surface-subtle)]"
                          >
                            <div
                              className="relative flex shrink-0 items-end justify-center overflow-visible"
                              style={{
                                width: scaledWidth,
                                height: scaledHeight,
                              }}
                            >
                              <div
                                className="shrink-0"
                                style={{
                                  transform: `scale(${folderScale})`,
                                  transformOrigin: "bottom center",
                                }}
                              >
                                <ShelfFolderIcon
                                  palette={sub.palette}
                                  variant="subject"
                                />
                              </div>
                            </div>
                            <MarqueeText
                              align="center"
                              text={sub.name}
                              className={`mt-1.5 px-1 font-medium text-[var(--foreground)] ${
                                isLarge || isTall
                                  ? "text-[12.5px]"
                                  : "text-[11px]"
                              }`}
                            />
                          </button>
                        ))}
                        {Array.from({
                          length: Math.max(0, visibleSlots - page.length),
                        }).map((_, emptyIdx) => (
                          <div
                            key={`sub-empty-${pageIdx}-${emptyIdx}`}
                            aria-hidden="true"
                            className="h-full w-full min-w-0"
                          />
                        ))}
                      </div>
                    );
                  }}
                />
              </div>
            )}
          </section>
        );
      }

      case "chat": {
        const launchVoice = () => {
          if (onStartVoiceChat) {
            onStartVoiceChat();
          } else {
            onNavigate("chat");
          }
        };
        const orbSize =
          size === "sm"
            ? 104
            : isLarge
              ? 186
              : isTall
                ? 156
                : 132;
        return (
          <section className="@container relative flex h-full flex-col items-center justify-between gap-2 overflow-hidden p-4 pb-5 @[240px]:p-5 @[240px]:pb-6">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-[0.14] blur-3xl"
              style={{
                background: `radial-gradient(circle at 50% 42%, ${actionColors.accentHex}, transparent 68%)`,
              }}
            />
            <header className="relative flex w-full items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: actionColors.accentHex }}
                />
                <h2 className="truncate text-[13px] font-semibold text-[var(--foreground)]">
                  Chat IA
                </h2>
              </div>
              <button
                type="button"
                onClick={onNewChatSession}
                title="Ouvrir le chat écrit"
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[var(--foreground-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
              >
                <MessageSquare className="size-3" />
                <span className="hidden @[220px]:inline">Écrire</span>
              </button>
            </header>

            <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center gap-3 text-center">
              <button
                type="button"
                onClick={launchVoice}
                aria-label="Lancer la discussion vocale avec l'IA"
                className="group relative flex cursor-pointer items-center justify-center rounded-full transition-transform duration-300 hover:scale-[1.05] active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2"
                style={{
                  width: orbSize,
                  height: orbSize,
                }}
              >
                <FluidOrb
                  size={orbSize}
                  color={isMono ? "#0b0c10" : actionColors.accentHex}
                  className={
                    isMono
                      ? themeMode === "light"
                        ? "ring-1 ring-black/15 drop-shadow-[0_10px_28px_rgba(0,0,0,0.22)]"
                        : "ring-1 ring-white/25 drop-shadow-[0_12px_32px_rgba(0,0,0,0.55)]"
                      : "drop-shadow-[0_12px_32px_rgba(0,0,0,0.35)]"
                  }
                />
              </button>

              <div className="space-y-0.5">
                <p className="text-[14px] font-semibold tracking-tight text-[var(--foreground)] @[240px]:text-[15px]">
                  Discuter avec l&apos;IA
                </p>
              </div>
            </div>

            <div className="relative flex w-full items-center justify-center pt-0.5">
              <button
                type="button"
                onClick={launchVoice}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-[12px] font-semibold whitespace-nowrap shadow-sm transition-all hover:brightness-105 active:scale-[0.97]"
                style={{
                  backgroundColor: actionColors.buttonBg,
                  color: actionColors.buttonText,
                }}
              >
                <Sparkles className="size-3.5" />
                Lancer la discussion
              </button>
            </div>
          </section>
        );
      }

      case "progression": {
        const prog = loadProgressionState();
        const divMeta = getDivisionForXp(xp);
        const subMeta = getDivisionSubLevelForXp(xp);
        const streakInfo = computeStreakSummary(prog);
        return (
          <section className="@container relative flex h-full flex-col justify-between gap-2 overflow-hidden p-4 pb-6 @[240px]:p-5 @[240px]:pb-6">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-12 -left-10 size-32 rounded-full opacity-20 blur-2xl"
              style={{ backgroundColor: divMeta.hex }}
            />
            <header className="relative flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className="flex size-7 shrink-0 items-center justify-center rounded-xl border"
                  style={{
                    backgroundColor: `rgba(${divMeta.softRgb}, 0.14)`,
                    borderColor: `rgba(${divMeta.softRgb}, 0.35)`,
                    color: divMeta.hex,
                  }}
                >
                  <Award className="size-3.5" />
                </span>
                <div className="min-w-0">
                  <h2 className="truncate text-[13px] font-semibold text-[var(--foreground)]">
                    Progression
                  </h2>
                  <p
                    className="text-[10.5px] font-semibold"
                    style={{ color: divMeta.hex }}
                  >
                    Division {subMeta.subLevelName}
                  </p>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--foreground)] tabular-nums">
                <Flame className="size-3 text-amber-500" />
                {streakInfo.currentStreak}j
              </span>
            </header>

            <div className="relative space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[22px] font-semibold leading-none tracking-tight text-[var(--foreground)] tabular-nums">
                  Niv. {level}
                  <span className="ml-1.5 text-[11px] font-normal text-[var(--foreground-faint)]">
                    → {level + 1}
                  </span>
                </span>
                <LevelUpTrendBadge
                  currentPct={xpProgressPercent}
                  accentColor={divMeta.hex}
                  compact
                />
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                <motion.div
                  className="h-full rounded-full"
                  initial={{ width: 0 }}
                  animate={{
                    width: `${Math.max(6, Math.min(100, xpProgressPercent))}%`,
                  }}
                  transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                  style={{
                    background: `linear-gradient(90deg, ${divMeta.hex}, ${actionColors.accentHex})`,
                  }}
                />
              </div>
              <div className="flex items-center justify-between text-[10.5px] text-[var(--foreground-muted)] tabular-nums">
                <span>{xp} XP cumulés</span>
                <span>{streakInfo.totalActiveDays} j actifs</span>
              </div>
            </div>

            <div className="relative flex items-center justify-end">
              <button
                type="button"
                onClick={() => onNavigate("levels")}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-medium whitespace-nowrap text-[var(--foreground-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
              >
                Ouvrir Progression
                <ArrowUpRight className="size-3" />
              </button>
            </div>
          </section>
        );
      }

      case "tableau": {
        type StoredBoardPreview = {
          id: string;
          title: string;
          category: string;
          zonesCount: number;
          updatedAt: number;
          pinned: boolean;
        };

        const boards: StoredBoardPreview[] = [];
        try {
          const histRaw = localStorage.getItem("edulia_tableau_history_v1");
          if (histRaw) {
            const parsed = JSON.parse(histRaw) as Array<{
              id?: string;
              prompt?: string;
              responseText?: string;
              category?: string;
              zonesCount?: number;
              updatedAt?: number;
              pinned?: boolean;
            }>;
            if (Array.isArray(parsed)) {
              for (let i = 0; i < parsed.length; i += 1) {
                const item = parsed[i];
                if (!item || typeof item !== "object") continue;
                const cleanPrompt = item.prompt?.trim() || "Tableau sans titre";
                boards.push({
                  id: item.id || `tbl-${i}`,
                  title: cleanPrompt,
                  category: inferTableauSubject(
                    item.category?.trim() || "",
                    cleanPrompt,
                    item.responseText || ""
                  ),
                  zonesCount:
                    typeof item.zonesCount === "number" && item.zonesCount > 0
                      ? item.zonesCount
                      : 1,
                  updatedAt: typeof item.updatedAt === "number" ? item.updatedAt : 0,
                  pinned: Boolean(item.pinned),
                });
              }
            }
          }
          if (boards.length === 0) {
            const activeRaw = localStorage.getItem("edulia_tableau_workspace_v1");
            if (activeRaw) {
              const parsed = JSON.parse(activeRaw) as {
                prompt?: string;
                responseText?: string;
                category?: string;
              };
              if (parsed.prompt?.trim()) {
                const cleanPrompt = parsed.prompt.trim();
                boards.push({
                  id: "active-board",
                  title: cleanPrompt,
                  category: inferTableauSubject(
                    parsed.category?.trim() || "",
                    cleanPrompt,
                    parsed.responseText || ""
                  ),
                  zonesCount: 1,
                  updatedAt: Date.now(),
                  pinned: false,
                });
              }
            }
          }
        } catch {
          // ignore storage failure
        }

        if (SHOW_EXAMPLES && boards.length === 0) {
          boards.push({
            id: "default-board",
            title: "Théorème de Pythagore",
            category: "Mathématiques",
            zonesCount: 2,
            updatedAt: Date.now(),
            pinned: false,
          });
        }

        boards.sort((a, b) => {
          const pinDiff = Number(b.pinned) - Number(a.pinned);
          if (pinDiff !== 0) return pinDiff;
          return b.updatedAt - a.updatedAt;
        });

        const isMultiCol = isWide || isLarge;
        const gridCols = isMultiCol ? 3 : 1;
        const gridRows = isLarge ? 2 : 1;
        const visibleSlots = gridCols * gridRows;
        const boardPages: StoredBoardPreview[][] = [];
        for (let i = 0; i < boards.length; i += visibleSlots) {
          boardPages.push(boards.slice(i, i + visibleSlots));
        }
        const isDarkSurface = themeMode !== "light";

        return (
          <section className="@container flex h-full min-h-0 flex-col justify-between gap-1.5 overflow-hidden p-3.5 pb-3 @[360px]:p-4 @[360px]:pb-3.5">
            <header className="flex shrink-0 items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <PenTool className="size-4 shrink-0 text-[var(--foreground-muted)]" />
                <h2 className="truncate text-[13px] font-semibold text-[var(--foreground)]">
                  Tableaux
                </h2>
                <span className="shrink-0 font-mono text-[10.5px] text-[var(--foreground-faint)] tabular-nums">
                  {boards.length}
                </span>
              </div>
              <button
                type="button"
                data-no-drag="true"
                onClick={() => onNavigate("tableau")}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-medium whitespace-nowrap text-[var(--foreground-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
              >
                Tout voir
                <ArrowUpRight className="size-3.5" />
              </button>
            </header>

            <div className="flex min-h-0 w-full min-w-0 flex-1 items-center justify-center">
              {boards.length === 0 && (
                <p className="text-sm text-[var(--foreground-muted)]">Aucun tableau pour le moment.</p>
              )}
              {boards.length > 0 && <PagedCarousel
                pageCount={boardPages.length}
                resetKey={`tableaux-${size}-${boards.length}-${tableauRev}`}
                ariaLabel="Tableaux blancs"
                minHeight={isLarge ? 220 : 96}
                renderPage={(pageIdx, viewport) => {
                  const page = boardPages[pageIdx] ?? [];
                  const colGap = gridCols > 1 ? 8 : 0;
                  const rowGap = gridRows > 1 ? 8 : 0;
                  const slotW =
                    (viewport.width - colGap * (gridCols - 1)) / gridCols;
                  const slotH =
                    (viewport.height - rowGap * (gridRows - 1)) / gridRows;
                  const rawCardW = 148;
                  const rawCardH = 152;
                  const maxScaleW = Math.max(0.32, (slotW - 4) / rawCardW);
                  const maxScaleH = Math.max(0.32, (slotH - 4) / rawCardH);
                  const capScale = isLarge ? 0.96 : isTall ? 1.0 : isWide ? 0.86 : 0.92;
                  const cardScale = Math.min(maxScaleW, maxScaleH, capScale);
                  const scaledW = Math.floor(rawCardW * cardScale);
                  const scaledH = Math.floor(rawCardH * cardScale);

                  return (
                    <div
                      className={`grid h-full w-full min-w-0 items-center ${
                        isLarge
                          ? "grid-cols-3 grid-rows-2 gap-2"
                          : isMultiCol
                            ? "grid-cols-3 gap-2"
                            : "grid-cols-1"
                      }`}
                    >
                      {page.map((board) => {
                        const swatch = getSubjectSwatch(board.category);
                        return (
                          <button
                            key={board.id}
                            type="button"
                            onClick={() => onNavigate("tableau")}
                            className="group flex h-full w-full min-w-0 cursor-pointer items-center justify-center overflow-hidden rounded-2xl p-0.5 transition-colors hover:bg-[var(--surface-subtle)]"
                          >
                            <div
                              className="relative flex shrink-0 items-center justify-center overflow-visible"
                              style={{ width: scaledW, height: scaledH }}
                            >
                              <div
                                className="flex shrink-0 flex-col justify-between overflow-hidden rounded-[18px] p-2 text-left transition-transform duration-150 group-hover:scale-[1.02]"
                                style={{
                                  width: rawCardW,
                                  height: rawCardH,
                                  transform: `scale(${cardScale})`,
                                  transformOrigin: "center center",
                                  background: isDarkSurface
                                    ? "linear-gradient(180deg, #141414, #0a0a0a)"
                                    : "linear-gradient(180deg, #ffffff, #f5f5f5)",
                                  boxShadow: isDarkSurface
                                    ? "inset 0 0 0 1px rgba(255,255,255,0.12)"
                                    : "inset 0 0 0 1px rgba(15,23,42,0.1)",
                                }}
                              >
                                <div
                                  className="relative h-[82px] w-full overflow-hidden rounded-[12px]"
                                  style={{
                                    background: `linear-gradient(145deg, ${swatch.hex}dd, ${swatch.deep})`,
                                  }}
                                >
                                  <div
                                    className="absolute inset-0 opacity-22"
                                    style={{
                                      backgroundImage:
                                        "linear-gradient(to right, rgba(255,255,255,0.38) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.38) 1px, transparent 1px)",
                                      backgroundSize: "18px 18px",
                                    }}
                                  />
                                  <span className="absolute top-1.5 right-1.5 rounded-full bg-black/45 px-1.5 py-0.5 text-[9px] font-semibold text-white/95 tabular-nums backdrop-blur-sm">
                                    {board.zonesCount} zone{board.zonesCount > 1 ? "s" : ""}
                                  </span>
                                  {board.pinned && (
                                    <span
                                      className="absolute top-2 left-2 size-2 rounded-full bg-amber-400 shadow-xs"
                                      aria-label="Épinglé"
                                    />
                                  )}
                                </div>

                                <div className="flex min-w-0 flex-col gap-0.5 px-0.5 pb-0.5">
                                  <p
                                    className={`truncate text-[11px] font-semibold leading-tight ${
                                      isDarkSurface ? "text-white" : "text-slate-900"
                                    }`}
                                  >
                                    {board.title}
                                  </p>
                                  <div className="flex items-center gap-1">
                                    <span
                                      className="size-1.5 shrink-0 rounded-full"
                                      style={{ backgroundColor: swatch.hex }}
                                    />
                                    <span
                                      className={`truncate text-[9.5px] font-medium ${
                                        isDarkSurface ? "text-white/60" : "text-slate-500"
                                      }`}
                                    >
                                      {board.category}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                      {Array.from({
                        length: Math.max(0, visibleSlots - page.length),
                      }).map((_, emptyIdx) => (
                        <div key={`empty-tbl-${emptyIdx}`} className="h-full w-full" />
                      ))}
                    </div>
                  );
                }}
              />}
            </div>
          </section>
        );
      }

      case "learning": {
        const formatShortDate = (ts?: number) => {
          if (!ts) return "Récent";
          try {
            return format(new Date(ts), "d MMM", { locale: fr });
          } catch {
            return "Récent";
          }
        };

        const activeSourceSubjects =
          learningTab === "flashcards"
            ? flashcardDecks.map((d) => d.subject)
            : learningTab === "fiches"
              ? revisionSheets.map((s) => s.subject)
              : quizzes.map((q) => q.subject);

        const subjectChipNames = Array.from(
          new Set(
            [
              ...subjectFolders.map((s) => s.name),
              ...activeSourceSubjects,
            ].filter(Boolean)
          )
        );

        const normalizedFilter = learningSubjectFilter.trim().toLowerCase();
        const effectiveFilter =
          normalizedFilter !== "toutes" &&
          subjectChipNames.some((n) => n.toLowerCase() === normalizedFilter)
            ? learningSubjectFilter
            : "Toutes";
        const matchesSubject = (sub: string) =>
          effectiveFilter === "Toutes" ||
          sub.trim().toLowerCase() === effectiveFilter.trim().toLowerCase();

        const nowTs = Date.now();
        const cardsForCarousel: Array<{
          key: string;
          data: CourseCardData;
          zone: LearningZoneId;
        }> = (
          learningTab === "flashcards"
            ? flashcardDecks
                .filter((deck) => matchesSubject(deck.subject))
                .map((deck) => {
                  const mastered = deck.cards.filter((c) =>
                    isCardMastered(c)
                  ).length;
                  const due = deck.cards.filter((c) =>
                    isCardDue(c, nowTs)
                  ).length;
                  const pct =
                    deck.cards.length > 0
                      ? Math.round((mastered / deck.cards.length) * 100)
                      : 0;
                  const matched = findMatchingSubjectColor(
                    deck.subject,
                    subjectFolders
                  );
                  return {
                    key: deck.id,
                    zone: "flashcards" as const,
                    data: {
                      id: deck.id,
                      colorClass:
                        deck.colorClass ||
                        resolveCardColorClassFromSubjects(
                          deck.subject,
                          subjectFolders
                        ),
                      customAccentHex: !deck.hasCustomColor
                        ? matched?.palette.b1 ?? getSubjectColor(deck.subject).hex
                        : undefined,
                      date: formatShortDate(deck.updatedAt ?? deck.createdAt),
                      title:
                        deck.title ||
                        `${deck.subject}${deck.chapter ? ` · ${deck.chapter}` : ""}`,
                      description: deck.subject,
                      typesSummary: "Recto / Verso",
                      cardCountLabel: `${deck.cards.length} carte${deck.cards.length > 1 ? "s" : ""}`,
                      difficultyLabel: deck.difficulty ?? "Intermédiaire",
                      chapterLabel: deck.chapter,
                      progressPercent: `${pct}%`,
                      progressValue: due > 0 ? `${due} à revoir` : `${pct}%`,
                      actionLabel: "S'entraîner",
                    },
                  };
                })
            : learningTab === "fiches"
              ? revisionSheets
                  .filter((sheet) => matchesSubject(sheet.subject))
                  .map((sheet) => {
                    const matched = findMatchingSubjectColor(
                      sheet.subject,
                      subjectFolders
                    );
                    const densityPct = Math.min(
                      100,
                      Math.max(
                        20,
                        sheet.sections.length * 20 +
                          sheet.keyFormulas.length * 10 +
                          sheet.traps.length * 10
                      )
                    );
                    return {
                      key: sheet.id,
                      zone: "fiches" as const,
                      data: {
                        id: sheet.id,
                        colorClass: resolveCardColorClassFromSubjects(
                          sheet.subject,
                          subjectFolders
                        ),
                        customAccentHex:
                          matched?.palette.b1 ?? getSubjectColor(sheet.subject).hex,
                        date: formatShortDate(sheet.updatedAt ?? sheet.createdAt),
                        title: sheet.title,
                        description: sheet.summary || sheet.subject,
                        precisionsHeading: "Précisions de la fiche",
                        countMetaLabel: "Contenu",
                        difficultyMetaLabel: "Niveau",
                        formatsMetaLabel: "Éléments inclus",
                        cardCountLabel: `${sheet.sections.length} partie${sheet.sections.length > 1 ? "s" : ""}`,
                        difficultyLabel: sheet.level || "Terminale",
                        chapterLabel: sheet.chapter,
                        typesSummary: `${sheet.keyFormulas.length} formule(s) · ${sheet.traps.length} piège(s)`,
                        progressLabel: "Structure",
                        progressPercent: `${densityPct}%`,
                        progressValue: `${sheet.sections.length} partie${sheet.sections.length > 1 ? "s" : ""}`,
                        actionLabel: "Lire la fiche",
                      },
                    };
                  })
              : quizzes
                  .filter((quiz) => matchesSubject(quiz.subject))
                  .map((quiz) => {
                    const matched = findMatchingSubjectColor(
                      quiz.subject,
                      subjectFolders
                    );
                    const bestPct = quiz.bestScorePercent ?? 0;
                    return {
                      key: quiz.id,
                      zone: "quiz" as const,
                      data: {
                        id: quiz.id,
                        colorClass: resolveCardColorClassFromSubjects(
                          quiz.subject,
                          subjectFolders
                        ),
                        customAccentHex: matched?.palette.b1,
                        date: formatShortDate(quiz.updatedAt ?? quiz.createdAt),
                        title: quiz.title,
                        description: quiz.chapter || quiz.subject,
                        precisionsHeading: "Précisions du quiz",
                        countMetaLabel: "Questions",
                        difficultyMetaLabel: "Niveau",
                        formatsMetaLabel: "Durée",
                        cardCountLabel: `${quiz.questions.length} question${quiz.questions.length > 1 ? "s" : ""}`,
                        difficultyLabel: quiz.difficulty,
                        chapterLabel: quiz.chapter,
                        typesSummary: `${quiz.questions.length} q. · ~${quiz.durationMinutes} min`,
                        progressLabel: "Meilleur score",
                        progressPercent: `${bestPct}%`,
                        progressValue:
                          typeof quiz.bestScorePercent === "number"
                            ? `${quiz.bestScorePercent}%`
                            : "À tenter",
                        actionLabel: "Lancer le quiz",
                        isValidated: bestPct >= 80,
                      },
                    };
                  })
        );

        const tabItems: Array<{
          id: LearningZoneId;
          label: string;
          icon: React.ComponentType<{ className?: string }>;
        }> = [
          { id: "flashcards", label: "Flashcards", icon: GraduationCap },
          { id: "fiches", label: "Fiches", icon: FileText },
          { id: "quiz", label: "Quizz", icon: HelpCircle },
        ];

        const useCompactCards = true;
        const cardRawW = 260;
        const cardRawH = isLarge ? 204 : 192;
        const visibleCardCount = isWide || isLarge ? 2 : 1;
        const learningPages: Array<typeof cardsForCarousel> = [];
        for (let i = 0; i < cardsForCarousel.length; i += visibleCardCount) {
          learningPages.push(
            cardsForCarousel.slice(i, i + visibleCardCount)
          );
        }

        const shortenSubject = (name: string) => {
          const low = name.toLowerCase();
          if (low.includes("math")) return "Maths";
          if (low.includes("phys")) return "Physique";
          if (low.includes("svt") || low.includes("bio")) return "SVT";
          if (low.includes("philo")) return "Philo";
          if (low.includes("hist")) return "Histoire";
          if (low.includes("litt") || low.includes("fran")) return "Français";
          if (low.includes("lang")) return "Langues";
          return name.split(/[\s&/·-]/)[0];
        };

        const activeSubjectColor =
          effectiveFilter === "Toutes"
            ? undefined
            : findMatchingSubjectColor(effectiveFilter, subjectFolders)?.palette
                .b1 ?? actionColors.accentHex;

        return (
          <section className="@container flex h-full min-h-0 flex-col justify-between gap-2 overflow-hidden p-3 pb-3.5 @[420px]:p-3.5 @[420px]:pb-4">
            {/* Compact single-row header: Tabs + Compact Subject Dropdown + Tout voir */}
            <header className="relative z-20 flex shrink-0 items-center justify-between gap-1.5">
              <div
                data-no-drag="true"
                className="flex min-w-0 shrink-0 items-center gap-0.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-0.5"
              >
                {tabItems.map((tab) => {
                  const Icon = tab.icon;
                  const active = learningTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setLearningTab(tab.id);
                        setLearningSubjectFilter("Toutes");
                        setLearningSubjectMenuOpen(false);
                      }}
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[10.5px] font-semibold whitespace-nowrap transition-colors ${
                        active
                          ? "bg-[var(--foreground)] text-[var(--background)] shadow-xs"
                          : "text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                      }`}
                    >
                      <Icon className="size-3 shrink-0" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {/* Compact Subject Selector Dropdown */}
                <div
                  data-no-drag="true"
                  className="relative"
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    aria-haspopup="listbox"
                    aria-expanded={learningSubjectMenuOpen}
                    onClick={() =>
                      setLearningSubjectMenuOpen((prev) => !prev)
                    }
                    style={
                      activeSubjectColor
                        ? {
                            borderColor: `${activeSubjectColor}55`,
                            color: activeSubjectColor,
                          }
                        : undefined
                    }
                    className="inline-flex h-7 max-w-[108px] cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2 text-[10.5px] font-medium whitespace-nowrap text-[var(--foreground)] transition-colors hover:border-[var(--border-strong)]"
                  >
                    <span
                      className="size-1.5 shrink-0 rounded-full"
                      style={{
                        backgroundColor:
                          activeSubjectColor ?? "var(--foreground-muted)",
                      }}
                    />
                    <span className="truncate">
                      {effectiveFilter === "Toutes"
                        ? "Matière"
                        : shortenSubject(effectiveFilter)}
                    </span>
                    <ChevronDown
                      className={`size-3 shrink-0 opacity-70 transition-transform ${
                        learningSubjectMenuOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {learningSubjectMenuOpen && (
                    <div
                      role="listbox"
                      aria-label="Filtrer par matière"
                      className="no-scrollbar absolute top-8 right-0 z-40 max-h-48 w-40 overflow-y-auto rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] p-1 shadow-xl"
                    >
                      <button
                        type="button"
                        role="option"
                        aria-selected={effectiveFilter === "Toutes"}
                        onClick={() => {
                          setLearningSubjectFilter("Toutes");
                          setLearningSubjectMenuOpen(false);
                        }}
                        className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] font-medium transition-colors ${
                          effectiveFilter === "Toutes"
                            ? "bg-[var(--surface-elevated)] text-[var(--foreground)]"
                            : "text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
                        }`}
                      >
                        <span className="flex items-center gap-2 truncate">
                          <span className="size-1.5 shrink-0 rounded-full bg-[var(--foreground-muted)]" />
                          Toutes
                        </span>
                        {effectiveFilter === "Toutes" && (
                          <Check className="size-3 shrink-0" />
                        )}
                      </button>
                      {subjectChipNames.map((subName) => {
                        const active =
                          effectiveFilter.toLowerCase() ===
                          subName.toLowerCase();
                        const matched = findMatchingSubjectColor(
                          subName,
                          subjectFolders
                        );
                        const dotColor =
                          matched?.palette.b1 ?? actionColors.accentHex;
                        return (
                          <button
                            key={subName}
                            type="button"
                            role="option"
                            aria-selected={active}
                            onClick={() => {
                              setLearningSubjectFilter(subName);
                              setLearningSubjectMenuOpen(false);
                            }}
                            className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] font-medium transition-colors ${
                              active
                                ? "bg-[var(--surface-elevated)] text-[var(--foreground)]"
                                : "text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <span
                                className="size-1.5 shrink-0 rounded-full"
                                style={{ backgroundColor: dotColor }}
                              />
                              <span className="truncate">
                                {shortenSubject(subName)}
                              </span>
                            </span>
                            {active && <Check className="size-3 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  data-no-drag="true"
                  onClick={() => onOpenLearningZone(learningTab)}
                  aria-label="Tout voir"
                  title="Tout voir"
                  className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--foreground-muted)] transition-colors hover:bg-[var(--surface-elevated)] hover:text-[var(--foreground)]"
                >
                  <ArrowUpRight className="size-3.5" />
                </button>
              </div>
            </header>

            {/* Discrete Paged Carousel reusing real CourseDesignCard components (strictly 2 cards per wide page, zero clipping) */}
            {cardsForCarousel.length === 0 ? (
              <div className="flex min-h-0 flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] px-3 text-center">
                <p className="text-[11.5px] text-[var(--foreground-muted)]">
                  Aucun contenu{" "}
                  {learningTab === "flashcards"
                    ? "flashcard"
                    : learningTab === "fiches"
                      ? "fiche"
                      : "quiz"}{" "}
                  pour cette matière.
                </p>
                <button
                  type="button"
                  data-no-drag="true"
                  onClick={() => onOpenLearningZone(learningTab)}
                  className="mt-1.5 cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--foreground)] hover:bg-[var(--surface-elevated)]"
                >
                  Ouvrir{" "}
                  {learningTab === "flashcards"
                    ? "Flashcards"
                    : learningTab === "fiches"
                      ? "Fiches"
                      : "Quizz"}
                </button>
              </div>
            ) : (
              <div className="flex min-h-0 w-full min-w-0 flex-1 items-center justify-center">
                <PagedCarousel
                  pageCount={learningPages.length}
                  resetKey={`learn-${learningTab}-${effectiveFilter}-${size}-${cardsForCarousel.length}`}
                  ariaLabel="Espace d'apprentissage"
                  minHeight={104}
                  renderPage={(pageIdx, viewport) => {
                    const page = learningPages[pageIdx] ?? [];
                    const colGap = visibleCardCount === 2 ? 10 : 0;
                    const slotW =
                      (viewport.width - colGap * (visibleCardCount - 1)) /
                      visibleCardCount;
                    const maxScaleW = Math.max(0.32, (slotW - 4) / cardRawW);
                    const maxScaleH = Math.max(
                      0.32,
                      (viewport.height - 6) / cardRawH
                    );
                    const capScale = isLarge ? 0.92 : isTall ? 0.86 : 0.84;
                    const cardScale = Math.min(maxScaleW, maxScaleH, capScale);
                    const cardBoxW = Math.ceil(cardRawW * cardScale);
                    const cardBoxH = Math.ceil(cardRawH * cardScale);

                    return (
                      <div
                        className={`grid h-full w-full min-w-0 items-center justify-items-center ${
                          visibleCardCount === 2
                            ? "grid-cols-2 gap-2.5"
                            : "grid-cols-1"
                        }`}
                      >
                        {page.map((entry) => (
                          <div
                            key={entry.key}
                            className="relative shrink-0 overflow-visible"
                            style={{
                              width: cardBoxW,
                              height: cardBoxH,
                            }}
                          >
                            <div
                              className="origin-top-left"
                              style={{
                                width: cardRawW,
                                height: cardRawH,
                                transform: `scale(${cardScale})`,
                              }}
                            >
                              <CourseDesignCard
                                compact={useCompactCards}
                                themeMode={themeMode}
                                themePalette={themePalette}
                                data={entry.data}
                                onCardClick={() =>
                                  onOpenLearningZone(entry.zone)
                                }
                                onStartTraining={() =>
                                  onOpenLearningZone(entry.zone)
                                }
                              />
                            </div>
                          </div>
                        ))}
                        {Array.from({
                          length: Math.max(0, visibleCardCount - page.length),
                        }).map((_, emptyIdx) => (
                          <div
                            key={`learn-empty-${pageIdx}-${emptyIdx}`}
                            aria-hidden="true"
                            style={{ width: cardBoxW, height: cardBoxH }}
                          />
                        ))}
                      </div>
                    );
                  }}
                />
              </div>
            )}
          </section>
        );
      }

      case "analytics": {
        const {
          weekTotalMinutes,
          weekMinutes,
          streakDays,
          completionRate,
        } = summary.analytics;
        const maxWeek = Math.max(30, ...weekMinutes);
        const dayNames = ["L", "M", "M", "J", "V", "S", "D"];
        return (
          <section className="@container flex h-full flex-col justify-between gap-2 p-4 pb-7 @[240px]:p-5 @[240px]:pb-7">
            <header className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <BarChart3 className="size-4 shrink-0 text-[var(--foreground-muted)]" />
                <h2 className="truncate text-[13px] font-semibold text-[var(--foreground)]">
                  Progrès
                </h2>
              </div>
            </header>

            <div className="flex min-h-0 flex-1 flex-col justify-between">
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[24px] font-semibold leading-none tracking-tight text-[var(--foreground)] tabular-nums">
                    {weekTotalMinutes}
                    <span className="ml-1 text-[12px] font-normal text-[var(--foreground-muted)]">
                      min / 7j
                    </span>
                  </span>
                </div>

                {isTall && (
                  <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px]">
                    <div className="rounded-lg bg-[var(--surface-subtle)] px-2 py-1.5">
                      <span className="block text-[10px] text-[var(--foreground-faint)]">
                        Régularité
                      </span>
                      <span className="font-semibold text-[var(--foreground)] tabular-nums">
                        {streakDays} j de suite
                      </span>
                    </div>
                    <div className="rounded-lg bg-[var(--surface-subtle)] px-2 py-1.5">
                      <span className="block text-[10px] text-[var(--foreground-faint)]">
                        Tâches faites
                      </span>
                      <span className="font-semibold text-[var(--foreground)] tabular-nums">
                        {completionRate}%
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div
                aria-label="Activité des 7 derniers jours"
                className={`mt-2 flex items-end gap-1.5 ${
                  isTall ? "h-20" : "h-8"
                }`}
              >
                {weekMinutes.map((mins, idx) => {
                  const pct = Math.max(12, Math.round((mins / maxWeek) * 100));
                  const isTodayBar = idx === weekMinutes.length - 1;
                  return (
                    <div
                      key={idx}
                      className="flex h-full flex-1 flex-col items-center justify-end gap-1"
                    >
                      <span
                        title={`${mins} min`}
                        className="w-full rounded-sm transition-[height] duration-300"
                        style={{
                          height: `${pct}%`,
                          backgroundColor: isTodayBar
                            ? actionColors.accentHex
                            : isMono
                              ? "rgba(128,128,140,0.28)"
                              : `rgba(${actionColors.edgeCss}, 0.25)`,
                        }}
                      />
                      {isTall && (
                        <span className="text-[9.5px] font-medium text-[var(--foreground-faint)]">
                          {dayNames[idx] ?? ""}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-end pt-0.5">
              <button
                type="button"
                onClick={() => onNavigate("analytics")}
                className="inline-flex whitespace-nowrap shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-medium text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
              >
                Détails
                <ArrowUpRight className="size-3" />
              </button>
            </div>
          </section>
        );
      }

      default:
        return null;
    }
  };

  return (
    <div className="no-scrollbar flex h-full w-full flex-1 flex-col overflow-y-auto px-4 pt-16 pb-12 sm:px-8 sm:pt-8">
      <div className="mx-auto w-full max-w-6xl space-y-5">
        {/* Clean Dashboard Header with Date & Always-Accessible Widget Bank */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm font-medium text-[var(--foreground)]">
            {todayFormatted}
          </div>

          <button
            type="button"
            onClick={() => setBankOpen(true)}
            className="inline-flex whitespace-nowrap shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-3.5 py-1.5 text-[12.5px] font-semibold text-[var(--foreground)] transition-colors hover:brightness-105"
          >
            <LayoutGrid className="size-3.5" />
            Banque de widgets
          </button>
        </div>

        {/* Draggable & Resizable Widget Grid (Always Visible) */}
        <DraggableWidgetGrid
          key={gridResetVersion}
          items={widgetItems}
          onChange={handleWidgetsChange}
          onRemoveItem={requestRemoveWidget}
          renderItem={renderWidget}
          editable
          maxColumns={4}
          cellSize={228}
          gap={14}
          radius={22}
          accentBorderColor={
            isMono
              ? themeMode === "light"
                ? "rgba(18, 20, 26, 0.14)"
                : "rgba(255, 255, 255, 0.14)"
              : `rgba(${actionColors.edgeCss}, ${
                  themeMode === "light" ? "0.34" : "0.30"
                })`
          }
        />
      </div>

      {/* Enlarged Widget Bank Coverflow Modal */}
      <AnimatePresence>
        {bankOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setBankOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm sm:p-6"
          >
            <motion.aside
              initial={{ y: 24, opacity: 0, scale: 0.98 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 24, opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              style={{
                backgroundColor: themeMode === "light" ? "#ffffff" : "#000000",
              }}
              className={`relative flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-[28px] border text-[var(--foreground)] shadow-2xl ${
                themeMode === "light"
                  ? "border-[var(--border-strong)]"
                  : "border-white/15"
              }`}
            >
              {/* Compact Single-Row Widget Bank Navbar */}
              <div
                className={`shrink-0 border-b px-5 py-4 sm:px-7 ${
                  themeMode === "light"
                    ? "border-[var(--border-subtle)] bg-white"
                    : "border-white/12 bg-black"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="flex size-9 shrink-0 items-center justify-center rounded-xl"
                      style={{
                        backgroundColor: `rgba(${actionColors.edgeCss}, 0.16)`,
                        color: actionColors.accentHex,
                      }}
                    >
                      <LayoutGrid className="size-4.5" />
                    </span>
                    <h2 className="text-[18px] font-semibold tracking-tight whitespace-nowrap sm:text-[20px]">
                      Banque de widgets
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: "all", label: "Tous" },
                        { id: "productivite", label: "Productivité" },
                        { id: "cours", label: "Cours & Fiches" },
                        { id: "suivi", label: "Suivi & XP" },
                        { id: "ia", label: "IA" },
                      ] as const
                    ).map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setBankCategory(cat.id)}
                        className={`cursor-pointer rounded-xl px-3 py-1.5 text-[12px] font-medium whitespace-nowrap transition-colors ${
                          bankCategory === cat.id
                            ? "bg-[var(--foreground)] text-[var(--background)]"
                            : themeMode === "light"
                              ? "bg-[var(--surface-subtle)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                              : "border border-white/15 bg-black text-white/75 hover:border-white/35 hover:text-white"
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                    {isCustomLayout && (
                      <button
                        type="button"
                        onClick={handleResetLayout}
                        title="Réinitialiser la disposition des widgets"
                        className={`ml-1 inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 text-[12px] font-medium whitespace-nowrap transition-colors ${
                          themeMode === "light"
                            ? "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--foreground-muted)] hover:border-[var(--border-strong)] hover:text-[var(--foreground)]"
                            : "border-white/20 bg-black text-white/80 hover:border-white/40 hover:text-white"
                        }`}
                      >
                        <RotateCcw className="size-3.5" />
                        Réinitialiser
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setBankOpen(false)}
                      aria-label="Fermer la banque de widgets"
                      title="Fermer"
                      className={`ml-1 flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border transition-colors ${
                        themeMode === "light"
                          ? "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                          : "border-white/20 bg-black text-white/80 hover:border-white/45 hover:text-white"
                      }`}
                    >
                      <X className="size-4.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Coverflow Carousel Body with Live Size-Reactive Widget Previews (No-scroll) */}
              <div className="flex flex-1 flex-col justify-center overflow-hidden px-4 py-4 sm:px-7">
                {filteredCatalog.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-[var(--border-subtle)] py-12 text-center">
                    <p className="text-sm font-medium text-[var(--foreground)]">
                      Aucun widget dans cette catégorie.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setBankSearch("");
                        setBankCategory("all");
                      }}
                      className="mt-3 cursor-pointer rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium hover:bg-[var(--surface-subtle)]"
                    >
                      Afficher tous les widgets
                    </button>
                  </div>
                ) : (
                  (() => {
                    const categoryLabels: Record<
                      WidgetCatalogEntry["category"],
                      string
                    > = {
                      productivite: "Productivité",
                      cours: "Cours & Fiches",
                      suivi: "Suivi & XP",
                      ia: "IA",
                    };
                    const previewDims: Record<
                      WidgetSize,
                      { width: number; height: number; scale: number }
                    > = {
                      sm: { width: 240, height: 220, scale: 0.84 },
                      wide: { width: 420, height: 220, scale: 0.68 },
                      tall: { width: 250, height: 390, scale: 0.56 },
                      lg: { width: 420, height: 360, scale: 0.58 },
                    };

                    const slides: CoverflowSlide[] = filteredCatalog.map(
                      (entry) => {
                        const currentItem = widgetItems.find(
                          (w) => w.id === entry.id
                        );
                        const effectiveSize: WidgetSize =
                          currentItem?.size ??
                          pendingBankSizes[entry.id] ??
                          entry.defaultSize;
                        const dim = previewDims[effectiveSize];
                        const previewItem: WidgetItem = {
                          id: entry.id,
                          size: effectiveSize,
                          label: entry.label,
                        };

                        return {
                          id: entry.id,
                          alt: `Aperçu du widget ${entry.label}`,
                          title: entry.label,
                          subtitle: categoryLabels[entry.category],
                          preview: (
                            <div
                              data-no-drag="true"
                              className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-[var(--surface-subtle)] p-2.5"
                            >
                              <div
                                className="pointer-events-none flex items-center justify-center overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] shadow-md transition-all duration-300"
                                style={{
                                  width: Math.round(dim.width * dim.scale),
                                  height: Math.round(dim.height * dim.scale),
                                }}
                              >
                                <div
                                  className="shrink-0 overflow-hidden"
                                  style={{
                                    width: dim.width,
                                    height: dim.height,
                                    transform: `scale(${dim.scale})`,
                                    transformOrigin: "center center",
                                  }}
                                >
                                  {renderWidget(previewItem, effectiveSize)}
                                </div>
                              </div>
                              <span
                                className="absolute right-2.5 bottom-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--foreground-muted)]"
                              >
                                {effectiveSize === "sm"
                                  ? "1×1"
                                  : effectiveSize === "wide"
                                    ? "2×1"
                                    : effectiveSize === "tall"
                                      ? "1×2"
                                      : "2×2"}
                              </span>
                            </div>
                          ),
                        };
                      }
                    );

                    return (
                      <CoverflowCarousel
                        slides={slides}
                        label="Carrousel de la banque de widgets"
                        cardWidth="clamp(250px, 34vw, 330px)"
                        cardHeight="244px"
                        rotate={38}
                        depth={0.55}
                        fade={0.14}
                        showCaption
                        showNavigation
                        showPagination
                        renderActiveControls={(slide) => {
                          const entry = filteredCatalog.find(
                            (e) => e.id === slide.id
                          );
                          if (!entry) return null;
                          const active = activeWidgetIds.has(entry.id);
                          const currentItem = widgetItems.find(
                            (w) => w.id === entry.id
                          );
                          const selectedSize: WidgetSize =
                            currentItem?.size ??
                            pendingBankSizes[entry.id] ??
                            entry.defaultSize;
                          return (
                            <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
                              <button
                                type="button"
                                onClick={() => handleAddWidgetFromBank(entry)}
                                disabled={active && widgetItems.length <= 1}
                                className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-[12.5px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                                  active
                                    ? "border border-[var(--border-strong)] bg-[var(--surface-elevated)] text-[var(--foreground)] hover:border-rose-500/50 hover:text-rose-500"
                                    : ""
                                }`}
                                style={
                                  !active
                                    ? {
                                        backgroundColor: actionColors.buttonBg,
                                        color: actionColors.buttonText,
                                      }
                                    : undefined
                                }
                              >
                                {active ? (
                                  <>
                                    <Check className="size-4" />
                                    Retirer du tableau
                                  </>
                                ) : (
                                  <>
                                    <Plus className="size-4" />
                                    Ajouter au tableau
                                  </>
                                )}
                              </button>

                              <div className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-1">
                                {(
                                  [
                                    { size: "sm", label: "1×1" },
                                    { size: "wide", label: "2×1" },
                                    { size: "tall", label: "1×2" },
                                    { size: "lg", label: "2×2" },
                                  ] as const
                                ).map((opt) => {
                                  const isSelected = selectedSize === opt.size;
                                  const isDisallowed =
                                    entry.id === "learning" &&
                                    (opt.size === "sm" || opt.size === "tall");
                                  return (
                                    <button
                                      key={opt.size}
                                      type="button"
                                      disabled={isDisallowed}
                                      onClick={() =>
                                        handleResizeWidgetInBank(
                                          entry.id,
                                          opt.size
                                        )
                                      }
                                      title={
                                        isDisallowed
                                          ? "Taille minimale : 2×1"
                                          : `Taille ${opt.label}`
                                      }
                                      className={`rounded-lg px-2.5 py-1.5 font-mono text-[11.5px] font-semibold transition-colors ${
                                        isDisallowed
                                          ? "cursor-not-allowed text-[var(--foreground-faint)] opacity-35"
                                          : isSelected
                                            ? "cursor-pointer bg-[var(--foreground)] text-[var(--background)]"
                                            : "cursor-pointer text-[var(--foreground-muted)] hover:bg-[var(--surface-elevated)] hover:text-[var(--foreground)]"
                                      }`}
                                    >
                                      {opt.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        }}
                      />
                    );
                  })()
                )}
              </div>

            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Asymmetric Confirmation Overlay for Individual Widget Deletion */}
      <AnimatePresence>
        {pendingDeleteWidget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPendingDeleteWidget(null)}
            className="fixed inset-0 z-[260] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              style={{
                backgroundColor: themeMode === "light" ? "#ffffff" : "#16161c",
              }}
              className="w-full max-w-sm rounded-3xl border border-[var(--border-strong)] p-6 text-center shadow-2xl"
            >
              <h3 className="text-[16px] font-semibold text-[var(--foreground)]">
                Es-tu sûr de vouloir supprimer ce widget ?
              </h3>
              <p className="mt-1.5 text-[12.5px] text-[var(--foreground-muted)]">
                « {pendingDeleteWidget.label} » sera retiré de ton tableau de
                bord.
              </p>
              <div className="mt-5 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    confirmRemoveWidget(pendingDeleteWidget.id);
                    setPendingDeleteWidget(null);
                  }}
                  className="cursor-pointer rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-[12px] font-medium text-rose-500 transition-colors hover:bg-rose-500/20"
                >
                  Oui
                </button>
                <button
                  type="button"
                  autoFocus
                  onClick={() => setPendingDeleteWidget(null)}
                  className="cursor-pointer rounded-2xl bg-[var(--foreground)] px-8 py-3 text-[14.5px] font-semibold text-[var(--background)] shadow-md transition-opacity hover:opacity-90"
                >
                  Non
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default OverviewWidgetsDashboard;
