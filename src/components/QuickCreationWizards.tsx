"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CalendarPlus,
  Check,
  CheckSquare,
  Timer,
  Volume2,
  X,
} from "lucide-react";
import { loadSubjects } from "./SubjectsManager";
import {
  getThemeActionColors,
  type SidebarThemePalette,
} from "../types/sidebarTheme";
import { type ColorThemeMode } from "../types/themeMode";
import {
  playPomodoroSound,
  POMODORO_SOUNDS,
} from "../lib/pomodoroSounds";
import type {
  QuickPlannerSlotPayload,
  QuickPlannerTaskPayload,
  QuickPlannerTimerPayload,
} from "./QuickPlannerModal";

const DEFAULT_SUBJECTS = [
  "Mathématiques",
  "Physique-Chimie",
  "SVT & Biologie",
  "Philosophie",
  "Littérature & Français",
  "Histoire-Géographie",
  "Langues vivantes",
];

const DURATION_PRESETS = [15, 25, 30, 45, 60, 90, 120];
const BREAK_PRESETS = [5, 10, 15];
const ROUND_PRESETS = [1, 2, 3, 4];

const PRIORITY_OPTIONS: Array<{
  id: "low" | "medium" | "high";
  label: string;
  hint: string;
}> = [
  { id: "low", label: "Faible", hint: "À traiter sans urgence" },
  { id: "medium", label: "Moyenne", hint: "Objectif de la semaine" },
  { id: "high", label: "Haute", hint: "Priorité immédiate" },
];

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getLoadedSubjects(): string[] {
  const loaded = loadSubjects()
    .map((s) => s.name)
    .filter(Boolean);
  return loaded.length > 0 ? loaded : DEFAULT_SUBJECTS;
}

interface BaseWizardProps {
  open: boolean;
  themePalette: SidebarThemePalette;
  themeMode: ColorThemeMode;
  onClose: () => void;
}

interface StepHeaderProps {
  icon: React.ReactNode;
  title: string;
  steps: Array<{ id: number; label: string }>;
  currentStep: number;
  accentHex: string;
  edgeCss: string;
  isLight: boolean;
  onClose: () => void;
  onStepClick: (stepId: number) => void;
}

function WizardHeader({
  icon,
  title,
  steps,
  currentStep,
  accentHex,
  edgeCss,
  isLight,
  onClose,
  onStepClick,
}: StepHeaderProps) {
  return (
    <div className="mb-5 space-y-3.5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className="flex size-9 shrink-0 items-center justify-center rounded-xl border"
            style={{
              backgroundColor: `rgba(${edgeCss}, 0.16)`,
              borderColor: `rgba(${edgeCss}, 0.35)`,
              color: accentHex,
            }}
          >
            {icon}
          </span>
          <h3 className="truncate text-base sm:text-lg font-semibold tracking-tight">
            {title}
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className={`flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors ${
            isLight
              ? "border-black/10 bg-black/[0.04] text-[#525866] hover:bg-black/[0.08]"
              : "border-white/12 bg-white/[0.06] text-white/70 hover:bg-white/[0.12]"
          }`}
        >
          <X className="size-4" />
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {steps.map((s) => {
          const active = s.id === currentStep;
          const done = s.id < currentStep;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => onStepClick(s.id)}
              style={
                active
                  ? {
                      borderColor: `rgba(${edgeCss}, 0.55)`,
                      backgroundColor: `rgba(${edgeCss}, 0.14)`,
                      color: isLight ? "#12141a" : "#ffffff",
                    }
                  : undefined
              }
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                active
                  ? ""
                  : done
                    ? isLight
                      ? "border-black/12 bg-black/[0.04] text-[#12141a]/80"
                      : "border-white/15 bg-white/[0.06] text-white/80"
                    : isLight
                      ? "border-black/8 bg-transparent text-[#525866]"
                      : "border-white/8 bg-transparent text-white/45"
              }`}
            >
              <span
                className="flex size-4 items-center justify-center rounded-full text-[10px] font-bold"
                style={
                  active || done
                    ? {
                        backgroundColor: accentHex,
                        color: "#0c0d10",
                      }
                    : {
                        backgroundColor: isLight
                          ? "rgba(18,20,26,0.08)"
                          : "rgba(255,255,255,0.1)",
                      }
                }
              >
                {done ? <Check className="size-2.5" /> : s.id}
              </span>
              <span>{s.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function useWizardShell(themePalette: SidebarThemePalette, themeMode: ColorThemeMode) {
  const isLight = themeMode === "light";
  const resolved = useMemo(
    () => getThemeActionColors(themePalette, themeMode),
    [themePalette, themeMode]
  );

  const shellClass = `w-full rounded-[28px] border p-6 sm:p-7 backdrop-blur-2xl transition-colors ${
    isLight
      ? "bg-white/78 text-[#12141a]"
      : "bg-[#15151a]/62 text-white"
  }`;

  const shellStyle: React.CSSProperties = {
    borderColor: `rgba(${resolved.edgeCss}, 0.34)`,
    boxShadow: isLight
      ? "0 28px 70px -16px rgba(18,20,26,0.26), inset 0 1px 0 rgba(255,255,255,0.65)"
      : `0 32px 90px -16px rgba(0,0,0,0.88), inset 0 1px 0 rgba(${resolved.edgeCss}, 0.22)`,
  };

  const subtleCls = isLight
    ? "bg-black/[0.04] border-black/10"
    : "bg-white/[0.05] border-white/10";

  const inputCls = isLight
    ? "w-full rounded-xl border border-black/12 bg-white/80 px-3.5 py-2.5 text-[13.5px] text-[#12141a] placeholder:text-black/40 focus:outline-none focus:ring-2 focus:ring-black/15"
    : "w-full rounded-xl border border-white/12 bg-white/[0.06] px-3.5 py-2.5 text-[13.5px] text-[#f4f4f6] placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-white/20";

  const labelCls = `block text-[11px] font-semibold uppercase tracking-wide ${
    isLight ? "text-[#525866]" : "text-white/55"
  }`;

  return { isLight, resolved, shellClass, shellStyle, subtleCls, inputCls, labelCls };
}

/* ────────────────────────────────────────────────────────────────────────── */
/* 1. Bulle étape par étape — Créer une tâche (2 étapes)                     */
/* ────────────────────────────────────────────────────────────────────────── */

const TASK_STEPS = [
  { id: 1, label: "Matière, titre & priorité" },
  { id: 2, label: "Échéance & détails" },
];

export function TaskWizardBubble({
  open,
  themePalette,
  themeMode,
  onClose,
  onCreateTask,
}: BaseWizardProps & {
  onCreateTask: (payload: QuickPlannerTaskPayload) => void;
}) {
  const { isLight, resolved, shellClass, shellStyle, subtleCls, inputCls, labelCls } =
    useWizardShell(themePalette, themeMode);
  const subjects = useMemo(() => (open ? getLoadedSubjects() : DEFAULT_SUBJECTS), [open]);

  const [step, setStep] = useState<1 | 2>(1);
  const [subject, setSubject] = useState<string>(subjects[0] ?? "Mathématiques");
  const [title, setTitle] = useState<string>("");
  const [priority, setPriority] = useState<"low" | "medium" | "high">("medium");
  const [includeDueDate, setIncludeDueDate] = useState<boolean>(true);
  const [dueDate, setDueDate] = useState<string>(getTodayIso);
  const [dueTime, setDueTime] = useState<string>("18:00");
  const [description, setDescription] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setErrorMsg(null);
    if (!subjects.includes(subject) && subjects[0]) {
      setSubject(subjects[0]);
    }
  }, [open, subjects, subject]);

  if (!open) return null;

  const handleNext = () => {
    if (!title.trim()) {
      setErrorMsg("Indiquez un titre pour la tâche avant de passer à l'échéance.");
      return;
    }
    setErrorMsg(null);
    setStep(2);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (step === 1) {
      handleNext();
      return;
    }
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setStep(1);
      setErrorMsg("Indiquez un titre pour la tâche.");
      return;
    }
    onCreateTask({
      title: cleanTitle,
      subject,
      priority,
      dueDate: includeDueDate ? dueDate : undefined,
      dueTime: includeDueDate ? dueTime : undefined,
      description: description.trim() || undefined,
    });
    setTitle("");
    setDescription("");
    setStep(1);
    onClose();
  };

  return (
    <form onSubmit={handleSubmit} className={shellClass} style={shellStyle}>
      <WizardHeader
        icon={<CheckSquare className="size-4" />}
        title="Nouvelle tâche"
        steps={TASK_STEPS}
        currentStep={step}
        accentHex={resolved.accentHex}
        edgeCss={resolved.edgeCss}
        isLight={isLight}
        onClose={onClose}
        onStepClick={(s) => {
          if (s === 2 && !title.trim()) {
            setErrorMsg("Indiquez d'abord le titre de la tâche.");
            return;
          }
          setErrorMsg(null);
          setStep(s as 1 | 2);
        }}
      />

      {step === 1 ? (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className={labelCls}>Matière</label>
            <div className="flex flex-wrap gap-1.5">
              {subjects.map((sub) => {
                const selected = sub === subject;
                return (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => setSubject(sub)}
                    style={
                      selected
                        ? {
                            backgroundColor: resolved.buttonBg,
                            color: resolved.buttonText,
                            borderColor: resolved.accentHex,
                          }
                        : undefined
                    }
                    className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-3 py-1 text-[12px] font-medium transition-colors ${
                      selected
                        ? ""
                        : `${subtleCls} ${
                            isLight
                              ? "text-[#363b47] hover:bg-black/[0.06]"
                              : "text-white/75 hover:bg-white/[0.09]"
                          }`
                    }`}
                  >
                    {selected && <Check className="size-3" />}
                    <span>{sub}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className={labelCls}>Titre de la tâche</label>
            <input
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="Ex : Refaire le DS n°3 de probabilités"
              autoFocus
              className={inputCls}
            />
          </div>

          <div className="space-y-1.5">
            <label className={labelCls}>Priorité</label>
            <div className="grid grid-cols-3 gap-2">
              {PRIORITY_OPTIONS.map((p) => {
                const active = priority === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPriority(p.id)}
                    style={
                      active
                        ? {
                            backgroundColor: `rgba(${resolved.edgeCss}, 0.16)`,
                            borderColor: resolved.accentHex,
                            color: isLight ? "#12141a" : "#ffffff",
                          }
                        : undefined
                    }
                    className={`cursor-pointer rounded-xl border px-2.5 py-2 text-left transition-colors ${
                      active ? "" : subtleCls
                    }`}
                  >
                    <div className="text-[12.5px] font-semibold">{p.label}</div>
                    <div
                      className={`mt-0.5 text-[10.5px] ${
                        isLight ? "text-[#525866]" : "text-white/50"
                      }`}
                    >
                      {p.hint}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className={`rounded-2xl border px-3.5 py-2.5 text-[12px] ${subtleCls}`}>
            <span className="font-semibold">{subject}</span> · {title.trim()} · Priorité{" "}
            <span className="font-semibold">
              {PRIORITY_OPTIONS.find((p) => p.id === priority)?.label}
            </span>
          </div>

          <label
            className={`flex cursor-pointer items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-[12.5px] ${subtleCls}`}
          >
            <input
              type="checkbox"
              checked={includeDueDate}
              onChange={(e) => setIncludeDueDate(e.target.checked)}
              className="size-4 rounded"
              style={{ accentColor: resolved.accentHex }}
            />
            <span>Définir une échéance précise</span>
          </label>

          {includeDueDate && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className={labelCls}>Date</label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div className="space-y-1.5">
                <label className={labelCls}>Heure</label>
                <input
                  type="time"
                  value={dueTime}
                  onChange={(e) => setDueTime(e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label className={labelCls}>Notes / Détails (optionnel)</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Exercices ciblés, pages du manuel, notions à revoir..."
              className={inputCls}
            />
          </div>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className={`mt-3 rounded-xl border px-3 py-2 text-[12px] ${
            isLight
              ? "border-rose-500/30 bg-rose-50 text-rose-700"
              : "border-rose-400/30 bg-rose-500/10 text-rose-200"
          }`}
        >
          {errorMsg}
        </div>
      )}

      <div className="mt-4 flex items-center justify-between gap-2 border-t pt-3.5" style={{ borderColor: isLight ? "rgba(18,20,26,0.08)" : "rgba(255,255,255,0.08)" }}>
        {step === 2 ? (
          <button
            type="button"
            onClick={() => setStep(1)}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-2 text-[12.5px] font-medium ${subtleCls}`}
          >
            <ArrowLeft className="size-3.5" />
            <span>Retour</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onClose}
            className={`cursor-pointer rounded-xl border px-3 py-2 text-[12.5px] font-medium ${subtleCls}`}
          >
            Annuler
          </button>
        )}

        <button
          type="submit"
          style={{
            backgroundColor: resolved.buttonBg,
            color: resolved.buttonText,
          }}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-[12.5px] font-semibold transition-opacity hover:opacity-90"
        >
          {step === 1 ? (
            <>
              <span>Échéance</span>
              <ArrowRight className="size-3.5" />
            </>
          ) : (
            <>
              <CheckSquare className="size-3.5" />
              <span>Créer la tâche</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
}

/* ────────────────────────────────────────────────────────────────────────── */
/* 2. Bulle étape par étape — Planifier un créneau (2 étapes)                */
/* ────────────────────────────────────────────────────────────────────────── */

const SLOT_STEPS = [
  { id: 1, label: "Matière & objectif" },
  { id: 2, label: "Date, heure & durée" },
];

export function SlotWizardBubble({
  open,
  themePalette,
  themeMode,
  onClose,
  onScheduleSlot,
}: BaseWizardProps & {
  onScheduleSlot: (payload: QuickPlannerSlotPayload) => void;
}) {
  const { isLight, resolved, shellClass, shellStyle, subtleCls, inputCls, labelCls } =
    useWizardShell(themePalette, themeMode);
  const subjects = useMemo(() => (open ? getLoadedSubjects() : DEFAULT_SUBJECTS), [open]);

  const [step, setStep] = useState<1 | 2>(1);
  const [subject, setSubject] = useState<string>(subjects[0] ?? "Mathématiques");
  const [title, setTitle] = useState<string>("");
  const [date, setDate] = useState<string>(getTodayIso);
  const [time, setTime] = useState<string>("18:00");
  const [durationMinutes, setDurationMinutes] = useState<number>(45);
  const [alsoCreateTask, setAlsoCreateTask] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setErrorMsg(null);
    if (!subjects.includes(subject) && subjects[0]) {
      setSubject(subjects[0]);
    }
  }, [open, subjects, subject]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (step === 1) {
      setErrorMsg(null);
      setStep(2);
      return;
    }
    if (!date || !time) {
      setErrorMsg("Veuillez renseigner la date et l'heure du créneau.");
      return;
    }
    const cleanTitle = title.trim();
    const finalTitle = cleanTitle
      ? `${subject} · ${cleanTitle}`
      : `Révision · ${subject}`;
    onScheduleSlot({
      subject,
      title: finalTitle,
      date,
      time,
      durationMinutes,
      alsoCreateTask,
    });
    setTitle("");
    setStep(1);
    onClose();
  };

  return (
    <form onSubmit={handleSubmit} className={shellClass} style={shellStyle}>
      <WizardHeader
        icon={<CalendarPlus className="size-4" />}
        title="Planifier un créneau"
        steps={SLOT_STEPS}
        currentStep={step}
        accentHex={resolved.accentHex}
        edgeCss={resolved.edgeCss}
        isLight={isLight}
        onClose={onClose}
        onStepClick={(s) => {
          setErrorMsg(null);
          setStep(s as 1 | 2);
        }}
      />

      {step === 1 ? (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className={labelCls}>Matière</label>
            <div className="flex flex-wrap gap-1.5">
              {subjects.map((sub) => {
                const selected = sub === subject;
                return (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => setSubject(sub)}
                    style={
                      selected
                        ? {
                            backgroundColor: resolved.buttonBg,
                            color: resolved.buttonText,
                            borderColor: resolved.accentHex,
                          }
                        : undefined
                    }
                    className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-3 py-1 text-[12px] font-medium transition-colors ${
                      selected
                        ? ""
                        : `${subtleCls} ${
                            isLight
                              ? "text-[#363b47] hover:bg-black/[0.06]"
                              : "text-white/75 hover:bg-white/[0.09]"
                          }`
                    }`}
                  >
                    {selected && <Check className="size-3" />}
                    <span>{sub}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className={labelCls}>Objectif de la séance (optionnel)</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex : Intégrales & suites numériques"
              autoFocus
              className={inputCls}
            />
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className={`rounded-2xl border px-3.5 py-2.5 text-[12px] ${subtleCls}`}>
            <span className="font-semibold">{subject}</span>
            {title.trim() ? ` · ${title.trim()}` : " · Séance de révision"}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className={labelCls}>Date</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={inputCls}
              />
            </div>
            <div className="space-y-1.5">
              <label className={labelCls}>Heure de début</label>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className={inputCls}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className={labelCls}>Durée ({durationMinutes} min)</label>
            <div className="flex flex-wrap gap-1.5">
              {DURATION_PRESETS.map((mins) => {
                const active = durationMinutes === mins;
                return (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setDurationMinutes(mins)}
                    style={
                      active
                        ? {
                            backgroundColor: `rgba(${resolved.edgeCss}, 0.16)`,
                            borderColor: resolved.accentHex,
                            color: isLight ? "#12141a" : "#ffffff",
                          }
                        : undefined
                    }
                    className={`cursor-pointer rounded-xl border px-2.5 py-1.5 font-mono text-[12px] font-medium transition-colors ${
                      active ? "" : subtleCls
                    }`}
                  >
                    {mins} min
                  </button>
                );
              })}
            </div>
          </div>

          <label
            className={`flex cursor-pointer items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-[12.5px] ${subtleCls}`}
          >
            <input
              type="checkbox"
              checked={alsoCreateTask}
              onChange={(e) => setAlsoCreateTask(e.target.checked)}
              className="size-4 rounded"
              style={{ accentColor: resolved.accentHex }}
            />
            <span>Créer aussi une tâche associée dans Tâches</span>
          </label>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className={`mt-3 rounded-xl border px-3 py-2 text-[12px] ${
            isLight
              ? "border-rose-500/30 bg-rose-50 text-rose-700"
              : "border-rose-400/30 bg-rose-500/10 text-rose-200"
          }`}
        >
          {errorMsg}
        </div>
      )}

      <div className="mt-4 flex items-center justify-between gap-2 border-t pt-3.5" style={{ borderColor: isLight ? "rgba(18,20,26,0.08)" : "rgba(255,255,255,0.08)" }}>
        {step === 2 ? (
          <button
            type="button"
            onClick={() => setStep(1)}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-2 text-[12.5px] font-medium ${subtleCls}`}
          >
            <ArrowLeft className="size-3.5" />
            <span>Retour</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onClose}
            className={`cursor-pointer rounded-xl border px-3 py-2 text-[12.5px] font-medium ${subtleCls}`}
          >
            Annuler
          </button>
        )}

        <button
          type="submit"
          style={{
            backgroundColor: resolved.buttonBg,
            color: resolved.buttonText,
          }}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-[12.5px] font-semibold transition-opacity hover:opacity-90"
        >
          {step === 1 ? (
            <>
              <span>Horaire</span>
              <ArrowRight className="size-3.5" />
            </>
          ) : (
            <>
              <CalendarPlus className="size-3.5" />
              <span>Ajouter le créneau</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
}

/* ────────────────────────────────────────────────────────────────────────── */
/* 3. Bulle étape par étape — Chrono de révision (3 étapes)                  */
/* ────────────────────────────────────────────────────────────────────────── */

const TIMER_STEPS = [
  { id: 1, label: "Sujet" },
  { id: 2, label: "Rythme & pauses" },
  { id: 3, label: "Sonnerie" },
];

export function TimerWizardBubble({
  open,
  themePalette,
  themeMode,
  onClose,
  onStartTimer,
}: BaseWizardProps & {
  onStartTimer: (payload: QuickPlannerTimerPayload) => void;
}) {
  const { isLight, resolved, shellClass, shellStyle, subtleCls, inputCls, labelCls } =
    useWizardShell(themePalette, themeMode);
  const subjects = useMemo(() => (open ? getLoadedSubjects() : DEFAULT_SUBJECTS), [open]);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [subject, setSubject] = useState<string>(subjects[0] ?? "Mathématiques");
  const [title, setTitle] = useState<string>("");
  const [focusMinutes, setFocusMinutes] = useState<number>(25);
  const [breakMinutes, setBreakMinutes] = useState<number>(5);
  const [rounds, setRounds] = useState<number>(2);
  const [soundId, setSoundId] = useState<number>(POMODORO_SOUNDS[0]?.id ?? 1);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    if (!subjects.includes(subject) && subjects[0]) {
      setSubject(subjects[0]);
    }
  }, [open, subjects, subject]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (step < 3) {
      setStep((s) => Math.min(3, s + 1) as 1 | 2 | 3);
      return;
    }
    const cleanTitle = title.trim();
    const finalTask = cleanTitle ? `${subject} · ${cleanTitle}` : subject;
    onStartTimer({
      task: finalTask,
      focusMinutes,
      breakMinutes,
      rounds,
      soundId,
    });
    setTitle("");
    setStep(1);
    onClose();
  };

  return (
    <form onSubmit={handleSubmit} className={shellClass} style={shellStyle}>
      <WizardHeader
        icon={<Timer className="size-4" />}
        title="Chrono de révision"
        steps={TIMER_STEPS}
        currentStep={step}
        accentHex={resolved.accentHex}
        edgeCss={resolved.edgeCss}
        isLight={isLight}
        onClose={onClose}
        onStepClick={(s) => setStep(s as 1 | 2 | 3)}
      />

      {step === 1 && (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className={labelCls}>Matière</label>
            <div className="flex flex-wrap gap-1.5">
              {subjects.map((sub) => {
                const selected = sub === subject;
                return (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => setSubject(sub)}
                    style={
                      selected
                        ? {
                            backgroundColor: resolved.buttonBg,
                            color: resolved.buttonText,
                            borderColor: resolved.accentHex,
                          }
                        : undefined
                    }
                    className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-3 py-1 text-[12px] font-medium transition-colors ${
                      selected
                        ? ""
                        : `${subtleCls} ${
                            isLight
                              ? "text-[#363b47] hover:bg-black/[0.06]"
                              : "text-white/75 hover:bg-white/[0.09]"
                          }`
                    }`}
                  >
                    {selected && <Check className="size-3" />}
                    <span>{sub}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className={labelCls}>Que révisez-vous ? (optionnel)</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex : Exercices de cinétique chimique"
              autoFocus
              className={inputCls}
            />
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className={labelCls}>Temps de focus ({focusMinutes} min)</label>
            <div className="flex flex-wrap gap-1.5">
              {DURATION_PRESETS.map((mins) => {
                const active = focusMinutes === mins;
                return (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setFocusMinutes(mins)}
                    style={
                      active
                        ? {
                            backgroundColor: `rgba(${resolved.edgeCss}, 0.16)`,
                            borderColor: resolved.accentHex,
                            color: isLight ? "#12141a" : "#ffffff",
                          }
                        : undefined
                    }
                    className={`cursor-pointer rounded-xl border px-2.5 py-1.5 font-mono text-[12px] font-medium transition-colors ${
                      active ? "" : subtleCls
                    }`}
                  >
                    {mins} min
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className={labelCls}>Pause courte</label>
              <div className="flex gap-1.5">
                {BREAK_PRESETS.map((b) => {
                  const active = breakMinutes === b;
                  return (
                    <button
                      key={b}
                      type="button"
                      onClick={() => setBreakMinutes(b)}
                      style={
                        active
                          ? {
                              backgroundColor: `rgba(${resolved.edgeCss}, 0.16)`,
                              borderColor: resolved.accentHex,
                            }
                          : undefined
                      }
                      className={`flex-1 cursor-pointer rounded-xl border py-2 font-mono text-[12px] font-medium ${
                        active ? "" : subtleCls
                      }`}
                    >
                      {b}m
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="space-y-1.5">
              <label className={labelCls}>Intervalles</label>
              <div className="flex gap-1.5">
                {ROUND_PRESETS.map((r) => {
                  const active = rounds === r;
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRounds(r)}
                      style={
                        active
                          ? {
                              backgroundColor: `rgba(${resolved.edgeCss}, 0.16)`,
                              borderColor: resolved.accentHex,
                            }
                          : undefined
                      }
                      className={`flex-1 cursor-pointer rounded-xl border py-2 font-mono text-[12px] font-medium ${
                        active ? "" : subtleCls
                      }`}
                    >
                      {r}×
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <div className={`rounded-2xl border px-3.5 py-2.5 text-[12px] ${subtleCls}`}>
            <span className="font-semibold">{title.trim() ? `${subject} · ${title.trim()}` : subject}</span>
            {" · "}
            <span className="font-mono">
              {rounds}×{focusMinutes} min
            </span>
            {" / pause "}
            <span className="font-mono">{breakMinutes} min</span>
          </div>

          <div className="space-y-1.5">
            <label className={labelCls}>Sonnerie de fin d&apos;intervalle</label>
            <div className="flex flex-wrap gap-1.5">
              {POMODORO_SOUNDS.map((s) => {
                const active = soundId === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setSoundId(s.id);
                      try {
                        playPomodoroSound(s.id);
                      } catch {
                        // ignore audio playback restriction
                      }
                    }}
                    style={
                      active
                        ? {
                            backgroundColor: `rgba(${resolved.edgeCss}, 0.16)`,
                            borderColor: resolved.accentHex,
                          }
                        : undefined
                    }
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-2 text-[12px] font-medium ${
                      active ? "" : subtleCls
                    }`}
                  >
                    <Volume2 className="size-3.5 opacity-70" />
                    <span>{s.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <div className="mt-4 flex items-center justify-between gap-2 border-t pt-3.5" style={{ borderColor: isLight ? "rgba(18,20,26,0.08)" : "rgba(255,255,255,0.08)" }}>
        {step > 1 ? (
          <button
            type="button"
            onClick={() => setStep((s) => Math.max(1, s - 1) as 1 | 2 | 3)}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-2 text-[12.5px] font-medium ${subtleCls}`}
          >
            <ArrowLeft className="size-3.5" />
            <span>Retour</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onClose}
            className={`cursor-pointer rounded-xl border px-3 py-2 text-[12.5px] font-medium ${subtleCls}`}
          >
            Annuler
          </button>
        )}

        <button
          type="submit"
          style={{
            backgroundColor: resolved.buttonBg,
            color: resolved.buttonText,
          }}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-[12.5px] font-semibold transition-opacity hover:opacity-90"
        >
          {step < 3 ? (
            <>
              <span>Suivant</span>
              <ArrowRight className="size-3.5" />
            </>
          ) : (
            <>
              <Timer className="size-3.5" />
              <span>Lancer en plein écran</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
}
