"use client";

import React, { useMemo, useState } from "react";
import {
  ScienceFullscreenButton,
  ScienceFullscreenPortal,
  useScienceFullscreen,
} from "./ScienceFullscreenButton";

type ShapeMode = "unit-circle" | "circle" | "triangle" | "right-triangle" | "square" | "rectangle";

interface TrigAngleMeta {
  deg: number;
  rad: string;
  cos: string;
  sin: string;
  tan: string;
}

const REMARKABLE_ANGLES: TrigAngleMeta[] = [
  { deg: 0, rad: "0", cos: "1", sin: "0", tan: "0" },
  { deg: 30, rad: "π/6", cos: "√3/2", sin: "1/2", tan: "√3/3" },
  { deg: 45, rad: "π/4", cos: "√2/2", sin: "√2/2", tan: "1" },
  { deg: 60, rad: "π/3", cos: "1/2", sin: "√3/2", tan: "√3" },
  { deg: 90, rad: "π/2", cos: "0", sin: "1", tan: "∞" },
  { deg: 120, rad: "2π/3", cos: "−1/2", sin: "√3/2", tan: "−√3" },
  { deg: 135, rad: "3π/4", cos: "−√2/2", sin: "√2/2", tan: "−1" },
  { deg: 150, rad: "5π/6", cos: "−√3/2", sin: "1/2", tan: "−√3/3" },
  { deg: 180, rad: "π", cos: "−1", sin: "0", tan: "0" },
  { deg: 210, rad: "7π/6", cos: "−√3/2", sin: "−1/2", tan: "√3/3" },
  { deg: 225, rad: "5π/4", cos: "−√2/2", sin: "−√2/2", tan: "1" },
  { deg: 240, rad: "4π/3", cos: "−1/2", sin: "−√3/2", tan: "√3" },
  { deg: 270, rad: "3π/2", cos: "0", sin: "−1", tan: "∞" },
  { deg: 300, rad: "5π/3", cos: "1/2", sin: "−√3/2", tan: "−√3" },
  { deg: 315, rad: "7π/4", cos: "√2/2", sin: "−√2/2", tan: "−1" },
  { deg: 330, rad: "11π/6", cos: "√3/2", sin: "−1/2", tan: "−√3/3" },
];

function parseTrigFrac(raw: string): { sign: string; num: string; den: string } | null {
  const s = raw.trim();
  const idx = s.indexOf("/");
  if (idx <= 0 || idx >= s.length - 1) return null;
  let num = s.slice(0, idx).trim();
  const den = s.slice(idx + 1).trim();
  let sign = "";
  if (num.startsWith("−") || num.startsWith("-")) {
    sign = "−";
    num = num.slice(1).trim();
  }
  if (!num || !den) return null;
  return { sign, num, den };
}

function HtmlTrigFraction({ value }: { value: string }) {
  const p = parseTrigFrac(value);
  if (!p) return <span>{value}</span>;
  return (
    <span className="inline-flex items-center align-middle leading-none">
      {p.sign && <span className="mr-0.5">{p.sign}</span>}
      <span className="inline-flex flex-col items-center text-[0.84em] leading-[1.05]">
        <span className="border-b border-current px-1 pb-[1px] text-center">{p.num}</span>
        <span className="px-0.5 pt-[1.5px] text-center">{p.den}</span>
      </span>
    </span>
  );
}

function SvgTrigFraction({
  x,
  y,
  value,
  fill,
  fontSize = 10.5,
  fontWeight = "500",
}: {
  x: number;
  y: number;
  value: string;
  fill: string;
  fontSize?: number;
  fontWeight?: string;
}) {
  const p = parseTrigFrac(value);
  if (!p) {
    return (
      <text
        x={x}
        y={y + fontSize * 0.36}
        textAnchor="middle"
        fill={fill}
        fontSize={fontSize}
        fontWeight={fontWeight}
      >
        {value}
      </text>
    );
  }
  const subSize = Math.max(8.5, fontSize * 0.85);
  const barHalf = Math.max(6.5, Math.max(p.num.length, p.den.length) * (subSize * 0.34) + 3);
  return (
    <g transform={`translate(${x}, ${y})`}>
      {p.sign && (
        <text
          x={-barHalf - 4}
          y={subSize * 0.34}
          textAnchor="end"
          fill={fill}
          fontSize={fontSize}
          fontWeight={fontWeight}
        >
          {p.sign}
        </text>
      )}
      <text
        x={0}
        y={-3}
        textAnchor="middle"
        fill={fill}
        fontSize={subSize}
        fontWeight={fontWeight}
      >
        {p.num}
      </text>
      <line
        x1={-barHalf}
        y1={0}
        x2={barHalf}
        y2={0}
        stroke={fill}
        strokeWidth="1.15"
        strokeLinecap="round"
      />
      <text
        x={0}
        y={subSize + 1}
        textAnchor="middle"
        fill={fill}
        fontSize={subSize}
        fontWeight={fontWeight}
      >
        {p.den}
      </text>
    </g>
  );
}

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
  const [angleUnit, setAngleUnit] = useState<"rad" | "deg">("rad");
  const [showAllRemarkable, setShowAllRemarkable] = useState<boolean>(spec.showAllAngles !== false);
  const [showAxes, setShowAxes] = useState<boolean>(spec.showAxes !== false);
  const { isFullscreen, toggleFullscreen, closeFullscreen } = useScienceFullscreen();

  const activeMeta = useMemo(() => {
    const exact = REMARKABLE_ANGLES.find((a) => a.deg === selectedDeg);
    if (exact) return exact;
    const rad = (selectedDeg * Math.PI) / 180;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    return {
      deg: selectedDeg,
      rad: `${((selectedDeg / 180)).toFixed(2)}π`,
      cos: c.toFixed(3),
      sin: s.toFixed(3),
      tan: Math.abs(c) < 1e-3 ? "∞" : (s / c).toFixed(3),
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

  const renderCard = (fullscreenView: boolean) => (
    <div className="my-3 overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0c0d10] p-4 shadow-[0_12px_32px_-14px_rgba(0,0,0,0.9)]">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-2 pr-8">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-[11px] font-medium text-purple-300">{meta.badge}</span>
          <span aria-hidden="true" className="text-white/30">·</span>
          <span className="font-semibold text-white">{spec.title || meta.fallback}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(spec.mode === "unit-circle" || spec.mode === "circle") && (
            <div className="inline-flex rounded-md border border-white/10 bg-white/[0.03] p-0.5 text-[10.5px]">
              <button
                type="button"
                onClick={() => setAngleUnit("deg")}
                className={`cursor-pointer rounded px-2 py-0.5 font-medium transition-colors ${
                  angleUnit === "deg" ? "bg-purple-400/20 text-purple-200" : "text-white/60 hover:text-white"
                }`}
              >
                Degrés
              </button>
              <button
                type="button"
                onClick={() => setAngleUnit("rad")}
                className={`cursor-pointer rounded px-2 py-0.5 font-medium transition-colors ${
                  angleUnit === "rad" ? "bg-purple-400/20 text-purple-200" : "text-white/60 hover:text-white"
                }`}
              >
                Radians
              </button>
            </div>
          )}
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
          {!fullscreenView && (
            <ScienceFullscreenButton isFullscreen={false} onClick={toggleFullscreen} />
          )}
        </div>
      </div>

      {/* UNIT CIRCLE & CIRCLE */}
      {(spec.mode === "unit-circle" || spec.mode === "circle") && (() => {
        const cx = 300, cy = 220, r = 114;
        const rad = (selectedDeg * Math.PI) / 180;
        const cosVal = Math.cos(rad);
        const sinVal = Math.sin(rad);
        const px = cx + r * cosVal;
        const py = cy - r * sinVal;
        const arcR = 30;
        const ax = cx + arcR * cosVal;
        const ay = cy - arcR * sinVal;
        const largeArc = selectedDeg > 180 ? 1 : 0;
        const tanCoord = Math.abs(cosVal) > 0.08 ? (r * sinVal) / cosVal : NaN;
        const showTanPoint = Number.isFinite(tanCoord) && Math.abs(tanCoord) <= r * 1.68;
        const tanY = showTanPoint ? cy - tanCoord : cy;
        const txUnit = cx + r;

        return (
          <>
            <div className="mb-2.5 flex flex-wrap items-center gap-3.5 text-[11.5px] text-white/85">
              <span className="inline-flex items-center gap-1.5 text-purple-300">
                <span className="size-2 rounded-full bg-purple-400" />
                Cercle unité
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono text-rose-300">
                <span className="size-2 rounded-full bg-rose-400" />
                θ = <HtmlTrigFraction value={angleUnit === "rad" ? activeMeta.rad : `${selectedDeg}°`} />
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono text-sky-300">
                <span className="size-2 rounded-full bg-sky-400" />
                cos θ = <HtmlTrigFraction value={activeMeta.cos} />
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono text-emerald-300">
                <span className="size-2 rounded-full bg-emerald-400" />
                sin θ = <HtmlTrigFraction value={activeMeta.sin} />
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono text-amber-300">
                <span className="size-2 rounded-full bg-amber-400" />
                tan θ = <HtmlTrigFraction value={activeMeta.tan} />
              </span>
            </div>

            <svg width="600" height="440" viewBox="0 0 600 440" className="h-auto w-full rounded-xl border border-white/[0.06] bg-[#08090c]">
              <defs>
                <marker id="trig-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="rgba(255,255,255,0.65)" />
                </marker>
              </defs>
              {/* Axes O, x, y */}
              {showAxes && (
                <g>
                  <line x1={cx - r - 84} y1={cy} x2={cx + r + 94} y2={cy} stroke="rgba(255,255,255,0.4)" strokeWidth="1.4" markerEnd="url(#trig-arrow)" />
                  <line x1={cx} y1={cy + r + 76} x2={cx} y2={cy - r - 76} stroke="rgba(255,255,255,0.4)" strokeWidth="1.4" markerEnd="url(#trig-arrow)" />
                  <text x={cx + r + 100} y={cy + 4} fill="#cbd5e1" fontSize="11.5" fontWeight="600">x</text>
                  <text x={cx - 16} y={cy - r - 66} fill="#cbd5e1" fontSize="11.5" fontWeight="600">y</text>
                  <text x={cx - 16} y={cy + 17} fill="#e4e4e7" fontSize="12" fontWeight="700">O</text>
                </g>
              )}

              {/* Unit circle */}
              <circle cx={cx} cy={cy} r={r} fill="rgba(192,132,252,0.06)" stroke="#c084fc" strokeWidth="2.2" />

              {/* Axe vertical des tangentes x = 1 (assorti au jaune/ambre) */}
              <line x1={txUnit} y1={cy - r - 52} x2={txUnit} y2={cy + r + 52} stroke="#fbbf24" strokeOpacity="0.32" strokeWidth="1.2" strokeDasharray="4 3" />

              {/* Angles remarquables centrés radialement avec décalage anti-collision */}
              {spec.mode === "unit-circle" && showAllRemarkable && REMARKABLE_ANGLES.map((ang) => {
                const aRad = (ang.deg * Math.PI) / 180;
                const tx = cx + r * Math.cos(aRad);
                const ty = cy - r * Math.sin(aRad);
                const isCardinal = ang.deg === 0 || ang.deg === 90 || ang.deg === 180 || ang.deg === 270;
                const isNear45 = ang.deg % 90 === 45;
                const radialDist = isCardinal ? r + 26 : isNear45 ? r + 48 : r + 35;
                let lx = cx + radialDist * Math.cos(aRad);
                let ly = cy - radialDist * Math.sin(aRad);
                if (ang.deg === 0) {
                  lx = cx + r + 18;
                  ly = cy + 16;
                } else if (ang.deg === 180) {
                  lx = cx - r - 20;
                  ly = cy - 16;
                } else if (ang.deg === 90) {
                  lx = cx + 22;
                  ly = cy - r - 26;
                } else if (ang.deg === 270) {
                  lx = cx + 24;
                  ly = cy + r + 28;
                } else if (ang.deg === 30 || ang.deg === 150 || ang.deg === 210 || ang.deg === 330) {
                  lx = cx + (radialDist + 8) * Math.cos(aRad);
                  ly = cy - (radialDist - 4) * Math.sin(aRad);
                } else if (ang.deg === 60 || ang.deg === 120 || ang.deg === 240 || ang.deg === 300) {
                  lx = cx + (radialDist - 2) * Math.cos(aRad);
                  ly = cy - (radialDist + 10) * Math.sin(aRad);
                }
                const active = ang.deg === selectedDeg;
                return (
                  <g
                    key={ang.deg}
                    className="cursor-pointer"
                    onClick={() => setSelectedDeg(ang.deg)}
                  >
                    <line
                      x1={cx + (r - 4) * Math.cos(aRad)}
                      y1={cy - (r - 4) * Math.sin(aRad)}
                      x2={cx + (r + 5) * Math.cos(aRad)}
                      y2={cy - (r + 5) * Math.sin(aRad)}
                      stroke={active ? "#fb7185" : "rgba(192,132,252,0.65)"}
                      strokeWidth={active ? 2 : 1.2}
                    />
                    <circle cx={tx} cy={ty} r={active ? 4.8 : 2.6} fill={active ? "#fb7185" : "rgba(255,255,255,0.6)"} />
                    <SvgTrigFraction
                      x={lx}
                      y={ly}
                      value={angleUnit === "rad" ? ang.rad : `${ang.deg}°`}
                      fill={active ? "#fb7185" : "rgba(228,228,231,0.82)"}
                      fontSize={active ? 11.5 : 10}
                      fontWeight={active ? "700" : "500"}
                    />
                  </g>
                );
              })}

              {/* Projections orthogonales colorées & annotées (cos = bleu ciel, sin = vert émeraude) */}
              <line x1={px} y1={py} x2={px} y2={cy} stroke="#38bdf8" strokeOpacity="0.52" strokeWidth="1.4" strokeDasharray="4 3" />
              <line x1={px} y1={py} x2={cx} y2={py} stroke="#34d399" strokeOpacity="0.52" strokeWidth="1.4" strokeDasharray="4 3" />
              <line x1={cx} y1={cy} x2={px} y2={cy} stroke="#38bdf8" strokeWidth="3.2" />
              <line x1={cx} y1={cy} x2={cx} y2={py} stroke="#34d399" strokeWidth="3.2" />

              {Math.abs(px - cx) > 22 && (
                <text
                  x={(cx + px) / 2}
                  y={sinVal >= 0 ? cy + 14 : cy - 8}
                  textAnchor="middle"
                  fill="#38bdf8"
                  fontSize="10.5"
                  fontWeight="700"
                >
                  cos θ
                </text>
              )}
              {Math.abs(py - cy) > 22 && (
                <text
                  x={cosVal >= 0 ? cx - 18 : cx + 18}
                  y={(cy + py) / 2 + 3}
                  textAnchor="middle"
                  fill="#34d399"
                  fontSize="10.5"
                  fontWeight="700"
                >
                  sin θ
                </text>
              )}

              {/* Segment & prolongement tangente tan(θ) en ambre (#fbbf24) */}
              {showTanPoint && (
                <g>
                  <line x1={cx} y1={cy} x2={txUnit} y2={tanY} stroke="#fbbf24" strokeOpacity="0.4" strokeWidth="1.2" strokeDasharray="4 3" />
                  <line x1={txUnit} y1={cy} x2={txUnit} y2={tanY} stroke="#fbbf24" strokeWidth="2.8" />
                  <circle cx={txUnit} cy={tanY} r="4" fill="#fbbf24" />
                  <text x={txUnit + 9} y={tanY + (sinVal >= 0 ? -4 : 12)} fill="#fbbf24" fontSize="10.5" fontWeight="700">
                    tan θ
                  </text>
                </g>
              )}

              {/* Vecteur rayon & angle θ */}
              <line x1={cx} y1={cy} x2={px} y2={py} stroke="#fb7185" strokeWidth="2.6" />
              <circle cx={px} cy={py} r="5.5" fill="#fb7185" stroke="#08090c" strokeWidth="1.5" />

              {selectedDeg > 0 && (
                <path
                  d={`M ${cx + arcR} ${cy} A ${arcR} ${arcR} 0 ${largeArc} 0 ${ax} ${ay}`}
                  fill="rgba(251,113,133,0.16)"
                  stroke="#fb7185"
                  strokeWidth="1.8"
                />
              )}
              <SvgTrigFraction
                x={cx + (arcR + 16) * Math.cos(rad / 2)}
                y={cy - (arcR + 16) * Math.sin(rad / 2)}
                value={spec.angleLabel || activeMeta.rad}
                fill="#fb7185"
                fontSize={11}
                fontWeight="700"
              />

              {/* Radius label (e.g. R = 2√2 or 1) */}
              <text
                x={(cx + px) / 2 - 10}
                y={(cy + py) / 2 - 10}
                fill="#fda4af"
                fontSize="11"
                fontWeight="600"
              >
                {spec.radiusLabel ? `R = ${spec.radiusLabel}` : "1"}
              </text>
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
                            ? "border-rose-400/60 bg-rose-400/20 text-rose-200"
                            : "border-white/10 bg-white/[0.03] text-white/65 hover:text-white"
                        }`}
                      >
                        <HtmlTrigFraction value={angleUnit === "rad" ? a.rad : `${a.deg}°`} />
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

  return (
    <>
      {renderCard(false)}
      <ScienceFullscreenPortal
        open={isFullscreen}
        onClose={closeFullscreen}
        title={spec.title || meta.fallback}
      >
        {renderCard(true)}
      </ScienceFullscreenPortal>
    </>
  );
});
