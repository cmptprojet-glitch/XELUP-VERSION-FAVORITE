"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { apiFetch } from "../lib/requestGuard";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Download,
  Eye,
  Globe2,
  HelpCircle,
  Layers,
  Lightbulb,
  Loader2,
  Play,
  Plus,
  Presentation,
  RotateCcw,
  Sigma,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { type SidebarThemePalette } from "../types/sidebarTheme";
import { type ColorThemeMode } from "../types/themeMode";
import {
  loadSubjects,
  type CourseFile,
  type SubjectChapter,
  type SubjectFolder,
} from "./SubjectsManager";
import { ScientificMarkdown } from "./ScientificMarkdown";
import { CourseDesignCard } from "./ui/course-design-cards";
import { ExpandingSearch, type ExpandingSearchItem } from "./ui/expanding-search";
import { ExpandOnHoverButton } from "./ui/ExpandOnHoverButton";
import { MathFormulaModal } from "./ui/MathFormulaModal";
import { StudioInfoButton } from "./ui/StudioInfoButton";
import { MarqueeText } from "./ui/marquee-text";
import { CollapsibleRailToc, type RailTocItem } from "./RailToc";
import { enqueueOfflineAction, isCurrentlyOffline } from "../lib/offlineSyncQueue";
import { getSubjectColor } from "../lib/subjectColors";
import {
  computeCardSchedule,
  findMatchingSubjectColor,
  inferCourseCardColor,
  isCardDue,
  isCardMastered,
  loadFlashcardDecks,
  loadFlashcardReviews,
  normalizeFlashcardItem,
  paletteHexToCardColorClass,
  previewCardIntervalLabel,
  PUBLIC_COMMUNITY_DECKS,
  recordFlashcardReview,
  saveFlashcardDecks,
  type CourseCardColorClass,
  type FlashcardAlgorithm,
  type FlashcardDeck,
  type FlashcardDifficulty,
  type FlashcardItem,
  type FlashcardReviewLog,
  type Sm2Rating,
} from "../types/flashcards";
import {
  ALL_LEARNING_EXERCISE_TYPES,
  estimateQuizDurationMinutes,
  loadQuizzes,
  normalizeExerciseType,
  saveQuizzes,
  type QuizDeck,
  type QuizQuestionItem,
} from "../types/learningSpace";
import { DocumentDownloadModal } from "./DocumentDownloadModal";
import { type FormatFileProps } from "./ui/file-card-collections";
import {
  inferSmartFormatsForDocument,
  sanitizeFileName,
  type ExportableDocument,
} from "../lib/documentExport";
import {
  dispatchOpenInTableau,
  useAcademicPreferences,
  useAutoSanctuary,
} from "../lib/pedagogicalEngine";

export interface FlashcardsGenerationRequest {
  id: number;
  subjectName: string;
  chapterTitle?: string;
  sourceText: string;
}

export interface FlashcardsStudioProps {
  themePalette?: SidebarThemePalette;
  themeMode?: ColorThemeMode;
  initialGenerationRequest?: FlashcardsGenerationRequest | null;
  onConsumeGenerationRequest?: () => void;
  onRequestAiFlashcards?: (preset?: {
    subjectName?: string;
    chapterTitle?: string;
    sourceText?: string;
  }) => void;
  onOpenSubjectCourse?: (target: {
    subjectName: string;
    chapterTitle?: string;
    courseTitle?: string;
  }) => void;
  onOpenQuiz?: (quiz: QuizDeck) => void;
  onAwardXp?: (amount: number) => void;
  onDecksCountChange?: (decksCount: number, dueCount: number) => void;
  hideOuterHeader?: boolean;
  zoneSwitcher?: React.ReactNode;
}

const SUBJECT_SUGGESTIONS = [
  "Mathématiques",
  "Physique-Chimie",
  "SVT & Biologie",
  "Philosophie",
  "Littérature & Français",
  "Histoire-Géographie",
  "Langues vivantes",
];

const DIFFICULTY_OPTIONS: FlashcardDifficulty[] = [
  "Fondamental",
  "Intermédiaire",
  "Avancé",
  "Élite",
];

const COLOR_THEME_OPTIONS: Array<{
  id: CourseCardColorClass;
  label: string;
  swatch: string;
}> = [
  { id: "blue", label: "Azur", swatch: "#38bdf8" },
  { id: "purple", label: "Violet", swatch: "#8b5cf6" },
  { id: "green", label: "Émeraude", swatch: "#2fb48c" },
  { id: "orange", label: "Ambre", swatch: "#f59e0b" },
  { id: "red", label: "Corail", swatch: "#fb7185" },
  { id: "yellow", label: "Or", swatch: "#eab308" },
  { id: "cyan", label: "Cyan", swatch: "#22d3ee" },
];

function MathMarkdown({ text }: { text: string }) {
  return (
    <ScientificMarkdown
      content={text}
      compact
      className="text-sm leading-relaxed text-[var(--foreground)]"
    />
  );
}

function formatQaFront(text: string): string {
  return text.replace(/\{\{([^}]+)\}\}/g, "$1");
}

function formatDeckDate(ts: number): string {
  try {
    return new Date(ts).toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "short",
    });
  } catch {
    return "Récent";
  }
}

function toSubjectAnchorId(subject: string): string {
  return `fc-subject-${subject
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")}`;
}

const COLOR_CLASS_HEX: Record<
  CourseCardColorClass,
  { dark: string; light: string }
> = {
  blue: { dark: "#38bdf8", light: "#0284c7" },
  purple: { dark: "#a78bfa", light: "#7c3aed" },
  orange: { dark: "#f59e0b", light: "#b45309" },
  green: { dark: "#2fb48c", light: "#059669" },
  red: { dark: "#fb7185", light: "#e11d48" },
  yellow: { dark: "#eab308", light: "#a16207" },
  cyan: { dark: "#22d3ee", light: "#0e7490" },
};

function resolveDeckCardColorClass(
  deck: Pick<FlashcardDeck, "subject" | "colorClass" | "hasCustomColor">,
  storedSubjects: ReturnType<typeof loadSubjects>
): CourseCardColorClass {
  if (deck.hasCustomColor && deck.colorClass) {
    return deck.colorClass;
  }
  const norm = deck.subject.trim().toLowerCase();
  const matched = storedSubjects.find(
    (s) =>
      s.name.toLowerCase() === norm ||
      s.name.toLowerCase().includes(norm) ||
      norm.includes(s.name.toLowerCase())
  );
  if (matched) {
    return paletteHexToCardColorClass(matched.palette.b1);
  }
  return inferCourseCardColor(deck.subject);
}

function resolveSubjectColor(
  subject: string,
  isLight: boolean,
  storedSubjects: ReturnType<typeof loadSubjects>,
  deckColorClass?: CourseCardColorClass
): string {
  const norm = subject.trim().toLowerCase();
  const matched = storedSubjects.find(
    (s) =>
      s.name.toLowerCase() === norm ||
      s.name.toLowerCase().includes(norm) ||
      norm.includes(s.name.toLowerCase())
  );
  if (matched) {
    return isLight ? matched.palette.b2 : matched.palette.b1;
  }
  if (norm.includes("phys") || norm.includes("chim"))
    return isLight ? "#6d28d9" : "#8b5cf6";
  if (norm.includes("philo")) return isLight ? "#b45309" : "#f59e0b";
  if (norm.includes("litt") || norm.includes("fran"))
    return isLight ? "#be123c" : "#fb7185";
  if (norm.includes("hist") || norm.includes("géo"))
    return isLight ? "#a16207" : "#eab308";
  if (norm.includes("lang") || norm.includes("angl"))
    return isLight ? "#0e7490" : "#22d3ee";
  const cls = deckColorClass ?? inferCourseCardColor(subject);
  return isLight ? COLOR_CLASS_HEX[cls].light : COLOR_CLASS_HEX[cls].dark;
}

interface ResolvedDeckCourseEntry {
  subject: SubjectFolder;
  chapter: SubjectChapter;
  file: CourseFile;
  score: number;
}

interface ResolvedDeckLessonInfo {
  hasDirectSupport: boolean;
  linkedCourses: ResolvedDeckCourseEntry[];
  suggestedCourses: ResolvedDeckCourseEntry[];
  excerpt?: string;
  subjectName: string;
  chapterTitle?: string;
}

function resolveDeckLessonInfo(
  deck: FlashcardDeck,
  subjects: SubjectFolder[]
): ResolvedDeckLessonInfo {
  const src = deck.sourceLesson;
  const subTarget = (src?.subjectName || deck.subject || "").trim().toLowerCase();
  const chapTarget = (src?.chapterTitle || deck.chapter || "").trim().toLowerCase();
  const linkedIds = new Set<string>(
    [...(src?.courseIds ?? []), ...(src?.courseId ? [src.courseId] : [])].filter(
      Boolean
    )
  );

  const deckText = [
    deck.title ?? "",
    deck.subject,
    deck.chapter ?? "",
    deck.description ?? "",
    ...deck.cards.slice(0, 6).map((c) => `${c.front} ${c.back}`),
  ]
    .join(" ")
    .toLowerCase();
  const deckWords = Array.from(
    new Set(
      deckText
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length >= 4)
    )
  );

  const linkedCourses: ResolvedDeckCourseEntry[] = [];
  const allCandidates: ResolvedDeckCourseEntry[] = [];

  for (const sub of subjects) {
    const subLower = sub.name.toLowerCase();
    const subjectScore =
      subTarget &&
      (subLower === subTarget ||
        subLower.includes(subTarget) ||
        subTarget.includes(subLower))
        ? 40
        : 0;

    for (const ch of sub.chapters) {
      const chLower = ch.title.toLowerCase();
      const chapterMatch =
        Boolean(chapTarget) &&
        (chLower === chapTarget ||
          chLower.includes(chapTarget) ||
          chapTarget.includes(chLower));
      const chapterScore = chapterMatch ? 30 : 0;

      for (const file of ch.files) {
        const isDirectlyLinked =
          linkedIds.has(file.id) ||
          (Boolean(src?.courseTitle) &&
            file.name.toLowerCase() === src!.courseTitle!.toLowerCase()) ||
          (Boolean(src) && !linkedIds.size && chapterMatch && subjectScore > 0);

        const courseText = `${file.name} ${file.summary} ${ch.title}`
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "");
        let kwScore = 0;
        for (const w of deckWords) {
          if (courseText.includes(w)) kwScore += 4;
        }
        const totalScore = subjectScore + chapterScore + Math.min(28, kwScore);
        const entry: ResolvedDeckCourseEntry = {
          subject: sub,
          chapter: ch,
          file,
          score: totalScore,
        };
        if (isDirectlyLinked) {
          linkedCourses.push(entry);
        }
        allCandidates.push(entry);
      }
    }
  }

  // Fallback chapter matching for starter decks when no explicit sourceLesson exists
  if (!src && linkedCourses.length === 0 && chapTarget) {
    for (const cand of allCandidates) {
      const subLower = cand.subject.name.toLowerCase();
      const chLower = cand.chapter.title.toLowerCase();
      const subOk =
        subLower === subTarget ||
        subLower.includes(subTarget) ||
        subTarget.includes(subLower);
      const chOk =
        chLower === chapTarget ||
        chLower.includes(chapTarget) ||
        chapTarget.includes(chLower);
      if (subOk && chOk) {
        linkedCourses.push(cand);
      }
    }
  }

  const linkedSet = new Set(linkedCourses.map((c) => c.file.id));
  const suggestedCourses = allCandidates
    .filter((c) => !linkedSet.has(c.file.id))
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);

  const hasDirectSupport =
    linkedCourses.length > 0 || Boolean(src?.excerpt?.trim());

  return {
    hasDirectSupport,
    linkedCourses,
    suggestedCourses,
    excerpt: src?.excerpt,
    subjectName: src?.subjectName || deck.subject,
    chapterTitle: src?.chapterTitle || deck.chapter,
  };
}

export function FlashcardsStudio({
  themePalette,
  themeMode = "dark",
  initialGenerationRequest,
  onConsumeGenerationRequest,
  onRequestAiFlashcards,
  onOpenSubjectCourse,
  onOpenQuiz,
  onAwardXp,
  onDecksCountChange,
  hideOuterHeader = false,
  zoneSwitcher,
}: FlashcardsStudioProps) {
  const isLight = themeMode === "light";
  const themeHex = themePalette?.hex ?? "#ff8a4c";
  const themeEdgeCss = themePalette
    ? themePalette.edgeRgb.replace(/ /g, ",")
    : "255,138,76";

  const [decks, setDecks] = useState<FlashcardDeck[]>(() => loadFlashcardDecks());
  const [reviews, setReviews] = useState<FlashcardReviewLog[]>(() =>
    loadFlashcardReviews()
  );

  // Library Views & Filters
  const [libraryTab, setLibraryTab] = useState<"personal" | "community">(
    "personal"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [subjectFilter, setSubjectFilter] = useState<string>("Toutes");
  const [dueOnlyFilter] = useState(false);
  const personalScrollRef = useRef<HTMLDivElement>(null);
  const communityScrollRef = useRef<HTMLDivElement>(null);

  // Active Study Session State (3-tier progressive Recto / Verso Q&A)
  const academicPrefs = useAcademicPreferences();
  const [studySession, setStudySession] = useState<{
    deckId: string;
    deckTitle: string;
    subject: string;
    algorithm: FlashcardAlgorithm;
    queue: FlashcardItem[];
    index: number;
    revealed: boolean;
    hintRevealed: boolean;
    deepRevealed: boolean;
    lapsesByCardId: Record<string, number>;
    reviewedCount: number;
    correctCount: number;
    finished: boolean;
  } | null>(null);

  useAutoSanctuary(
    Boolean(studySession && !studySession.finished),
    studySession
      ? {
          id: `flash-${studySession.deckId}`,
          source: "flashcards",
          title: studySession.deckTitle,
          subject: studySession.subject,
          subtitle: "Révision espacée active",
        }
      : null
  );

  const [pendingRating, setPendingRating] = useState<Sm2Rating>("good");
  const [generatingQuizAfterSession, setGeneratingQuizAfterSession] =
    useState(false);
  const [quizLaunchError, setQuizLaunchError] = useState<string | null>(null);

  // Multi-select export mode
  const [exportSelectionMode, setExportSelectionMode] = useState(false);
  const [selectedExportIds, setSelectedExportIds] = useState<Set<string>>(
    () => new Set()
  );

  // Manual Deck / Card Editor Modal (Recto / Verso Q&A)
  const [editingDeck, setEditingDeck] = useState<FlashcardDeck | null>(null);
  const [editorFront, setEditorFront] = useState("");
  const [editorBack, setEditorBack] = useState("");
  const [previewSide, setPreviewSide] = useState<"front" | "back">("front");
  const [mathVocabOpen, setMathVocabOpen] = useState(false);
  const [mathTargetSide, setMathTargetSide] = useState<"front" | "back">("front");
  const editorFrontRef = useRef<HTMLTextAreaElement>(null);
  const editorBackRef = useRef<HTMLTextAreaElement>(null);

  // Toast, Lesson Access & Export Modal
  const [notice, setNotice] = useState<string | null>(null);
  const [lessonModalDeck, setLessonModalDeck] = useState<FlashcardDeck | null>(
    null
  );
  const [exportTarget, setExportTarget] = useState<{
    doc: ExportableDocument;
    formats: FormatFileProps[];
  } | null>(null);

  const toggleExportDeckId = (deckId: string) => {
    setSelectedExportIds((prev) => {
      const next = new Set(prev);
      if (next.has(deckId)) {
        next.delete(deckId);
      } else {
        next.add(deckId);
      }
      return next;
    });
  };

  const openDeckExportModal = (deck: FlashcardDeck) => {
    const title =
      deck.title || `${deck.subject}${deck.chapter ? ` · ${deck.chapter}` : ""}`;
    const rows = deck.cards.map((card, idx) => ({
      Index: idx + 1,
      Type: "Recto / Verso",
      Question: formatQaFront(card.front),
      Réponse: card.back,
    }));
    const markdown = [
      `# ${title}`,
      `**Matière :** ${deck.subject}${deck.chapter ? ` · **Chapitre :** ${deck.chapter}` : ""}`,
      deck.description ? `\n${deck.description}` : "",
      "",
      ...deck.cards.map((c, idx) =>
        [
          `## Carte ${idx + 1}`,
          `**Recto :** ${formatQaFront(c.front)}`,
          `**Verso :** ${c.back}`,
        ].join("\n")
      ),
    ].join("\n\n");

    const doc: ExportableDocument = {
      title,
      subtitle: `${deck.subject} · ${deck.cards.length} carte(s)`,
      category: "Paquet de flashcards",
      content: markdown,
      markdown,
      rows,
      jsonPayload: deck,
      slides: deck.cards.map((c, idx) => ({
        title: `Carte ${idx + 1}`,
        points: [
          `Question : ${formatQaFront(c.front)}`,
          `Réponse : ${c.back}`,
        ],
      })),
    };
    setExportTarget({
      doc,
      formats: inferSmartFormatsForDocument(doc, "flashcards"),
    });
  };

  const openSelectedDecksExportModal = (selectedDecks: FlashcardDeck[]) => {
    if (selectedDecks.length === 0) return;
    if (selectedDecks.length === 1) {
      openDeckExportModal(selectedDecks[0]);
      return;
    }
    const rows = selectedDecks.flatMap((d) =>
      d.cards.map((c, idx) => ({
        Paquet: d.title || d.subject,
        Matière: d.subject,
        Numéro: idx + 1,
        Type: "Recto / Verso",
        Question: formatQaFront(c.front),
        Réponse: c.back,
      }))
    );
    const markdown = selectedDecks
      .map((d) => {
        const header = `# ${d.title || d.subject} (${d.subject})`;
        const body = d.cards
          .map(
            (c, i) =>
              `### ${i + 1}. ${formatQaFront(c.front)}\nRéponse : ${c.back}`
          )
          .join("\n\n");
        return `${header}\n\n${body}`;
      })
      .join("\n\n---\n\n");

    const bundleFiles = selectedDecks.map((d, i) => ({
      name: `${String(i + 1).padStart(2, "0")}_${sanitizeFileName(d.title || d.subject)}.md`,
      content: `# ${d.title || d.subject}\n\n${d.cards
        .map(
          (c, idx) =>
            `## Carte ${idx + 1}\n**Q:** ${formatQaFront(c.front)}\n\n**R:** ${c.back}`
        )
        .join("\n\n")}`,
    }));

    const doc: ExportableDocument = {
      title: `Sélection flashcards (${selectedDecks.length} paquets)`,
      subtitle: `${selectedDecks.length} paquet(s) · ${rows.length} carte(s)`,
      category: "Export Flashcards",
      content: markdown,
      markdown,
      rows,
      jsonPayload: selectedDecks,
      bundleFiles,
    };
    setExportTarget({
      doc,
      formats: inferSmartFormatsForDocument(doc, "flashcards"),
    });
  };

  const onDecksCountChangeRef = useRef(onDecksCountChange);
  onDecksCountChangeRef.current = onDecksCountChange;
  const onRequestAiFlashcardsRef = useRef(onRequestAiFlashcards);
  onRequestAiFlashcardsRef.current = onRequestAiFlashcards;
  const onConsumeGenerationRequestRef = useRef(onConsumeGenerationRequest);
  onConsumeGenerationRequestRef.current = onConsumeGenerationRequest;

  const isSelfSavingRef = useRef(false);
  const skipNextPersistRef = useRef(false);
  const lastNotifiedCountsRef = useRef<{ decks: number; due: number } | null>(
    null
  );

  // Sync external flashcard updates (e.g. from Chat FSRS validation)
  useEffect(() => {
    const syncExternal = () => {
      if (isSelfSavingRef.current) return;
      skipNextPersistRef.current = true;
      setDecks(loadFlashcardDecks());
      setReviews(loadFlashcardReviews());
    };
    window.addEventListener("xelup-flashcards-updated", syncExternal);
    return () =>
      window.removeEventListener("xelup-flashcards-updated", syncExternal);
  }, []);

  // Persist decks and notify parent badge counts
  useEffect(() => {
    if (skipNextPersistRef.current) {
      skipNextPersistRef.current = false;
    } else {
      isSelfSavingRef.current = true;
      try {
        saveFlashcardDecks(decks);
      } finally {
        isSelfSavingRef.current = false;
      }
    }
    const now = Date.now();
    const totalDue = decks.reduce(
      (acc, d) => acc + d.cards.filter((c) => isCardDue(c, now)).length,
      0
    );
    const prevNotified = lastNotifiedCountsRef.current;
    if (
      !prevNotified ||
      prevNotified.decks !== decks.length ||
      prevNotified.due !== totalDue
    ) {
      lastNotifiedCountsRef.current = { decks: decks.length, due: totalDue };
      onDecksCountChangeRef.current?.(decks.length, totalDue);
    }
  }, [decks]);

  // Forward incoming generation request to the centralized Chat FSRS Configurator
  useEffect(() => {
    if (!initialGenerationRequest) return;
    onRequestAiFlashcardsRef.current?.({
      subjectName: initialGenerationRequest.subjectName,
      chapterTitle: initialGenerationRequest.chapterTitle,
      sourceText: initialGenerationRequest.sourceText,
    });
    onConsumeGenerationRequestRef.current?.();
  }, [initialGenerationRequest]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 3500);
    return () => window.clearTimeout(t);
  }, [notice]);

  // Aggregate library stats
  const nowMs = Date.now();
  const libraryStats = useMemo(() => {
    const totalCards = decks.reduce((acc, d) => acc + d.cards.length, 0);
    const dueCards = decks.reduce(
      (acc, d) => acc + d.cards.filter((c) => isCardDue(c, nowMs)).length,
      0
    );
    const masteredCards = decks.reduce(
      (acc, d) => acc + d.cards.filter((c) => isCardMastered(c)).length,
      0
    );
    const totalReviews = reviews.length;
    const correctReviews = reviews.filter((r) => r.correct).length;
    const retention =
      totalReviews > 0 ? Math.round((correctReviews / totalReviews) * 100) : null;
    const fsrsCount = decks.filter((d) => d.algorithm === "fsrs").length;
    return {
      totalCards,
      dueCards,
      masteredCards,
      retention,
      totalReviews,
      fsrsCount,
    };
  }, [decks, reviews, nowMs]);

  const storedSubjects = useMemo(() => loadSubjects(), []);

  const allSubjectsList = useMemo(() => {
    const set = new Set<string>(SUBJECT_SUGGESTIONS);
    storedSubjects.forEach((s) => set.add(s.name));
    decks.forEach((d) => set.add(d.subject));
    PUBLIC_COMMUNITY_DECKS.forEach((d) => set.add(d.subject));
    return Array.from(set);
  }, [decks, storedSubjects]);

  const communitySubjectOptions = useMemo(() => {
    const set = new Set<string>();
    PUBLIC_COMMUNITY_DECKS.forEach((d) => set.add(d.subject));
    return ["Toutes", ...Array.from(set)];
  }, []);

  const editorSubjectOptions = useMemo(
    () => allSubjectsList,
    [allSubjectsList]
  );

  const filteredDecks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return decks.filter((d) => {
      const dueInDeck = d.cards.filter((c) => isCardDue(c, nowMs)).length;
      if (dueOnlyFilter && dueInDeck === 0) return false;
      if (!q) return true;
      return (
        (d.title ?? "").toLowerCase().includes(q) ||
        d.subject.toLowerCase().includes(q) ||
        (d.chapter ?? "").toLowerCase().includes(q) ||
        (d.description ?? "").toLowerCase().includes(q) ||
        d.cards.some(
          (c) =>
            c.front.toLowerCase().includes(q) ||
            c.back.toLowerCase().includes(q)
        )
      );
    });
  }, [decks, dueOnlyFilter, searchQuery, nowMs]);

  const groupedPersonalDecks = useMemo(() => {
    const groups = new Map<string, FlashcardDeck[]>();
    for (const d of filteredDecks) {
      const key = d.subject?.trim() || "Autres matières";
      const list = groups.get(key) ?? [];
      list.push(d);
      groups.set(key, list);
    }
    return Array.from(groups.entries()).map(([subject, subDecks]) => ({
      subject,
      anchorId: toSubjectAnchorId(subject),
      color: resolveSubjectColor(
        subject,
        isLight,
        storedSubjects,
        subDecks[0]
          ? resolveDeckCardColorClass(subDecks[0], storedSubjects)
          : undefined
      ),
      decks: subDecks,
    }));
  }, [filteredDecks, isLight, storedSubjects]);

  const personalTocItems: RailTocItem[] = useMemo(() => {
    const items: RailTocItem[] = [];
    for (const g of groupedPersonalDecks) {
      items.push({
        id: g.anchorId,
        label: g.subject,
        depth: 0,
        color: g.color,
      });
      for (const d of g.decks) {
        items.push({
          id: toSubjectAnchorId(`deck-${d.id}`),
          label: d.title || `${d.subject}${d.chapter ? ` · ${d.chapter}` : ""}`,
          depth: 1,
          color: g.color,
        });
      }
    }
    return items;
  }, [groupedPersonalDecks]);

  const flashcardSearchItems = useMemo<ExpandingSearchItem[]>(() => {
    const personalItems: ExpandingSearchItem[] = decks.map((d) => ({
      id: `personal::${d.id}`,
      label: d.title || `${d.subject}${d.chapter ? ` · ${d.chapter}` : ""}`,
      description: `${d.subject}${d.chapter ? ` · ${d.chapter}` : ""}`,
      group: "Mes paquets",
      badge: `${d.cards.length} c.`,
      keywords: [
        d.subject,
        d.chapter ?? "",
        d.description ?? "",
        ...d.cards.slice(0, 4).map((c) => c.front),
      ],
    }));
    const communityItems: ExpandingSearchItem[] = PUBLIC_COMMUNITY_DECKS.map(
      (d) => ({
        id: `community::${d.id}`,
        label: d.title || d.subject,
        description: `${d.subject}${d.chapter ? ` · ${d.chapter}` : ""}`,
        group: "Paquets partagés",
        badge: `${d.cards.length} c.`,
        keywords: [d.subject, d.chapter ?? "", d.description ?? ""],
      })
    );
    return libraryTab === "personal"
      ? [...personalItems, ...communityItems]
      : [...communityItems, ...personalItems];
  }, [decks, libraryTab]);

  const filteredPublicDecks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return PUBLIC_COMMUNITY_DECKS.filter((d) => {
      if (subjectFilter !== "Toutes" && d.subject !== subjectFilter) {
        return false;
      }
      if (!q) return true;
      return (
        (d.title ?? "").toLowerCase().includes(q) ||
        d.subject.toLowerCase().includes(q) ||
        (d.chapter ?? "").toLowerCase().includes(q) ||
        (d.description ?? "").toLowerCase().includes(q)
      );
    });
  }, [subjectFilter, searchQuery]);

  const groupedCommunityDecks = useMemo(() => {
    const groups = new Map<string, FlashcardDeck[]>();
    for (const d of filteredPublicDecks) {
      const key = d.subject?.trim() || "Autres matières";
      const list = groups.get(key) ?? [];
      list.push(d);
      groups.set(key, list);
    }
    return Array.from(groups.entries()).map(([subject, subDecks]) => ({
      subject,
      anchorId: toSubjectAnchorId(`comm-${subject}`),
      color: resolveSubjectColor(
        subject,
        isLight,
        storedSubjects,
        subDecks[0]
          ? resolveDeckCardColorClass(subDecks[0], storedSubjects)
          : undefined
      ),
      decks: subDecks,
    }));
  }, [filteredPublicDecks, isLight, storedSubjects]);

  const communityTocItems: RailTocItem[] = useMemo(() => {
    const items: RailTocItem[] = [];
    for (const g of groupedCommunityDecks) {
      items.push({
        id: g.anchorId,
        label: g.subject,
        depth: 0,
        color: g.color,
      });
      for (const d of g.decks) {
        items.push({
          id: toSubjectAnchorId(`comm-deck-${d.id}`),
          label: (d.title ?? d.subject).replace(" (Public)", ""),
          depth: 1,
          color: g.color,
        });
      }
    }
    return items;
  }, [groupedCommunityDecks]);

  const resetCardInteractionState = () => {
    setPendingRating("good");
    setQuizLaunchError(null);
  };

  const findMatchingQuizForDeck = (deck?: FlashcardDeck | null): QuizDeck | null => {
    if (!deck) return null;
    const allQuizzes = loadQuizzes();
    const norm = (s?: string) =>
      (s ?? "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim();

    const subNorm = norm(deck.subject);
    const chapNorm = norm(deck.chapter || deck.sourceLesson?.chapterTitle);
    const titleNorm = norm(deck.title);

    let best: { quiz: QuizDeck; score: number } | null = null;
    for (const q of allQuizzes) {
      const qSub = norm(q.subject);
      const qChap = norm(q.chapter);
      const qTitle = norm(q.title);
      let score = 0;
      if (qSub && subNorm && (qSub === subNorm || qSub.includes(subNorm) || subNorm.includes(qSub))) {
        score += 3;
      } else {
        continue;
      }
      if (chapNorm && qChap && (qChap === chapNorm || qChap.includes(chapNorm) || chapNorm.includes(qChap))) {
        score += 6;
      }
      if (titleNorm && qTitle && (qTitle.includes(titleNorm) || titleNorm.includes(qTitle))) {
        score += 5;
      }
      const keywords = `${titleNorm} ${chapNorm}`
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length >= 4);
      for (const kw of keywords) {
        if (qTitle.includes(kw) || qChap.includes(kw)) score += 2;
      }
      if (score >= 5 && (!best || score > best.score)) {
        best = { quiz: q, score };
      }
    }
    return best?.quiz ?? null;
  };

  const handleGenerateAndLaunchQuizFromSession = async (deck: FlashcardDeck) => {
    setGeneratingQuizAfterSession(true);
    setQuizLaunchError(null);
    const lessonInfo = resolveDeckLessonInfo(deck, storedSubjects);
    const courseParts: string[] = [];
    if (lessonInfo.excerpt) courseParts.push(lessonInfo.excerpt);
    for (const entry of lessonInfo.linkedCourses.slice(0, 2)) {
      if (entry.file.summary) {
        courseParts.push(`${entry.file.name} : ${entry.file.summary}`);
      }
    }
    if (courseParts.length === 0) {
      courseParts.push(
        deck.cards
          .slice(0, 10)
          .map((c) => `- Question : ${formatQaFront(c.front)} | Réponse : ${c.back}`)
          .join("\n")
      );
    }

    const chapterTitle =
      deck.chapter || deck.sourceLesson?.chapterTitle || deck.title || deck.subject;

    try {
      const res = await apiFetch("/api/learning/quiz/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: deck.subject,
          chapter: chapterTitle,
          difficulty: deck.difficulty ?? "Intermédiaire",
          academicTier: academicPrefs.academicTier,
          count: Math.min(8, Math.max(4, deck.cards.length)),
          sourceText: courseParts.join("\n\n"),
          selectedTypes: ALL_LEARNING_EXERCISE_TYPES,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Impossible de générer le quiz.");
      }

      const now = Date.now();
      const rawQuestions = Array.isArray(data.questions) ? data.questions : [];
      const parsedQuestions: QuizQuestionItem[] = rawQuestions.map(
        (item: Record<string, unknown>, idx: number) => {
          const normType = normalizeExerciseType(
            typeof item.type === "string" ? item.type : undefined
          );
          return {
            id: `q-fc-${now}-${idx}`,
            type: normType,
            prompt: String(item.prompt || `Question ${idx + 1}`),
            options:
              normType === "true_false"
                ? ["Vrai", "Faux"]
                : Array.isArray(item.options)
                  ? item.options.map(String)
                  : undefined,
            correctIndex:
              typeof item.correctIndex === "number" ? item.correctIndex : undefined,
            isTrue: typeof item.isTrue === "boolean" ? item.isTrue : undefined,
            orderItems: Array.isArray(item.orderItems)
              ? item.orderItems.map(String)
              : undefined,
            pairs: Array.isArray(item.pairs)
              ? (item.pairs as Array<{ left?: unknown; right?: unknown }>).map((p) => ({
                  left: String(p.left ?? ""),
                  right: String(p.right ?? ""),
                }))
              : undefined,
            codeOrFormula:
              typeof item.codeOrFormula === "string" ? item.codeOrFormula : undefined,
            codeLanguage:
              typeof item.codeLanguage === "string" ? item.codeLanguage : undefined,
            hint: typeof item.hint === "string" ? item.hint : undefined,
            trap: typeof item.trap === "string" ? item.trap : undefined,
            errorCategory:
              typeof item.errorCategory === "string" ? item.errorCategory : undefined,
            methodNote:
              typeof item.methodNote === "string" ? item.methodNote : undefined,
            correctAnswer: String(item.correctAnswer || ""),
            explanation: String(item.explanation || ""),
          };
        }
      );

      if (parsedQuestions.length === 0) {
        throw new Error("Le quiz généré ne contient aucune question.");
      }

      const diff: "Fondamental" | "Intermédiaire" | "Avancé" =
        deck.difficulty === "Élite" ? "Avancé" : (deck.difficulty ?? "Intermédiaire");
      const createdQuiz: QuizDeck = {
        id: `quiz-from-fc-${now}`,
        title: String(data.title || `Quiz · ${deck.title || chapterTitle}`),
        subject: String(data.subject || deck.subject),
        chapter: chapterTitle,
        difficulty: diff,
        durationMinutes: estimateQuizDurationMinutes(parsedQuestions, diff),
        questions: parsedQuestions,
        attemptsCount: 0,
        createdAt: now,
        updatedAt: now,
        isAiGenerated: true,
      };

      const existing = loadQuizzes();
      saveQuizzes([createdQuiz, ...existing]);
      window.dispatchEvent(new Event("xelup-learning-updated"));
      setStudySession(null);
      onOpenQuiz?.(createdQuiz);
    } catch (err) {
      setQuizLaunchError(
        err instanceof Error
          ? err.message
          : "Impossible de générer le quiz IA pour le moment. Réessayez dans un instant."
      );
    } finally {
      setGeneratingQuizAfterSession(false);
    }
  };

  const startStudyDeck = (deck: FlashcardDeck, onlyDue: boolean) => {
    const now = Date.now();
    const candidates = onlyDue
      ? deck.cards.filter((c) => isCardDue(c, now))
      : deck.cards;
    const queue = candidates.length > 0 ? candidates : deck.cards;
    if (queue.length === 0) {
      setNotice("Ce paquet ne contient pas encore de cartes.");
      return;
    }
    setStudySession({
      deckId: deck.id,
      deckTitle:
        deck.title ||
        `${deck.subject}${deck.chapter ? ` · ${deck.chapter}` : ""}`,
      subject: deck.subject,
      algorithm: deck.algorithm === "fsrs" ? "fsrs" : "sm2",
      queue,
      index: 0,
      revealed: false,
      hintRevealed: false,
      deepRevealed: false,
      lapsesByCardId: {},
      reviewedCount: 0,
      correctCount: 0,
      finished: false,
    });
    resetCardInteractionState();
  };

  const handleRateCurrentCard = (rating: Sm2Rating) => {
    if (!studySession) return;
    const currentCard = studySession.queue[studySession.index];
    if (!currentCard) return;

    const updatedCard = computeCardSchedule(
      currentCard,
      rating,
      studySession.algorithm
    );
    const isCorrect = rating !== "again";
    const nextLapsesMap = isCorrect
      ? studySession.lapsesByCardId
      : {
          ...studySession.lapsesByCardId,
          [currentCard.id]:
            (studySession.lapsesByCardId[currentCard.id] ?? 0) + 1,
        };

    setDecks((prev) =>
      prev.map((d) =>
        d.id === studySession.deckId
          ? {
              ...d,
              updatedAt: Date.now(),
              cards: d.cards.map((c) =>
                c.id === currentCard.id ? updatedCard : c
              ),
            }
          : d
      )
    );

    const nextLogs = recordFlashcardReview({
      deckId: studySession.deckId,
      cardId: currentCard.id,
      subject: studySession.subject,
      reviewedAt: Date.now(),
      rating,
      correct: isCorrect,
    });
    setReviews(nextLogs);

    if (isCorrect) {
      if (isCurrentlyOffline()) {
        enqueueOfflineAction({
          kind: "flashcard",
          entityId: currentCard.id,
          label: `${studySession.subject} · Flashcard`,
          xpDelta: 5,
        });
      } else {
        onAwardXp?.(5);
      }
    }

    // Une carte ratée revient en fin de séance, deux fois au plus, jusqu'à être retrouvée.
    const queue =
      !isCorrect && nextLapsesMap[currentCard.id] <= 2
        ? [...studySession.queue, updatedCard]
        : studySession.queue;
    const nextIdx = studySession.index + 1;
    if (nextIdx >= queue.length) {
      setStudySession({
        ...studySession,
        lapsesByCardId: nextLapsesMap,
        reviewedCount: studySession.reviewedCount + 1,
        correctCount: studySession.correctCount + (isCorrect ? 1 : 0),
        finished: true,
      });
    } else {
      setStudySession({
        ...studySession,
        lapsesByCardId: nextLapsesMap,
        queue,
        index: nextIdx,
        revealed: false,
        hintRevealed: false,
        deepRevealed: false,
        reviewedCount: studySession.reviewedCount + 1,
        correctCount: studySession.correctCount + (isCorrect ? 1 : 0),
      });
      resetCardInteractionState();
    }
  };

  const handleForkPublicDeck = (template: FlashcardDeck) => {
    const cloned: FlashcardDeck = {
      ...template,
      id: `deck-fork-${Date.now()}`,
      title: `${template.title?.replace(" (Public)", "")} (Copie)`,
      isPublicTemplate: false,
      algorithm: template.algorithm ?? "sm2",
      colorClass: resolveDeckCardColorClass(template, storedSubjects),
      createdAt: Date.now(),
      updatedAt: Date.now(),
      cards: template.cards.map((c, idx) => ({
        ...c,
        type: "qa",
        id: `fc-fork-${Date.now()}-${idx}`,
        repetitions: 0,
        intervalDays: 0,
        easeFactor: 2.5,
        nextReviewAt: 0,
        totalReviews: 0,
        correctReviews: 0,
      })),
    };
    setDecks((prev) => [cloned, ...prev]);
    setNotice(`Paquet « ${cloned.title} » copié dans votre bibliothèque.`);
  };

  const handleDeleteDeck = (deckId: string) => {
    setDecks((prev) => prev.filter((d) => d.id !== deckId));
    setNotice("Paquet supprimé.");
  };

  const resetEditorCardForm = () => {
    setEditorFront("");
    setEditorBack("");
    setPreviewSide("front");
  };

  const handleCreateEmptyDeck = () => {
    const initialSubject =
      subjectFilter !== "Toutes" ? subjectFilter : "Mathématiques";
    const newDeck: FlashcardDeck = {
      id: `deck-${Date.now()}`,
      title: "",
      subject: initialSubject,
      chapter: "",
      description: "",
      difficulty: "Intermédiaire",
      algorithm: "sm2",
      colorClass: resolveDeckCardColorClass(
        { subject: initialSubject },
        storedSubjects
      ),
      cards: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    setEditingDeck(newDeck);
    resetEditorCardForm();
  };

  const buildDraftCard = (): FlashcardItem =>
    normalizeFlashcardItem({
      id: `fc-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      type: "qa",
      front: editorFront.trim(),
      back: editorBack.trim() || "Réponse enregistrée.",
    });

  const handleAddCardToEditingDeck = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDeck || !editorFront.trim()) return;
    const newCard = buildDraftCard();

    setEditingDeck({
      ...editingDeck,
      cards: [...editingDeck.cards, newCard],
    });
    resetEditorCardForm();
  };

  const handleSaveEditingDeck = () => {
    if (!editingDeck) return;
    const normalized: FlashcardDeck = {
      ...editingDeck,
      title:
        editingDeck.title?.trim() ||
        `${editingDeck.subject}${editingDeck.chapter ? ` · ${editingDeck.chapter}` : " · Paquet"}`,
      description: editingDeck.description?.trim() || undefined,
      difficulty: editingDeck.difficulty ?? "Intermédiaire",
      algorithm: editingDeck.algorithm ?? "sm2",
      colorClass: resolveDeckCardColorClass(editingDeck, storedSubjects),
      updatedAt: Date.now(),
    };
    setDecks((prev) => {
      const exists = prev.some((d) => d.id === normalized.id);
      if (exists) {
        return prev.map((d) => (d.id === normalized.id ? normalized : d));
      }
      return [normalized, ...prev];
    });
    setEditingDeck(null);
    setNotice(
      `Paquet « ${normalized.title} » enregistré (${normalized.cards.length} cartes).`
    );
  };

  const primaryCtaCls = isLight
    ? "inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-[11px] bg-[#12141a] px-3.5 text-xs font-semibold text-white whitespace-nowrap transition-opacity hover:opacity-90"
    : "inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-[11px] bg-white px-3.5 text-xs font-semibold text-black whitespace-nowrap transition-colors hover:bg-white/90";

  // FULL-SCREEN ACTIVE STUDY PLAYER VIEW (Quitter + Progress bar ONLY at top, pure Recto/Verso Q&A)
  if (studySession) {
    const activeCard = studySession.queue[studySession.index];
    const progressPct = studySession.finished
      ? 100
      : Math.round(
          ((studySession.index + (studySession.revealed ? 0.5 : 0)) /
            Math.max(1, studySession.queue.length)) *
            100
        );

    return (
      <div className="no-scrollbar fixed inset-0 z-50 flex flex-col overflow-y-auto bg-[var(--background)] px-5 py-6 text-[var(--foreground)] sm:px-8">
        <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col">
          {/* Top Full-Screen Header: ONLY Quitter + Progress Bar */}
          <div className="flex shrink-0 items-center gap-4 pb-5">
            <button
              type="button"
              onClick={() => setStudySession(null)}
              className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--foreground)] whitespace-nowrap transition-colors hover:border-[var(--border-strong)]"
            >
              <ArrowLeft className="size-3.5" />
              <span>Quitter</span>
            </button>

            <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${progressPct}%`, backgroundColor: themeHex }}
              />
            </div>

            <span className="shrink-0 font-mono text-xs font-semibold text-[var(--foreground-muted)] tabular-nums">
              {studySession.finished
                ? `${studySession.queue.length}/${studySession.queue.length}`
                : `${studySession.index + 1}/${studySession.queue.length}`}
            </span>
          </div>

          {studySession.finished ? (
            (() => {
              const finishedDeck =
                decks.find((d) => d.id === studySession.deckId) ?? null;
              const matchedQuiz = findMatchingQuizForDeck(finishedDeck);

              return (
                <div className="my-auto flex flex-col items-center justify-center rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface)] p-8 text-center shadow-lg">
                  <CheckCircle2
                    className="mb-3 size-12"
                    style={{ color: themeHex }}
                  />
                  <h2 className="text-xl font-semibold text-[var(--foreground)]">
                    Session terminée
                  </h2>
                  <p className="mt-1.5 text-sm text-[var(--foreground-muted)] tabular-nums">
                    {studySession.correctCount} / {studySession.reviewedCount}{" "}
                    carte(s) validée(s)
                  </p>

                  <div className="mt-6 flex flex-wrap justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        if (finishedDeck) startStudyDeck(finishedDeck, false);
                        else setStudySession(null);
                      }}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-4 py-2 text-xs font-medium text-[var(--foreground)] hover:opacity-85"
                    >
                      <RotateCcw className="size-3.5" />
                      <span>Revoir tout le paquet</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setStudySession(null)}
                      className={primaryCtaCls}
                    >
                      <span>Quitter</span>
                    </button>
                  </div>

                  {/* Post-Session Knowledge Verification Quiz Block */}
                  {onOpenQuiz && finishedDeck && (
                    <div
                      className="mt-7 w-full max-w-md rounded-2xl border bg-[var(--surface-elevated)] p-4 text-left"
                      style={{ borderColor: `rgba(${themeEdgeCss}, 0.3)` }}
                    >
                      <div className="flex items-center gap-2 text-xs font-semibold text-[var(--foreground)]">
                        <HelpCircle
                          className="size-4 shrink-0"
                          style={{ color: themeHex }}
                        />
                        <span>Tester vos connaissances avec un quiz</span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--foreground-muted)]">
                        {matchedQuiz
                          ? `Un quiz correspondant (« ${matchedQuiz.title} ») est déjà prêt pour ce chapitre.`
                          : "Aucun quiz trouvé pour ce chapitre : générez-en un instantanément à partir de ces notions."}
                      </p>

                      {quizLaunchError && (
                        <p className="mt-2 text-xs text-rose-500">
                          {quizLaunchError}
                        </p>
                      )}

                      <div className="mt-3 flex justify-end">
                        {matchedQuiz ? (
                          <button
                            type="button"
                            onClick={() => {
                              setStudySession(null);
                              onOpenQuiz(matchedQuiz);
                            }}
                            style={{
                              backgroundColor: themeHex,
                              color: isLight ? "#ffffff" : "#0b0b0e",
                            }}
                            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold whitespace-nowrap transition-opacity hover:opacity-90"
                          >
                            <Play className="size-3.5" />
                            <span>Lancer le quiz</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={generatingQuizAfterSession}
                            onClick={() =>
                              void handleGenerateAndLaunchQuizFromSession(
                                finishedDeck
                              )
                            }
                            style={{
                              backgroundColor: themeHex,
                              color: isLight ? "#ffffff" : "#0b0b0e",
                            }}
                            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold whitespace-nowrap transition-opacity hover:opacity-90 disabled:opacity-50"
                          >
                            {generatingQuizAfterSession ? (
                              <>
                                <Loader2 className="size-3.5 animate-spin" />
                                <span>Génération du quiz…</span>
                              </>
                            ) : (
                              <>
                                <Sparkles className="size-3.5" />
                                <span>Générer et lancer un quiz</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()
          ) : activeCard ? (
            <div className="mx-auto my-auto w-full max-w-2xl py-4">
              <div
                className="rounded-2xl border bg-[var(--surface)] p-5 shadow-xl sm:p-6"
                style={{ borderColor: `rgba(${themeEdgeCss}, 0.25)` }}
              >
                <div className="mb-3.5 flex items-center justify-between gap-2">
                  <span
                    className="font-mono text-xs font-semibold uppercase tracking-wider"
                    style={{ color: themeHex }}
                  >
                    {studySession.revealed ? "Verso · Réponse" : "Recto · Question"}
                  </span>
                  <div className="min-w-0 flex-1 text-right text-xs text-[var(--foreground-muted)]">
                    <MarqueeText text={studySession.deckTitle} />
                  </div>
                </div>

                {/* Classic Recto Question + Optional Palier 1 Directional Cue */}
                <div className="py-2 text-base font-medium text-[var(--foreground)] sm:text-lg">
                  <MathMarkdown text={formatQaFront(activeCard.front)} />
                </div>

                {!studySession.revealed && activeCard.hintCue && (
                  <div className="mt-3">
                    <button
                      type="button"
                      onClick={() =>
                        setStudySession((prev) =>
                          prev
                            ? { ...prev, hintRevealed: !prev.hintRevealed }
                            : prev
                        )
                      }
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                    >
                      <Lightbulb
                        className="size-3.5"
                        style={{ color: themeHex }}
                      />
                      <span>
                        {studySession.hintRevealed
                          ? "Masquer l'indice"
                          : "Indice directionnel"}
                      </span>
                    </button>
                    {studySession.hintRevealed && (
                      <div className="mt-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs leading-relaxed text-[var(--foreground)]">
                        <MathMarkdown text={activeCard.hintCue} />
                      </div>
                    )}
                  </div>
                )}

                {/* Recurrent Lapse Detection -> Direct Tableau Deep-Dive */}
                {((studySession.lapsesByCardId[activeCard.id] ?? 0) >= 2 ||
                  (activeCard.fsrsLapses ?? 0) >= 2) && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3.5 py-2.5 text-xs">
                    <span className="text-[var(--foreground-muted)]">
                      Blocage récurrent détecté sur cette carte ({Math.max(studySession.lapsesByCardId[activeCard.id] ?? 0, activeCard.fsrsLapses ?? 0)} échecs)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        dispatchOpenInTableau({
                          subject: studySession.subject,
                          topic: studySession.deckTitle,
                          prompt: `Explique en détail et schématise avec légendes cette notion sur laquelle je bloque :\n\nQuestion : ${formatQaFront(activeCard.front)}\nRéponse attendue : ${activeCard.back}`,
                          responseText: "",
                        });
                        setStudySession(null);
                      }}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--foreground)] hover:opacity-85"
                    >
                      <Presentation
                        className="size-3.5"
                        style={{ color: themeHex }}
                      />
                      <span>Comprendre sur le Tableau</span>
                    </button>
                  </div>
                )}

                {/* 3-Tier Verso Answer & Self-Grading */}
                {studySession.revealed ? (
                  <div className="mt-6 space-y-5 border-t border-[var(--border-subtle)] pt-5">
                    <div>
                      <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--foreground-faint)]">
                        Réponse &amp; repère schématique
                      </div>
                      <MathMarkdown text={activeCard.back} />
                      {activeCard.schemaSummary && (
                        <div className="mt-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5 text-xs">
                          <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--foreground-faint)]">
                            Schéma / repère visuel
                          </div>
                          <MathMarkdown text={activeCard.schemaSummary} />
                        </div>
                      )}
                      {activeCard.codeOrFormula && (
                        <div className="mt-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
                          <MathMarkdown text={activeCard.codeOrFormula} />
                        </div>
                      )}
                    </div>

                    {activeCard.deepExplanation && (
                      <div>
                        <button
                          type="button"
                          onClick={() =>
                            setStudySession((prev) =>
                              prev
                                ? { ...prev, deepRevealed: !prev.deepRevealed }
                                : prev
                            )
                          }
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--foreground)] hover:border-[var(--border-strong)]"
                        >
                          <Sparkles
                            className="size-3.5"
                            style={{ color: themeHex }}
                          />
                          <span>
                            {studySession.deepRevealed
                              ? "Masquer l'approfondissement"
                              : "Explication approfondie & piège"}
                          </span>
                        </button>
                        {studySession.deepRevealed && (
                          <div className="mt-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4 text-xs leading-relaxed">
                            <MathMarkdown text={activeCard.deepExplanation} />
                          </div>
                        )}
                      </div>
                    )}

                    <div>
                      <div className="mb-2 text-xs text-[var(--foreground-muted)]">
                        Comment avez-vous retenu cette carte ?
                      </div>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {(
                          [
                            {
                              rating: "again",
                              label: "À revoir",
                              cls: "border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400",
                              activeRing: "ring-2 ring-rose-500/60",
                            },
                            {
                              rating: "hard",
                              label: "Difficile",
                              cls: "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400",
                              activeRing: "ring-2 ring-amber-500/60",
                            },
                            {
                              rating: "good",
                              label: "Correct",
                              cls: "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
                              activeRing: "ring-2 ring-emerald-500/60",
                            },
                            {
                              rating: "easy",
                              label: "Facile",
                              cls: "border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400",
                              activeRing: "ring-2 ring-sky-500/60",
                            },
                          ] as const
                        ).map((btn) => {
                          const isSelected = pendingRating === btn.rating;
                          return (
                            <button
                              key={btn.rating}
                              type="button"
                              onClick={() => setPendingRating(btn.rating)}
                              className={`flex cursor-pointer flex-col items-center rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${btn.cls} ${
                                isSelected ? btn.activeRing : "opacity-75 hover:opacity-100"
                              }`}
                            >
                              <span>{btn.label}</span>
                              <span className="mt-0.5 font-mono text-[10px] opacity-80 tabular-nums">
                                {previewCardIntervalLabel(
                                  activeCard,
                                  btn.rating,
                                  studySession.algorithm
                                )}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={() => handleRateCurrentCard(pendingRating)}
                        className={primaryCtaCls}
                      >
                        <span>
                          {studySession.index + 1 >= studySession.queue.length
                            ? "Terminer"
                            : "Carte suivante"}
                        </span>
                        <ArrowRight className="size-3.5" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-6 flex justify-end border-t border-[var(--border-subtle)] pt-5">
                    <button
                      type="button"
                      onClick={() => {
                        setPendingRating("good");
                        setStudySession((prev) =>
                          prev ? { ...prev, revealed: true } : prev
                        );
                      }}
                      className={primaryCtaCls}
                    >
                      <Check className="size-3.5" />
                      <span>Retourner la carte</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  // MAIN LIBRARY VIEW
  return (
    <div className="relative flex h-full w-full flex-1 flex-col overflow-hidden bg-[var(--background)] text-[var(--foreground)]">
      {/* Single Unified Header Toolbar */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-[var(--border-subtle)] px-5 py-3 sm:px-7">
        <div className="flex items-center gap-2">
          {zoneSwitcher}
          <div className="flex items-center gap-0.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--surface)] p-0.5 text-xs">
            <ExpandOnHoverButton
              type="button"
              onClick={() => setLibraryTab("personal")}
              aria-pressed={libraryTab === "personal"}
              icon={<Layers className="size-3.5 shrink-0" />}
              label={`Mes paquets (${decks.length})`}
              className={`h-8 min-w-8 rounded-[9px] px-2 text-xs font-semibold hover:px-2.5 ${
                libraryTab === "personal"
                  ? "bg-[var(--foreground)] text-[var(--background)]"
                  : "text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
              }`}
            />
            <ExpandOnHoverButton
              type="button"
              onClick={() => setLibraryTab("community")}
              aria-pressed={libraryTab === "community"}
              icon={<Globe2 className="size-3.5 shrink-0" />}
              label={`Communauté (${PUBLIC_COMMUNITY_DECKS.length})`}
              className={`h-8 min-w-8 rounded-[9px] px-2 text-xs font-semibold hover:px-2.5 ${
                libraryTab === "community"
                  ? "bg-[var(--foreground)] text-[var(--background)]"
                  : "text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
              }`}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ExpandingSearch
            items={flashcardSearchItems}
            value={searchQuery}
            onValueChange={setSearchQuery}
            onSelect={(item) => {
              const [kind, id] = item.id.split("::");
              if (kind === "personal") {
                const found = decks.find((d) => d.id === id);
                if (found) startStudyDeck(found, false);
              } else {
                setLibraryTab("community");
                setSearchQuery(item.label);
              }
            }}
            placeholder="Rechercher un paquet ou notion…"
            emptyText="Aucun paquet trouvé"
            expandedWidth={310}
            collapsedWidth={40}
            anchor="end"
            themeMode={themeMode}
            accentRgb={themeEdgeCss}
            ariaLabel="Rechercher un paquet"
          />

          <ExpandOnHoverButton
            type="button"
            onClick={() => {
              if (exportSelectionMode) {
                setExportSelectionMode(false);
                setSelectedExportIds(new Set());
              } else {
                setExportSelectionMode(true);
                setSelectedExportIds(new Set());
              }
            }}
            style={
              exportSelectionMode
                ? {
                    borderColor: themeHex,
                    backgroundColor: `rgba(${themeEdgeCss}, 0.14)`,
                    color: themeHex,
                  }
                : undefined
            }
            icon={<Download className="size-3.5" />}
            label={exportSelectionMode ? "Annuler l'export" : "Exporter"}
            className="h-9 min-w-9 shrink-0 rounded-[11px] border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 text-xs font-semibold text-[var(--foreground)] hover:border-[var(--border-strong)] hover:px-3"
          />

          <button
            type="button"
            onClick={() => onRequestAiFlashcards?.(undefined)}
            style={{
              borderColor: `rgba(${themeEdgeCss}, 0.4)`,
              color: themeHex,
            }}
            className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-[11px] border bg-[var(--surface)] px-3 text-xs font-semibold whitespace-nowrap transition-opacity hover:opacity-85"
          >
            <Sparkles className="size-3.5 shrink-0" />
            <span>Générer par IA</span>
          </button>

          <ExpandOnHoverButton
            type="button"
            onClick={handleCreateEmptyDeck}
            icon={<Plus className="size-3.5" />}
            label="Nouveau paquet"
            className={`${primaryCtaCls} min-w-9 px-2.5 hover:px-3.5`}
          />

          <StudioInfoButton
            title="Statistiques des flashcards"
            themeMode={themeMode}
            accentHex={themeHex}
            items={[
              {
                label: "Cartes à réviser",
                value: String(libraryStats.dueCards),
                hint: "À revoir aujourd'hui",
              },
              {
                label: "Cartes maîtrisées",
                value: `${libraryStats.masteredCards}/${libraryStats.totalCards}`,
                hint: "Intervalle ≥ 5 jours",
              },
              {
                label: "Taux de rétention",
                value:
                  libraryStats.retention !== null
                    ? `${libraryStats.retention}%`
                    : "—",
                hint: `${libraryStats.totalReviews} révision(s)`,
              },
              {
                label: "Mes paquets",
                value: `${decks.length} paquet${decks.length > 1 ? "s" : ""}`,
                hint: `${groupedPersonalDecks.length} matière${groupedPersonalDecks.length > 1 ? "s" : ""}`,
              },
            ]}
          />
        </div>
      </header>

      {/* MULTI-SELECT EXPORT ACTION BAR */}
      {exportSelectionMode && (
        <div
          className="mx-5 mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-[var(--surface)] px-4 py-2.5 text-xs shadow-sm sm:mx-7"
          style={{ borderColor: `rgba(${themeEdgeCss}, 0.38)` }}
        >
          <div className="flex items-center gap-2.5">
            <span
              className="flex size-5 items-center justify-center rounded-full text-[11px] font-bold"
              style={{
                backgroundColor: `rgba(${themeEdgeCss}, 0.18)`,
                color: themeHex,
              }}
            >
              {selectedExportIds.size}
            </span>
            <span className="font-medium text-[var(--foreground)]">
              Sélectionnez les paquets à exporter puis choisissez votre format
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(() => {
              const visibleDecks =
                libraryTab === "personal" ? filteredDecks : filteredPublicDecks;
              const allVisibleSelected =
                visibleDecks.length > 0 &&
                visibleDecks.every((d) => selectedExportIds.has(d.id));
              return (
                <button
                  type="button"
                  onClick={() => {
                    if (allVisibleSelected) {
                      setSelectedExportIds(new Set());
                    } else {
                      setSelectedExportIds(
                        new Set(visibleDecks.map((d) => d.id))
                      );
                    }
                  }}
                  className="cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--foreground)] hover:opacity-85"
                >
                  {allVisibleSelected
                    ? "Tout désélectionner"
                    : "Tout sélectionner"}
                </button>
              );
            })()}

            <button
              type="button"
              disabled={selectedExportIds.size === 0}
              onClick={() => {
                const pool =
                  libraryTab === "personal" ? decks : PUBLIC_COMMUNITY_DECKS;
                const chosen = pool.filter((d) => selectedExportIds.has(d.id));
                openSelectedDecksExportModal(chosen);
              }}
              style={{
                backgroundColor: themeHex,
                color: isLight ? "#ffffff" : "#0b0b0e",
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Download className="size-3.5" />
              <span>
                Télécharger ({selectedExportIds.size})
              </span>
            </button>
          </div>
        </div>
      )}

      {notice && (
        <div className="mx-5 mt-3 flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-4 py-2 text-xs text-[var(--foreground)] sm:mx-7">
          <div className="flex items-center gap-2">
            <Check className="size-3.5" style={{ color: themeHex }} />
            <span>{notice}</span>
          </div>
          <div className="flex items-center gap-2">
            {libraryTab === "community" && (
              <button
                type="button"
                onClick={() => setLibraryTab("personal")}
                style={{ color: themeHex }}
                className="cursor-pointer font-semibold hover:underline"
              >
                Voir dans Mes paquets
              </button>
            )}
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="cursor-pointer text-[var(--foreground-faint)] hover:text-[var(--foreground)]"
            >
              <X className="size-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* TAB 1: PERSONAL DECKS (Full width + stationary translucent right RailToc bubble) */}
      {libraryTab === "personal" ? (
        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          <div
            ref={personalScrollRef}
            className="no-scrollbar flex-1 space-y-6 overflow-y-auto px-5 py-4 sm:px-7 lg:pr-14"
          >
            {/* Mobile horizontal subject anchors */}
            {groupedPersonalDecks.length > 0 && (
              <div className="no-scrollbar flex items-center gap-2 overflow-x-auto lg:hidden">
                {groupedPersonalDecks.map((g) => (
                  <button
                    key={g.anchorId}
                    type="button"
                    onClick={() => {
                      const el = document.getElementById(g.anchorId);
                      const scroller = personalScrollRef.current;
                      if (el && scroller) {
                        const top =
                          el.getBoundingClientRect().top -
                          scroller.getBoundingClientRect().top +
                          scroller.scrollTop -
                          16;
                        scroller.scrollTo({ top, behavior: "smooth" });
                      }
                    }}
                    style={{
                      color: g.color,
                      borderColor: `${g.color}55`,
                    }}
                    className="cursor-pointer rounded-xl border bg-[var(--surface)] px-3 py-1 text-xs font-semibold whitespace-nowrap"
                  >
                    {g.subject}
                  </button>
                ))}
              </div>
            )}

            {/* Personal Decks Grouped by Subject */}
            {groupedPersonalDecks.length === 0 ? (
              <div className="flex min-h-[220px] flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-strong)] p-8 text-center">
                <BookOpen className="mb-2 size-7 text-[var(--foreground-faint)]" />
                <p className="text-sm font-medium text-[var(--foreground)]">
                  Aucun paquet personnel trouvé
                </p>
                <p className="mt-1 text-xs text-[var(--foreground-muted)]">
                  Créez un paquet ou copiez-en un depuis l&apos;onglet Communauté.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleCreateEmptyDeck}
                    className={primaryCtaCls}
                  >
                    Créer un paquet
                  </button>
                  <button
                    type="button"
                    onClick={() => setLibraryTab("community")}
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[11px] border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--foreground)] hover:opacity-85"
                  >
                    <Globe2 className="size-3.5" />
                    <span>Explorer la communauté</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-9 pb-6">
                {groupedPersonalDecks.map((group) => (
                  <section
                    key={group.subject}
                    id={group.anchorId}
                    className="scroll-mt-6 space-y-4"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden="true"
                        className="size-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: group.color }}
                      />
                      <h2
                        className="text-sm font-semibold"
                        style={{ color: group.color }}
                      >
                        {group.subject}
                      </h2>
                      <span className="font-mono text-xs text-[var(--foreground-faint)] tabular-nums">
                        {group.decks.length}
                      </span>
                      <hr className="h-px flex-1 border-0 bg-[var(--border-subtle)]" />
                    </div>

                    <div className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-2 xl:grid-cols-3">
                      {group.decks.map((deck) => {
                        const dueCount = deck.cards.filter((c) =>
                          isCardDue(c, nowMs)
                        ).length;
                        const masteredCount = deck.cards.filter((c) =>
                          isCardMastered(c)
                        ).length;
                        const progressRatio =
                          deck.cards.length > 0
                            ? Math.round(
                                (masteredCount / deck.cards.length) * 100
                              )
                            : 0;
                        const typesSummary = "Recto / Verso";

                        const lessonInfo = resolveDeckLessonInfo(
                          deck,
                          storedSubjects
                        );

                        return (
                          <div
                            key={deck.id}
                            id={toSubjectAnchorId(`deck-${deck.id}`)}
                            className="h-full min-w-0 scroll-mt-6"
                          >
                            <CourseDesignCard
                              themeMode={themeMode}
                              themePalette={themePalette}
                              selectionMode={exportSelectionMode}
                              isSelected={selectedExportIds.has(deck.id)}
                              onToggleSelect={() => toggleExportDeckId(deck.id)}
                              data={{
                                id: deck.id,
                                colorClass: resolveDeckCardColorClass(
                                  deck,
                                  storedSubjects
                                ),
                                customAccentHex: !deck.hasCustomColor
                                  ? findMatchingSubjectColor(
                                      deck.subject,
                                      storedSubjects
                                    )?.palette.b1 ??
                                    getSubjectColor(deck.subject).hex
                                  : undefined,
                                date: formatDeckDate(
                                  deck.updatedAt ?? deck.createdAt
                                ),
                                title:
                                  deck.title ||
                                  `${deck.subject}${deck.chapter ? ` · ${deck.chapter}` : ""}`,
                                description: deck.subject,
                                typesSummary,
                                cardCountLabel: `${deck.cards.length} carte${
                                  deck.cards.length > 1 ? "s" : ""
                                }`,
                                difficultyLabel:
                                  deck.difficulty ?? "Intermédiaire",
                                chapterLabel: deck.chapter,
                                progressPercent: `${progressRatio}%`,
                                progressValue: `${progressRatio}%`,
                                actionLabel: "S'entraîner",
                              }}
                              onStartTraining={() =>
                                startStudyDeck(deck, dueCount > 0)
                              }
                              secondaryActionLabel={
                                lessonInfo.hasDirectSupport
                                  ? "Voir la leçon"
                                  : "Cours conseillés"
                              }
                              secondaryActionIcon={
                                lessonInfo.hasDirectSupport ? (
                                  <BookOpen className="size-3.5" />
                                ) : (
                                  <Lightbulb className="size-3.5" />
                                )
                              }
                              onSecondaryAction={() => {
                                if (
                                  lessonInfo.hasDirectSupport &&
                                  onOpenSubjectCourse
                                ) {
                                  const firstLinked =
                                    lessonInfo.linkedCourses[0];
                                  onOpenSubjectCourse({
                                    subjectName:
                                      firstLinked?.subject.name ||
                                      lessonInfo.subjectName,
                                    chapterTitle:
                                      firstLinked?.chapter.title ||
                                      lessonInfo.chapterTitle,
                                    courseTitle: firstLinked?.file.name,
                                  });
                                  return;
                                }
                                setLessonModalDeck(deck);
                              }}
                              onEdit={() => {
                                setEditingDeck(deck);
                                resetEditorCardForm();
                              }}
                              onExport={() => openDeckExportModal(deck)}
                              onDelete={() => handleDeleteDeck(deck.id)}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </div>

          {groupedPersonalDecks.length > 0 && (
            <CollapsibleRailToc
              items={personalTocItems}
              containerRef={personalScrollRef}
              offset={24}
              title="Flashcards"
              accentHex={themeHex}
            />
          )}
        </div>
      ) : (
        /* TAB 2: COMMUNITY DECKS (Grouped by Subject + same stationary translucent right RailToc bubble) */
        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          <div
            ref={communityScrollRef}
            className="no-scrollbar flex-1 space-y-6 overflow-y-auto px-5 py-6 sm:px-7 lg:pr-14"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold text-[var(--foreground)]">
                  <Globe2 className="size-4 text-[var(--foreground-muted)]" />
                  <span>Paquets partagés</span>
                </h2>
                <p className="mt-0.5 text-xs text-[var(--foreground-muted)]">
                  Importez des paquets dans votre espace personnel pour les
                  modifier et vous entraîner.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {communitySubjectOptions.map((sub) => {
                  const active = subjectFilter === sub;
                  return (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => setSubjectFilter(sub)}
                      className={`cursor-pointer rounded-xl border px-3 py-1 text-xs font-medium transition-colors ${
                        active
                          ? "border-[var(--border-strong)] bg-[var(--foreground)] text-[var(--background)]"
                          : "border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                      }`}
                    >
                      {sub}
                    </button>
                  );
                })}
              </div>
            </div>

            {groupedCommunityDecks.length > 0 && (
              <div className="no-scrollbar flex items-center gap-2 overflow-x-auto lg:hidden">
                {groupedCommunityDecks.map((g) => (
                  <button
                    key={g.anchorId}
                    type="button"
                    onClick={() => {
                      const el = document.getElementById(g.anchorId);
                      const scroller = communityScrollRef.current;
                      if (el && scroller) {
                        const top =
                          el.getBoundingClientRect().top -
                          scroller.getBoundingClientRect().top +
                          scroller.scrollTop -
                          16;
                        scroller.scrollTo({ top, behavior: "smooth" });
                      }
                    }}
                    style={{
                      color: g.color,
                      borderColor: `${g.color}55`,
                    }}
                    className="cursor-pointer rounded-xl border bg-[var(--surface)] px-3 py-1 text-xs font-semibold whitespace-nowrap"
                  >
                    {g.subject}
                  </button>
                ))}
              </div>
            )}

            {groupedCommunityDecks.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] px-5 py-10 text-center text-xs text-[var(--foreground-muted)]">
                Aucun paquet trouvé pour cette sélection.
              </div>
            ) : (
              <div className="space-y-9 pb-6">
                {groupedCommunityDecks.map((group) => (
                  <section
                    key={group.subject}
                    id={group.anchorId}
                    className="scroll-mt-6 space-y-4"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden="true"
                        className="size-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: group.color }}
                      />
                      <h2
                        className="text-sm font-semibold"
                        style={{ color: group.color }}
                      >
                        {group.subject}
                      </h2>
                      <span className="font-mono text-xs text-[var(--foreground-faint)] tabular-nums">
                        {group.decks.length}
                      </span>
                      <hr className="h-px flex-1 border-0 bg-[var(--border-subtle)]" />
                    </div>

                    <div className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-2 xl:grid-cols-3">
                      {group.decks.map((pub) => {
                        const typesSummary = "Recto / Verso";

                        return (
                          <div
                            key={pub.id}
                            id={toSubjectAnchorId(`comm-deck-${pub.id}`)}
                            className="h-full min-w-0 scroll-mt-6"
                          >
                            <CourseDesignCard
                              themeMode={themeMode}
                              themePalette={themePalette}
                              selectionMode={exportSelectionMode}
                              isSelected={selectedExportIds.has(pub.id)}
                              onToggleSelect={() => toggleExportDeckId(pub.id)}
                              data={{
                                id: pub.id,
                                colorClass: resolveDeckCardColorClass(
                                  pub,
                                  storedSubjects
                                ),
                                date: `${pub.cards.length} carte${
                                  pub.cards.length > 1 ? "s" : ""
                                }`,
                                title: (pub.title ?? pub.subject).replace(
                                  " (Public)",
                                  ""
                                ),
                                description: pub.subject,
                                typesSummary,
                                cardCountLabel: `${pub.cards.length} carte${
                                  pub.cards.length > 1 ? "s" : ""
                                }`,
                                difficultyLabel:
                                  pub.difficulty ?? "Intermédiaire",
                                chapterLabel: pub.chapter,
                                progressPercent: "100%",
                                progressValue: "Partagé",
                                actionLabel: "Ajouter à mes paquets",
                              }}
                              onCardClick={() => handleForkPublicDeck(pub)}
                              onStartTraining={() => handleForkPublicDeck(pub)}
                              onExport={() => openDeckExportModal(pub)}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </div>

          {groupedCommunityDecks.length > 0 && (
            <CollapsibleRailToc
              items={communityTocItems}
              containerRef={communityScrollRef}
              offset={24}
              title="Flashcards"
              accentHex={themeHex}
            />
          )}
        </div>
      )}

      {/* MANUAL DECK & 8-FORMAT CARD EDITOR MODAL (SM-2) + LIVE CARD PREVIEW */}
      {editingDeck && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setEditingDeck(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="no-scrollbar flex max-h-[92vh] w-full max-w-5xl flex-col gap-5 overflow-y-auto rounded-[24px] border border-[var(--border-strong)] bg-[var(--surface)] p-6 text-[var(--foreground)] shadow-2xl"
          >
            {/* Modal Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-[var(--foreground)]">
                    Création & Édition de deck
                  </h3>
                </div>
                <p className="text-xs text-[var(--foreground-muted)] tabular-nums">
                  Nombre de cartes présentes :{" "}
                  <strong className="text-[var(--foreground)]">
                    {editingDeck.cards.length}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingDeck(null)}
                className="cursor-pointer rounded-full p-1 text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)]"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Deck Metadata Form */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--foreground-muted)]">
                  Titre du deck
                </label>
                <input
                  value={editingDeck.title ?? ""}
                  onChange={(e) =>
                    setEditingDeck({ ...editingDeck, title: e.target.value })
                  }
                  placeholder="Ex: Suites & Dérivées"
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--foreground)] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--foreground-muted)]">
                  Matière
                </label>
                <select
                  value={editingDeck.subject}
                  onChange={(e) =>
                    setEditingDeck({
                      ...editingDeck,
                      subject: e.target.value,
                      colorClass: resolveDeckCardColorClass(
                        { subject: e.target.value },
                        storedSubjects
                      ),
                      hasCustomColor: false,
                    })
                  }
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--foreground)] focus:outline-none"
                >
                  {editorSubjectOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--foreground-muted)]">
                  Niveau de difficulté
                </label>
                <select
                  value={editingDeck.difficulty ?? "Intermédiaire"}
                  onChange={(e) =>
                    setEditingDeck({
                      ...editingDeck,
                      difficulty: e.target.value as FlashcardDifficulty,
                    })
                  }
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--foreground)] focus:outline-none"
                >
                  {DIFFICULTY_OPTIONS.map((diff) => (
                    <option key={diff} value={diff}>
                      {diff}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--foreground-muted)]">
                  Couleur de la carte
                </label>
                <div className="flex h-[34px] items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-2.5">
                  {COLOR_THEME_OPTIONS.map((col) => {
                    const active =
                      resolveDeckCardColorClass(editingDeck, storedSubjects) ===
                      col.id;
                    return (
                      <button
                        key={col.id}
                        type="button"
                        title={col.label}
                        onClick={() =>
                          setEditingDeck({
                            ...editingDeck,
                            colorClass: col.id,
                            hasCustomColor: true,
                          })
                        }
                        style={{ backgroundColor: col.swatch }}
                        className={`size-5 cursor-pointer rounded-full transition-transform ${
                          active
                            ? "scale-110 ring-2 ring-[var(--foreground)] ring-offset-2 ring-offset-[var(--surface)]"
                            : "opacity-65 hover:opacity-100"
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-[var(--foreground-muted)]">
                  Description de contenu
                </label>
                <input
                  value={editingDeck.description ?? ""}
                  onChange={(e) =>
                    setEditingDeck({
                      ...editingDeck,
                      description: e.target.value,
                    })
                  }
                  placeholder="Résumé rapide des notions couvertes par ce paquet..."
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--foreground)] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--foreground-muted)]">
                  Chapitre (optionnel)
                </label>
                <input
                  value={editingDeck.chapter ?? ""}
                  onChange={(e) =>
                    setEditingDeck({ ...editingDeck, chapter: e.target.value })
                  }
                  placeholder="Ex: Chapitre 2"
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--foreground)] focus:outline-none"
                />
              </div>
            </div>

            {/* Existing Cards List */}
            {editingDeck.cards.length > 0 && (
              <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3">
                {editingDeck.cards.map((c, idx) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-3 rounded-lg bg-[var(--surface)] px-3 py-2 text-xs"
                  >
                    <div className="flex min-w-0 flex-1 items-center">
                      <span
                        className="mr-2 shrink-0 font-mono text-[10px] font-semibold"
                        style={{ color: themeHex }}
                      >
                        Q&amp;A
                      </span>
                      <MarqueeText
                        text={`${idx + 1}. ${formatQaFront(c.front)}`}
                        className="font-medium text-[var(--foreground)]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingDeck({
                          ...editingDeck,
                          cards: editingDeck.cards.filter((x) => x.id !== c.id),
                        })
                      }
                      aria-label="Supprimer cette carte"
                      className="cursor-pointer rounded p-1 text-rose-500/80 hover:bg-rose-500/10 hover:text-rose-500"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Split Recto / Verso Q&A Builder + Live Card Preview */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <form
                onSubmit={handleAddCardToEditingDeck}
                className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 lg:col-span-7"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-[var(--foreground)]">
                    Ajouter une carte (Recto / Verso)
                  </div>
                  <button
                    type="button"
                    onClick={() => setMathVocabOpen(true)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-2 py-1 text-[11px] font-semibold text-[var(--foreground)] hover:border-[var(--border-strong)]"
                  >
                    <Sigma className="size-3" style={{ color: themeHex }} />
                    <span>Vocabulaire math</span>
                  </button>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[var(--foreground-muted)]">
                    Question / Recto
                  </label>
                  <textarea
                    ref={editorFrontRef}
                    required
                    rows={3}
                    value={editorFront}
                    onFocus={() => setMathTargetSide("front")}
                    onChange={(e) => setEditorFront(e.target.value)}
                    placeholder="Saisissez la question, définition ou notion à mémoriser..."
                    className="w-full resize-none rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--foreground)] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[var(--foreground-muted)]">
                    Réponse / Verso
                  </label>
                  <textarea
                    ref={editorBackRef}
                    required
                    rows={3}
                    value={editorBack}
                    onFocus={() => setMathTargetSide("back")}
                    onChange={(e) => setEditorBack(e.target.value)}
                    placeholder="Saisissez la réponse claire et structurée..."
                    className="w-full resize-none rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--foreground)] focus:outline-none"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--foreground)] hover:opacity-85"
                  >
                    <Plus className="size-3.5" />
                    <span>Ajouter cette carte au paquet</span>
                  </button>
                </div>
              </form>

              {/* Right: Live Card Preview ("Aperçu de la carte") */}
              <div className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 lg:col-span-5">
                <div>
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--foreground)]">
                      <Eye className="size-3.5" style={{ color: themeHex }} />
                      <span>Aperçu de la carte</span>
                    </div>

                    <div className="flex rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] p-0.5 text-[11px]">
                      {(["front", "back"] as const).map((side) => (
                        <button
                          key={side}
                          type="button"
                          onClick={() => setPreviewSide(side)}
                          className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition-colors ${
                            previewSide === side
                              ? "bg-[var(--foreground)] text-[var(--background)]"
                              : "text-[var(--foreground-muted)]"
                          }`}
                        >
                          {side === "front" ? "Recto" : "Verso"}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Interactive Preview Surface */}
                  <div
                    className="min-h-[180px] rounded-2xl border bg-[var(--surface)] p-3.5 shadow-sm"
                    style={{ borderColor: `rgba(${themeEdgeCss}, 0.28)` }}
                  >
                    <div className="mb-2.5 flex items-center justify-between text-[11px]">
                      <span
                        className="font-mono font-semibold"
                        style={{ color: themeHex }}
                      >
                        Q&amp;A Classique
                      </span>
                      <span className="font-mono text-[10px] text-[var(--foreground-faint)]">
                        {previewSide === "front" ? "RECTO" : "VERSO"}
                      </span>
                    </div>

                    {previewSide === "front" ? (
                      editorFront.trim() ? (
                        <MathMarkdown text={editorFront} />
                      ) : (
                        <p className="text-xs italic text-[var(--foreground-faint)]">
                          Commencez à saisir votre question pour voir l&apos;aperçu en direct...
                        </p>
                      )
                    ) : (
                      <MathMarkdown
                        text={
                          editorBack.trim() ||
                          "Saisissez une réponse au verso pour l'aperçu..."
                        }
                      />
                    )}
                  </div>
                </div>

                <p className="mt-3 text-[11px] text-[var(--foreground-muted)]">
                  Aperçu temps réel de la carte
                </p>
              </div>
            </div>

            {/* Footer */}
            <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
              <button
                type="button"
                onClick={() => setEditingDeck(null)}
                className="cursor-pointer rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium text-[var(--foreground)]"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleSaveEditingDeck}
                className={primaryCtaCls}
              >
                Enregistrer le paquet
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LESSON ACCESS & SUGGESTED COURSES MODAL */}
      {lessonModalDeck &&
        (() => {
          const info = resolveDeckLessonInfo(lessonModalDeck, storedSubjects);
          return (
            <div
              onClick={() => setLessonModalDeck(null)}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex max-h-[86vh] w-full max-w-2xl flex-col gap-4 overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-6 shadow-2xl"
              >
                <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--foreground-faint)]">
                      {info.hasDirectSupport ? (
                        <>
                          <BookOpen
                            className="size-3.5"
                            style={{ color: themeHex }}
                          />
                          <span>Support de cours associé</span>
                        </>
                      ) : (
                        <>
                          <Lightbulb
                            className="size-3.5"
                            style={{ color: themeHex }}
                          />
                          <span>Cours conseillés pour ce paquet</span>
                        </>
                      )}
                    </div>
                    <h2 className="mt-1 min-w-0 text-base font-semibold text-[var(--foreground)]">
                      <MarqueeText
                        text={lessonModalDeck.title || lessonModalDeck.subject}
                      />
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--foreground-muted)]">
                      {info.subjectName}
                      {info.chapterTitle ? ` · ${info.chapterTitle}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLessonModalDeck(null)}
                    aria-label="Fermer"
                    className="cursor-pointer rounded-xl p-1.5 text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)]"
                  >
                    <X className="size-4" />
                  </button>
                </div>

                <div className="no-scrollbar flex-1 space-y-5 overflow-y-auto pr-1">
                  {info.hasDirectSupport ? (
                    <>
                      {info.linkedCourses.length > 0 && (
                        <div className="space-y-3">
                          {info.linkedCourses.map((entry) => (
                            <div
                              key={entry.file.id}
                              className="space-y-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="text-[11px] font-medium text-[var(--foreground-faint)]">
                                    {entry.subject.name} · Chapitre{" "}
                                    {entry.chapter.number} ({entry.chapter.title})
                                  </div>
                                  <h3 className="text-sm font-semibold text-[var(--foreground)]">
                                    {entry.file.name}
                                  </h3>
                                </div>
                                {onOpenSubjectCourse && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setLessonModalDeck(null);
                                      onOpenSubjectCourse({
                                        subjectName: entry.subject.name,
                                        chapterTitle: entry.chapter.title,
                                        courseTitle: entry.file.name,
                                      });
                                    }}
                                    style={{
                                      borderColor: `rgba(${themeEdgeCss}, 0.45)`,
                                      color: themeHex,
                                    }}
                                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-semibold transition-opacity hover:opacity-85"
                                  >
                                    <span>Ouvrir dans Matières et cours</span>
                                    <ArrowRight className="size-3.5" />
                                  </button>
                                )}
                              </div>

                              {entry.file.summary ? (
                                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5">
                                  <ScientificMarkdown
                                    content={entry.file.summary}
                                    className="text-xs leading-relaxed text-[var(--foreground)]"
                                  />
                                </div>
                              ) : (
                                <p className="text-xs italic text-[var(--foreground-muted)]">
                                  Ce document est enregistré dans votre dossier
                                  de cours ({entry.file.size}).
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {info.excerpt && info.linkedCourses.length === 0 && (
                        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4">
                          <ScientificMarkdown
                            content={info.excerpt}
                            className="text-xs leading-relaxed text-[var(--foreground)]"
                          />
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 text-xs text-[var(--foreground-muted)]">
                      Aucun support n&apos;a été rattaché lors de la création de
                      ce paquet.
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                  {onOpenSubjectCourse ? (
                    <button
                      type="button"
                      onClick={() => {
                        const targetSub = info.subjectName;
                        const targetChap = info.chapterTitle;
                        setLessonModalDeck(null);
                        onOpenSubjectCourse({
                          subjectName: targetSub,
                          chapterTitle: targetChap,
                        });
                      }}
                      className="cursor-pointer rounded-xl border border-[var(--border-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-subtle)]"
                    >
                      Explorer {info.subjectName} dans Matières et cours
                    </button>
                  ) : (
                    <span />
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setLessonModalDeck(null)}
                      className="cursor-pointer rounded-xl border border-[var(--border-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--foreground)]"
                    >
                      Fermer
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const targetDeck = lessonModalDeck;
                        setLessonModalDeck(null);
                        startStudyDeck(targetDeck, false);
                      }}
                      style={{
                        backgroundColor: getSubjectColor(lessonModalDeck.subject).hex,
                        color: "#09090b",
                      }}
                      className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-semibold whitespace-nowrap transition-opacity hover:opacity-90"
                    >
                      <Play className="size-3.5" />
                      <span>S&apos;entraîner</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

      <DocumentDownloadModal
        open={Boolean(exportTarget)}
        documentData={exportTarget?.doc ?? null}
        formats={exportTarget?.formats ?? []}
        accentHex={themeHex}
        onClose={() => {
          setExportTarget(null);
          if (exportSelectionMode) {
            setExportSelectionMode(false);
            setSelectedExportIds(new Set());
          }
        }}
      />

      <MathFormulaModal
        open={mathVocabOpen}
        accentHex={themeHex}
        insertButtonLabel={editingDeck ? "Insérer" : "Copier la formule"}
        onClose={() => setMathVocabOpen(false)}
        onInsert={(latexVal, displayModeVal) => {
          const snippet = displayModeVal
            ? `\n$$\n${latexVal}\n$$\n`
            : `$${latexVal}$`;
          if (editingDeck) {
            const isFront = mathTargetSide === "front";
            const setter = isFront ? setEditorFront : setEditorBack;
            const refEl = isFront
              ? editorFrontRef.current
              : editorBackRef.current;
            const current = isFront ? editorFront : editorBack;
            if (refEl) {
              const start = refEl.selectionStart ?? current.length;
              const end = refEl.selectionEnd ?? start;
              const next = `${current.slice(0, start)}${snippet}${current.slice(end)}`;
              setter(next);
            } else {
              setter((prev) => (prev ? `${prev} ${snippet}` : snippet));
            }
            setPreviewSide(isFront ? "front" : "back");
          } else {
            void navigator.clipboard?.writeText(snippet).catch(() => {});
            setNotice(`Formule copiée dans le presse-papiers : ${snippet}`);
            setMathVocabOpen(false);
          }
        }}
      />
    </div>
  );
}

export default FlashcardsStudio;
