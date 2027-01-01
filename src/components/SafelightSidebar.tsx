"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { PanelLeft, X } from "lucide-react";
import { SidebarAnalyticsCard } from "./SidebarAnalyticsCard";
import { WorkspaceNotificationsButton } from "./WorkspaceNotificationsButton";
import { type KanbanCard } from "./ui/kanban-board";
import { type CalendarData } from "./ui/fullscreen-calendar";
import { type SidebarThemePalette } from "../types/sidebarTheme";
import { type ColorThemeMode } from "../types/themeMode";
import {
  PROFILE_UPDATED_EVENT,
  getProfileFullName,
  getProfileInitials,
  loadProfileIdentity,
  type StoredProfileIdentity,
} from "../lib/profileIdentity";
import { getDivisionForXp } from "../lib/progressionStore";
import { getDivisionRingPalette } from "./DivisionRingCard";

export type SidebarNavId =
  | "chat"
  | "tableau"
  | "overview"
  | "subjects"
  | "annals"
  | "schedule"
  | "tasks"
  | "analytics"
  | "levels"
  | "flashcards"
  | "profile";

interface SafelightSidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenMobile: () => void;
  activeNav: SidebarNavId | null;
  onSelectNav: (nav: SidebarNavId) => void;
  themePalette: SidebarThemePalette;
  themeMode: ColorThemeMode;
  xp: number;
  level: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  xpProgressPercent: number;
  completedTasksCount: number;
  totalTasksCount: number;
  scheduleCount: number;
  subjectsCount?: number;
  flashcardsCount?: number;
  dueFlashcardsCount?: number;
  kanbanCards?: KanbanCard[];
  calendarData?: CalendarData[];
  sanctuaryHidden?: boolean;
}

export function FlashcardLogo({
  size = 19,
  strokeColor = "currentColor",
  className = "shrink-0",
}: {
  size?: number;
  strokeColor?: string;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      width={size}
      height={size}
      className={className}
      style={{ stroke: strokeColor }}
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="5" width="11.5" height="11.5" rx="2" />
      <path d="M7.5 3.5h8A1.5 1.5 0 0 1 17 5v8" />
      <path d="M6.2 9.8h5M6.2 12.6h3.2" />
    </svg>
  );
}

function SidebarGlyph({
  glyph,
  size = 19,
  strokeColor,
  progressPercent = 0,
  divisionColor = "#cd7f32",
}: {
  glyph: SidebarNavId;
  size?: number;
  strokeColor: string;
  progressPercent?: number;
  divisionColor?: string;
}) {
  if (glyph === "levels") {
    const safePct = Number.isFinite(progressPercent)
      ? Math.min(100, Math.max(0, Math.round(progressPercent)))
      : 0;
    const r = 10.5;
    const circ = 2 * Math.PI * r;
    const dashOffset = circ * (1 - safePct / 100);
    return (
      <div
        className="relative z-10 flex size-[26px] shrink-0 items-center justify-center"
        aria-label={`${safePct}%`}
      >
        <svg viewBox="0 0 26 26" className="size-[26px] -rotate-90">
          <circle
            cx="13"
            cy="13"
            r={r}
            fill="none"
            stroke={strokeColor}
            strokeOpacity="0.2"
            strokeWidth="2.2"
          />
          <circle
            cx="13"
            cy="13"
            r={r}
            fill="none"
            stroke={divisionColor}
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={dashOffset}
          />
        </svg>
        <span
          className="absolute text-[7.5px] font-bold leading-none tabular-nums"
          style={{ color: divisionColor }}
        >
          {safePct}%
        </span>
      </div>
    );
  }
  if (glyph === "flashcards") {
    return (
      <FlashcardLogo
        size={size}
        strokeColor={strokeColor}
        className="relative z-10 shrink-0"
      />
    );
  }
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      width={size}
      height={size}
      className="relative z-10 shrink-0"
      style={{ stroke: strokeColor }}
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {glyph === "chat" && (
        <>
          <path d="M4.5 5.5A2 2 0 0 1 6.5 3.5h7a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H9l-3.5 3v-3H6.5a2 2 0 0 1-2-2v-6z" />
          <path d="M7.5 7.8h5M7.5 10.3h3.2" />
        </>
      )}
      {glyph === "tableau" && (
        <>
          <rect x="2.8" y="3.5" width="14.4" height="10" rx="1.8" />
          <path d="M6.5 13.5l-1.5 3.5M13.5 13.5l1.5 3.5M10 13.5v2.8" />
          <path d="M6 10l2.4-3.2 2 1.8L13.8 6" />
        </>
      )}
      {glyph === "overview" && (
        <>
          <path d="M3 10a7 7 0 0 1 14 0" />
          <path d="M10 10l3.5-3" />
          <circle cx="10" cy="10" r="1.2" />
          <path d="M3 14h14" />
        </>
      )}
      {glyph === "subjects" && (
        <>
          <rect x="3" y="3.5" width="14" height="13" rx="2" />
          <path d="M3 8h14M3 12h14M7.7 3.5v13M12.3 3.5v13" />
        </>
      )}
      {glyph === "annals" && (
        <>
          <rect x="3.5" y="4.5" width="9.5" height="12" rx="1.8" />
          <path d="M7 4.5V3h8.5a1 1 0 0 1 1 1v10.5H13" />
          <path d="M6.2 8.5h4.2M6.2 11.5h4.2" />
        </>
      )}
      {glyph === "schedule" && (
        <>
          <rect x="3" y="4.5" width="14" height="12" rx="2" />
          <path d="M3 8.5h14M7 3v2.5M13 3v2.5" />
          <path d="M6.5 11.8h2M11.5 11.8h2" />
        </>
      )}
      {glyph === "tasks" && (
        <>
          <rect x="3.5" y="3.5" width="13" height="13" rx="2.2" />
          <path d="M7 10l2.1 2.1L13.5 7.7" />
        </>
      )}
      {glyph === "analytics" && (
        <>
          <path d="M4 15.5v-4M8.5 15.5V7M13 15.5v-6M16.5 15.5v-9" />
        </>
      )}
      {glyph === "profile" && (
        <>
          <circle cx="10" cy="7" r="3" />
          <path d="M4.5 16.5c.8-2.6 3-4 5.5-4s4.7 1.4 5.5 4" />
        </>
      )}
    </svg>
  );
}

function PerforationStrip({ color }: { color: string }) {
  return (
    <div
      aria-hidden="true"
      className="relative my-2.5 h-1 w-full overflow-hidden"
    >
      <div className="flex items-center gap-[6px]">
        {Array.from({ length: 28 }, (_, i) => (
          <span
            key={i}
            className="inline-block size-[4px] shrink-0 rounded-[1px]"
            style={{ backgroundColor: color }}
          />
        ))}
      </div>
    </div>
  );
}

interface TipState {
  title: string;
  note: string;
  top: number;
}

export const SafelightSidebar: React.FC<SafelightSidebarProps> = ({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  onOpenMobile,
  activeNav,
  onSelectNav,
  themePalette,
  themeMode,
  xp,
  level,
  xpIntoLevel,
  xpForNextLevel,
  xpProgressPercent,
  completedTasksCount,
  totalTasksCount,
  scheduleCount,
  subjectsCount = 7,
  flashcardsCount = 0,
  dueFlashcardsCount = 0,
  kanbanCards = [],
  calendarData = [],
  sanctuaryHidden = false,
}) => {
  const reduced = useReducedMotion();
  const [hoverTip, setHoverTip] = useState<TipState | null>(null);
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

  const profileFullName = getProfileFullName(profileIdentity);
  const profileInitials = getProfileInitials(profileIdentity);
  const currentDivision = React.useMemo(() => getDivisionForXp(xp), [xp]);
  const currentDivisionId = currentDivision.id;
  const divisionRingColor = React.useMemo(
    () => getDivisionRingPalette(currentDivisionId).arc[1],
    [currentDivisionId]
  );

  const isLight = themeMode === "light";
  const isOrangeGlow = themePalette.isGlowAnimated;
  const edgeCss = themePalette.edgeRgb.replace(/ /g, ",");
  const hotCss = themePalette.hotRgb.replace(/ /g, ",");
  const deepCss = themePalette.deepRgb.replace(/ /g, ",");
  const panelWidth = collapsed ? 84 : 300;

  const activePillStyle: React.CSSProperties = isLight
    ? isOrangeGlow
      ? {
          background:
            "linear-gradient(90deg, rgba(255, 138, 76, 0.16), rgba(255, 138, 76, 0.06))",
          boxShadow:
            "inset 0 0 0 1px rgba(217, 94, 34, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.7)",
        }
      : themePalette.id === "monochrome"
        ? {
            background:
              "linear-gradient(90deg, rgba(18, 20, 26, 0.08), rgba(18, 20, 26, 0.03))",
            boxShadow: "inset 0 0 0 1px rgba(18, 20, 26, 0.14)",
          }
        : {
            background: `linear-gradient(90deg, rgba(${edgeCss}, 0.16), rgba(${edgeCss}, 0.05))`,
            boxShadow: `inset 0 0 0 1px rgba(${edgeCss}, 0.32)`,
          }
    : isOrangeGlow
      ? {
          background:
            "linear-gradient(90deg, rgba(255, 255, 255, 0.14), rgba(255, 255, 255, 0.07))",
          boxShadow:
            "inset 0 0 0 1px rgba(255, 255, 255, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.12)",
        }
      : themePalette.id === "monochrome"
        ? {
            background:
              "linear-gradient(90deg, rgba(255, 255, 255, 0.1), rgba(255, 255, 255, 0.04))",
            boxShadow:
              "inset 0 0 0 1px rgba(255, 255, 255, 0.1), inset 0 1px 0 rgba(255, 255, 255, 0.1)",
          }
        : {
            background: `linear-gradient(90deg, rgba(${edgeCss}, 0.16), rgba(${edgeCss}, 0.05))`,
            boxShadow: `inset 0 0 0 1px rgba(${edgeCss}, 0.24)`,
          };

  const activeBarStyle: React.CSSProperties = isOrangeGlow
    ? {
        background: "linear-gradient(180deg, #ffd696, #ff8a4c)",
        boxShadow: isLight
          ? "0 0 10px 0px rgba(255, 138, 76, 0.45)"
          : "0 0 12px 1px rgba(255, 138, 76, 0.7)",
      }
    : {
        background:
          isLight && themePalette.id === "monochrome"
            ? "#12141a"
            : themePalette.hex,
        boxShadow: "none",
      };

  const perfColor = isLight
    ? isOrangeGlow
      ? "rgba(217, 94, 34, 0.24)"
      : themePalette.id === "monochrome"
        ? "rgba(18, 20, 26, 0.14)"
        : `rgba(${edgeCss}, 0.28)`
    : isOrangeGlow
      ? "rgba(255, 214, 150, 0.22)"
      : themePalette.id === "monochrome"
        ? "rgba(255, 255, 255, 0.13)"
        : `rgba(${edgeCss}, 0.24)`;

  const panelSurfaceStyle: React.CSSProperties = isLight
    ? isOrangeGlow
      ? {
          background: [
            `radial-gradient(120% 34% at 50% 108%, rgba(${edgeCss}, 0.22) 0%, rgba(${hotCss}, 0.14) 36%, transparent 70%)`,
            "linear-gradient(180deg, rgba(255, 255, 255, 0.96), rgba(248, 247, 244, 0.98))",
          ].join(", "),
          boxShadow: [
            "inset 0 0 0 1px rgba(18, 20, 26, 0.08)",
            `inset 0 -2px 0 -1px rgba(${edgeCss}, 0.45)`,
            "0 24px 55px -24px rgba(18, 20, 26, 0.14)",
          ].join(", "),
        }
      : {
          background:
            themePalette.id === "monochrome"
              ? "linear-gradient(180deg, rgba(255, 255, 255, 0.96), rgba(244, 244, 241, 0.98))"
              : `linear-gradient(180deg, rgba(${edgeCss}, 0.07), rgba(255, 255, 255, 0.96) 42%, rgba(247, 247, 244, 0.98))`,
          boxShadow: [
            themePalette.id === "monochrome"
              ? "inset 0 0 0 1px rgba(18, 20, 26, 0.09)"
              : `inset 0 0 0 1px rgba(${edgeCss}, 0.2)`,
            "0 24px 55px -24px rgba(18, 20, 26, 0.14)",
          ].join(", "),
        }
    : isOrangeGlow
      ? {
          background: [
            "radial-gradient(75% 40% at 50% 30%, rgba(5, 5, 5, 0.96) 0%, rgba(5, 5, 5, 0.6) 60%, transparent 85%)",
            `radial-gradient(80% 50% at -6% 74%, rgba(${edgeCss}, 0.45), transparent 60%)`,
            `radial-gradient(80% 50% at 106% 74%, rgba(${edgeCss}, 0.45), transparent 60%)`,
            `radial-gradient(130% 32% at 50% 112%, rgba(${hotCss}, 0.81) 0%, rgba(${edgeCss}, 0.74) 24%, rgba(${deepCss}, 0.45) 44%, transparent 68%)`,
            "#050505",
          ].join(", "),
          boxShadow: [
            "inset 0 0 0 1px rgba(255, 255, 255, 0.1)",
            "inset 0 1px 0 rgba(255, 255, 255, 0.2)",
            `inset 0 -2px 0 -1px rgba(${hotCss}, 0.55)`,
            `0 42px 90px -24px rgba(${edgeCss}, 0.42)`,
          ].join(", "),
        }
      : themePalette.id === "monochrome"
        ? {
            background:
              "linear-gradient(180deg, rgba(22, 22, 24, 0.78), rgba(12, 12, 14, 0.74))",
            backdropFilter: "blur(20px)",
            WebkitBackdropFilter: "blur(20px)",
            boxShadow: [
              "inset 0 0 0 1px rgba(255, 255, 255, 0.08)",
              "inset 0 1px 0 rgba(255, 255, 255, 0.14)",
              "0 40px 80px rgba(0, 0, 0, 0.55)",
            ].join(", "),
          }
        : {
            background: `linear-gradient(180deg, rgba(${deepCss}, 0.12), rgba(11, 11, 14, 0.94) 48%, rgba(7, 7, 10, 0.98))`,
            boxShadow: [
              `inset 0 0 0 1px rgba(${edgeCss}, 0.18)`,
              "inset 0 1px 0 rgba(255, 255, 255, 0.1)",
              "0 40px 80px rgba(0, 0, 0, 0.6)",
            ].join(", "),
          };

  const showRailTooltip = (
    e: React.MouseEvent<HTMLElement>,
    title: string,
    note: string
  ) => {
    if (!collapsed) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setHoverTip({
      title,
      note,
      top: rect.top + rect.height / 2 - 16,
    });
  };

  const clearRailTooltip = () => setHoverTip(null);

  const labelTransition = (index: number) =>
    reduced || !isOrangeGlow
      ? { duration: 0 }
      : {
          duration: 0.3,
          delay: collapsed ? 0 : 0.14 + index * 0.045,
          ease: [0.22, 1, 0.36, 1] as const,
        };

  const labelInitial =
    isOrangeGlow && !reduced
      ? { opacity: 0, filter: "blur(5px)" }
      : false;

  const selectItem = (nav: SidebarNavId, isMobileDrawer: boolean) => {
    onSelectNav(nav);
    if (isMobileDrawer) onCloseMobile();
  };

  const navRows: Array<{
    id: SidebarNavId;
    label: string;
    tipNote: string;
    rightCount?: string;
    stepIndex: number;
  }> = [
    {
      id: "overview",
      label: "Vue d'ensemble",
      tipNote: "Bientôt disponible",
      stepIndex: 0,
    },
    {
      id: "chat",
      label: "Chat IA",
      tipNote: "Assistant d'étude",
      stepIndex: 1,
    },
    {
      id: "tableau",
      label: "Tableau",
      tipNote: "Schémas & calculs",
      stepIndex: 2,
    },
    {
      id: "subjects",
      label: "Matières et cours",
      tipNote: `${subjectsCount} dossier${subjectsCount > 1 ? "s" : ""}`,
      stepIndex: 3,
    },
    {
      id: "tasks",
      label: "Tâches",
      tipNote: `${completedTasksCount}/${totalTasksCount}`,
      stepIndex: 4,
    },
    {
      id: "flashcards",
      label: "Espace d'apprentissage",
      tipNote:
        dueFlashcardsCount > 0
          ? `Flashcards, fiches & quiz · ${dueFlashcardsCount} à revoir`
          : "Flashcards, fiches & quiz",
      stepIndex: 5,
    },
    {
      id: "schedule",
      label: "Emploi du temps",
      tipNote: `${scheduleCount} créneau${scheduleCount > 1 ? "x" : ""}`,
      stepIndex: 6,
    },
    {
      id: "annals",
      label: "Annales",
      tipNote: "Sujets & corrigés",
      stepIndex: 7,
    },
    {
      id: "analytics",
      label: "Progrès",
      tipNote: "Statistiques d'étude",
      stepIndex: 8,
    },
  ];

  const renderPanelContent = (isMobileDrawer: boolean) => {
    const isRail = !isMobileDrawer && collapsed;
    const scopePrefix = isMobileDrawer ? "mobile" : "desktop";

    return (
      <div
        className={`relative flex h-full w-full flex-col overflow-hidden rounded-[28px] select-none ${
          isLight ? "text-[#12141a]" : "text-[#fbfaf8]"
        }`}
        style={panelSurfaceStyle}
      >
        {/* Safelight Orange exclusive breathing bottom ember halo */}
        {isOrangeGlow && (
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute right-0 bottom-0 left-0 h-[210px]"
            animate={
              reduced
                ? undefined
                : { opacity: isLight ? [0.22, 0.38, 0.22] : [0.68, 1, 0.68] }
            }
            transition={
              reduced
                ? undefined
                : { duration: 10, repeat: Infinity, ease: "easeInOut" }
            }
            style={{
              background: `radial-gradient(120% 65% at 50% 108%, rgba(${hotCss}, 0.24), rgba(${edgeCss}, 0.14) 38%, transparent 72%)`,
            }}
          />
        )}

        {/* Compact Top Bar */}
        <div
          className={`relative z-10 flex items-center px-4 pt-3.5 pb-1.5 ${
            isRail ? "flex-col gap-1.5" : "justify-between"
          }`}
        >
          {!isRail && (
            <motion.div
              initial={labelInitial}
              animate={{ opacity: 1, filter: "blur(0px)" }}
              transition={labelTransition(0)}
              className="flex items-center gap-2 px-1"
            >
              <span
                aria-hidden="true"
                className="size-2 shrink-0 rounded-full"
                style={{
                  backgroundColor:
                    isLight && themePalette.id === "monochrome"
                      ? "#12141a"
                      : themePalette.hex,
                }}
              />
              <span className="max-w-[165px] truncate text-[13px] font-bold tracking-tight">
                {profileIdentity.displayName.trim() || profileFullName}
              </span>
            </motion.div>
          )}

          <div
            className={`flex items-center gap-1.5 ${
              isRail ? "flex-col" : ""
            }`}
          >
            {/* Notification Bell (theme mode toggle lives in Mon profil) */}
            {!isRail && (
              <WorkspaceNotificationsButton
                isLight={isLight}
                accentHex={themePalette.hex}
                themePresetId={themePalette.id}
                kanbanCards={kanbanCards}
                calendarData={calendarData}
                dueFlashcardsCount={dueFlashcardsCount}
                onSelectNav={onSelectNav}
                isRail={false}
              />
            )}

            {isMobileDrawer ? (
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Fermer la barre latérale"
                className={`flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-[9px] transition-colors ${
                  isLight
                    ? "bg-black/[0.05] text-[#12141a]/80 hover:bg-black/[0.1]"
                    : "bg-white/[0.08] text-[#fbfaf8]/78 hover:bg-white/[0.12] hover:text-white"
                }`}
                style={{
                  boxShadow: isLight
                    ? "inset 0 0 0 1px rgba(18, 20, 26, 0.1)"
                    : "inset 0 0 0 1px rgba(255, 255, 255, 0.14)",
                }}
              >
                <X className="size-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onToggleCollapse}
                onMouseEnter={(e) =>
                  showRailTooltip(
                    e,
                    isRail ? "Ouvrir le menu" : "Réduire le menu",
                    ""
                  )
                }
                onMouseLeave={clearRailTooltip}
                aria-label={
                  isRail ? "Déployer le menu latéral" : "Réduire le menu latéral"
                }
                className={`flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-[9px] transition-colors ${
                  isLight
                    ? "bg-black/[0.05] text-[#12141a]/80 hover:bg-black/[0.1]"
                    : "bg-white/[0.08] text-[#fbfaf8]/78 hover:bg-white/[0.12] hover:text-white"
                }`}
                style={{
                  boxShadow: isLight
                    ? "inset 0 0 0 1px rgba(18, 20, 26, 0.1)"
                    : "inset 0 0 0 1px rgba(255, 255, 255, 0.14)",
                }}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 14 14"
                  fill="none"
                  style={{
                    stroke: isLight
                      ? "rgba(18, 20, 26, 0.78)"
                      : "rgba(251, 250, 248, 0.78)",
                    transform: isRail ? "rotate(180deg)" : "rotate(0deg)",
                    transition: "transform 420ms cubic-bezier(0.65, 0, 0.35, 1)",
                  }}
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M8.5 3.5L5 7l3.5 3.5" />
                </svg>
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Navigation + XP Card */}
        <div className="no-scrollbar relative z-10 flex-1 overflow-y-auto px-3 pt-1">
          <nav aria-label="Navigation principale" className="space-y-1">
            {navRows.map((row) => {
              const isActive = activeNav === row.id;
              const strokeColor = isLight
                ? isActive
                  ? "#12141a"
                  : "rgba(18, 20, 26, 0.68)"
                : isActive
                  ? "#fbfaf8"
                  : isOrangeGlow
                    ? "rgba(251, 250, 248, 0.8)"
                    : "rgba(236, 236, 238, 0.72)";

              return (
                <button
                  key={row.id}
                  type="button"
                  aria-label={isRail ? row.label : undefined}
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => selectItem(row.id, isMobileDrawer)}
                  onMouseEnter={(e) =>
                    showRailTooltip(e, row.label, row.tipNote)
                  }
                  onMouseLeave={clearRailTooltip}
                  className={`group relative flex h-10 w-full cursor-pointer items-center rounded-[12px] px-3 transition-colors ${
                    isRail
                      ? "justify-center px-0"
                      : row.rightCount
                        ? "justify-between"
                        : "gap-3"
                  } ${
                    isLight
                      ? isActive
                        ? "font-semibold text-[#12141a]"
                        : "text-[#12141a]/72 hover:bg-black/[0.045] hover:text-[#12141a]"
                      : isActive
                        ? "text-[#fbfaf8]"
                        : "text-[#fbfaf8]/72 hover:bg-white/[0.07] hover:text-[#fbfaf8]"
                  }`}
                >
                  {/* Active Glass Pill */}
                  {isActive &&
                    (isOrangeGlow && !reduced ? (
                      <motion.span
                        layoutId={`${scopePrefix}-safelight-active-pill`}
                        transition={{
                          duration: 0.45,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 rounded-[12px]"
                        style={activePillStyle}
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 rounded-[12px]"
                        style={activePillStyle}
                      />
                    ))}

                  {/* Active Left Lit Edge Bar */}
                  {isActive &&
                    (isOrangeGlow && !reduced ? (
                      <motion.span
                        layoutId={`${scopePrefix}-safelight-active-bar`}
                        transition={{
                          duration: 0.45,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        aria-hidden="true"
                        className="pointer-events-none absolute -left-3 top-2.5 h-5 w-[3px] rounded-r-[3px]"
                        style={activeBarStyle}
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -left-3 top-2.5 h-5 w-[3px] rounded-r-[3px]"
                        style={activeBarStyle}
                      />
                    ))}

                  <div
                    className={`relative z-10 flex min-w-0 items-center ${
                      isRail ? "" : "gap-3"
                    }`}
                  >
                    <SidebarGlyph
                      glyph={row.id}
                      strokeColor={strokeColor}
                      progressPercent={xpProgressPercent}
                      divisionColor={divisionRingColor}
                    />
                    {!isRail && (
                      <motion.span
                        key={`${row.id}-label`}
                        initial={labelInitial}
                        animate={{ opacity: 1, filter: "blur(0px)" }}
                        transition={labelTransition(row.stepIndex)}
                        className="truncate text-[14px] font-medium"
                      >
                        {row.label}
                      </motion.span>
                    )}
                  </div>

                  {!isRail && row.rightCount && (
                    <motion.span
                      key={`${row.id}-count`}
                      initial={labelInitial}
                      animate={{ opacity: 1, filter: "blur(0px)" }}
                      transition={labelTransition(row.stepIndex + 0.3)}
                      className={`relative z-10 font-mono text-[11px] font-medium tabular-nums ${
                        isLight ? "text-[#525866]" : "text-[#fbfaf8]/55"
                      }`}
                    >
                      {row.rightCount}
                    </motion.span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="px-1">
            <PerforationStrip color={perfColor} />
          </div>

          <SidebarAnalyticsCard
            isRail={isRail}
            isActive={activeNav === "levels"}
            xp={xp}
            level={level}
            xpIntoLevel={xpIntoLevel}
            xpForNextLevel={xpForNextLevel}
            xpProgressPercent={xpProgressPercent}
            divisionName={currentDivision.name}
            divisionHex={currentDivision.hex}
            themePalette={themePalette}
            themeMode={themeMode}
            onClick={() => selectItem("levels", isMobileDrawer)}
            onHoverTip={showRailTooltip}
            onLeaveTip={clearRailTooltip}
            transitionProps={labelTransition(8.5)}
          />
        </div>

        {/* Bottom Clickable Profile Section */}
        <div
          className="relative z-10 mt-auto border-t px-3 py-3"
          style={{
            borderColor: isLight
              ? "rgba(18, 20, 26, 0.08)"
              : "rgba(255, 255, 255, 0.08)",
          }}
        >
          <button
            type="button"
            onClick={() => selectItem("profile", isMobileDrawer)}
            onMouseEnter={(e) =>
              showRailTooltip(
                e,
                "Profil",
                `Espace personnel · Niv. ${level}`
              )
            }
            onMouseLeave={clearRailTooltip}
            aria-label="Ouvrir l'espace profil"
            className={`relative flex w-full cursor-pointer items-center rounded-[14px] p-1.5 text-left transition-colors ${
              isRail ? "justify-center" : "gap-3"
            } ${
              isLight
                ? activeNav === "profile"
                  ? "text-[#12141a]"
                  : "text-[#12141a]/80 hover:bg-black/[0.045] hover:text-[#12141a]"
                : activeNav === "profile"
                  ? "text-[#fbfaf8]"
                  : "text-[#fbfaf8]/80 hover:bg-white/[0.06] hover:text-white"
            }`}
          >
            {activeNav === "profile" &&
              (isOrangeGlow && !reduced ? (
                <motion.span
                  layoutId={`${scopePrefix}-safelight-active-pill`}
                  transition={{
                    duration: 0.45,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-[14px]"
                  style={activePillStyle}
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-[14px]"
                  style={activePillStyle}
                />
              ))}

            {activeNav === "profile" &&
              (isOrangeGlow && !reduced ? (
                <motion.span
                  layoutId={`${scopePrefix}-safelight-active-bar`}
                  transition={{
                    duration: 0.45,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  aria-hidden="true"
                  className="pointer-events-none absolute -left-3 top-4 h-5 w-[3px] rounded-r-[3px]"
                  style={activeBarStyle}
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -left-3 top-4 h-5 w-[3px] rounded-r-[3px]"
                  style={activeBarStyle}
                />
              ))}

            <div
              className="relative z-10 flex size-10 shrink-0 items-center justify-center rounded-full text-[13px] font-bold tracking-tight"
              style={
                isOrangeGlow
                  ? {
                      background: "#ffd9c2",
                      color: "#111111",
                      boxShadow: isLight
                        ? "0 0 0 2px #ffffff, 0 0 0 3px rgba(255, 138, 76, 0.55)"
                        : "0 0 0 2px #0a0a0a, 0 0 0 3px rgba(255, 214, 150, 0.7)",
                    }
                  : {
                      background: isLight
                        ? "linear-gradient(150deg, #1e2028, #3a3d4a)"
                        : "linear-gradient(150deg, #8a8a90, #3c3c42 60%, #1e1e22)",
                      color: "#fff3ee",
                      boxShadow: isLight
                        ? `0 0 0 2px #ffffff, 0 0 0 3px rgba(${edgeCss}, 0.45)`
                        : `0 0 0 2px rgba(6, 4, 5, 0.9), 0 0 0 3px rgba(${edgeCss}, 0.45)`,
                    }
              }
            >
              {profileIdentity.avatarUrl ? (
                <img
                  src={profileIdentity.avatarUrl}
                  alt={profileFullName}
                  className="size-full rounded-full object-cover"
                />
              ) : (
                <span>{profileInitials}</span>
              )}
              {profileIdentity.showOnlineStatus && (
                <span
                  aria-hidden="true"
                  className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full"
                  style={{
                    backgroundColor: isOrangeGlow ? "#34d399" : themePalette.hex,
                    boxShadow: isLight ? "0 0 0 3px #ffffff" : "0 0 0 3px #0a0a0a",
                  }}
                />
              )}
            </div>

            {!isRail && (
              <motion.div
                initial={labelInitial}
                animate={{ opacity: 1, filter: "blur(0px)" }}
                transition={labelTransition(9)}
                className="relative z-10 min-w-0 flex-1"
              >
                <div
                  className={`truncate text-[14px] leading-5 font-semibold ${
                    isLight ? "text-[#12141a]" : "text-[#fbfaf8]"
                  }`}
                >
                  {profileFullName}
                </div>
                <div
                  className={`mt-0.5 flex items-center justify-between text-[11.5px] leading-4 ${
                    isLight ? "text-[#525866]" : "text-[#fbfaf8]/55"
                  }`}
                >
                  <span className="truncate">
                    {profileIdentity.role || "Mon profil"}
                  </span>
                  <span
                    className={`ml-2 shrink-0 font-mono text-[11px] tabular-nums ${
                      isLight ? "text-[#12141a]/80" : "text-[#fbfaf8]/75"
                    }`}
                  >
                    Niv. {level}
                  </span>
                </div>
              </motion.div>
            )}
          </button>
        </div>
      </div>
    );
  };

  const desktopAsideRef = useRef<HTMLElement | null>(null);
  const mobileDrawerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (sanctuaryHidden) return;
    const desktopOpen = !collapsed;
    if (!desktopOpen && !mobileOpen) return;

    let timeoutId: number | null = null;
    let isPointerInsideSidebar = false;
    let isNotifOpen =
      typeof document !== "undefined" &&
      Boolean(document.querySelector('[data-notif-popover="true"]'));

    const clearCollapseTimer = () => {
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
        timeoutId = null;
      }
    };

    const scheduleCollapse = () => {
      clearCollapseTimer();
      if (isPointerInsideSidebar || isNotifOpen) return;
      timeoutId = window.setTimeout(() => {
        if (
          isPointerInsideSidebar ||
          isNotifOpen ||
          Boolean(document.querySelector('[data-notif-popover="true"]'))
        ) {
          return;
        }
        if (mobileOpen) {
          onCloseMobile();
        } else if (!collapsed) {
          onToggleCollapse();
        }
      }, 6000);
    };

    const onPointerEnter = () => {
      isPointerInsideSidebar = true;
      clearCollapseTimer();
    };

    const onPointerLeave = () => {
      isPointerInsideSidebar = false;
      scheduleCollapse();
    };

    const onInteractInside = () => {
      isPointerInsideSidebar = true;
      clearCollapseTimer();
    };

    const onNotifOpenChange = (ev: Event) => {
      const detail = (ev as CustomEvent<{ open?: boolean }>).detail;
      isNotifOpen = Boolean(detail?.open);
      if (isNotifOpen) {
        clearCollapseTimer();
      } else {
        scheduleCollapse();
      }
    };

    const onGlobalPointerDown = (ev: PointerEvent) => {
      const target = ev.target as Node | null;
      if (!target) return;
      const inDesktop = desktopAsideRef.current?.contains(target) ?? false;
      const inMobile = mobileDrawerRef.current?.contains(target) ?? false;
      const inNotif =
        target instanceof Element &&
        Boolean(target.closest('[data-notif-popover="true"]'));
      if (inDesktop || inMobile || inNotif) {
        clearCollapseTimer();
        return;
      }
      if (!isPointerInsideSidebar && !isNotifOpen) {
        scheduleCollapse();
      }
    };

    const targets: HTMLElement[] = [];
    if (desktopAsideRef.current) targets.push(desktopAsideRef.current);
    if (mobileDrawerRef.current) targets.push(mobileDrawerRef.current);

    for (const el of targets) {
      el.addEventListener("pointerenter", onPointerEnter, { passive: true });
      el.addEventListener("pointerleave", onPointerLeave, { passive: true });
      el.addEventListener("pointermove", onInteractInside, { passive: true });
      el.addEventListener("pointerdown", onInteractInside, { passive: true });
      el.addEventListener("wheel", onInteractInside, { passive: true });
      el.addEventListener("focusin", onInteractInside, { passive: true });
    }

    // Check if cursor is already inside on mount/expand
    if (
      targets.some((el) => {
        try {
          return el.matches(":hover");
        } catch {
          return false;
        }
      })
    ) {
      isPointerInsideSidebar = true;
    } else {
      scheduleCollapse();
    }

    window.addEventListener("xelup-notif-open-change", onNotifOpenChange);
    document.addEventListener("pointerdown", onGlobalPointerDown, {
      passive: true,
    });

    return () => {
      clearCollapseTimer();
      for (const el of targets) {
        el.removeEventListener("pointerenter", onPointerEnter);
        el.removeEventListener("pointerleave", onPointerLeave);
        el.removeEventListener("pointermove", onInteractInside);
        el.removeEventListener("pointerdown", onInteractInside);
        el.removeEventListener("wheel", onInteractInside);
        el.removeEventListener("focusin", onInteractInside);
      }
      window.removeEventListener("xelup-notif-open-change", onNotifOpenChange);
      document.removeEventListener("pointerdown", onGlobalPointerDown);
    };
  }, [collapsed, mobileOpen, sanctuaryHidden, onToggleCollapse, onCloseMobile]);

  if (sanctuaryHidden) {
    return null;
  }

  return (
    <>
      {/* Mobile Left Trigger Button */}
      <button
        type="button"
        onClick={onOpenMobile}
        aria-label="Ouvrir le menu latéral"
        className={`fixed top-4 left-4 z-30 flex h-9 cursor-pointer items-center gap-2 rounded-full border px-3 text-[13px] font-medium backdrop-blur-md transition-colors md:hidden ${
          isLight
            ? "border-black/10 bg-white/90 text-[#12141a] shadow-[0_8px_24px_rgba(18,20,26,0.12)] hover:bg-white"
            : "border-white/[0.1] bg-[#161618]/95 text-[#ececee]/90 shadow-[0_8px_30px_rgba(0,0,0,0.75)] hover:border-white/20 hover:bg-[#1e1e22]"
        }`}
      >
        <PanelLeft className="size-4 opacity-75" />
        <span>Menu</span>
      </button>

      {/* Desktop Left Collapsible Sidebar */}
      <aside
        ref={desktopAsideRef}
        style={{
          width: panelWidth,
          transition: reduced
            ? undefined
            : "width 580ms cubic-bezier(0.65, 0, 0.35, 1)",
        }}
        className="relative z-20 hidden h-full shrink-0 py-4 pl-4 md:block"
      >
        {renderPanelContent(false)}

        {/* Rail Tooltip floating cleanly 12px right of the rail */}
        <AnimatePresence>
          {collapsed && hoverTip && (
            <motion.div
              initial={{ opacity: 0, x: -4 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -4 }}
              transition={{ duration: 0.14 }}
              style={{
                top: hoverTip.top,
                left: panelWidth + 12,
                backgroundColor: isLight
                  ? "rgba(255, 255, 255, 0.96)"
                  : isOrangeGlow
                    ? "rgba(14, 12, 12, 0.96)"
                    : "rgba(26, 26, 28, 0.92)",
                backdropFilter: "blur(12px)",
                WebkitBackdropFilter: "blur(12px)",
                boxShadow: isLight
                  ? "inset 0 0 0 1px rgba(18, 20, 26, 0.12), 0 10px 24px rgba(18, 20, 26, 0.12)"
                  : "inset 0 0 0 1px rgba(255, 255, 255, 0.16), 0 10px 24px rgba(0, 0, 0, 0.5)",
              }}
              className={`pointer-events-none fixed z-50 flex h-8 items-center rounded-[10px] px-3 text-[12px] whitespace-nowrap ${
                isLight ? "text-[#12141a]" : "text-[#fbfaf8]"
              }`}
            >
              <span>{hoverTip.title}</span>
              {hoverTip.note && (
                <span
                  className={`ml-2 ${
                    isLight ? "text-[#525866]" : "text-[#fbfaf8]/55"
                  }`}
                >
                  {hoverTip.note}
                </span>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 flex bg-black/65 p-3 backdrop-blur-sm md:hidden"
            onClick={onCloseMobile}
          >
            <motion.div
              ref={mobileDrawerRef}
              initial={{ x: -24, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -24, opacity: 0 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="h-full w-[290px] max-w-[85vw]"
            >
              {renderPanelContent(true)}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
