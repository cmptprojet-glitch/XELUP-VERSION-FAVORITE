"use client";

import React, { useState } from "react";
import {
  Calendar,
  Check,
  CheckSquare,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";

export interface StudyTask {
  id: string;
  title: string;
  subject: "Mathématiques" | "Physique-Chimie" | "SVT" | "Général";
  done: boolean;
  xpReward: number;
}

export interface ScheduleSlot {
  id: string;
  day: string;
  time: string;
  subject: string;
  topic: string;
}

const DAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

interface TasksModalProps {
  open: boolean;
  tasks: StudyTask[];
  onClose: () => void;
  onToggleTask: (id: string) => void;
  onAddTask: (title: string, subject: StudyTask["subject"]) => void;
  onDeleteTask: (id: string) => void;
}

export const TasksModal: React.FC<TasksModalProps> = ({
  open,
  tasks,
  onClose,
  onToggleTask,
  onAddTask,
  onDeleteTask,
}) => {
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState<StudyTask["subject"]>("Mathématiques");

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    onAddTask(trimmed, subject);
    setTitle("");
  };

  const completedCount = tasks.filter((t) => t.done).length;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: "spring", duration: 0.25, bounce: 0.08 }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[82vh] w-full max-w-lg flex-col overflow-hidden rounded-[26px] border border-white/[0.1] bg-[#101012] p-5 text-[#ececee] shadow-[0_30px_70px_rgba(0,0,0,0.85)]"
          >
            <div className="mb-3 flex items-center justify-between border-b border-white/[0.08] pb-3">
              <div className="flex items-center gap-2.5 text-sm">
                <CheckSquare className="size-4 text-white/80" />
                <span className="font-medium text-white">Tâches d&apos;étude</span>
                <span aria-hidden="true" className="text-white/25">·</span>
                <span className="font-mono text-xs text-white/50 tabular-nums">
                  {completedCount}/{tasks.length}
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer les tâches"
                className="flex size-7 cursor-pointer items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-white/75 hover:bg-white/15 hover:text-white"
              >
                <X className="size-3.5" />
              </button>
            </div>

            <form onSubmit={handleAdd} className="mb-3 flex flex-wrap gap-2">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ajouter une tâche (ex: Fiche dérivées)…"
                className="min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-white placeholder:text-white/40 focus:border-white/25 focus:outline-none"
              />
              <select
                value={subject}
                onChange={(e) =>
                  setSubject(e.target.value as StudyTask["subject"])
                }
                aria-label="Matière"
                className="rounded-xl border border-white/10 bg-[#18181b] px-2.5 py-2 text-xs text-white/85 focus:border-white/25 focus:outline-none"
              >
                <option value="Mathématiques">Maths</option>
                <option value="Physique-Chimie">Physique-Chimie</option>
                <option value="SVT">SVT</option>
                <option value="Général">Général</option>
              </select>
              <button
                type="submit"
                className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-white px-3 py-2 text-xs font-medium text-black hover:bg-white/90"
              >
                <Plus className="size-3.5" />
                <span>Ajouter</span>
              </button>
            </form>

            <div className="no-scrollbar flex-1 space-y-2 overflow-y-auto">
              {tasks.length === 0 ? (
                <p className="py-8 text-center text-xs text-white/45">
                  Aucune tâche enregistrée. Ajoutez un objectif pour gagner de
                  l&apos;XP.
                </p>
              ) : (
                tasks.map((task) => (
                  <div
                    key={task.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => onToggleTask(task.id)}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                    >
                      <span
                        className={`flex size-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                          task.done
                            ? "border-white bg-white text-black"
                            : "border-white/25 bg-transparent"
                        }`}
                      >
                        {task.done && <Check className="size-3.5" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div
                          className={`truncate text-xs font-medium ${
                            task.done
                              ? "text-white/40 line-through"
                              : "text-white/90"
                          }`}
                        >
                          {task.title}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-white/45">
                          <span>{task.subject}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            +{task.xpReward} XP
                          </span>
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteTask(task.id)}
                      aria-label={`Supprimer ${task.title}`}
                      className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-white/40 transition-colors hover:bg-white/[0.08] hover:text-white"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

interface ScheduleModalProps {
  open: boolean;
  slots: ScheduleSlot[];
  onClose: () => void;
  onAddSlot: (slot: Omit<ScheduleSlot, "id">) => void;
  onDeleteSlot: (id: string) => void;
  onStartSlotRevision: (slot: ScheduleSlot) => void;
}

export const ScheduleModal: React.FC<ScheduleModalProps> = ({
  open,
  slots,
  onClose,
  onAddSlot,
  onDeleteSlot,
  onStartSlotRevision,
}) => {
  const [day, setDay] = useState("Lun");
  const [time, setTime] = useState("18:00");
  const [subject, setSubject] = useState("Mathématiques");
  const [topic, setTopic] = useState("");

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;
    onAddSlot({ day, time, subject, topic: topic.trim() });
    setTopic("");
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: "spring", duration: 0.25, bounce: 0.08 }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[82vh] w-full max-w-xl flex-col overflow-hidden rounded-[26px] border border-white/[0.1] bg-[#101012] p-5 text-[#ececee] shadow-[0_30px_70px_rgba(0,0,0,0.85)]"
          >
            <div className="mb-3 flex items-center justify-between border-b border-white/[0.08] pb-3">
              <div className="flex items-center gap-2.5 text-sm">
                <Calendar className="size-4 text-white/80" />
                <span className="font-medium text-white">Emploi du temps</span>
                <span aria-hidden="true" className="text-white/25">·</span>
                <span className="font-mono text-xs text-white/50 tabular-nums">
                  {slots.length} créneaux
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer l'emploi du temps"
                className="flex size-7 cursor-pointer items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-white/75 hover:bg-white/15 hover:text-white"
              >
                <X className="size-3.5" />
              </button>
            </div>

            <form
              onSubmit={handleAdd}
              className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-[72px_92px_130px_1fr_auto]"
            >
              <select
                value={day}
                onChange={(e) => setDay(e.target.value)}
                aria-label="Jour"
                className="rounded-xl border border-white/10 bg-[#18181b] px-2.5 py-2 text-xs text-white focus:outline-none"
              >
                {DAYS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                aria-label="Heure"
                className="rounded-xl border border-white/10 bg-[#18181b] px-2 py-2 font-mono text-xs text-white focus:outline-none"
              />
              <select
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                aria-label="Matière"
                className="rounded-xl border border-white/10 bg-[#18181b] px-2.5 py-2 text-xs text-white focus:outline-none"
              >
                <option value="Mathématiques">Mathématiques</option>
                <option value="Physique-Chimie">Physique-Chimie</option>
                <option value="SVT">Biologie · SVT</option>
              </select>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Chapitre / révision…"
                className="min-w-0 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-white placeholder:text-white/40 focus:border-white/25 focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-xl bg-white px-3 py-2 text-xs font-medium text-black hover:bg-white/90"
              >
                <Plus className="size-3.5" />
                <span>Ajouter</span>
              </button>
            </form>

            <div className="no-scrollbar flex-1 space-y-2 overflow-y-auto">
              {slots.length === 0 ? (
                <p className="py-8 text-center text-xs text-white/45">
                  Aucun créneau planifié.
                </p>
              ) : (
                slots.map((slot) => (
                  <div
                    key={slot.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono font-medium text-white tabular-nums">
                          {slot.day} · {slot.time}
                        </span>
                        <span aria-hidden="true" className="text-white/25">·</span>
                        <span className="text-white/65">{slot.subject}</span>
                      </div>
                      <div className="mt-0.5 truncate text-xs font-medium text-white/90">
                        {slot.topic}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onStartSlotRevision(slot);
                          onClose();
                        }}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/12 bg-white/[0.05] px-2.5 py-1 text-[11px] text-white/85 hover:bg-white/[0.12]"
                      >
                        <Sparkles className="size-3" />
                        <span>Réviser</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSlot(slot.id)}
                        aria-label={`Supprimer ${slot.topic}`}
                        className="flex size-7 cursor-pointer items-center justify-center rounded-lg text-white/40 transition-colors hover:bg-white/[0.08] hover:text-white"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
