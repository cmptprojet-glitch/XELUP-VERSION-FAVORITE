"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Layers,
  Lightbulb,
  List,
  Play,
  X,
} from "lucide-react";
import { ScientificMarkdown } from "./ScientificMarkdown";
import {
  LEARNING_EXERCISE_LABELS,
  normalizeExerciseType,
  type QuizDeck,
  type QuizQuestionItem,
} from "../types/learningSpace";
import {
  getThemeActionColors,
  SIDEBAR_THEME_PRESETS,
  type SidebarThemePalette,
} from "../types/sidebarTheme";
import { type ColorThemeMode } from "../types/themeMode";

export interface QuizPreviewModalProps {
  open: boolean;
  quiz: QuizDeck | null;
  themePalette?: SidebarThemePalette;
  themeMode?: ColorThemeMode;
  onClose: () => void;
  onLaunchQuiz: (quiz: QuizDeck) => void;
}

function difficultyBadgeStyle(difficulty: string, isLight: boolean) {
  const low = difficulty.toLowerCase();
  if (low.includes("avanc")) {
    return isLight
      ? "border-rose-500/35 bg-rose-500/10 text-rose-700"
      : "border-rose-400/35 bg-rose-400/12 text-rose-300";
  }
  if (low.includes("fond")) {
    return isLight
      ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700"
      : "border-emerald-400/35 bg-emerald-400/12 text-emerald-300";
  }
  return isLight
    ? "border-sky-500/35 bg-sky-500/10 text-sky-700"
    : "border-sky-400/35 bg-sky-400/12 text-sky-300";
}

function QuizQuestionInspectCard({
  question,
  idx,
  isLight,
}: {
  question: QuizQuestionItem;
  idx: number;
  isLight: boolean;
}) {
  const normType = normalizeExerciseType(question.type);
  const typeLabel = LEARNING_EXERCISE_LABELS[normType] ?? "Question";
  const displayPrompt =
    normType === "cloze"
      ? question.prompt.replace(/\{\{([^}]+)\}\}/g, "`[ $1 ]`")
      : question.prompt;

  return (
    <article
      className={`overflow-hidden rounded-2xl border ${
        isLight
          ? "border-black/10 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
          : "border-white/10 bg-[#17181f]"
      }`}
    >
      {/* Question Header Strip */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2 ${
          isLight
            ? "border-black/6 bg-black/[0.015]"
            : "border-white/6 bg-white/[0.02]"
        }`}
      >
        <div className="flex items-center gap-1.5">
          <span
            className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider uppercase tabular-nums ${
              isLight
                ? "border-black/10 bg-white text-[#12141a]/80"
                : "border-white/12 bg-white/[0.06] text-white/85"
            }`}
          >
            Question {String(idx + 1).padStart(2, "0")}
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[9.5px] font-semibold tracking-wider uppercase ${
              isLight
                ? "bg-black/[0.05] text-[#12141a]/65"
                : "bg-white/[0.06] text-white/65"
            }`}
          >
            {typeLabel}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 p-3">
        {/* Énoncé Panel */}
        <div
          className={`rounded-xl border px-3.5 py-2.5 ${
            isLight
              ? "border-sky-500/25 bg-sky-500/[0.05]"
              : "border-sky-400/25 bg-sky-500/[0.08]"
          }`}
        >
          <div className="mb-1.5 flex items-center gap-1.5">
            <span
              className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[9.5px] font-bold tracking-wider uppercase ${
                isLight
                  ? "border-sky-600/25 bg-sky-500/12 text-sky-700"
                  : "border-sky-400/35 bg-sky-400/15 text-sky-300"
              }`}
            >
              Énoncé
            </span>
          </div>
          <ScientificMarkdown
            content={displayPrompt}
            compact
            className="text-[12.5px] font-medium leading-relaxed text-[var(--foreground)]"
          />

          {/* QCM / True-False Choices */}
          {Array.isArray(question.options) && question.options.length > 0 && (
            <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {question.options.map((opt, oIdx) => {
                const isCorrectOpt =
                  (typeof question.correctIndex === "number" &&
                    question.correctIndex === oIdx) ||
                  (normType === "true_false" &&
                    ((question.isTrue === true && oIdx === 0) ||
                      (question.isTrue === false && oIdx === 1)));
                return (
                  <div
                    key={oIdx}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                      isCorrectOpt
                        ? isLight
                          ? "border-emerald-600/35 bg-emerald-500/12 font-semibold text-emerald-800"
                          : "border-emerald-400/35 bg-emerald-500/15 font-semibold text-emerald-200"
                        : isLight
                          ? "border-black/10 bg-white/80 text-[#12141a]/80"
                          : "border-white/10 bg-black/20 text-white/75"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <ScientificMarkdown content={opt} compact />
                    </div>
                    {isCorrectOpt && <Check className="size-3.5 shrink-0" />}
                  </div>
                );
              })}
            </div>
          )}

          {/* Code / Formula Snippet */}
          {question.codeOrFormula && (
            <div
              className={`mt-2.5 rounded-lg border p-2.5 ${
                isLight
                  ? "border-black/10 bg-white/85"
                  : "border-white/10 bg-black/30"
              }`}
            >
              <ScientificMarkdown content={question.codeOrFormula} compact />
            </div>
          )}

          {/* Ordering Items */}
          {Array.isArray(question.orderItems) && question.orderItems.length > 0 && (
            <ol className="mt-2.5 space-y-1">
              {question.orderItems.map((step, sIdx) => (
                <li
                  key={sIdx}
                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-1 text-xs ${
                    isLight
                      ? "border-black/8 bg-white/75"
                      : "border-white/10 bg-black/20"
                  }`}
                >
                  <span className="font-mono text-[10.5px] font-bold opacity-60">
                    {sIdx + 1}.
                  </span>
                  <div className="min-w-0 flex-1">
                    <ScientificMarkdown content={step} compact />
                  </div>
                </li>
              ))}
            </ol>
          )}

          {/* Matching Pairs */}
          {Array.isArray(question.pairs) && question.pairs.length > 0 && (
            <div className="mt-2.5 space-y-1.5">
              {question.pairs.map((p, pIdx) => (
                <div
                  key={pIdx}
                  className={`grid grid-cols-2 gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                    isLight
                      ? "border-black/8 bg-white/75"
                      : "border-white/10 bg-black/20"
                  }`}
                >
                  <div className="min-w-0 font-medium">
                    <ScientificMarkdown content={p.left} compact />
                  </div>
                  <div className="min-w-0 border-l border-[var(--border-subtle)] pl-2">
                    <ScientificMarkdown content={p.right} compact />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Correction & Explication Panel */}
        <div
          className={`rounded-xl border px-3.5 py-2.5 ${
            isLight
              ? "border-emerald-600/25 bg-emerald-500/[0.05]"
              : "border-emerald-400/25 bg-emerald-500/[0.08]"
          }`}
        >
          <div className="mb-1.5 flex items-center gap-1.5">
            <span
              className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[9.5px] font-bold tracking-wider uppercase ${
                isLight
                  ? "border-emerald-600/25 bg-emerald-500/12 text-emerald-700"
                  : "border-emerald-400/35 bg-emerald-400/15 text-emerald-300"
              }`}
            >
              Réponse &amp; Explication
            </span>
          </div>

          {question.correctAnswer && (
            <div className="mb-1.5 font-semibold text-[var(--foreground)]">
              <ScientificMarkdown
                content={question.correctAnswer}
                compact
                className="text-[12.5px] leading-relaxed"
              />
            </div>
          )}

          {question.explanation && (
            <ScientificMarkdown
              content={question.explanation}
              compact
              className="text-[12px] leading-relaxed text-[var(--foreground-muted)]"
            />
          )}

          {(question.hint || question.trap) && (
            <div className="mt-2.5 space-y-1.5">
              {question.hint && (
                <div
                  className={`flex items-start gap-2 rounded-lg border px-2.5 py-1.5 text-[11.5px] ${
                    isLight
                      ? "border-amber-500/25 bg-amber-500/8 text-amber-900"
                      : "border-amber-400/25 bg-amber-400/10 text-amber-200"
                  }`}
                >
                  <Lightbulb className="mt-0.5 size-3.5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <ScientificMarkdown content={question.hint} compact />
                  </div>
                </div>
              )}
              {question.trap && (
                <div
                  className={`flex items-start gap-2 rounded-lg border px-2.5 py-1.5 text-[11.5px] ${
                    isLight
                      ? "border-rose-500/25 bg-rose-500/8 text-rose-900"
                      : "border-rose-400/25 bg-rose-400/10 text-rose-200"
                  }`}
                >
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <ScientificMarkdown content={question.trap} compact />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

export function QuizPreviewModal({
  open,
  quiz,
  themePalette,
  themeMode = "dark",
  onClose,
  onLaunchQuiz,
}: QuizPreviewModalProps) {
  const [viewMode, setViewMode] = useState<"single" | "all">("single");
  const [activeIndex, setActiveIndex] = useState(0);
  const [slideDir, setSlideDir] = useState<1 | -1>(1);

  useEffect(() => {
    if (open) {
      setActiveIndex(0);
      setSlideDir(1);
    }
  }, [open, quiz?.id]);

  const totalQuestions = quiz?.questions.length ?? 0;

  useEffect(() => {
    if (!open || !quiz || totalQuestions === 0) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (viewMode === "single" && e.key === "ArrowRight") {
        setSlideDir(1);
        setActiveIndex((prev) => Math.min(totalQuestions - 1, prev + 1));
      } else if (viewMode === "single" && e.key === "ArrowLeft") {
        setSlideDir(-1);
        setActiveIndex((prev) => Math.max(0, prev - 1));
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, quiz, totalQuestions, viewMode, onClose]);

  const isLight = themeMode === "light";
  const resolvedPalette = themePalette ?? SIDEBAR_THEME_PRESETS.orange;
  const themeColors = getThemeActionColors(resolvedPalette, themeMode);
  const themeHex = themeColors.accentHex;
  const headerSubtitle = quiz?.chapter?.trim() || quiz?.title?.trim() || "";
  const safeIndex =
    totalQuestions > 0 ? Math.min(activeIndex, totalQuestions - 1) : 0;
  const currentQuestion = quiz?.questions[safeIndex];

  const goToIndex = (nextIdx: number) => {
    if (nextIdx < 0 || nextIdx >= totalQuestions || nextIdx === safeIndex) return;
    setSlideDir(nextIdx > safeIndex ? 1 : -1);
    setActiveIndex(nextIdx);
  };

  return (
    <AnimatePresence>
      {open && quiz && (
        <motion.div
          key="quiz-preview-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-5"
          onClick={onClose}
        >
          <motion.div
            key="quiz-preview-dialog"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className={`flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-[24px] border shadow-2xl ${
              isLight
                ? "border-black/10 bg-[#fafbfc] text-[#12141a]"
                : "border-white/12 bg-[#121317] text-white"
            }`}
          >
            {/* Header */}
            <div
              className={`flex items-start justify-between gap-4 border-b px-5 py-4 sm:px-6 ${
                isLight ? "border-black/8 bg-white" : "border-white/8 bg-[#16171d]"
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] font-semibold">
                  <span style={{ color: themeHex }}>{quiz.subject}</span>
                  {headerSubtitle && (
                    <>
                      <span
                        aria-hidden="true"
                        className={isLight ? "text-black/25" : "text-white/25"}
                      >
                        ·
                      </span>
                      <span
                        className={`truncate font-medium ${
                          isLight ? "text-[#12141a]" : "text-white/90"
                        }`}
                      >
                        {headerSubtitle}
                      </span>
                    </>
                  )}
                </div>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10.5px] font-semibold tracking-wide ${difficultyBadgeStyle(
                        quiz.difficulty,
                        isLight
                      )}`}
                    >
                      {quiz.difficulty}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[10.5px] font-medium tabular-nums ${
                        isLight
                          ? "border-black/10 bg-black/[0.03] text-[#12141a]/70"
                          : "border-white/12 bg-white/[0.05] text-white/75"
                      }`}
                    >
                      {quiz.questions.length} question
                      {quiz.questions.length > 1 ? "s" : ""}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10.5px] font-medium tabular-nums ${
                        isLight
                          ? "border-black/10 bg-black/[0.03] text-[#12141a]/70"
                          : "border-white/12 bg-white/[0.05] text-white/75"
                      }`}
                    >
                      <Clock className="size-3" />~{quiz.durationMinutes} min
                    </span>
                  </div>

                  {totalQuestions > 1 && (
                    <div
                      className={`inline-flex items-center rounded-xl border p-0.5 ${
                        isLight
                          ? "border-black/10 bg-black/[0.03]"
                          : "border-white/10 bg-white/[0.04]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setViewMode("single")}
                        className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                          viewMode === "single"
                            ? isLight
                              ? "bg-white text-[#12141a] shadow-xs"
                              : "bg-white/12 text-white"
                            : "text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                        }`}
                      >
                        <Layers className="size-3" />
                        <span>Un par un</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode("all")}
                        className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                          viewMode === "all"
                            ? isLight
                              ? "bg-white text-[#12141a] shadow-xs"
                              : "bg-white/12 text-white"
                            : "text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                        }`}
                      >
                        <List className="size-3" />
                        <span>Tout voir</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer l'aperçu du quiz"
                className="shrink-0 cursor-pointer rounded-full p-1.5 text-[var(--foreground-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Body */}
            <div className="no-scrollbar flex-1 overflow-y-auto px-5 py-4 sm:px-6">
              {totalQuestions === 0 ? (
                <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--foreground-muted)]">
                  Aucune question enregistrée dans ce quiz.
                </div>
              ) : viewMode === "single" && currentQuestion ? (
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={safeIndex === 0}
                      onClick={() => goToIndex(safeIndex - 1)}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-subtle)] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ChevronLeft className="size-3.5" />
                      <span className="hidden sm:inline">Précédent</span>
                    </button>

                    <div className="no-scrollbar flex min-w-0 items-center gap-1 overflow-x-auto px-1">
                      {quiz.questions.map((q, idx) => {
                        const active = idx === safeIndex;
                        return (
                          <button
                            key={q.id || idx}
                            type="button"
                            onClick={() => goToIndex(idx)}
                            style={
                              active
                                ? {
                                    backgroundColor: themeHex,
                                    color: "#ffffff",
                                    borderColor: themeHex,
                                  }
                                : undefined
                            }
                            className={`size-7 shrink-0 cursor-pointer rounded-lg border font-mono text-[11px] font-semibold tabular-nums transition-all ${
                              active
                                ? "shadow-xs"
                                : isLight
                                  ? "border-black/10 bg-white text-[#12141a]/65 hover:border-black/25"
                                  : "border-white/10 bg-white/[0.04] text-white/65 hover:border-white/25"
                            }`}
                          >
                            {idx + 1}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      disabled={safeIndex >= totalQuestions - 1}
                      onClick={() => goToIndex(safeIndex + 1)}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-subtle)] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <span className="hidden sm:inline">Suivant</span>
                      <ChevronRight className="size-3.5" />
                    </button>
                  </div>

                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={currentQuestion.id || safeIndex}
                      initial={{ opacity: 0, x: slideDir * 24, scale: 0.985 }}
                      animate={{ opacity: 1, x: 0, scale: 1 }}
                      exit={{ opacity: 0, x: slideDir * -24, scale: 0.985 }}
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    >
                      <QuizQuestionInspectCard
                        question={currentQuestion}
                        idx={safeIndex}
                        isLight={isLight}
                      />
                    </motion.div>
                  </AnimatePresence>
                </div>
              ) : (
                <div className="space-y-3">
                  {quiz.questions.map((q, idx) => (
                    <motion.div
                      key={q.id || idx}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.2,
                        delay: Math.min(idx * 0.03, 0.25),
                      }}
                    >
                      <QuizQuestionInspectCard
                        question={q}
                        idx={idx}
                        isLight={isLight}
                      />
                    </motion.div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer */}
            <div
              className={`flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3.5 sm:px-6 ${
                isLight ? "border-black/8 bg-white" : "border-white/8 bg-[#16171d]"
              }`}
            >
              <div className="text-xs text-[var(--foreground-muted)]">
                <span className="inline-flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="size-3.5" />
                  Enregistré dans Quizz
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="cursor-pointer rounded-xl border border-[var(--border-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                >
                  Fermer
                </button>

                <button
                  type="button"
                  onClick={() => onLaunchQuiz(quiz)}
                  style={{
                    backgroundColor: themeColors.buttonBg,
                    color: themeColors.buttonText,
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-opacity hover:opacity-90"
                >
                  <Play className="size-3.5 fill-current" />
                  <span>Lancer le quiz</span>
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default QuizPreviewModal;
