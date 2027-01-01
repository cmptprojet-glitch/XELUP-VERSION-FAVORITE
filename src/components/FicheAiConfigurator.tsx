"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  FilePlus2,
  FileText,
  Sparkles,
  X,
} from "lucide-react";
import { loadSubjects, type SubjectFolder } from "../lib/subjectsStore.ts";
import {
  getThemeActionColors,
  type SidebarThemePalette,
} from "../types/sidebarTheme";
import { type ColorThemeMode } from "../types/themeMode";
import {
  createAnnotationConfigFromMarkerSettings,
  type AnnotationStepConfig,
} from "../lib/autoAnnotate";
import { AnnotationStepPanel } from "./ui/annotation-step-panel";

export type FicheDensity = "Express" | "Équilibrée" | "Complète";

export type FicheSectionChoice =
  | "summary"
  | "definitions"
  | "formulas"
  | "examples"
  | "traps";

export const FICHE_SECTION_LABELS: Record<FicheSectionChoice, string> = {
  summary: "Synthèse claire",
  definitions: "Définitions & notions",
  formulas: "Formules & méthodes",
  examples: "Exemples commentés",
  traps: "Pièges d'examen",
};

const ALL_FICHE_SECTIONS: FicheSectionChoice[] = [
  "summary",
  "definitions",
  "formulas",
  "examples",
  "traps",
];

const FICHE_SECTION_HINTS: Record<FicheSectionChoice, string> = {
  summary: "Vue d'ensemble structurée et hiérarchisée",
  definitions: "Concepts exacts et repères de cours",
  formulas: "Relations LaTeX, théorèmes et étapes clés",
  examples: "Applications concrètes résolues pas à pas",
  traps: "Erreurs classiques à éviter le jour J",
};

export interface FicheAiConfigPayload {
  subject: string;
  chapter?: string;
  level: string;
  density: FicheDensity;
  sectionsToInclude: FicheSectionChoice[];
  courseContext?: string;
  topicNote?: string;
  annotationConfig: AnnotationStepConfig;
}

export interface FicheAiPreset {
  subjectName?: string;
  chapterTitle?: string;
  sourceText?: string;
}

interface FicheAiConfiguratorProps {
  open: boolean;
  accentRgb: string;
  themeHex: string;
  themePalette?: SidebarThemePalette;
  themeMode?: ColorThemeMode;
  preset?: FicheAiPreset | null;
  disabled?: boolean;
  onClose: () => void;
  onGenerate: (config: FicheAiConfigPayload) => void;
}

const LEVELS = ["Brevet / Collège", "Seconde", "Première", "Terminale", "Supérieur / Prépa"];

const DENSITIES: Array<{ id: FicheDensity; hint: string }> = [
  { id: "Express", hint: "L'essentiel en 1 page" },
  { id: "Équilibrée", hint: "Notions, méthodes & exemples" },
  { id: "Complète", hint: "Fiche approfondie pour examen" },
];

const STEPS = [
  { id: 1, label: "Cours & Chapitre" },
  { id: 2, label: "Niveau & Densité" },
  { id: 3, label: "Structure de fiche" },
  { id: 4, label: "Annotations" },
  { id: 5, label: "Consignes" },
] as const;

export function FicheAiConfigurator({
  open,
  accentRgb,
  themeHex,
  themePalette,
  themeMode = "dark",
  preset,
  disabled = false,
  onClose,
  onGenerate,
}: FicheAiConfiguratorProps) {
  const isLight = themeMode === "light";
  const resolvedTheme = themePalette
    ? getThemeActionColors(themePalette, themeMode)
    : {
        accentHex: themeHex,
        buttonBg: themeHex,
        buttonText: "#ffffff",
        edgeCss: accentRgb,
      };

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [subjects, setSubjects] = useState<SubjectFolder[]>(() =>
    loadSubjects()
  );
  const [annotationConfig, setAnnotationConfig] =
    useState<AnnotationStepConfig>(() =>
      createAnnotationConfigFromMarkerSettings()
    );

  useEffect(() => {
    if (open) {
      setSubjects(loadSubjects());
      setAnnotationConfig(createAnnotationConfigFromMarkerSettings());
      setStep(preset?.sourceText ? 5 : 1);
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
  const [level, setLevel] = useState<string>("Terminale");
  const [density, setDensity] = useState<FicheDensity>("Équilibrée");
  const [selectedSections, setSelectedSections] =
    useState<FicheSectionChoice[]>(ALL_FICHE_SECTIONS);
  const [topicNote, setTopicNote] = useState<string>(preset?.sourceText || "");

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

  useEffect(() => {
    if (!open) return;
    if (preset?.subjectName) {
      setSelectedSubject(preset.subjectName);
    }
    if (preset?.chapterTitle !== undefined) {
      setSelectedChapter(preset.chapterTitle);
    }
    if (preset?.sourceText !== undefined) {
      setTopicNote(preset.sourceText);
    }
  }, [open, preset]);

  if (!open) return null;

  const chapters = activeSubjectFolder?.chapters ?? [];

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

  const activeSections =
    selectedSections.length > 0 ? selectedSections : ALL_FICHE_SECTIONS;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (step < 5) {
      setStep((s) => (Math.min(5, s + 1) as 1 | 2 | 3 | 4 | 5));
      return;
    }

    onGenerate({
      subject: selectedSubject,
      chapter: selectedChapter || undefined,
      level,
      density,
      sectionsToInclude: activeSections,
      courseContext: buildCourseContext(),
      topicNote: topicNote.trim() || undefined,
      annotationConfig,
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
            <FilePlus2 className="size-4.5" />
          </span>
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-semibold tracking-tight text-[var(--foreground)]">
              Créer une fiche de révision IA
            </h3>
            <p className="truncate text-xs text-[var(--foreground-muted)]">
              Étape {step}/5 · {STEPS[step - 1].label}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer la configuration Fiche"
          className="flex size-8 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--foreground-muted)] transition-colors hover:text-[var(--foreground)]"
        >
          <X className="size-4" />
        </button>
      </div>

      {/* Stepper */}
      <div className="mb-4 grid grid-cols-2 gap-1.5 sm:grid-cols-5">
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
                onChange={(e) => {
                  setSelectedSubject(e.target.value);
                  setSelectedChapter("");
                }}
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
                Aucun document de cours enregistré — précise le sujet de ta fiche à l&apos;étape 4.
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

      {/* STEP 2: Niveau & Densité */}
      {step === 2 && (
        <div className="space-y-4">
          <div>
            <label className="mb-2 block text-[11px] font-medium text-[var(--foreground-muted)]">
              Niveau scolaire
            </label>
            <div className="flex flex-wrap gap-2">
              {LEVELS.map((lvl) => {
                const active = level === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setLevel(lvl)}
                    style={
                      active
                        ? {
                            backgroundColor: resolvedTheme.buttonBg,
                            color: resolvedTheme.buttonText,
                            borderColor: resolvedTheme.buttonBg,
                          }
                        : undefined
                    }
                    className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? ""
                        : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                    }`}
                  >
                    {lvl}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-2 block text-[11px] font-medium text-[var(--foreground-muted)]">
              Densité de la fiche
            </label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {DENSITIES.map((d) => {
                const active = density === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDensity(d.id)}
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
                    <div className="text-xs font-semibold">{d.id}</div>
                    <div className="mt-0.5 text-[10.5px] text-[var(--foreground-faint)]">
                      {d.hint}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: Sections à inclure */}
      {step === 3 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[var(--foreground-muted)]">
              Blocs pédagogiques à inclure dans la fiche :
            </span>
            <button
              type="button"
              onClick={() => setSelectedSections(ALL_FICHE_SECTIONS)}
              className="cursor-pointer text-[11px] font-medium hover:underline"
              style={{ color: resolvedTheme.accentHex }}
            >
              Tout inclure
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {ALL_FICHE_SECTIONS.map((secKey) => {
              const active = activeSections.includes(secKey);
              return (
                <button
                  key={secKey}
                  type="button"
                  onClick={() =>
                    setSelectedSections((prev) =>
                      prev.includes(secKey)
                        ? prev.length > 1
                          ? prev.filter((x) => x !== secKey)
                          : prev
                        : [...prev, secKey]
                    )
                  }
                  style={
                    active
                      ? {
                          borderColor: `rgba(${resolvedTheme.edgeCss}, 0.55)`,
                          backgroundColor: `rgba(${resolvedTheme.edgeCss}, 0.12)`,
                        }
                      : undefined
                  }
                  className={`cursor-pointer rounded-xl border px-3 py-2 text-left transition-colors ${
                    active
                      ? "text-[var(--foreground)]"
                      : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-xs font-semibold">
                    <span>{FICHE_SECTION_LABELS[secKey]}</span>
                    {active && (
                      <Check
                        className="size-3.5 shrink-0"
                        style={{ color: resolvedTheme.accentHex }}
                      />
                    )}
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-[var(--foreground-faint)]">
                    {FICHE_SECTION_HINTS[secKey]}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* STEP 4: Configuration des annotations */}
      {step === 4 && (
        <AnnotationStepPanel
          value={annotationConfig}
          onChange={setAnnotationConfig}
          accentHex={resolvedTheme.accentHex}
          edgeCss={resolvedTheme.edgeCss}
          buttonBg={resolvedTheme.buttonBg}
          buttonText={resolvedTheme.buttonText}
        />
      )}

      {/* STEP 5: Consignes */}
      {step === 5 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-[11px] text-[var(--foreground-muted)]">
            <span className="font-semibold text-[var(--foreground)]">
              {selectedSubject}
            </span>
            {selectedChapter && <span>· {selectedChapter}</span>}
            <span>· {level}</span>
            <span>· {density}</span>
            <span>
              · {activeSections.map((s) => FICHE_SECTION_LABELS[s]).join(", ")}
            </span>
            <span>
              · {annotationConfig.enabled ? "Annotations actives" : "Sans annotations"}
            </span>
          </div>

          <div>
            <label
              htmlFor="fiche-ai-details"
              className="mb-1.5 block text-[11px] font-medium text-[var(--foreground-muted)]"
            >
              Thème, notions ou notes de cours à transformer en fiche
            </label>
            <textarea
              id="fiche-ai-details"
              rows={6}
              value={topicNote}
              onChange={(e) => setTopicNote(e.target.value)}
              placeholder="Ex : Titrage acido-basique, théorèmes sur les suites, philosophie morale de Kant, ou colle tes notes de cours…"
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
                setStep((s) => (Math.max(1, s - 1) as 1 | 2 | 3 | 4 | 5))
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
          {step < 5 ? (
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
              <span>Créer la fiche</span>
            </button>
          )}
        </div>
      </div>
    </form>
  );
}

export default FicheAiConfigurator;
