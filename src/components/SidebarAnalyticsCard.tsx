"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { type SidebarThemePalette } from "../types/sidebarTheme";
import { type ColorThemeMode } from "../types/themeMode";
import { getDivisionForXp } from "../lib/progressionStore";
import { LevelUpTrendBadge } from "./ui/LevelUpTrendBadge";

interface SidebarXpCardProps {
  isRail: boolean;
  isActive?: boolean;
  xp: number;
  level: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  xpProgressPercent: number;
  divisionName?: string;
  divisionHex?: string;
  themePalette: SidebarThemePalette;
  themeMode?: ColorThemeMode;
  onClick?: () => void;
  onHoverTip: (
    e: React.MouseEvent<HTMLElement>,
    title: string,
    note: string
  ) => void;
  onLeaveTip: () => void;
  transitionProps?: {
    duration: number;
    delay?: number;
    ease?: readonly [number, number, number, number];
  };
}

function ProgressRing({
  progress,
  color,
  trackColor,
  pulsing = false,
  children,
}: {
  progress: number;
  color: string;
  trackColor: string;
  pulsing?: boolean;
  children?: React.ReactNode;
}) {
  const clamped = Math.max(0.06, Math.min(1, progress));
  const circumference = 100.5;
  const dash = (circumference * clamped).toFixed(1);

  return (
    <motion.div
      animate={pulsing ? { scale: [1, 1.09, 1] } : { scale: 1 }}
      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
      className="relative flex size-10 shrink-0 items-center justify-center rounded-full"
      style={
        pulsing
          ? {
              boxShadow: `0 0 18px ${color}88`,
            }
          : undefined
      }
    >
      <svg className="size-10" viewBox="0 0 40 40">
        <circle
          cx="20"
          cy="20"
          r="16"
          fill="none"
          stroke={trackColor}
          strokeWidth="3"
        />
        <motion.circle
          cx="20"
          cy="20"
          r="16"
          fill="none"
          stroke={color}
          strokeWidth="3"
          strokeLinecap="round"
          transform="rotate(-90 20 20)"
          initial={false}
          animate={{ strokeDasharray: `${dash} ${circumference}` }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        {children}
      </div>
    </motion.div>
  );
}

function XpGlyph({ color }: { color: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      width={17}
      height={17}
      className="shrink-0"
      style={{ stroke: color }}
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M10 3l2.1 4.3 4.7.7-3.4 3.3.8 4.7L10 13.8 5.8 16l.8-4.7L3.2 8l4.7-.7L10 3z" />
    </svg>
  );
}

export const SidebarAnalyticsCard: React.FC<SidebarXpCardProps> = ({
  isRail,
  isActive = false,
  xp,
  level,
  xpIntoLevel,
  xpForNextLevel,
  xpProgressPercent,
  divisionName,
  divisionHex,
  themePalette,
  themeMode = "dark",
  onClick,
  onHoverTip,
  onLeaveTip,
  transitionProps,
}) => {
  const isLight = themeMode === "light";
  const isOrangeGlow = themePalette.isGlowAnimated;

  const computedDivision = getDivisionForXp(xp);
  const currentDivisionName = divisionName ?? computedDivision.name;
  const currentDivisionHex = divisionHex ?? computedDivision.hex;

  const prevXpRef = useRef(xp);
  const [xpGain, setXpGain] = useState<{ id: number; delta: number } | null>(
    null
  );

  useEffect(() => {
    const prev = prevXpRef.current;
    if (xp > prev) {
      const delta = Math.round(xp - prev);
      const id = Date.now();
      setXpGain({ id, delta });
      const timer = window.setTimeout(() => {
        setXpGain((curr) => (curr && curr.id === id ? null : curr));
      }, 1800);
      prevXpRef.current = xp;
      return () => window.clearTimeout(timer);
    }
    prevXpRef.current = xp;
  }, [xp]);

  const isGaining = xpGain !== null;

  const ringColor = isLight
    ? themePalette.id === "monochrome"
      ? "#12141a"
      : themePalette.hex
    : isOrangeGlow
      ? "#ffd696"
      : themePalette.hex;
  const trackColor = isLight
    ? "rgba(18, 20, 26, 0.1)"
    : "rgba(255, 255, 255, 0.12)";
  const barBackground = isOrangeGlow
    ? "linear-gradient(90deg, #ffd696, #ff8a4c)"
    : isLight && themePalette.id === "monochrome"
      ? "#12141a"
      : themePalette.hex;
  const barGlow = isGaining
    ? `0 0 14px ${ringColor}aa`
    : isOrangeGlow
      ? isLight
        ? "0 0 8px rgba(255, 138, 76, 0.3)"
        : "0 0 12px rgba(255, 138, 76, 0.55)"
      : "none";
  const glyphColor = isLight
    ? "rgba(18, 20, 26, 0.78)"
    : isOrangeGlow
      ? "rgba(251, 250, 248, 0.82)"
      : "rgba(236, 236, 238, 0.72)";

  if (isRail) {
    return (
      <div className="relative flex flex-col items-center gap-2 py-1">
        <AnimatePresence>
          {xpGain && (
            <motion.span
              key={xpGain.id}
              initial={{ opacity: 0, y: 6, scale: 0.88 }}
              animate={{ opacity: 1, y: -14, scale: 1 }}
              exit={{ opacity: 0, y: -26, scale: 0.92 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none absolute -top-2 z-20 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold whitespace-nowrap shadow-md"
              style={{
                backgroundColor: ringColor,
                color: isLight && themePalette.id === "monochrome" ? "#ffffff" : "#0b0b0e",
              }}
            >
              +{xpGain.delta} XP
            </motion.span>
          )}
        </AnimatePresence>

        <button
          type="button"
          onClick={onClick}
          onMouseEnter={(e) =>
            onHoverTip(
              e,
              `Niveau ${level} · ${currentDivisionName}`,
              `${xpIntoLevel}/${xpForNextLevel} XP · ${xpProgressPercent}%`
            )
          }
          onMouseLeave={onLeaveTip}
          aria-label={`Niveau ${level} (${currentDivisionName}) : ${xpIntoLevel} sur ${xpForNextLevel} XP`}
          className={`cursor-pointer rounded-full transition-transform hover:scale-105 ${
            isActive ? "ring-2 ring-offset-2 ring-offset-transparent" : ""
          }`}
        >
          <ProgressRing
            progress={xpProgressPercent / 100}
            color={ringColor}
            trackColor={trackColor}
            pulsing={isGaining}
          >
            <XpGlyph color={glyphColor} />
          </ProgressRing>
        </button>

        <span
          className="inline-flex max-w-[48px] items-center justify-center truncate rounded-full border px-1.5 py-0.5 text-[8.5px] font-bold tracking-[0.02em]"
          style={{
            borderColor: `${currentDivisionHex}55`,
            backgroundColor: `${currentDivisionHex}${isLight ? "18" : "22"}`,
            color: currentDivisionHex,
          }}
        >
          {currentDivisionName.slice(0, 3).toUpperCase()}
        </span>
      </div>
    );
  }

  return (
    <motion.div
      initial={isOrangeGlow ? { opacity: 0, filter: "blur(5px)" } : false}
      animate={{ opacity: 1, filter: "blur(0px)" }}
      transition={transitionProps}
      className="relative"
    >
      <div
        className={`mb-2 flex items-center justify-between px-2 text-[12px] ${
          isLight ? "text-[#525866]" : "text-[#fbfaf8]/55"
        }`}
      >
        <span>
          Niveau ·{" "}
          <b className={isLight ? "font-medium text-[#12141a]" : "font-medium text-[#fbfaf8]"}>
            XP
          </b>
        </span>
        <div className="relative flex items-center gap-1.5">
          <AnimatePresence>
            {xpGain && (
              <motion.span
                key={xpGain.id}
                initial={{ opacity: 0, y: 4, scale: 0.85 }}
                animate={{ opacity: 1, y: -1, scale: 1 }}
                exit={{ opacity: 0, y: -12, scale: 0.9 }}
                transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                className="pointer-events-none rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums shadow-sm"
                style={{
                  backgroundColor: ringColor,
                  color:
                    isLight && themePalette.id === "monochrome"
                      ? "#ffffff"
                      : "#0b0b0e",
                }}
              >
                +{xpGain.delta}
              </motion.span>
            )}
          </AnimatePresence>
          <span className="font-mono tabular-nums">{xp} XP</span>
        </div>
      </div>

      <motion.button
        type="button"
        onClick={onClick}
        animate={
          isGaining
            ? { scale: [1, 1.015, 1] }
            : { scale: 1 }
        }
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="w-full cursor-pointer space-y-3 rounded-[18px] p-3 text-left transition-opacity hover:opacity-95"
        style={{
          backgroundColor: isLight
            ? isActive
              ? "rgba(18, 20, 26, 0.08)"
              : "rgba(18, 20, 26, 0.04)"
            : isOrangeGlow
              ? isActive
                ? "rgba(255, 255, 255, 0.13)"
                : "rgba(255, 255, 255, 0.07)"
              : isActive
                ? "rgba(255, 255, 255, 0.1)"
                : "rgba(255, 255, 255, 0.04)",
          boxShadow: isGaining
            ? `inset 0 0 0 1px ${ringColor}, 0 0 18px ${ringColor}33`
            : isActive
              ? `inset 0 0 0 1px ${ringColor}`
              : isLight
                ? "inset 0 0 0 1px rgba(18, 20, 26, 0.08)"
                : isOrangeGlow
                  ? "inset 0 0 0 1px rgba(255, 255, 255, 0.1)"
                  : "inset 0 0 0 1px rgba(255, 255, 255, 0.07)",
        }}
      >
        <div>
          <div className="flex items-center justify-between gap-2 text-[12px]">
            <div className="flex min-w-0 items-center gap-1.5">
              <span
                className={`font-semibold ${
                  isLight ? "text-[#12141a]" : "text-[#fbfaf8]"
                }`}
              >
                Niveau {level}
              </span>
              <span
                className="inline-flex shrink-0 items-center gap-1 rounded-full border px-1.5 py-0.5 text-[9.5px] font-bold tracking-[0.02em]"
                style={{
                  borderColor: `${currentDivisionHex}55`,
                  backgroundColor: `${currentDivisionHex}${
                    isLight ? "18" : "22"
                  }`,
                  color: currentDivisionHex,
                }}
              >
                <span
                  className="size-1.5 rounded-full"
                  style={{ backgroundColor: currentDivisionHex }}
                />
                {currentDivisionName}
              </span>
            </div>
            <span
              className={`shrink-0 font-mono text-[11px] tabular-nums ${
                isLight ? "text-[#525866]" : "text-[#fbfaf8]/60"
              }`}
            >
              {xpIntoLevel} / {xpForNextLevel} XP
            </span>
          </div>
          <div
            className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full"
            style={{ backgroundColor: trackColor }}
          >
            <motion.div
              className="h-full rounded-full"
              initial={false}
              animate={{ width: `${Math.max(4, xpProgressPercent)}%` }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              style={{
                background: barBackground,
                boxShadow: barGlow,
              }}
            />
          </div>
        </div>

        <div className="flex items-center gap-3">
          <ProgressRing
            progress={xpProgressPercent / 100}
            color={ringColor}
            trackColor={trackColor}
            pulsing={isGaining}
          >
            <XpGlyph color={glyphColor} />
          </ProgressRing>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span
                className={`truncate text-[13px] font-semibold ${
                  isLight ? "text-[#12141a]" : "text-[#fbfaf8]"
                }`}
              >
                Progression
              </span>
              <LevelUpTrendBadge
                currentPct={xpProgressPercent}
                accentColor={currentDivisionHex}
                compact
              />
            </div>
            <div
              className={`mt-0.5 flex items-center justify-between text-[11px] ${
                isLight ? "text-[#525866]" : "text-[#fbfaf8]/55"
              }`}
            >
              <span>Prochain palier</span>
              <span>Niv. {level + 1}</span>
            </div>
          </div>
        </div>
      </motion.button>
    </motion.div>
  );
};
