"use client";

import React, { useEffect, useState } from "react";

const PREV_PCT_KEY = "xelup_last_xp_progress_pct_v1";

/**
 * Tracks the previous XP progress percentage so real increases (e.g. 33% -> 75%)
 * show an animated rising level-up indicator with irregular upward arrows.
 */
export function useProgressClimb(currentPct: number): {
  prevPct: number | null;
  isClimbing: boolean;
} {
  const safe = Math.min(100, Math.max(0, Math.round(currentPct)));
  const [prevPct, setPrevPct] = useState<number | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem(PREV_PCT_KEY);
      if (raw == null) return null;
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed !== safe && parsed < safe) {
        return Math.max(0, Math.min(99, Math.round(parsed)));
      }
      return null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(PREV_PCT_KEY);
      const last = raw != null ? Number(raw) : null;
      if (last !== null && Number.isFinite(last) && safe > last) {
        setPrevPct(Math.max(0, Math.min(99, Math.round(last))));
      }
      if (last !== safe) {
        window.localStorage.setItem(PREV_PCT_KEY, String(safe));
      }
    } catch {
      // ignore storage quota errors
    }
  }, [safe]);

  return {
    prevPct,
    isClimbing: prevPct !== null && safe > prevPct,
  };
}

/**
 * Animated irregular cluster of rising level-up arrows pointing upward.
 */
export function RisingLevelArrows({
  color = "#34d399",
  compact = false,
  className = "",
}: {
  color?: string;
  compact?: boolean;
  className?: string;
}) {
  const arrows = [
    { x: 3, y: 12, scale: 0.72, delay: "0s", dur: "1.45s", opacity: 0.7 },
    { x: 9.5, y: 10, scale: 1.0, delay: "0.35s", dur: "1.25s", opacity: 1 },
    { x: 16.5, y: 13, scale: 0.8, delay: "0.68s", dur: "1.55s", opacity: 0.85 },
    { x: 22.5, y: 11, scale: 0.64, delay: "0.18s", dur: "1.65s", opacity: 0.6 },
  ];
  return (
    <svg
      width={compact ? 22 : 28}
      height={compact ? 18 : 22}
      viewBox="0 0 28 22"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 overflow-visible ${className}`}
    >
      {arrows.map((a, idx) => (
        <g
          key={idx}
          className="xelup-rise-arrow"
          style={
            {
              "--rise-delay": a.delay,
              "--rise-dur": a.dur,
              transformOrigin: `${a.x}px ${a.y}px`,
            } as React.CSSProperties
          }
        >
          <path
            d={`M ${a.x} ${a.y + 4 * a.scale} L ${a.x} ${a.y - 4 * a.scale} M ${a.x - 3 * a.scale} ${a.y - 1 * a.scale} L ${a.x} ${a.y - 4.5 * a.scale} L ${a.x + 3 * a.scale} ${a.y - 1 * a.scale}`}
            stroke={color}
            strokeWidth={idx === 1 ? "2.1" : "1.6"}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={a.opacity}
          />
        </g>
      ))}
    </svg>
  );
}

export function LevelUpTrendBadge({
  currentPct,
  accentColor = "#34d399",
  compact = false,
  className = "",
}: {
  currentPct: number;
  accentColor?: string;
  compact?: boolean;
  className?: string;
}) {
  const safe = Math.min(100, Math.max(0, Math.round(currentPct)));
  const { prevPct, isClimbing } = useProgressClimb(safe);

  return (
    <span
      className={`inline-flex items-center gap-1 font-mono tabular-nums ${
        compact ? "text-[10.5px]" : "text-[11.5px]"
      } font-semibold ${className}`}
      style={{ color: isClimbing ? "#34d399" : undefined }}
      title={
        isClimbing
          ? `Progression en hausse : ${prevPct} % → ${safe} %`
          : `Progression actuelle : ${safe} %`
      }
    >
      {isClimbing && prevPct !== null && (
        <span className="opacity-65 line-through decoration-emerald-400/50">
          {prevPct}%
        </span>
      )}
      {isClimbing && <span className="text-emerald-400">→</span>}
      <span>{safe}%</span>
      <RisingLevelArrows
        color={isClimbing ? "#34d399" : accentColor}
        compact={compact}
      />
    </span>
  );
}
