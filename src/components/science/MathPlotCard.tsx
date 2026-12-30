"use client";

import React, { useMemo, useState } from "react";
import { compile } from "mathjs";
import {
  ScienceFullscreenButton,
  ScienceFullscreenPortal,
  useScienceFullscreen,
} from "./ScienceFullscreenButton";

interface PlotFunctionSpec {
  fn: string;
  label?: string;
  color?: string;
}

interface ParsedPlotSpec {
  functions: PlotFunctionSpec[];
  domain: [number, number];
  yDomain?: [number, number];
  title?: string;
  xLabel?: string;
  yLabel?: string;
}

const SERIES_COLORS = ["#38bdf8", "#fb923c", "#34d399", "#c084fc", "#f43f5e"];

function parsePlotCode(raw: string): ParsedPlotSpec | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("{")) {
    try {
      const obj = JSON.parse(trimmed) as {
        fn?: string;
        functions?: Array<PlotFunctionSpec | string>;
        domain?: [number, number];
        x?: [number, number];
        yDomain?: [number, number];
        y?: [number, number];
        title?: string;
        xLabel?: string;
        yLabel?: string;
      };

      const funcs: PlotFunctionSpec[] = [];
      if (typeof obj.fn === "string" && obj.fn.trim()) {
        funcs.push({ fn: obj.fn.trim(), label: `f(x) = ${obj.fn.trim()}` });
      }
      if (Array.isArray(obj.functions)) {
        obj.functions.forEach((f, idx) => {
          if (typeof f === "string" && f.trim()) {
            funcs.push({ fn: f.trim(), label: f.trim() });
          } else if (f && typeof f === "object" && typeof f.fn === "string") {
            funcs.push({
              fn: f.fn.trim(),
              label: f.label || f.fn.trim(),
              color: f.color || SERIES_COLORS[idx % SERIES_COLORS.length],
            });
          }
        });
      }
      if (funcs.length === 0) return null;

      const d = obj.domain || obj.x || [-6, 6];
      const domain: [number, number] =
        Array.isArray(d) && d.length === 2 && Number(d[0]) < Number(d[1])
          ? [Number(d[0]), Number(d[1])]
          : [-6, 6];

      const yd = obj.yDomain || obj.y;
      const yDomain: [number, number] | undefined =
        Array.isArray(yd) && yd.length === 2 && Number(yd[0]) < Number(yd[1])
          ? [Number(yd[0]), Number(yd[1])]
          : undefined;

      return {
        functions: funcs.map((f, idx) => ({
          ...f,
          color: f.color || SERIES_COLORS[idx % SERIES_COLORS.length],
        })),
        domain,
        yDomain,
        title: obj.title,
        xLabel: obj.xLabel,
        yLabel: obj.yLabel,
      };
    } catch {
      return null;
    }
  }

  return {
    functions: [{ fn: trimmed.split("\n")[0], label: trimmed.split("\n")[0], color: SERIES_COLORS[0] }],
    domain: [-6, 6],
  };
}

function formatTick(v: number): string {
  if (Math.abs(v) < 1e-9) return "0";
  if (Math.abs(v) >= 100 || Number.isInteger(v)) return String(Math.round(v * 100) / 100);
  return Number(v.toFixed(2)).toString();
}

export const MathPlotCard = React.memo(function MathPlotCard({
  code,
}: {
  code: string;
}) {
  const spec = useMemo(() => parsePlotCode(code), [code]);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const { isFullscreen, toggleFullscreen, closeFullscreen } = useScienceFullscreen();

  const computed = useMemo(() => {
    if (!spec) return null;

    const samples = 240;
    const [xMin, xMax] = spec.domain;
    const xs: number[] = [];
    for (let i = 0; i <= samples; i++) {
      xs.push(xMin + ((xMax - xMin) * i) / samples);
    }

    const compiled = spec.functions.map((f) => {
      try {
        const normalized = f.fn
          .replace(/^y\s*=\s*/i, "")
          .replace(/^f\(x\)\s*=\s*/i, "")
          .replace(/\bln\(/g, "log(");
        const compiledFn = compile(normalized);
        const ys = xs.map((x) => {
          try {
            const val = compiledFn.evaluate({ x, t: x, pi: Math.PI, e: Math.E });
            return typeof val === "number" && Number.isFinite(val) ? val : null;
          } catch {
            return null;
          }
        });
        return { ...f, ys };
      } catch {
        return { ...f, ys: xs.map(() => null as number | null) };
      }
    });

    const finiteYs = compiled.flatMap((s) =>
      s.ys.filter((v): v is number => v !== null && Math.abs(v) < 1e4)
    );

    if (finiteYs.length === 0) return null;

    let yMin = spec.yDomain ? spec.yDomain[0] : Math.min(...finiteYs);
    let yMax = spec.yDomain ? spec.yDomain[1] : Math.max(...finiteYs);
    if (Math.abs(yMax - yMin) < 1e-6) {
      yMin -= 1;
      yMax += 1;
    } else if (!spec.yDomain) {
      const pad = (yMax - yMin) * 0.12;
      yMin -= pad;
      yMax += pad;
    }

    return { xs, series: compiled, xMin, xMax, yMin, yMax };
  }, [spec]);

  if (!spec || !computed) {
    return (
      <pre className="my-3 overflow-x-auto rounded-2xl border border-white/10 bg-[#0d0d10] p-3.5 text-xs text-white/80">
        <code>{code}</code>
      </pre>
    );
  }

  const W = 520;
  const H = 260;
  const padL = 44;
  const padR = 18;
  const padT = 18;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const mapX = (x: number) =>
    padL + ((x - computed.xMin) / (computed.xMax - computed.xMin)) * plotW;
  const mapY = (y: number) =>
    padT + ((computed.yMax - y) / (computed.yMax - computed.yMin)) * plotH;

  const yJumpLimit = (computed.yMax - computed.yMin) * 0.75;

  const zeroX = mapX(0);
  const zeroY = mapY(0);

  const gridCols = 6;
  const gridRows = 5;

  const renderPlotCard = (fullscreenView: boolean) => (
    <div className="my-3 overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0c0d10] p-4 shadow-[0_12px_32px_-14px_rgba(0,0,0,0.9)]">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-2 pr-8">
        <div className="flex items-center gap-2">
          <span className="rounded-md border border-sky-400/30 bg-sky-400/10 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-sky-300 uppercase">
            Courbe
          </span>
          <span className="text-sm font-medium text-white">
            {spec.title || "Représentation graphique"}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {computed.series.map((s, idx) => (
            <span
              key={idx}
              className="inline-flex items-center gap-1.5 font-mono text-[11px] text-white/80"
            >
              <span
                style={{ backgroundColor: s.color }}
                className="inline-block size-2 rounded-full"
              />
              <span>{s.label || s.fn}</span>
            </span>
          ))}
          {!fullscreenView && (
            <ScienceFullscreenButton isFullscreen={false} onClick={toggleFullscreen} />
          )}
        </div>
      </div>

      <div className="relative overflow-x-auto">
        <svg
          width={W}
          height={H}
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full select-none"
          onMouseLeave={() => setHoverIndex(null)}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const svgX = ((e.clientX - rect.left) / rect.width) * W;
            const rel = Math.max(0, Math.min(1, (svgX - padL) / plotW));
            setHoverIndex(Math.round(rel * (computed.xs.length - 1)));
          }}
        >
          {/* Grid */}
          {Array.from({ length: gridCols + 1 }, (_, i) => {
            const xVal = computed.xMin + ((computed.xMax - computed.xMin) * i) / gridCols;
            const px = mapX(xVal);
            return (
              <g key={`gx-${i}`}>
                <line
                  x1={px}
                  y1={padT}
                  x2={px}
                  y2={H - padB}
                  stroke="rgba(255,255,255,0.07)"
                  strokeWidth="1"
                />
                <text
                  x={px}
                  y={H - padB + 15}
                  textAnchor="middle"
                  fill="rgba(255,255,255,0.45)"
                  fontSize="10"
                  fontFamily="ui-monospace, monospace"
                >
                  {formatTick(xVal)}
                </text>
              </g>
            );
          })}

          {Array.from({ length: gridRows + 1 }, (_, i) => {
            const yVal = computed.yMin + ((computed.yMax - computed.yMin) * i) / gridRows;
            const py = mapY(yVal);
            return (
              <g key={`gy-${i}`}>
                <line
                  x1={padL}
                  y1={py}
                  x2={W - padR}
                  y2={py}
                  stroke="rgba(255,255,255,0.07)"
                  strokeWidth="1"
                />
                <text
                  x={padL - 7}
                  y={py + 3}
                  textAnchor="end"
                  fill="rgba(255,255,255,0.45)"
                  fontSize="10"
                  fontFamily="ui-monospace, monospace"
                >
                  {formatTick(yVal)}
                </text>
              </g>
            );
          })}

          {/* Axes */}
          {zeroX >= padL && zeroX <= W - padR && (
            <line
              x1={zeroX}
              y1={padT}
              x2={zeroX}
              y2={H - padB}
              stroke="rgba(255,255,255,0.28)"
              strokeWidth="1.2"
            />
          )}
          {zeroY >= padT && zeroY <= H - padB && (
            <line
              x1={padL}
              y1={zeroY}
              x2={W - padR}
              y2={zeroY}
              stroke="rgba(255,255,255,0.28)"
              strokeWidth="1.2"
            />
          )}

          {/* Curve Paths */}
          <clipPath id="math-plot-clip">
            <rect x={padL} y={padT} width={plotW} height={plotH} />
          </clipPath>
          <g clipPath="url(#math-plot-clip)">
            {computed.series.map((s, sIdx) => {
              let d = "";
              let prevY: number | null = null;
              for (let i = 0; i < computed.xs.length; i++) {
                const y = s.ys[i];
                if (
                  y === null ||
                  y < computed.yMin - yJumpLimit ||
                  y > computed.yMax + yJumpLimit
                ) {
                  prevY = null;
                  continue;
                }
                const px = mapX(computed.xs[i]);
                const py = mapY(y);
                if (prevY === null || Math.abs(y - prevY) > yJumpLimit) {
                  d += `M ${px.toFixed(1)} ${py.toFixed(1)} `;
                } else {
                  d += `L ${px.toFixed(1)} ${py.toFixed(1)} `;
                }
                prevY = y;
              }
              return (
                <path
                  key={sIdx}
                  d={d}
                  fill="none"
                  stroke={s.color}
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              );
            })}
          </g>

          {/* Hover Crosshair */}
          {hoverIndex !== null && (
            <g>
              <line
                x1={mapX(computed.xs[hoverIndex])}
                y1={padT}
                x2={mapX(computed.xs[hoverIndex])}
                y2={H - padB}
                stroke="rgba(255,255,255,0.25)"
                strokeDasharray="3 3"
              />
              {computed.series.map((s, idx) => {
                const val = s.ys[hoverIndex];
                if (val === null || val < computed.yMin || val > computed.yMax) {
                  return null;
                }
                return (
                  <circle
                    key={idx}
                    cx={mapX(computed.xs[hoverIndex])}
                    cy={mapY(val)}
                    r={4}
                    fill={s.color}
                    stroke="#0c0d10"
                    strokeWidth="1.5"
                  />
                );
              })}
            </g>
          )}
        </svg>

        {hoverIndex !== null && (
          <div className="mt-1.5 flex flex-wrap items-center gap-3 font-mono text-[11px] text-white/70">
            <span>x = {formatTick(computed.xs[hoverIndex])}</span>
            {computed.series.map((s, idx) => {
              const val = s.ys[hoverIndex];
              return (
                <span key={idx} style={{ color: s.color }}>
                  {s.label || `f${idx + 1}`}:{" "}
                  {val !== null ? formatTick(val) : "non défini"}
                </span>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {renderPlotCard(false)}
      <ScienceFullscreenPortal
        open={isFullscreen}
        onClose={closeFullscreen}
        title={spec.title || "Représentation graphique"}
      >
        {renderPlotCard(true)}
      </ScienceFullscreenPortal>
    </>
  );
});
