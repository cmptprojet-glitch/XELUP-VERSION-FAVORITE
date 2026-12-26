"use client";

import { motion } from "motion/react";
import {
  Award,
  Check,
  Compass,
  Crown,
  Flame,
  Gem,
  Lock,
  Sparkles,
  Sprout,
  Star,
  Sun,
  Trophy,
} from "lucide-react";
import {
  MAX_LEVEL,
  type PointsLevelList,
  type PointsLevelListIconType,
} from "../../lib/progressionStore";
import { type ColorThemeMode } from "../../types/themeMode";
import { LevelUpTrendBadge } from "./LevelUpTrendBadge";

export type { PointsLevelList, PointsLevelListIconType };

export interface PointsLevelsListProps {
  levels: PointsLevelList[];
  currentPoints?: number;
  currentLevel?: number;
  showProgressBar?: boolean;
  currentLevelLabel?: string;
  formatPoints?: (value: number) => string;
  themeMode?: ColorThemeMode;
  className?: string;
}

function defaultFormatPoints(value: number): string {
  return `${new Intl.NumberFormat("fr-FR").format(Math.round(value))} XP`;
}

function getLevelIcon(
  iconType: PointsLevelListIconType | undefined,
  className: string
) {
  switch (iconType) {
    case "beginner":
      return <Sprout className={className} />;
    case "novice":
      return <Compass className={className} />;
    case "intermediate":
      return <Star className={className} />;
    case "professional":
      return <Award className={className} />;
    case "expert":
      return <Flame className={className} />;
    case "master":
      return <Trophy className={className} />;
    case "grand-master":
      return <Crown className={className} />;
    case "enlightened":
      return <Sun className={className} />;
    default:
      return <Gem className={className} />;
  }
}

export function PointsLevelsList({
  levels,
  currentPoints,
  currentLevel,
  showProgressBar = false,
  currentLevelLabel = "Votre rang actuel",
  formatPoints = defaultFormatPoints,
  themeMode = "dark",
  className = "",
}: PointsLevelsListProps) {
  const isLight = themeMode === "light";
  const hasPoints = typeof currentPoints === "number";
  const pts = currentPoints ?? 0;

  let currentIndex = -1;
  if (hasPoints) {
    currentIndex = 0;
    for (let i = 0; i < levels.length; i++) {
      if (pts >= levels[i].points) {
        currentIndex = i;
      }
    }
  }

  const currentRank = currentIndex >= 0 ? levels[currentIndex] : null;
  const nextRank =
    currentIndex >= 0 && currentIndex < levels.length - 1
      ? levels[currentIndex + 1]
      : null;

  const progressPct = (() => {
    if (!hasPoints || !currentRank) return 0;
    if (!nextRank) return 100;
    const span = Math.max(1, nextRank.points - currentRank.points);
    return Math.min(100, Math.max(0, Math.round(((pts - currentRank.points) / span) * 100)));
  })();

  const remainingXp = nextRank ? Math.max(0, nextRank.points - pts) : 0;
  const activeHex = currentRank?.accentHex ?? "#ff8a4c";

  return (
    <section
      aria-label="Liste des rangs et niveaux XP"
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
        <div className="flex items-center gap-2.5">
          <span
            className="grid size-8 shrink-0 place-items-center rounded-xl border"
            style={{
              borderColor: `${activeHex}55`,
              backgroundColor: `${activeHex}1f`,
              color: activeHex,
            }}
          >
            <Sparkles className="size-4" />
          </span>
          <div>
            <h2 className="text-[16px] font-bold tracking-tight">
              Système de niveaux (1 → {MAX_LEVEL})
            </h2>
            <p
              className={`mt-0.5 text-[12px] ${
                isLight ? "text-slate-500" : "text-white/55"
              }`}
            >
              8 rangs progressifs de Beginner à Éclairé
            </p>
          </div>
        </div>

        {hasPoints && (
          <div className="flex items-center gap-2.5">
            {typeof currentLevel === "number" && (
              <span
                className={`rounded-full border px-2.5 py-1 font-mono text-[11px] font-bold tabular-nums ${
                  isLight
                    ? "border-black/[0.08] bg-slate-50 text-slate-700"
                    : "border-white/[0.1] bg-white/[0.04] text-white/80"
                }`}
              >
                Niv. {currentLevel} / {MAX_LEVEL}
              </span>
            )}
            <span
              className="rounded-full border px-2.5 py-1 font-mono text-[11px] font-bold tabular-nums"
              style={{
                borderColor: `${activeHex}50`,
                backgroundColor: `${activeHex}1a`,
                color: activeHex,
              }}
            >
              {formatPoints(pts)}
            </span>
          </div>
        )}
      </div>

      {/* Optional Progress Bar Header toward Next Tier */}
      {showProgressBar && hasPoints && currentRank && (
        <div
          className={`border-b px-5 py-4 sm:px-6 ${
            isLight
              ? "border-black/[0.06] bg-slate-50/70"
              : "border-white/[0.08] bg-white/[0.02]"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
            <div className="flex items-center gap-2">
              <span
                className="grid size-7 place-items-center rounded-lg border"
                style={{
                  borderColor: `${activeHex}50`,
                  backgroundColor: `${activeHex}1f`,
                  color: activeHex,
                }}
              >
                {getLevelIcon(currentRank.iconType, "size-3.5")}
              </span>
              <span className="font-bold">
                {currentRank.name}
                {currentRank.levelRange && (
                  <span
                    className={`ml-1.5 font-mono text-[11px] font-semibold ${
                      isLight ? "text-slate-500" : "text-white/50"
                    }`}
                  >
                    ({currentRank.levelRange})
                  </span>
                )}
              </span>
            </div>

            {nextRank ? (
              <span
                className={`text-[12px] font-medium tabular-nums ${
                  isLight ? "text-slate-600" : "text-white/65"
                }`}
              >
                Prochain rang :{" "}
                <strong
                  style={{ color: nextRank.accentHex ?? activeHex }}
                >
                  {nextRank.name}
                </strong>{" "}
                dans{" "}
                <strong className="font-mono">
                  {formatPoints(remainingXp)}
                </strong>
              </span>
            ) : (
              <span className="text-[12px] font-semibold text-amber-500">
                Rang maximal atteint !
              </span>
            )}
          </div>

          <div
            className={`mt-3 h-2.5 w-full overflow-hidden rounded-full ${
              isLight ? "bg-black/[0.08]" : "bg-white/[0.09]"
            }`}
          >
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${Math.max(4, progressPct)}%` }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="h-full rounded-full"
              style={{
                background: nextRank?.accentHex
                  ? `linear-gradient(90deg, ${activeHex}, ${nextRank.accentHex})`
                  : activeHex,
              }}
            />
          </div>

          <div
            className={`mt-1.5 flex items-center justify-between font-mono text-[11px] font-semibold tabular-nums ${
              isLight ? "text-slate-500" : "text-white/50"
            }`}
          >
            <span>{formatPoints(currentRank.points)}</span>
            <LevelUpTrendBadge currentPct={progressPct} accentColor={activeHex} compact />
            <span>{nextRank ? formatPoints(nextRank.points) : "MAX"}</span>
          </div>
        </div>
      )}

      {/* Vertical List of Tiers */}
      <div className="divide-y divide-transparent p-4 sm:p-5">
        <div className="flex flex-col gap-2.5">
          {levels.map((tier, idx) => {
            const isPast = hasPoints && idx < currentIndex;
            const isCurrent = hasPoints && idx === currentIndex;
            const isLocked = hasPoints && idx > currentIndex;
            const hex = tier.accentHex ?? "#94a3b8";

            return (
              <motion.div
                key={tier.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: idx * 0.03 }}
                className={`relative flex flex-col gap-2.5 rounded-2xl border p-3.5 transition-colors sm:flex-row sm:items-center sm:justify-between sm:p-4 ${
                  isCurrent
                    ? isLight
                      ? "bg-white shadow-sm"
                      : "bg-white/[0.045]"
                    : isPast
                      ? isLight
                        ? "border-emerald-200/80 bg-emerald-50/40"
                        : "border-emerald-400/20 bg-emerald-500/[0.05]"
                      : isLight
                        ? "border-black/[0.06] bg-slate-50/60"
                        : "border-white/[0.07] bg-white/[0.02]"
                }`}
                style={
                  isCurrent
                    ? {
                        borderColor: `${hex}88`,
                        boxShadow: isLight
                          ? `0 6px 20px -12px ${hex}66`
                          : `0 0 0 1px ${hex}30, 0 10px 24px -16px ${hex}80`,
                      }
                    : undefined
                }
              >
                <div className="flex min-w-0 items-start gap-3.5 sm:items-center">
                  {/* Tier Icon Node */}
                  <div
                    className={`relative grid size-11 shrink-0 place-items-center rounded-2xl border ${
                      isLocked
                        ? isLight
                          ? "border-slate-200 bg-slate-100 text-slate-400"
                          : "border-white/10 bg-white/[0.04] text-white/35"
                        : ""
                    }`}
                    style={
                      !isLocked
                        ? {
                            borderColor: `${hex}55`,
                            backgroundColor: `${hex}${isLight ? "1a" : "22"}`,
                            color: hex,
                          }
                        : undefined
                    }
                  >
                    {getLevelIcon(tier.iconType, "size-5")}
                    {isPast && (
                      <span className="absolute -right-1 -bottom-1 grid size-4 place-items-center rounded-full bg-emerald-500 text-white shadow-xs">
                        <Check className="size-2.5 stroke-[3]" />
                      </span>
                    )}
                    {isLocked && (
                      <span
                        className={`absolute -right-1 -bottom-1 grid size-4 place-items-center rounded-full border ${
                          isLight
                            ? "border-slate-200 bg-white text-slate-400"
                            : "border-white/15 bg-[#121216] text-white/45"
                        }`}
                      >
                        <Lock className="size-2.5" />
                      </span>
                    )}
                  </div>

                  {/* Text Content */}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3
                        className={`text-[14.5px] font-bold tracking-tight ${
                          isLocked
                            ? isLight
                              ? "text-slate-600"
                              : "text-white/65"
                            : ""
                        }`}
                      >
                        {tier.name}
                      </h3>

                      {tier.levelRange && (
                        <span
                          className={`rounded-md border px-1.5 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums ${
                            isLight
                              ? "border-black/[0.07] bg-white text-slate-600"
                              : "border-white/[0.09] bg-white/[0.04] text-white/65"
                          }`}
                        >
                          {tier.levelRange}
                        </span>
                      )}

                      {isCurrent && (
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-bold tracking-[0.04em] uppercase"
                          style={{
                            backgroundColor: `${hex}22`,
                            color: hex,
                          }}
                        >
                          {currentLevelLabel}
                        </span>
                      )}

                      {isPast && (
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold tracking-[0.04em] text-emerald-500 uppercase">
                          Atteint
                        </span>
                      )}
                    </div>

                    {tier.description && (
                      <p
                        className={`mt-0.5 text-[12px] leading-snug ${
                          isLight ? "text-slate-500" : "text-white/55"
                        }`}
                      >
                        {tier.description}
                      </p>
                    )}

                    {/* Sub-levels pills */}
                    {tier.subLevels && tier.subLevels.length > 0 && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {tier.subLevels.map((sub) => {
                          const subReached = hasPoints && pts >= sub.points;
                          return (
                            <span
                              key={sub.name}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
                                subReached
                                  ? isLight
                                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                    : "border-emerald-400/25 bg-emerald-500/10 text-emerald-300"
                                  : isLight
                                    ? "border-black/[0.06] bg-white text-slate-500"
                                    : "border-white/[0.07] bg-white/[0.02] text-white/45"
                              }`}
                            >
                              {subReached && (
                                <Check className="size-2.5 stroke-[3]" />
                              )}
                              {sub.name} · {formatPoints(sub.points)}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right XP Threshold */}
                <div className="shrink-0 pl-14 sm:pl-3 sm:text-right">
                  <p
                    className={`font-mono text-[13px] font-bold tabular-nums ${
                      isLocked
                        ? isLight
                          ? "text-slate-500"
                          : "text-white/55"
                        : ""
                    }`}
                    style={!isLocked ? { color: hex } : undefined}
                  >
                    {formatPoints(tier.points)}
                  </p>
                  <p
                    className={`text-[10.5px] font-medium ${
                      isLight ? "text-slate-400" : "text-white/40"
                    }`}
                  >
                    Seuil de rang
                  </p>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default PointsLevelsList;
