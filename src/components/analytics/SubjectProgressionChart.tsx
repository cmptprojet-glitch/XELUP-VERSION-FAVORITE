"use client";

import React, { useId, useMemo, useState } from "react";
import { motion } from "motion/react";
import { ArrowRight } from "lucide-react";
import {
  type SubjectProgressionPoint,
  type SubjectProgressionSeries,
} from "../../lib/studyAnalytics";
import { InfoDot } from "./AnalyticsPrimitives";

type ProgressionMetricId = "overall" | "tasksAndCourses" | "flashcardsAndRetention";

const METRIC_OPTIONS: Array<{ id: ProgressionMetricId; label: string }> = [
  { id: "overall", label: "Global" },
  { id: "tasksAndCourses", label: "Tâches & Cours" },
  { id: "flashcardsAndRetention", label: "Flashcards" },
];

function getPointValue(
  pt: SubjectProgressionPoint | undefined,
  metric: ProgressionMetricId
): number {
  if (!pt) return 0;
  return pt[metric] ?? 0;
}

function getSeriesHeadlineValue(
  s: SubjectProgressionSeries,
  metric: ProgressionMetricId
): number {
  if (metric === "tasksAndCourses") return s.currentTasksAndCourses;
  if (metric === "flashcardsAndRetention") return s.currentFlashcards;
  return s.currentOverall;
}

export const SubjectProgressionChart: React.FC<{
  series: SubjectProgressionSeries[];
  labels: Array<{ label: string; shortLabel: string }>;
  onNavigateSubjects?: () => void;
  onNavigateFlashcards?: () => void;
}> = ({ series, labels, onNavigateSubjects, onNavigateFlashcards }) => {
  const uid = useId().replace(/:/g, "");
  const [metric, setMetric] = useState<ProgressionMetricId>("overall");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [hoveredIdx, setHoveredIdx] = useState<number>(
    Math.max(0, labels.length - 1)
  );
  const [focusedSubjectId, setFocusedSubjectId] = useState<string | null>(null);

  const activeSeries = useMemo(() => {
    if (selectedIds.length === 0) return series;
    const picked = series.filter((s) => selectedIds.includes(s.id));
    return picked.length > 0 ? picked : series;
  }, [series, selectedIds]);

  const bucketCount = Math.max(2, labels.length);
  const clampedIdx = Math.min(Math.max(0, hoveredIdx), bucketCount - 1);

  const W = 760;
  const H = 224;
  const PAD_L = 34;
  const PAD_R = 18;
  const PAD_TOP = 16;
  const PAD_BOT = 16;
  const usableW = W - PAD_L - PAD_R;
  const usableH = H - PAD_TOP - PAD_BOT;

  const coordOf = (val: number, idx: number): [number, number] => {
    const x = PAD_L + (idx / Math.max(1, bucketCount - 1)) * usableW;
    const clampedVal = Math.max(0, Math.min(100, val));
    const y = PAD_TOP + usableH * (1 - clampedVal / 100);
    return [x, y];
  };

  const buildSmoothPath = (pts: Array<[number, number]>) => {
    if (pts.length === 0) return "";
    let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[i + 1];
      const cx = ((x0 + x1) / 2).toFixed(1);
      d += ` C ${cx} ${y0.toFixed(1)}, ${cx} ${y1.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`;
    }
    return d;
  };

  const toggleSubject = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((item) => item !== id);
      }
      return [...prev, id];
    });
  };

  const primarySpotlight =
    activeSeries.find((s) => s.id === focusedSubjectId) ??
    activeSeries[0] ??
    series[0];

  const activeBucketLabel =
    labels[clampedIdx]?.label ?? labels[labels.length - 1]?.label ?? "Aujourd'hui";

  const [crosshairX] = coordOf(0, clampedIdx);

  if (series.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
        <p className="text-[14px] font-semibold text-[var(--an-text)]">
          Aucune matière configurée
        </p>
        <p className="an-faint max-w-md text-[12px]">
          Ajoutez vos matières et chapitres pour suivre leur progression interactive jour après jour.
        </p>
        {onNavigateSubjects && (
          <button
            type="button"
            onClick={onNavigateSubjects}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--an-line-2)] px-3 py-1.5 text-xs font-semibold text-[var(--an-text)] hover:bg-[var(--an-glass-2)]"
          >
            <span>Gérer mes matières</span>
            <ArrowRight size={13} aria-hidden="true" />
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-3.5 overflow-hidden">
      {/* Header Row */}
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-1.5 text-[15px] font-semibold text-[var(--an-text)]">
            <span>Progression interactive par matière</span>
            <InfoDot text="Cliquez sur les matières pour comparer leurs courbes, changez d'indicateur ou survolez la chronologie." />
          </h2>
          <p className="an-faint mt-0.5 text-[12px]">
            Comparez l&apos;évolution de chaque discipline sur la période sélectionnée
          </p>
        </div>

        {/* Metric Switcher */}
        <div
          role="group"
          aria-label="Indicateur de progression par matière"
          className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--an-line)] bg-[var(--an-glass-2)] p-1"
        >
          {METRIC_OPTIONS.map((opt) => {
            const active = metric === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMetric(opt.id)}
                className={`cursor-pointer whitespace-nowrap rounded-lg px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                  active
                    ? "bg-[var(--an-pill)] text-[var(--an-on-pill)] shadow-sm"
                    : "an-muted hover:text-[var(--an-text)]"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Interactive Subject Filter Bar */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            setSelectedIds([]);
            setFocusedSubjectId(null);
          }}
          className={`cursor-pointer whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
            selectedIds.length === 0
              ? "border-[var(--an-primary)] bg-[var(--an-primary-soft)] text-[var(--an-text)]"
              : "border-[var(--an-line)] bg-[var(--an-glass-2)] an-muted hover:text-[var(--an-text)]"
          }`}
        >
          Toutes ({series.length})
        </button>

        {series.map((sub) => {
          const isIncluded =
            selectedIds.length === 0 || selectedIds.includes(sub.id);
          const isExplicit = selectedIds.includes(sub.id);
          const score = getSeriesHeadlineValue(sub, metric);
          return (
            <button
              key={sub.id}
              type="button"
              onClick={() => toggleSubject(sub.id)}
              onMouseEnter={() => setFocusedSubjectId(sub.id)}
              onMouseLeave={() => setFocusedSubjectId(null)}
              className={`inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11.5px] font-medium transition-all ${
                isExplicit
                  ? "border-[var(--an-line-2)] bg-[var(--an-glass-3)] text-[var(--an-text)]"
                  : isIncluded
                    ? "border-[var(--an-line)] bg-[var(--an-glass-2)] text-[var(--an-text)] hover:border-[var(--an-line-2)]"
                    : "border-[var(--an-line)] bg-transparent an-faint opacity-50 hover:opacity-85"
              }`}
            >
              <span
                className="size-2 shrink-0 rounded-full"
                style={{ backgroundColor: sub.colorHex }}
                aria-hidden="true"
              />
              <span className="max-w-[130px] truncate">{sub.name}</span>
              <span className="an-faint font-mono text-[10.5px] tabular-nums">
                {score}%
              </span>
            </button>
          );
        })}
      </div>

      {/* Main Interactive SVG Chart */}
      <div className="relative w-full">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="block h-[224px] w-full overflow-visible"
          role="img"
          aria-label="Graphique interactif de progression par matière"
        >
          <defs>
            {activeSeries.map((sub) => (
              <linearGradient
                key={sub.id}
                id={`${uid}-grad-${sub.id}`}
                x1="0"
                x2="0"
                y1="0"
                y2="1"
              >
                <stop offset="0%" stopColor={sub.colorHex} stopOpacity={0.22} />
                <stop offset="100%" stopColor={sub.colorHex} stopOpacity={0} />
              </linearGradient>
            ))}
          </defs>

          {/* Horizontal Y gridlines (0, 25, 50, 75, 100%) */}
          {[0, 25, 50, 75, 100].map((pct) => {
            const y = PAD_TOP + usableH * (1 - pct / 100);
            return (
              <g key={pct}>
                <line
                  x1={PAD_L}
                  x2={W - PAD_R}
                  y1={y}
                  y2={y}
                  stroke="var(--an-line)"
                  strokeDasharray={pct === 0 ? undefined : "3 4"}
                />
                <text
                  x={PAD_L - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-[var(--an-faint)] font-mono text-[10px]"
                >
                  {pct}%
                </text>
              </g>
            );
          })}

          {/* Crosshair guide */}
          <line
            x1={crosshairX}
            x2={crosshairX}
            y1={PAD_TOP}
            y2={H - PAD_BOT}
            stroke="var(--an-line-2)"
            strokeDasharray="3 3"
          />

          {/* Area fill when single subject or hovered focus */}
          {primarySpotlight && (activeSeries.length === 1 || focusedSubjectId) && (() => {
            const coords = primarySpotlight.points.map((pt, idx) =>
              coordOf(getPointValue(pt, metric), idx)
            );
            if (coords.length < 2) return null;
            const path = buildSmoothPath(coords);
            const first = coords[0];
            const last = coords[coords.length - 1];
            const area = `${path} L ${last[0].toFixed(1)} ${H - PAD_BOT} L ${first[0].toFixed(1)} ${H - PAD_BOT} Z`;
            return (
              <path
                d={area}
                fill={`url(#${uid}-grad-${primarySpotlight.id})`}
              />
            );
          })()}

          {/* Subject Lines & Active Nodes */}
          {activeSeries.map((sub, sIdx) => {
            const coords = sub.points.map((pt, idx) =>
              coordOf(getPointValue(pt, metric), idx)
            );
            const lineD = buildSmoothPath(coords);
            const isDimmed =
              focusedSubjectId !== null && focusedSubjectId !== sub.id;
            const isSpotlight =
              focusedSubjectId === sub.id || activeSeries.length === 1;
            const [ax, ay] = coords[clampedIdx] ?? [PAD_L, H - PAD_BOT];

            return (
              <g
                key={`${sub.id}-${metric}`}
                style={{
                  opacity: isDimmed ? 0.25 : 1,
                  transition: "opacity 180ms ease",
                }}
              >
                <motion.path
                  d={lineD}
                  fill="none"
                  stroke={sub.colorHex}
                  strokeWidth={isSpotlight ? 3 : 2.15}
                  strokeLinecap="round"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.75, delay: sIdx * 0.04 }}
                />
                <circle
                  cx={ax}
                  cy={ay}
                  r={isSpotlight ? 5.5 : 4}
                  fill="var(--an-surface)"
                  stroke={sub.colorHex}
                  strokeWidth={2.5}
                />
              </g>
            );
          })}

          {/* Hover Scrub Columns */}
          {Array.from({ length: bucketCount }, (_, idx) => {
            const colW = usableW / Math.max(1, bucketCount - 1);
            const xCenter = coordOf(0, idx)[0];
            const startX = idx === 0 ? PAD_L : xCenter - colW / 2;
            const width =
              idx === 0 || idx === bucketCount - 1 ? colW / 2 + 12 : colW;
            return (
              <rect
                key={idx}
                x={Math.max(0, startX)}
                y={0}
                width={width}
                height={H}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(idx)}
                onClick={() => setHoveredIdx(idx)}
              />
            );
          })}
        </svg>

        {/* X Axis Buttons */}
        <div className="mt-1 flex items-center justify-between pl-[34px] pr-[18px]">
          {labels.map((lbl, idx) => (
            <button
              key={`${lbl.shortLabel}-${idx}`}
              type="button"
              onClick={() => setHoveredIdx(idx)}
              className={`cursor-pointer text-[11px] transition-colors ${
                idx === clampedIdx
                  ? "font-semibold text-[var(--an-text)]"
                  : "an-faint hover:text-[var(--an-text)]"
              }`}
            >
              {lbl.shortLabel}
            </button>
          ))}
        </div>
      </div>

      {/* Live Point Readout Strip */}
      <div className="flex flex-col gap-2.5 rounded-xl border border-[var(--an-line)] bg-[var(--an-glass-2)] px-3.5 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
          <span className="font-semibold text-[var(--an-text)]">
            Détail · {activeBucketLabel}
          </span>
          <div className="flex flex-wrap items-center gap-3">
            {onNavigateSubjects && (
              <button
                type="button"
                onClick={onNavigateSubjects}
                className="inline-flex cursor-pointer items-center gap-1 text-[11.5px] font-medium text-[var(--an-primary-text)] hover:underline"
              >
                <span>Matières</span>
                <ArrowRight size={12} aria-hidden="true" />
              </button>
            )}
            {onNavigateFlashcards && (
              <button
                type="button"
                onClick={onNavigateFlashcards}
                className="inline-flex cursor-pointer items-center gap-1 text-[11.5px] font-medium text-[var(--an-primary-text)] hover:underline"
              >
                <span>Flashcards</span>
                <ArrowRight size={12} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {activeSeries.map((sub) => {
            const pt = sub.points[clampedIdx] ?? sub.points[sub.points.length - 1];
            const val = getPointValue(pt, metric);
            return (
              <button
                key={sub.id}
                type="button"
                onMouseEnter={() => setFocusedSubjectId(sub.id)}
                onMouseLeave={() => setFocusedSubjectId(null)}
                onClick={() => toggleSubject(sub.id)}
                className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-[var(--an-line)] bg-[var(--an-surface)] px-2.5 py-1.5 text-left transition-colors hover:border-[var(--an-line-2)]"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: sub.colorHex }}
                    aria-hidden="true"
                  />
                  <span className="truncate text-[11.5px] font-medium text-[var(--an-text)]">
                    {sub.name}
                  </span>
                </div>
                <span className="shrink-0 font-mono text-[11.5px] font-semibold text-[var(--an-text)] tabular-nums">
                  {val}%
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
