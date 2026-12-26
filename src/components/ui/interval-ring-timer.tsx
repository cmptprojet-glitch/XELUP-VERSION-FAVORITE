"use client";

import React, { useMemo } from "react";
import { type PomodoroMode } from "../../lib/pomodoroStore";
import { type SidebarThemePalette } from "../../types/sidebarTheme";

export function resolveIntervalColors(
  themePalette?: SidebarThemePalette,
  isLight = false,
  focusOverride?: string,
  breakOverride?: string
): { focusHex: string; breakHex: string } {
  const focusHex =
    focusOverride ??
    (themePalette?.id === "monochrome"
      ? isLight
        ? "#18181b"
        : "#f4f4f5"
      : themePalette?.hex ?? "#ff8a4c");

  const breakHex =
    breakOverride ??
    (themePalette?.id === "emerald" ? "#38bdf8" : "#10b981");

  return { focusHex, breakHex };
}

interface IntervalSegment {
  key: string;
  kind: "focus" | "short" | "long";
  roundNumber: number;
  startDeg: number;
  endDeg: number;
  isDone: boolean;
  isCurrent: boolean;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number
): string {
  const clampedEnd = Math.max(startDeg + 0.5, endDeg);
  const start = polarToCartesian(cx, cy, r, clampedEnd);
  const end = polarToCartesian(cx, cy, r, startDeg);
  const largeArc = clampedEnd - startDeg <= 180 ? "0" : "1";
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 0 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

export interface IntervalRingTimerProps {
  mode: PomodoroMode;
  progress: number; // 0..1 remaining fraction (1 = full, 0 = finished)
  currentRound: number;
  totalRounds: number;
  focusMinutes: number;
  breakMinutes: number;
  longBreakMinutes?: number;
  focusColor: string;
  breakColor: string;
  statusLabel?: string;
  timeText?: string;
  digitsNode?: React.ReactNode;
  subtitle?: string;
  size?: number;
  animateJump?: boolean;
  compact?: boolean;
  trackColor?: string;
  tickColor?: string;
  textPrimaryColor?: string;
  textMutedColor?: string;
  showLegend?: boolean;
  className?: string;
  ariaLabel?: string;
}

export const IntervalRingTimer: React.FC<IntervalRingTimerProps> = ({
  mode,
  progress,
  currentRound,
  totalRounds,
  focusMinutes,
  breakMinutes,
  longBreakMinutes = Math.max(15, breakMinutes),
  focusColor,
  breakColor,
  statusLabel,
  timeText,
  digitsNode,
  subtitle,
  size = 264,
  animateJump = false,
  compact = false,
  trackColor = "rgba(255,255,255,0.08)",
  tickColor = "rgba(255,255,255,0.14)",
  textPrimaryColor = "#ffffff",
  textMutedColor = "rgba(255,255,255,0.62)",
  showLegend = !compact,
  className = "",
  ariaLabel,
}) => {
  const safeRounds = Math.max(1, Math.min(12, Math.round(totalRounds || 4)));
  const inCycleRound = ((Math.max(1, currentRound) - 1) % safeRounds) + 1;
  const clampedProg = Math.max(0, Math.min(1, progress));
  const activeColor = mode === "focus" ? focusColor : breakColor;

  const cx = size / 2;
  const cy = size / 2;
  const outerR = size / 2 - (compact ? 4 : 7);
  const outerStroke = compact ? 3.5 : 5;
  const tickOuterR = outerR - (compact ? 6 : 9);
  const mainR = compact ? outerR - 8 : outerR - 22;
  const mainStroke = compact ? 5 : 9.5;
  const mainCirc = 2 * Math.PI * mainR;
  const tickCount = compact ? 36 : 60;

  const segments = useMemo<IntervalSegment[]>(() => {
    const raw: Array<{
      key: string;
      kind: "focus" | "short" | "long";
      roundNumber: number;
      mins: number;
    }> = [];
    for (let r = 1; r <= safeRounds; r += 1) {
      raw.push({
        key: `f-${r}`,
        kind: "focus",
        roundNumber: r,
        mins: Math.max(1, focusMinutes),
      });
      if (r < safeRounds) {
        raw.push({
          key: `s-${r}`,
          kind: "short",
          roundNumber: r,
          mins: Math.max(1, breakMinutes),
        });
      } else {
        raw.push({
          key: `l-${r}`,
          kind: "long",
          roundNumber: r,
          mins: Math.max(1, longBreakMinutes),
        });
      }
    }

    const totalMins = raw.reduce((acc, item) => acc + item.mins, 0);
    const gapDeg = raw.length > 10 ? 3.2 : 4.6;
    const usableDeg = Math.max(60, 360 - gapDeg * raw.length);

    let cursor = 0;
    return raw.map((item) => {
      const span = (item.mins / totalMins) * usableDeg;
      const startDeg = cursor + gapDeg / 2;
      const endDeg = startDeg + Math.max(2, span);
      cursor += span + gapDeg;

      const isCurrent =
        item.roundNumber === inCycleRound &&
        ((mode === "focus" && item.kind === "focus") ||
          (mode === "short" && item.kind === "short") ||
          (mode === "long" && item.kind === "long"));

      const isDone =
        item.roundNumber < inCycleRound ||
        (item.roundNumber === inCycleRound &&
          mode !== "focus" &&
          item.kind === "focus");

      return {
        key: item.key,
        kind: item.kind,
        roundNumber: item.roundNumber,
        startDeg,
        endDeg,
        isDone,
        isCurrent,
      };
    });
  }, [safeRounds, focusMinutes, breakMinutes, longBreakMinutes, inCycleRound, mode]);

  return (
    <div className={`flex flex-col items-center ${className}`}>
      <div
        className="relative w-full"
        role={ariaLabel ? "timer" : undefined}
        aria-label={ariaLabel}
      >
        <svg
          viewBox={`0 0 ${size} ${size}`}
          className="block h-auto w-full"
          aria-hidden="true"
        >
          {/* Outer Interval Ring: distinct color for Focus/Task vs Short/Long Break */}
          {segments.map((seg) => {
            const segColor = seg.kind === "focus" ? focusColor : breakColor;
            const d = describeArc(cx, cy, outerR, seg.startDeg, seg.endDeg);
            const activeSubEnd =
              seg.startDeg + (seg.endDeg - seg.startDeg) * (1 - clampedProg);
            return (
              <g key={seg.key}>
                <path
                  d={d}
                  fill="none"
                  stroke={segColor}
                  strokeWidth={outerStroke}
                  strokeLinecap="round"
                  opacity={seg.isDone ? 0.85 : seg.isCurrent ? 0.28 : 0.2}
                />
                {seg.isCurrent && (
                  <path
                    d={describeArc(cx, cy, outerR, seg.startDeg, activeSubEnd)}
                    fill="none"
                    stroke={segColor}
                    strokeWidth={outerStroke + 0.6}
                    strokeLinecap="round"
                    style={{
                      filter: `drop-shadow(0 0 6px ${segColor}88)`,
                    }}
                  />
                )}
              </g>
            );
          })}

          {/* Inner Dial Ticks */}
          {!compact &&
            Array.from({ length: tickCount }, (_, i) => {
              const rad = ((i / tickCount) * 360 - 90) * (Math.PI / 180);
              const r1 = tickOuterR;
              const r2 = tickOuterR - (i % 5 === 0 ? 6.5 : 3.5);
              const isLit = i / tickCount < clampedProg;
              return (
                <line
                  key={i}
                  x1={cx + r1 * Math.cos(rad)}
                  y1={cy + r1 * Math.sin(rad)}
                  x2={cx + r2 * Math.cos(rad)}
                  y2={cy + r2 * Math.sin(rad)}
                  stroke={isLit ? activeColor : tickColor}
                  strokeOpacity={isLit ? 0.68 : 1}
                  strokeWidth={i % 5 === 0 ? 1.8 : 1.1}
                  strokeLinecap="round"
                  className="transition-colors duration-300"
                />
              );
            })}

          {/* Main Countdown Track */}
          <circle
            cx={cx}
            cy={cy}
            r={mainR}
            fill="none"
            stroke={trackColor}
            strokeWidth={mainStroke}
          />

          {/* Main Active Countdown Ring */}
          <circle
            cx={cx}
            cy={cy}
            r={mainR}
            fill="none"
            stroke={activeColor}
            strokeWidth={mainStroke}
            strokeLinecap="round"
            strokeDasharray={mainCirc}
            strokeDashoffset={mainCirc * (1 - clampedProg)}
            transform={`rotate(-90 ${cx} ${cy})`}
            style={{
              transition: animateJump
                ? "stroke-dashoffset 0.7s cubic-bezier(0.22, 1, 0.36, 1), stroke 0.5s ease"
                : "stroke-dashoffset 0.3s linear, stroke 0.5s ease",
              filter: compact ? undefined : `drop-shadow(0 0 10px ${activeColor}44)`,
            }}
          />
        </svg>

        {!compact && (statusLabel || timeText || digitsNode || subtitle) && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-7 text-center">
            {statusLabel && (
              <span
                className="text-[11px] font-semibold uppercase tracking-[0.14em]"
                style={{ color: activeColor }}
              >
                {statusLabel}
              </span>
            )}
            {(digitsNode || timeText) && (
              <span
                className="mt-1 font-mono text-[44px] font-semibold leading-none tracking-[-0.03em] tabular-nums sm:text-[50px]"
                style={{ color: textPrimaryColor }}
              >
                {digitsNode ?? timeText}
              </span>
            )}
            {subtitle && (
              <span
                className="mt-2 max-w-[165px] truncate text-[11.5px] font-medium"
                style={{ color: textMutedColor }}
              >
                {subtitle}
              </span>
            )}
          </div>
        )}
      </div>

      {showLegend && (
        <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] font-medium tabular-nums">
          <span className="inline-flex items-center gap-1.5" style={{ color: textMutedColor }}>
            <span
              aria-hidden="true"
              className="size-2 rounded-full"
              style={{
                backgroundColor: focusColor,
                boxShadow: `0 0 6px ${focusColor}88`,
              }}
            />
            <span>Focus · {focusMinutes} min</span>
          </span>
          <span className="inline-flex items-center gap-1.5" style={{ color: textMutedColor }}>
            <span
              aria-hidden="true"
              className="size-2 rounded-full"
              style={{
                backgroundColor: breakColor,
                boxShadow: `0 0 6px ${breakColor}88`,
              }}
            />
            <span>Pause · {breakMinutes} min</span>
          </span>
        </div>
      )}
    </div>
  );
};

export default IntervalRingTimer;
