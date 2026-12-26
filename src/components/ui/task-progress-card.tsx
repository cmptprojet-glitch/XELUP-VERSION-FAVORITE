"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Flag,
  Hexagon,
  Hourglass,
  Plus,
} from "lucide-react";
import { cn } from "../../lib/utils";
import {
  enqueueOfflineAction,
  getEntitySyncStatus,
  getOfflineSyncSnapshot,
  isCurrentlyOffline,
  subscribeOfflineSync,
} from "../../lib/offlineSyncQueue";
import { OfflineRowSyncBadge } from "../OfflineSyncCapsule";

export interface TaskItem {
  id: string;
  label: string;
  done?: boolean;
  subject?: string;
  priority?: "low" | "medium" | "high";
  status?: "backlog" | "progress" | "done";
}

export interface TaskSubjectPill {
  name: string;
  color: string;
}

type PriorityFilter = "Toutes" | "Haute" | "Moyenne" | "Basse";
type StatusFilter = "Tous" | "À faire" | "En cours" | "Terminé";

const PRIORITY_STYLES: Record<PriorityFilter, string> = {
  Toutes:
    "bg-[var(--surface-subtle)] text-[var(--foreground-muted)]",
  Haute:
    "bg-rose-500/12 text-rose-600 dark:text-rose-400",
  Moyenne:
    "bg-amber-500/12 text-amber-600 dark:text-amber-400",
  Basse:
    "bg-sky-500/12 text-sky-600 dark:text-sky-400",
};

const STATUS_STYLES: Record<StatusFilter, string> = {
  Tous: "bg-[var(--surface-subtle)] text-[var(--foreground-muted)]",
  "À faire": "bg-zinc-500/12 text-zinc-600 dark:text-zinc-300",
  "En cours": "bg-amber-500/12 text-amber-600 dark:text-amber-400",
  Terminé: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
};

function FilterPill<T extends string>({
  value,
  options,
  styles,
  isLight,
  onChange,
}: {
  value: T;
  options: T[];
  styles: Record<T, string>;
  isLight?: boolean;
  onChange: (v: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  return (
    <div ref={ref} className="relative" data-no-drag="true">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "flex cursor-pointer items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-medium whitespace-nowrap transition-colors",
          styles[value]
        )}
      >
        <span>{value}</span>
        <ChevronDown
          className={cn("size-3 transition-transform", open && "rotate-180")}
        />
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul
            initial={{ opacity: 0, y: -4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.97 }}
            transition={{ duration: 0.14 }}
            style={{
              backgroundColor: isLight ? "#ffffff" : "#16161c",
            }}
            className="absolute left-0 top-full z-30 mt-1.5 min-w-[128px] rounded-xl border border-[var(--border-strong)] p-1 shadow-xl"
          >
            {options.map((opt) => (
              <li key={opt}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(opt);
                    setOpen(false);
                  }}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1 text-left text-[11px] text-[var(--foreground)] transition-colors hover:bg-[var(--surface-subtle)]"
                >
                  <span className={cn("rounded-md px-1.5 py-0.5", styles[opt])}>
                    {opt}
                  </span>
                  {opt === value && (
                    <Check className="size-3 text-[var(--foreground-muted)]" />
                  )}
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

export interface TaskProgressCardProps {
  title?: string;
  tasks: TaskItem[];
  subjects?: TaskSubjectPill[];
  maxVisible?: number;
  compact?: boolean;
  showFilters?: boolean;
  isLight?: boolean;
  accentHex?: string;
  onToggleTask?: (id: string) => void;
  onOpenAll?: () => void;
  className?: string;
}

export function TaskProgressCard({
  title = "Tâches",
  tasks,
  subjects = [],
  maxVisible,
  compact = false,
  showFilters = false,
  isLight = false,
  onToggleTask,
  onOpenAll,
  className,
}: TaskProgressCardProps) {
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const [priorityFilter, setPriorityFilter] =
    useState<PriorityFilter>("Toutes");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("Tous");
  const syncSnap = useSyncExternalStore(
    subscribeOfflineSync,
    getOfflineSyncSnapshot,
    getOfflineSyncSnapshot
  );

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (
        selectedSubject &&
        (t.subject ?? "").trim().toLowerCase() !==
          selectedSubject.trim().toLowerCase()
      ) {
        return false;
      }
      if (priorityFilter === "Haute" && t.priority !== "high") return false;
      if (priorityFilter === "Moyenne" && t.priority !== "medium") return false;
      if (priorityFilter === "Basse" && t.priority !== "low") return false;

      if (statusFilter === "À faire" && t.status !== "backlog") return false;
      if (statusFilter === "En cours" && t.status !== "progress") return false;
      if (statusFilter === "Terminé" && !t.done && t.status !== "done") {
        return false;
      }
      return true;
    });
  }, [tasks, selectedSubject, priorityFilter, statusFilter]);

  const doneCount = filteredTasks.filter((t) => t.done).length;
  const totalCount = filteredTasks.length;
  const pct = totalCount ? Math.round((doneCount / totalCount) * 100) : 0;

  const displayedTasks = useMemo(() => {
    // Keep undone tasks first, completed tasks slightly lower so checklist stays actionable
    const sorted = [...filteredTasks].sort(
      (a, b) => Number(Boolean(a.done)) - Number(Boolean(b.done))
    );
    return typeof maxVisible === "number" ? sorted.slice(0, maxVisible) : sorted;
  }, [filteredTasks, maxVisible]);

  return (
    <div
      className={cn(
        "flex h-full min-h-0 w-full flex-col justify-between gap-2 overflow-hidden p-4 pb-6 text-[var(--foreground)]",
        compact ? "p-3.5 pb-6" : "p-4 pb-7",
        className
      )}
    >
      {/* Top section: Title + Progress Pill */}
      <div className="flex shrink-0 flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div
              className={cn(
                "grid shrink-0 place-items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]",
                compact ? "size-7 rounded-lg" : "size-8.5"
              )}
            >
              <Hexagon
                className={cn(
                  "text-[var(--foreground)]",
                  compact ? "size-3.5" : "size-4"
                )}
              />
            </div>
            <h3
              className={cn(
                "truncate font-semibold tracking-tight text-[var(--foreground)]",
                compact ? "text-[13px]" : "text-[14.5px]"
              )}
            >
              {title}
            </h3>
          </div>

          {onOpenAll && (
            <button
              type="button"
              data-no-drag="true"
              onClick={onOpenAll}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium whitespace-nowrap text-[var(--foreground-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
            >
              <span>Ouvrir</span>
              <ArrowUpRight className="size-3" />
            </button>
          )}
        </div>

        {/* Completion Progress Pill */}
        <div className="inline-flex w-fit max-w-full items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/50 py-1 pr-2.5 pl-1.5">
          <span className="grid size-4 shrink-0 place-items-center rounded-full border border-[var(--border-strong)]">
            <Check className="size-2.5 text-[var(--foreground-muted)]" />
          </span>
          <span className="shrink-0 text-[11px] font-medium text-[var(--foreground-muted)] tabular-nums">
            {doneCount} / {totalCount}
          </span>
          <div
            className={cn(
              "h-1.5 overflow-hidden rounded-full bg-[var(--border-subtle)]",
              compact ? "w-14" : "w-24"
            )}
          >
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-emerald-500"
              initial={false}
              animate={{ width: `${pct}%` }}
              transition={{ type: "spring", stiffness: 130, damping: 20 }}
            />
          </div>
          <span className="shrink-0 text-right font-mono text-[10.5px] font-medium text-[var(--foreground-muted)] tabular-nums">
            {pct}%
          </span>
        </div>
      </div>

      {/* Middle section: Tree-Connected Checkable Tasks */}
      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto pr-0.5">
        {displayedTasks.length === 0 ? (
          <div className="flex h-full min-h-[54px] items-center justify-between gap-2 py-2">
            <p className="text-[12px] text-[var(--foreground-muted)]">
              Aucune tâche pour ce filtre.
            </p>
            {selectedSubject ||
            priorityFilter !== "Toutes" ||
            statusFilter !== "Tous" ? (
              <button
                type="button"
                data-no-drag="true"
                onClick={() => {
                  setSelectedSubject(null);
                  setPriorityFilter("Toutes");
                  setStatusFilter("Tous");
                }}
                className="shrink-0 cursor-pointer rounded-lg border border-[var(--border-subtle)] px-2 py-1 text-[11px] font-medium text-[var(--foreground)] hover:bg-[var(--surface-subtle)]"
              >
                Tout afficher
              </button>
            ) : (
              onOpenAll && (
                <button
                  type="button"
                  data-no-drag="true"
                  onClick={onOpenAll}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2 py-1 text-[11px] font-medium text-[var(--foreground)] hover:bg-[var(--surface-subtle)]"
                >
                  <Plus className="size-3" />
                  Ajouter
                </button>
              )
            )}
          </div>
        ) : (
          <ul className="relative space-y-0.5 pl-4">
            <span
              aria-hidden="true"
              className="absolute top-0 bottom-3 left-[6px] w-px bg-[var(--border-strong)]"
            />
            {displayedTasks.map((t) => {
              const rowSyncStatus = getEntitySyncStatus(syncSnap, t.id);
              return (
                <li key={t.id} className="relative">
                  <span
                    aria-hidden="true"
                    className="absolute top-1/2 -left-[10px] h-px w-2.5 bg-[var(--border-strong)]"
                  />
                  <button
                    type="button"
                    data-no-drag="true"
                    onClick={() => {
                      if (!t.done && isCurrentlyOffline()) {
                        enqueueOfflineAction({
                          kind: "task",
                          entityId: t.id,
                          label: t.label,
                          xpDelta: 15,
                        });
                      }
                      onToggleTask?.(t.id);
                    }}
                    className="group flex w-full cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-[var(--surface-subtle)]"
                  >
                    <span
                      className={cn(
                        "grid size-3.5 shrink-0 place-items-center rounded-full border transition-colors",
                        t.done
                          ? rowSyncStatus === "waiting"
                            ? "border-sky-400/70 bg-sky-400/20 text-sky-200"
                            : "border-emerald-500 bg-emerald-500 text-white"
                          : "border-[var(--border-strong)] group-hover:border-[var(--foreground)]"
                      )}
                    >
                      <AnimatePresence>
                        {t.done && (
                          <motion.span
                            initial={{ scale: 0 }}
                            animate={{ scale: 1 }}
                            exit={{ scale: 0 }}
                            transition={{
                              type: "spring",
                              stiffness: 500,
                              damping: 26,
                            }}
                          >
                            <Check className="size-2.5" strokeWidth={3} />
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </span>
                    <span
                      className={cn(
                        "min-w-0 flex-1 truncate transition-colors",
                        compact ? "text-[11.5px]" : "text-[12.5px]",
                        t.done
                          ? "text-[var(--foreground-faint)] line-through"
                          : "font-medium text-[var(--foreground)]"
                      )}
                    >
                      {t.label}
                    </span>
                    <OfflineRowSyncBadge status={rowSyncStatus} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Optional Interactive Priority / Status Filters on larger widget sizes */}
      {showFilters && (
        <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[var(--border-subtle)] pt-2">
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1 text-[11px] text-[var(--foreground-muted)]">
              <Flag className="size-3" />
              <span>Priorité</span>
            </span>
            <FilterPill<PriorityFilter>
              value={priorityFilter}
              options={["Toutes", "Haute", "Moyenne", "Basse"]}
              styles={PRIORITY_STYLES}
              isLight={isLight}
              onChange={setPriorityFilter}
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1 text-[11px] text-[var(--foreground-muted)]">
              <Hourglass className="size-3" />
              <span>Statut</span>
            </span>
            <FilterPill<StatusFilter>
              value={statusFilter}
              options={["Tous", "À faire", "En cours", "Terminé"]}
              styles={STATUS_STYLES}
              isLight={isLight}
              onChange={setStatusFilter}
            />
          </div>
        </div>
      )}

      {/* Bottom Subject Pills with Tout button */}
      {subjects.length > 0 && (
        <div
          data-no-drag="true"
          className="no-scrollbar flex shrink-0 items-center gap-1.5 overflow-x-auto pt-0.5"
        >
          <button
            type="button"
            onClick={() => setSelectedSubject(null)}
            aria-pressed={selectedSubject === null}
            className={cn(
              "inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap transition-colors",
              selectedSubject === null
                ? "border-[var(--foreground)] bg-[var(--foreground)] text-[var(--background)]"
                : "border-[var(--border-subtle)] bg-[var(--surface-subtle)]/40 text-[var(--foreground-muted)] hover:border-[var(--border-strong)] hover:text-[var(--foreground)]"
            )}
          >
            <span>Tout</span>
          </button>
          {subjects.map((sub) => {
            const active =
              selectedSubject?.trim().toLowerCase() ===
              sub.name.trim().toLowerCase();
            return (
              <button
                key={sub.name}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  setSelectedSubject((prev) =>
                    prev?.trim().toLowerCase() === sub.name.trim().toLowerCase()
                      ? null
                      : sub.name
                  )
                }
                style={
                  active
                    ? {
                        borderColor: sub.color,
                        backgroundColor: `${sub.color}1a`,
                      }
                    : undefined
                }
                className={cn(
                  "inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border py-0.5 pr-2.5 pl-1.5 text-[11px] font-medium whitespace-nowrap transition-colors",
                  active
                    ? "text-[var(--foreground)]"
                    : "border-[var(--border-subtle)] bg-[var(--surface-subtle)]/40 text-[var(--foreground-muted)] hover:border-[var(--border-strong)] hover:text-[var(--foreground)]"
                )}
              >
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: sub.color }}
                />
                <span>{sub.name}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default TaskProgressCard;
