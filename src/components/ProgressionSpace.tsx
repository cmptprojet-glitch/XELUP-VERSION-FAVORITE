"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Award,
  Check,
  CheckCircle2,
  Crown,
  Flame,
  Gem,
  Lock,
  Medal,
  Shield,
  Sparkles,
  Star,
  TrendingUp,
  Trophy,
  X,
} from "lucide-react";
import { type SidebarThemePalette } from "../types/sidebarTheme";
import { type ColorThemeMode } from "../types/themeMode";
import { type KanbanCard } from "./ui/kanban-board";
import { type ChatSession } from "../types/chat";
import {
  buildDivisionTimelineLevels,
  buildLeaderboardRuns,
  buildLevelSystemList,
  computeStreakSummary,
  computeUserMilestones,
  getDivisionForXp,
  getRankForLevel,
  loadProgressionState,
  MAX_LEVEL,
  PROGRESSION_EVENT,
  recordDailyCheckIn,
  type DivisionId,
  type ProgressionState,
  type UserMilestone,
} from "../lib/progressionStore";
import { LeaderboardCard } from "./ui/leaderboard-card";
import { MilestoneCard } from "./ui/milestone-card";
import { PointsLevelsList } from "./ui/points-levels-list";
import { PointsLevelsTimeline } from "./ui/points-levels-timeline";
import { StreakCard } from "./ui/streak-card";
import {
  DivisionRingCard,
  getDivisionRingPalette,
} from "./DivisionRingCard";
import {
  getProfileFullName,
  getProfileInitials,
  loadProfileIdentity,
  PROFILE_UPDATED_EVENT,
  type StoredProfileIdentity,
} from "../lib/profileIdentity";

export type ProgressionZoneId =
  | "leaderboard"
  | "badges"
  | "streaks"
  | "levels";

export interface ProgressionSpaceProps {
  xp: number;
  level: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  xpProgressPercent: number;
  kanbanCards: KanbanCard[];
  sessions: ChatSession[];
  themePalette: SidebarThemePalette;
  themeMode?: ColorThemeMode;
  initialZone?: ProgressionZoneId;
}

const MODAL_TIER_META: Array<{
  tier: 1 | 2 | 3;
  title: string;
  hex: string;
}> = [
  { tier: 1, title: "Niveau I", hex: "#cd7f32" },
  { tier: 2, title: "Niveau II", hex: "#94a3b8" },
  { tier: 3, title: "Niveau III", hex: "#f59e0b" },
];

function getDivisionIcon(id: DivisionId, className: string) {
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

export function ProgressionSpace({
  xp,
  level,
  xpIntoLevel,
  xpForNextLevel,
  xpProgressPercent,
  kanbanCards,
  sessions,
  themePalette,
  themeMode = "dark",
  initialZone = "leaderboard",
}: ProgressionSpaceProps) {
  const isLight = themeMode === "light";
  const accentHex = themePalette.hex || "#ff8a4c";

  const [activeZone, setActiveZone] = useState<ProgressionZoneId>(initialZone);
  const [selectedRunId, setSelectedRunId] = useState("this-week");
  const [selectedMilestone, setSelectedMilestone] =
    useState<UserMilestone | null>(null);
  const [state, setState] = useState<ProgressionState>(() =>
    recordDailyCheckIn()
  );
  const userDivision = useMemo(() => getDivisionForXp(xp), [xp]);
  const userDivisionId = userDivision.id;
  const [activeDivisionId, setActiveDivisionId] = useState<DivisionId>(
    () => getDivisionForXp(xp).id
  );
  const [showRingIntro, setShowRingIntro] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });
  const [ringReplayKey, setRingReplayKey] = useState(0);

  useEffect(() => {
    setActiveDivisionId(userDivisionId);
  }, [userDivisionId]);

  useEffect(() => {
    if (!showRingIntro) return;
    const timer = window.setTimeout(() => {
      setShowRingIntro(false);
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [showRingIntro]);

  useEffect(() => {
    let timer: number | null = null;
    const sync = () => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        timer = null;
        setState(loadProgressionState());
      }, 80);
    };
    const events = [
      PROGRESSION_EVENT,
      "xelup-flashcards-updated",
      "xelup-learning-updated",
      "storage",
    ];
    for (const ev of events) window.addEventListener(ev, sync);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      for (const ev of events) window.removeEventListener(ev, sync);
    };
  }, []);

  const divisionPalette = useMemo(
    () => getDivisionRingPalette(userDivisionId),
    [userDivisionId]
  );

  const currentRank = useMemo(() => getRankForLevel(level), [level]);
  const levelSystemList = useMemo(() => buildLevelSystemList(), []);
  const timelineLevels = useMemo(() => buildDivisionTimelineLevels(), []);

  const streakSummary = useMemo(() => computeStreakSummary(state), [state]);

  const [profileIdentity, setProfileIdentity] =
    useState<StoredProfileIdentity>(() => loadProfileIdentity());

  useEffect(() => {
    const syncProfile = () => setProfileIdentity(loadProfileIdentity());
    window.addEventListener(PROFILE_UPDATED_EVENT, syncProfile);
    window.addEventListener("storage", syncProfile);
    return () => {
      window.removeEventListener(PROFILE_UPDATED_EVENT, syncProfile);
      window.removeEventListener("storage", syncProfile);
    };
  }, []);

  const profileInitials = useMemo(
    () => getProfileInitials(profileIdentity),
    [profileIdentity]
  );
  const profileDisplayName = useMemo(
    () => profileIdentity.displayName.trim() || getProfileFullName(profileIdentity),
    [profileIdentity]
  );

  const runs = useMemo(
    () =>
      buildLeaderboardRuns({
        state,
        divisionId: activeDivisionId,
        totalXp: xp,
        level,
        currentUserName: profileDisplayName || "Vous",
      }),
    [state, activeDivisionId, xp, level, profileDisplayName]
  );

  const selectedRun = runs.find((r) => r.id === selectedRunId) ?? runs[0];

  const { highlightedMilestones, milestones } = useMemo(
    () =>
      computeUserMilestones({
        xp,
        level,
        state,
        kanbanCards,
        sessions,
      }),
    [xp, level, state, kanbanCards, sessions]
  );

  const unlockedCount = milestones.filter((m) => m.currentTier > 0).length;

  const zones: Array<{
    id: ProgressionZoneId;
    label: string;
    icon: React.ReactNode;
  }> = [
    {
      id: "leaderboard",
      label: "Leaderboard",
      icon: <Trophy className="size-4 shrink-0" />,
    },
    {
      id: "badges",
      label: "Badges",
      icon: <Award className="size-4 shrink-0" />,
    },
    {
      id: "streaks",
      label: "Séries",
      icon: <Flame className="size-4 shrink-0" />,
    },
    {
      id: "levels",
      label: "Niveaux",
      icon: <TrendingUp className="size-4 shrink-0" />,
    },
  ];

  // Matches LearningSpace.tsx exact zone switcher styling
  const zoneSwitcher = (
    <nav
      aria-label="Zones de l'espace de progression"
      className="flex shrink-0 items-center gap-0.5 overflow-x-auto rounded-[12px] border border-[var(--border-subtle)] bg-[var(--surface)] p-0.5"
    >
      {zones.map((zone) => {
        const active = activeZone === zone.id;
        return (
          <button
            key={zone.id}
            type="button"
            onClick={() => setActiveZone(zone.id)}
            aria-pressed={active}
            className={`inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-[9px] px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
              active
                ? "bg-[var(--foreground)] text-[var(--background)] shadow-xs"
                : "text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
            }`}
          >
            {zone.icon}
            <span>{zone.label}</span>
          </button>
        );
      })}
    </nav>
  );

  return (
    <div
      className={`no-scrollbar relative flex h-full w-full flex-1 flex-col overflow-y-auto ${
        isLight ? "bg-[#f5f5f2] text-[#12141a]" : "bg-[var(--background)] text-[#fbfaf8]"
      }`}
    >
      {/* Subtle Ambient Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-48 -right-32 z-0 h-[420px] w-[540px] rounded-full opacity-55"
        style={{
          background: `radial-gradient(closest-side, rgba(${userDivision.softRgb}, 0.14), transparent 72%)`,
        }}
      />

      <div className="relative z-10 mx-auto flex w-full max-w-[1320px] flex-col gap-5 px-4 pt-16 pb-10 sm:px-7 md:pt-7">
        {/* Clean Top Header Bar (duplicate inline level text removed) */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          {zoneSwitcher}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveDivisionId(userDivisionId);
                setActiveZone("leaderboard");
              }}
              title="Aller à votre division actuelle"
              className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold transition-opacity hover:opacity-90 ${
                isLight ? "bg-white text-[#12141a]" : "bg-[#121216] text-white"
              }`}
              style={{
                borderColor: `rgba(${userDivision.softRgb}, 0.45)`,
                backgroundColor: `rgba(${userDivision.softRgb}, ${
                  isLight ? 0.12 : 0.16
                })`,
                color: userDivision.hex,
              }}
            >
              {getDivisionIcon(userDivision.id, "size-3.5 shrink-0")}
              <span>{userDivision.name}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveZone("streaks")}
              className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold tabular-nums transition-opacity hover:opacity-90 ${
                isLight
                  ? "border-orange-200 bg-orange-50 text-orange-700"
                  : "border-orange-400/30 bg-orange-500/12 text-orange-300"
              }`}
              title="Ouvrir les séries"
            >
              <Flame className="size-3.5 text-orange-500" />
              <span>{streakSummary.currentStreak} j</span>
            </button>
          </div>
        </header>

        {/* Level Progress Overview + Division Ring now live exclusively inside Leaderboard */}

        {/* Main Content Switcher: Leaderboard | Badges | Séries | Niveaux */}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeZone}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
            {activeZone === "leaderboard" && (
              <div className="flex flex-col gap-5">
                {/* Centered Division Ring Card */}
                <div className="flex justify-center">
                  <div
                    className={`flex items-center justify-center rounded-[32px] border p-6 ${
                      isLight
                        ? "border-black/[0.07] bg-[#0b0b0e] shadow-xl"
                        : "border-white/[0.08] bg-[#000000]"
                    }`}
                  >
                    <DivisionRingCard
                      divisionId={userDivisionId}
                      totalXp={xp}
                      xpIntoLevel={xpIntoLevel}
                      xpForNextLevel={xpForNextLevel}
                      xpProgressPercent={xpProgressPercent}
                      level={level}
                      nextLevel={Math.min(MAX_LEVEL, level + 1)}
                      scale={0.52}
                      instant={showRingIntro}
                      playKey={ringReplayKey}
                      onClick={() => {
                        setRingReplayKey((k) => k + 1);
                        setShowRingIntro(true);
                      }}
                    />
                  </div>
                </div>

                <LeaderboardCard
                  title="Classement hebdomadaire"
                  fromDate={selectedRun.fromDate}
                  toDate={selectedRun.toDate}
                  currentUserId="current-user"
                  currentUserAvatarUrl={profileIdentity.avatarUrl || undefined}
                  currentUserInitials={profileInitials}
                  selectedRunId={selectedRun.id}
                  onRunChange={setSelectedRunId}
                  runOptions={runs.map((r) => ({ id: r.id, label: r.label }))}
                  podiumRankings={selectedRun.podiumRankings}
                  rankings={selectedRun.rankings}
                  activeDivisionId={activeDivisionId}
                  userDivisionId={userDivisionId}
                  onDivisionChange={setActiveDivisionId}
                  userHeadStartXp={selectedRun.userHeadStartXp}
                  themeMode={themeMode}
                />
              </div>
            )}

            {activeZone === "badges" && (
              <MilestoneCard
                highlightedMilestones={highlightedMilestones}
                milestones={milestones}
                lockedStyle="grayscale"
                onMilestoneClick={setSelectedMilestone}
                themePalette={themePalette}
                themeMode={themeMode}
              />
            )}

            {activeZone === "streaks" && (
              <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
                <div className="lg:col-span-5">
                  <StreakCard
                    streak={streakSummary.streakPeriods}
                    currentStreak={streakSummary.currentStreak}
                    longestStreak={streakSummary.longestStreak}
                    total={streakSummary.totalActiveDays}
                    title="Série quotidienne"
                    actionLabel="Voir les niveaux"
                    onActionClick={() => setActiveZone("levels")}
                    showHowItWorks
                    howItWorksTitle="Comment fonctionnent les séries ?"
                    defaultHowItWorksOpen
                    themePalette={themePalette}
                    themeMode={themeMode}
                  />
                </div>
                <div className="lg:col-span-7">
                  <PointsLevelsTimeline
                    levels={timelineLevels}
                    currentPoints={xp}
                    currentLevelLabel="Actuel"
                    themeMode={themeMode}
                  />
                </div>
              </div>
            )}

            {activeZone === "levels" && (
              <PointsLevelsList
                levels={levelSystemList}
                currentPoints={xp}
                currentLevel={level}
                showProgressBar
                currentLevelLabel="Votre rang actuel"
                themeMode={themeMode}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Evolving Multi-Tier Badge Detail Modal */}
      <AnimatePresence>
        {selectedMilestone && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
            onClick={() => setSelectedMilestone(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className={`max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[24px] border p-6 shadow-2xl ${
                isLight
                  ? "border-black/10 bg-white text-[#12141a]"
                  : "border-white/12 bg-[#16161a] text-white"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`grid size-12 shrink-0 place-items-center rounded-2xl border ${
                      selectedMilestone.currentTier > 0
                        ? "border-amber-400/40 bg-amber-500/15 text-amber-500"
                        : isLight
                          ? "border-slate-200 bg-slate-100 text-slate-500"
                          : "border-white/10 bg-white/[0.05] text-white/60"
                    }`}
                  >
                    {selectedMilestone.currentTier > 0 ? (
                      <CheckCircle2 className="size-6" />
                    ) : (
                      <Award className="size-6" />
                    )}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[16px] font-bold">
                        {selectedMilestone.name}
                      </h3>
                      <span
                        className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold tracking-[0.04em] uppercase ${
                          isLight
                            ? "border-black/[0.07] bg-slate-100 text-slate-600"
                            : "border-white/[0.1] bg-white/[0.05] text-white/70"
                        }`}
                      >
                        {selectedMilestone.environmentLabel}
                      </span>
                    </div>
                    <p
                      className={`text-[12px] font-semibold ${
                        selectedMilestone.currentTier > 0
                          ? "text-emerald-500"
                          : isLight
                            ? "text-slate-500"
                            : "text-white/55"
                      }`}
                    >
                      {selectedMilestone.tierLabel} · Palier{" "}
                      {selectedMilestone.completedStages}/
                      {selectedMilestone.stages.length} · Rareté{" "}
                      {selectedMilestone.rarity}%
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedMilestone(null)}
                  aria-label="Fermer les détails du badge"
                  className={`grid size-8 shrink-0 cursor-pointer place-items-center rounded-full border ${
                    isLight
                      ? "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                      : "border-white/10 bg-white/[0.04] text-white/70 hover:bg-white/10"
                  }`}
                >
                  <X className="size-4" />
                </button>
              </div>

              <p
                className={`mt-4 text-[13px] leading-relaxed ${
                  isLight ? "text-slate-600" : "text-white/75"
                }`}
              >
                {selectedMilestone.description}
              </p>

              {/* 3 Mastery Levels */}
              <div className="mt-4 grid grid-cols-3 gap-2.5">
                {MODAL_TIER_META.map((tm) => {
                  const unlocked = selectedMilestone.currentTier >= tm.tier;
                  const firstStageForTier = selectedMilestone.stages.find(
                    (s) => s.tier === tm.tier
                  );
                  return (
                    <div
                      key={tm.tier}
                      className={`flex flex-col items-center rounded-2xl border p-3 text-center ${
                        unlocked
                          ? isLight
                            ? "bg-white shadow-xs"
                            : "bg-white/[0.04]"
                          : isLight
                            ? "border-dashed border-slate-200 bg-slate-50/70"
                            : "border-dashed border-white/10 bg-white/[0.015]"
                      }`}
                      style={
                        unlocked
                          ? { borderColor: `${tm.hex}77` }
                          : undefined
                      }
                    >
                      <Star
                        className={`size-5 ${
                          unlocked
                            ? ""
                            : isLight
                              ? "text-slate-300"
                              : "text-white/20"
                        }`}
                        style={
                          unlocked
                            ? { color: tm.hex, fill: tm.hex }
                            : undefined
                        }
                      />
                      <span className="mt-1.5 text-[11.5px] font-bold">
                        {tm.title}
                      </span>
                      <span
                        className={`mt-0.5 text-[10px] font-medium ${
                          isLight ? "text-slate-500" : "text-white/50"
                        }`}
                      >
                        {firstStageForTier
                          ? `Dès ${firstStageForTier.value} ${selectedMilestone.unitLabel}`
                          : "—"}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Current Progress toward Next Stage */}
              <div className="mt-5">
                <div className="mb-1.5 flex items-center justify-between text-[12px] font-semibold tabular-nums">
                  <span>Progression vers le prochain palier</span>
                  <span>
                    {selectedMilestone.currentValue} /{" "}
                    {selectedMilestone.targetValue}{" "}
                    {selectedMilestone.unitLabel}
                  </span>
                </div>
                <div
                  className={`h-2.5 w-full overflow-hidden rounded-full ${
                    isLight ? "bg-black/[0.07]" : "bg-white/[0.08]"
                  }`}
                >
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.max(
                        selectedMilestone.completedStages >=
                          selectedMilestone.stages.length
                          ? 100
                          : 4,
                        Math.min(100, selectedMilestone.progress)
                      )}%`,
                      backgroundColor:
                        selectedMilestone.completedStages >=
                        selectedMilestone.stages.length
                          ? "#10b981"
                          : accentHex,
                    }}
                  />
                </div>
              </div>

              {/* All Evolving Stages Grid */}
              <div className="mt-5">
                <p
                  className={`mb-2.5 text-[11px] font-bold tracking-[0.06em] uppercase ${
                    isLight ? "text-slate-500" : "text-white/50"
                  }`}
                >
                  Paliers d&apos;évolution ({selectedMilestone.completedStages}/
                  {selectedMilestone.stages.length})
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {selectedMilestone.stages.map((stage) => {
                    const done = selectedMilestone.currentValue >= stage.value;
                    const tierColor =
                      MODAL_TIER_META.find((t) => t.tier === stage.tier)?.hex ??
                      "#94a3b8";
                    return (
                      <div
                        key={stage.value}
                        className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-[11.5px] font-semibold ${
                          done
                            ? isLight
                              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                              : "border-emerald-400/30 bg-emerald-500/12 text-emerald-200"
                            : stage.special
                              ? isLight
                                ? "border-amber-200/80 bg-amber-50/50 text-slate-700"
                                : "border-amber-400/20 bg-amber-500/[0.05] text-white/75"
                              : isLight
                                ? "border-black/[0.06] bg-slate-50 text-slate-500"
                                : "border-white/[0.08] bg-white/[0.02] text-white/50"
                        }`}
                      >
                        {done ? (
                          <Check className="size-3.5 shrink-0 text-emerald-500" />
                        ) : (
                          <Lock className="size-3 shrink-0 opacity-60" />
                        )}
                        <span className="truncate">{stage.label}</span>
                        {stage.special && !done && (
                          <span
                            className="ml-auto size-1.5 shrink-0 rounded-full"
                            style={{ backgroundColor: tierColor }}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Full-stage Orvi Ring Entrance Transition → smoothly zooms out into dashboard */}
      <AnimatePresence>
        {showRingIntro && activeZone === "leaderboard" && (
          <motion.div
            initial={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 0.72 }}
            transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
            onClick={() => setShowRingIntro(false)}
            className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-[#09090a]/96 backdrop-blur-md"
            style={{
              backgroundImage: `radial-gradient(56% 50% at 50% 46%, rgba(${userDivision.softRgb}, 0.14) 0%, #0d0d0f 60%, #09090a 100%)`,
            }}
          >
            <DivisionRingCard
              divisionId={userDivisionId}
              totalXp={xp}
              xpIntoLevel={xpIntoLevel}
              xpForNextLevel={xpForNextLevel}
              xpProgressPercent={xpProgressPercent}
              level={level}
              nextLevel={Math.min(MAX_LEVEL, level + 1)}
              scale={
                typeof window !== "undefined"
                  ? Math.min(0.84, (Math.min(window.innerWidth, window.innerHeight) - 56) / 680)
                  : 0.74
              }
              playKey={ringReplayKey}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default ProgressionSpace;
