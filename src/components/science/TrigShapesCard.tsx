"use client";

import React, { useMemo, useState } from "react";

type ShapeMode = "unit-circle" | "circle" | "triangle" | "right-triangle" | "square" | "rectangle";

interface TrigAngleMeta {
  deg: number;
  rad: string;
  cos: string;
  sin: string;
}

const REMARKABLE_ANGLES: TrigAngleMeta[] = [
  { deg: 0, rad: "0", cos: "1", sin: "0" },
  { deg: 30, rad: "π/6", cos: "√3/2", sin: "1/2" },
  { deg: 45, rad: "π/4", cos: "√2/2", sin: "√2/2" },
  { deg: 60, rad: "π/3", cos: "1/2", sin: "√3/2" },
  { deg: 90, rad: "π/2", cos: "0", sin: "1" },
  { deg: 120, rad: "2π/3", cos: "−1/2", sin: "√3/2" },
  { deg: 135, rad: "3π/4", cos: "−√2/2", sin: "√2/2" },
  { deg: 150, rad: "5π/6", cos: "−√3/2", sin: "1/2" },
  { deg: 180, rad: "π", cos: "−1", sin: "0" },
  { deg: 210, rad: "7π/6", cos: "−√3/2", sin: "−1/2" },
  { deg: 225, rad: "5π/4", cos: "−√2/2", sin: "−√2/2" },
  { deg: 240, rad: "4π/3", cos: "−1/2", sin: "−√3/2" },
  { deg: 270, rad: "3π/2", cos: "0", sin: "−1" },
  { deg: 300, rad: "5π/3", cos: "1/2", sin: "−√3/2" },
  { deg: 315, rad: "7π/4", cos: "√2/2", sin: "−√2/2" },
  { deg: 330, rad: "11π/6", cos: "√3/2", sin: "−1/2" },
];

interface TrigShapeSpec {
  mode: ShapeMode;
  title?: string;
  angleDeg?: number;
  angleLabel?: string;
  radiusLabel?: string;
  showAxes?: boolean;
  showDiagonals?: boolean;
  showAllAngles?: boolean;
  labels?: string[];
  widthLabel?: string;
  heightLabel?: string;
  caption?: string;
}

function detectMode(raw: string): ShapeMode {
  const low = raw.toLowerCase();
  if (low.includes("rectangle")) return "rectangle";
  if (low.includes("square") || low.includes("carré") || low.includes("carre")) return "square";
  if (low.includes("right-triangle") || low.includes("triangle rectangle") || low.includes("pythagor")) return "right-triangle";
  if (low.includes("triangle")) return "triangle";
  if (low.includes("trigo") || low.includes("unit-circle") || low.includes("pi/") || low.includes("π") || low.includes("cos") || low.includes("sin")) {
    return "unit-circle";
  }
  if (low.includes("circle") || low.includes("cercle")) return "circle";
  return "unit-circle";
}

function parseTrigShapeSpec(raw: string): TrigShapeSpec {
  const trimmed = raw.trim();
  if (trimmed.startsWith("{")) {
    try {
      const obj = JSON.parse(trimmed.replace(/,\s*([}\]])/g, "$1")) as Partial<TrigShapeSpec> & { shape?: string; preset?: string };
      const hint = obj.mode || obj.shape || obj.preset || "";
      return {
        ...obj,
        mode: hint ? detectMode(hint) : detectMode(trimmed),
      };
    } catch {
      // fallback
    }
  }
  return { mode: detectMode(trimmed), title: trimmed || undefined };
}

export const TrigShapesCard = React.memo(function TrigShapesCard({
  code,
}: {
  code: string;
}) {
  const spec = useMemo(() => parseTrigShapeSpec(code), [code]);
  const [selectedDeg, setSelectedDeg] = useState<number>(spec.angleDeg ?? 30);
  const [showAllRemarkable, setShowAllRemarkable] = useState<boolean>(spec.showAllAngles !== false);
  const [showAxes, setShowAxes] = useState<boolean>(spec.showAxes !== false);

  const activeMeta = useMemo(() => {
    const exact = REMARKABLE_ANGLES.find((a) => a.deg === selectedDeg);
    if (exact) return exact;
    const rad = (selectedDeg * Math.PI) / 180;
    return {
      deg: selectedDeg,
      rad: `${((selectedDeg / 180)).toFixed(2)}π`,
      cos: Math.cos(rad).toFixed(3),
      sin: Math.sin(rad).toFixed(3),
    };
  }, [selectedDeg]);

  const titleByMode: Record<ShapeMode, { badge: string; fallback: string }> = {
    "unit-circle": { badge: "Trigonométrie · Cercle unité", fallback: "Cercle trigonométrique" },
    circle: { badge: "Géométrie · Cercle annoté", fallback: "Cercle, rayon & angle au centre" },
    triangle: { badge: "Géométrie · Triangle", fallback: "Triangle avec angles annotés" },
    "right-triangle": { badge: "Géométrie · Triangle rectangle", fallback: "Triangle rectangle & trigonométrie" },
    square: { badge: "Géométrie · Carré", fallback: "Carré (diagonale a√2 & angles droits)" },
    rectangle: { badge: "Géométrie · Rectangle", fallback: "Rectangle annoté & diagonale" },
  };
  const meta = titleByMode[spec.mode];

  return (
    <div className="my-3 overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0c0d10] p-4 shadow-[0_12px_32px_-14px_rgba(0,0,0,0.9)]">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-2">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-[11px] font-medium text-purple-300">{meta.badge}</span>
          <span aria-hidden="true" className="text-white/30">·</span>
          <span className="font-semibold text-white">{spec.title || meta.fallback}</span>
        </div>
        <button
          type="button"
          onClick={() => setShowAxes((v) => !v)}
          className={`cursor-pointer rounded-md border px-2 py-0.5 text-[10.5px] font-medium transition-colors ${
            showAxes
              ? "border-purple-400/50 bg-purple-400/15 text-purple-200"
              : "border-white/10 bg-white/[0.03] text-white/60 hover:text-white"
          }`}
        >
          Axes O, x, y
        </button>
      </div>

      {/* UNIT CIRCLE & CIRCLE */}
      {(spec.mode === "unit-circle" || spec.mode === "circle") && (() => {
        const cx = 260, cy = 165, r = 112;
        const rad = (selectedDeg * Math.PI) / 180;
        const px = cx + r * Math.cos(rad);
        const py = cy - r * Math.sin(rad);
        const arcR = 32;
        const ax = cx + arcR * Math.cos(rad);
        const ay = cy - arcR * Math.sin(rad);
        const largeArc = selectedDeg > 180 ? 1 : 0;

        return (
          <>
            <svg width="520" height="330" viewBox="0 0 520 330" className="h-auto w-full rounded-xl border border-white/[0.06] bg-[#08090c]">
              <defs>
                <marker id="trig-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="rgba(255,255,255,0.65)" />
                </marker>
              </defs>
              {/* Axes O, x, y */}
              {showAxes && (
                <g>
                  <line x1={cx - r - 52} y1={cy} x2={cx + r + 52} y2={cy} stroke="rgba(255,255,255,0.4)" strokeWidth="1.4" markerEnd="url(#trig-arrow)" />
                  <line x1={cx} y1={cy + r + 38} x2={cx} y2={cy - r - 38} stroke="rgba(255,255,255,0.4)" strokeWidth="1.4" markerEnd="url(#trig-arrow)" />
                  <text x={cx + r + 58} y={cy + 4} fill="#cbd5e1" fontSize="11.5" fontWeight="600">x (cos)</text>
                  <text x={cx + 8} y={cy - r - 30} fill="#cbd5e1" fontSize="11.5" fontWeight="600">y (sin)</text>
                  <text x={cx - 14} y={cy + 16} fill="#e4e4e7" fontSize="12" fontWeight="700">O</text>
                </g>
              )}

              {/* Unit circle */}
              <circle cx={cx} cy={cy} r={r} fill="rgba(168,85,247,0.06)" stroke="#c084fc" strokeWidth="2.2" />

              {/* Remarkable angle ticks & labels */}
              {spec.mode === "unit-circle" && showAllRemarkable && REMARKABLE_ANGLES.map((ang) => {
                const aRad = (ang.deg * Math.PI) / 180;
                const tx = cx + r * Math.cos(aRad);
                const ty = cy - r * Math.sin(aRad);
                const lx = cx + (r + 22) * Math.cos(aRad);
                const ly = cy - (r + 22) * Math.sin(aRad);
                const active = ang.deg === selectedDeg;
                return (
                  <g
                    key={ang.deg}
                    className="cursor-pointer"
                    onClick={() => setSelectedDeg(ang.deg)}
                  >
                    <circle cx={tx} cy={ty} r={active ? 5 : 2.8} fill={active ? "#fbbf24" : "rgba(255,255,255,0.55)"} />
                    <text
                      x={lx}
                      y={ly + 4}
                      textAnchor="middle"
                      fill={active ? "#fbbf24" : "rgba(228,228,231,0.68)"}
                      fontSize={active ? "11.5" : "10"}
                      fontWeight={active ? "700" : "500"}
                    >
                      {ang.rad}
                    </text>
                  </g>
                );
              })}

              {/* Projections (cos, sin) */}
              <line x1={px} y1={py} x2={px} y2={cy} stroke="#34d399" strokeWidth="1.8" strokeDasharray="4 3" />
              <line x1={px} y1={py} x2={cx} y2={py} stroke="#38bdf8" strokeWidth="1.8" strokeDasharray="4 3" />
              <line x1={cx} y1={cy} x2={px} y2={cy} stroke="#38bdf8" strokeWidth="2.6" />
              <line x1={px} y1={cy} x2={px} y2={py} stroke="#34d399" strokeWidth="2.6" />

              {/* Radius vector */}
              <line x1={cx} y1={cy} x2={px} y2={py} stroke="#fbbf24" strokeWidth="2.6" />
              <circle cx={px} cy={py} r="5.5" fill="#fbbf24" stroke="#08090c" strokeWidth="1.5" />

              {/* Angle arc */}
              {selectedDeg > 0 && (
                <path
                  d={`M ${cx + arcR} ${cy} A ${arcR} ${arcR} 0 ${largeArc} 0 ${ax} ${ay}`}
                  fill="rgba(251,191,36,0.14)"
                  stroke="#fbbf24"
                  strokeWidth="1.8"
                />
              )}
              <text
                x={cx + (arcR + 14) * Math.cos(rad / 2)}
                y={cy - (arcR + 14) * Math.sin(rad / 2) + 4}
                textAnchor="middle"
                fill="#fbbf24"
                fontSize="11.5"
                fontWeight="700"
              >
                {spec.angleLabel || activeMeta.rad}
              </text>

              {/* Radius label (e.g. R = 2√2 or 1) */}
              <text
                x={(cx + px) / 2 - 10}
                y={(cy + py) / 2 - 10}
                fill="#fde68a"
                fontSize="11"
                fontWeight="600"
              >
                {spec.radiusLabel ? `R = ${spec.radiusLabel}` : "1"}
              </text>

              {/* Live readout box inside SVG */}
              <rect x="14" y="14" width="138" height="66" rx="10" fill="rgba(18,20,28,0.88)" stroke="rgba(255,255,255,0.12)" />
              <text x="24" y="33" fill="#fbbf24" fontSize="11.5" fontWeight="700">θ = {activeMeta.rad} ({selectedDeg}°)</text>
              <text x="24" y="51" fill="#38bdf8" fontSize="11" fontFamily="ui-monospace, monospace">cos θ = {activeMeta.cos}</text>
              <text x="24" y="68" fill="#34d399" fontSize="11" fontFamily="ui-monospace, monospace">sin θ = {activeMeta.sin}</text>
            </svg>

            <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[11px] text-white/70">
              <label className="flex flex-1 items-center gap-2 min-w-[180px]">
                <span className="tabular-nums shrink-0">Angle θ : {selectedDeg}°</span>
                <input
                  type="range"
                  min={0}
                  max={360}
                  value={selectedDeg}
                  onChange={(e) => setSelectedDeg(Number(e.target.value))}
                  className="flex-1"
                />
              </label>
              {spec.mode === "unit-circle" && (
                <div className="flex flex-wrap items-center gap-1">
                  {[30, 45, 60, 90, 120, 150, 180].map((d) => {
                    const a = REMARKABLE_ANGLES.find((x) => x.deg === d)!;
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setSelectedDeg(d)}
                        className={`cursor-pointer rounded border px-1.5 py-0.5 text-[10.5px] font-medium ${
                          selectedDeg === d
                            ? "border-amber-400/60 bg-amber-400/20 text-amber-200"
                            : "border-white/10 bg-white/[0.03] text-white/65 hover:text-white"
                        }`}
                      >
                        {a.rad}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setShowAllRemarkable((v) => !v)}
                    className="ml-1 cursor-pointer rounded border border-white/10 px-1.5 py-0.5 text-[10.5px] text-white/60 hover:text-white"
                  >
                    {showAllRemarkable ? "Masquer" : "Tout"}
                  </button>
                </div>
              )}
            </div>
          </>
        );
      })()}

      {/* TRIANGLE & RIGHT TRIANGLE */}
      {(spec.mode === "triangle" || spec.mode === "right-triangle") && (() => {
        const isRight = spec.mode === "right-triangle";
        const A = isRight ? [130, 210] : [135, 210];
        const B = isRight ? [370, 210] : [385, 210];
        const C = isRight ? [130, 62] : [235, 58];
        const [v1, v2, v3] = spec.labels ?? ["A", "B", "C"];
        return (
          <svg width="520" height="260" viewBox="0 0 520 260" className="h-auto w-full rounded-xl border border-white/[0.06] bg-[#08090c]">
            {showAxes && (
              <g opacity="0.35">
                <line x1="65" y1="210" x2="465" y2="210" stroke="#fff" strokeWidth="1" strokeDasharray="3 4" />
                <line x1="130" y1="242" x2="130" y2="25" stroke="#fff" strokeWidth="1" strokeDasharray="3 4" />
                <text x="470" y="214" fill="#fff" fontSize="10.5">x</text>
                <text x="135" y="28" fill="#fff" fontSize="10.5">y</text>
                <text x="114" y="226" fill="#fff" fontSize="10.5">O</text>
              </g>
            )}
            <polygon
              points={`${A[0]},${A[1]} ${B[0]},${B[1]} ${C[0]},${C[1]}`}
              fill="rgba(56,189,248,0.1)"
              stroke="#38bdf8"
              strokeWidth="2.4"
            />
            {isRight ? (
              <>
                <polyline points={`${A[0]},${A[1] - 20} ${A[0] + 20},${A[1] - 20} ${A[0] + 20},${A[1]}`} fill="none" stroke="#fbbf24" strokeWidth="2" />
                <text x={A[0] + 25} y={A[1] - 22} fill="#fbbf24" fontSize="10.5" fontWeight="700">90° (π/2)</text>
              </>
            ) : (
              <>
                <path d={`M ${A[0] + 34} ${A[1]} A 34 34 0 0 0 ${A[0] + 20} ${A[1] - 28}`} fill="rgba(251,191,36,0.18)" stroke="#fbbf24" strokeWidth="1.6" />
                <text x={A[0] + 38} y={A[1] - 12} fill="#fbbf24" fontSize="11" fontWeight="700">α</text>
                <line x1={C[0]} y1={C[1]} x2={C[0]} y2={A[1]} stroke="#c084fc" strokeWidth="1.5" strokeDasharray="4 4" />
                <text x={C[0] + 6} y={(C[1] + A[1]) / 2} fill="#c084fc" fontSize="11">h</text>
              </>
            )}
            {/* Angle at B */}
            <path d={`M ${B[0] - 34} ${B[1]} A 34 34 0 0 1 ${B[0] - 26} ${B[1] - 20}`} fill="rgba(52,211,153,0.18)" stroke="#34d399" strokeWidth="1.6" />
            <text x={B[0] - 58} y={B[1] - 10} fill="#34d399" fontSize="11" fontWeight="700">{spec.angleLabel || (isRight ? "θ" : "β")}</text>
            {/* Vertices */}
            <text x={A[0] - 18} y={A[1] + 18} fill="#fff" fontSize="13.5" fontWeight="700">{v1}</text>
            <text x={B[0] + 8} y={B[1] + 18} fill="#fff" fontSize="13.5" fontWeight="700">{v2}</text>
            <text x={C[0] - 6} y={C[1] - 12} fill="#fff" fontSize="13.5" fontWeight="700">{v3}</text>
            {/* Side annotations */}
            <text x={(A[0] + B[0]) / 2} y={A[1] + 22} textAnchor="middle" fill="#cbd5e1" fontSize="11.5">{spec.widthLabel || "Adjacent (b)"}</text>
            <text x={(B[0] + C[0]) / 2 + 12} y={(B[1] + C[1]) / 2 - 4} fill="#7dd3fc" fontSize="11.5">{spec.radiusLabel || "Hypoténuse (c)"}</text>
            <text x={A[0] - 12} y={(A[1] + C[1]) / 2} textAnchor="end" fill="#cbd5e1" fontSize="11.5">{spec.heightLabel || "Opposé (a)"}</text>
          </svg>
        );
      })()}

      {/* SQUARE & RECTANGLE */}
      {(spec.mode === "square" || spec.mode === "rectangle") && (() => {
        const isSquare = spec.mode === "square";
        const w = isSquare ? 156 : 230;
        const h = isSquare ? 156 : 136;
        const x = 260 - w / 2;
        const y = 132 - h / 2;
        return (
          <svg width="520" height="265" viewBox="0 0 520 265" className="h-auto w-full rounded-xl border border-white/[0.06] bg-[#08090c]">
            {showAxes && (
              <g opacity="0.32">
                <line x1="65" y1={y + h} x2="465" y2={y + h} stroke="#fff" strokeWidth="1" strokeDasharray="3 4" />
                <line x1={x} y1="246" x2={x} y2="20" stroke="#fff" strokeWidth="1" strokeDasharray="3 4" />
                <text x="472" y={y + h + 4} fill="#fff" fontSize="10.5">x</text>
                <text x={x + 6} y="24" fill="#fff" fontSize="10.5">y</text>
                <text x={x - 16} y={y + h + 16} fill="#fff" fontSize="10.5">O</text>
              </g>
            )}
            <rect x={x} y={y} width={w} height={h} fill="rgba(52,211,153,0.1)" stroke="#34d399" strokeWidth="2.4" />
            {/* Right-angle markers */}
            <polyline points={`${x},${y + 14} ${x + 14},${y + 14} ${x + 14},${y}`} fill="none" stroke="#fbbf24" strokeWidth="1.6" />
            <polyline points={`${x + w - 14},${y} ${x + w - 14},${y + 14} ${x + w},${y + 14}`} fill="none" stroke="#fbbf24" strokeWidth="1.6" />
            <polyline points={`${x + w - 14},${y + h} ${x + w - 14},${y + h - 14} ${x + w},${y + h - 14}`} fill="none" stroke="#fbbf24" strokeWidth="1.6" />
            <polyline points={`${x},${y + h - 14} ${x + 14},${y + h - 14} ${x + 14},${y + h}`} fill="none" stroke="#fbbf24" strokeWidth="1.6" />
            {/* Diagonal */}
            {spec.showDiagonals !== false && (
              <>
                <line x1={x} y1={y + h} x2={x + w} y2={y} stroke="#c084fc" strokeWidth="2" strokeDasharray="6 4" />
                <text x={x + w / 2 + 8} y={y + h / 2 - 8} fill="#d8b4fe" fontSize="11.5" fontWeight="700">
                  {isSquare ? "d = a√2" : "d = √(L² + l²)"}
                </text>
                <path d={`M ${x + 38} ${y + h} A 38 38 0 0 0 ${x + 28} ${y + h - 24}`} fill="none" stroke="#fbbf24" strokeWidth="1.6" />
                <text x={x + 44} y={y + h - 12} fill="#fbbf24" fontSize="10.5" fontWeight="700">
                  {isSquare ? "45° (π/4)" : "θ"}
                </text>
              </>
            )}
            {/* Labels */}
            <text x={x - 16} y={y - 6} fill="#fff" fontSize="13" fontWeight="700">D</text>
            <text x={x + w + 8} y={y - 6} fill="#fff" fontSize="13" fontWeight="700">C</text>
            <text x={x - 16} y={y + h + 16} fill="#fff" fontSize="13" fontWeight="700">A</text>
            <text x={x + w + 8} y={y + h + 16} fill="#fff" fontSize="13" fontWeight="700">B</text>
            <text x={x + w / 2} y={y + h + 22} textAnchor="middle" fill="#6ee7b7" fontSize="12" fontWeight="600">
              {spec.widthLabel || (isSquare ? "a" : "Longueur L")}
            </text>
            <text x={x - 14} y={y + h / 2 + 4} textAnchor="end" fill="#6ee7b7" fontSize="12" fontWeight="600">
              {spec.heightLabel || (isSquare ? "a" : "Largeur l")}
            </text>
          </svg>
        );
      })()}

      {spec.caption && (
        <p className="mt-2 text-[11.5px] leading-relaxed text-white/65">
          {spec.caption}
        </p>
      )}
    </div>
  );
});
