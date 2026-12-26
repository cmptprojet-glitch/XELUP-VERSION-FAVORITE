"use client";

import { useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  Award,
  BookOpen,
  CheckCircle2,
  Crown,
  Flame,
  HelpCircle,
  Layers,
  Lock,
  MessageSquare,
  Sparkles,
  Star,
  Target,
  TrendingUp,
  Trophy,
  Zap,
} from "lucide-react";
import {
  type MilestoneTrigger,
  type UserMilestone,
} from "../../lib/progressionStore";
import { type SidebarThemePalette } from "../../types/sidebarTheme";
import { type ColorThemeMode } from "../../types/themeMode";

export interface MilestoneCardProps {
  highlightedMilestones: UserMilestone[];
  milestones: UserMilestone[];
  badgeSize?: "sm" | "default" | "lg";
  lockedStyle?: "grayscale" | "silhouette" | "hidden";
  onMilestoneClick?: (milestone: UserMilestone) => void;
  themePalette?: SidebarThemePalette;
  themeMode?: ColorThemeMode;
  className?: string;
}

function getTriggerIcon(trigger: MilestoneTrigger, sizeClass: string) {
  switch (trigger) {
    case "streak":
      return <Flame className={sizeClass} />;
    case "xp":
      return <Zap className={sizeClass} />;
    case "tasks":
      return <CheckCircle2 className={sizeClass} />;
    case "flashcards":
      return <Layers className={sizeClass} />;
    case "quiz":
      return <HelpCircle className={sizeClass} />;
    case "fiches":
      return <BookOpen className={sizeClass} />;
    case "sessions":
      return <MessageSquare className={sizeClass} />;
    case "division":
      return <Trophy className={sizeClass} />;
    case "metric":
      return <TrendingUp className={sizeClass} />;
    default:
      return <Award className={sizeClass} />;
  }
}

function getTriggerTint(
  trigger: MilestoneTrigger,
  isLight: boolean
): { icon: string; ring: string; bg: string; hex: string } {
  switch (trigger) {
    case "streak":
      return {
        icon: isLight ? "text-orange-600" : "text-orange-300",
        ring: isLight ? "border-orange-300" : "border-orange-400/45",
        bg: isLight ? "bg-orange-50" : "bg-orange-500/15",
        hex: "#f97316",
      };
    case "xp":
      return {
        icon: isLight ? "text-amber-600" : "text-amber-300",
        ring: isLight ? "border-amber-300" : "border-amber-400/45",
        bg: isLight ? "bg-amber-50" : "bg-amber-500/15",
        hex: "#f59e0b",
      };
    case "tasks":
      return {
        icon: isLight ? "text-emerald-600" : "text-emerald-300",
        ring: isLight ? "border-emerald-300" : "border-emerald-400/45",
        bg: isLight ? "bg-emerald-50" : "bg-emerald-500/15",
        hex: "#10b981",
      };
    case "flashcards":
      return {
        icon: isLight ? "text-sky-600" : "text-sky-300",
        ring: isLight ? "border-sky-300" : "border-sky-400/45",
        bg: isLight ? "bg-sky-50" : "bg-sky-500/15",
        hex: "#38bdf8",
      };
    case "quiz":
      return {
        icon: isLight ? "text-violet-600" : "text-violet-300",
        ring: isLight ? "border-violet-300" : "border-violet-400/45",
        bg: isLight ? "bg-violet-50" : "bg-violet-500/15",
        hex: "#8b5cf6",
      };
    case "fiches":
      return {
        icon: isLight ? "text-teal-600" : "text-teal-300",
        ring: isLight ? "border-teal-300" : "border-teal-400/45",
        bg: isLight ? "bg-teal-50" : "bg-teal-500/15",
        hex: "#14b8a6",
      };
    case "sessions":
      return {
        icon: isLight ? "text-indigo-600" : "text-indigo-300",
        ring: isLight ? "border-indigo-300" : "border-indigo-400/45",
        bg: isLight ? "bg-indigo-50" : "bg-indigo-500/15",
        hex: "#6366f1",
      };
    case "division":
      return {
        icon: isLight ? "text-yellow-600" : "text-yellow-300",
        ring: isLight ? "border-yellow-300" : "border-yellow-400/45",
        bg: isLight ? "bg-yellow-50" : "bg-yellow-500/15",
        hex: "#eab308",
      };
    default:
      return {
        icon: isLight ? "text-rose-600" : "text-rose-300",
        ring: isLight ? "border-rose-300" : "border-rose-400/45",
        bg: isLight ? "bg-rose-50" : "bg-rose-500/15",
        hex: "#f43f5e",
      };
  }
}

const TIER_COLORS: Record<1 | 2 | 3, { hex: string; label: string }> = {
  1: { hex: "#cd7f32", label: "Niv. I" },
  2: { hex: "#94a3b8", label: "Niv. II" },
  3: { hex: "#f59e0b", label: "Niv. III" },
};

function TierStars({
  currentTier,
  isLight,
}: {
  currentTier: 0 | 1 | 2 | 3;
  isLight: boolean;
}) {
  return (
    <div
      className="flex items-center gap-0.5"
      aria-label={`Niveau ${currentTier} sur 3`}
    >
      {([1, 2, 3] as const).map((tier) => {
        const filled = currentTier >= tier;
        const color = TIER_COLORS[tier].hex;
        return (
          <Star
            key={tier}
            className={`size-3.5 transition-transform ${
              filled
                ? ""
                : isLight
                  ? "text-slate-300"
                  : "text-white/15"
            }`}
            style={filled ? { color, fill: color } : undefined}
          />
        );
      })}
    </div>
  );
}

export function MilestoneCard({
  highlightedMilestones,
  milestones,
  lockedStyle = "grayscale",
  onMilestoneClick,
  themePalette,
  themeMode = "dark",
  className = "",
}: MilestoneCardProps) {
  const isLight = themeMode === "light";
  const accentHex = themePalette?.hex ?? "#ff8a4c";
  const edgeCss = themePalette
    ? themePalette.edgeRgb.replace(/ /g, ",")
    : "255,138,76";
  const [filter, setFilter] = useState<"all" | "unlocked" | "locked" | "max">(
    "all"
  );

  const unlockedCount = milestones.filter((m) => m.currentTier > 0).length;
  const maxTierCount = milestones.filter((m) => m.currentTier === 3).length;
  const totalTiersUnlocked = milestones.reduce(
    (sum, m) => sum + m.currentTier,
    0
  );
  const totalTiersMax = milestones.length * 3;
  const totalStagesDone = milestones.reduce(
    (sum, m) => sum + m.completedStages,
    0
  );
  const totalStagesAll = milestones.reduce(
    (sum, m) => sum + m.stages.length,
    0
  );

  const filteredMilestones = useMemo(() => {
    const base =
      lockedStyle === "hidden"
        ? milestones.filter((m) => m.currentTier > 0)
        : milestones;
    if (filter === "unlocked") return base.filter((m) => m.currentTier > 0);
    if (filter === "locked") return base.filter((m) => m.currentTier === 0);
    if (filter === "max") return base.filter((m) => m.currentTier === 3);
    return base;
  }, [milestones, filter, lockedStyle]);

  return (
    <section
      aria-label="Badges évolutifs par environnement"
      className={`flex flex-col overflow-hidden rounded-[24px] border ${
        isLight
          ? "border-black/[0.08] bg-white text-[#12141a] shadow-[0_14px_34px_-22px_rgba(18,20,26,0.16)]"
          : "border-white/[0.1] bg-[#121216] text-white shadow-[0_24px_60px_-28px_rgba(0,0,0,0.85)]"
      } ${className}`}
    >
      {/* Header + Summary Totals */}
      <div
        className={`flex flex-wrap items-center justify-between gap-4 border-b px-5 py-4 sm:px-6 ${
          isLight ? "border-black/[0.06]" : "border-white/[0.08]"
        }`}
      >
        <div className="flex items-center gap-2.5">
          <span
            className="grid size-8 shrink-0 place-items-center rounded-xl border"
            style={{
              borderColor: `rgba(${edgeCss}, 0.35)`,
              backgroundColor: `rgba(${edgeCss}, ${isLight ? 0.1 : 0.14})`,
              color: accentHex,
            }}
          >
            <Award className="size-4" />
          </span>
          <div>
            <h2 className="text-[16px] font-bold tracking-tight">
              Badges évolutifs
            </h2>
            <p
              className={`text-[12px] ${
                isLight ? "text-slate-500" : "text-white/55"
              }`}
            >
              1 badge par environnement · Jusqu&apos;à 3 niveaux de maîtrise
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right">
            <p className="font-mono text-[16px] leading-none font-bold tabular-nums">
              {unlockedCount}
              <span
                className={`text-[12px] font-medium ${
                  isLight ? "text-slate-400" : "text-white/40"
                }`}
              >
                /{milestones.length}
              </span>
            </p>
            <p
              className={`mt-0.5 text-[10.5px] font-medium tracking-[0.06em] uppercase ${
                isLight ? "text-slate-500" : "text-white/45"
              }`}
            >
              Badges actifs
            </p>
          </div>
          <div
            className={`h-7 w-px ${isLight ? "bg-black/10" : "bg-white/10"}`}
          />
          <div className="text-right">
            <p className="font-mono text-[16px] leading-none font-bold tabular-nums text-amber-500">
              {totalTiersUnlocked}
              <span
                className={`text-[12px] font-medium ${
                  isLight ? "text-slate-400" : "text-white/40"
                }`}
              >
                /{totalTiersMax}
              </span>
            </p>
            <p
              className={`mt-0.5 text-[10.5px] font-medium tracking-[0.06em] uppercase ${
                isLight ? "text-slate-500" : "text-white/45"
              }`}
            >
              Niveaux I–III
            </p>
          </div>
          <div
            className={`hidden h-7 w-px sm:block ${
              isLight ? "bg-black/10" : "bg-white/10"
            }`}
          />
          <div className="hidden text-right sm:block">
            <p
              className="font-mono text-[16px] leading-none font-bold tabular-nums"
              style={{ color: accentHex }}
            >
              {totalStagesDone}
              <span
                className={`text-[12px] font-medium ${
                  isLight ? "text-slate-400" : "text-white/40"
                }`}
              >
                /{totalStagesAll}
              </span>
            </p>
            <p
              className={`mt-0.5 text-[10.5px] font-medium tracking-[0.06em] uppercase ${
                isLight ? "text-slate-500" : "text-white/45"
              }`}
            >
              Paliers
            </p>
          </div>
        </div>
      </div>

      {/* Highlighted Top 3 Badges Spotlight */}
      <div
        className={`border-b px-5 py-4 sm:px-6 ${
          isLight
            ? "border-black/[0.06] bg-slate-50/60"
            : "border-white/[0.08] bg-white/[0.02]"
        }`}
      >
        <div className="mb-3 flex items-center gap-1.5">
          <Sparkles className="size-3.5" style={{ color: accentHex }} />
          <span
            className={`text-[11px] font-bold tracking-[0.08em] uppercase ${
              isLight ? "text-slate-600" : "text-white/60"
            }`}
          >
            À la une
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {highlightedMilestones.map((m, idx) => {
            const isUnlocked = m.currentTier > 0;
            const tint = getTriggerTint(m.trigger, isLight);
            const tierColor =
              m.currentTier !== 0 ? TIER_COLORS[m.currentTier].hex : tint.hex;

            return (
              <motion.button
                key={m.id}
                type="button"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: idx * 0.05 }}
                onClick={() => onMilestoneClick?.(m)}
                className={`group flex cursor-pointer items-center gap-3 rounded-2xl border p-3.5 text-left transition-all hover:-translate-y-0.5 ${
                  isUnlocked
                    ? isLight
                      ? "border-black/[0.08] bg-white shadow-xs hover:shadow-md"
                      : "border-white/[0.12] bg-[#17171d] hover:border-white/25"
                    : isLight
                      ? "border-dashed border-slate-200 bg-white/75"
                      : "border-dashed border-white/10 bg-white/[0.015]"
                }`}
              >
                <div
                  className={`relative grid size-12 shrink-0 place-items-center rounded-2xl border transition-transform group-hover:scale-105 ${
                    isUnlocked
                      ? `${tint.bg} ${tint.ring} ${tint.icon}`
                      : isLight
                        ? "border-slate-200 bg-slate-100 text-slate-400 grayscale"
                        : "border-white/10 bg-white/[0.04] text-white/35 grayscale"
                  }`}
                >
                  {isUnlocked || lockedStyle !== "silhouette" ? (
                    getTriggerIcon(m.trigger, "size-5")
                  ) : (
                    <Lock className="size-4" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[13px] font-bold">
                      {m.name}
                    </span>
                    <TierStars currentTier={m.currentTier} isLight={isLight} />
                  </div>
                  <p
                    className={`mt-0.5 truncate text-[11px] font-medium ${
                      isLight ? "text-slate-500" : "text-white/55"
                    }`}
                  >
                    {m.environmentLabel} · {m.stageBadgeText}
                  </p>
                  <p
                    className="mt-0.5 font-mono text-[10.5px] font-bold tabular-nums"
                    style={{ color: isUnlocked ? tierColor : undefined }}
                  >
                    {isUnlocked
                      ? `${m.tierLabel} · ${m.completedStages}/${m.stages.length} paliers`
                      : `${m.progress}% vers Niv. I`}
                  </p>
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Filter Bar + Environment Grid Cards ("cases") */}
      <div className="flex flex-col gap-4 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="Filtrer les badges"
            className={`inline-flex flex-wrap items-center gap-1 rounded-xl border p-0.5 ${
              isLight
                ? "border-black/[0.08] bg-slate-100/80"
                : "border-white/[0.08] bg-white/[0.03]"
            }`}
          >
            {[
              { id: "all" as const, label: `Tous (${milestones.length})` },
              {
                id: "unlocked" as const,
                label: `Actifs (${unlockedCount})`,
              },
              {
                id: "locked" as const,
                label: `À débloquer (${milestones.length - unlockedCount})`,
              },
              {
                id: "max" as const,
                label: `Niv. III (${maxTierCount})`,
              },
            ].map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(tab.id)}
                  className={`h-7 cursor-pointer rounded-lg px-2.5 text-[11.5px] font-semibold transition-colors ${
                    active
                      ? isLight
                        ? "bg-white text-[#12141a] shadow-xs"
                        : "bg-white text-[#0b0b0e]"
                      : isLight
                        ? "text-slate-600 hover:text-slate-900"
                        : "text-white/60 hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
          <p
            className={`text-[11.5px] ${
              isLight ? "text-slate-500" : "text-white/45"
            }`}
          >
            Cliquez sur une case pour voir tous les paliers
          </p>
        </div>

        {filteredMilestones.length === 0 ? (
          <div
            className={`flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed py-12 text-center ${
              isLight
                ? "border-slate-200 text-slate-500"
                : "border-white/10 text-white/50"
            }`}
          >
            <Target className="size-5 opacity-60" />
            <p className="text-[12.5px] font-medium">
              Aucun badge dans cette catégorie pour le moment.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredMilestones.map((m, idx) => {
              const isUnlocked = m.currentTier > 0;
              const isAllDone = m.completedStages >= m.stages.length;
              const tint = getTriggerTint(m.trigger, isLight);
              const tierMeta =
                m.currentTier !== 0 ? TIER_COLORS[m.currentTier] : null;
              const nextStage = m.stages[m.completedStages] ?? null;

              return (
                <motion.button
                  key={m.id}
                  type="button"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: Math.min(idx * 0.03, 0.25) }}
                  onClick={() => onMilestoneClick?.(m)}
                  className={`group flex h-full cursor-pointer flex-col justify-between rounded-[20px] border p-4 text-left transition-all hover:-translate-y-0.5 ${
                    isUnlocked
                      ? isLight
                        ? "border-black/[0.08] bg-white shadow-xs hover:shadow-md"
                        : "border-white/[0.1] bg-[#16161c] hover:border-white/25"
                      : isLight
                        ? "border-dashed border-black/[0.12] bg-slate-50/75 hover:bg-slate-50"
                        : "border-dashed border-white/[0.1] bg-white/[0.02] hover:bg-white/[0.04]"
                  }`}
                  style={
                    isUnlocked && tierMeta
                      ? {
                          borderColor: `${tierMeta.hex}${
                            isLight ? "66" : "4d"
                          }`,
                        }
                      : undefined
                  }
                >
                  {/* Top Row: Environment + 3-Level Stars */}
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-bold tracking-[0.05em] uppercase ${
                        isLight
                          ? "border-black/[0.06] bg-slate-100/90 text-slate-600"
                          : "border-white/[0.08] bg-white/[0.05] text-white/65"
                      }`}
                    >
                      {m.environmentLabel}
                    </span>
                    <TierStars currentTier={m.currentTier} isLight={isLight} />
                  </div>

                  {/* Center Badge Emblem */}
                  <div className="my-4 flex flex-col items-center text-center">
                    <div
                      className={`relative grid size-14 place-items-center rounded-[18px] border transition-transform group-hover:scale-105 ${
                        isUnlocked
                          ? `${tint.bg} ${tint.ring} ${tint.icon}`
                          : lockedStyle === "silhouette"
                            ? isLight
                              ? "border-slate-200 bg-slate-200/80 text-slate-400"
                              : "border-white/10 bg-white/[0.05] text-white/25"
                            : isLight
                              ? "border-slate-200 bg-slate-100 text-slate-400 grayscale"
                              : "border-white/10 bg-white/[0.04] text-white/35 grayscale"
                      }`}
                    >
                      {isUnlocked || lockedStyle !== "silhouette" ? (
                        getTriggerIcon(m.trigger, "size-6")
                      ) : (
                        <Lock className="size-5" />
                      )}

                      {m.currentTier === 3 && (
                        <span
                          className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full border border-amber-300 bg-amber-500 text-white shadow-xs"
                          title="Niveau III atteint"
                        >
                          <Crown className="size-3" />
                        </span>
                      )}
                    </div>

                    <h3 className="mt-3 text-[14px] font-bold tracking-tight">
                      {m.name}
                    </h3>

                    <span
                      className={`mt-1 inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                        isUnlocked && tierMeta
                          ? ""
                          : isLight
                            ? "bg-slate-200/70 text-slate-500"
                            : "bg-white/[0.06] text-white/45"
                      }`}
                      style={
                        isUnlocked && tierMeta
                          ? {
                              backgroundColor: `${tierMeta.hex}22`,
                              color: tierMeta.hex,
                            }
                          : undefined
                      }
                    >
                      {isUnlocked
                        ? `${m.tierLabel} · ${m.stageBadgeText}`
                        : "Non débloqué"}
                    </span>
                  </div>

                  {/* Bottom Progress toward Next Stage */}
                  <div className="mt-auto">
                    <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px]">
                      <span
                        className={`truncate font-medium ${
                          isLight ? "text-slate-500" : "text-white/55"
                        }`}
                      >
                        {isAllDone
                          ? "Tous les paliers atteints"
                          : `Suivant : ${nextStage?.label ?? m.targetValue}`}
                      </span>
                      <span className="shrink-0 font-mono font-bold tabular-nums">
                        {m.currentValue}/{m.targetValue}
                      </span>
                    </div>

                    <div
                      className={`h-1.5 w-full overflow-hidden rounded-full ${
                        isLight ? "bg-black/[0.07]" : "bg-white/[0.08]"
                      }`}
                    >
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${Math.max(
                            isAllDone ? 100 : 4,
                            Math.min(100, m.progress)
                          )}%`,
                          backgroundColor: isAllDone
                            ? "#10b981"
                            : tierMeta?.hex ?? tint.hex,
                        }}
                      />
                    </div>

                    <div
                      className={`mt-2 flex items-center justify-between text-[10px] font-semibold ${
                        isLight ? "text-slate-400" : "text-white/40"
                      }`}
                    >
                      <span>
                        Palier {m.completedStages}/{m.stages.length}
                      </span>
                      <span>Rareté {m.rarity}%</span>
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
