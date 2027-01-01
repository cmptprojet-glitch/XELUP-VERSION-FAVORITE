"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  FileText,
  HelpCircle,
  Sparkles,
  X,
} from "lucide-react";
import { loadSubjects, type SubjectFolder } from "../lib/subjectsStore.ts";
import {
  ALL_LEARNING_EXERCISE_TYPES,
  LEARNING_EXERCISE_DESCRIPTIONS,
  LEARNING_EXERCISE_LABELS,
  type LearningExerciseType,
  type QuizDeck,
} from "../types/learningSpace";
import {
  getThemeActionColors,
  type SidebarThemePalette,
} from "../types/sidebarTheme";
import { type ColorThemeMode } from "../types/themeMode";

export interface QuizAiConfigPayload {
  subject: string;
  chapter?: string;
  courseContext?: string;
  topicNote?: string;
  count: number;
  difficulty: QuizDeck["difficulty"];
  recommendedDifficulty: QuizDeck["difficulty"];
  selectedTypes: LearningExerciseType[];
  mixMode: "varied" | "focused";
}

export interface QuizAiPreset {
  subjectName?: string;
  chapterTitle?: string;
  sourceText?: string;
}

interface QuizAiConfiguratorProps {
  open: boolean;
  userLevel: number;
  accentRgb: string;
  themeHex: string;
  themePalette?: SidebarThemePalette;
  themeMode?: ColorThemeMode;
  preset?: QuizAiPreset | null;
  disabled?: boolean;
  onClose: () => void;
  onGenerate: (config: QuizAiConfigPayload) => void;
}

const DIFFICULTIES: Array<{
  id: QuizDeck["difficulty"];
  hint: string;
}> = [
  { id: "Fondamental", hint: "Bases & définitions clés" },
  { id: "Intermédiaire", hint: "Application directe & liens" },
  { id: "Avancé", hint: "Raisonnement & pièges d'examen" },
];

const QUESTION_COUNTS = [5, 8, 10, 12, 15];

const STEPS = [
  { id: 1, label: "Cours & Chapitre" },
  { id: 2, label: "Difficulté & Volume" },
  { id: 3, label: "Formats de quiz" },
  { id: 4, label: "Consignes" },
] as const;

function recommendQuizDifficulty(
  userLevel: number,
  subjectFolder: SubjectFolder | undefined
): QuizDeck["difficulty"] {
  const coursesCount =
    subjectFolder?.chapters.reduce((acc, ch) => acc + ch.files.length, 0) ?? 0;
  if (userLevel <= 1 && coursesCount < 2) return "Fondamental";
  if (userLevel >= 3 || coursesCount >= 3) return "Avancé";
  return "Intermédiaire";
}

function suggestQuizTypesForSubject(subjectName: string): LearningExerciseType[] {
  const lower = subjectName.toLowerCase();
  if (
    lower.includes("math") ||
    lower.includes("phys") ||
    lower.includes("chim") ||
    lower.includes("info") ||
    lower.includes("nsi")
  ) {
    return ["qcm", "true_false", "code_formula", "ordering", "advanced_study"];
  }
  if (
    lower.includes("hist") ||
    lower.includes("géo") ||
    lower.includes("philo") ||
    lower.includes("fran") ||
    lower.includes("lang")
  ) {
    return ["qcm", "true_false", "cloze", "matching", "qa"];
  }
  return ["qcm", "true_false", "cloze", "matching", "qa"];
}

export function QuizAiConfigurator({
  open,
  userLevel,
  accentRgb,
  themeHex,
  themePalette,
  themeMode = "dark",
  preset,
  disabled = false,
  onClose,
  onGenerate,
}: QuizAiConfiguratorProps) {
  const isLight = themeMode === "light";
  const resolvedTheme = themePalette
    ? getThemeActionColors(themePalette, themeMode)
    : {
        accentHex: themeHex,
        buttonBg: themeHex,
        buttonText: "#ffffff",
        edgeCss: accentRgb,
      };

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [subjects, setSubjects] = useState<SubjectFolder[]>(() =>
    loadSubjects()
  );

  useEffect(() => {
    if (open) {
      setSubjects(loadSubjects());
      setStep(preset?.sourceText ? 4 : 1);
    }
  }, [open, preset?.sourceText]);

  const subjectNames = useMemo(() => {
    const names = subjects.map((s) => s.name);
    return names.length > 0
      ? names
      : [
          "Mathématiques",
          "Physique-Chimie",
          "SVT & Biologie",
          "Philosophie",
          "Littérature & Français",
          "Histoire-Géographie",
          "Langues vivantes",
        ];
  }, [subjects]);

  const [selectedSubject, setSelectedSubject] = useState<string>(
    preset?.subjectName || subjectNames[0] || "Mathématiques"
  );
  const [selectedChapter, setSelectedChapter] = useState<string>(
    preset?.chapterTitle || ""
  );
  const [selectedCourseIds, setSelectedCourseIds] = useState<string[]>([]);
  const [topicNote, setTopicNote] = useState<string>(preset?.sourceText || "");
  const [count, setCount] = useState<number>(8);
  const [mixMode, setMixMode] = useState<"varied" | "focused">("varied");

  const activeSubjectFolder = useMemo(
    () => subjects.find((s) => s.name === selectedSubject),
    [subjects, selectedSubject]
  );

  const availableCourses = useMemo(() => {
    if (!activeSubjectFolder) return [];
    const targetChapters = selectedChapter
      ? activeSubjectFolder.chapters.filter((c) => c.title === selectedChapter)
      : activeSubjectFolder.chapters;
    return targetChapters.flatMap((ch) =>
      ch.files.map((f) => ({
        id: f.id,
        name: f.name,
        summary: f.summary,
        chapterNumber: ch.number,
        chapterTitle: ch.title,
      }))
    );
  }, [activeSubjectFolder, selectedChapter]);

  useEffect(() => {
    setSelectedCourseIds(availableCourses.map((c) => c.id));
  }, [availableCourses]);

  const recommendedDifficulty = useMemo(
    () => recommendQuizDifficulty(userLevel, activeSubjectFolder),
    [userLevel, activeSubjectFolder]
  );

  const suggestedTypes = useMemo(
    () => suggestQuizTypesForSubject(selectedSubject),
    [selectedSubject]
  );

  const [difficulty, setDifficulty] = useState<QuizDeck["difficulty"]>(
    recommendedDifficulty
  );
  const [difficultyTouched, setDifficultyTouched] = useState(false);

  const [selectedTypes, setSelectedTypes] =
    useState<LearningExerciseType[]>(suggestedTypes);
  const [typesTouched, setTypesTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (preset?.subjectName) {
      setSelectedSubject(preset.subjectName);
      setDifficultyTouched(false);
      setTypesTouched(false);
    }
    if (preset?.chapterTitle !== undefined) {
      setSelectedChapter(preset.chapterTitle);
    }
    if (preset?.sourceText !== undefined) {
      setTopicNote(preset.sourceText);
    }
  }, [open, preset]);

  useEffect(() => {
    if (!difficultyTouched) {
      setDifficulty(recommendedDifficulty);
    }
  }, [recommendedDifficulty, difficultyTouched]);

  useEffect(() => {
    if (!typesTouched) {
      setSelectedTypes(suggestedTypes);
    }
  }, [suggestedTypes, typesTouched]);

  if (!open) return null;

  const chapters = activeSubjectFolder?.chapters ?? [];

  const handleSubjectChange = (nextSub: string) => {
    setSelectedSubject(nextSub);
    setSelectedChapter("");
    setDifficultyTouched(false);
    setTypesTouched(false);
  };

  const toggleCourseSelection = (id: string) => {
    setSelectedCourseIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const buildCourseContext = (): string | undefined => {
    const picked = availableCourses.filter((c) =>
      selectedCourseIds.includes(c.id)
    );
    if (picked.length === 0) return undefined;
    return picked
      .slice(0, 8)
      .map(
        (c) =>
          `Chapitre ${c.chapterNumber} (${c.chapterTitle}) — ${c.name}${
            c.summary ? ` : ${c.summary}` : ""
          }`
      )
      .join("\n");
  };

  const activeTypes =
    selectedTypes.length > 0 ? selectedTypes : suggestedTypes;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (step < 4) {
      setStep((s) => (Math.min(4, s + 1) as 1 | 2 | 3 | 4));
      return;
    }

    onGenerate({
      subject: selectedSubject,
      chapter: selectedChapter || undefined,
      courseContext: buildCourseContext(),
      topicNote: topicNote.trim() || undefined,
      count,
      difficulty,
      recommendedDifficulty,
      selectedTypes: activeTypes,
      mixMode,
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      style={{
        borderColor: `rgba(${resolvedTheme.edgeCss}, 0.34)`,
        boxShadow: isLight
          ? `0 28px 70px -16px rgba(18,20,26,0.26), inset 0 1px 0 rgba(255,255,255,0.65)`
          : `0 32px 90px -16px rgba(0,0,0,0.88), inset 0 1px 0 rgba(${resolvedTheme.edgeCss}, 0.22)`,
      }}
      className={`w-full rounded-[28px] border p-6 sm:p-7 backdrop-blur-2xl transition-colors ${
        isLight
          ? "bg-white/78 text-[#12141a]"
          : "bg-[#15151a]/62 text-white"
      }`}
    >
      {/* Header */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className="grid size-9 shrink-0 place-items-center rounded-xl border"
            style={{
              backgroundColor: `rgba(${resolvedTheme.edgeCss}, 0.16)`,
              borderColor: `rgba(${resolvedTheme.edgeCss}, 0.35)`,
              color: resolvedTheme.accentHex,
            }}
          >
            <HelpCircle className="size-4.5" />
          </span>
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-semibold tracking-tight text-[var(--foreground)]">
              Créer un Quizz IA
            </h3>
            <p className="truncate text-xs text-[var(--foreground-muted)]">
              Étape {step}/4 · {STEPS[step - 1].label}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer la configuration Quizz"
          className="flex size-8 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--foreground-muted)] transition-colors hover:text-[var(--foreground)]"
        >
          <X className="size-4" />
        </button>
      </div>

      {/* Stepper */}
      <div className="mb-4 grid grid-cols-4 gap-1.5">
        {STEPS.map((s) => {
          const isCurrent = step === s.id;
          const isCompleted = step > s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setStep(s.id)}
              style={
                isCurrent
                  ? {
                      borderColor: `rgba(${resolvedTheme.edgeCss}, 0.55)`,
                      backgroundColor: `rgba(${resolvedTheme.edgeCss}, 0.12)`,
                      color: isLight ? "#12141a" : "#ffffff",
                    }
                  : undefined
              }
              className={`flex cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-left text-[11px] transition-colors ${
                isCurrent
                  ? "font-semibold"
                  : isCompleted
                    ? "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--foreground)]"
                    : "border-[var(--border-subtle)] bg-transparent text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
              }`}
            >
              <span
                style={
                  isCurrent || isCompleted
                    ? {
                        backgroundColor: resolvedTheme.buttonBg,
                        color: resolvedTheme.buttonText,
                      }
                    : undefined
                }
                className={`grid size-4 shrink-0 place-items-center rounded-full font-mono text-[10px] font-bold ${
                  !isCurrent && !isCompleted
                    ? "bg-[var(--surface-subtle)] text-[var(--foreground-muted)]"
                    : ""
                }`}
              >
                {isCompleted ? <Check className="size-2.5" /> : s.id}
              </span>
              <span className="truncate">{s.label}</span>
            </button>
          );
        })}
      </div>

      {/* STEP 1: Matière, Chapitre & Cours */}
      {step === 1 && (
        <div className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-[11px] font-medium text-[var(--foreground-muted)]">
                Matière
              </label>
              <select
                value={selectedSubject}
                onChange={(e) => handleSubjectChange(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-medium text-[var(--foreground)] focus:outline-none"
              >
                {subjectNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-medium text-[var(--foreground-muted)]">
                Chapitre
              </label>
              <select
                value={selectedChapter}
                onChange={(e) => setSelectedChapter(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-medium text-[var(--foreground)] focus:outline-none"
              >
                <option value="">Tous les chapitres ({chapters.length})</option>
                {chapters.map((ch) => (
                  <option key={ch.id} value={ch.title}>
                    Ch.{ch.number} · {ch.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--foreground-muted)]">
                <BookOpen className="size-3.5" />
                <span>
                  Cours inclus ({selectedCourseIds.length}/{availableCourses.length})
                </span>
              </span>
              {availableCourses.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedCourseIds(
                      selectedCourseIds.length === availableCourses.length
                        ? []
                        : availableCourses.map((c) => c.id)
                    )
                  }
                  className="cursor-pointer text-[11px] font-medium hover:underline"
                  style={{ color: resolvedTheme.accentHex }}
                >
                  {selectedCourseIds.length === availableCourses.length
                    ? "Tout désélectionner"
                    : "Tout inclure"}
                </button>
              )}
            </div>

            {availableCourses.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-3 text-xs text-[var(--foreground-muted)]">
                Aucun document de cours enregistré — précise le thème à l&apos;étape 4.
              </div>
            ) : (
              <div className="no-scrollbar grid max-h-[210px] grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
                {availableCourses.map((course) => {
                  const checked = selectedCourseIds.includes(course.id);
                  return (
                    <button
                      key={course.id}
                      type="button"
                      onClick={() => toggleCourseSelection(course.id)}
                      style={
                        checked
                          ? {
                              borderColor: `rgba(${resolvedTheme.edgeCss}, 0.45)`,
                              backgroundColor: `rgba(${resolvedTheme.edgeCss}, 0.08)`,
                            }
                          : undefined
                      }
                      className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                        checked
                          ? "text-[var(--foreground)]"
                          : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--foreground-muted)]"
                      }`}
                    >
                      <FileText
                        className="size-3.5 shrink-0"
                        style={
                          checked ? { color: resolvedTheme.accentHex } : undefined
                        }
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium">{course.name}</div>
                        <div className="truncate text-[10px] text-[var(--foreground-faint)]">
                          Ch.{course.chapterNumber} · {course.chapterTitle}
                        </div>
                      </div>
                      <span
                        className="grid size-4 shrink-0 place-items-center rounded border border-[var(--border-strong)]"
                        style={
                          checked
                            ? {
                                backgroundColor: resolvedTheme.buttonBg,
                                borderColor: resolvedTheme.buttonBg,
                                color: resolvedTheme.buttonText,
                              }
                            : undefined
                        }
                      >
                        {checked && <Check className="size-2.5" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* STEP 2: Difficulté & Volume */}
      {step === 2 && (
        <div className="space-y-4">
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-medium text-[var(--foreground-muted)]">
                Niveau de difficulté
              </span>
              <span className="text-[11px] text-[var(--foreground-muted)]">
                Conseillé (niv. {userLevel}) :{" "}
                <strong style={{ color: resolvedTheme.accentHex }}>
                  {recommendedDifficulty}
                </strong>
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {DIFFICULTIES.map((diff) => {
                const active = difficulty === diff.id;
                const isRec = diff.id === recommendedDifficulty;
                return (
                  <button
                    key={diff.id}
                    type="button"
                    onClick={() => {
                      setDifficultyTouched(true);
                      setDifficulty(diff.id);
                    }}
                    style={
                      active
                        ? {
                            borderColor: `rgba(${resolvedTheme.edgeCss}, 0.6)`,
                            backgroundColor: `rgba(${resolvedTheme.edgeCss}, 0.14)`,
                          }
                        : undefined
                    }
                    className={`cursor-pointer rounded-xl border p-2.5 text-left transition-colors ${
                      active
                        ? "text-[var(--foreground)]"
                        : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-xs font-semibold">
                      <span>{diff.id}</span>
                      {isRec && (
                        <span
                          className="text-[10px] font-medium"
                          style={{ color: resolvedTheme.accentHex }}
                        >
                          ★
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[10.5px] leading-snug text-[var(--foreground-faint)]">
                      {diff.hint}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-2 block text-[11px] font-medium text-[var(--foreground-muted)]">
              Nombre de questions
            </label>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {QUESTION_COUNTS.map((n) => {
                const active = count === n;
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setCount(n)}
                    style={
                      active
                        ? {
                            backgroundColor: resolvedTheme.buttonBg,
                            color: resolvedTheme.buttonText,
                            borderColor: resolvedTheme.buttonBg,
                          }
                        : undefined
                    }
                    className={`cursor-pointer rounded-xl border py-2 font-mono text-xs font-semibold tabular-nums transition-colors ${
                      active
                        ? ""
                        : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                    }`}
                  >
                    {n} q.
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: All 8 Quiz Exercise Formats */}
      {step === 3 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[var(--foreground-muted)]">
              Formats d&apos;exercices interactifs :
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setTypesTouched(true);
                  setSelectedTypes(ALL_LEARNING_EXERCISE_TYPES);
                }}
                className="cursor-pointer text-[11px] font-medium hover:underline"
                style={{ color: resolvedTheme.accentHex }}
              >
                Tout activer (8)
              </button>
              <button
                type="button"
                onClick={() => {
                  setTypesTouched(false);
                  setSelectedTypes(suggestedTypes);
                }}
                className="cursor-pointer text-[11px] font-medium text-[var(--foreground-muted)] hover:underline"
              >
                Conseillés
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {ALL_LEARNING_EXERCISE_TYPES.map((typeKey) => {
              const active = activeTypes.includes(typeKey);
              return (
                <button
                  key={typeKey}
                  type="button"
                  onClick={() => {
                    setTypesTouched(true);
                    setSelectedTypes((prev) =>
                      prev.includes(typeKey)
                        ? prev.length > 1
                          ? prev.filter((x) => x !== typeKey)
                          : prev
                        : [...prev, typeKey]
                    );
                  }}
                  style={
                    active
                      ? {
                          borderColor: `rgba(${resolvedTheme.edgeCss}, 0.55)`,
                          backgroundColor: `rgba(${resolvedTheme.edgeCss}, 0.12)`,
                        }
                      : undefined
                  }
                  className={`cursor-pointer rounded-xl border px-2.5 py-2 text-left transition-colors ${
                    active
                      ? "text-[var(--foreground)]"
                      : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[11.5px] font-semibold">
                    <span className="truncate">
                      {LEARNING_EXERCISE_LABELS[typeKey]}
                    </span>
                    {active && (
                      <Check
                        className="size-3 shrink-0"
                        style={{ color: resolvedTheme.accentHex }}
                      />
                    )}
                  </div>
                  <div className="mt-0.5 line-clamp-2 text-[10px] text-[var(--foreground-faint)]">
                    {LEARNING_EXERCISE_DESCRIPTIONS[typeKey]}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setMixMode("varied")}
              className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                mixMode === "varied"
                  ? "border-[var(--border-strong)] bg-[var(--foreground)] text-[var(--background)]"
                  : "border-[var(--border-subtle)] text-[var(--foreground-muted)]"
              }`}
            >
              Alterner les formats
            </button>
            <button
              type="button"
              onClick={() => setMixMode("focused")}
              className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                mixMode === "focused"
                  ? "border-[var(--border-strong)] bg-[var(--foreground)] text-[var(--background)]"
                  : "border-[var(--border-subtle)] text-[var(--foreground-muted)]"
              }`}
            >
              Priorité au 1er format
            </button>
          </div>
        </div>
      )}

      {/* STEP 4: Consignes */}
      {step === 4 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-[11px] text-[var(--foreground-muted)]">
            <span className="font-semibold text-[var(--foreground)]">
              {selectedSubject}
            </span>
            {selectedChapter && <span>· {selectedChapter}</span>}
            <span>· {selectedCourseIds.length} cours</span>
            <span>· {difficulty}</span>
            <span className="font-mono tabular-nums">· {count} questions</span>
            <span>
              ·{" "}
              {activeTypes
                .map((t) => LEARNING_EXERCISE_LABELS[t])
                .join(", ")}
            </span>
          </div>

          <div>
            <label
              htmlFor="quiz-ai-details"
              className="mb-1.5 block text-[11px] font-medium text-[var(--foreground-muted)]"
            >
              Consignes &amp; notions cibles pour le quiz
            </label>
            <textarea
              id="quiz-ai-details"
              rows={6}
              value={topicNote}
              onChange={(e) => setTopicNote(e.target.value)}
              placeholder="Colle un passage de cours ou précise les notions, théorèmes ou pièges à tester…"
              style={{
                borderColor: `rgba(${resolvedTheme.edgeCss}, 0.24)`,
              }}
              className="no-scrollbar min-h-[168px] w-full resize-y rounded-2xl border bg-[var(--surface-subtle)] px-4 py-3 text-[13.5px] leading-relaxed text-[var(--foreground)] placeholder:text-[var(--foreground-faint)] focus:outline-none"
            />
          </div>
        </div>
      )}

      {/* Footer */}
      <div className="mt-5 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-4">
        <div>
          {step > 1 ? (
            <button
              type="button"
              onClick={() =>
                setStep((s) => (Math.max(1, s - 1) as 1 | 2 | 3 | 4))
              }
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-subtle)]"
            >
              <ArrowLeft className="size-3.5" />
              <span>Précédent</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-xl border border-[var(--border-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--foreground-muted)] transition-colors hover:text-[var(--foreground)]"
            >
              Annuler
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {step < 4 ? (
            <button
              type="submit"
              style={{
                backgroundColor: resolvedTheme.buttonBg,
                color: resolvedTheme.buttonText,
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold shadow-sm transition-opacity hover:opacity-90"
            >
              <span>Suivant</span>
              <ArrowRight className="size-3.5" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={disabled}
              style={{
                backgroundColor: resolvedTheme.buttonBg,
                color: resolvedTheme.buttonText,
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold shadow-sm transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Sparkles className="size-3.5" />
              <span>Générer {count} questions</span>
            </button>
          )}
        </div>
      </div>
    </form>
  );
}

export default QuizAiConfigurator;
