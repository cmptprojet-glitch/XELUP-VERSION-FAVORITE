"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type KeyboardEvent,
} from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  CheckCircle2,
  RotateCcw,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { getSubjectColor } from "../../lib/subjectColors";

export interface VerificationTaskStep {
  id: string;
  label: string;
  description: string;
  subject?: string;
  colorHex?: string;
  icon?: ComponentType<{ className?: string }>;
  done?: boolean;
  status?: "backlog" | "progress" | "done";
}

const ROW_H = 54;
const RING_C = 2 * Math.PI * 18;

export interface VerificationStepsProps {
  title?: string;
  subtitle?: string;
  steps: VerificationTaskStep[];
  subjectColors?: Record<string, string>;
  accentHex?: string;
  isLight?: boolean;
  compact?: boolean;
  initialActive?: number;
  onToggleTask?: (taskId: string) => void;
  onOpenAll?: () => void;
  onComplete?: () => void;
  className?: string;
}

export function VerificationSteps({
  title = "Tâches",
  subtitle,
  steps,
  subjectColors,
  accentHex = "#38bdf8",
  isLight = false,
  compact = false,
  initialActive,
  onToggleTask,
  onOpenAll,
  onComplete,
  className,
}: VerificationStepsProps) {
  const [selectedSubject, setSelectedSubject] = useState<string>("Toutes");

  const subjects = useMemo(() => {
    const names = Array.from(
      new Set(
        steps
          .map((s) => s.subject?.trim())
          .filter((v): v is string => Boolean(v && v.length > 0))
      )
    );
    return names.map((name) => {
      const explicit = subjectColors?.[name.toLowerCase()];
      const tok = getSubjectColor(name);
      return {
        name,
        color: explicit || (isLight ? tok.lightHex : tok.hex),
      };
    });
  }, [steps, subjectColors, isLight]);

  const activeSubjectFilter =
    selectedSubject !== "Toutes" &&
    subjects.some((s) => s.name.toLowerCase() === selectedSubject.toLowerCase())
      ? selectedSubject
      : "Toutes";

  const visibleSteps = useMemo(() => {
    if (activeSubjectFilter === "Toutes") return steps;
    return steps.filter(
      (s) =>
        (s.subject?.trim().toLowerCase() ?? "") ===
        activeSubjectFilter.trim().toLowerCase()
    );
  }, [steps, activeSubjectFilter]);

  const firstOpenIdx = useMemo(
    () => visibleSteps.findIndex((s) => !s.done),
    [visibleSteps]
  );

  const [active, setActive] = useState(
    initialActive ?? (firstOpenIdx === -1 ? 0 : firstOpenIdx)
  );
  const rowRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const hasInteracted = useRef(false);

  useEffect(() => {
    if (visibleSteps.length === 0) {
      setActive(0);
      return;
    }
    setActive((prev) => Math.max(0, Math.min(visibleSteps.length - 1, prev)));
  }, [visibleSteps.length]);

  useEffect(() => {
    const idx = visibleSteps.findIndex((s) => !s.done);
    setActive(idx === -1 ? 0 : idx);
  }, [activeSubjectFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (hasInteracted.current) {
      rowRefs.current[active]?.focus({ preventScroll: true });
    }
  }, [active]);

  const doneCount = visibleSteps.filter((s) => s.done).length;
  const totalCount = visibleSteps.length;
  const allDone = totalCount > 0 && doneCount === totalCount;
  const pct = totalCount ? (doneCount / totalCount) * 100 : 0;
  const current = visibleSteps[active];

  const activeAccentHex = useMemo(() => {
    if (activeSubjectFilter !== "Toutes") {
      const match = subjects.find(
        (s) => s.name.toLowerCase() === activeSubjectFilter.toLowerCase()
      );
      if (match) return match.color;
    }
    return accentHex;
  }, [activeSubjectFilter, subjects, accentHex]);

  const getStepColor = (step: VerificationTaskStep): string => {
    if (step.colorHex) return step.colorHex;
    const key = step.subject?.trim().toLowerCase();
    if (key && subjectColors?.[key]) return subjectColors[key];
    if (step.subject?.trim()) {
      const tok = getSubjectColor(step.subject);
      return isLight ? tok.lightHex : tok.hex;
    }
    return accentHex;
  };

  const move = (to: number) => {
    if (visibleSteps.length === 0) return;
    hasInteracted.current = true;
    setActive(Math.max(0, Math.min(visibleSteps.length - 1, to)));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      move(active + 1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      move(active - 1);
    } else if (e.key === "Home") {
      e.preventDefault();
      move(0);
    } else if (e.key === "End") {
      e.preventDefault();
      move(visibleSteps.length - 1);
    }
  };

  const advance = () => {
    if (!current || allDone) return;
    if (!current.done) {
      onToggleTask?.(current.id);
    }
    const after = visibleSteps.findIndex((s, i) => i > active && !s.done);
    const anyOpen = visibleSteps.findIndex((s, i) => i !== active && !s.done);
    const target = after !== -1 ? after : anyOpen;
    if (target === -1) {
      onComplete?.();
    } else {
      setActive(target);
    }
  };

  const resetOrOpenAll = () => {
    if (onOpenAll) {
      onOpenAll();
      return;
    }
    setActive(0);
  };

  const viewportH = compact ? 156 : 232;
  const offset = viewportH / 2 - (active * ROW_H + ROW_H / 2);

  return (
    <div
      className={cn(
        "flex h-full min-h-0 w-full flex-col justify-between overflow-hidden rounded-3xl p-2",
        isLight
          ? "bg-transparent text-slate-900"
          : "bg-transparent text-[var(--foreground)]",
        className
      )}
    >
      {/* Header with step count, title, and animated completion ring */}
      <div className="flex shrink-0 items-start justify-between gap-2 px-3 pt-2 pb-1.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="text-[10.5px] font-medium uppercase tracking-wider text-[var(--foreground-faint)]">
              {totalCount > 0
                ? `Étape ${Math.min(active + 1, totalCount)} sur ${totalCount}`
                : "Aucune tâche"}
            </p>
            {onOpenAll && (
              <button
                type="button"
                data-no-drag="true"
                onClick={onOpenAll}
                className="inline-flex cursor-pointer items-center gap-0.5 text-[10.5px] font-medium text-[var(--foreground-muted)] transition-colors hover:text-[var(--foreground)]"
              >
                Tout voir
                <ArrowUpRight className="size-3" />
              </button>
            )}
          </div>
          <h3 className="mt-0.5 truncate text-[16px] font-semibold tracking-tight text-[var(--foreground)]">
            {title}
          </h3>
          {subtitle && (
            <p className="truncate text-[11.5px] text-[var(--foreground-muted)]">
              {subtitle}
            </p>
          )}
        </div>

        <div className="relative grid size-11 shrink-0 place-items-center">
          <svg viewBox="0 0 44 44" className="absolute inset-0 -rotate-90">
            <circle
              cx="22"
              cy="22"
              r="18"
              fill="none"
              strokeWidth="3"
              className={isLight ? "stroke-black/10" : "stroke-white/12"}
            />
            <motion.circle
              cx="22"
              cy="22"
              r="18"
              fill="none"
              strokeWidth="3"
              strokeLinecap="round"
              style={{ stroke: activeAccentHex }}
              initial={false}
              strokeDasharray={RING_C}
              animate={{ strokeDashoffset: RING_C * (1 - pct / 100) }}
              transition={{ type: "spring", stiffness: 120, damping: 20 }}
            />
          </svg>
          <span className="text-[11px] font-semibold tabular-nums text-[var(--foreground)]">
            {doneCount}/{totalCount}
          </span>
        </div>
      </div>

      {/* Subject filter chips (par matière) */}
      {subjects.length > 0 && (
        <div
          data-no-drag="true"
          className="no-scrollbar flex shrink-0 items-center gap-1.5 overflow-x-auto px-3 pb-1.5"
        >
          <button
            type="button"
            onClick={() => setSelectedSubject("Toutes")}
            className={cn(
              "inline-flex h-6 shrink-0 cursor-pointer items-center rounded-full border px-2.5 text-[11px] font-medium whitespace-nowrap transition-colors",
              activeSubjectFilter === "Toutes"
                ? isLight
                  ? "border-transparent bg-slate-900 text-white"
                  : "border-transparent bg-white text-black"
                : isLight
                  ? "border-black/10 bg-white/70 text-slate-600 hover:text-slate-900"
                  : "border-white/12 bg-white/5 text-white/65 hover:text-white"
            )}
          >
            Toutes
          </button>
          {subjects.map((sub) => {
            const isSelected =
              activeSubjectFilter.toLowerCase() === sub.name.toLowerCase();
            return (
              <button
                key={sub.name}
                type="button"
                onClick={() => setSelectedSubject(sub.name)}
                style={
                  isSelected
                    ? {
                        borderColor: `${sub.color}88`,
                        backgroundColor: `${sub.color}22`,
                        color: sub.color,
                      }
                    : undefined
                }
                className={cn(
                  "inline-flex h-6 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-medium whitespace-nowrap transition-colors",
                  isSelected
                    ? "font-semibold"
                    : isLight
                      ? "border-black/10 bg-white/70 text-slate-600 hover:text-slate-900"
                      : "border-white/12 bg-white/5 text-white/65 hover:text-white"
                )}
              >
                <span
                  aria-hidden="true"
                  className="size-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: sub.color }}
                />
                <span>{sub.name}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Masked Drum List */}
      {totalCount === 0 ? (
        <div className="flex min-h-[120px] flex-1 flex-col items-center justify-center gap-1.5 px-4 text-center">
          <CheckCircle2 className="size-6 text-[var(--foreground-faint)]" />
          <p className="text-xs font-medium text-[var(--foreground-muted)]">
            Aucune tâche dans cette matière
          </p>
        </div>
      ) : (
        <div
          role="group"
          aria-label="Liste des tâches"
          onKeyDown={onKeyDown}
          data-no-drag="true"
          className="relative min-h-[112px] flex-1 overflow-hidden"
          style={{
            height: viewportH,
            maskImage:
              "linear-gradient(to bottom, transparent, black 22%, black 78%, transparent)",
            WebkitMaskImage:
              "linear-gradient(to bottom, transparent, black 22%, black 78%, transparent)",
          }}
        >
          <motion.ul
            className="absolute inset-x-0 top-0 px-2"
            initial={false}
            animate={{ y: offset }}
            transition={{ type: "spring", stiffness: 260, damping: 30 }}
          >
            {/* Active Floating Highlight Pill */}
            <motion.div
              aria-hidden
              className={cn(
                "absolute inset-x-2 top-0 rounded-2xl border shadow-sm",
                isLight
                  ? "border-black/10 bg-white shadow-[0_6px_20px_-8px_rgba(15,23,42,0.16)]"
                  : "border-white/15 bg-white/[0.08] shadow-[0_8px_24px_-8px_rgba(0,0,0,0.6)]"
              )}
              style={{
                height: ROW_H,
                borderColor: current ? `${getStepColor(current)}45` : undefined,
              }}
              initial={false}
              animate={{ y: active * ROW_H, scale: 1.01 }}
              transition={{ type: "spring", stiffness: 260, damping: 30 }}
            />

            {visibleSteps.map((s, i) => {
              const dist = Math.abs(i - active);
              const isActive = i === active;
              const Icon = s.icon ?? BookOpen;
              const color = getStepColor(s);

              return (
                <li
                  key={s.id}
                  style={{ height: ROW_H }}
                  className="relative flex items-center"
                >
                  <motion.button
                    ref={(el) => {
                      rowRefs.current[i] = el;
                    }}
                    type="button"
                    tabIndex={isActive ? 0 : -1}
                    aria-current={isActive ? "step" : undefined}
                    aria-label={`${s.label}${s.done ? ", terminée" : ""}`}
                    onClick={() => move(i)}
                    initial={false}
                    animate={{
                      opacity: isActive ? 1 : Math.max(0.2, 1 - dist * 0.3),
                      scale: isActive ? 1.01 : 1 - Math.min(dist, 3) * 0.025,
                    }}
                    transition={{ type: "spring", stiffness: 300, damping: 28 }}
                    className="relative flex h-full w-full cursor-pointer items-center gap-3 rounded-2xl px-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-white/25"
                  >
                    <span
                      className={cn(
                        "grid size-8.5 shrink-0 place-items-center rounded-xl border transition-[filter]",
                        s.done && !isActive && "grayscale opacity-65"
                      )}
                      style={{
                        backgroundColor: `${color}1c`,
                        borderColor: `${color}40`,
                        color,
                      }}
                    >
                      <Icon className="size-4" />
                    </span>

                    <span className="min-w-0 flex-1">
                      <span
                        className={cn(
                          "block truncate text-[13px] font-medium",
                          s.done && !isActive
                            ? "text-[var(--foreground-faint)] line-through"
                            : "text-[var(--foreground)]"
                        )}
                      >
                        {s.label}
                      </span>
                      <span className="block truncate text-[11px] text-[var(--foreground-muted)]">
                        {s.description}
                      </span>
                    </span>

                    <AnimatePresence mode="popLayout" initial={false}>
                      {s.done ? (
                        <motion.span
                          key="done"
                          initial={{ scale: 0, rotate: -30 }}
                          animate={{ scale: 1, rotate: 0 }}
                          exit={{ scale: 0 }}
                          transition={{
                            type: "spring",
                            stiffness: 500,
                            damping: 22,
                          }}
                          style={{ backgroundColor: color }}
                          className="grid size-5 shrink-0 place-items-center rounded-full text-black"
                        >
                          <Check className="size-3" strokeWidth={3} />
                        </motion.span>
                      ) : isActive ? (
                        <motion.span
                          key="now"
                          initial={{ opacity: 0, x: 4 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0 }}
                          style={{
                            backgroundColor: `${color}22`,
                            color,
                          }}
                          className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                        >
                          {s.status === "progress" ? "En cours" : "À faire"}
                        </motion.span>
                      ) : (
                        <motion.span
                          key="todo"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          className={cn(
                            "size-5 shrink-0 rounded-full border border-dashed",
                            isLight ? "border-black/25" : "border-white/25"
                          )}
                        />
                      )}
                    </AnimatePresence>
                  </motion.button>
                </li>
              );
            })}
          </motion.ul>
        </div>
      )}

      {/* Bottom Action Footer */}
      <div
        data-no-drag="true"
        className={cn(
          "mt-1 flex shrink-0 items-center justify-between gap-3 rounded-2xl border p-2 pl-3.5",
          isLight
            ? "border-black/8 bg-white/90"
            : "border-white/10 bg-white/[0.04]"
        )}
      >
        <div className="min-w-0">
          <p className="text-[10.5px] text-[var(--foreground-faint)]">
            {totalCount === 0
              ? "Aucune tâche"
              : allDone
                ? "Tout est terminé"
                : "Suivante"}
          </p>
          <AnimatePresence mode="wait" initial={false}>
            <motion.p
              key={allDone ? "all" : current?.id ?? "empty"}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="truncate text-[13px] font-medium text-[var(--foreground)]"
            >
              {totalCount === 0
                ? "Ajoutez une tâche"
                : allDone
                  ? "Objectif atteint !"
                  : current?.label}
            </motion.p>
          </AnimatePresence>
        </div>

        {totalCount === 0 || allDone ? (
          <button
            type="button"
            onClick={resetOrOpenAll}
            className={cn(
              "inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors",
              isLight
                ? "border-black/12 text-slate-800 hover:bg-black/5"
                : "border-white/15 text-white hover:bg-white/10"
            )}
          >
            <RotateCcw className="size-3.5" />
            {onOpenAll ? "Ouvrir" : "Revoir"}
          </button>
        ) : (
          <motion.button
            type="button"
            onClick={advance}
            whileTap={{ scale: 0.96 }}
            style={{
              backgroundColor: activeAccentHex,
              color: "#0b0d12",
            }}
            className="group inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold shadow-sm transition-opacity hover:opacity-90"
          >
            {current?.done ? "Suivante" : "Terminer"}
            <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
          </motion.button>
        )}
      </div>
    </div>
  );
}

export default VerificationSteps;
