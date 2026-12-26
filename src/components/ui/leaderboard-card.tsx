"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Crown,
  Gem,
  Lock,
  Medal,
  Shield,
  Sparkles,
  Zap,
} from "lucide-react";
import {
  DIVISIONS,
  getDivisionById,
  type DivisionId,
  type LeaderboardRanking,
  type LeaderboardRankingItem,
  type LeaderboardRunOption,
} from "../../lib/progressionStore";
import { type ColorThemeMode } from "../../types/themeMode";

export interface LeaderboardCardProps {
  title?: string;
  fromDate: string | Date;
  toDate: string | Date;
  podiumRankings: LeaderboardRanking[];
  rankings: LeaderboardRankingItem[];
  currentUserId?: string;
  currentUserAvatarUrl?: string;
  currentUserInitials?: string;
  runOptions?: LeaderboardRunOption[];
  selectedRunId?: string;
  onRunChange?: (runId: string) => void;
  activeDivisionId?: DivisionId;
  userDivisionId?: DivisionId;
  onDivisionChange?: (divisionId: DivisionId) => void;
  userHeadStartXp?: number;
  themeMode?: ColorThemeMode;
  className?: string;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatDateRangeLabel(from: string | Date, to: string | Date): string {
  const parse = (d: string | Date) => {
    if (d instanceof Date) return d;
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
      const [y, m, day] = d.split("-").map(Number);
      return new Date(y, m - 1, day);
    }
    return new Date(d);
  };
  try {
    const start = parse(from);
    const end = parse(to);
    const fmt = new Intl.DateTimeFormat("fr-FR", {
      day: "numeric",
      month: "short",
    });
    const year = end.getFullYear();
    return `${fmt.format(start)} – ${fmt.format(end)} ${year}`;
  } catch {
    return `${String(from)} – ${String(to)}`;
  }
}

function formatXp(val: number): string {
  return new Intl.NumberFormat("fr-FR").format(Math.round(val));
}

function renderDivisionIcon(id: DivisionId, className: string) {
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

export function LeaderboardCard({
  title = "Classement hebdomadaire",
  fromDate,
  toDate,
  podiumRankings,
  rankings,
  currentUserId,
  currentUserAvatarUrl,
  currentUserInitials,
  runOptions,
  selectedRunId,
  onRunChange,
  activeDivisionId = "bronze",
  userDivisionId = "bronze",
  onDivisionChange,
  userHeadStartXp = 0,
  themeMode = "dark",
  className = "",
}: LeaderboardCardProps) {
  const isLight = themeMode === "light";
  const [expanded, setExpanded] = useState(false);
  const [periodMenuOpen, setPeriodMenuOpen] = useState(false);
  const periodMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!periodMenuOpen) return;
    const handleOutside = (e: PointerEvent) => {
      if (
        periodMenuRef.current &&
        !periodMenuRef.current.contains(e.target as Node)
      ) {
        setPeriodMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPeriodMenuOpen(false);
    };
    document.addEventListener("pointerdown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("pointerdown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [periodMenuOpen]);

  const userDivision = getDivisionById(userDivisionId);
  const division = getDivisionById(activeDivisionId);
  const isLockedDivision = division.order > userDivision.order;
  const nextDivision =
    division.order < DIVISIONS.length - 1
      ? DIVISIONS[division.order + 1]
      : null;
  const prevDivision =
    division.order > 0 ? DIVISIONS[division.order - 1] : null;
  const isViewingUserDivision = activeDivisionId === userDivisionId;
  const activeRunOption =
    runOptions?.find((opt) => opt.id === selectedRunId) ?? runOptions?.[0];

  const podiumOrdered = useMemo(() => {
    const byRank = new Map<number, LeaderboardRanking>();
    for (const item of podiumRankings) byRank.set(item.rank, item);
    return [byRank.get(2), byRank.get(1), byRank.get(3)].filter(
      (x): x is LeaderboardRanking => Boolean(x)
    );
  }, [podiumRankings]);

  const visibleRankings = useMemo(() => {
    if (expanded || rankings.length <= 7) return rankings;
    const base = rankings.filter(
      (r, idx) =>
        r.displayed === true ||
        idx < 5 ||
        r.rank >= 8 ||
        r.userId === currentUserId
    );
    return base.length >= 4 ? base : rankings;
  }, [expanded, rankings, currentUserId]);

  const hiddenCount = Math.max(0, rankings.length - visibleRankings.length);
  const currentUserEntry = rankings.find((r) => r.userId === currentUserId);

  const pedestalMeta = (rank: number) => {
    if (rank === 1) {
      return {
        heightClass: "h-28 sm:h-32",
        avatarRing: isLight
          ? "border-amber-400 bg-amber-50 text-amber-800 shadow-[0_8px_22px_-8px_rgba(245,158,11,0.55)]"
          : "border-amber-400/80 bg-amber-500/18 text-amber-200 shadow-[0_8px_24px_-6px_rgba(251,191,36,0.4)]",
        pedestalBg: isLight
          ? "border-amber-300/80 bg-gradient-to-b from-amber-100/95 via-amber-50 to-white"
          : "border-amber-400/35 bg-gradient-to-b from-amber-500/22 via-amber-500/[0.08] to-transparent",
        labelColor: isLight ? "text-amber-700" : "text-amber-300",
        badgeIcon: <Crown className="size-4 text-amber-500" />,
      };
    }
    if (rank === 2) {
      return {
        heightClass: "h-22 sm:h-24",
        avatarRing: isLight
          ? "border-slate-300 bg-slate-100 text-slate-700"
          : "border-slate-300/45 bg-slate-300/12 text-slate-200",
        pedestalBg: isLight
          ? "border-slate-200 bg-gradient-to-b from-slate-100/95 via-slate-50 to-white"
          : "border-slate-300/20 bg-gradient-to-b from-slate-300/14 via-slate-300/[0.04] to-transparent",
        labelColor: isLight ? "text-slate-600" : "text-slate-300",
        badgeIcon: <Medal className="size-3.5 text-slate-400" />,
      };
    }
    return {
      heightClass: "h-18 sm:h-20",
      avatarRing: isLight
        ? "border-orange-300 bg-orange-50 text-orange-800"
        : "border-orange-400/45 bg-orange-500/14 text-orange-200",
      pedestalBg: isLight
        ? "border-orange-200/90 bg-gradient-to-b from-orange-100/85 via-orange-50/70 to-white"
        : "border-orange-400/25 bg-gradient-to-b from-orange-500/16 via-orange-500/[0.05] to-transparent",
      labelColor: isLight ? "text-orange-700" : "text-orange-300",
      badgeIcon: <Medal className="size-3.5 text-orange-500" />,
    };
  };

  return (
    <section
      aria-label={`${title} — Division ${division.name}`}
      style={{
        borderColor: `rgba(${division.softRgb}, ${isLight ? 0.35 : 0.3})`,
      }}
      className={`flex flex-col overflow-hidden rounded-[24px] border ${
        isLight
          ? "bg-white text-[#12141a] shadow-[0_14px_34px_-22px_rgba(18,20,26,0.16)]"
          : "bg-[#121216] text-white shadow-[0_24px_60px_-28px_rgba(0,0,0,0.85)]"
      } ${className}`}
    >
      {/* 5-Division Selector Strip */}
      {onDivisionChange && (
        <div
          className={`no-scrollbar flex items-center gap-1.5 overflow-x-auto border-b px-4 py-2.5 sm:px-6 ${
            isLight
              ? "border-black/[0.06] bg-slate-50/75"
              : "border-white/[0.07] bg-white/[0.02]"
          }`}
          role="tablist"
          aria-label="Divisions du classement"
        >
          {DIVISIONS.map((div) => {
            const active = div.id === activeDivisionId;
            const isMine = div.id === userDivisionId;
            const isLocked = div.order > userDivision.order;
            return (
              <button
                key={div.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-disabled={isLocked}
                disabled={isLocked}
                title={
                  isLocked
                    ? `Division ${div.name} verrouillée — atteignez-la pour y accéder`
                    : `Division ${div.name}`
                }
                onClick={() => {
                  if (isLocked) return;
                  setExpanded(false);
                  onDivisionChange(div.id);
                }}
                style={
                  active && !isLocked
                    ? {
                        borderColor: div.hex,
                        backgroundColor: `rgba(${div.softRgb}, ${isLight ? 0.14 : 0.2})`,
                        color: isLight ? "#12141a" : "#ffffff",
                      }
                    : undefined
                }
                className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold whitespace-nowrap transition-all ${
                  isLocked
                    ? isLight
                      ? "cursor-not-allowed border-dashed border-black/[0.08] bg-slate-100/60 text-slate-400 opacity-65"
                      : "cursor-not-allowed border-dashed border-white/[0.08] bg-white/[0.015] text-white/35 opacity-65"
                    : active
                      ? "cursor-pointer shadow-xs"
                      : isLight
                        ? "cursor-pointer border-black/[0.07] bg-white text-slate-600 hover:text-slate-900"
                        : "cursor-pointer border-white/[0.08] bg-white/[0.03] text-white/65 hover:text-white"
                }`}
              >
                <span style={{ color: isLocked ? undefined : div.hex }}>
                  {isLocked ? (
                    <Lock className="size-3" />
                  ) : (
                    renderDivisionIcon(div.id, "size-3.5")
                  )}
                </span>
                <span>{div.name}</span>
                {isMine && !isLocked && (
                  <span
                    className="size-1.5 rounded-full"
                    style={{ backgroundColor: div.hex }}
                    title="Votre division actuelle"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Card Header */}
      <div
        className={`flex flex-wrap items-start justify-between gap-3 border-b px-5 py-4 sm:px-6 ${
          isLight ? "border-black/[0.06]" : "border-white/[0.08]"
        }`}
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className="grid size-8 shrink-0 place-items-center rounded-xl border"
              style={{
                borderColor: `rgba(${division.softRgb}, 0.45)`,
                backgroundColor: `rgba(${division.softRgb}, ${isLight ? 0.12 : 0.18})`,
                color: division.hex,
              }}
            >
              {renderDivisionIcon(division.id, "size-4")}
            </span>
            <h2 className="truncate text-[16px] font-bold tracking-tight">
              {title} ·{" "}
              <span style={{ color: division.hex }}>{division.name}</span>
            </h2>
            {isViewingUserDivision && (
              <span
                className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em]"
                style={{
                  backgroundColor: `rgba(${division.softRgb}, ${isLight ? 0.16 : 0.22})`,
                  color: isLight ? "#12141a" : "#ffffff",
                }}
              >
                Votre division
              </span>
            )}
          </div>
          <div
            className={`mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] ${
              isLight ? "text-slate-500" : "text-white/55"
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="size-3.5 opacity-75" />
              {formatDateRangeLabel(fromDate, toDate)}
            </span>
            {currentUserEntry && (
              <span
                className="font-semibold tabular-nums"
                style={{ color: division.hex }}
              >
                Rang #{currentUserEntry.rank} ·{" "}
                {formatXp(currentUserEntry.value)} XP
              </span>
            )}
            {userHeadStartXp > 0 && isViewingUserDivision && (
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-500">
                <Zap className="size-3" />+{userHeadStartXp} XP d&apos;avance
                actifs
              </span>
            )}
          </div>
        </div>

        {runOptions && runOptions.length > 0 && onRunChange && (
          <div ref={periodMenuRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setPeriodMenuOpen((prev) => !prev)}
              aria-haspopup="listbox"
              aria-expanded={periodMenuOpen}
              aria-label="Choisir la semaine du classement"
              className={`inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl border px-3 text-[12px] font-semibold transition-all ${
                periodMenuOpen
                  ? isLight
                    ? "border-black/20 bg-white shadow-sm text-slate-900"
                    : "border-white/25 bg-[#1f1f28] shadow-sm text-white"
                  : isLight
                    ? "border-black/[0.1] bg-slate-50 text-slate-800 hover:bg-slate-100"
                    : "border-white/[0.12] bg-[#1a1a20] text-white/90 hover:bg-[#22222a]"
              }`}
            >
              <Calendar className="size-3.5 opacity-70" />
              <span className="whitespace-nowrap">
                {activeRunOption?.label ?? "Cette semaine"}
              </span>
              <ChevronDown
                className={`size-3.5 opacity-60 transition-transform duration-200 ${
                  periodMenuOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            <AnimatePresence>
              {periodMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.97 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  role="listbox"
                  aria-label="Périodes du classement"
                  className={`absolute top-full right-0 z-30 mt-2 w-52 origin-top-right overflow-hidden rounded-2xl border p-1.5 shadow-xl backdrop-blur-xl ${
                    isLight
                      ? "border-black/[0.08] bg-white/95 text-slate-800"
                      : "border-white/[0.12] bg-[#18181f]/95 text-white"
                  }`}
                >
                  {runOptions.map((opt) => {
                    const isSelected = opt.id === (selectedRunId ?? runOptions[0].id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          onRunChange(opt.id);
                          setPeriodMenuOpen(false);
                        }}
                        className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-[12px] font-medium transition-colors ${
                          isSelected
                            ? isLight
                              ? "bg-slate-100 font-semibold text-slate-900"
                              : "bg-white/[0.1] font-semibold text-white"
                            : isLight
                              ? "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                              : "text-white/70 hover:bg-white/[0.06] hover:text-white"
                        }`}
                      >
                        <span className="truncate">{opt.label}</span>
                        {isSelected && (
                          <Check
                            className="size-3.5 shrink-0"
                            style={{ color: division.hex }}
                          />
                        )}
                      </button>
                    );
                  })}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* Locked Division Guard */}
      {isLockedDivision ? (
        <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
          <div
            className={`grid size-12 place-items-center rounded-2xl border ${
              isLight
                ? "border-black/[0.08] bg-slate-50 text-slate-400"
                : "border-white/[0.1] bg-white/[0.04] text-white/45"
            }`}
          >
            <Lock className="size-5" />
          </div>
          <h3 className="mt-3 text-[15px] font-bold">
            Division {division.name} verrouillée
          </h3>
          <p
            className={`mt-1 max-w-xs text-[12.5px] ${
              isLight ? "text-slate-500" : "text-white/55"
            }`}
          >
            Atteignez cette division pour débloquer son classement hebdomadaire.
          </p>
        </div>
      ) : (
        <>
      {/* Podium Section */}
      <div
        className={`relative border-b px-4 pt-7 pb-0 sm:px-6 ${
          isLight
            ? "border-black/[0.06] bg-gradient-to-b from-slate-50/60 to-white"
            : "border-white/[0.08] bg-gradient-to-b from-white/[0.025] to-transparent"
        }`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-12 top-0 h-32 rounded-full opacity-30 blur-3xl"
          style={{
            background: `radial-gradient(closest-side, ${division.hex}, transparent)`,
          }}
        />
        <div className="relative z-10 mx-auto grid max-w-lg grid-cols-3 items-end gap-2.5 sm:gap-4">
          {podiumOrdered.map((entry, idx) => {
            const meta = pedestalMeta(entry.rank);
            const isMe = entry.userId === currentUserId;
            return (
              <motion.div
                key={`${activeDivisionId}-${entry.userId}-${entry.rank}`}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.42,
                  delay: idx * 0.08,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="flex flex-col items-center"
              >
                <div className="mb-1.5 flex items-center justify-center">
                  {meta.badgeIcon}
                </div>
                <div
                  className={`relative grid place-items-center rounded-full border-2 text-[13px] font-bold tracking-tight ${
                    entry.rank === 1
                      ? "size-13 sm:size-14"
                      : "size-11 sm:size-12"
                  } ${meta.avatarRing}`}
                  style={
                    isMe
                      ? {
                          boxShadow: `0 0 0 3px rgba(${division.softRgb}, 0.4)`,
                        }
                      : undefined
                  }
                >
                  {isMe && currentUserAvatarUrl ? (
                    <img
                      src={currentUserAvatarUrl}
                      alt={entry.userName}
                      className="size-full rounded-full object-cover"
                    />
                  ) : isMe && currentUserInitials ? (
                    <span>{currentUserInitials}</span>
                  ) : (
                    <span>{entry.avatarInitials ?? getInitials(entry.userName)}</span>
                  )}
                  <span
                    className={`absolute -bottom-1.5 inline-flex size-5 items-center justify-center rounded-full border text-[10px] font-bold tabular-nums ${
                      entry.rank === 1
                        ? "border-amber-400 bg-amber-500 text-slate-950"
                        : isLight
                          ? "border-black/10 bg-white text-slate-700"
                          : "border-white/20 bg-[#1a1a22] text-white"
                    }`}
                  >
                    {entry.rank}
                  </span>
                </div>

                <p className="mt-3 max-w-full truncate px-1 text-center text-[12px] font-semibold">
                  {entry.userName.split(" ")[0]}
                  {isMe ? " (Vous)" : ""}
                </p>
                <p
                  className={`mb-2.5 font-mono text-[11.5px] font-bold tabular-nums ${meta.labelColor}`}
                >
                  {formatXp(entry.value)} XP
                </p>

                <div
                  className={`flex w-full items-start justify-center rounded-t-2xl border border-b-0 pt-2.5 ${meta.heightClass} ${meta.pedestalBg}`}
                >
                  <span
                    className={`font-mono text-[22px] font-extrabold tracking-tight opacity-70 sm:text-[26px] ${meta.labelColor}`}
                  >
                    {entry.rank}
                  </span>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* Rankings List with Promotion & Relegation Dividers */}
      <div className="p-3 sm:p-4">
        <div className="space-y-1.5">
          {visibleRankings.map((row, idx) => {
            const isMe = row.userId === currentUserId || row.isCurrentUser;
            const prevRow = visibleRankings[idx - 1];
            const showPromoDivider =
              nextDivision && prevRow && prevRow.rank <= 5 && row.rank > 5;
            const showStayDivider =
              prevRow && prevRow.rank < 8 && row.rank >= 8;

            const rowBadge =
              row.rank <= 2 && nextDivision
                ? {
                    label: `+${row.headStartBonus} XP`,
                    cls: isLight
                      ? "bg-amber-100 text-amber-800 border-amber-200"
                      : "bg-amber-500/18 text-amber-300 border-amber-400/30",
                  }
                : row.rank <= 5 && nextDivision
                  ? {
                      label: "Promu",
                      cls: isLight
                        ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                        : "bg-emerald-500/16 text-emerald-300 border-emerald-400/30",
                    }
                  : row.rank >= 8
                    ? {
                        label: prevDivision ? "Relégué" : "Reste Bronze",
                        cls: prevDivision
                          ? isLight
                            ? "bg-rose-100 text-rose-800 border-rose-200"
                            : "bg-rose-500/15 text-rose-300 border-rose-400/30"
                          : isLight
                            ? "bg-slate-100 text-slate-600 border-slate-200"
                            : "bg-white/[0.06] text-white/55 border-white/10",
                      }
                    : null;

            return (
              <React.Fragment key={`${activeDivisionId}-${row.userId}-${row.rank}`}>
                {showPromoDivider && (
                  <div className="flex items-center gap-2 py-1.5">
                    <div className="h-px flex-1 bg-emerald-500/35" />
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-[0.06em] text-emerald-500">
                      <ArrowUpRight className="size-3" />
                      Zone de promotion → {nextDivision.name}
                    </span>
                    <div className="h-px flex-1 bg-emerald-500/35" />
                  </div>
                )}
                {showStayDivider && (
                  <div className="flex items-center gap-2 py-1.5">
                    <div
                      className={`h-px flex-1 ${
                        prevDivision ? "bg-rose-500/35" : "bg-current opacity-15"
                      }`}
                    />
                    <span
                      className={`inline-flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-[0.06em] ${
                        prevDivision
                          ? "text-rose-500"
                          : isLight
                            ? "text-slate-500"
                            : "text-white/50"
                      }`}
                    >
                      {prevDivision ? (
                        <>
                          <ArrowDownRight className="size-3" />
                          Zone de relégation → {prevDivision.name}
                        </>
                      ) : (
                        <>Maintien en division Bronze (3 derniers)</>
                      )}
                    </span>
                    <div
                      className={`h-px flex-1 ${
                        prevDivision ? "bg-rose-500/35" : "bg-current opacity-15"
                      }`}
                    />
                  </div>
                )}

                <div
                  style={
                    isMe
                      ? {
                          borderColor: division.hex,
                          backgroundColor: `rgba(${division.softRgb}, ${isLight ? 0.12 : 0.16})`,
                        }
                      : undefined
                  }
                  className={`flex items-center justify-between gap-3 rounded-2xl border px-3 py-2.5 transition-colors sm:px-3.5 ${
                    isMe
                      ? "font-semibold"
                      : isLight
                        ? "border-black/[0.05] bg-slate-50/70 hover:bg-slate-100/80"
                        : "border-white/[0.05] bg-white/[0.025] hover:bg-white/[0.05]"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`w-6 shrink-0 text-center font-mono text-[12px] font-bold tabular-nums ${
                        row.rank === 1
                          ? "text-amber-500"
                          : row.rank === 2
                            ? isLight
                              ? "text-slate-500"
                              : "text-slate-300"
                            : row.rank === 3
                              ? "text-orange-500"
                              : row.rank <= 5 && nextDivision
                                ? "text-emerald-500"
                                : row.rank >= 8 && prevDivision
                                  ? "text-rose-500"
                                  : isLight
                                    ? "text-slate-400"
                                    : "text-white/45"
                      }`}
                    >
                      {row.rank}
                    </span>
                    <div
                      className={`grid size-8 shrink-0 place-items-center rounded-full border text-[11px] font-bold ${
                        isMe
                          ? ""
                          : isLight
                            ? "border-black/10 bg-white text-slate-700"
                            : "border-white/10 bg-white/[0.06] text-white/85"
                      }`}
                      style={
                        isMe
                          ? {
                              borderColor: division.hex,
                              backgroundColor: currentUserAvatarUrl ? "transparent" : division.hex,
                              color: "#0b0b0e",
                            }
                          : undefined
                      }
                    >
                      {isMe && currentUserAvatarUrl ? (
                        <img
                          src={currentUserAvatarUrl}
                          alt={row.userName}
                          className="size-full rounded-full object-cover"
                        />
                      ) : isMe && currentUserInitials ? (
                        <span>{currentUserInitials}</span>
                      ) : (
                        <span>{row.avatarInitials ?? getInitials(row.userName)}</span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-[13px] font-semibold">
                          {row.userName}
                        </span>
                        {isMe && (
                          <span
                            className="shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold"
                            style={{
                              backgroundColor: `rgba(${division.softRgb}, ${isLight ? 0.24 : 0.3})`,
                              color: isLight ? "#12141a" : "#ffffff",
                            }}
                          >
                            Vous
                          </span>
                        )}
                        {rowBadge && (
                          <span
                            className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[9.5px] font-bold ${rowBadge.cls}`}
                          >
                            {rowBadge.label}
                          </span>
                        )}
                      </div>
                      {row.byline && (
                        <p
                          className={`truncate text-[11px] ${
                            isLight ? "text-slate-500" : "text-white/50"
                          }`}
                        >
                          {row.byline}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <span className="font-mono text-[13px] font-bold tabular-nums">
                      {formatXp(row.value)}
                    </span>
                    <span
                      className={`ml-1 text-[11px] font-medium ${
                        isLight ? "text-slate-500" : "text-white/50"
                      }`}
                    >
                      XP
                    </span>
                  </div>
                </div>
              </React.Fragment>
            );
          })}
        </div>

        {(hiddenCount > 0 || expanded) && rankings.length > 7 && (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className={`mt-3 flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border text-[12px] font-semibold transition-colors ${
              isLight
                ? "border-black/[0.08] bg-slate-50 text-slate-700 hover:bg-slate-100"
                : "border-white/[0.08] bg-white/[0.03] text-white/80 hover:bg-white/[0.07]"
            }`}
          >
            {expanded ? (
              <>
                <ChevronUp className="size-3.5" />
                <span>Réduire le classement</span>
              </>
            ) : (
              <>
                <ChevronDown className="size-3.5" />
                <span>
                  Afficher tout le classement (+{hiddenCount}{" "}
                  {hiddenCount > 1 ? "élèves" : "élève"})
                </span>
              </>
            )}
          </button>
        )}
      </div>
        </>
      )}
    </section>
  );
}
