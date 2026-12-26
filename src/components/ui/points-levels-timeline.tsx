"use client";

import { motion } from "motion/react";
import { Check, Crown, Gem, Lock, Medal, Shield, Sparkles } from "lucide-react";
import { type PointsLevelTimeline } from "../../lib/progressionStore";
import { type ColorThemeMode } from "../../types/themeMode";

export interface PointsLevelsTimelineProps {
  levels: PointsLevelTimeline[];
  currentPoints?: number;
  currentLevelLabel?: string;
  formatPoints?: (value: number) => string;
  themeMode?: ColorThemeMode;
  className?: string;
}

function defaultFormatPoints(val: number): string {
  return `${new Intl.NumberFormat("fr-FR").format(Math.round(val))} XP`;
}

function getDivisionIcon(id: string, className: string) {
  switch (id) {
    case "diamant":
      return <Gem className={className} />;
    case "emeraude":
      return <Sparkles className={className} />;
    case "or":
      return <Crown className={className} />;
    case "argent":
      return <Medal className={className} />;
    default:
      return <Shield className={className} />;
  }
}

export function PointsLevelsTimeline({
  levels,
  currentPoints = 0,
  currentLevelLabel = "Actuel",
  formatPoints = defaultFormatPoints,
  themeMode = "dark",
  className = "",
}: PointsLevelsTimelineProps) {
  const isLight = themeMode === "light";

  // Determine the current level index based on currentPoints
  let currentIndex = 0;
  for (let i = 0; i < levels.length; i++) {
    if (currentPoints >= levels[i].points) {
      currentIndex = i;
    }
  }

  return (
    <section
      aria-label="Feuille de route des divisions et paliers XP"
      className={`flex flex-col overflow-hidden rounded-[24px] border ${
        isLight
          ? "border-black/[0.08] bg-white text-[#12141a] shadow-[0_14px_34px_-22px_rgba(18,20,26,0.16)]"
          : "border-white/[0.1] bg-[#121216] text-white shadow-[0_24px_60px_-28px_rgba(0,0,0,0.85)]"
      } ${className}`}
    >
      {/* Header */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4 sm:px-6 ${
          isLight ? "border-black/[0.06]" : "border-white/[0.08]"
        }`}
      >
        <div>
          <h2 className="text-[16px] font-bold tracking-tight">
            Parcours des divisions
          </h2>
          <p
            className={`mt-0.5 text-[12px] ${
              isLight ? "text-slate-500" : "text-white/55"
            }`}
          >
            Progression à long terme de Bronze à Diamant avec sous-niveaux
          </p>
        </div>
        <span
          className={`rounded-full border px-3 py-1 font-mono text-[12px] font-bold tabular-nums ${
            isLight
              ? "border-black/[0.08] bg-slate-50 text-slate-800"
              : "border-white/[0.12] bg-white/[0.05] text-white"
          }`}
        >
          {formatPoints(currentPoints)}
        </span>
      </div>

      {/* Vertical Timeline */}
      <div className="p-5 sm:p-6">
        <ol className="relative space-y-1">
          {levels.map((level, idx) => {
            const nextLevel = levels[idx + 1];
            const accent = level.accentHex ?? "#ff8a4c";
            const isCompleted = idx < currentIndex;
            const isCurrent = idx === currentIndex;
            const isLocked = idx > currentIndex;

            const spanStart = level.points;
            const spanEnd = nextLevel ? nextLevel.points : level.points + 2500;
            const progressPct = isCompleted
              ? 100
              : isCurrent
                ? Math.max(
                    4,
                    Math.min(
                      100,
                      Math.round(
                        ((currentPoints - spanStart) /
                          Math.max(1, spanEnd - spanStart)) *
                          100
                      )
                    )
                  )
                : 0;

            const xpRemaining = nextLevel
              ? Math.max(0, nextLevel.points - currentPoints)
              : 0;

            return (
              <motion.li
                key={level.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: idx * 0.05 }}
                className="relative flex gap-4 pb-6 last:pb-0"
              >
                {/* Vertical Connector Line */}
                {idx < levels.length - 1 && (
                  <div
                    aria-hidden="true"
                    className={`absolute top-11 bottom-1 left-[19px] w-[2px] rounded-full ${
                      isLight ? "bg-black/[0.08]" : "bg-white/[0.09]"
                    }`}
                  >
                    <div
                      className="w-full rounded-full transition-all duration-500"
                      style={{
                        height: `${isCompleted ? 100 : isCurrent ? progressPct : 0}%`,
                        backgroundColor: accent,
                      }}
                    />
                  </div>
                )}

                {/* Node Emblem */}
                <div
                  style={
                    isCompleted || isCurrent
                      ? {
                          borderColor: accent,
                          backgroundColor: `${accent}${isLight ? "1f" : "24"}`,
                          color: accent,
                          boxShadow: isCurrent
                            ? `0 0 0 4px ${accent}22`
                            : undefined,
                        }
                      : undefined
                  }
                  className={`relative z-10 grid size-10 shrink-0 place-items-center rounded-2xl border-2 transition-all ${
                    isLocked
                      ? isLight
                        ? "border-slate-200 bg-slate-50 text-slate-400"
                        : "border-white/12 bg-white/[0.03] text-white/35"
                      : ""
                  }`}
                >
                  {isCompleted ? (
                    <Check className="size-4 stroke-[2.8]" />
                  ) : isLocked ? (
                    <Lock className="size-3.5" />
                  ) : (
                    getDivisionIcon(level.id, "size-4")
                  )}
                </div>

                {/* Level Card Content */}
                <div
                  style={
                    isCurrent
                      ? {
                          borderColor: `${accent}66`,
                          backgroundColor: `${accent}${isLight ? "0e" : "12"}`,
                        }
                      : undefined
                  }
                  className={`min-w-0 flex-1 rounded-2xl border p-4 transition-colors ${
                    isCurrent
                      ? ""
                      : isCompleted
                        ? isLight
                          ? "border-black/[0.07] bg-slate-50/75"
                          : "border-white/[0.08] bg-white/[0.03]"
                        : isLight
                          ? "border-dashed border-slate-200 bg-white/60"
                          : "border-dashed border-white/[0.09] bg-white/[0.015]"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="text-[14.5px] font-bold"
                        style={
                          isCurrent || isCompleted ? { color: accent } : undefined
                        }
                      >
                        {level.name}
                      </span>
                      {isCurrent && (
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em]"
                          style={{
                            backgroundColor: accent,
                            color: "#0b0b0e",
                          }}
                        >
                          {currentLevelLabel}
                        </span>
                      )}
                      {isCompleted && (
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-500">
                          Franchi
                        </span>
                      )}
                    </div>
                    <span
                      className={`font-mono text-[11.5px] font-semibold tabular-nums ${
                        isLight ? "text-slate-600" : "text-white/65"
                      }`}
                    >
                      {nextLevel
                        ? `${formatPoints(spanStart)} – ${formatPoints(spanEnd)}`
                        : `${formatPoints(spanStart)}+`}
                    </span>
                  </div>

                  {level.description && (
                    <p
                      className={`mt-1 text-[12px] ${
                        isLight ? "text-slate-500" : "text-white/55"
                      }`}
                    >
                      {level.description}
                    </p>
                  )}

                  {/* Active Progress Bar */}
                  {isCurrent && (
                    <div className="mt-3">
                      <div className="mb-1 flex items-center justify-between text-[11px] font-semibold tabular-nums">
                        <span style={{ color: accent }}>{progressPct}%</span>
                        <span
                          className={
                            isLight ? "text-slate-500" : "text-white/55"
                          }
                        >
                          {nextLevel
                            ? `Plus que ${formatPoints(xpRemaining)} avant ${nextLevel.name}`
                            : "Division maximale atteinte !"}
                        </span>
                      </div>
                      <div
                        className={`h-2 w-full overflow-hidden rounded-full ${
                          isLight ? "bg-black/[0.08]" : "bg-white/[0.1]"
                        }`}
                      >
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${progressPct}%`,
                            backgroundColor: accent,
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Sub-levels Strip */}
                  {level.subLevels && level.subLevels.length > 0 && (
                    <div className="mt-3 grid grid-cols-3 gap-1.5">
                      {level.subLevels.map((sub, sIdx) => {
                        const nextSub =
                          level.subLevels?.[sIdx + 1]?.points ?? spanEnd;
                        const subReached = currentPoints >= sub.points;
                        const subActive =
                          isCurrent &&
                          currentPoints >= sub.points &&
                          currentPoints < nextSub;
                        return (
                          <div
                            key={sub.name}
                            style={
                              subActive
                                ? {
                                    borderColor: `${accent}88`,
                                    backgroundColor: `${accent}${isLight ? "1a" : "22"}`,
                                  }
                                : undefined
                            }
                            className={`rounded-xl border px-2.5 py-1.5 text-center transition-colors ${
                              subActive
                                ? ""
                                : subReached
                                  ? isLight
                                    ? "border-black/[0.07] bg-white text-slate-700"
                                    : "border-white/[0.1] bg-white/[0.06] text-white/85"
                                  : isLight
                                    ? "border-black/[0.05] bg-slate-50/80 text-slate-400"
                                    : "border-white/[0.05] bg-white/[0.02] text-white/35"
                            }`}
                          >
                            <p className="truncate text-[10.5px] font-bold">
                              {sub.name}
                            </p>
                            <p className="mt-0.5 font-mono text-[10px] tabular-nums opacity-75">
                              {new Intl.NumberFormat("fr-FR").format(sub.points)}{" "}
                              XP
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </motion.li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
