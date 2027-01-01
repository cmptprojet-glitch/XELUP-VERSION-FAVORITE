"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  BookOpenText,
  Check,
  FileText,
  Paperclip,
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

export type SummaryFormatMode = "Synthétique" | "Structuré" | "Approfondi";

export interface SummaryAiConfigPayload {
  subject: string;
  chapter?: string;
  formatMode: SummaryFormatMode;
  courseContext?: string;
  topicNote?: string;
  annotationConfig: AnnotationStepConfig;
}

interface SummaryAiConfiguratorProps {
  open: boolean;
  accentRgb: string;
  themeHex: string;
  themePalette?: SidebarThemePalette;
  themeMode?: ColorThemeMode;
  attachmentsCount?: number;
  disabled?: boolean;
  onClose: () => void;
  onGenerate: (config: SummaryAiConfigPayload) => void;
}

const FORMAT_MODES: Array<{ id: SummaryFormatMode; hint: string }> = [
  { id: "Synthétique", hint: "Points essentiels en lecture rapide" },
  { id: "Structuré", hint: "Plan logique, définitions et formules" },
  { id: "Approfondi", hint: "Analyse complète avec nuances et pièges" },
];

const STEPS = [
  { id: 1, label: "Cours & Source" },
  { id: 2, label: "Format & Profondeur" },
  { id: 3, label: "Annotations" },
  { id: 4, label: "Consignes" },
] as const;

export function SummaryAiConfigurator({
  open,
  accentRgb,
  themeHex,
  themePalette,
  themeMode = "dark",
  attachmentsCount = 0,
  disabled = false,
  onClose,
  onGenerate,
}: SummaryAiConfiguratorProps) {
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
    subjectNames[0] || "Mathématiques"
  );
  const [selectedChapter, setSelectedChapter] = useState<string>("");
  const [selectedCourseIds, setSelectedCourseIds] = useState<string[]>([]);
  const [formatMode, setFormatMode] = useState<SummaryFormatMode>("Structuré");
  const [annotationConfig, setAnnotationConfig] =
    useState<AnnotationStepConfig>(() =>
      createAnnotationConfigFromMarkerSettings()
    );
  const [topicNote, setTopicNote] = useState<string>("");

  useEffect(() => {
    if (open) {
      setSubjects(loadSubjects());
      setAnnotationConfig(createAnnotationConfigFromMarkerSettings());
      setStep(attachmentsCount > 0 ? 3 : 1);
    }
  }, [open, attachmentsCount]);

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
    setSelectedCourseIds(
      availableCourses.slice(0, 2).map((c) => c.id)
    );
  }, [availableCourses]);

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
      .slice(0, 6)
      .map(
        (c) =>
          `Chapitre ${c.chapterNumber} (${c.chapterTitle}) — ${c.name}${
            c.summary ? ` : ${c.summary}` : ""
          }`
      )
      .join("\n");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (step < 4) {
      setStep((s) => Math.min(4, s + 1) as 1 | 2 | 3 | 4);
      return;
    }

    onGenerate({
      subject: selectedSubject,
      chapter: selectedChapter || undefined,
      formatMode,
      courseContext: attachmentsCount > 0 ? undefined : buildCourseContext(),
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
            <BookOpenText className="size-4.5" />
          </span>
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-semibold tracking-tight text-[var(--foreground)]">
              Résumé &amp; Synthèse de document IA
            </h3>
            <p className="truncate text-xs text-[var(--foreground-muted)]">
              Étape {step}/4 · {STEPS[step - 1].label}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer la configuration Résumé"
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

      {/* STEP 1: Source & Matière */}
      {step === 1 && (
        <div className="space-y-3.5">
          {attachmentsCount > 0 && (
            <div
              className="flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium"
              style={{
                borderColor: `rgba(${resolvedTheme.edgeCss}, 0.4)`,
                backgroundColor: `rgba(${resolvedTheme.edgeCss}, 0.08)`,
              }}
            >
              <Paperclip
                className="size-3.5 shrink-0"
                style={{ color: resolvedTheme.accentHex }}
              />
              <span>
                {attachmentsCount} document{attachmentsCount > 1 ? "s" : ""} joint
                {attachmentsCount > 1 ? "s" : ""} prêt
                {attachmentsCount > 1 ? "s" : ""} à être analysé
                {attachmentsCount > 1 ? "s" : ""} et résumé
                {attachmentsCount > 1 ? "s" : ""}.
              </span>
            </div>
          )}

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

          {availableCourses.length > 0 && attachmentsCount === 0 && (
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--foreground-muted)]">
                  <BookOpen className="size-3" />
                  <span>Cours à inclure ({selectedCourseIds.length})</span>
                </span>
              </div>
              <div className="no-scrollbar grid max-h-[200px] grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
                {availableCourses.map((c) => {
                  const picked = selectedCourseIds.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => toggleCourseSelection(c.id)}
                      style={
                        picked
                          ? {
                              borderColor: `rgba(${resolvedTheme.edgeCss}, 0.5)`,
                              backgroundColor: `rgba(${resolvedTheme.edgeCss}, 0.1)`,
                            }
                          : undefined
                      }
                      className={`flex cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-[11.5px] transition-colors ${
                        picked
                          ? "text-[var(--foreground)]"
                          : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--foreground-muted)]"
                      }`}
                    >
                      <FileText
                        className="size-3.5 shrink-0"
                        style={
                          picked
                            ? { color: resolvedTheme.accentHex }
                            : undefined
                        }
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium">{c.name}</div>
                        <div className="truncate text-[10px] text-[var(--foreground-faint)]">
                          Ch.{c.chapterNumber} · {c.chapterTitle}
                        </div>
                      </div>
                      {picked && (
                        <Check
                          className="size-3 shrink-0"
                          style={{ color: resolvedTheme.accentHex }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* STEP 2: Format & Profondeur */}
      {step === 2 && (
        <div className="space-y-3">
          <label className="block text-[11px] font-medium text-[var(--foreground-muted)]">
            Niveau de détail du résumé
          </label>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {FORMAT_MODES.map((m) => {
              const active = formatMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setFormatMode(m.id)}
                  style={
                    active
                      ? {
                          borderColor: `rgba(${resolvedTheme.edgeCss}, 0.6)`,
                          backgroundColor: `rgba(${resolvedTheme.edgeCss}, 0.14)`,
                        }
                      : undefined
                  }
                  className={`cursor-pointer rounded-xl border p-3 text-left transition-colors ${
                    active
                      ? "text-[var(--foreground)]"
                      : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                  }`}
                >
                  <div className="text-xs font-semibold">{m.id}</div>
                  <div className="mt-0.5 text-[10.5px] text-[var(--foreground-faint)]">
                    {m.hint}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* STEP 3: Annotations */}
      {step === 3 && (
        <AnnotationStepPanel
          value={annotationConfig}
          onChange={setAnnotationConfig}
          accentHex={resolvedTheme.accentHex}
          edgeCss={resolvedTheme.edgeCss}
          buttonBg={resolvedTheme.buttonBg}
          buttonText={resolvedTheme.buttonText}
        />
      )}

      {/* STEP 4: Consignes */}
      {step === 4 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-[11px] text-[var(--foreground-muted)]">
            <span className="font-semibold text-[var(--foreground)]">
              {selectedSubject}
            </span>
            {selectedChapter && <span>· {selectedChapter}</span>}
            <span>· Format {formatMode}</span>
            <span>
              ·{" "}
              {annotationConfig.enabled
                ? "Annotations actives"
                : "Sans annotations"}
            </span>
          </div>

          <div>
            <label
              htmlFor="summary-ai-details"
              className="mb-1.5 block text-[11px] font-medium text-[var(--foreground-muted)]"
            >
              Sujet, texte à résumer ou consignes particulières
            </label>
            <textarea
              id="summary-ai-details"
              rows={6}
              value={topicNote}
              onChange={(e) => setTopicNote(e.target.value)}
              placeholder="Colle un passage de cours, précise les notions à synthétiser ou laisse vide pour résumer le document joint / les cours sélectionnés…"
              style={{
                borderColor: `rgba(${resolvedTheme.edgeCss}, 0.24)`,
              }}
              className="no-scrollbar min-h-[164px] w-full resize-y rounded-2xl border bg-[var(--surface-subtle)] px-4 py-3 text-[13.5px] leading-relaxed text-[var(--foreground)] placeholder:text-[var(--foreground-faint)] focus:outline-none"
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
              onClick={() => setStep((s) => Math.max(1, s - 1) as 1 | 2 | 3 | 4)}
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
              <span>Générer le résumé</span>
            </button>
          )}
        </div>
      </div>
    </form>
  );
}

export default SummaryAiConfigurator;
