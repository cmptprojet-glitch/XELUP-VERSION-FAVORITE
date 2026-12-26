"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Check,
  ChevronDown,
  Flame,
} from "lucide-react";
import {
  addDays,
  formatIsoDate,
  getStartOfIsoWeek,
  STREAK_TIERS,
  type StreakPeriod,
} from "../../lib/progressionStore";
import { type SidebarThemePalette } from "../../types/sidebarTheme";
import { type ColorThemeMode } from "../../types/themeMode";

export interface StreakCardProps {
  streak: StreakPeriod[];
  currentStreak: number;
  longestStreak: number;
  total: number;
  title?: string;
  actionLabel?: string;
  onActionClick?: () => void;
  showHowItWorks?: boolean;
  howItWorksTitle?: string;
  howItWorksItems?: string[];
  defaultHowItWorksOpen?: boolean;
  themePalette?: SidebarThemePalette;
  themeMode?: ColorThemeMode;
  className?: string;
}

const DEFAULT_RULES = [
  "Connectez-vous au moins une fois par jour pour prolonger votre série.",
  "Chaque palier (3, 7, 14, 30, 60 et 100 jours) débloque un bonus d'XP et un badge.",
];

const WEEK_LABELS = ["Lu", "Ma", "Me", "Je", "Ve", "Sa", "Di"];

function expandPeriodsToDateSet(periods: StreakPeriod[]): Set<string> {
  const result = new Set<string>();
  for (const period of periods) {
    const startParts = period.periodStart.split("-").map(Number);
    const endParts = period.periodEnd.split("-").map(Number);
    if (startParts.length !== 3 || endParts.length !== 3) continue;
    let cursor = new Date(startParts[0], startParts[1] - 1, startParts[2]);
    const end = new Date(endParts[0], endParts[1] - 1, endParts[2]);
    let guard = 0;
    while (cursor <= end && guard < 400) {
      result.add(formatIsoDate(cursor));
      cursor = addDays(cursor, 1);
      guard += 1;
    }
  }
  return result;
}

export function StreakCard({
  streak,
  currentStreak,
  longestStreak,
  total,
  title = "Série quotidienne",
  actionLabel = "Voir les badges",
  onActionClick,
  showHowItWorks = true,
  howItWorksTitle = "Comment fonctionnent les séries ?",
  howItWorksItems = DEFAULT_RULES,
  defaultHowItWorksOpen = false,
  themePalette,
  themeMode = "dark",
  className = "",
}: StreakCardProps) {
  const isLight = themeMode === "light";
  const accentHex = themePalette?.hex ?? "#ff8a4c";
  const edgeCss = themePalette
    ? themePalette.edgeRgb.replace(/ /g, ",")
    : "255,138,76";
  const [rulesOpen, setRulesOpen] = useState(defaultHowItWorksOpen);

  const activeSet = useMemo(() => expandPeriodsToDateSet(streak), [streak]);
  const today = new Date();
  const todayIso = formatIsoDate(today);
  const weekStart = getStartOfIsoWeek(today);

  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const dt = addDays(weekStart, i);
      const iso = formatIsoDate(dt);
      return {
        label: WEEK_LABELS[i],
        dayNum: dt.getDate(),
        iso,
        isToday: iso === todayIso,
        active: activeSet.has(iso),
        future: dt > new Date(today.getFullYear(), today.getMonth(), today.getDate()),
      };
    });
  }, [weekStart, todayIso, activeSet]);

  const nextTier =
    STREAK_TIERS.find((t) => t.days > currentStreak) ??
    STREAK_TIERS[STREAK_TIERS.length - 1];
  const prevTierDays =
    [...STREAK_TIERS].reverse().find((t) => t.days <= currentStreak)?.days ?? 0;
  const tierProgress =
    currentStreak >= nextTier.days
      ? 100
      : Math.round(
          ((currentStreak - prevTierDays) /
            Math.max(1, nextTier.days - prevTierDays)) *
            100
        );

  return (
    <section
      aria-label={title}
      className={`flex flex-col overflow-hidden rounded-[24px] border ${
        isLight
          ? "border-black/[0.08] bg-white text-[#12141a] shadow-[0_14px_34px_-22px_rgba(18,20,26,0.16)]"
          : "border-white/[0.1] bg-[#121216] text-white shadow-[0_24px_60px_-28px_rgba(0,0,0,0.85)]"
      } ${className}`}
    >
      {/* Header */}
      <div
        className={`flex items-center justify-between gap-2 border-b px-5 py-4 ${
          isLight ? "border-black/[0.06]" : "border-white/[0.08]"
        }`}
      >
        <div className="flex items-center gap-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-xl border border-orange-400/35 bg-orange-500/14 text-orange-500">
            <Flame className="size-4" />
          </span>
          <h2 className="text-[15.5px] font-bold tracking-tight">{title}</h2>
        </div>

        {onActionClick && (
          <button
            type="button"
            onClick={onActionClick}
            className="cursor-pointer text-[12px] font-semibold transition-opacity hover:opacity-80"
            style={{ color: accentHex }}
          >
            {actionLabel}
          </button>
        )}
      </div>

      {/* Hero Streak Counter + Record + Total */}
      <div className="space-y-5 p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-[40px] font-extrabold leading-none tracking-tight tabular-nums">
                {currentStreak}
              </span>
              <span
                className={`text-[13.5px] font-semibold ${
                  isLight ? "text-slate-600" : "text-white/70"
                }`}
              >
                {currentStreak > 1 ? "jours d'affilée" : "jour d'affilée"}
              </span>
            </div>
            <p
              className={`mt-1 text-[12px] ${
                isLight ? "text-slate-500" : "text-white/55"
              }`}
            >
              {currentStreak >= nextTier.days
                ? "Tous les paliers de série sont atteints !"
                : `Plus que ${nextTier.days - currentStreak} jour${
                    nextTier.days - currentStreak > 1 ? "s" : ""
                  } pour le palier « ${nextTier.label} »`}
            </p>
          </div>
          <div className="grid size-13 shrink-0 place-items-center rounded-2xl border border-orange-400/30 bg-gradient-to-br from-orange-500/20 to-amber-500/10 text-orange-500">
            <Flame className="size-7" />
          </div>
        </div>

        {/* Stat Strip: Active Days */}
        <div
          className={`flex items-center justify-between rounded-2xl border px-4 py-2.5 ${
            isLight
              ? "border-black/[0.06] bg-slate-50/70"
              : "border-white/[0.08] bg-white/[0.03]"
          }`}
        >
          <div
            className={`flex items-center gap-1.5 text-[12px] font-medium ${
              isLight ? "text-slate-600" : "text-white/65"
            }`}
          >
            <Check className="size-3.5 text-emerald-500" />
            <span>Jours actifs</span>
          </div>
          <p className="font-mono text-[15px] font-bold tabular-nums">
            {total} j
          </p>
        </div>

        {/* Embedded 7-Day Streak Calendar */}
        <div>
          <p
            className={`mb-2.5 text-[11px] font-bold uppercase tracking-[0.07em] ${
              isLight ? "text-slate-500" : "text-white/50"
            }`}
          >
            Cette semaine
          </p>
          <div className="grid grid-cols-7 gap-1.5">
            {weekDays.map((day) => (
              <div
                key={day.iso}
                className="flex flex-col items-center gap-1.5"
                title={`${day.label} ${day.dayNum} — ${
                  day.active ? "Connecté" : day.future ? "À venir" : "Manqué"
                }`}
              >
                <span
                  className={`text-[10.5px] font-semibold ${
                    day.isToday
                      ? "text-orange-500"
                      : isLight
                        ? "text-slate-500"
                        : "text-white/45"
                  }`}
                >
                  {day.label}
                </span>
                <div
                  className={`grid size-9 place-items-center rounded-xl border text-[12px] font-bold transition-colors ${
                    day.active
                      ? "border-orange-500 bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-[0_6px_14px_-6px_rgba(249,115,22,0.75)]"
                      : day.isToday
                        ? isLight
                          ? "border-orange-400 bg-orange-50 text-orange-700"
                          : "border-orange-400/60 bg-orange-500/12 text-orange-300"
                        : isLight
                          ? "border-black/[0.06] bg-slate-50 text-slate-400"
                          : "border-white/[0.06] bg-white/[0.025] text-white/30"
                  }`}
                >
                  {day.active ? (
                    <Flame className="size-4" />
                  ) : (
                    <span className="tabular-nums">{day.dayNum}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Tier Milestones Progress */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[11.5px]">
            <span
              className={`font-semibold ${
                isLight ? "text-slate-600" : "text-white/70"
              }`}
            >
              Paliers de série
            </span>
            <span
              className="font-mono font-bold tabular-nums"
              style={{ color: accentHex }}
            >
              {currentStreak}/{nextTier.days} j
            </span>
          </div>
          <div
            className={`h-2 w-full overflow-hidden rounded-full ${
              isLight ? "bg-black/[0.07]" : "bg-white/[0.08]"
            }`}
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-orange-500 to-amber-400 transition-all duration-500"
              style={{ width: `${Math.max(4, Math.min(100, tierProgress))}%` }}
            />
          </div>
          <div className="mt-2.5 grid grid-cols-6 gap-1">
            {STREAK_TIERS.map((tier) => {
              const reached = longestStreak >= tier.days;
              return (
                <div
                  key={tier.days}
                  title={`${tier.label} — ${tier.days} jours (+${tier.rewardXp} XP)`}
                  className={`flex flex-col items-center rounded-lg border py-1 text-center ${
                    reached
                      ? "border-orange-400/45 bg-orange-500/14 text-orange-500"
                      : isLight
                        ? "border-black/[0.05] bg-slate-50 text-slate-400"
                        : "border-white/[0.05] bg-white/[0.02] text-white/35"
                  }`}
                >
                  <span className="font-mono text-[10.5px] font-bold tabular-nums">
                    {tier.days}j
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Collapsible How It Works Section */}
      {showHowItWorks && (
        <div
          className={`border-t ${
            isLight ? "border-black/[0.06]" : "border-white/[0.08]"
          }`}
        >
          <button
            type="button"
            onClick={() => setRulesOpen((prev) => !prev)}
            aria-expanded={rulesOpen}
            className={`flex w-full cursor-pointer items-center justify-between gap-2 px-5 py-3 text-left text-[12px] font-semibold transition-colors ${
              isLight
                ? "text-slate-700 hover:bg-slate-50"
                : "text-white/75 hover:bg-white/[0.03]"
            }`}
          >
            <span>{howItWorksTitle}</span>
            <ChevronDown
              className={`size-4 shrink-0 transition-transform duration-200 ${
                rulesOpen ? "rotate-180" : ""
              }`}
            />
          </button>
          <AnimatePresence initial={false}>
            {rulesOpen && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden"
              >
                <ul
                  className={`space-y-1.5 px-5 pb-4 text-[11.5px] leading-relaxed ${
                    isLight ? "text-slate-500" : "text-white/55"
                  }`}
                >
                  {howItWorksItems.map((item, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span
                        className="mt-1.5 size-1.5 shrink-0 rounded-full"
                        style={{
                          backgroundColor: `rgba(${edgeCss}, 0.85)`,
                        }}
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </section>
  );
}
