"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { rememberMistakes } from "../lib/mistakes.ts";
import { checkAnswer } from "../lib/answerCheck.ts";
import { apiFetch } from "../lib/requestGuard";
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Award,
  Check,
  CheckCircle2,
  Code2,
  Download,
  HelpCircle,
  Lightbulb,
  Loader2,
  Plus,
  Presentation,
  RotateCcw,
  Sigma,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { ExpandOnHoverButton } from "./ui/ExpandOnHoverButton";
import { StudioInfoButton } from "./ui/StudioInfoButton";
import {
  getThemeActionColors,
  type SidebarThemePalette,
} from "../types/sidebarTheme";
import { type ColorThemeMode } from "../types/themeMode";
import {
  ALL_LEARNING_EXERCISE_TYPES,
  estimateQuizDurationMinutes,
  LEARNING_EXERCISE_LABELS,
  loadQuizzes,
  normalizeExerciseType,
  saveQuizzes,
  type LearningExerciseType,
  type QuizDeck,
  type QuizQuestionItem,
} from "../types/learningSpace";
import {
  findMatchingSubjectColor,
  resolveCardColorClassFromSubjects,
  resolveSubjectAccentHex,
} from "../types/flashcards";
import { loadSubjects } from "./SubjectsManager";
import { ScientificMarkdown } from "./ScientificMarkdown";
import { CourseDesignCard } from "./ui/course-design-cards";
import {
  ExpandingSearch,
  type ExpandingSearchItem,
} from "./ui/expanding-search";
import { CollapsibleRailToc, type RailTocItem } from "./RailToc";
import { DocumentDownloadModal } from "./DocumentDownloadModal";
import { MathFormulaModal } from "./ui/MathFormulaModal";
import { type FormatFileProps } from "./ui/file-card-collections";
import {
  inferSmartFormatsForDocument,
  sanitizeFileName,
  type ExportableDocument,
} from "../lib/documentExport";
import {
  dispatchOpenInTableau,
  resolveDisciplineProfile,
  useAcademicPreferences,
  useAutoSanctuary,
} from "../lib/pedagogicalEngine";

interface QuizStudioProps {
  themePalette?: SidebarThemePalette;
  themeMode?: ColorThemeMode;
  requestedQuizLaunch?: { id: number; quiz: QuizDeck } | null;
  onConsumeQuizLaunch?: () => void;
  onAwardXp?: (amount: number) => void;
  onRequestAiQuiz?: (preset?: {
    subjectName?: string;
    chapterTitle?: string;
    sourceText?: string;
  }) => void;
  zoneSwitcher?: React.ReactNode;
}

const DEFAULT_SUBJECTS = [
  "Mathématiques",
  "Physique-Chimie",
  "SVT & Biologie",
  "Philosophie",
  "Littérature & Français",
  "Histoire-Géographie",
  "Langues vivantes",
];

function slugAnchor(prefix: string, label: string): string {
  return `${prefix}-${label
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")}`;
}

/** Question et réponse d'un quiz sous forme de carte recto verso. */
function questionForCard(q: QuizQuestionItem): string {
  const type = normalizeExerciseType(q.type);
  if (type === "true_false") return `Vrai ou faux ? ${q.prompt}`;
  if (type === "cloze") return q.prompt.replace(/\{\{[^}]+\}\}/g, "…");
  return q.prompt;
}

function answerForCard(q: QuizQuestionItem): string {
  const type = normalizeExerciseType(q.type);
  if (type === "qcm" && typeof q.correctIndex === "number") return q.options?.[q.correctIndex] ?? q.correctAnswer;
  if (type === "true_false" && typeof q.isTrue === "boolean") return q.isTrue ? "Vrai" : "Faux";
  if (type === "ordering" && q.orderItems?.length) return q.orderItems.map((item, i) => `${i + 1}. ${item}`).join("\n");
  if (type === "matching" && q.pairs?.length) return q.pairs.map((p) => `${p.left} : ${p.right}`).join("\n");
  const blanks = type === "cloze" ? parseClozeSegments(q.prompt).filter((s) => s.type === "blank") : [];
  return blanks.length ? blanks.map((s) => s.value).join(" ; ") : q.correctAnswer;
}

function formatQuizDate(ts: number): string {
  try {
    return new Date(ts).toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "short",
    });
  } catch {
    return "Récent";
  }
}

function summarizeQuizFormats(quiz: QuizDeck): string {
  const labels = Array.from(
    new Set(
      quiz.questions.map(
        (q) => LEARNING_EXERCISE_LABELS[normalizeExerciseType(q.type)]
      )
    )
  );
  if (labels.length <= 3) return labels.join(" · ");
  return `${labels.slice(0, 2).join(" · ")} +${labels.length - 2}`;
}

function normalizeAnswerText(v: string): string {
  return v
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[$`]/g, "")
    .replace(/\s+/g, " ");
}

function parseClozeSegments(
  text: string
): Array<{ type: "text"; value: string } | { type: "blank"; value: string }> {
  const parts: Array<
    { type: "text"; value: string } | { type: "blank"; value: string }
  > = [];
  const regex = /\{\{([^}]+)\}\}/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ type: "text", value: text.slice(lastIndex, match.index) });
    }
    parts.push({ type: "blank", value: match[1].trim() });
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < text.length) {
    parts.push({ type: "text", value: text.slice(lastIndex) });
  }
  return parts;
}

function deterministicShuffle<T>(arr: T[], seedStr: string): T[] {
  const copy = [...arr];
  let seed = 0;
  for (let i = 0; i < seedStr.length; i++) {
    seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  for (let i = copy.length - 1; i > 0; i--) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  // Ensure ordering isn't accidentally identical when length >= 2
  if (copy.length >= 2 && copy.every((item, idx) => item === arr[idx])) {
    const first = copy.shift()!;
    copy.push(first);
  }
  return copy;
}

function quizToExportDoc(quiz: QuizDeck): ExportableDocument {
  const rows = quiz.questions.map((q, idx) => ({
    Numéro: idx + 1,
    Type: LEARNING_EXERCISE_LABELS[normalizeExerciseType(q.type)],
    Question: q.prompt,
    Options: (q.options ?? []).join(" | "),
    Réponse: q.correctAnswer,
    Explication: q.explanation,
  }));
  const markdown = [
    `# ${quiz.title}`,
    `**Matière :** ${quiz.subject}${quiz.chapter ? ` · **Chapitre :** ${quiz.chapter}` : ""} · **Difficulté :** ${quiz.difficulty}`,
    "",
    ...quiz.questions.map((q, idx) =>
      [
        `## Question ${idx + 1} (${LEARNING_EXERCISE_LABELS[normalizeExerciseType(q.type)]})`,
        q.prompt,
        q.codeOrFormula ? `\`\`\`\n${q.codeOrFormula}\n\`\`\`` : "",
        q.options && q.options.length > 0
          ? q.options.map((o) => `- ${o}`).join("\n")
          : "",
        q.orderItems && q.orderItems.length > 0
          ? q.orderItems.map((o, i) => `${i + 1}. ${o}`).join("\n")
          : "",
        q.pairs && q.pairs.length > 0
          ? q.pairs.map((p) => `- ${p.left} → ${p.right}`).join("\n")
          : "",
        `**Réponse attendue :** ${q.correctAnswer}`,
        q.trap ? `*Piège fréquent :* ${q.trap}` : "",
        `*Explication :* ${q.explanation}`,
      ]
        .filter(Boolean)
        .join("\n\n")
    ),
  ].join("\n\n");

  return {
    title: quiz.title,
    subtitle: `${quiz.subject} · ${quiz.questions.length} question(s)`,
    category: "Quiz d'entraînement",
    content: markdown,
    markdown,
    rows,
    jsonPayload: quiz,
  };
}

export function QuizStudio({
  themePalette,
  themeMode = "dark",
  requestedQuizLaunch,
  onConsumeQuizLaunch,
  onAwardXp,
  onRequestAiQuiz,
  zoneSwitcher,
}: QuizStudioProps) {
  const isLight = themeMode === "light";
  const isMono = themePalette?.id === "monochrome";
  const themeHex = themePalette?.hex ?? "#ff8a4c";
  const themeEdgeCss = themePalette
    ? themePalette.edgeRgb.replace(/ /g, ",")
    : "255,138,76";
  const actionTheme = themePalette
    ? getThemeActionColors(themePalette, themeMode)
    : {
        accentHex: themeHex,
        buttonBg: themeHex,
        buttonText: "#ffffff",
        edgeCss: themeEdgeCss,
      };

  const [quizzes, setQuizzes] = useState<QuizDeck[]>(() => loadQuizzes());
  const [storedSubjects, setStoredSubjects] = useState(() => loadSubjects());
  const [searchQuery, setSearchQuery] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  // Interactive Quiz Player State
  const [activeQuiz, setActiveQuiz] = useState<QuizDeck | null>(null);
  const [qIndex, setQIndex] = useState(0);
  const [selectedChoice, setSelectedChoice] = useState<string>("");
  const [clozeAnswers, setClozeAnswers] = useState<string[]>([]);
  const [orderingItems, setOrderingItems] = useState<string[]>([]);
  const [matchingLeftIdx, setMatchingLeftIdx] = useState<number | null>(null);
  const [matchingPicks, setMatchingPicks] = useState<Record<number, string>>(
    {}
  );
  const [showHint, setShowHint] = useState(false);
  const [submittedCurrent, setSubmittedCurrent] = useState(false);
  const [currentCorrect, setCurrentCorrect] = useState(false);
  const [scoreCount, setScoreCount] = useState(0);
  const [quizFinished, setQuizFinished] = useState(false);
  const [rememberedCount, setRememberedCount] = useState(0);

  // Metacognitive Confidence, Diagnostic Feedback Tabs & Illusion Tracking
  const academicPrefs = useAcademicPreferences();
  const [confidence, setConfidence] = useState<"guess" | "hesitant" | "sure">(
    "hesitant"
  );
  const [feedbackTab, setFeedbackTab] = useState<
    "diagnostic" | "method" | "trap"
  >("diagnostic");
  const [resultsLog, setResultsLog] = useState<
    Array<{
      questionIndex: number;
      questionId: string;
      isCorrect: boolean;
      confidence: "guess" | "hesitant" | "sure";
      errorCategory?: string;
    }>
  >([]);

  useAutoSanctuary(
    Boolean(activeQuiz && !quizFinished),
    activeQuiz
      ? {
          id: `quiz-${activeQuiz.id}`,
          source: "quiz",
          title: activeQuiz.title,
          subject: activeQuiz.subject,
          subtitle: "Test diagnostique actif",
        }
      : null
  );

  // Manual Creation / Edit Modal
  const [creatingQuiz, setCreatingQuiz] = useState<QuizDeck | null>(null);
  const [isEditingExistingQuiz, setIsEditingExistingQuiz] = useState(false);
  const [mathVocabOpen, setMathVocabOpen] = useState(false);
  const [mathQuizTarget, setMathQuizTarget] = useState<
    | { kind: "prompt" | "formula"; qIdx: number }
    | { kind: "aiNotes" }
    | null
  >(null);

  // Fallback AI Generation Modal (used only when no parent Chat configurator handler)
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiSubject, setAiSubject] = useState("Mathématiques");
  const [aiChapter, setAiChapter] = useState("");
  const [aiDifficulty, setAiDifficulty] = useState<
    "Fondamental" | "Intermédiaire" | "Avancé"
  >("Intermédiaire");
  const [aiCount, setAiCount] = useState(6);
  const [aiSourceText, setAiSourceText] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Scroll & Export
  const libraryScrollRef = useRef<HTMLDivElement>(null);
  const [exportTarget, setExportTarget] = useState<{
    doc: ExportableDocument;
    formats: FormatFileProps[];
  } | null>(null);

  useEffect(() => {
    saveQuizzes(quizzes);
  }, [quizzes]);

  useEffect(() => {
    const syncLearning = () => {
      const latest = loadQuizzes();
      setQuizzes((prev) =>
        JSON.stringify(prev) === JSON.stringify(latest) ? prev : latest
      );
    };
    const syncSubjects = () => setStoredSubjects(loadSubjects());
    window.addEventListener("xelup-learning-updated", syncLearning);
    window.addEventListener("xelup-subjects-updated", syncSubjects);
    return () => {
      window.removeEventListener("xelup-learning-updated", syncLearning);
      window.removeEventListener("xelup-subjects-updated", syncSubjects);
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 3500);
    return () => window.clearTimeout(t);
  }, [notice]);

  const subjectOptions = useMemo(() => {
    const set = new Set<string>(DEFAULT_SUBJECTS);
    storedSubjects.forEach((s) => set.add(s.name));
    quizzes.forEach((q) => set.add(q.subject));
    return Array.from(set);
  }, [quizzes, storedSubjects]);

  const filteredQuizzes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return quizzes;
    return quizzes.filter(
      (quiz) =>
        quiz.title.toLowerCase().includes(q) ||
        quiz.subject.toLowerCase().includes(q) ||
        (quiz.chapter ?? "").toLowerCase().includes(q)
    );
  }, [quizzes, searchQuery]);

  const groupedQuizzes = useMemo(() => {
    const map = new Map<string, QuizDeck[]>();
    for (const q of filteredQuizzes) {
      const key = q.subject || "Général";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(q);
    }
    return Array.from(map.entries()).map(([subject, items]) => ({
      subject,
      anchorId: slugAnchor("quiz-sub", subject),
      color: isMono
        ? isLight
          ? "#12141a"
          : "#e4e4e7"
        : resolveSubjectAccentHex(subject, isLight, storedSubjects),
      items,
    }));
  }, [filteredQuizzes, isLight, isMono, storedSubjects]);

  const tocItems = useMemo<RailTocItem[]>(() => {
    const items: RailTocItem[] = [];
    for (const g of groupedQuizzes) {
      items.push({
        id: g.anchorId,
        label: g.subject,
        depth: 0,
        color: g.color,
      });
      for (const q of g.items) {
        items.push({
          id: slugAnchor("quiz-card", q.id),
          label: q.title,
          depth: 1,
          color: g.color,
        });
      }
    }
    return items;
  }, [groupedQuizzes]);

  const stats = useMemo(() => {
    const totalQuestions = quizzes.reduce(
      (acc, q) => acc + q.questions.length,
      0
    );
    const totalAttempts = quizzes.reduce(
      (acc, q) => acc + (q.attemptsCount || 0),
      0
    );
    const scored = quizzes.filter(
      (q) => typeof q.bestScorePercent === "number"
    );
    const avgBest =
      scored.length > 0
        ? Math.round(
            scored.reduce((acc, q) => acc + (q.bestScorePercent ?? 0), 0) /
              scored.length
          )
        : null;
    const subjectsCount = new Set(quizzes.map((q) => q.subject)).size;
    return { totalQuestions, totalAttempts, avgBest, subjectsCount };
  }, [quizzes]);

  const searchItems = useMemo<ExpandingSearchItem[]>(
    () =>
      quizzes.map((q) => ({
        id: q.id,
        label: q.title,
        description: `${q.subject}${q.chapter ? ` · ${q.chapter}` : ""}`,
        group: q.subject,
        badge: `${q.questions.length} q.`,
        keywords: [q.difficulty, q.subject, q.chapter ?? ""],
      })),
    [quizzes]
  );

  const resetQuestionInputs = (q?: QuizQuestionItem) => {
    setSelectedChoice("");
    setShowHint(false);
    setSubmittedCurrent(false);
    setCurrentCorrect(false);
    setConfidence("hesitant");
    setFeedbackTab("diagnostic");
    setMatchingLeftIdx(null);
    setMatchingPicks({});
    if (q) {
      const t = normalizeExerciseType(q.type);
      if (t === "cloze") {
        const blanks = parseClozeSegments(q.prompt).filter(
          (s) => s.type === "blank"
        );
        setClozeAnswers(blanks.map(() => ""));
      } else {
        setClozeAnswers([]);
      }
      if (t === "ordering" && Array.isArray(q.orderItems)) {
        setOrderingItems(deterministicShuffle(q.orderItems, q.id));
      } else {
        setOrderingItems([]);
      }
    } else {
      setClozeAnswers([]);
      setOrderingItems([]);
    }
  };

  const startQuiz = (quiz: QuizDeck) => {
    setActiveQuiz(quiz);
    setQIndex(0);
    setScoreCount(0);
    setQuizFinished(false);
    setResultsLog([]);
    resetQuestionInputs(quiz.questions[0]);
  };

  useEffect(() => {
    if (!requestedQuizLaunch) return;
    const latestList = loadQuizzes();
    setQuizzes(latestList);
    const target =
      latestList.find((q) => q.id === requestedQuizLaunch.quiz.id) ??
      requestedQuizLaunch.quiz;
    startQuiz(target);
    onConsumeQuizLaunch?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedQuizLaunch?.id]);

  const currentQuestion = activeQuiz?.questions[qIndex] ?? null;
  const currentType: LearningExerciseType = currentQuestion
    ? normalizeExerciseType(currentQuestion.type)
    : "qa";

  const currentClozeSegments = useMemo(
    () =>
      currentQuestion && currentType === "cloze"
        ? parseClozeSegments(currentQuestion.prompt)
        : [],
    [currentQuestion, currentType]
  );

  const shuffledMatchingRights = useMemo(() => {
    if (
      !currentQuestion ||
      currentType !== "matching" ||
      !Array.isArray(currentQuestion.pairs)
    ) {
      return [];
    }
    return deterministicShuffle(
      currentQuestion.pairs.map((p) => p.right),
      `${currentQuestion.id}-right`
    );
  }, [currentQuestion, currentType]);

  const canSubmitCurrent = useMemo(() => {
    if (!currentQuestion || submittedCurrent) return false;
    switch (currentType) {
      case "cloze": {
        const blanksCount = currentClozeSegments.filter(
          (s) => s.type === "blank"
        ).length;
        if (blanksCount > 0) {
          return (
            clozeAnswers.length === blanksCount &&
            clozeAnswers.every((a) => a.trim().length > 0)
          );
        }
        return selectedChoice.trim().length > 0;
      }
      case "ordering":
        return orderingItems.length > 0;
      case "matching": {
        const total = currentQuestion.pairs?.length ?? 0;
        return total > 0 && Object.keys(matchingPicks).length === total;
      }
      default:
        return selectedChoice.trim().length > 0;
    }
  }, [
    currentQuestion,
    submittedCurrent,
    currentType,
    currentClozeSegments,
    clozeAnswers,
    selectedChoice,
    orderingItems,
    matchingPicks,
  ]);

  const evaluateCurrentQuestion = (): boolean => {
    if (!currentQuestion) return false;
    switch (currentType) {
      case "qcm": {
        const expected =
          typeof currentQuestion.correctIndex === "number" &&
          currentQuestion.options?.[currentQuestion.correctIndex]
            ? currentQuestion.options[currentQuestion.correctIndex]
            : currentQuestion.correctAnswer;
        return (
          normalizeAnswerText(selectedChoice) === normalizeAnswerText(expected)
        );
      }
      case "true_false": {
        const expected =
          typeof currentQuestion.isTrue === "boolean"
            ? currentQuestion.isTrue
              ? "Vrai"
              : "Faux"
            : currentQuestion.correctAnswer;
        return (
          normalizeAnswerText(selectedChoice) === normalizeAnswerText(expected)
        );
      }
      case "cloze": {
        const targets = currentClozeSegments
          .filter((s) => s.type === "blank")
          .map((s) => s.value);
        if (targets.length === 0) {
          return (
            normalizeAnswerText(selectedChoice) ===
            normalizeAnswerText(currentQuestion.correctAnswer)
          );
        }
        return targets.every(
          (target, idx) => checkAnswer(clozeAnswers[idx] ?? "", target) === "right"
        );
      }
      case "ordering": {
        const expected = currentQuestion.orderItems ?? [];
        if (expected.length === 0) return true;
        return expected.every(
          (item, idx) =>
            normalizeAnswerText(orderingItems[idx] ?? "") ===
            normalizeAnswerText(item)
        );
      }
      case "matching": {
        const pairs = currentQuestion.pairs ?? [];
        if (pairs.length === 0) return true;
        return pairs.every(
          (pair, idx) =>
            normalizeAnswerText(matchingPicks[idx] ?? "") ===
            normalizeAnswerText(pair.right)
        );
      }
      case "code_formula":
      case "advanced_study":
      case "qa":
      default:
        return checkAnswer(selectedChoice, currentQuestion.correctAnswer) === "right";
    }
  };

  const handleValidateQuestion = () => {
    if (!currentQuestion || !canSubmitCurrent || submittedCurrent) return;
    const ok = evaluateCurrentQuestion();
    setCurrentCorrect(ok);
    if (ok) setScoreCount((prev) => prev + 1);
    setFeedbackTab("diagnostic");
    setResultsLog((prev) => [
      ...prev.filter((r) => r.questionIndex !== qIndex),
      {
        questionIndex: qIndex,
        questionId: currentQuestion.id,
        isCorrect: ok,
        confidence,
        errorCategory: currentQuestion.errorCategory,
      },
    ]);
    setSubmittedCurrent(true);
  };

  const handleSelfApproveOpenAnswer = () => {
    if (!submittedCurrent || currentCorrect) return;
    setCurrentCorrect(true);
    setScoreCount((prev) => prev + 1);
    setResultsLog((prev) =>
      prev.map((r) =>
        r.questionIndex === qIndex ? { ...r, isCorrect: true } : r
      )
    );
  };

  const handleNextQuestion = () => {
    if (!activeQuiz) return;
    if (qIndex + 1 >= activeQuiz.questions.length) {
      const pct = Math.round(
        (scoreCount / Math.max(activeQuiz.questions.length, 1)) * 100
      );
      setQuizFinished(true);
      // Les erreurs, et les bonnes réponses données au hasard, reviendront en révision.
      setRememberedCount(
        rememberMistakes(
          resultsLog
            .filter((r) => !r.isCorrect || r.confidence === "guess")
            .map((r) => activeQuiz.questions[r.questionIndex])
            .filter(Boolean)
            .map((q) => ({
              subject: activeQuiz.subject,
              question: questionForCard(q),
              answer: answerForCard(q),
              explanation: q.explanation,
            }))
        )
      );
      setQuizzes((prev) =>
        prev.map((q) =>
          q.id === activeQuiz.id
            ? {
                ...q,
                attemptsCount: q.attemptsCount + 1,
                bestScorePercent: Math.max(q.bestScorePercent ?? 0, pct),
                updatedAt: Date.now(),
              }
            : q
        )
      );
      onAwardXp?.(Math.max(15, Math.round(pct / 3)));
      return;
    }
    const nextIdx = qIndex + 1;
    setQIndex(nextIdx);
    resetQuestionInputs(activeQuiz.questions[nextIdx]);
  };

  const moveOrderingStep = (idx: number, dir: -1 | 1) => {
    if (submittedCurrent) return;
    const target = idx + dir;
    if (target < 0 || target >= orderingItems.length) return;
    setOrderingItems((prev) => {
      const copy = [...prev];
      const tmp = copy[idx];
      copy[idx] = copy[target];
      copy[target] = tmp;
      return copy;
    });
  };

  const handleDeleteQuiz = (id: string) => {
    setQuizzes((prev) => prev.filter((q) => q.id !== id));
    setNotice("Quiz supprimé.");
  };

  const openCreateModal = () => {
    const now = Date.now();
    setIsEditingExistingQuiz(false);
    setCreatingQuiz({
      id: `quiz-${now}`,
      title: "",
      subject: storedSubjects[0]?.name ?? "Mathématiques",
      chapter: "",
      difficulty: "Intermédiaire",
      durationMinutes: 1,
      attemptsCount: 0,
      createdAt: now,
      updatedAt: now,
      questions: [
        {
          id: `q-${now}-1`,
          type: "qcm",
          prompt: "",
          options: ["", "", "", ""],
          correctAnswer: "",
          correctIndex: 0,
          explanation: "",
        },
      ],
    });
  };

  const openEditModal = (quiz: QuizDeck) => {
    setIsEditingExistingQuiz(true);
    setCreatingQuiz({
      ...quiz,
      questions: quiz.questions.map((q) => ({
        ...q,
        type: normalizeExerciseType(q.type),
        options: q.options ? [...q.options] : undefined,
        orderItems: q.orderItems ? [...q.orderItems] : undefined,
        pairs: q.pairs ? q.pairs.map((p) => ({ ...p })) : undefined,
      })),
    });
  };

  const handleSaveManualQuiz = () => {
    if (!creatingQuiz || !creatingQuiz.title.trim()) return;
    const validQuestions = creatingQuiz.questions
      .filter((q) => {
        const t = normalizeExerciseType(q.type);
        if (!q.prompt.trim()) return false;
        if (t === "ordering") {
          return (q.orderItems ?? []).filter((x) => x.trim()).length >= 2;
        }
        if (t === "matching") {
          return (
            (q.pairs ?? []).filter((p) => p.left.trim() && p.right.trim())
              .length >= 2
          );
        }
        if (t === "cloze") {
          return (
            parseClozeSegments(q.prompt).some((s) => s.type === "blank") ||
            Boolean(q.correctAnswer.trim())
          );
        }
        return Boolean(q.correctAnswer.trim());
      })
      .map((q) => {
        const t = normalizeExerciseType(q.type);
        const cleanedOptions =
          t === "true_false"
            ? ["Vrai", "Faux"]
            : t === "qcm"
              ? (q.options ?? []).map((o) => o.trim()).filter(Boolean)
              : undefined;
        const cleanedOrder =
          t === "ordering"
            ? (q.orderItems ?? []).map((x) => x.trim()).filter(Boolean)
            : undefined;
        const cleanedPairs =
          t === "matching"
            ? (q.pairs ?? [])
                .map((p) => ({ left: p.left.trim(), right: p.right.trim() }))
                .filter((p) => p.left && p.right)
            : undefined;
        const derivedCorrect =
          t === "ordering"
            ? (cleanedOrder ?? []).join(" → ")
            : t === "matching"
              ? `${cleanedPairs?.length ?? 0} associations exactes`
              : t === "cloze" && !q.correctAnswer.trim()
                ? parseClozeSegments(q.prompt)
                    .filter((s) => s.type === "blank")
                    .map((s) => s.value)
                    .join(" · ")
                : q.correctAnswer.trim();

        return {
          ...q,
          type: t,
          prompt: q.prompt.trim(),
          correctAnswer: derivedCorrect,
          options: cleanedOptions,
          orderItems: cleanedOrder,
          pairs: cleanedPairs,
          codeOrFormula: q.codeOrFormula?.trim() || undefined,
          hint: q.hint?.trim() || undefined,
          trap: q.trap?.trim() || undefined,
          explanation:
            q.explanation.trim() || `Réponse attendue : ${derivedCorrect}`,
        };
      });

    if (validQuestions.length === 0) return;

    const saved: QuizDeck = {
      ...creatingQuiz,
      title: creatingQuiz.title.trim(),
      questions: validQuestions,
      durationMinutes: estimateQuizDurationMinutes(
        validQuestions,
        creatingQuiz.difficulty
      ),
      updatedAt: Date.now(),
    };
    if (isEditingExistingQuiz) {
      setQuizzes((prev) => prev.map((q) => (q.id === saved.id ? saved : q)));
      setNotice(
        `Quiz « ${saved.title} » mis à jour (${saved.questions.length} question(s)).`
      );
    } else {
      setQuizzes((prev) => [saved, ...prev]);
      setNotice(
        `Quiz « ${saved.title} » créé (${saved.questions.length} question(s)).`
      );
      onAwardXp?.(20);
    }
    setCreatingQuiz(null);
    setIsEditingExistingQuiz(false);
  };

  const handleGenerateAiQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiSourceText.trim() && !aiChapter.trim()) {
      setAiError("Indiquez un sujet ou collez vos notes de cours.");
      return;
    }
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await apiFetch("/api/learning/quiz/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: aiSubject,
          chapter: aiChapter,
          difficulty: aiDifficulty,
          academicTier: academicPrefs.academicTier,
          count: aiCount,
          sourceText: aiSourceText,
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
            id: `q-ai-${now}-${idx}`,
            type: normType,
            prompt: String(item.prompt || `Question ${idx + 1}`),
            options:
              normType === "true_false"
                ? ["Vrai", "Faux"]
                : Array.isArray(item.options)
                  ? item.options.map(String)
                  : undefined,
            correctIndex:
              typeof item.correctIndex === "number"
                ? item.correctIndex
                : undefined,
            isTrue: typeof item.isTrue === "boolean" ? item.isTrue : undefined,
            orderItems: Array.isArray(item.orderItems)
              ? item.orderItems.map(String)
              : undefined,
            pairs: Array.isArray(item.pairs)
              ? (item.pairs as Array<{ left?: unknown; right?: unknown }>).map(
                  (p) => ({
                    left: String(p.left ?? ""),
                    right: String(p.right ?? ""),
                  })
                )
              : undefined,
            codeOrFormula:
              typeof item.codeOrFormula === "string"
                ? item.codeOrFormula
                : undefined,
            codeLanguage:
              typeof item.codeLanguage === "string"
                ? item.codeLanguage
                : undefined,
            hint: typeof item.hint === "string" ? item.hint : undefined,
            trap: typeof item.trap === "string" ? item.trap : undefined,
            errorCategory:
              typeof item.errorCategory === "string"
                ? item.errorCategory
                : undefined,
            methodNote:
              typeof item.methodNote === "string"
                ? item.methodNote
                : undefined,
            correctAnswer: String(item.correctAnswer || ""),
            explanation: String(item.explanation || ""),
          };
        }
      );

      if (parsedQuestions.length === 0) {
        throw new Error("Aucune question générée pour ce sujet.");
      }

      const parsedDifficulty: QuizDeck["difficulty"] =
        data.difficulty === "Fondamental" || data.difficulty === "Avancé"
          ? data.difficulty
          : aiDifficulty;

      const nextQuiz: QuizDeck = {
        id: `quiz-ai-${now}`,
        title: String(data.title || aiChapter || `Quiz ${aiSubject}`),
        subject: String(data.subject || aiSubject),
        chapter: data.chapter ? String(data.chapter) : aiChapter || undefined,
        difficulty: parsedDifficulty,
        durationMinutes: estimateQuizDurationMinutes(
          parsedQuestions,
          parsedDifficulty
        ),
        questions: parsedQuestions,
        attemptsCount: 0,
        createdAt: now,
        updatedAt: now,
        isAiGenerated: true,
      };

      setQuizzes((prev) => [nextQuiz, ...prev]);
      setAiModalOpen(false);
      setAiChapter("");
      setAiSourceText("");
      setNotice(
        `Quiz « ${nextQuiz.title} » généré (${parsedQuestions.length} questions).`
      );
      onAwardXp?.(25);
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : "Erreur de génération."
      );
    } finally {
      setAiLoading(false);
    }
  };

  const openAllQuizzesExport = () => {
    if (quizzes.length === 0) return;
    const rows = quizzes.flatMap((qz) =>
      qz.questions.map((q, idx) => ({
        Quiz: qz.title,
        Matière: qz.subject,
        Numéro: idx + 1,
        Type: LEARNING_EXERCISE_LABELS[normalizeExerciseType(q.type)],
        Question: q.prompt,
        Réponse: q.correctAnswer,
      }))
    );
    const markdown = quizzes
      .map((qz) => quizToExportDoc(qz).markdown ?? "")
      .join("\n\n---\n\n");
    const bundleFiles = quizzes.map((qz, i) => ({
      name: `${String(i + 1).padStart(2, "0")}_${sanitizeFileName(qz.title)}.md`,
      content: quizToExportDoc(qz).markdown ?? "",
    }));
    const doc: ExportableDocument = {
      title: "Tous mes quiz",
      subtitle: `${quizzes.length} quiz · ${rows.length} question(s)`,
      category: "Export Quizz",
      content: markdown,
      markdown,
      rows,
      jsonPayload: quizzes,
      bundleFiles,
    };
    setExportTarget({
      doc,
      formats: inferSmartFormatsForDocument(doc, "quiz"),
    });
  };

  const primaryCtaCls =
    "inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-[11px] bg-[var(--foreground)] px-3.5 text-xs font-semibold text-[var(--background)] whitespace-nowrap transition-opacity hover:opacity-90";

  const PALETTE_DOTS = [
    "#3b82f6",
    "#10b981",
    "#f59e0b",
    "#a855f7",
    "#ec4899",
    "#06b6d4",
  ];

  // =========================================================================
  // FULL-SCREEN INTERACTIVE QUIZ PLAYER VIEW (Quitter + Progress Bar ONLY at top)
  // =========================================================================
  if (activeQuiz) {
    const pct = Math.round(
      (scoreCount / Math.max(activeQuiz.questions.length, 1)) * 100
    );
    const progressRatio = quizFinished
      ? 100
      : ((qIndex + (submittedCurrent ? 1 : 0)) /
          Math.max(activeQuiz.questions.length, 1)) *
        100;

    return (
      <div className="fixed inset-0 z-50 flex flex-col bg-[var(--background)] text-[var(--foreground)]">
        {/* Top Bar: ONLY Quitter + Progress bar */}
        <header className="flex shrink-0 items-center gap-4 border-b border-[var(--border-subtle)] px-5 py-3.5 sm:px-8">
          <button
            type="button"
            onClick={() => setActiveQuiz(null)}
            className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--foreground)] whitespace-nowrap transition-colors hover:border-[var(--border-strong)]"
          >
            <ArrowLeft className="size-3.5" />
            <span>Quitter</span>
          </button>

          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${progressRatio}%`,
                  backgroundColor: actionTheme.buttonBg,
                }}
              />
            </div>
            <span className="shrink-0 font-mono text-xs font-semibold text-[var(--foreground-muted)] tabular-nums">
              {quizFinished
                ? `${scoreCount}/${activeQuiz.questions.length}`
                : `${qIndex + 1}/${activeQuiz.questions.length}`}
            </span>
          </div>
        </header>

        {/* Centered Full-Screen Workspace */}
        <main className="no-scrollbar flex flex-1 flex-col items-center justify-center overflow-y-auto px-5 py-8 sm:px-8">
          <div className="w-full max-w-2xl">
            {quizFinished ? (() => {
              const illusionsCount = resultsLog.filter(
                (r) => !r.isCorrect && r.confidence === "sure"
              ).length;
              const fragileIndices = new Set(
                resultsLog
                  .filter((r) => !r.isCorrect || r.confidence === "guess")
                  .map((r) => r.questionIndex)
              );
              const replayQuestions = activeQuiz.questions.filter((_, idx) =>
                fragileIndices.has(idx)
              );
              const errorCount = resultsLog.filter((r) => !r.isCorrect).length;

              return (
                <div className="flex flex-col items-center justify-center gap-5 rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface)] p-8 text-center shadow-lg">
                  <div
                    className="grid size-14 place-items-center rounded-2xl"
                    style={{
                      backgroundColor: `rgba(${themeEdgeCss}, 0.16)`,
                      color: themeHex,
                    }}
                  >
                    <Award className="size-7" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-2xl font-bold">Quiz terminé</h2>
                    <p className="text-sm text-[var(--foreground-muted)]">
                      Score obtenu :{" "}
                      <strong className="font-mono text-[var(--foreground)]">
                        {scoreCount} / {activeQuiz.questions.length} ({pct}%)
                      </strong>
                    </p>
                  </div>

                  {/* Clean Diagnostic Summary */}
                  <div className="grid w-full max-w-md grid-cols-3 gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3 text-center text-xs">
                    <div>
                      <div className="font-mono text-base font-bold text-emerald-500 tabular-nums">
                        {scoreCount}
                      </div>
                      <div className="text-[11px] text-[var(--foreground-muted)]">
                        Réussies
                      </div>
                    </div>
                    <div>
                      <div className="font-mono text-base font-bold text-rose-500 tabular-nums">
                        {errorCount}
                      </div>
                      <div className="text-[11px] text-[var(--foreground-muted)]">
                        Erreurs
                      </div>
                    </div>
                    <div>
                      <div className="font-mono text-base font-bold text-amber-500 tabular-nums">
                        {illusionsCount}
                      </div>
                      <div className="text-[11px] text-[var(--foreground-muted)]">
                        Illusions de maîtrise
                      </div>
                    </div>
                  </div>

                  {rememberedCount > 0 && (
                    <p className="max-w-md text-sm leading-relaxed text-[var(--foreground)]">
                      {rememberedCount === 1
                        ? "Cette question a rejoint tes cartes « Mes erreurs ». Elle reviendra au bon moment."
                        : `Ces ${rememberedCount} questions ont rejoint tes cartes « Mes erreurs ». Elles reviendront au bon moment.`}
                    </p>
                  )}

                  {illusionsCount > 0 && (
                    <p className="max-w-md text-xs leading-relaxed text-[var(--foreground-muted)]">
                      Vous avez coché « Sûr » sur {illusionsCount} réponse
                      {illusionsCount > 1 ? "s" : ""} fausse
                      {illusionsCount > 1 ? "s" : ""}. Rejouez ces notions ciblées pour corriger vos réflexes d&apos;examen.
                    </p>
                  )}

                  <div className="flex flex-wrap justify-center gap-2.5">
                    {replayQuestions.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          startQuiz({
                            ...activeQuiz,
                            id: `${activeQuiz.id}-retry-${Date.now()}`,
                            title: `Reprise ciblée · ${activeQuiz.title}`,
                            questions: replayQuestions,
                          })
                        }
                        style={{
                          backgroundColor: actionTheme.buttonBg,
                          color: actionTheme.buttonText,
                        }}
                        className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-[11px] px-4 text-xs font-semibold whitespace-nowrap transition-opacity hover:opacity-90"
                      >
                        <RotateCcw className="size-3.5" />
                        <span>
                          Rejouer mes erreurs &amp; fragilités (
                          {replayQuestions.length})
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => startQuiz(activeQuiz)}
                      className={
                        replayQuestions.length > 0
                          ? "inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-[11px] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-4 text-xs font-semibold whitespace-nowrap text-[var(--foreground)]"
                          : primaryCtaCls
                      }
                    >
                      <RotateCcw className="size-3.5" />
                      <span>Recommencer tout</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveQuiz(null)}
                      className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-[11px] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-4 text-xs font-semibold whitespace-nowrap text-[var(--foreground)]"
                    >
                      <span>Quitter</span>
                    </button>
                  </div>
                </div>
              );
            })() : currentQuestion ? (
              <div className="space-y-5 rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface)] p-6 shadow-lg sm:p-8">
                {/* Format tag + optional hint toggle */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold tracking-wider text-[var(--foreground-muted)] uppercase">
                    {LEARNING_EXERCISE_LABELS[currentType]}
                  </span>
                  {currentQuestion.hint && !submittedCurrent && (
                    <button
                      type="button"
                      onClick={() => setShowHint((v) => !v)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                    >
                      <Lightbulb
                        className="size-3.5"
                        style={{ color: themeHex }}
                      />
                      <span>{showHint ? "Masquer l'indice" : "Indice"}</span>
                    </button>
                  )}
                </div>

                {showHint && currentQuestion.hint && (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-[var(--foreground)]">
                    <span className="font-semibold text-amber-500">
                      Indice :{" "}
                    </span>
                    <ScientificMarkdown content={currentQuestion.hint} />
                  </div>
                )}

                {/* Code or Formula block */}
                {currentType === "code_formula" &&
                  currentQuestion.codeOrFormula &&
                  (() => {
                    const snippet = currentQuestion.codeOrFormula.trim();
                    const lang = (currentQuestion.codeLanguage || "").toLowerCase();
                    const isCodeLang =
                      /python|js|javascript|ts|typescript|java|c\+\+|cpp|sql|html|css|bash|shell|json|algo|pseudo/.test(
                        lang
                      );
                    const isFormula =
                      !isCodeLang &&
                      (/math|formule|latex|tex|chim|phys|équat|equat|algèb|algeb|analy|prob|stat|calc/.test(
                        lang
                      ) ||
                        /\$|\\(?:ce|pu|frac|dfrac|sqrt|vec|overrightarrow|sum|int|prod|lim|alpha|beta|gamma|delta|theta|lambda|mu|pi|sigma|omega|leq|geq|neq|approx|times|cdot|pm|infty|mathbb|mathrm|mathbf|partial|nabla|forall|exists|in|notin|subset|rightarrow|Rightarrow|Leftrightarrow)|[\^_]\{?[a-zA-Z0-9+-]+\}?|[∑∫√πΔαβγθλμσω≤≥≠≈±×÷→⇒⇔∈∀∃]/.test(
                          snippet
                        ));
                    const hasDelimiters =
                      /\$\$[\s\S]*\$\$|\$[^$]+\$|\\\[[\s\S]*\\\]|\\\([\s\S]*\\\)/.test(
                        snippet
                      );
                    const mdFormula = hasDelimiters
                      ? snippet
                      : `$$\n${snippet}\n$$`;

                    return (
                      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4">
                        <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-[var(--foreground-faint)]">
                          <Code2 className="size-3.5" />
                          <span>
                            {currentQuestion.codeLanguage ||
                              (isFormula ? "Formule" : "Expression")}
                          </span>
                        </div>
                        {isFormula ? (
                          <div className="no-scrollbar overflow-x-auto text-sm leading-relaxed text-[var(--foreground)] sm:text-base">
                            <ScientificMarkdown content={mdFormula} />
                          </div>
                        ) : (
                          <pre className="no-scrollbar overflow-x-auto font-mono text-xs leading-relaxed text-[var(--foreground)] sm:text-sm">
                            <code>{currentQuestion.codeOrFormula}</code>
                          </pre>
                        )}
                      </div>
                    );
                  })()}

                {/* Prompt (or Cloze interactive sentence) */}
                {currentType === "cloze" &&
                currentClozeSegments.some((s) => s.type === "blank") ? (
                  <div className="space-y-4">
                    <div className="text-base leading-loose font-medium text-[var(--foreground)] sm:text-lg">
                      {(() => {
                        let blankIdx = -1;
                        return currentClozeSegments.map((seg, i) => {
                          if (seg.type === "text") {
                            return (
                              <span key={i} className="whitespace-pre-wrap">
                                <ScientificMarkdown inline content={seg.value} />
                              </span>
                            );
                          }
                          blankIdx += 1;
                          const idxSnapshot = blankIdx;
                          const val = clozeAnswers[idxSnapshot] ?? "";
                          const isBlankOk =
                            submittedCurrent &&
                            normalizeAnswerText(val) ===
                              normalizeAnswerText(seg.value);
                          return (
                            <span key={i} className="mx-1 inline-block align-baseline">
                              <input
                                type="text"
                                disabled={submittedCurrent}
                                value={val}
                                onChange={(e) => {
                                  const next = [...clozeAnswers];
                                  next[idxSnapshot] = e.target.value;
                                  setClozeAnswers(next);
                                }}
                                placeholder={`Mot ${idxSnapshot + 1}`}
                                className={`w-36 rounded-lg border px-2.5 py-0.5 text-center text-sm font-semibold focus:outline-none ${
                                  submittedCurrent
                                    ? isBlankOk
                                      ? "border-emerald-500/70 bg-emerald-500/12 text-emerald-500"
                                      : "border-rose-500/70 bg-rose-500/12 text-rose-500"
                                    : "border-[var(--border-strong)] bg-[var(--surface-elevated)] text-[var(--foreground)]"
                                }`}
                              />
                              {submittedCurrent && !isBlankOk && (
                                <span className="ml-1 text-xs font-semibold text-emerald-500">
                                  (<ScientificMarkdown inline content={seg.value} />)
                                </span>
                              )}
                            </span>
                          );
                        });
                      })()}
                    </div>
                  </div>
                ) : (
                  <div className="text-base leading-relaxed font-semibold text-[var(--foreground)] sm:text-lg">
                    <ScientificMarkdown content={currentQuestion.prompt} />
                  </div>
                )}

                {/* FORMAT: QCM / TRUE_FALSE */}
                {(currentType === "qcm" || currentType === "true_false") && (
                  <div
                    className={
                      currentType === "true_false"
                        ? "grid grid-cols-2 gap-3"
                        : "space-y-2.5"
                    }
                  >
                    {(
                      currentQuestion.options ??
                      (currentType === "true_false" ? ["Vrai", "Faux"] : [])
                    ).map((option, idx) => {
                      const expected =
                        currentType === "true_false" &&
                        typeof currentQuestion.isTrue === "boolean"
                          ? currentQuestion.isTrue
                            ? "Vrai"
                            : "Faux"
                          : typeof currentQuestion.correctIndex === "number" &&
                              currentQuestion.options?.[
                                currentQuestion.correctIndex
                              ]
                            ? currentQuestion.options[
                                currentQuestion.correctIndex
                              ]
                            : currentQuestion.correctAnswer;

                      const isPicked = selectedChoice === option;
                      const isRightOption =
                        normalizeAnswerText(option) ===
                        normalizeAnswerText(expected);

                      let borderClass = "border-[var(--border-subtle)]";
                      let bgClass = "bg-[var(--surface-elevated)]";
                      if (submittedCurrent) {
                        if (isRightOption) {
                          borderClass = "border-emerald-500/70";
                          bgClass = "bg-emerald-500/12";
                        } else if (isPicked && !isRightOption) {
                          borderClass = "border-rose-500/70";
                          bgClass = "bg-rose-500/12";
                        }
                      } else if (isPicked) {
                        borderClass = "border-[var(--border-strong)]";
                        bgClass = "bg-[var(--surface-subtle)]";
                      }

                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={submittedCurrent}
                          onClick={() => setSelectedChoice(option)}
                          className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left text-sm transition-colors ${borderClass} ${bgClass}`}
                        >
                          <div className="min-w-0 flex-1">
                            <ScientificMarkdown content={option} />
                          </div>
                          {submittedCurrent && isRightOption && (
                            <CheckCircle2 className="size-4 shrink-0 text-emerald-500" />
                          )}
                          {submittedCurrent && isPicked && !isRightOption && (
                            <XCircle className="size-4 shrink-0 text-rose-500" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* FORMAT: ORDERING */}
                {currentType === "ordering" && (
                  <div className="space-y-2">
                    {orderingItems.map((item, idx) => {
                      const expectedAtIdx =
                        currentQuestion.orderItems?.[idx] ?? "";
                      const slotRight =
                        submittedCurrent &&
                        normalizeAnswerText(item) ===
                          normalizeAnswerText(expectedAtIdx);
                      return (
                        <div
                          key={`${idx}-${item}`}
                          className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 text-sm ${
                            submittedCurrent
                              ? slotRight
                                ? "border-emerald-500/60 bg-emerald-500/10"
                                : "border-rose-500/60 bg-rose-500/10"
                              : "border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                          }`}
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-[var(--surface-subtle)] font-mono text-xs font-bold text-[var(--foreground-muted)]">
                              {idx + 1}
                            </span>
                            <div className="min-w-0 flex-1">
                              <ScientificMarkdown content={item} />
                            </div>
                          </div>
                          {!submittedCurrent && (
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => moveOrderingStep(idx, -1)}
                                aria-label="Monter"
                                className="cursor-pointer rounded-lg border border-[var(--border-subtle)] p-1.5 text-[var(--foreground-muted)] hover:text-[var(--foreground)] disabled:opacity-30"
                              >
                                <ArrowUp className="size-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === orderingItems.length - 1}
                                onClick={() => moveOrderingStep(idx, 1)}
                                aria-label="Descendre"
                                className="cursor-pointer rounded-lg border border-[var(--border-subtle)] p-1.5 text-[var(--foreground-muted)] hover:text-[var(--foreground)] disabled:opacity-30"
                              >
                                <ArrowDown className="size-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {submittedCurrent && !currentCorrect && (
                      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3.5 py-2 text-xs text-[var(--foreground-muted)]">
                        <strong className="text-[var(--foreground)]">
                          Ordre attendu :{" "}
                        </strong>
                        {(currentQuestion.orderItems ?? []).map((step, sIdx, arr) => (
                          <React.Fragment key={sIdx}>
                            <ScientificMarkdown inline content={step} />
                            {sIdx < arr.length - 1 && <span> → </span>}
                          </React.Fragment>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* FORMAT: MATCHING */}
                {currentType === "matching" &&
                  Array.isArray(currentQuestion.pairs) && (
                    <div className="space-y-3">
                      <p className="text-xs text-[var(--foreground-muted)]">
                        Sélectionnez un élément à gauche puis son correspondant à droite :
                      </p>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {/* Left column */}
                        <div className="space-y-2">
                          {currentQuestion.pairs.map((pair, idx) => {
                            const pickedRight = matchingPicks[idx];
                            const isSelected = matchingLeftIdx === idx;
                            const pairColor =
                              PALETTE_DOTS[idx % PALETTE_DOTS.length];
                            const isPairOk =
                              submittedCurrent &&
                              normalizeAnswerText(pickedRight ?? "") ===
                                normalizeAnswerText(pair.right);
                            return (
                              <button
                                key={idx}
                                type="button"
                                disabled={submittedCurrent}
                                onClick={() =>
                                  setMatchingLeftIdx(isSelected ? null : idx)
                                }
                                style={
                                  !submittedCurrent && isSelected
                                    ? { borderColor: pairColor }
                                    : undefined
                                }
                                className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-colors ${
                                  submittedCurrent
                                    ? isPairOk
                                      ? "border-emerald-500/60 bg-emerald-500/10"
                                      : "border-rose-500/60 bg-rose-500/10"
                                    : "border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                                }`}
                              >
                                <span className="flex min-w-0 items-center gap-2">
                                  <span
                                    className="size-2.5 shrink-0 rounded-full"
                                    style={{ backgroundColor: pairColor }}
                                  />
                                  <span className="min-w-0">
                                    <ScientificMarkdown inline content={pair.left} />
                                  </span>
                                </span>
                                {pickedRight && (
                                  <span className="max-w-[45%] rounded-md bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--foreground-muted)]">
                                    <ScientificMarkdown inline content={pickedRight} />
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>

                        {/* Right column */}
                        <div className="space-y-2">
                          {shuffledMatchingRights.map((rightText, rIdx) => {
                            const assignedLeftIdx = Object.entries(
                              matchingPicks
                            ).find(([, val]) => val === rightText)?.[0];
                            const assignedColor =
                              assignedLeftIdx !== undefined
                                ? PALETTE_DOTS[
                                    Number(assignedLeftIdx) % PALETTE_DOTS.length
                                  ]
                                : undefined;
                            return (
                              <button
                                key={rIdx}
                                type="button"
                                disabled={
                                  submittedCurrent || matchingLeftIdx === null
                                }
                                onClick={() => {
                                  if (matchingLeftIdx === null) return;
                                  setMatchingPicks((prev) => {
                                    const next = { ...prev };
                                    // Unassign rightText if previously paired elsewhere
                                    for (const k of Object.keys(next)) {
                                      if (next[Number(k)] === rightText) {
                                        delete next[Number(k)];
                                      }
                                    }
                                    next[matchingLeftIdx] = rightText;
                                    return next;
                                  });
                                  // Advance automatically to next unpaired left item
                                  const nextUnpaired =
                                    currentQuestion.pairs?.findIndex(
                                      (_, pIdx) =>
                                        pIdx !== matchingLeftIdx &&
                                        matchingPicks[pIdx] === undefined
                                    );
                                  setMatchingLeftIdx(
                                    nextUnpaired !== undefined &&
                                      nextUnpaired >= 0
                                      ? nextUnpaired
                                      : null
                                  );
                                }}
                                style={
                                  assignedColor
                                    ? { borderColor: `${assignedColor}88` }
                                    : undefined
                                }
                                className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2.5 text-left text-xs transition-colors hover:border-[var(--border-strong)] disabled:cursor-default`}
                              >
                                <span className="flex-1">
                                  <ScientificMarkdown inline content={rightText} />
                                </span>
                                {assignedColor && (
                                  <span
                                    className="size-2.5 shrink-0 rounded-full"
                                    style={{ backgroundColor: assignedColor }}
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                {/* FORMAT: QA / CODE_FORMULA / ADVANCED_STUDY (or fallback Cloze without {{}}) */}
                {(currentType === "qa" ||
                  currentType === "code_formula" ||
                  currentType === "advanced_study" ||
                  (currentType === "cloze" &&
                    !currentClozeSegments.some((s) => s.type === "blank"))) && (
                  <input
                    type="text"
                    disabled={submittedCurrent}
                    value={selectedChoice}
                    onChange={(e) => setSelectedChoice(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleValidateQuestion();
                    }}
                    placeholder="Saisissez votre réponse..."
                    className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-4 py-3 text-sm text-[var(--foreground)] focus:outline-none"
                  />
                )}

                {/* PRE-SUBMIT METACOGNITIVE CONFIDENCE BAR */}
                {!submittedCurrent && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3.5 py-2.5">
                    <span className="text-xs font-medium text-[var(--foreground-muted)]">
                      Votre degré de certitude avant validation :
                    </span>
                    <div
                      role="group"
                      aria-label="Confiance avant validation"
                      className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-0.5 text-[11.5px]"
                    >
                      {(
                        [
                          { id: "guess", label: "Je devine" },
                          { id: "hesitant", label: "Hésitant" },
                          { id: "sure", label: "Sûr" },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setConfidence(opt.id)}
                          className={`cursor-pointer rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                            confidence === opt.id
                              ? "bg-[var(--foreground)] text-[var(--background)]"
                              : "text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* 3-TAB DIAGNOSTIC FEEDBACK & EXPLANATION */}
                {submittedCurrent && (
                  <div
                    className={`space-y-3 rounded-2xl border p-4 text-xs leading-relaxed ${
                      currentCorrect
                        ? "border-emerald-500/35 bg-emerald-500/10"
                        : "border-rose-500/35 bg-rose-500/10"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="font-semibold">
                          {currentCorrect ? (
                            "Bonne réponse !"
                          ) : (
                            <>
                              {checkAnswer(selectedChoice, currentQuestion.correctAnswer) === "unsure"
                                ? "À toi de comparer. Réponse attendue :"
                                : "Réponse attendue :"}{" "}
                              <ScientificMarkdown
                                inline
                                content={currentQuestion.correctAnswer}
                              />
                            </>
                          )}
                        </div>
                        {!currentCorrect && confidence === "sure" && (
                          <div className="text-[11px] font-semibold text-amber-500">
                            Illusion de maîtrise détectée · Certitude élevée sur une notion à consolider
                          </div>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {!currentCorrect &&
                          (currentType === "qa" ||
                            currentType === "code_formula" ||
                            currentType === "advanced_study") && (
                            <button
                              type="button"
                              onClick={handleSelfApproveOpenAnswer}
                              className="cursor-pointer rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-500 hover:bg-emerald-500/25"
                            >
                              J&apos;avais juste
                            </button>
                          )}
                        {!currentCorrect && (
                          <button
                            type="button"
                            onClick={() => {
                              dispatchOpenInTableau({
                                subject: activeQuiz.subject,
                                title: activeQuiz.chapter || activeQuiz.title,
                                topic: activeQuiz.chapter || activeQuiz.title,
                                prompt: `Explique pas à pas et schématise avec légendes pourquoi la réponse à cette question est « ${currentQuestion.correctAnswer} » :\n\nQuestion : ${currentQuestion.prompt}\n\nPiège à éviter : ${currentQuestion.trap || "confusion conceptuelle"}`,
                                responseText: "",
                              });
                              setActiveQuiz(null);
                            }}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--foreground)] hover:opacity-85"
                          >
                            <Presentation
                              className="size-3.5"
                              style={{ color: themeHex }}
                            />
                            <span>Comprendre sur le Tableau</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* 3 Methodology Feedback Tabs */}
                    <div className="flex flex-wrap gap-1 border-b border-[var(--border-subtle)] pb-2">
                      {(
                        [
                          { id: "diagnostic", label: "Comprendre à fond" },
                          { id: "method", label: "Méthode d'exercice" },
                          { id: "trap", label: "Piège & Vérification" },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setFeedbackTab(tab.id)}
                          className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            feedbackTab === tab.id
                              ? "bg-[var(--foreground)] text-[var(--background)]"
                              : "bg-[var(--surface)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    {feedbackTab === "diagnostic" ? (
                      <div className="space-y-2">
                        {currentQuestion.errorCategory && !currentCorrect && (
                          <div className="text-[11px] font-medium text-[var(--foreground-muted)]">
                            Point d&apos;attention identifié :{" "}
                            <strong className="text-[var(--foreground)]">
                              {currentQuestion.errorCategory}
                            </strong>
                          </div>
                        )}
                        <ScientificMarkdown content={currentQuestion.explanation} />
                      </div>
                    ) : feedbackTab === "method" ? (
                      <div className="space-y-2">
                        <ScientificMarkdown
                          content={
                            currentQuestion.methodNote ||
                            `Démarche type en ${activeQuiz.subject} : ${resolveDisciplineProfile(activeQuiz.subject).pillars.join(" → ")}.`
                          }
                        />
                        {currentQuestion.hint && (
                          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-[11px]">
                            <strong>Réflexe de démarrage :</strong>{" "}
                            <ScientificMarkdown inline content={currentQuestion.hint} />
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-[11.5px] text-[var(--foreground)]">
                        <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-500" />
                        <div className="space-y-1">
                          <div className="font-semibold">
                            Hypothèses, cas limites &amp; piège à déjouer
                          </div>
                          <div>
                            <ScientificMarkdown
                              inline
                              content={
                                currentQuestion.trap ||
                                "Vérifiez toujours les hypothèses d'application, les unités, le signe et les cas limites avant de valider votre réponse."
                              }
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* ACTION FOOTER */}
                <div className="flex justify-end gap-2 pt-2">
                  {!submittedCurrent ? (
                    <button
                      type="button"
                      disabled={!canSubmitCurrent}
                      onClick={handleValidateQuestion}
                      className={`${primaryCtaCls} disabled:opacity-40`}
                    >
                      <Check className="size-3.5" />
                      <span>Valider</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleNextQuestion}
                      className={primaryCtaCls}
                    >
                      <span>
                        {qIndex + 1 >= activeQuiz.questions.length
                          ? "Voir le score"
                          : "Question suivante"}
                      </span>
                      <ArrowRight className="size-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </main>
      </div>
    );
  }

  // =========================================================================
  // LIBRARY VIEW (NO TOP SUBJECT CHIPS — CLEAN TOOLBAR + RAILTOC ON RIGHT)
  // =========================================================================
  return (
    <div className="relative flex h-full w-full flex-1 flex-col overflow-hidden bg-[var(--background)] text-[var(--foreground)]">
      {/* Single Unified Header Toolbar */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-[var(--border-subtle)] px-5 py-3 sm:px-7">
        <div className="flex items-center gap-2">{zoneSwitcher}</div>

        <div className="flex flex-wrap items-center gap-2">
        <ExpandingSearch
          items={searchItems}
          value={searchQuery}
          onValueChange={setSearchQuery}
          onSelect={(item) => {
            const found = quizzes.find((q) => q.id === item.id);
            if (found) startQuiz(found);
          }}
          placeholder="Rechercher un quiz…"
          emptyText="Aucun quiz trouvé"
          expandedWidth={280}
          collapsedWidth={40}
          anchor="end"
          themeMode={themeMode}
          accentRgb={themeEdgeCss}
          ariaLabel="Rechercher un quiz"
        />

        <ExpandOnHoverButton
          type="button"
          onClick={openAllQuizzesExport}
          icon={<Download className="size-3.5" />}
          label="Exporter"
          className="h-9 min-w-9 shrink-0 rounded-[11px] border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 text-xs font-semibold text-[var(--foreground)] hover:border-[var(--border-strong)] hover:px-3"
        />

        <button
          type="button"
          onClick={() => {
            if (onRequestAiQuiz) {
              onRequestAiQuiz();
            } else {
              setAiModalOpen(true);
            }
          }}
          style={{
            borderColor: `rgba(${themeEdgeCss}, 0.4)`,
            color: actionTheme.accentHex,
          }}
          className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-[11px] border bg-[var(--surface)] px-3 text-xs font-semibold whitespace-nowrap transition-opacity hover:opacity-85"
        >
          <Sparkles className="size-3.5 shrink-0" />
          <span>Générer par IA</span>
        </button>

        <ExpandOnHoverButton
          type="button"
          onClick={openCreateModal}
          icon={<Plus className="size-3.5" />}
          label="Nouveau quiz"
          className={`${primaryCtaCls} min-w-9 px-2.5 hover:px-3.5`}
        />

        <StudioInfoButton
          title="Statistiques des quiz"
          themeMode={themeMode}
          accentHex={themeHex}
          items={[
            {
              label: "Quiz disponibles",
              value: `${quizzes.length} quiz`,
              hint: `${stats.subjectsCount} matière${stats.subjectsCount > 1 ? "s" : ""}`,
            },
            {
              label: "Questions au total",
              value: `${stats.totalQuestions}`,
              hint: "8 formats d'exercices",
            },
            {
              label: "Score moyen",
              value: stats.avgBest !== null ? `${stats.avgBest}%` : "—",
              hint: "Sur quiz complétés",
            },
            {
              label: "Sessions réalisées",
              value: `${stats.totalAttempts}`,
              hint: "Entraînements chronométrés",
            },
          ]}
        />
        </div>
      </header>

      {notice && (
        <div className="mx-5 mt-3 flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-4 py-2 text-xs text-[var(--foreground)] sm:mx-7">
          <div className="flex items-center gap-2">
            <Check className="size-3.5" style={{ color: themeHex }} />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="cursor-pointer text-[var(--foreground-faint)] hover:text-[var(--foreground)]"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {/* Main Scrollable Content + Stationary Translucent Right RailToc */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <div
          ref={libraryScrollRef}
          className="no-scrollbar flex-1 space-y-6 overflow-y-auto px-5 py-6 sm:px-7 lg:pr-14"
        >
          {/* Mobile horizontal subject anchors */}
          {groupedQuizzes.length > 0 && (
            <div className="no-scrollbar flex items-center gap-2 overflow-x-auto lg:hidden">
              {groupedQuizzes.map((g) => (
                <button
                  key={g.anchorId}
                  type="button"
                  onClick={() => {
                    const el = document.getElementById(g.anchorId);
                    const scroller = libraryScrollRef.current;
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

          {/* Subject-Grouped Quizzes */}
          {groupedQuizzes.length === 0 ? (
            <div className="flex min-h-[240px] flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-strong)] p-8 text-center">
              <HelpCircle className="mb-2 size-7 text-[var(--foreground-faint)]" />
              <p className="text-sm font-medium text-[var(--foreground)]">
                Aucun quiz dans cette sélection
              </p>
              <button
                type="button"
                onClick={openCreateModal}
                className={`mt-4 ${primaryCtaCls}`}
              >
                <Plus className="size-3.5" />
                <span>Créer un quiz</span>
              </button>
            </div>
          ) : (
            <div className="space-y-9 pb-6">
              {groupedQuizzes.map((group) => (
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
                      {group.items.length}
                    </span>
                    <hr className="h-px flex-1 border-0 bg-[var(--border-subtle)]" />
                  </div>

                  <div className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {group.items.map((quiz) => {
                      const matchedSub = findMatchingSubjectColor(
                        quiz.subject,
                        storedSubjects
                      );
                      const bestPct = quiz.bestScorePercent ?? 0;

                      return (
                        <div
                          key={quiz.id}
                          id={slugAnchor("quiz-card", quiz.id)}
                          className="h-full min-w-0 scroll-mt-6"
                        >
                          <CourseDesignCard
                            themeMode={themeMode}
                            themePalette={themePalette}
                            data={{
                              id: quiz.id,
                              colorClass: resolveCardColorClassFromSubjects(
                                quiz.subject,
                                storedSubjects
                              ),
                              customAccentHex: matchedSub?.palette.b1,
                              date: formatQuizDate(
                                quiz.updatedAt ?? quiz.createdAt
                              ),
                              title: quiz.title,
                              description: quiz.chapter || quiz.subject,
                              precisionsHeading: "Précisions du quiz",
                              countMetaLabel: "Questions",
                              difficultyMetaLabel: "Niveau",
                              formatsMetaLabel: "Formats inclus",
                              editActionLabel: "Modifier le quiz",
                              menuAriaLabel: "Précisions et options du quiz",
                              cardCountLabel: `${quiz.questions.length} question${quiz.questions.length > 1 ? "s" : ""}`,
                              difficultyLabel: quiz.difficulty,
                              chapterLabel: quiz.chapter,
                              typesSummary: summarizeQuizFormats(quiz),
                              progressLabel: "Meilleur score",
                              progressPercent: `${bestPct}%`,
                              progressValue:
                                typeof quiz.bestScorePercent === "number"
                                  ? `${quiz.bestScorePercent}%`
                                  : "À tenter",
                              countdownText: `${quiz.questions.length} q. · ~${quiz.durationMinutes} min`,
                              actionLabel: "Lancer le quiz",
                              isValidated: bestPct >= 80,
                            }}
                            onCardClick={() => startQuiz(quiz)}
                            onStartTraining={() => startQuiz(quiz)}
                            onEdit={() => openEditModal(quiz)}
                            onExport={() => {
                              const doc = quizToExportDoc(quiz);
                              setExportTarget({
                                doc,
                                formats: inferSmartFormatsForDocument(doc, "quiz"),
                              });
                            }}
                            onDelete={() => handleDeleteQuiz(quiz.id)}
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

        {groupedQuizzes.length > 0 && (
          <CollapsibleRailToc
            items={tocItems}
            containerRef={libraryScrollRef}
            offset={24}
            title="Quizz"
            accentHex={themeHex}
          />
        )}
      </div>

      {/* MANUAL QUIZ CREATION / EDIT MODAL (COLOR-CODED, SUPPORTS ALL 8 FORMATS) */}
      {creatingQuiz && (() => {
        const questionTypeTone = (
          t: LearningExerciseType
        ): { badge: string; border: string; headerBg: string; dot: string } => {
          switch (t) {
            case "qcm":
              return {
                badge: isLight
                  ? "border-sky-200 bg-sky-100/90 text-sky-800"
                  : "border-sky-400/30 bg-sky-500/15 text-sky-200",
                border: isLight
                  ? "border-sky-200/90"
                  : "border-sky-400/22",
                headerBg: isLight
                  ? "bg-sky-50/90 border-sky-100"
                  : "bg-sky-500/[0.08] border-sky-400/15",
                dot: "bg-sky-500",
              };
            case "true_false":
              return {
                badge: isLight
                  ? "border-violet-200 bg-violet-100/90 text-violet-800"
                  : "border-violet-400/30 bg-violet-500/15 text-violet-200",
                border: isLight
                  ? "border-violet-200/90"
                  : "border-violet-400/22",
                headerBg: isLight
                  ? "bg-violet-50/90 border-violet-100"
                  : "bg-violet-500/[0.08] border-violet-400/15",
                dot: "bg-violet-500",
              };
            case "cloze":
              return {
                badge: isLight
                  ? "border-amber-200 bg-amber-100/90 text-amber-800"
                  : "border-amber-400/30 bg-amber-500/15 text-amber-200",
                border: isLight
                  ? "border-amber-200/90"
                  : "border-amber-400/22",
                headerBg: isLight
                  ? "bg-amber-50/90 border-amber-100"
                  : "bg-amber-500/[0.08] border-amber-400/15",
                dot: "bg-amber-500",
              };
            case "ordering":
              return {
                badge: isLight
                  ? "border-teal-200 bg-teal-100/90 text-teal-800"
                  : "border-teal-400/30 bg-teal-500/15 text-teal-200",
                border: isLight
                  ? "border-teal-200/90"
                  : "border-teal-400/22",
                headerBg: isLight
                  ? "bg-teal-50/90 border-teal-100"
                  : "bg-teal-500/[0.08] border-teal-400/15",
                dot: "bg-teal-500",
              };
            case "matching":
              return {
                badge: isLight
                  ? "border-indigo-200 bg-indigo-100/90 text-indigo-800"
                  : "border-indigo-400/30 bg-indigo-500/15 text-indigo-200",
                border: isLight
                  ? "border-indigo-200/90"
                  : "border-indigo-400/22",
                headerBg: isLight
                  ? "bg-indigo-50/90 border-indigo-100"
                  : "bg-indigo-500/[0.08] border-indigo-400/15",
                dot: "bg-indigo-500",
              };
            case "code_formula":
              return {
                badge: isLight
                  ? "border-cyan-200 bg-cyan-100/90 text-cyan-800"
                  : "border-cyan-400/30 bg-cyan-500/15 text-cyan-200",
                border: isLight
                  ? "border-cyan-200/90"
                  : "border-cyan-400/22",
                headerBg: isLight
                  ? "bg-cyan-50/90 border-cyan-100"
                  : "bg-cyan-500/[0.08] border-cyan-400/15",
                dot: "bg-cyan-500",
              };
            case "advanced_study":
              return {
                badge: isLight
                  ? "border-fuchsia-200 bg-fuchsia-100/90 text-fuchsia-800"
                  : "border-fuchsia-400/30 bg-fuchsia-500/15 text-fuchsia-200",
                border: isLight
                  ? "border-fuchsia-200/90"
                  : "border-fuchsia-400/22",
                headerBg: isLight
                  ? "bg-fuchsia-50/90 border-fuchsia-100"
                  : "bg-fuchsia-500/[0.08] border-fuchsia-400/15",
                dot: "bg-fuchsia-500",
              };
            default:
              return {
                badge: isLight
                  ? "border-emerald-200 bg-emerald-100/90 text-emerald-800"
                  : "border-emerald-400/30 bg-emerald-500/15 text-emerald-200",
                border: isLight
                  ? "border-emerald-200/90"
                  : "border-emerald-400/22",
                headerBg: isLight
                  ? "bg-emerald-50/90 border-emerald-100"
                  : "bg-emerald-500/[0.08] border-emerald-400/15",
                dot: "bg-emerald-500",
              };
          }
        };

        const difficultyTone =
          creatingQuiz.difficulty === "Fondamental"
            ? isLight
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-emerald-400/30 bg-emerald-500/12 text-emerald-200"
            : creatingQuiz.difficulty === "Avancé"
              ? isLight
                ? "border-rose-200 bg-rose-50 text-rose-800"
                : "border-rose-400/30 bg-rose-500/12 text-rose-200"
              : isLight
                ? "border-amber-200 bg-amber-50 text-amber-800"
                : "border-amber-400/30 bg-amber-500/12 text-amber-200";

        const moveQuestion = (index: number, direction: -1 | 1) => {
          const target = index + direction;
          if (target < 0 || target >= creatingQuiz.questions.length) return;
          const next = [...creatingQuiz.questions];
          const [moved] = next.splice(index, 1);
          next.splice(target, 0, moved);
          setCreatingQuiz({ ...creatingQuiz, questions: next });
        };

        const estimatedMin = estimateQuizDurationMinutes(
          creatingQuiz.questions,
          creatingQuiz.difficulty
        );

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-5"
            onClick={() => {
              setCreatingQuiz(null);
              setIsEditingExistingQuiz(false);
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-[26px] border shadow-2xl ${
                isLight
                  ? "border-slate-200 bg-[#f8f9fb] text-slate-900"
                  : "border-white/12 bg-[#111114] text-white"
              }`}
            >
              {/* Modal Top Header */}
              <div
                className={`flex shrink-0 items-center justify-between gap-3 border-b px-5 py-4 sm:px-6 ${
                  isLight
                    ? "border-slate-200/80 bg-white"
                    : "border-white/10 bg-[#16161a]"
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className={`grid size-9 shrink-0 place-items-center rounded-xl border ${
                      isLight
                        ? "border-sky-200 bg-sky-50 text-sky-600"
                        : "border-sky-400/25 bg-sky-500/15 text-sky-300"
                    }`}
                  >
                    <HelpCircle className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate text-[15.5px] font-bold tracking-tight">
                      {isEditingExistingQuiz
                        ? "Modifier le quiz"
                        : "Créer un nouveau quiz"}
                    </h3>
                    <p
                      className={`mt-0.5 text-[11.5px] tabular-nums ${
                        isLight ? "text-slate-500" : "text-white/55"
                      }`}
                    >
                      {creatingQuiz.questions.length}{" "}
                      {creatingQuiz.questions.length > 1
                        ? "questions"
                        : "question"}{" "}
                      · ~{estimatedMin} min · {creatingQuiz.difficulty}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Fermer l'éditeur de quiz"
                  onClick={() => {
                    setCreatingQuiz(null);
                    setIsEditingExistingQuiz(false);
                  }}
                  className={`grid size-8 shrink-0 cursor-pointer place-items-center rounded-full border transition-colors ${
                    isLight
                      ? "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                      : "border-white/10 bg-white/[0.04] text-white/70 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <X className="size-4" />
                </button>
              </div>

              {/* Scrollable Body */}
              <div className="no-scrollbar flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
                {/* Quiz Metadata Card */}
                <div
                  className={`grid grid-cols-1 gap-3.5 rounded-2xl border p-4 sm:grid-cols-6 ${
                    isLight
                      ? "border-slate-200/80 bg-white shadow-xs"
                      : "border-white/10 bg-[#16161a]"
                  }`}
                >
                  <div className="sm:col-span-4">
                    <label
                      className={`mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.06em] ${
                        isLight ? "text-slate-500" : "text-white/55"
                      }`}
                    >
                      Titre du quiz
                    </label>
                    <input
                      type="text"
                      value={creatingQuiz.title}
                      onChange={(e) =>
                        setCreatingQuiz({
                          ...creatingQuiz,
                          title: e.target.value,
                        })
                      }
                      placeholder="Ex. Probabilités conditionnelles"
                      className={`w-full rounded-xl border px-3 py-2 text-[13px] font-medium transition-colors focus:outline-none ${
                        isLight
                          ? "border-slate-200 bg-slate-50/70 text-slate-900 focus:border-sky-400 focus:bg-white"
                          : "border-white/10 bg-white/[0.04] text-white focus:border-sky-400/60 focus:bg-white/[0.06]"
                      }`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label
                      className={`mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.06em] ${
                        isLight ? "text-slate-500" : "text-white/55"
                      }`}
                    >
                      Matière
                    </label>
                    <select
                      value={creatingQuiz.subject}
                      onChange={(e) =>
                        setCreatingQuiz({
                          ...creatingQuiz,
                          subject: e.target.value,
                        })
                      }
                      className={`w-full rounded-xl border px-3 py-2 text-[13px] font-medium transition-colors focus:outline-none ${
                        isLight
                          ? "border-slate-200 bg-slate-50/70 text-slate-900 focus:border-sky-400 focus:bg-white"
                          : "border-white/10 bg-[#1e1e24] text-white focus:border-sky-400/60"
                      }`}
                    >
                      {subjectOptions.map((sub) => (
                        <option key={sub} value={sub}>
                          {sub}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-3">
                    <label
                      className={`mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.06em] ${
                        isLight ? "text-slate-500" : "text-white/55"
                      }`}
                    >
                      Chapitre
                    </label>
                    <input
                      type="text"
                      value={creatingQuiz.chapter ?? ""}
                      onChange={(e) =>
                        setCreatingQuiz({
                          ...creatingQuiz,
                          chapter: e.target.value,
                        })
                      }
                      placeholder="Ex. Analyse, Optique…"
                      className={`w-full rounded-xl border px-3 py-2 text-[12.5px] transition-colors focus:outline-none ${
                        isLight
                          ? "border-slate-200 bg-slate-50/70 text-slate-900 focus:border-sky-400 focus:bg-white"
                          : "border-white/10 bg-white/[0.04] text-white focus:border-sky-400/60 focus:bg-white/[0.06]"
                      }`}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label
                      className={`mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.06em] ${
                        isLight ? "text-slate-500" : "text-white/55"
                      }`}
                    >
                      Difficulté
                    </label>
                    <select
                      value={creatingQuiz.difficulty}
                      onChange={(e) =>
                        setCreatingQuiz({
                          ...creatingQuiz,
                          difficulty: e.target.value as QuizDeck["difficulty"],
                        })
                      }
                      className={`w-full rounded-xl border px-3 py-2 text-[12.5px] font-semibold transition-colors focus:outline-none ${difficultyTone}`}
                    >
                      <option value="Fondamental">Fondamental</option>
                      <option value="Intermédiaire">Intermédiaire</option>
                      <option value="Avancé">Avancé</option>
                    </select>
                  </div>
                </div>

                {/* Color Legend + Add Question Header */}
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <span className="text-[13px] font-bold">
                      Questions ({creatingQuiz.questions.length})
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
                        isLight ? "text-sky-700" : "text-sky-300"
                      }`}
                    >
                      <span className="size-2 rounded-full bg-sky-500" />
                      Énoncé
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
                        isLight ? "text-emerald-700" : "text-emerald-300"
                      }`}
                    >
                      <span className="size-2 rounded-full bg-emerald-500" />
                      Bonne réponse
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
                        isLight ? "text-amber-700" : "text-amber-300"
                      }`}
                    >
                      <span className="size-2 rounded-full bg-amber-500" />
                      Indice
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
                        isLight ? "text-rose-700" : "text-rose-300"
                      }`}
                    >
                      <span className="size-2 rounded-full bg-rose-500" />
                      Piège
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setCreatingQuiz({
                        ...creatingQuiz,
                        questions: [
                          ...creatingQuiz.questions,
                          {
                            id: `q-${Date.now()}`,
                            type: "qcm",
                            prompt: "",
                            options: ["", "", "", ""],
                            correctAnswer: "",
                            explanation: "",
                          },
                        ],
                      })
                    }
                    className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold transition-colors ${
                      isLight
                        ? "border-sky-300 bg-sky-50 text-sky-700 hover:bg-sky-100"
                        : "border-sky-400/35 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25"
                    }`}
                  >
                    <Plus className="size-3.5" />
                    <span>Ajouter une question</span>
                  </button>
                </div>

                {/* Question Cards */}
                <div className="space-y-4">
                  {creatingQuiz.questions.map((q, idx) => {
                    const qType = normalizeExerciseType(q.type);
                    const tone = questionTypeTone(qType);
                    return (
                      <div
                        key={q.id}
                        className={`overflow-hidden rounded-2xl border transition-colors ${tone.border} ${
                          isLight ? "bg-white shadow-xs" : "bg-[#16161a]"
                        }`}
                      >
                        {/* Colored Card Header Strip */}
                        <div
                          className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 ${tone.headerBg}`}
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11.5px] font-bold ${tone.badge}`}
                            >
                              <span
                                className={`size-1.5 rounded-full ${tone.dot}`}
                              />
                              Question {idx + 1}
                            </span>
                            <select
                              value={qType}
                              aria-label={`Type de la question ${idx + 1}`}
                              onChange={(e) => {
                                const nextType = normalizeExerciseType(
                                  e.target.value
                                );
                                const next = [...creatingQuiz.questions];
                                next[idx] = {
                                  ...q,
                                  type: nextType,
                                  options:
                                    nextType === "true_false"
                                      ? ["Vrai", "Faux"]
                                      : nextType === "qcm"
                                        ? q.options && q.options.length >= 2
                                          ? q.options
                                          : ["", "", "", ""]
                                        : undefined,
                                  orderItems:
                                    nextType === "ordering"
                                      ? q.orderItems &&
                                        q.orderItems.length >= 2
                                        ? q.orderItems
                                        : ["", "", ""]
                                      : undefined,
                                  pairs:
                                    nextType === "matching"
                                      ? q.pairs && q.pairs.length >= 2
                                        ? q.pairs
                                        : [
                                            { left: "", right: "" },
                                            { left: "", right: "" },
                                          ]
                                      : undefined,
                                  correctAnswer:
                                    nextType === "true_false"
                                      ? "Vrai"
                                      : q.correctAnswer,
                                };
                                setCreatingQuiz({
                                  ...creatingQuiz,
                                  questions: next,
                                });
                              }}
                              className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11.5px] font-semibold focus:outline-none ${
                                isLight
                                  ? "border-slate-200 bg-white text-slate-800"
                                  : "border-white/12 bg-[#1c1c22] text-white"
                              }`}
                            >
                              {ALL_LEARNING_EXERCISE_TYPES.map((t) => (
                                <option key={t} value={t}>
                                  {LEARNING_EXERCISE_LABELS[t]}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setMathQuizTarget({
                                  kind:
                                    qType === "code_formula"
                                      ? "formula"
                                      : "prompt",
                                  qIdx: idx,
                                });
                                setMathVocabOpen(true);
                              }}
                              className={`inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition-colors ${
                                isLight
                                  ? "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                                  : "border-white/12 bg-white/[0.06] text-white/85 hover:bg-white/12"
                              }`}
                            >
                              <Sigma
                                className="size-3"
                                style={{ color: themeHex }}
                              />
                              <span>Formule</span>
                            </button>
                            {creatingQuiz.questions.length > 1 && (
                              <>
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => moveQuestion(idx, -1)}
                                  aria-label="Monter la question"
                                  className={`grid size-7 cursor-pointer place-items-center rounded-lg border transition-colors disabled:cursor-not-allowed disabled:opacity-30 ${
                                    isLight
                                      ? "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                                      : "border-white/10 bg-white/[0.04] text-white/70 hover:bg-white/10"
                                  }`}
                                >
                                  <ArrowUp className="size-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    idx === creatingQuiz.questions.length - 1
                                  }
                                  onClick={() => moveQuestion(idx, 1)}
                                  aria-label="Descendre la question"
                                  className={`grid size-7 cursor-pointer place-items-center rounded-lg border transition-colors disabled:cursor-not-allowed disabled:opacity-30 ${
                                    isLight
                                      ? "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                                      : "border-white/10 bg-white/[0.04] text-white/70 hover:bg-white/10"
                                  }`}
                                >
                                  <ArrowDown className="size-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCreatingQuiz({
                                      ...creatingQuiz,
                                      questions: creatingQuiz.questions.filter(
                                        (_, i) => i !== idx
                                      ),
                                    })
                                  }
                                  aria-label="Supprimer cette question"
                                  className={`grid size-7 cursor-pointer place-items-center rounded-lg border transition-colors ${
                                    isLight
                                      ? "border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100"
                                      : "border-rose-400/25 bg-rose-500/12 text-rose-300 hover:bg-rose-500/25"
                                  }`}
                                >
                                  <Trash2 className="size-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Card Body — Color-Coded Pedagogical Zones */}
                        <div className="space-y-3 p-4">
                          {/* Énoncé (Sky) */}
                          <div
                            className={`rounded-xl border p-3 ${
                              isLight
                                ? "border-sky-200/80 bg-sky-50/55"
                                : "border-sky-400/20 bg-sky-500/[0.05]"
                            }`}
                          >
                            <label
                              className={`mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.06em] ${
                                isLight ? "text-sky-700" : "text-sky-300"
                              }`}
                            >
                              <span className="size-1.5 rounded-full bg-sky-500" />
                              Énoncé
                            </label>
                            <textarea
                              rows={2}
                              value={q.prompt}
                              onFocus={() =>
                                setMathQuizTarget({ kind: "prompt", qIdx: idx })
                              }
                              onChange={(e) => {
                                const next = [...creatingQuiz.questions];
                                next[idx] = { ...q, prompt: e.target.value };
                                setCreatingQuiz({
                                  ...creatingQuiz,
                                  questions: next,
                                });
                              }}
                              placeholder={
                                qType === "cloze"
                                  ? "Phrase avec {{mots}} à trouver entre doubles accolades…"
                                  : "Rédigez clairement la question…"
                              }
                              className={`w-full resize-y rounded-lg border px-3 py-2 text-[12.5px] leading-relaxed focus:outline-none ${
                                isLight
                                  ? "border-sky-200/80 bg-white text-slate-900 placeholder:text-slate-400 focus:border-sky-400"
                                  : "border-sky-400/20 bg-[#111115] text-white placeholder:text-white/35 focus:border-sky-400/55"
                              }`}
                            />
                          </div>

                          {/* Formule / Code (Cyan/Indigo) */}
                          {qType === "code_formula" && (
                            <div
                              className={`rounded-xl border p-3 ${
                                isLight
                                  ? "border-cyan-200/80 bg-cyan-50/55"
                                  : "border-cyan-400/20 bg-cyan-500/[0.05]"
                              }`}
                            >
                              <label
                                className={`mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.06em] ${
                                  isLight ? "text-cyan-800" : "text-cyan-300"
                                }`}
                              >
                                <Code2 className="size-3.5" />
                                Formule ou extrait de code
                              </label>
                              <textarea
                                rows={2}
                                value={q.codeOrFormula ?? ""}
                                onFocus={() =>
                                  setMathQuizTarget({
                                    kind: "formula",
                                    qIdx: idx,
                                  })
                                }
                                onChange={(e) => {
                                  const next = [...creatingQuiz.questions];
                                  next[idx] = {
                                    ...q,
                                    codeOrFormula: e.target.value,
                                  };
                                  setCreatingQuiz({
                                    ...creatingQuiz,
                                    questions: next,
                                  });
                                }}
                                placeholder="Ex. f(x) = e^{2x} - 3x ou code Python…"
                                className={`w-full rounded-lg border px-3 py-2 font-mono text-[12px] focus:outline-none ${
                                  isLight
                                    ? "border-cyan-200/80 bg-white text-slate-900 focus:border-cyan-400"
                                    : "border-cyan-400/20 bg-[#0d1015] text-cyan-100 focus:border-cyan-400/55"
                                }`}
                              />
                            </div>
                          )}

                          {/* QCM Choices with Direct Emerald Correct Answer Toggle */}
                          {qType === "qcm" && (
                            <div
                              className={`rounded-xl border p-3 ${
                                isLight
                                  ? "border-slate-200/90 bg-slate-50/60"
                                  : "border-white/10 bg-white/[0.025]"
                              }`}
                            >
                              <div className="mb-2 flex items-center justify-between gap-2">
                                <span
                                  className={`text-[11px] font-bold uppercase tracking-[0.06em] ${
                                    isLight ? "text-slate-600" : "text-white/65"
                                  }`}
                                >
                                  Propositions (cochez la bonne réponse)
                                </span>
                              </div>
                              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                {(q.options ?? ["", "", "", ""]).map(
                                  (opt, optIdx) => {
                                    const isMarkedCorrect =
                                      opt.trim().length > 0 &&
                                      q.correctAnswer.trim() === opt.trim();
                                    const letter = String.fromCharCode(
                                      65 + optIdx
                                    );
                                    return (
                                      <div
                                        key={optIdx}
                                        className={`flex items-center gap-2 rounded-xl border px-2 py-1.5 transition-colors ${
                                          isMarkedCorrect
                                            ? isLight
                                              ? "border-emerald-400 bg-emerald-50"
                                              : "border-emerald-400/50 bg-emerald-500/12"
                                            : isLight
                                              ? "border-slate-200 bg-white"
                                              : "border-white/10 bg-[#111115]"
                                        }`}
                                      >
                                        <button
                                          type="button"
                                          disabled={!opt.trim()}
                                          onClick={() => {
                                            const next = [
                                              ...creatingQuiz.questions,
                                            ];
                                            next[idx] = {
                                              ...q,
                                              correctAnswer: opt.trim(),
                                            };
                                            setCreatingQuiz({
                                              ...creatingQuiz,
                                              questions: next,
                                            });
                                          }}
                                          aria-label={`Marquer l'option ${letter} comme bonne réponse`}
                                          title={
                                            isMarkedCorrect
                                              ? "Bonne réponse sélectionnée"
                                              : "Définir comme bonne réponse"
                                          }
                                          className={`grid size-6 shrink-0 cursor-pointer place-items-center rounded-full border text-[10.5px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                                            isMarkedCorrect
                                              ? "border-emerald-500 bg-emerald-500 text-white"
                                              : isLight
                                                ? "border-slate-300 bg-slate-50 text-slate-600 hover:border-emerald-400 hover:text-emerald-700"
                                                : "border-white/20 bg-white/[0.05] text-white/70 hover:border-emerald-400/60 hover:text-emerald-300"
                                          }`}
                                        >
                                          {isMarkedCorrect ? (
                                            <Check className="size-3.5 stroke-[2.8]" />
                                          ) : (
                                            letter
                                          )}
                                        </button>
                                        <input
                                          type="text"
                                          value={opt}
                                          onChange={(e) => {
                                            const nextOpts = [
                                              ...(q.options ?? [
                                                "",
                                                "",
                                                "",
                                                "",
                                              ]),
                                            ];
                                            const prevVal = nextOpts[optIdx];
                                            nextOpts[optIdx] = e.target.value;
                                            const next = [
                                              ...creatingQuiz.questions,
                                            ];
                                            next[idx] = {
                                              ...q,
                                              options: nextOpts,
                                              correctAnswer:
                                                q.correctAnswer ===
                                                  prevVal.trim() &&
                                                prevVal.trim().length > 0
                                                  ? e.target.value.trim()
                                                  : q.correctAnswer,
                                            };
                                            setCreatingQuiz({
                                              ...creatingQuiz,
                                              questions: next,
                                            });
                                          }}
                                          placeholder={`Option ${letter}`}
                                          className="min-w-0 flex-1 bg-transparent text-[12.5px] focus:outline-none"
                                        />
                                      </div>
                                    );
                                  }
                                )}
                              </div>
                            </div>
                          )}

                          {/* Vrai / Faux Direct Toggle */}
                          {qType === "true_false" && (
                            <div
                              className={`flex flex-wrap items-center gap-2 rounded-xl border p-3 ${
                                isLight
                                  ? "border-violet-200/80 bg-violet-50/45"
                                  : "border-violet-400/20 bg-violet-500/[0.05]"
                              }`}
                            >
                              <span
                                className={`mr-1 text-[11px] font-bold uppercase tracking-[0.06em] ${
                                  isLight
                                    ? "text-violet-700"
                                    : "text-violet-300"
                                }`}
                              >
                                Bonne réponse :
                              </span>
                              {["Vrai", "Faux"].map((choice) => {
                                const selected =
                                  q.correctAnswer.trim().toLowerCase() ===
                                  choice.toLowerCase();
                                return (
                                  <button
                                    key={choice}
                                    type="button"
                                    onClick={() => {
                                      const next = [...creatingQuiz.questions];
                                      next[idx] = {
                                        ...q,
                                        correctAnswer: choice,
                                      };
                                      setCreatingQuiz({
                                        ...creatingQuiz,
                                        questions: next,
                                      });
                                    }}
                                    className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-4 text-[12px] font-semibold transition-colors ${
                                      selected
                                        ? "border-emerald-500 bg-emerald-500 text-white"
                                        : isLight
                                          ? "border-slate-200 bg-white text-slate-700 hover:border-emerald-300"
                                          : "border-white/12 bg-white/[0.04] text-white/75 hover:border-emerald-400/40"
                                    }`}
                                  >
                                    {selected && (
                                      <Check className="size-3.5 stroke-[2.6]" />
                                    )}
                                    <span>{choice}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {/* Ordering (Teal) */}
                          {qType === "ordering" && (
                            <div
                              className={`space-y-2 rounded-xl border p-3 ${
                                isLight
                                  ? "border-teal-200/80 bg-teal-50/45"
                                  : "border-teal-400/20 bg-teal-500/[0.05]"
                              }`}
                            >
                              <div
                                className={`text-[11px] font-bold uppercase tracking-[0.06em] ${
                                  isLight ? "text-teal-800" : "text-teal-300"
                                }`}
                              >
                                Étapes dans le bon ordre (du haut vers le bas)
                              </div>
                              {(q.orderItems ?? ["", "", ""]).map(
                                (step, sIdx) => (
                                  <div
                                    key={sIdx}
                                    className="flex items-center gap-2"
                                  >
                                    <span
                                      className={`grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-bold ${
                                        isLight
                                          ? "bg-teal-100 text-teal-800"
                                          : "bg-teal-500/20 text-teal-200"
                                      }`}
                                    >
                                      {sIdx + 1}
                                    </span>
                                    <input
                                      type="text"
                                      value={step}
                                      onChange={(e) => {
                                        const nextSteps = [
                                          ...(q.orderItems ?? ["", "", ""]),
                                        ];
                                        nextSteps[sIdx] = e.target.value;
                                        const next = [
                                          ...creatingQuiz.questions,
                                        ];
                                        next[idx] = {
                                          ...q,
                                          orderItems: nextSteps,
                                        };
                                        setCreatingQuiz({
                                          ...creatingQuiz,
                                          questions: next,
                                        });
                                      }}
                                      placeholder={`Étape ${sIdx + 1}`}
                                      className={`w-full rounded-lg border px-3 py-1.5 text-[12.5px] focus:outline-none ${
                                        isLight
                                          ? "border-teal-200/80 bg-white focus:border-teal-400"
                                          : "border-teal-400/20 bg-[#111115] focus:border-teal-400/55"
                                      }`}
                                    />
                                  </div>
                                )
                              )}
                            </div>
                          )}

                          {/* Matching (Indigo) */}
                          {qType === "matching" && (
                            <div
                              className={`space-y-2 rounded-xl border p-3 ${
                                isLight
                                  ? "border-indigo-200/80 bg-indigo-50/45"
                                  : "border-indigo-400/20 bg-indigo-500/[0.05]"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`text-[11px] font-bold uppercase tracking-[0.06em] ${
                                    isLight
                                      ? "text-indigo-800"
                                      : "text-indigo-300"
                                  }`}
                                >
                                  Paires à associer
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const next = [...creatingQuiz.questions];
                                    next[idx] = {
                                      ...q,
                                      pairs: [
                                        ...(q.pairs ?? []),
                                        { left: "", right: "" },
                                      ],
                                    };
                                    setCreatingQuiz({
                                      ...creatingQuiz,
                                      questions: next,
                                    });
                                  }}
                                  className={`cursor-pointer text-[11.5px] font-semibold hover:underline ${
                                    isLight
                                      ? "text-indigo-700"
                                      : "text-indigo-300"
                                  }`}
                                >
                                  + Ajouter une paire
                                </button>
                              </div>
                              {(
                                q.pairs ?? [
                                  { left: "", right: "" },
                                  { left: "", right: "" },
                                ]
                              ).map((pair, pIdx) => (
                                <div
                                  key={pIdx}
                                  className="grid grid-cols-[1fr_auto_1fr] items-center gap-2"
                                >
                                  <input
                                    type="text"
                                    value={pair.left}
                                    onChange={(e) => {
                                      const nextPairs = [...(q.pairs ?? [])];
                                      nextPairs[pIdx] = {
                                        ...pair,
                                        left: e.target.value,
                                      };
                                      const next = [...creatingQuiz.questions];
                                      next[idx] = { ...q, pairs: nextPairs };
                                      setCreatingQuiz({
                                        ...creatingQuiz,
                                        questions: next,
                                      });
                                    }}
                                    placeholder={`Élément A${pIdx + 1}`}
                                    className={`rounded-lg border px-3 py-1.5 text-[12.5px] focus:outline-none ${
                                      isLight
                                        ? "border-indigo-200/80 bg-white focus:border-indigo-400"
                                        : "border-indigo-400/20 bg-[#111115] focus:border-indigo-400/55"
                                    }`}
                                  />
                                  <span
                                    className={`text-xs font-bold ${
                                      isLight
                                        ? "text-indigo-400"
                                        : "text-indigo-300/60"
                                    }`}
                                  >
                                    ↔
                                  </span>
                                  <input
                                    type="text"
                                    value={pair.right}
                                    onChange={(e) => {
                                      const nextPairs = [...(q.pairs ?? [])];
                                      nextPairs[pIdx] = {
                                        ...pair,
                                        right: e.target.value,
                                      };
                                      const next = [...creatingQuiz.questions];
                                      next[idx] = { ...q, pairs: nextPairs };
                                      setCreatingQuiz({
                                        ...creatingQuiz,
                                        questions: next,
                                      });
                                    }}
                                    placeholder={`Correspondant B${pIdx + 1}`}
                                    className={`rounded-lg border px-3 py-1.5 text-[12.5px] focus:outline-none ${
                                      isLight
                                        ? "border-indigo-200/80 bg-white focus:border-indigo-400"
                                        : "border-indigo-400/20 bg-[#111115] focus:border-indigo-400/55"
                                    }`}
                                  />
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Correct Answer (Emerald) + Explanation (Soft Emerald/Teal) */}
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            {qType !== "ordering" &&
                              qType !== "matching" &&
                              qType !== "cloze" &&
                              qType !== "true_false" && (
                                <div
                                  className={`rounded-xl border p-3 ${
                                    isLight
                                      ? "border-emerald-200/90 bg-emerald-50/55"
                                      : "border-emerald-400/22 bg-emerald-500/[0.06]"
                                  }`}
                                >
                                  <label
                                    className={`mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.06em] ${
                                      isLight
                                        ? "text-emerald-800"
                                        : "text-emerald-300"
                                    }`}
                                  >
                                    <CheckCircle2 className="size-3.5" />
                                    Bonne réponse exacte
                                  </label>
                                  <input
                                    type="text"
                                    value={q.correctAnswer}
                                    onChange={(e) => {
                                      const next = [...creatingQuiz.questions];
                                      next[idx] = {
                                        ...q,
                                        correctAnswer: e.target.value,
                                      };
                                      setCreatingQuiz({
                                        ...creatingQuiz,
                                        questions: next,
                                      });
                                    }}
                                    placeholder={
                                      qType === "qcm"
                                        ? "Cochez une option ou saisissez la réponse"
                                        : "Réponse attendue…"
                                    }
                                    className={`w-full rounded-lg border px-3 py-1.5 text-[12.5px] font-medium focus:outline-none ${
                                      isLight
                                        ? "border-emerald-200 bg-white text-slate-900 focus:border-emerald-500"
                                        : "border-emerald-400/25 bg-[#0f1613] text-emerald-50 focus:border-emerald-400/60"
                                    }`}
                                  />
                                </div>
                              )}

                            <div
                              className={`rounded-xl border p-3 ${
                                isLight
                                  ? "border-teal-200/80 bg-teal-50/40"
                                  : "border-teal-400/18 bg-teal-500/[0.04]"
                              } ${
                                qType === "ordering" ||
                                qType === "matching" ||
                                qType === "cloze" ||
                                qType === "true_false"
                                  ? "sm:col-span-2"
                                  : ""
                              }`}
                            >
                              <label
                                className={`mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.06em] ${
                                  isLight ? "text-teal-800" : "text-teal-300"
                                }`}
                              >
                                Explication pédagogique
                              </label>
                              <input
                                type="text"
                                value={q.explanation}
                                onChange={(e) => {
                                  const next = [...creatingQuiz.questions];
                                  next[idx] = {
                                    ...q,
                                    explanation: e.target.value,
                                  };
                                  setCreatingQuiz({
                                    ...creatingQuiz,
                                    questions: next,
                                  });
                                }}
                                placeholder="Pourquoi cette réponse est-elle correcte ?"
                                className={`w-full rounded-lg border px-3 py-1.5 text-[12.5px] focus:outline-none ${
                                  isLight
                                    ? "border-teal-200/80 bg-white text-slate-900 focus:border-teal-400"
                                    : "border-teal-400/20 bg-[#111115] text-white focus:border-teal-400/55"
                                }`}
                              />
                            </div>
                          </div>

                          {/* Hint (Amber) & Trap (Rose) */}
                          {qType === "advanced_study" && (
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              <div
                                className={`rounded-xl border p-3 ${
                                  isLight
                                    ? "border-amber-200/90 bg-amber-50/60"
                                    : "border-amber-400/22 bg-amber-500/[0.06]"
                                }`}
                              >
                                <label
                                  className={`mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.06em] ${
                                    isLight
                                      ? "text-amber-800"
                                      : "text-amber-300"
                                  }`}
                                >
                                  <Lightbulb className="size-3.5" />
                                  Indice (optionnel)
                                </label>
                                <input
                                  type="text"
                                  value={q.hint ?? ""}
                                  onChange={(e) => {
                                    const next = [...creatingQuiz.questions];
                                    next[idx] = { ...q, hint: e.target.value };
                                    setCreatingQuiz({
                                      ...creatingQuiz,
                                      questions: next,
                                    });
                                  }}
                                  placeholder="Piste pour débloquer l'élève…"
                                  className={`w-full rounded-lg border px-3 py-1.5 text-[12.5px] focus:outline-none ${
                                    isLight
                                      ? "border-amber-200 bg-white text-slate-900 focus:border-amber-400"
                                      : "border-amber-400/22 bg-[#17130d] text-amber-50 focus:border-amber-400/55"
                                  }`}
                                />
                              </div>
                              <div
                                className={`rounded-xl border p-3 ${
                                  isLight
                                    ? "border-rose-200/90 bg-rose-50/60"
                                    : "border-rose-400/22 bg-rose-500/[0.06]"
                                }`}
                              >
                                <label
                                  className={`mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.06em] ${
                                    isLight ? "text-rose-800" : "text-rose-300"
                                  }`}
                                >
                                  <AlertTriangle className="size-3.5" />
                                  Piège classique (optionnel)
                                </label>
                                <input
                                  type="text"
                                  value={q.trap ?? ""}
                                  onChange={(e) => {
                                    const next = [...creatingQuiz.questions];
                                    next[idx] = { ...q, trap: e.target.value };
                                    setCreatingQuiz({
                                      ...creatingQuiz,
                                      questions: next,
                                    });
                                  }}
                                  placeholder="Erreur fréquente à éviter…"
                                  className={`w-full rounded-lg border px-3 py-1.5 text-[12.5px] focus:outline-none ${
                                    isLight
                                      ? "border-rose-200 bg-white text-slate-900 focus:border-rose-400"
                                      : "border-rose-400/22 bg-[#180f12] text-rose-50 focus:border-rose-400/55"
                                  }`}
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Sticky Footer */}
              <div
                className={`flex shrink-0 items-center justify-between gap-3 border-t px-5 py-3.5 sm:px-6 ${
                  isLight
                    ? "border-slate-200/80 bg-white"
                    : "border-white/10 bg-[#16161a]"
                }`}
              >
                <span
                  className={`hidden text-[11.5px] tabular-nums sm:inline ${
                    isLight ? "text-slate-500" : "text-white/50"
                  }`}
                >
                  {creatingQuiz.questions.length}{" "}
                  {creatingQuiz.questions.length > 1 ? "questions" : "question"}{" "}
                  prêtes · durée estimée ~{estimatedMin} min
                </span>
                <div className="ml-auto flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCreatingQuiz(null);
                      setIsEditingExistingQuiz(false);
                    }}
                    className={`cursor-pointer rounded-xl border px-4 py-2 text-xs font-medium transition-colors ${
                      isLight
                        ? "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        : "border-white/12 bg-white/[0.04] text-white/80 hover:bg-white/10"
                    }`}
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveManualQuiz}
                    disabled={!creatingQuiz.title.trim()}
                    className={`${primaryCtaCls} disabled:opacity-40`}
                  >
                    <Check className="size-3.5" />
                    <span>Enregistrer le quiz</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* FALLBACK AI QUIZ MODAL */}
      {aiModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => !aiLoading && setAiModalOpen(false)}
        >
          <form
            onSubmit={handleGenerateAiQuiz}
            onClick={(e) => e.stopPropagation()}
            className="flex w-full max-w-lg flex-col gap-4 rounded-[24px] border border-[var(--border-strong)] bg-[var(--surface)] p-6 text-[var(--foreground)] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="size-4" style={{ color: themeHex }} />
                <h3 className="text-base font-bold">Générer un quiz par IA</h3>
              </div>
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => setAiModalOpen(false)}
                className="cursor-pointer rounded-full p-1 text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)]"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-[var(--foreground-muted)]">
                  Matière
                </label>
                <select
                  value={aiSubject}
                  onChange={(e) => setAiSubject(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-xs"
                >
                  {subjectOptions.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--foreground-muted)]">
                  Questions
                </label>
                <input
                  type="number"
                  min={3}
                  max={15}
                  value={aiCount}
                  onChange={(e) => setAiCount(Number(e.target.value) || 6)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--foreground-muted)]">
                  Chapitre ou thème
                </label>
                <input
                  type="text"
                  value={aiChapter}
                  onChange={(e) => setAiChapter(e.target.value)}
                  placeholder="Ex. Ondes et interférences…"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--foreground-muted)]">
                  Difficulté
                </label>
                <select
                  value={aiDifficulty}
                  onChange={(e) =>
                    setAiDifficulty(
                      e.target.value as
                        | "Fondamental"
                        | "Intermédiaire"
                        | "Avancé"
                    )
                  }
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-xs"
                >
                  <option value="Fondamental">Fondamental</option>
                  <option value="Intermédiaire">Intermédiaire</option>
                  <option value="Avancé">Avancé</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--foreground-muted)]">
                Notes de cours ou notions cibles (optionnel)
              </label>
              <textarea
                rows={4}
                value={aiSourceText}
                onChange={(e) => setAiSourceText(e.target.value)}
                placeholder="Collez un passage de cours ou précisez les notions à tester..."
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-xs"
              />
            </div>

            {aiError && (
              <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
                {aiError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => setAiModalOpen(false)}
                className="cursor-pointer rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={aiLoading}
                className={primaryCtaCls}
              >
                {aiLoading ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    <span>Génération…</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="size-3.5" />
                    <span>Générer le quiz</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      <DocumentDownloadModal
        open={Boolean(exportTarget)}
        documentData={exportTarget?.doc ?? null}
        formats={exportTarget?.formats ?? []}
        accentHex={themeHex}
        onClose={() => setExportTarget(null)}
      />

      <MathFormulaModal
        open={mathVocabOpen}
        accentHex={themeHex}
        insertButtonLabel={
          creatingQuiz && mathQuizTarget ? "Insérer" : "Copier la formule"
        }
        onClose={() => setMathVocabOpen(false)}
        onInsert={(latexVal, displayModeVal) => {
          const snippet = displayModeVal
            ? `\n$$\n${latexVal}\n$$\n`
            : `$${latexVal}$`;
          if (creatingQuiz && mathQuizTarget && "qIdx" in mathQuizTarget) {
            setCreatingQuiz((prev) => {
              if (!prev) return prev;
              const next = [...prev.questions];
              const targetQ = next[mathQuizTarget.qIdx];
              if (!targetQ) return prev;
              if (mathQuizTarget.kind === "formula") {
                next[mathQuizTarget.qIdx] = {
                  ...targetQ,
                  codeOrFormula: targetQ.codeOrFormula
                    ? `${targetQ.codeOrFormula} ${snippet}`
                    : snippet,
                };
              } else {
                next[mathQuizTarget.qIdx] = {
                  ...targetQ,
                  prompt: targetQ.prompt
                    ? `${targetQ.prompt} ${snippet}`
                    : snippet,
                };
              }
              return { ...prev, questions: next };
            });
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

export default QuizStudio;
