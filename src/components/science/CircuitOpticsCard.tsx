"use client";

import React, { useMemo, useState } from "react";
import {
  ScienceFullscreenButton,
  ScienceFullscreenPortal,
  useScienceFullscreen,
} from "./ScienceFullscreenButton";

type CircuitOpticsPreset =
  | "rc"
  | "rl"
  | "rlc"
  | "series"
  | "parallel"
  | "divider"
  | "wheatstone"
  | "opamp"
  | "diode"
  | "switch"
  | "oscilloscope"
  | "transformer"
  | "lens"
  | "refraction"
  | "mirror"
  | "prism"
  | "telescope"
  | "diffraction";

interface CircuitSpec {
  mode?: "circuit" | "optics" | "refraction";
  preset?: CircuitOpticsPreset;
  title?: string;
  labels?: {
    source?: string;
    r?: string;
    c?: string;
    l?: string;
    current?: string;
    u?: string;
  };
  lensType?: "converging" | "diverging";
  focalLength?: number;
  objectDist?: number;
  n1?: number;
  n2?: number;
  angleDeg?: number;
}

const OPTICS_PRESETS = new Set<CircuitOpticsPreset>([
  "lens",
  "refraction",
  "mirror",
  "prism",
  "telescope",
  "diffraction",
]);

function detectCircuitOrOpticsPreset(raw: string, defaultMode: "circuit" | "optics"): CircuitOpticsPreset {
  const low = raw.toLowerCase();
  if (low.includes("refract") || low.includes("snell") || low.includes("descartes")) return "refraction";
  if (low.includes("miroir") || low.includes("mirror")) return "mirror";
  if (low.includes("prism")) return "prism";
  if (low.includes("lunette") || low.includes("telescop") || low.includes("afocal")) return "telescope";
  if (low.includes("diffract") || low.includes("young") || low.includes("fente")) return "diffraction";
  if (low.includes("lentille") || low.includes("lens") || defaultMode === "optics") return "lens";
  if (low.includes("wheatstone") || low.includes("pont")) return "wheatstone";
  if (low.includes("opamp") || low.includes("aop") || low.includes("amplificateur")) return "opamp";
  if (low.includes("diode") || low.includes("led") || low.includes("redresseur")) return "diode";
  if (low.includes("switch") || low.includes("interrupt") || low.includes("charge") || low.includes("decharge")) return "switch";
  if (low.includes("oscillo") || low.includes("sinus") || low.includes("dephas")) return "oscilloscope";
  if (low.includes("transfo")) return "transformer";
  if (low.includes("rlc")) return "rlc";
  if (low.includes("rl")) return "rl";
  if (low.includes("parall")) return "parallel";
  if (low.includes("divis")) return "divider";
  if (low.includes("serie") || low.includes("série")) return "series";
  return "rc";
}

function parseCircuitOpticsSpec(raw: string, defaultMode: "circuit" | "optics"): CircuitSpec {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { mode: defaultMode, preset: defaultMode === "optics" ? "lens" : "rc" };
  }
  if (trimmed.startsWith("{")) {
    try {
      const obj = JSON.parse(trimmed.replace(/,\s*([}\]])/g, "$1")) as CircuitSpec;
      const preset = obj.preset ?? detectCircuitOrOpticsPreset(trimmed, defaultMode);
      return {
        ...obj,
        preset,
        mode: obj.mode || (OPTICS_PRESETS.has(preset) ? (preset === "refraction" ? "refraction" : "optics") : defaultMode),
      };
    } catch {
      return { mode: defaultMode, preset: defaultMode === "optics" ? "lens" : "rc" };
    }
  }
  const preset = detectCircuitOrOpticsPreset(trimmed, defaultMode);
  return {
    mode: OPTICS_PRESETS.has(preset) ? (preset === "refraction" ? "refraction" : "optics") : "circuit",
    preset,
    title: trimmed,
  };
}

type ComponentLabelSide = "top" | "bottom" | "left" | "right";

function ResistorSvg({
  x,
  y,
  label,
  vertical = false,
  angleDeg = 0,
  labelSide,
}: {
  x: number;
  y: number;
  label: string;
  vertical?: boolean;
  angleDeg?: number;
  labelSide?: ComponentLabelSide;
}) {
  const effectiveAngle = vertical ? 90 : angleDeg;
  const side: ComponentLabelSide = labelSide ?? (vertical ? "right" : "top");
  const lx = side === "right" ? x + 18 : side === "left" ? x - 18 : side === "top" && angleDeg < 0 ? x - 16 : side === "top" && angleDeg > 0 ? x + 16 : side === "bottom" && angleDeg > 0 ? x - 16 : side === "bottom" && angleDeg < 0 ? x + 16 : x;
  const ly = side === "top" ? y - 20 : side === "bottom" ? y + 26 : y + 4;
  const anchor =
    side === "right"
      ? "start"
      : side === "left"
        ? "end"
        : angleDeg < 0 && side === "top"
          ? "end"
          : angleDeg > 0 && side === "top"
            ? "start"
            : angleDeg > 0 && side === "bottom"
              ? "end"
              : angleDeg < 0 && side === "bottom"
                ? "start"
                : "middle";

  return (
    <g>
      <rect
        x={x - 24}
        y={y - 10}
        width={48}
        height={20}
        rx={2}
        fill="#0c0d10"
        stroke="#fb923c"
        strokeWidth="2"
        transform={effectiveAngle !== 0 ? `rotate(${effectiveAngle} ${x} ${y})` : undefined}
      />
      <text
        x={lx}
        y={ly}
        textAnchor={anchor}
        fill="#fdba74"
        fontSize="11.5"
        fontWeight="600"
        fontFamily="ui-monospace, monospace"
      >
        {label}
      </text>
    </g>
  );
}

function CapacitorSvg({
  x,
  y,
  label,
  vertical = false,
  labelSide,
}: {
  x: number;
  y: number;
  label: string;
  vertical?: boolean;
  labelSide?: ComponentLabelSide;
}) {
  const side: ComponentLabelSide = labelSide ?? (vertical ? "right" : "top");
  const lx = side === "right" ? x + 22 : side === "left" ? x - 22 : x;
  const ly = side === "top" ? y - 23 : side === "bottom" ? y + 28 : y + 4;
  const anchor = side === "right" ? "start" : side === "left" ? "end" : "middle";

  return (
    <g>
      {vertical ? (
        <>
          <rect x={x - 18} y={y - 8} width={36} height={16} fill="#0c0d10" />
          <line x1={x - 16} y1={y - 6} x2={x + 16} y2={y - 6} stroke="#38bdf8" strokeWidth="2.4" />
          <line x1={x - 16} y1={y + 6} x2={x + 16} y2={y + 6} stroke="#38bdf8" strokeWidth="2.4" />
        </>
      ) : (
        <>
          <rect x={x - 8} y={y - 18} width={16} height={36} fill="#0c0d10" />
          <line x1={x - 6} y1={y - 16} x2={x - 6} y2={y + 16} stroke="#38bdf8" strokeWidth="2.4" />
          <line x1={x + 6} y1={y - 16} x2={x + 6} y2={y + 16} stroke="#38bdf8" strokeWidth="2.4" />
        </>
      )}
      <text
        x={lx}
        y={ly}
        textAnchor={anchor}
        fill="#7dd3fc"
        fontSize="11.5"
        fontWeight="600"
        fontFamily="ui-monospace, monospace"
      >
        {label}
      </text>
    </g>
  );
}

function InductorSvg({
  x,
  y,
  label,
  vertical = false,
  labelSide,
}: {
  x: number;
  y: number;
  label: string;
  vertical?: boolean;
  labelSide?: ComponentLabelSide;
}) {
  const side: ComponentLabelSide = labelSide ?? (vertical ? "right" : "top");
  const lx = side === "right" ? x + 21 : side === "left" ? x - 21 : x;
  const ly = side === "top" ? y - 19 : side === "bottom" ? y + 25 : y + 4;
  const anchor = side === "right" ? "start" : side === "left" ? "end" : "middle";
  const rot = vertical ? (side === "left" ? -90 : 90) : 0;

  return (
    <g>
      <g transform={rot !== 0 ? `rotate(${rot} ${x} ${y})` : undefined}>
        <rect x={x - 26} y={y - 12} width={52} height={24} fill="#0c0d10" />
        <path
          d={`M ${x - 26} ${y} C ${x - 22} ${y - 16}, ${x - 12} ${y - 16}, ${x - 9} ${y} C ${x - 6} ${y - 16}, ${x + 4} ${y - 16}, ${x + 7} ${y} C ${x + 10} ${y - 16}, ${x + 20} ${y - 16}, ${x + 26} ${y}`}
          fill="none"
          stroke="#c084fc"
          strokeWidth="2.2"
        />
      </g>
      <text
        x={lx}
        y={ly}
        textAnchor={anchor}
        fill="#d8b4fe"
        fontSize="11.5"
        fontWeight="600"
        fontFamily="ui-monospace, monospace"
      >
        {label}
      </text>
    </g>
  );
}

function SourceSvg({ x, y, label }: { x: number; y: number; label: string }) {
  return (
    <g>
      <circle cx={x} cy={y} r={18} fill="#0c0d10" stroke="#34d399" strokeWidth="2" />
      <line x1={x - 6} y1={y - 6} x2={x + 6} y2={y - 6} stroke="#34d399" strokeWidth="1.8" />
      <line x1={x} y1={y - 11} x2={x} y2={y - 1} stroke="#34d399" strokeWidth="1.8" />
      <line x1={x - 6} y1={y + 8} x2={x + 6} y2={y + 8} stroke="#34d399" strokeWidth="1.8" />
      <text x={x - 28} y={y + 4} textAnchor="end" fill="#6ee7b7" fontSize="11" fontWeight="600" fontFamily="ui-monospace, monospace">
        {label}
      </text>
    </g>
  );
}

export const CircuitOpticsCard = React.memo(function CircuitOpticsCard({
  code,
  defaultMode = "circuit",
}: {
  code: string;
  defaultMode?: "circuit" | "optics";
}) {
  const spec = useMemo(() => parseCircuitOpticsSpec(code, defaultMode), [code, defaultMode]);

  const [fPrime, setFPrime] = useState(spec.focalLength ?? 70);
  const [objDist, setObjDist] = useState(spec.objectDist ?? 135);
  const [lensType, setLensType] = useState<"converging" | "diverging">(spec.lensType ?? "converging");
  const [mirrorType, setMirrorType] = useState<"concave" | "convex">("concave");
  const [opampInverting, setOpampInverting] = useState(true);
  const [switchPos, setSwitchPos] = useState<"charge" | "discharge">("charge");
  const [oscPhaseDeg, setOscPhaseDeg] = useState(60);
  const [slitMm, setSlitMm] = useState(1.2);

  const [n1, setN1] = useState(spec.n1 ?? 1.0);
  const [n2, setN2] = useState(spec.n2 ?? 1.5);
  const [i1Deg, setI1Deg] = useState(spec.angleDeg ?? 40);
  const { isFullscreen, toggleFullscreen, closeFullscreen } = useScienceFullscreen();

  const preset = spec.preset || (defaultMode === "optics" ? "lens" : "rc");

  const wrapWithFullscreen = (content: React.ReactNode) => (
    <>
      {content}
      <ScienceFullscreenPortal
        open={isFullscreen}
        onClose={closeFullscreen}
        title={spec.title || "Schéma scientifique"}
      >
        {content}
      </ScienceFullscreenPortal>
    </>
  );

  if (preset === "refraction") {
    const cx = 260, cy = 135;
    const i1Rad = (i1Deg * Math.PI) / 180;
    const sinI2 = (n1 / n2) * Math.sin(i1Rad);
    const totalReflection = Math.abs(sinI2) > 1;
    const i2Rad = totalReflection ? i1Rad : Math.asin(sinI2);
    const i2Deg = ((i2Rad * 180) / Math.PI).toFixed(1);
    const rayLen = 115;

    return wrapWithFullscreen(
      <div className="my-3 overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0c0d10] p-4 shadow-[0_12px_32px_-14px_rgba(0,0,0,0.9)]">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-2 pr-8">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-[11px] font-medium text-sky-300">Optique · Loi de Snell-Descartes</span>
            {spec.title && (
              <>
                <span aria-hidden="true" className="text-white/30">·</span>
                <span className="font-medium text-white">{spec.title}</span>
              </>
            )}
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] text-amber-300 tabular-nums">
              {totalReflection ? "Réflexion totale !" : `i₂ = ${i2Deg}°`}
            </span>
            {!isFullscreen && (
              <ScienceFullscreenButton isFullscreen={false} onClick={toggleFullscreen} />
            )}
          </div>
        </div>

        <svg width="520" height="270" viewBox="0 0 520 270" className="h-auto w-full rounded-xl bg-[#08090c]">
          <rect x="0" y={cy} width="520" height="135" fill="rgba(56,189,248,0.08)" />
          <line x1="20" y1={cy} x2="500" y2={cy} stroke="rgba(255,255,255,0.45)" strokeWidth="1.5" />
          <line x1={cx} y1="15" x2={cx} y2="255" stroke="rgba(255,255,255,0.28)" strokeDasharray="4 4" />
          <line x1={cx - rayLen * Math.sin(i1Rad)} y1={cy - rayLen * Math.cos(i1Rad)} x2={cx} y2={cy} stroke="#fbbf24" strokeWidth="2.4" />
          <line x1={cx} y1={cy} x2={cx + rayLen * Math.sin(i1Rad)} y2={cy - rayLen * Math.cos(i1Rad)} stroke={totalReflection ? "#fb7185" : "rgba(251,191,36,0.35)"} strokeWidth={totalReflection ? "2.4" : "1.4"} strokeDasharray={totalReflection ? undefined : "4 3"} />
          {!totalReflection && (
            <line x1={cx} y1={cy} x2={cx + rayLen * Math.sin(i2Rad)} y2={cy + rayLen * Math.cos(i2Rad)} stroke="#38bdf8" strokeWidth="2.4" />
          )}
          <text x="26" y="28" fill="#cbd5e1" fontSize="11">Milieu 1 : n₁ = {n1.toFixed(2)}</text>
          <text x="26" y={cy + 22} fill="#7dd3fc" fontSize="11">Milieu 2 : n₂ = {n2.toFixed(2)}</text>
          <text x={cx + 8} y="26" fill="rgba(255,255,255,0.45)" fontSize="10">Normale</text>
        </svg>

        <div className="mt-3 grid gap-2 sm:grid-cols-3 text-[11px] text-white/70">
          <label className="flex flex-col gap-1">
            <span className="tabular-nums">Angle i₁ : {i1Deg}°</span>
            <input type="range" min={0} max={85} value={i1Deg} onChange={(e) => setI1Deg(Number(e.target.value))} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="tabular-nums">Indice n₁ : {n1.toFixed(2)}</span>
            <input type="range" min={1} max={2} step={0.05} value={n1} onChange={(e) => setN1(Number(e.target.value))} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="tabular-nums">Indice n₂ : {n2.toFixed(2)}</span>
            <input type="range" min={1} max={2.4} step={0.05} value={n2} onChange={(e) => setN2(Number(e.target.value))} />
          </label>
        </div>
      </div>
    );
  }

  if (preset === "mirror") {
    const sx = 350, cy = 135;
    const fSigned = mirrorType === "concave" ? -85 : 85;
    const sa = -objDist;
    const invSaPrime = 1 / fSigned - 1 / sa;
    const saPrime = Math.abs(invSaPrime) < 0.0005 ? Infinity : 1 / invSaPrime;
    const ab = 42;
    const gamma = Number.isFinite(saPrime) ? -saPrime / sa : Infinity;
    const aPrimeBPrime = Number.isFinite(gamma) ? gamma * ab : 0;

    return wrapWithFullscreen(
      <div className="my-3 overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0c0d10] p-4 shadow-[0_12px_32px_-14px_rgba(0,0,0,0.9)]">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-2 pr-8">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-[11px] font-medium text-sky-300">Optique · Miroir sphérique</span>
            {spec.title && (
              <>
                <span aria-hidden="true" className="text-white/30">·</span>
                <span className="font-medium text-white">{spec.title}</span>
              </>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {(["concave", "convex"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setMirrorType(t)}
                className={`cursor-pointer rounded-md border px-2 py-0.5 text-[10.5px] font-medium ${
                  mirrorType === t
                    ? "border-sky-400/50 bg-sky-400/15 text-sky-200"
                    : "border-white/10 bg-white/[0.03] text-white/60 hover:text-white"
                }`}
              >
                {t === "concave" ? "Concave" : "Convexe"}
              </button>
            ))}
            {!isFullscreen && (
              <ScienceFullscreenButton isFullscreen={false} onClick={toggleFullscreen} />
            )}
          </div>
        </div>
        <svg width="520" height="255" viewBox="0 0 520 255" className="h-auto w-full rounded-xl bg-[#08090c]">
          <line x1="16" y1={cy} x2="500" y2={cy} stroke="rgba(255,255,255,0.35)" strokeWidth="1.2" />
          <path
            d={mirrorType === "concave" ? `M ${sx - 18} 35 Q ${sx + 16} ${cy} ${sx - 18} 235` : `M ${sx + 18} 35 Q ${sx - 16} ${cy} ${sx + 18} 235`}
            fill="none"
            stroke="#38bdf8"
            strokeWidth="3"
          />
          <circle cx={sx + fSigned} cy={cy} r="3.5" fill="#fbbf24" />
          <text x={sx + fSigned} y={cy + 16} textAnchor="middle" fill="#fbbf24" fontSize="11">F</text>
          <text x={sx + 10} y={cy + 16} fill="#cbd5e1" fontSize="10.5">S</text>
          {/* Object */}
          <line x1={sx + sa} y1={cy} x2={sx + sa} y2={cy - ab} stroke="#34d399" strokeWidth="2.4" />
          <text x={sx + sa} y={cy - ab - 6} textAnchor="middle" fill="#34d399" fontSize="11">B</text>
          {/* Parallel ray + reflected through F */}
          <line x1={sx + sa} y1={cy - ab} x2={sx} y2={cy - ab} stroke="#fb923c" strokeWidth="1.6" />
          {Number.isFinite(saPrime) && (
            <>
              <line x1={sx} y1={cy - ab} x2={sx + Math.min(-260, saPrime)} y2={cy - ab + ((ab) / Math.abs(fSigned)) * (mirrorType === "concave" ? 260 : -260)} stroke="#fb923c" strokeWidth="1.6" />
              {Math.abs(saPrime) < 300 && (
                <>
                  <line x1={sx + saPrime} y1={cy} x2={sx + saPrime} y2={cy - aPrimeBPrime} stroke="#fb7185" strokeWidth="2.2" strokeDasharray={saPrime > 0 ? "4 3" : undefined} />
                  <text x={sx + saPrime} y={cy - aPrimeBPrime + (aPrimeBPrime > 0 ? -6 : 14)} textAnchor="middle" fill="#fb7185" fontSize="11">B&apos;</text>
                </>
              )}
            </>
          )}
        </svg>
        <label className="mt-2.5 flex items-center gap-3 text-[11px] text-white/70">
          <span className="tabular-nums">Position objet |SA| : {objDist} mm</span>
          <input type="range" min={45} max={240} value={objDist} onChange={(e) => setObjDist(Number(e.target.value))} className="flex-1" />
        </label>
      </div>
    );
  }

  if (preset === "prism") {
    return wrapWithFullscreen(
      <div className="my-3 overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0c0d10] p-4 shadow-[0_12px_32px_-14px_rgba(0,0,0,0.9)]">
        <div className="mb-2.5 flex items-center justify-between border-b border-white/[0.07] pb-2 pr-8">
          <span className="text-[11px] font-medium text-sky-300">Optique · Dispersion par un prisme (n(λ))</span>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] text-white/70">D = i + i&apos; − A</span>
            {!isFullscreen && <ScienceFullscreenButton isFullscreen={false} onClick={toggleFullscreen} />}
          </div>
        </div>
        <svg width="520" height="235" viewBox="0 0 520 235" className="h-auto w-full rounded-xl bg-[#08090c]">
          <polygon points="260,36 165,198 355,198" fill="rgba(56,189,248,0.12)" stroke="#7dd3fc" strokeWidth="2.2" />
          <text x="260" y="64" textAnchor="middle" fill="#cbd5e1" fontSize="11" fontWeight="700">A</text>
          {/* Incident white ray */}
          <line x1="40" y1="158" x2="212" y2="118" stroke="#f4f4f5" strokeWidth="3" />
          <text x="72" y="138" fill="#f4f4f5" fontSize="11">Lumière blanche</text>
          {/* Dispersed spectrum inside & emerging */}
          <line x1="212" y1="118" x2="310" y2="122" stroke="#ef4444" strokeWidth="2" />
          <line x1="212" y1="118" x2="318" y2="136" stroke="#22c55e" strokeWidth="2" />
          <line x1="212" y1="118" x2="326" y2="150" stroke="#8b5cf6" strokeWidth="2" />
          <line x1="310" y1="122" x2="470" y2="148" stroke="#ef4444" strokeWidth="2.6" />
          <line x1="318" y1="136" x2="470" y2="174" stroke="#22c55e" strokeWidth="2.4" />
          <line x1="326" y1="150" x2="470" y2="202" stroke="#a855f7" strokeWidth="2.6" />
          <text x="474" y="150" fill="#fca5a5" fontSize="10.5">Rouge (λ≈750 nm)</text>
          <text x="474" y="205" fill="#d8b4fe" fontSize="10.5">Violet (λ≈400 nm)</text>
        </svg>
      </div>
    );
  }

  if (preset === "telescope") {
    return wrapWithFullscreen(
      <div className="my-3 overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0c0d10] p-4 shadow-[0_12px_32px_-14px_rgba(0,0,0,0.9)]">
        <div className="mb-2.5 flex items-center justify-between border-b border-white/[0.07] pb-2 pr-8">
          <span className="text-[11px] font-medium text-sky-300">Optique · Lunette astronomique afocale</span>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] text-amber-300">G = f&apos;₁ / f&apos;₂</span>
            {!isFullscreen && <ScienceFullscreenButton isFullscreen={false} onClick={toggleFullscreen} />}
          </div>
        </div>
        <svg width="520" height="235" viewBox="0 0 520 235" className="h-auto w-full rounded-xl bg-[#08090c]">
          <line x1="20" y1="120" x2="500" y2="120" stroke="rgba(255,255,255,0.3)" strokeWidth="1.2" />
          {/* L1 Objectif */}
          <line x1="135" y1="32" x2="135" y2="208" stroke="#38bdf8" strokeWidth="2.5" />
          <text x="135" y="224" textAnchor="middle" fill="#7dd3fc" fontSize="11" fontWeight="700">L₁ (Objectif)</text>
          {/* L2 Oculaire */}
          <line x1="385" y1="48" x2="385" y2="192" stroke="#34d399" strokeWidth="2.5" />
          <text x="385" y="224" textAnchor="middle" fill="#6ee7b7" fontSize="11" fontWeight="700">L₂ (Oculaire)</text>
          {/* Shared focal plane F'1 = F2 */}
          <line x1="305" y1="45" x2="305" y2="195" stroke="#fbbf24" strokeDasharray="4 4" strokeWidth="1.4" />
          <circle cx="305" cy="120" r="3.5" fill="#fbbf24" />
          <text x="305" y="138" textAnchor="middle" fill="#fbbf24" fontSize="10.5" fontWeight="700">F&apos;₁ = F₂</text>
          {/* Parallel beam with angle theta */}
          <polyline points="35,70 135,88 305,148 385,172 475,134" fill="none" stroke="#fb923c" strokeWidth="2" />
          <polyline points="35,102 135,120 305,148 385,160 475,122" fill="none" stroke="#c084fc" strokeWidth="1.8" />
          <text x="58" y="64" fill="#fdba74" fontSize="10.5">θ</text>
          <text x="448" y="114" fill="#d8b4fe" fontSize="10.5">θ&apos; = G·θ</text>
        </svg>
      </div>
    );
  }

  if (preset === "diffraction") {
    const pts: string[] = [];
    for (let x = -180; x <= 180; x += 3) {
      const u = (x / 46) * slitMm;
      const sinc = Math.abs(u) < 0.01 ? 1 : Math.sin(u) / u;
      const intensity = sinc * sinc;
      pts.push(`${330 + intensity * 125},${120 - x * 0.52}`);
    }
    return wrapWithFullscreen(
      <div className="my-3 overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0c0d10] p-4 shadow-[0_12px_32px_-14px_rgba(0,0,0,0.9)]">
        <div className="mb-2.5 flex items-center justify-between border-b border-white/[0.07] pb-2 pr-8">
          <span className="text-[11px] font-medium text-sky-300">Optique ondulatoire · Diffraction par une fente</span>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] text-amber-300">θ = λ / a</span>
            {!isFullscreen && <ScienceFullscreenButton isFullscreen={false} onClick={toggleFullscreen} />}
          </div>
        </div>
        <svg width="520" height="230" viewBox="0 0 520 230" className="h-auto w-full rounded-xl bg-[#08090c]">
          <line x1="30" y1="120" x2="330" y2="120" stroke="rgba(255,255,255,0.22)" strokeDasharray="4 4" />
          {/* Laser beam */}
          <rect x="28" y="108" width="98" height="24" fill="rgba(251,113,133,0.28)" />
          <text x="68" y="98" textAnchor="middle" fill="#fda4af" fontSize="10.5">Laser λ</text>
          {/* Slit */}
          <line x1="126" y1="26" x2="126" y2={120 - slitMm * 10} stroke="#e4e4e7" strokeWidth="4" />
          <line x1="126" y1={120 + slitMm * 10} x2="126" y2="214" stroke="#e4e4e7" strokeWidth="4" />
          <text x="140" y="38" fill="#cbd5e1" fontSize="10.5">Fente a</text>
          {/* Cone */}
          <line x1="126" y1="120" x2="330" y2={120 - 52 / slitMm} stroke="#fb7185" strokeWidth="1.6" strokeDasharray="5 3" />
          <line x1="126" y1="120" x2="330" y2={120 + 52 / slitMm} stroke="#fb7185" strokeWidth="1.6" strokeDasharray="5 3" />
          <text x="235" y="114" fill="#fbbf24" fontSize="11">θ</text>
          {/* Screen + sinc^2 */}
          <line x1="330" y1="20" x2="330" y2="220" stroke="#71717a" strokeWidth="2.5" />
          <polyline points={pts.join(" ")} fill="none" stroke="#fb7185" strokeWidth="2.4" />
          <text x="415" y="38" textAnchor="middle" fill="#fda4af" fontSize="11" fontWeight="700">L = 2·λ·D / a</text>
        </svg>
        <label className="mt-2.5 flex items-center gap-3 text-[11px] text-white/70">
          <span className="tabular-nums">Largeur de fente relative a : {slitMm.toFixed(1)}</span>
          <input type="range" min={0.6} max={2.4} step={0.1} value={slitMm} onChange={(e) => setSlitMm(Number(e.target.value))} className="flex-1" />
        </label>
      </div>
    );
  }

  if (preset === "lens" || spec.mode === "optics") {
    const cx = 260, cy = 135;
    const f = lensType === "converging" ? Math.abs(fPrime) : -Math.abs(fPrime);
    const oa = -Math.abs(objDist);
    const invOaPrime = 1 / f + 1 / oa;
    const oaPrime = Math.abs(invOaPrime) < 0.0005 ? Infinity : 1 / invOaPrime;
    const ab = 48;
    const gamma = Number.isFinite(oaPrime) ? oaPrime / oa : Infinity;
    const aPrimeBPrime = Number.isFinite(gamma) ? gamma * ab : 0;

    return wrapWithFullscreen(
      <div className="my-3 overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0c0d10] p-4 shadow-[0_12px_32px_-14px_rgba(0,0,0,0.9)]">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-2 pr-8">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-[11px] font-medium text-sky-300">Optique géométrique · Lentille mince</span>
            {spec.title && (
              <>
                <span aria-hidden="true" className="text-white/30">·</span>
                <span className="font-medium text-white">{spec.title}</span>
              </>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {(["converging", "diverging"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setLensType(t)}
                className={`cursor-pointer rounded-md border px-2 py-0.5 text-[10.5px] font-medium ${
                  lensType === t
                    ? "border-sky-400/50 bg-sky-400/15 text-sky-200"
                    : "border-white/10 bg-white/[0.03] text-white/60 hover:text-white"
                }`}
              >
                {t === "converging" ? "Convergente" : "Divergente"}
              </button>
            ))}
            {!isFullscreen && (
              <ScienceFullscreenButton isFullscreen={false} onClick={toggleFullscreen} />
            )}
          </div>
        </div>

        <svg width="520" height="270" viewBox="0 0 520 270" className="h-auto w-full rounded-xl bg-[#08090c]">
          <line x1="16" y1={cy} x2="504" y2={cy} stroke="rgba(255,255,255,0.35)" strokeWidth="1.2" />
          <line x1={cx} y1="30" x2={cx} y2="240" stroke="#38bdf8" strokeWidth="2.4" />
          {lensType === "converging" ? (
            <>
              <polyline points={`${cx - 7},42 ${cx},30 ${cx + 7},42`} fill="none" stroke="#38bdf8" strokeWidth="2" />
              <polyline points={`${cx - 7},228 ${cx},240 ${cx + 7},228`} fill="none" stroke="#38bdf8" strokeWidth="2" />
            </>
          ) : (
            <>
              <polyline points={`${cx - 7},30 ${cx},42 ${cx + 7},30`} fill="none" stroke="#38bdf8" strokeWidth="2" />
              <polyline points={`${cx - 7},240 ${cx},228 ${cx + 7},240`} fill="none" stroke="#38bdf8" strokeWidth="2" />
            </>
          )}
          <circle cx={cx + f} cy={cy} r="3" fill="#fbbf24" />
          <text x={cx + f} y={cy + 16} textAnchor="middle" fill="#fbbf24" fontSize="11">F&apos;</text>
          <circle cx={cx - f} cy={cy} r="3" fill="#fbbf24" />
          <text x={cx - f} y={cy + 16} textAnchor="middle" fill="#fbbf24" fontSize="11">F</text>
          <text x={cx - 10} y={cy + 16} fill="#cbd5e1" fontSize="10">O</text>

          <line x1={cx + oa} y1={cy} x2={cx + oa} y2={cy - ab} stroke="#34d399" strokeWidth="2.6" />
          <polygon points={`${cx + oa - 5},${cy - ab + 8} ${cx + oa},${cy - ab} ${cx + oa + 5},${cy - ab + 8}`} fill="#34d399" />
          <text x={cx + oa - 4} y={cy - ab - 6} fill="#34d399" fontSize="11" fontWeight="600">B</text>
          <text x={cx + oa - 4} y={cy + 15} fill="#34d399" fontSize="11">A</text>

          <line x1={cx + oa} y1={cy - ab} x2={cx} y2={cy - ab} stroke="#fb923c" strokeWidth="1.6" />
          {Number.isFinite(oaPrime) && (
            <>
              <line x1={cx} y1={cy - ab} x2={cx + 220} y2={cy - ab + (ab / f) * 220} stroke="#fb923c" strokeWidth="1.6" />
              <line x1={cx + oa} y1={cy - ab} x2={cx + Math.max(220, oaPrime)} y2={cy - ab + (ab / -oa) * Math.max(220, oaPrime)} stroke="#c084fc" strokeWidth="1.6" />
              {oaPrime < 0 && (
                <line x1={cx} y1={cy - ab} x2={cx + oaPrime} y2={cy - aPrimeBPrime} stroke="#fb923c" strokeWidth="1.4" strokeDasharray="4 3" />
              )}
              {Math.abs(oaPrime) < 250 && (
                <>
                  <line x1={cx + oaPrime} y1={cy} x2={cx + oaPrime} y2={cy - aPrimeBPrime} stroke="#fb7185" strokeWidth="2.4" strokeDasharray={oaPrime < 0 ? "4 3" : undefined} />
                  <text x={cx + oaPrime + 6} y={cy - aPrimeBPrime + (aPrimeBPrime > 0 ? -4 : 12)} fill="#fb7185" fontSize="11" fontWeight="600">B&apos;</text>
                </>
              )}
            </>
          )}
        </svg>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 text-[11px] text-white/70">
          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2">
              <span className="tabular-nums">f&apos; = {Math.abs(f)} mm</span>
              <input type="range" min={40} max={130} value={fPrime} onChange={(e) => setFPrime(Number(e.target.value))} />
            </label>
            <label className="flex items-center gap-2">
              <span className="tabular-nums">|OA| = {Math.abs(oa)} mm</span>
              <input type="range" min={35} max={220} value={objDist} onChange={(e) => setObjDist(Number(e.target.value))} />
            </label>
          </div>
          <span className="font-mono text-white/80 tabular-nums">
            {Number.isFinite(oaPrime)
              ? `OA' = ${oaPrime.toFixed(0)} mm · γ = ${gamma.toFixed(2)} (${oaPrime > 0 ? "réelle" : "virtuelle"})`
              : "Image à l'infini"}
          </span>
        </div>
      </div>
    );
  }

  // Additional Electrical Schemas
  const lbl = spec.labels ?? {};

  return wrapWithFullscreen(
    <div className="my-3 overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0c0d10] p-4 shadow-[0_12px_32px_-14px_rgba(0,0,0,0.9)]">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-2 pr-8">
        <div className="flex items-center gap-2 text-sm">
          <span className="text-[11px] font-medium text-amber-300">Électricité · Schéma normalisé (CEI)</span>
          <span aria-hidden="true" className="text-white/30">·</span>
          <span className="font-medium text-white">{spec.title || `Circuit ${preset.toUpperCase()}`}</span>
        </div>
        <div className="flex items-center gap-1.5">
          {preset === "opamp" && (
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => setOpampInverting(true)} className={`cursor-pointer rounded-md border px-2 py-0.5 text-[10.5px] ${opampInverting ? "border-sky-400/50 bg-sky-400/15 text-sky-200" : "border-white/10 text-white/60"}`}>Inverseur</button>
              <button type="button" onClick={() => setOpampInverting(false)} className={`cursor-pointer rounded-md border px-2 py-0.5 text-[10.5px] ${!opampInverting ? "border-sky-400/50 bg-sky-400/15 text-sky-200" : "border-white/10 text-white/60"}`}>Non-inverseur</button>
            </div>
          )}
          {preset === "switch" && (
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => setSwitchPos("charge")} className={`cursor-pointer rounded-md border px-2 py-0.5 text-[10.5px] ${switchPos === "charge" ? "border-emerald-400/50 bg-emerald-400/15 text-emerald-200" : "border-white/10 text-white/60"}`}>Charge (K→1)</button>
              <button type="button" onClick={() => setSwitchPos("discharge")} className={`cursor-pointer rounded-md border px-2 py-0.5 text-[10.5px] ${switchPos === "discharge" ? "border-amber-400/50 bg-amber-400/15 text-amber-200" : "border-white/10 text-white/60"}`}>Décharge (K→2)</button>
            </div>
          )}
          {!isFullscreen && (
            <ScienceFullscreenButton isFullscreen={false} onClick={toggleFullscreen} />
          )}
        </div>
      </div>

      {preset === "wheatstone" ? (
        <svg width="520" height="245" viewBox="0 0 520 245" className="h-auto w-full rounded-xl bg-[#08090c]">
          <line x1="260" y1="30" x2="120" y2="120" stroke="#e4e4e7" strokeWidth="2" />
          <line x1="260" y1="30" x2="400" y2="120" stroke="#e4e4e7" strokeWidth="2" />
          <line x1="120" y1="120" x2="260" y2="210" stroke="#e4e4e7" strokeWidth="2" />
          <line x1="400" y1="120" x2="260" y2="210" stroke="#e4e4e7" strokeWidth="2" />
          <line x1="120" y1="120" x2="400" y2="120" stroke="#38bdf8" strokeWidth="2" />
          <ResistorSvg x={190} y={75} label="R₁" angleDeg={-32.7} labelSide="top" />
          <ResistorSvg x={330} y={75} label="R₂" angleDeg={32.7} labelSide="top" />
          <ResistorSvg x={190} y={165} label="R₃" angleDeg={32.7} labelSide="bottom" />
          <ResistorSvg x={330} y={165} label="Rₓ" angleDeg={-32.7} labelSide="bottom" />
          <circle cx="260" cy="120" r="16" fill="#0c0d10" stroke="#fbbf24" strokeWidth="2" />
          <text x="260" y="124" textAnchor="middle" fill="#fbbf24" fontSize="11.5" fontWeight="700">G</text>
          <text x="260" y="19" textAnchor="middle" fill="#34d399" fontSize="11">A (+E)</text>
          <text x="260" y="232" textAnchor="middle" fill="#94a3b8" fontSize="11">B (0 V) · Équilibre : R₁·Rₓ = R₂·R₃</text>
        </svg>
      ) : preset === "opamp" ? (
        <svg width="520" height="235" viewBox="0 0 520 235" className="h-auto w-full rounded-xl bg-[#08090c]">
          {/* Triangle AOP */}
          <polygon points="220,75 220,175 335,125" fill="#131620" stroke="#38bdf8" strokeWidth="2.4" />
          <text x="234" y="108" fill="#fb7185" fontSize="14" fontWeight="700">−</text>
          <text x="234" y="152" fill="#34d399" fontSize="14" fontWeight="700">+</text>
          {/* Output + feedback loop */}
          <line x1="335" y1="125" x2="455" y2="125" stroke="#e4e4e7" strokeWidth="2" />
          <polyline points="185,103 185,42 390,42 390,125" fill="none" stroke="#e4e4e7" strokeWidth="2" />
          <ResistorSvg x={285} y={42} label="R₂" />
          {/* Input minus */}
          <line x1="90" y1="103" x2="220" y2="103" stroke="#e4e4e7" strokeWidth="2" />
          <ResistorSvg x={140} y={103} label="R₁" />
          {/* Input plus */}
          <line x1="90" y1="147" x2="220" y2="147" stroke="#e4e4e7" strokeWidth="2" />
          {opampInverting ? (
            <>
              <text x="68" y="107" fill="#fbbf24" fontSize="11.5" fontWeight="700">uₑ</text>
              <line x1="90" y1="147" x2="90" y2="178" stroke="#94a3b8" strokeWidth="2" />
              <line x1="78" y1="178" x2="102" y2="178" stroke="#94a3b8" strokeWidth="2" />
              <text x="260" y="216" textAnchor="middle" fill="#7dd3fc" fontSize="11.5" fontFamily="ui-monospace, monospace">Montage inverseur : uₛ = −(R₂ / R₁)·uₑ</text>
            </>
          ) : (
            <>
              <line x1="90" y1="103" x2="90" y2="178" stroke="#94a3b8" strokeWidth="2" />
              <line x1="78" y1="178" x2="102" y2="178" stroke="#94a3b8" strokeWidth="2" />
              <text x="68" y="151" fill="#34d399" fontSize="11.5" fontWeight="700">uₑ</text>
              <text x="260" y="216" textAnchor="middle" fill="#7dd3fc" fontSize="11.5" fontFamily="ui-monospace, monospace">Non-inverseur : uₛ = (1 + R₂ / R₁)·uₑ</text>
            </>
          )}
          <text x="462" y="129" fill="#38bdf8" fontSize="12" fontWeight="700">uₛ</text>
        </svg>
      ) : preset === "diode" ? (
        <svg width="520" height="220" viewBox="0 0 520 220" className="h-auto w-full rounded-xl bg-[#08090c]">
          <rect x="95" y="45" width="330" height="130" rx="4" fill="none" stroke="rgba(255,255,255,0.75)" strokeWidth="2" />
          <SourceSvg x={95} y={110} label={lbl.source || "E"} />
          <ResistorSvg x={255} y={45} label={lbl.r || "R"} />
          {/* Diode on right branch pointing down */}
          <polygon points="410,96 440,96 425,124" fill="#fb7185" stroke="#fda4af" strokeWidth="1.8" />
          <line x1="410" y1="126" x2="440" y2="126" stroke="#fda4af" strokeWidth="2.4" />
          <text x="454" y="114" fill="#fda4af" fontSize="11" fontWeight="700">Diode / DEL</text>
          <text x="260" y="204" textAnchor="middle" fill="#fbbf24" fontSize="11">I = (E − U_seuil) / R si passant (E &gt; U_seuil)</text>
        </svg>
      ) : preset === "switch" ? (
        <svg width="520" height="220" viewBox="0 0 520 220" className="h-auto w-full rounded-xl bg-[#08090c]">
          <polyline points="95,175 95,45 170,45" fill="none" stroke="rgba(255,255,255,0.75)" strokeWidth="2" />
          <polyline points="220,45 425,45 425,175 95,175" fill="none" stroke="rgba(255,255,255,0.75)" strokeWidth="2" />
          <line x1="205" y1="75" x2="205" y2="175" stroke="#fbbf24" strokeWidth="2" strokeDasharray={switchPos === "discharge" ? undefined : "4 3"} />
          <SourceSvg x={95} y={110} label="E" />
          {/* Switch K */}
          <circle cx="170" cy="45" r="3.5" fill="#34d399" />
          <circle cx="205" cy="75" r="3.5" fill="#fbbf24" />
          <circle cx="220" cy="45" r="3.5" fill="#fff" />
          <line x1="220" y1="45" x2={switchPos === "charge" ? 170 : 205} y2={switchPos === "charge" ? 45 : 75} stroke="#38bdf8" strokeWidth="3" />
          <text x="195" y="27" textAnchor="middle" fill="#38bdf8" fontSize="11" fontWeight="700">K</text>
          <ResistorSvg x={320} y={45} label="R" />
          <CapacitorSvg x={425} y={110} label="C" vertical />
          <text x="260" y="204" textAnchor="middle" fill="#e4e4e7" fontSize="11">
            {switchPos === "charge" ? "Position 1 : Charge u_C(t) = E(1 − e^(−t/τ))" : "Position 2 : Décharge u_C(t) = E·e^(−t/τ), τ = R·C"}
          </text>
        </svg>
      ) : preset === "oscilloscope" ? (() => {
        const pts1: string[] = [];
        const pts2: string[] = [];
        const rad = (oscPhaseDeg * Math.PI) / 180;
        for (let x = 0; x <= 420; x += 4) {
          const t = (x / 420) * Math.PI * 4;
          pts1.push(`${50 + x},${110 - Math.sin(t) * 58}`);
          pts2.push(`${50 + x},${110 - Math.sin(t - rad) * 42}`);
        }
        return (
          <>
            <svg width="520" height="220" viewBox="0 0 520 220" className="h-auto w-full rounded-xl bg-[#08090c]">
              <line x1="50" y1="110" x2="470" y2="110" stroke="rgba(255,255,255,0.22)" />
              <line x1="50" y1="25" x2="50" y2="195" stroke="rgba(255,255,255,0.22)" />
              <polyline points={pts1.join(" ")} fill="none" stroke="#38bdf8" strokeWidth="2.4" />
              <polyline points={pts2.join(" ")} fill="none" stroke="#fbbf24" strokeWidth="2.2" />
              <text x="64" y="28" fill="#38bdf8" fontSize="11">Voie 1 : u₁(t)</text>
              <text x="165" y="28" fill="#fbbf24" fontSize="11">Voie 2 : u₂(t) · Déphasage φ = {oscPhaseDeg}°</text>
            </svg>
            <label className="mt-2.5 flex items-center gap-3 text-[11px] text-white/70">
              <span className="tabular-nums">Déphasage φ : {oscPhaseDeg}°</span>
              <input type="range" min={0} max={180} value={oscPhaseDeg} onChange={(e) => setOscPhaseDeg(Number(e.target.value))} className="flex-1" />
            </label>
          </>
        );
      })() : preset === "transformer" ? (
        <svg width="520" height="220" viewBox="0 0 520 220" className="h-auto w-full rounded-xl bg-[#08090c]">
          <rect x="246" y="45" width="8" height="130" fill="#71717a" />
          <rect x="262" y="45" width="8" height="130" fill="#71717a" />
          <polyline points="95,60 190,60 190,160 95,160" fill="none" stroke="#38bdf8" strokeWidth="2" />
          <polyline points="425,60 326,60 326,160 425,160" fill="none" stroke="#fbbf24" strokeWidth="2" />
          <InductorSvg x={190} y={110} label="N₁" vertical labelSide="left" />
          <InductorSvg x={326} y={110} label="N₂" vertical labelSide="right" />
          <text x="74" y="114" fill="#7dd3fc" fontSize="12" fontWeight="700">U₁</text>
          <text x="436" y="114" fill="#fbbf24" fontSize="12" fontWeight="700">U₂</text>
          <text x="260" y="202" textAnchor="middle" fill="#e4e4e7" fontSize="11.5" fontFamily="ui-monospace, monospace">Transformateur idéal : U₂ / U₁ = N₂ / N₁</text>
        </svg>
      ) : (
        <svg width="520" height="220" viewBox="0 0 520 220" className="h-auto w-full rounded-xl bg-[#08090c]">
          <rect x="95" y="45" width="330" height="130" rx="4" fill="none" stroke="rgba(255,255,255,0.75)" strokeWidth="2" />
          <polygon points="180,40 190,45 180,50" fill="#fbbf24" />
          <text x="185" y="34" textAnchor="middle" fill="#fbbf24" fontSize="11" fontWeight="600" fontFamily="ui-monospace, monospace">
            {lbl.current || "i(t)"}
          </text>
          <SourceSvg x={95} y={110} label={lbl.source || "E"} />
          {preset === "rlc" ? (
            <>
              <ResistorSvg x={232} y={45} label={lbl.r || "R"} />
              <InductorSvg x={342} y={45} label={lbl.l || "L"} />
              <CapacitorSvg x={425} y={110} label={lbl.c || "C"} vertical />
            </>
          ) : preset === "rl" ? (
            <>
              <ResistorSvg x={260} y={45} label={lbl.r || "R"} />
              <InductorSvg x={425} y={110} label={lbl.l || "L"} vertical />
            </>
          ) : preset === "parallel" ? (
            <>
              <line x1="260" y1="45" x2="260" y2="175" stroke="rgba(255,255,255,0.75)" strokeWidth="2" />
              <circle cx="260" cy="45" r="3.5" fill="#fff" />
              <circle cx="260" cy="175" r="3.5" fill="#fff" />
              <ResistorSvg x={260} y={110} label={lbl.r || "R₁"} vertical />
              <ResistorSvg x={425} y={110} label={lbl.c || "R₂"} vertical />
            </>
          ) : preset === "divider" ? (
            <>
              <ResistorSvg x={285} y={45} label={lbl.r || "R₁"} />
              <ResistorSvg x={425} y={110} label={lbl.c || "R₂"} vertical />
            </>
          ) : preset === "series" ? (
            <>
              <ResistorSvg x={260} y={45} label={lbl.r || "R₁"} />
              <ResistorSvg x={425} y={110} label={lbl.c || "R₂"} vertical />
            </>
          ) : (
            <>
              <ResistorSvg x={260} y={45} label={lbl.r || "R"} />
              <CapacitorSvg x={425} y={110} label={lbl.c || "C"} vertical />
            </>
          )}
          <line x1="150" y1="196" x2="370" y2="196" stroke="#38bdf8" strokeWidth="1.5" />
          <polygon points="370,192 380,196 370,200" fill="#38bdf8" />
          <text x="260" y="211" textAnchor="middle" fill="#7dd3fc" fontSize="11" fontFamily="ui-monospace, monospace">
            {lbl.u || "u(t)"}
          </text>
        </svg>
      )}
    </div>
  );
});
