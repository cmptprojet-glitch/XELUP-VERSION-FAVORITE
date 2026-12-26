"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CalendarPlus,
  Check,
  CheckSquare,
  Timer,
  X,
} from "lucide-react";
import { loadSubjects } from "./SubjectsManager";
import {
  getThemeActionColors,
  type SidebarThemePalette,
} from "../types/sidebarTheme";
import { type ColorThemeMode } from "../types/themeMode";
import { POMODORO_SOUNDS } from "../lib/pomodoroSounds";

export type QuickPlannerMode = "slot" | "timer" | "task";

export interface QuickPlannerSlotPayload {
  subject: string;
  title: string;
  date: string;
  time: string;
  durationMinutes: number;
  alsoCreateTask?: boolean;
}

export interface QuickPlannerTimerPayload {
  task: string;
  focusMinutes: number;
  breakMinutes: number;
  rounds: number;
  soundId: number;
}

export interface QuickPlannerTaskPayload {
  title: string;
  subject: string;
  priority: "low" | "medium" | "high";
  dueDate?: string;
  dueTime?: string;
  description?: string;
}

interface QuickPlannerModalProps {
  open: boolean;
  initialMode?: QuickPlannerMode;
  themePalette: SidebarThemePalette;
  themeMode: ColorThemeMode;
  onClose: () => void;
  onScheduleSlot: (payload: QuickPlannerSlotPayload) => void;
  onStartTimer: (payload: QuickPlannerTimerPayload) => void;
  onCreateTask: (payload: QuickPlannerTaskPayload) => void;
}

const MODES: Array<{
  id: QuickPlannerMode;
  label: string;
  hint: string;
  icon: React.ReactNode;
}> = [
  {
    id: "slot",
    label: "Planifier créneau",
    hint: "Ajouter à l'agenda",
    icon: <CalendarPlus className="size-3.5" />,
  },
  {
    id: "timer",
    label: "Chrono révision",
    hint: "Focus plein écran",
    icon: <Timer className="size-3.5" />,
  },
  {
    id: "task",
    label: "Créer une tâche",
    hint: "Ajouter au Kanban",
    icon: <CheckSquare className="size-3.5" />,
  },
];

const DURATION_PRESETS = [15, 25, 30, 45, 60, 90, 120];
const BREAK_PRESETS = [5, 10, 15];
const ROUND_PRESETS = [1, 2, 3, 4];
const PRIORITY_OPTIONS: Array<{
  id: "low" | "medium" | "high";
  label: string;
}> = [
  { id: "low", label: "Faible" },
  { id: "medium", label: "Moyenne" },
  { id: "high", label: "Haute" },
];

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function QuickPlannerModal({
  open,
  initialMode = "slot",
  themePalette,
  themeMode,
  onClose,
  onScheduleSlot,
  onStartTimer,
  onCreateTask,
}: QuickPlannerModalProps) {
  const isLight = themeMode === "light";
  const resolved = useMemo(
    () => getThemeActionColors(themePalette, themeMode),
    [themePalette, themeMode]
  );

  const subjects = useMemo(() => {
    const loaded = loadSubjects()
      .map((s) => s.name)
      .filter(Boolean);
    return loaded.length > 0
      ? loaded
      : [
          "Mathématiques",
          "Physique-Chimie",
          "SVT & Biologie",
          "Philosophie",
          "Littérature & Français",
          "Histoire-Géographie",
          "Langues vivantes",
        ];
  }, [open]);

  const [mode, setMode] = useState<QuickPlannerMode>(initialMode);
  const [subject, setSubject] = useState<string>(
    subjects[0] ?? "Mathématiques"
  );
  const [title, setTitle] = useState<string>("");
  const [date, setDate] = useState<string>(getTodayIso);
  const [time, setTime] = useState<string>("18:00");
  const [durationMinutes, setDurationMinutes] = useState<number>(45);
  const [alsoCreateTask, setAlsoCreateTask] = useState<boolean>(true);

  const [breakMinutes, setBreakMinutes] = useState<number>(5);
  const [rounds, setRounds] = useState<number>(2);
  const [soundId, setSoundId] = useState<number>(POMODORO_SOUNDS[0]?.id ?? 1);

  const [priority, setPriority] = useState<"low" | "medium" | "high">("medium");
  const [includeDueDate, setIncludeDueDate] = useState<boolean>(true);
  const [description, setDescription] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setErrorMsg(null);
    if (!subjects.includes(subject) && subjects[0]) {
      setSubject(subjects[0]);
    }
  }, [open, initialMode, subjects, subject]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const trimmedTitle = title.trim();

  const handleSubmitSlot = () => {
    if (!date || !time) {
      setErrorMsg("Veuillez renseigner la date et l'heure du créneau.");
      return;
    }
    const finalTitle = trimmedTitle
      ? `${subject} · ${trimmedTitle}`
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
    onClose();
  };

  const handleSubmitTimer = () => {
    const finalTask = trimmedTitle ? `${subject} · ${trimmedTitle}` : subject;
    onStartTimer({
      task: finalTask,
      focusMinutes: durationMinutes,
      breakMinutes,
      rounds,
      soundId,
    });
    setTitle("");
    onClose();
  };

  const handleSubmitTask = () => {
    if (!trimmedTitle) {
      setErrorMsg("Indiquez un intitulé pour la tâche.");
      return;
    }
    onCreateTask({
      title: trimmedTitle,
      subject,
      priority,
      dueDate: includeDueDate ? date : undefined,
      dueTime: includeDueDate ? time : undefined,
      description: description.trim() || undefined,
    });
    setTitle("");
    setDescription("");
    onClose();
  };

  const activeMeta = MODES.find((m) => m.id === mode) ?? MODES[0];

  const surfaceCls = isLight
    ? "bg-white text-[#12141a] border-black/12"
    : "bg-[#121216] text-[#f4f4f6] border-white/12";
  const subtleCls = isLight
    ? "bg-black/[0.035] border-black/10"
    : "bg-white/[0.045] border-white/10";
  const inputCls = isLight
    ? "w-full rounded-xl border border-black/12 bg-white px-3 py-2 text-[13px] text-[#12141a] placeholder:text-black/40 focus:outline-none focus:ring-2 focus:ring-black/15"
    : "w-full rounded-xl border border-white/12 bg-[#1b1b22] px-3 py-2 text-[13px] text-[#f4f4f6] placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-white/20";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={activeMeta.label}
      onClick={onClose}
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ backgroundColor: isLight ? "#ffffff" : "#121216" }}
        className={`relative flex max-h-[90vh] w-full max-w-[540px] flex-col overflow-hidden rounded-3xl border shadow-2xl ${surfaceCls}`}
      >
        {/* Header */}
        <div
          className="flex items-start justify-between gap-3 border-b px-5 py-4"
          style={{
            borderColor: isLight
              ? "rgba(18, 20, 26, 0.08)"
              : "rgba(255, 255, 255, 0.08)",
          }}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className="flex size-7 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: `${resolved.accentHex}22`,
                  color: resolved.accentHex,
                }}
              >
                {activeMeta.icon}
              </span>
              <h2 className="text-[15px] font-semibold tracking-tight">
                {activeMeta.label}
              </h2>
            </div>
            <p
              className={`mt-1 text-[12px] ${
                isLight ? "text-[#525866]" : "text-white/55"
              }`}
            >
              Organisation rapide depuis la barre de fonctionnalités du chat.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className={`flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border transition-colors ${subtleCls} hover:opacity-80`}
          >
            <X className="size-4" />
          </button>
        </div>

        {/* 3-Tab Mode Switcher (Organisation only — Fiches stays in its own bar tool) */}
        <div
          className="grid grid-cols-3 gap-1.5 border-b px-5 py-3"
          style={{
            borderColor: isLight
              ? "rgba(18, 20, 26, 0.08)"
              : "rgba(255, 255, 255, 0.08)",
          }}
        >
          {MODES.map((m) => {
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setMode(m.id);
                  setErrorMsg(null);
                }}
                style={
                  active
                    ? {
                        backgroundColor: `${resolved.accentHex}1f`,
                        borderColor: `${resolved.accentHex}66`,
                        color: isLight ? "#12141a" : "#ffffff",
                      }
                    : undefined
                }
                className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border px-2 py-2.5 text-center transition-all ${
                  active
                    ? "font-semibold"
                    : `${subtleCls} ${
                        isLight
                          ? "text-[#525866] hover:text-[#12141a]"
                          : "text-white/60 hover:text-white"
                      }`
                }`}
              >
                <span style={active ? { color: resolved.accentHex } : undefined}>
                  {m.icon}
                </span>
                <span className="text-[11.5px] leading-none">{m.label}</span>
              </button>
            );
          })}
        </div>

        {/* Form Body */}
        <div className="no-scrollbar flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Subject Chips */}
          <div className="space-y-1.5">
            <label
              className={`block text-[11px] font-semibold uppercase tracking-wide ${
                isLight ? "text-[#525866]" : "text-white/55"
              }`}
            >
              Matière
            </label>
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

          {/* Title / Topic */}
          <div className="space-y-1.5">
            <label
              className={`block text-[11px] font-semibold uppercase tracking-wide ${
                isLight ? "text-[#525866]" : "text-white/55"
              }`}
            >
              {mode === "slot"
                ? "Objectif de la séance (optionnel)"
                : mode === "timer"
                  ? "Que révisez-vous ? (optionnel)"
                  : "Titre de la tâche"}
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder={
                mode === "slot"
                  ? "Ex : Intégrales & suites numériques"
                  : mode === "timer"
                    ? "Ex : Exercices de cinétique chimique"
                    : "Ex : Refaire le DS n°3 de probabilités"
              }
              className={inputCls}
            />
          </div>

          {mode === "slot" && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label
                    className={`block text-[11px] font-semibold uppercase tracking-wide ${
                      isLight ? "text-[#525866]" : "text-white/55"
                    }`}
                  >
                    Date
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    className={`block text-[11px] font-semibold uppercase tracking-wide ${
                      isLight ? "text-[#525866]" : "text-white/55"
                    }`}
                  >
                    Heure de début
                  </label>
                  <input
                    type="time"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    className={inputCls}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  className={`block text-[11px] font-semibold uppercase tracking-wide ${
                    isLight ? "text-[#525866]" : "text-white/55"
                  }`}
                >
                  Durée ({durationMinutes} min)
                </label>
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
                                backgroundColor: `${resolved.accentHex}24`,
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
            </>
          )}

          {mode === "timer" && (
            <>
              <div className="space-y-1.5">
                <label
                  className={`block text-[11px] font-semibold uppercase tracking-wide ${
                    isLight ? "text-[#525866]" : "text-white/55"
                  }`}
                >
                  Temps de focus ({durationMinutes} min)
                </label>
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
                                backgroundColor: `${resolved.accentHex}24`,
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
                  <label
                    className={`block text-[11px] font-semibold uppercase tracking-wide ${
                      isLight ? "text-[#525866]" : "text-white/55"
                    }`}
                  >
                    Pause courte
                  </label>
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
                                  backgroundColor: `${resolved.accentHex}24`,
                                  borderColor: resolved.accentHex,
                                }
                              : undefined
                          }
                          className={`flex-1 cursor-pointer rounded-xl border py-1.5 font-mono text-[12px] font-medium ${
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
                  <label
                    className={`block text-[11px] font-semibold uppercase tracking-wide ${
                      isLight ? "text-[#525866]" : "text-white/55"
                    }`}
                  >
                    Intervalles
                  </label>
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
                                  backgroundColor: `${resolved.accentHex}24`,
                                  borderColor: resolved.accentHex,
                                }
                              : undefined
                          }
                          className={`flex-1 cursor-pointer rounded-xl border py-1.5 font-mono text-[12px] font-medium ${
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

              <div className="space-y-1.5">
                <label
                  className={`block text-[11px] font-semibold uppercase tracking-wide ${
                    isLight ? "text-[#525866]" : "text-white/55"
                  }`}
                >
                  Sonnerie
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {POMODORO_SOUNDS.map((s) => {
                    const active = soundId === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSoundId(s.id)}
                        style={
                          active
                            ? {
                                backgroundColor: `${resolved.accentHex}24`,
                                borderColor: resolved.accentHex,
                              }
                            : undefined
                        }
                        className={`cursor-pointer rounded-xl border px-3 py-1.5 text-[12px] font-medium ${
                          active ? "" : subtleCls
                        }`}
                      >
                        {s.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {mode === "task" && (
            <>
              <div className="space-y-1.5">
                <label
                  className={`block text-[11px] font-semibold uppercase tracking-wide ${
                    isLight ? "text-[#525866]" : "text-white/55"
                  }`}
                >
                  Priorité
                </label>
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
                                backgroundColor: `${resolved.accentHex}24`,
                                borderColor: resolved.accentHex,
                              }
                            : undefined
                        }
                        className={`cursor-pointer rounded-xl border py-2 text-[12.5px] font-medium ${
                          active ? "" : subtleCls
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label
                className={`flex cursor-pointer items-center gap-2.5 rounded-2xl border px-3.5 py-2 text-[12.5px] ${subtleCls}`}
              >
                <input
                  type="checkbox"
                  checked={includeDueDate}
                  onChange={(e) => setIncludeDueDate(e.target.checked)}
                  className="size-4 rounded"
                  style={{ accentColor: resolved.accentHex }}
                />
                <span>Ajouter une échéance</span>
              </label>

              {includeDueDate && (
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className={inputCls}
                  />
                  <input
                    type="time"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    className={inputCls}
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  className={`block text-[11px] font-semibold uppercase tracking-wide ${
                    isLight ? "text-[#525866]" : "text-white/55"
                  }`}
                >
                  Notes / Détails (optionnel)
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Exercices ciblés, pages du manuel, notions à revoir..."
                  className={inputCls}
                />
              </div>
            </>
          )}

          {errorMsg && (
            <div
              role="alert"
              className={`rounded-xl border px-3 py-2 text-[12px] ${
                isLight
                  ? "border-rose-500/30 bg-rose-50 text-rose-700"
                  : "border-rose-400/30 bg-rose-500/10 text-rose-200"
              }`}
            >
              {errorMsg}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div
          className="flex flex-wrap items-center justify-end gap-2 border-t px-5 py-3.5"
          style={{
            borderColor: isLight
              ? "rgba(18, 20, 26, 0.08)"
              : "rgba(255, 255, 255, 0.08)",
          }}
        >
          <button
            type="button"
            onClick={onClose}
            className={`cursor-pointer rounded-xl border px-3.5 py-2 text-[12.5px] font-medium transition-colors ${subtleCls} hover:opacity-85`}
          >
            Annuler
          </button>

          {mode === "slot" && (
            <button
              type="button"
              onClick={handleSubmitSlot}
              style={{
                backgroundColor: resolved.buttonBg,
                color: resolved.buttonText,
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-[12.5px] font-semibold transition-opacity hover:opacity-90"
            >
              <CalendarPlus className="size-3.5" />
              <span>Ajouter le créneau</span>
            </button>
          )}

          {mode === "timer" && (
            <button
              type="button"
              onClick={handleSubmitTimer}
              style={{
                backgroundColor: resolved.buttonBg,
                color: resolved.buttonText,
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-[12.5px] font-semibold transition-opacity hover:opacity-90"
            >
              <Timer className="size-3.5" />
              <span>Lancer en plein écran</span>
            </button>
          )}

          {mode === "task" && (
            <button
              type="button"
              onClick={handleSubmitTask}
              style={{
                backgroundColor: resolved.buttonBg,
                color: resolved.buttonText,
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-[12.5px] font-semibold transition-opacity hover:opacity-90"
            >
              <CheckSquare className="size-3.5" />
              <span>Créer la tâche</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
