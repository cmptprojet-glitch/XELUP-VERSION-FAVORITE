"use client";

import React, { useMemo, useState } from "react";
import {
  ScienceFullscreenButton,
  ScienceFullscreenPortal,
  useScienceFullscreen,
} from "./ScienceFullscreenButton";

type SchemaKind =
  | "forces"
  | "energy"
  | "reaction-energy"
  | "predominance"
  | "battery"
  | "fresnel"
  | "pv"
  | "waves"
  | "cram"
  | "titration-setup"
  | "projectile"
  | "pendulum"
  | "doppler"
  | "radioactivity"
  | "magnetic"
  | "archimedes"
  | "newman"
  | "distillation"
  | "reflux"
  | "ccm"
  | "electrolysis";

interface PhysicsChemSpec {
  kind: SchemaKind;
  title?: string;
  caption?: string;
  angleDeg?: number;
  pKa?: number;
  acid?: string;
  base?: string;
  exo?: boolean;
  ea?: string;
  dh?: string;
  anode?: string;
  cathode?: string;
  phaseDeg?: number;
}

function detectKind(raw: string, fallbackKind?: SchemaKind): SchemaKind {
  const low = raw.toLowerCase();
  if (low.includes("projectil") || low.includes("balistiq") || low.includes("parabol")) return "projectile";
  if (low.includes("pendul")) return "pendulum";
  if (low.includes("doppler")) return "doppler";
  if (low.includes("radioact") || low.includes("decay") || low.includes("demi-vie") || low.includes("decroissan")) return "radioactivity";
  if (low.includes("magnet") || low.includes("lorentz") || low.includes("laplace")) return "magnetic";
  if (low.includes("archimed") || low.includes("poussee") || low.includes("hydrostat")) return "archimedes";
  if (low.includes("newman") || low.includes("conform")) return "newman";
  if (low.includes("distill")) return "distillation";
  if (low.includes("reflux")) return "reflux";
  if (low.includes("ccm") || low.includes("chromatog") || low.includes("elution")) return "ccm";
  if (low.includes("electroly")) return "electrolysis";
  if (low.includes("predom") || low.includes("pka")) return "predominance";
  if (low.includes("reaction-energy") || low.includes("activation") || low.includes("enthalp") || low.includes("exo") || low.includes("endo")) return "reaction-energy";
  if (low.includes("battery") || low.includes("pile") || low.includes("daniell") || low.includes("anode")) return "battery";
  if (low.includes("fresnel") || low.includes("phase")) return "fresnel";
  if (low.includes("carnot") || low.includes("thermo") || low.includes("clapeyron") || low.includes("pv")) return "pv";
  if (low.includes("onde") || low.includes("wave") || low.includes("interfer") || low.includes("diffract")) return "waves";
  if (low.includes("cram") || low.includes("chiral") || low.includes("tetra")) return "cram";
  if (low.includes("titrage") || low.includes("burette") || low.includes("erlenmeyer") || low.includes("setup")) return "titration-setup";
  if (low.includes("mecanique") || low.includes("energy") || low.includes("ec") || low.includes("ep")) return "energy";
  if (low.includes("force") || low.includes("inclin") || low.includes("poids")) return "forces";
  return fallbackKind || "forces";
}

function parseSchemaSpec(raw: string, fallbackKind?: SchemaKind): PhysicsChemSpec {
  const trimmed = raw.trim();
  if (trimmed.startsWith("{")) {
    try {
      const obj = JSON.parse(trimmed.replace(/,\s*([}\]])/g, "$1")) as Partial<PhysicsChemSpec> & { preset?: string; mode?: string };
      const k = (obj.kind || obj.preset || obj.mode) as string | undefined;
      return {
        ...obj,
        kind: k ? detectKind(k, fallbackKind) : detectKind(trimmed, fallbackKind),
      };
    } catch {
      // fall through
    }
  }
  return { kind: detectKind(trimmed, fallbackKind), title: trimmed || undefined };
}

function ArrowHeadDefs() {
  return (
    <defs>
      {[
        ["arr-sky", "#38bdf8"],
        ["arr-amber", "#fbbf24"],
        ["arr-emerald", "#34d399"],
        ["arr-rose", "#fb7185"],
        ["arr-purple", "#c084fc"],
        ["arr-white", "#e4e4e7"],
      ].map(([id, col]) => (
        <marker key={id} id={id} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill={col} />
        </marker>
      ))}
    </defs>
  );
}

export const PhysicsChemSchemaCard = React.memo(function PhysicsChemSchemaCard({
  code,
  defaultKind,
}: {
  code: string;
  defaultKind?: SchemaKind;
}) {
  const spec = useMemo(() => parseSchemaSpec(code, defaultKind), [code, defaultKind]);
  const [slopeDeg, setSlopeDeg] = useState(spec.angleDeg ?? 28);
  const [pKa, setPKa] = useState(spec.pKa ?? 4.8);
  const [phaseDeg, setPhaseDeg] = useState(spec.phaseDeg ?? 45);
  const [isExo, setIsExo] = useState(spec.exo !== false);
  const [launchDeg, setLaunchDeg] = useState(45);
  const [dopplerRatio, setDopplerRatio] = useState(0.42);
  const [newmanAngle, setNewmanAngle] = useState(60);
  const { isFullscreen, toggleFullscreen, closeFullscreen } = useScienceFullscreen();

  const metaTitle: Record<SchemaKind, { tag: string; name: string }> = {
    forces: { tag: "Physique · Dynamique", name: "Bilan des forces (plan incliné)" },
    energy: { tag: "Physique · Énergie", name: "Conservation de l'énergie mécanique" },
    "reaction-energy": { tag: "Chimie · Cinétique / Thermo", name: "Profil énergétique de réaction" },
    predominance: { tag: "Chimie · Acide-Base", name: "Diagramme de prédominance" },
    battery: { tag: "Chimie · Électrochimie", name: "Pile électrochimique (Daniell)" },
    fresnel: { tag: "Physique · Oscillations", name: "Diagramme de Fresnel" },
    pv: { tag: "Physique · Thermodynamique", name: "Diagramme de Clapeyron (P, V)" },
    waves: { tag: "Physique · Ondes", name: "Superposition & interférences" },
    cram: { tag: "Chimie organique · Stéréochimie", name: "Représentation de Cram" },
    "titration-setup": { tag: "Chimie · Expérience", name: "Montage de titrage pH-métrique" },
    projectile: { tag: "Physique · Cinématique", name: "Chute libre parabolique (balistique)" },
    pendulum: { tag: "Physique · Mécanique", name: "Oscillateur : pendule simple" },
    doppler: { tag: "Physique · Ondes", name: "Effet Doppler-Fizeau" },
    radioactivity: { tag: "Physique · Nucléaire", name: "Décroissance radioactive N(t)" },
    magnetic: { tag: "Physique · Électromagnétisme", name: "Force magnétique de Lorentz / Laplace" },
    archimedes: { tag: "Physique · Statique des fluides", name: "Poussée d'Archimède & hydrostatique" },
    newman: { tag: "Chimie organique · Conformations", name: "Projection de Newman" },
    distillation: { tag: "Chimie · Synthèse & séparation", name: "Montage de distillation fractionnée" },
    reflux: { tag: "Chimie · Synthèse organique", name: "Montage de chauffage à reflux" },
    ccm: { tag: "Chimie · Analyse", name: "Chromatographie sur couche mince (CCM)" },
    electrolysis: { tag: "Chimie · Électrochimie", name: "Cellule d'électrolyse (transformation forcée)" },
  };

  const info = metaTitle[spec.kind];

  const renderSchema = (fullscreenView: boolean) => (
    <div className="my-3 overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0c0d10] p-4 shadow-[0_12px_32px_-14px_rgba(0,0,0,0.9)]">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-2 pr-8">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-[11px] font-medium text-amber-300">{info.tag}</span>
          <span aria-hidden="true" className="text-white/30">·</span>
          <span className="font-semibold text-white">{spec.title || info.name}</span>
        </div>
        <div className="flex items-center gap-1.5">
          {spec.kind === "reaction-energy" && (
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => setIsExo(true)} className={`cursor-pointer rounded-md border px-2 py-0.5 text-[10.5px] ${isExo ? "border-emerald-400/50 bg-emerald-400/15 text-emerald-200" : "border-white/10 text-white/60"}`}>Exothermique</button>
              <button type="button" onClick={() => setIsExo(false)} className={`cursor-pointer rounded-md border px-2 py-0.5 text-[10.5px] ${!isExo ? "border-rose-400/50 bg-rose-400/15 text-rose-200" : "border-white/10 text-white/60"}`}>Endothermique</button>
            </div>
          )}
          {!fullscreenView && (
            <ScienceFullscreenButton isFullscreen={false} onClick={toggleFullscreen} />
          )}
        </div>
      </div>

      {/* FORCES */}
      {spec.kind === "forces" && (() => {
        const rad = (slopeDeg * Math.PI) / 180;
        const bx = 260, by = 148;
        const ux = Math.cos(rad), uy = -Math.sin(rad);
        const nx = -Math.sin(rad), ny = -Math.cos(rad);
        return (
          <>
            <svg width="520" height="255" viewBox="0 0 520 255" className="h-auto w-full rounded-xl border border-white/[0.06] bg-[#08090c]">
              <ArrowHeadDefs />
              <line x1="70" y1="215" x2="450" y2="215" stroke="rgba(255,255,255,0.22)" strokeWidth="1.5" />
              <polygon points={`90,215 415,215 415,${215 - 325 * Math.tan(rad)}`} fill="rgba(255,255,255,0.04)" stroke="rgba(255,255,255,0.4)" strokeWidth="1.6" />
              <path d={`M 140 215 A 50 50 0 0 0 ${90 + 50 * Math.cos(rad)} ${215 - 50 * Math.sin(rad)}`} fill="none" stroke="#fbbf24" strokeWidth="1.6" />
              <text x="148" y="206" fill="#fbbf24" fontSize="11.5" fontWeight="600">α = {slopeDeg}°</text>
              <g transform={`translate(${bx},${by}) rotate(${-slopeDeg})`}>
                <rect x="-26" y="-36" width="52" height="36" rx="4" fill="#181b24" stroke="#e4e4e7" strokeWidth="1.8" />
                <text x="0" y="-14" textAnchor="middle" fill="#e4e4e7" fontSize="12" fontWeight="700">m</text>
              </g>
              <circle cx={bx + nx * 18} cy={by + ny * 18} r="3" fill="#fff" />
              <line x1={bx + nx * 18} y1={by + ny * 18} x2={bx + nx * 18} y2={by + ny * 18 + 82} stroke="#fb7185" strokeWidth="2.4" markerEnd="url(#arr-rose)" />
              <text x={bx + nx * 18 + 8} y={by + ny * 18 + 80} fill="#fb7185" fontSize="12" fontWeight="700">P = m·g</text>
              <line x1={bx + nx * 18} y1={by + ny * 18} x2={bx + nx * 18 + nx * 72 * Math.cos(rad)} y2={by + ny * 18 + ny * 72 * Math.cos(rad)} stroke="#38bdf8" strokeWidth="2.4" markerEnd="url(#arr-sky)" />
              <text x={bx + nx * 18 + nx * 78 * Math.cos(rad) - 18} y={by + ny * 18 + ny * 78 * Math.cos(rad)} fill="#38bdf8" fontSize="12" fontWeight="700">R_N</text>
              <line x1={bx + nx * 18} y1={by + ny * 18} x2={bx + nx * 18 + ux * 58} y2={by + ny * 18 + uy * 58} stroke="#34d399" strokeWidth="2.2" markerEnd="url(#arr-emerald)" />
              <text x={bx + nx * 18 + ux * 64} y={by + ny * 18 + uy * 64} fill="#34d399" fontSize="12" fontWeight="700">f</text>
            </svg>
            <label className="mt-2.5 flex items-center gap-3 text-[11px] text-white/70">
              <span className="tabular-nums">Angle du plan α : {slopeDeg}°</span>
              <input type="range" min={10} max={45} value={slopeDeg} onChange={(e) => setSlopeDeg(Number(e.target.value))} className="flex-1" />
            </label>
          </>
        );
      })()}

      {/* PROJECTILE */}
      {spec.kind === "projectile" && (() => {
        const rad = (launchDeg * Math.PI) / 180;
        const v0 = 19.5;
        const ox = 58, oy = 202;
        const pts: string[] = [];
        const tFlight = (2 * v0 * Math.sin(rad)) / 9.81;
        for (let i = 0; i <= 40; i++) {
          const t = (i / 40) * tFlight;
          const px = ox + v0 * Math.cos(rad) * t * 9.5;
          const py = oy - (v0 * Math.sin(rad) * t - 0.5 * 9.81 * t * t) * 9.5;
          pts.push(`${px.toFixed(1)},${py.toFixed(1)}`);
        }
        const xPeak = ox + v0 * Math.cos(rad) * (tFlight / 2) * 9.5;
        const yPeak = oy - ((v0 * Math.sin(rad)) ** 2 / (2 * 9.81)) * 9.5;
        return (
          <>
            <svg width="520" height="240" viewBox="0 0 520 240" className="h-auto w-full rounded-xl border border-white/[0.06] bg-[#08090c]">
              <ArrowHeadDefs />
              <line x1="40" y1={oy} x2="485" y2={oy} stroke="#e4e4e7" strokeWidth="1.5" markerEnd="url(#arr-white)" />
              <line x1={ox} y1={oy + 12} x2={ox} y2="24" stroke="#e4e4e7" strokeWidth="1.5" markerEnd="url(#arr-white)" />
              <text x="490" y={oy + 4} fill="#cbd5e1" fontSize="11">x</text>
              <text x={ox - 16} y="28" fill="#cbd5e1" fontSize="11">y</text>
              <polyline points={pts.join(" ")} fill="none" stroke="#38bdf8" strokeWidth="2.6" />
              <line x1={ox} y1={oy} x2={ox + 68 * Math.cos(rad)} y2={oy - 68 * Math.sin(rad)} stroke="#fbbf24" strokeWidth="2.4" markerEnd="url(#arr-amber)" />
              <text x={ox + 72 * Math.cos(rad)} y={oy - 72 * Math.sin(rad)} fill="#fbbf24" fontSize="11.5" fontWeight="700">v₀ (α={launchDeg}°)</text>
              <line x1={xPeak} y1={oy} x2={xPeak} y2={yPeak} stroke="#34d399" strokeDasharray="4 4" strokeWidth="1.5" />
              <line x1={xPeak} y1={yPeak} x2={xPeak + 42} y2={yPeak} stroke="#34d399" strokeWidth="2" markerEnd="url(#arr-emerald)" />
              <text x={xPeak} y={yPeak - 8} textAnchor="middle" fill="#6ee7b7" fontSize="10.5">Flèche (v_y = 0)</text>
              <line x1="448" y1="36" x2="448" y2="76" stroke="#fb7185" strokeWidth="2.2" markerEnd="url(#arr-rose)" />
              <text x="458" y="60" fill="#fb7185" fontSize="11.5" fontWeight="700">g</text>
            </svg>
            <label className="mt-2.5 flex items-center gap-3 text-[11px] text-white/70">
              <span className="tabular-nums">Angle de tir α : {launchDeg}°</span>
              <input type="range" min={18} max={75} value={launchDeg} onChange={(e) => setLaunchDeg(Number(e.target.value))} className="flex-1" />
            </label>
          </>
        );
      })()}

      {/* PENDULUM */}
      {spec.kind === "pendulum" && (
        <svg width="520" height="240" viewBox="0 0 520 240" className="h-auto w-full rounded-xl border border-white/[0.06] bg-[#08090c]">
          <ArrowHeadDefs />
          <line x1="170" y1="26" x2="350" y2="26" stroke="#71717a" strokeWidth="4" />
          <line x1="260" y1="26" x2="260" y2="215" stroke="rgba(255,255,255,0.28)" strokeDasharray="4 4" />
          <path d="M 165 168 A 145 145 0 0 0 355 168" fill="none" stroke="rgba(56,189,248,0.3)" strokeDasharray="4 3" />
          <line x1="260" y1="26" x2="345" y2="150" stroke="#e4e4e7" strokeWidth="2.2" />
          <path d="M 260 72 A 46 46 0 0 0 286 64" fill="none" stroke="#fbbf24" strokeWidth="1.8" />
          <text x="275" y="88" fill="#fbbf24" fontSize="11.5" fontWeight="700">θ</text>
          <circle cx="345" cy="150" r="14" fill="#181b24" stroke="#38bdf8" strokeWidth="2.2" />
          <text x="345" y="154" textAnchor="middle" fill="#fff" fontSize="11" fontWeight="700">m</text>
          <line x1="345" y1="150" x2="345" y2="212" stroke="#fb7185" strokeWidth="2.2" markerEnd="url(#arr-rose)" />
          <text x="354" y="210" fill="#fb7185" fontSize="11.5" fontWeight="700">P = m·g</text>
          <line x1="345" y1="150" x2="310" y2="98" stroke="#34d399" strokeWidth="2.2" markerEnd="url(#arr-emerald)" />
          <text x="296" y="112" fill="#34d399" fontSize="11.5" fontWeight="700">T</text>
          <text x="260" y="228" textAnchor="middle" fill="#cbd5e1" fontSize="11" fontFamily="ui-monospace, monospace">T₀ = 2π·√(ℓ / g)</text>
        </svg>
      )}

      {/* DOPPLER */}
      {spec.kind === "doppler" && (
        <>
          <svg width="520" height="230" viewBox="0 0 520 230" className="h-auto w-full rounded-xl border border-white/[0.06] bg-[#08090c]">
            <ArrowHeadDefs />
            {[1, 2, 3, 4].map((k) => {
              const r = k * 25;
              const cx = 260 + (4 - k) * dopplerRatio * 24;
              return <circle key={k} cx={cx} cy="115" r={r} fill="none" stroke="#38bdf8" strokeOpacity={0.35 + k * 0.14} strokeWidth="1.8" />;
            })}
            <circle cx={260 + 4 * dopplerRatio * 24} cy="115" r="7" fill="#fbbf24" />
            <line x1={260 + 4 * dopplerRatio * 24} y1="115" x2={300 + 4 * dopplerRatio * 24} y2="115" stroke="#fbbf24" strokeWidth="2" markerEnd="url(#arr-amber)" />
            <text x="64" y="34" fill="#fb7185" fontSize="11.5" fontWeight="700">λ&apos; augmentée (décalage rouge)</text>
            <text x="330" y="34" fill="#34d399" fontSize="11.5" fontWeight="700">λ&apos; comprimée (f&apos; &gt; f)</text>
          </svg>
          <label className="mt-2.5 flex items-center gap-3 text-[11px] text-white/70">
            <span className="tabular-nums">Vitesse source v_s / c : {dopplerRatio.toFixed(2)}</span>
            <input type="range" min={0} max={0.85} step={0.05} value={dopplerRatio} onChange={(e) => setDopplerRatio(Number(e.target.value))} className="flex-1" />
          </label>
        </>
      )}

      {/* RADIOACTIVITY */}
      {spec.kind === "radioactivity" && (() => {
        const pts: string[] = [];
        for (let t = 0; t <= 380; t += 6) {
          const x = 65 + t;
          const frac = Math.pow(0.5, t / 95);
          pts.push(`${x},${195 - frac * 150}`);
        }
        return (
          <svg width="520" height="235" viewBox="0 0 520 235" className="h-auto w-full rounded-xl border border-white/[0.06] bg-[#08090c]">
            <ArrowHeadDefs />
            <line x1="65" y1="195" x2="480" y2="195" stroke="#e4e4e7" strokeWidth="1.5" markerEnd="url(#arr-white)" />
            <line x1="65" y1="195" x2="65" y2="25" stroke="#e4e4e7" strokeWidth="1.5" markerEnd="url(#arr-white)" />
            <polyline points={pts.join(" ")} fill="none" stroke="#34d399" strokeWidth="2.6" />
            {[1, 2, 3].map((n) => {
              const x = 65 + n * 95;
              const y = 195 - Math.pow(0.5, n) * 150;
              return (
                <g key={n}>
                  <line x1="65" y1={y} x2={x} y2={y} stroke="#fbbf24" strokeDasharray="4 3" />
                  <line x1={x} y1={y} x2={x} y2="195" stroke="#fbbf24" strokeDasharray="4 3" />
                  <circle cx={x} cy={y} r="3.5" fill="#fbbf24" />
                  <text x={x} y="212" textAnchor="middle" fill="#fbbf24" fontSize="10.5">{n === 1 ? "t₁/₂" : `${n}·t₁/₂`}</text>
                </g>
              );
            })}
            <text x="58" y="49" textAnchor="end" fill="#e4e4e7" fontSize="11">N₀</text>
            <text x="58" y="124" textAnchor="end" fill="#fbbf24" fontSize="10.5">N₀/2</text>
            <text x="340" y="68" fill="#6ee7b7" fontSize="12" fontWeight="700">N(t) = N₀·e^(−λt)</text>
          </svg>
        );
      })()}

      {/* MAGNETIC LORENTZ / LAPLACE */}
      {spec.kind === "magnetic" && (
        <svg width="520" height="230" viewBox="0 0 520 230" className="h-auto w-full rounded-xl border border-white/[0.06] bg-[#08090c]">
          <ArrowHeadDefs />
          {[110, 210, 310, 410].map((cx) =>
            [60, 120, 180].map((cy) => (
              <g key={`${cx}-${cy}`} opacity="0.45">
                <circle cx={cx} cy={cy} r="9" fill="none" stroke="#38bdf8" strokeWidth="1.2" />
                <line x1={cx - 4} y1={cy - 4} x2={cx + 4} y2={cy + 4} stroke="#38bdf8" strokeWidth="1.2" />
                <line x1={cx - 4} y1={cy + 4} x2={cx + 4} y2={cy - 4} stroke="#38bdf8" strokeWidth="1.2" />
              </g>
            ))
          )}
          <text x="455" y="42" fill="#7dd3fc" fontSize="12" fontWeight="700">B (entrant ⊗)</text>
          <path d="M 100 175 Q 250 175 340 52" fill="none" stroke="rgba(251,191,36,0.45)" strokeDasharray="5 4" strokeWidth="2" />
          <circle cx="245" cy="145" r="9" fill="#fbbf24" />
          <text x="245" y="149" textAnchor="middle" fill="#111" fontSize="10" fontWeight="700">q⁺</text>
          <line x1="245" y1="145" x2="325" y2="118" stroke="#34d399" strokeWidth="2.5" markerEnd="url(#arr-emerald)" />
          <text x="332" y="118" fill="#34d399" fontSize="12" fontWeight="700">v</text>
          <line x1="245" y1="145" x2="218" y2="62" stroke="#fb7185" strokeWidth="2.5" markerEnd="url(#arr-rose)" />
          <text x="210" y="55" fill="#fb7185" fontSize="12" fontWeight="700">F = q·v ∧ B</text>
        </svg>
      )}

      {/* ARCHIMEDES BUOYANCY */}
      {spec.kind === "archimedes" && (
        <svg width="520" height="235" viewBox="0 0 520 235" className="h-auto w-full rounded-xl border border-white/[0.06] bg-[#08090c]">
          <ArrowHeadDefs />
          <rect x="135" y="42" width="250" height="170" fill="none" stroke="#e4e4e7" strokeWidth="2" />
          <rect x="137" y="88" width="246" height="122" fill="rgba(56,189,248,0.16)" />
          <rect x="225" y="102" width="70" height="58" rx="4" fill="#1f2430" stroke="#e4e4e7" strokeWidth="2" />
          <circle cx="260" cy="131" r="3" fill="#fff" />
          <line x1="260" y1="131" x2="260" y2="56" stroke="#34d399" strokeWidth="2.6" markerEnd="url(#arr-emerald)" />
          <text x="270" y="64" fill="#34d399" fontSize="11.5" fontWeight="700">Π_A = ρ_fluide·V_imm·g</text>
          <line x1="260" y1="131" x2="260" y2="202" stroke="#fb7185" strokeWidth="2.6" markerEnd="url(#arr-rose)" />
          <text x="270" y="198" fill="#fb7185" fontSize="11.5" fontWeight="700">P = m·g</text>
          <text x="148" y="106" fill="#7dd3fc" fontSize="11">Fluide (ρ)</text>
        </svg>
      )}

      {/* NEWMAN PROJECTION */}
      {spec.kind === "newman" && (() => {
        const cx = 260, cy = 120, r = 48;
        const frontAngles = [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6];
        const backOffset = (newmanAngle * Math.PI) / 180;
        const frontLabels = ["CH₃", "H", "H"];
        const backLabels = ["CH₃", "H", "H"];
        return (
          <>
            <svg width="520" height="235" viewBox="0 0 520 235" className="h-auto w-full rounded-xl border border-white/[0.06] bg-[#08090c]">
              <circle cx={cx} cy={cy} r={r} fill="#12141b" stroke="#94a3b8" strokeWidth="2" />
              {frontAngles.map((a, i) => {
                const ba = a + backOffset;
                return (
                  <g key={`b-${i}`}>
                    <line x1={cx + Math.cos(ba) * r} y1={cy + Math.sin(ba) * r} x2={cx + Math.cos(ba) * (r + 42)} y2={cy + Math.sin(ba) * (r + 42)} stroke="#fbbf24" strokeWidth="2.4" />
                    <text x={cx + Math.cos(ba) * (r + 56)} y={cy + Math.sin(ba) * (r + 56) + 4} textAnchor="middle" fill="#fbbf24" fontSize="12" fontWeight="700">{backLabels[i]}</text>
                  </g>
                );
              })}
              {frontAngles.map((a, i) => (
                <g key={`f-${i}`}>
                  <line x1={cx} y1={cy} x2={cx + Math.cos(a) * 86} y2={cy + Math.sin(a) * 86} stroke="#38bdf8" strokeWidth="2.8" />
                  <text x={cx + Math.cos(a) * 100} y={cy + Math.sin(a) * 100 + 4} textAnchor="middle" fill="#7dd3fc" fontSize="12" fontWeight="700">{frontLabels[i]}</text>
                </g>
              ))}
              <circle cx={cx} cy={cy} r="4.5" fill="#38bdf8" />
              <text x="26" y="34" fill="#7dd3fc" fontSize="11">Carbone avant (C₁)</text>
              <text x="26" y="52" fill="#fbbf24" fontSize="11">Carbone arrière (C₂)</text>
            </svg>
            <label className="mt-2.5 flex items-center gap-3 text-[11px] text-white/70">
              <span className="tabular-nums">Angle dièdre θ : {newmanAngle}° ({newmanAngle % 120 === 0 ? "Éclipsée (instable)" : Math.abs((newmanAngle % 120) - 60) < 10 ? "Décalée (stable)" : "Intermédiaire"})</span>
              <input type="range" min={0} max={180} step={15} value={newmanAngle} onChange={(e) => setNewmanAngle(Number(e.target.value))} className="flex-1" />
            </label>
          </>
        );
      })()}

      {/* DISTILLATION */}
      {spec.kind === "distillation" && (
        <svg width="520" height="250" viewBox="0 0 520 250" className="h-auto w-full rounded-xl border border-white/[0.06] bg-[#08090c]">
          <rect x="65" y="182" width="80" height="44" rx="8" fill="#181b24" stroke="#fb7185" strokeWidth="1.8" />
          <circle cx="105" cy="162" r="28" fill="rgba(56,189,248,0.16)" stroke="#e4e4e7" strokeWidth="1.8" />
          <rect x="97" y="66" width="16" height="68" fill="none" stroke="#e4e4e7" strokeWidth="1.8" />
          <line x1="105" y1="24" x2="105" y2="78" stroke="#fbbf24" strokeWidth="2.4" />
          <polyline points="113,74 175,74 335,148" fill="none" stroke="#e4e4e7" strokeWidth="2" />
          <polygon points="195,70 305,120 295,142 185,92" fill="rgba(56,189,248,0.16)" stroke="#38bdf8" strokeWidth="1.5" />
          <path d="M 355 155 L 345 224 L 415 224 L 405 155 Z" fill="rgba(52,211,153,0.16)" stroke="#34d399" strokeWidth="1.8" />
          <text x="105" y="242" textAnchor="middle" fill="#fda4af" fontSize="10.5">Chauffe-ballon</text>
          <text x="135" y="42" fill="#fbbf24" fontSize="10.5">Thermomètre</text>
          <text x="255" y="76" fill="#7dd3fc" fontSize="10.5">Réfrigérant à eau</text>
          <text x="380" y="242" textAnchor="middle" fill="#6ee7b7" fontSize="10.5">Distillat</text>
        </svg>
      )}

      {/* REFLUX HEATING */}
      {spec.kind === "reflux" && (
        <svg width="520" height="255" viewBox="0 0 520 255" className="h-auto w-full rounded-xl border border-white/[0.06] bg-[#08090c]">
          <ArrowHeadDefs />
          <rect x="200" y="192" width="120" height="40" rx="8" fill="#181b24" stroke="#fb7185" strokeWidth="1.8" />
          <circle cx="260" cy="170" r="34" fill="rgba(251,146,60,0.18)" stroke="#e4e4e7" strokeWidth="1.8" />
          <rect x="242" y="32" width="36" height="106" rx="8" fill="rgba(56,189,248,0.12)" stroke="#38bdf8" strokeWidth="1.6" />
          <line x1="254" y1="32" x2="254" y2="140" stroke="#e4e4e7" strokeWidth="1.5" />
          <line x1="266" y1="32" x2="266" y2="140" stroke="#e4e4e7" strokeWidth="1.5" />
          <line x1="335" y1="122" x2="282" y2="122" stroke="#38bdf8" strokeWidth="2" markerEnd="url(#arr-sky)" />
          <line x1="278" y1="46" x2="335" y2="46" stroke="#fb7185" strokeWidth="2" markerEnd="url(#arr-rose)" />
          <text x="342" y="126" fill="#7dd3fc" fontSize="11">Entrée eau froide (bas)</text>
          <text x="342" y="50" fill="#fda4af" fontSize="11">Sortie eau (haut)</text>
          <text x="260" y="246" textAnchor="middle" fill="#cbd5e1" fontSize="11">Chauffe-ballon + pierre ponce · Sans perte de matière</text>
        </svg>
      )}

      {/* CCM CHROMATOGRAPHY */}
      {spec.kind === "ccm" && (
        <svg width="520" height="240" viewBox="0 0 520 240" className="h-auto w-full rounded-xl border border-white/[0.06] bg-[#08090c]">
          <rect x="145" y="26" width="230" height="186" rx="6" fill="#141720" stroke="#e4e4e7" strokeWidth="1.8" />
          <line x1="145" y1="48" x2="375" y2="48" stroke="#38bdf8" strokeDasharray="5 3" strokeWidth="1.6" />
          <text x="385" y="52" fill="#7dd3fc" fontSize="11">Front d&apos;éluant (H)</text>
          <line x1="145" y1="184" x2="375" y2="184" stroke="#94a3b8" strokeWidth="1.4" />
          <text x="385" y="188" fill="#cbd5e1" fontSize="11">Ligne de dépôt</text>
          <circle cx="200" cy="96" r="7" fill="#fbbf24" />
          <circle cx="260" cy="138" r="7" fill="#34d399" />
          <circle cx="320" cy="96" r="7" fill="#fbbf24" />
          <circle cx="320" cy="138" r="7" fill="#34d399" />
          <text x="200" y="204" textAnchor="middle" fill="#fbbf24" fontSize="10.5">A</text>
          <text x="260" y="204" textAnchor="middle" fill="#34d399" fontSize="10.5">B</text>
          <text x="320" y="204" textAnchor="middle" fill="#e4e4e7" fontSize="10.5">Mélange</text>
          <text x="72" y="120" textAnchor="middle" fill="#fbbf24" fontSize="11.5" fontWeight="700">R_f = h / H</text>
        </svg>
      )}

      {/* ELECTROLYSIS */}
      {spec.kind === "electrolysis" && (
        <svg width="520" height="240" viewBox="0 0 520 240" className="h-auto w-full rounded-xl border border-white/[0.06] bg-[#08090c]">
          <ArrowHeadDefs />
          <path d="M 110 85 L 110 212 L 410 212 L 410 85" fill="rgba(56,189,248,0.12)" stroke="#e4e4e7" strokeWidth="1.8" />
          <rect x="165" y="65" width="22" height="118" fill="#71717a" stroke="#e4e4e7" />
          <rect x="333" y="65" width="22" height="118" fill="#71717a" stroke="#e4e4e7" />
          <polyline points="176,65 176,26 344,26 344,65" fill="none" stroke="#fbbf24" strokeWidth="2" />
          <circle cx="260" cy="26" r="15" fill="#0c0d10" stroke="#34d399" strokeWidth="2" />
          <text x="260" y="30" textAnchor="middle" fill="#34d399" fontSize="11" fontWeight="700">G</text>
          <line x1="225" y1="26" x2="185" y2="26" stroke="#38bdf8" strokeWidth="2" markerEnd="url(#arr-sky)" />
          <text x="205" y="17" textAnchor="middle" fill="#38bdf8" fontSize="10.5">e⁻</text>
          <text x="176" y="55" textAnchor="middle" fill="#38bdf8" fontSize="11" fontWeight="700">Cathode (−) · Réduction</text>
          <text x="344" y="55" textAnchor="middle" fill="#fb7185" fontSize="11" fontWeight="700">Anode (+) · Oxydation</text>
          <text x="260" y="155" textAnchor="middle" fill="#cbd5e1" fontSize="11">Cations (+) → Cathode | Anions (−) → Anode</text>
        </svg>
      )}

      {/* ENERGY */}
      {spec.kind === "energy" && (
        <svg width="520" height="240" viewBox="0 0 520 240" className="h-auto w-full rounded-xl border border-white/[0.06] bg-[#08090c]">
          <ArrowHeadDefs />
          <line x1="55" y1="200" x2="480" y2="200" stroke="rgba(255,255,255,0.45)" strokeWidth="1.5" markerEnd="url(#arr-white)" />
          <line x1="55" y1="200" x2="55" y2="28" stroke="rgba(255,255,255,0.45)" strokeWidth="1.5" markerEnd="url(#arr-white)" />
          <text x="486" y="204" fill="#a1a1aa" fontSize="11">t</text>
          <text x="42" y="22" fill="#a1a1aa" fontSize="11">E (J)</text>
          <line x1="55" y1="62" x2="455" y2="62" stroke="#c084fc" strokeWidth="2.4" strokeDasharray="6 4" />
          <text x="392" y="54" fill="#c084fc" fontSize="11.5" fontWeight="700">Em = Ec + Ep</text>
          <path d="M55,200 C115,200 135,62 195,62 C255,62 275,200 335,200 C395,200 415,62 455,62" fill="none" stroke="#38bdf8" strokeWidth="2.5" />
          <text x="195" y="48" textAnchor="middle" fill="#38bdf8" fontSize="11.5" fontWeight="700">Ec</text>
          <path d="M55,62 C115,62 135,200 195,200 C255,200 275,62 335,62 C395,62 415,200 455,200" fill="none" stroke="#fbbf24" strokeWidth="2.5" />
          <text x="335" y="48" textAnchor="middle" fill="#fbbf24" fontSize="11.5" fontWeight="700">Ep</text>
        </svg>
      )}

      {/* REACTION ENERGY */}
      {spec.kind === "reaction-energy" && (
        <svg width="520" height="245" viewBox="0 0 520 245" className="h-auto w-full rounded-xl border border-white/[0.06] bg-[#08090c]">
          <ArrowHeadDefs />
          <line x1="55" y1="205" x2="480" y2="205" stroke="rgba(255,255,255,0.45)" strokeWidth="1.5" markerEnd="url(#arr-white)" />
          <line x1="55" y1="205" x2="55" y2="25" stroke="rgba(255,255,255,0.45)" strokeWidth="1.5" markerEnd="url(#arr-white)" />
          <text x="372" y="226" fill="#a1a1aa" fontSize="11">Coordonnée de réaction</text>
          <text x="20" y="34" fill="#a1a1aa" fontSize="11">E</text>
          <path
            d={isExo ? "M 65 115 L 155 115 C 210 115, 218 42, 265 42 C 312 42, 325 168, 375 168 L 455 168" : "M 65 168 L 155 168 C 210 168, 218 42, 265 42 C 312 42, 325 112, 375 112 L 455 112"}
            fill="none"
            stroke={isExo ? "#34d399" : "#fb7185"}
            strokeWidth="2.8"
          />
          <line x1="155" y1={isExo ? 115 : 168} x2="295" y2={isExo ? 115 : 168} stroke="rgba(255,255,255,0.28)" strokeDasharray="4 4" />
          <line x1="215" y1={isExo ? 115 : 168} x2="215" y2="45" stroke="#fbbf24" strokeWidth="2" markerStart="url(#arr-amber)" markerEnd="url(#arr-amber)" />
          <text x="208" y={isExo ? 82 : 108} textAnchor="end" fill="#fbbf24" fontSize="11.5" fontWeight="700">{spec.ea || "Eₐ"}</text>
          <line x1="395" y1="115" x2="395" y2="168" stroke="#38bdf8" strokeWidth="2" markerEnd={isExo ? "url(#arr-sky)" : undefined} markerStart={!isExo ? "url(#arr-sky)" : undefined} />
          <text x="405" y="145" fill="#38bdf8" fontSize="11.5" fontWeight="700">{spec.dh || (isExo ? "ΔᵣH < 0" : "ΔᵣH > 0")}</text>
          <text x="108" y={(isExo ? 115 : 168) - 10} textAnchor="middle" fill="#e4e4e7" fontSize="11.5" fontWeight="600">Réactifs</text>
          <text x="415" y={(isExo ? 168 : 112) + 18} textAnchor="middle" fill="#e4e4e7" fontSize="11.5" fontWeight="600">Produits</text>
          <text x="265" y="30" textAnchor="middle" fill="#d4d4d8" fontSize="10.5">État de transition</text>
        </svg>
      )}

      {/* PREDOMINANCE */}
      {spec.kind === "predominance" && (() => {
        const xSplit = 50 + (pKa / 14) * 420;
        return (
          <>
            <svg width="520" height="175" viewBox="0 0 520 175" className="h-auto w-full rounded-xl border border-white/[0.06] bg-[#08090c]">
              <ArrowHeadDefs />
              <rect x="50" y="62" width={Math.max(0, xSplit - 50)} height="42" rx="6" fill="rgba(251,113,133,0.16)" stroke="rgba(251,113,133,0.5)" />
              <rect x={xSplit} y="62" width={Math.max(0, 470 - xSplit)} height="42" rx="6" fill="rgba(56,189,248,0.16)" stroke="rgba(56,189,248,0.5)" />
              <line x1="40" y1="126" x2="485" y2="126" stroke="#e4e4e7" strokeWidth="2" markerEnd="url(#arr-white)" />
              <text x="492" y="130" fill="#e4e4e7" fontSize="11.5" fontWeight="700">pH</text>
              <line x1={xSplit} y1="36" x2={xSplit} y2="136" stroke="#fbbf24" strokeWidth="2.2" strokeDasharray="4 3" />
              <text x={xSplit} y="27" textAnchor="middle" fill="#fbbf24" fontSize="12" fontWeight="700">pKa = {pKa.toFixed(1)}</text>
              <text x={(50 + xSplit) / 2} y="87" textAnchor="middle" fill="#fda4af" fontSize="12.5" fontWeight="700">{spec.acid || "AH"} prédomine</text>
              <text x={(xSplit + 470) / 2} y="87" textAnchor="middle" fill="#7dd3fc" fontSize="12.5" fontWeight="700">{spec.base || "A⁻"} prédomine</text>
              <text x="50" y="150" textAnchor="middle" fill="#a1a1aa" fontSize="10.5">0</text>
              <text x="260" y="150" textAnchor="middle" fill="#a1a1aa" fontSize="10.5">7</text>
              <text x="470" y="150" textAnchor="middle" fill="#a1a1aa" fontSize="10.5">14</text>
              <text x={xSplit} y="152" textAnchor="middle" fill="#fbbf24" fontSize="10">[AH] = [A⁻]</text>
            </svg>
            <label className="mt-2.5 flex items-center gap-3 text-[11px] text-white/70">
              <span className="tabular-nums">Ajuster pKa : {pKa.toFixed(1)}</span>
              <input type="range" min={1} max={12} step={0.1} value={pKa} onChange={(e) => setPKa(Number(e.target.value))} className="flex-1" />
            </label>
          </>
        );
      })()}

      {/* BATTERY */}
      {spec.kind === "battery" && (
        <svg width="520" height="240" viewBox="0 0 520 240" className="h-auto w-full rounded-xl border border-white/[0.06] bg-[#08090c]">
          <ArrowHeadDefs />
          <path d="M 65 95 L 65 205 L 195 205 L 195 95" fill="rgba(56,189,248,0.12)" stroke="#e4e4e7" strokeWidth="1.8" />
          <rect x="92" y="65" width="22" height="118" fill="#71717a" stroke="#d4d4d8" />
          <text x="103" y="55" textAnchor="middle" fill="#fb7185" fontSize="11.5" fontWeight="700">{spec.anode || "Zn (−)"}</text>
          <text x="148" y="185" textAnchor="middle" fill="#7dd3fc" fontSize="10.5">Zn²⁺</text>
          <path d="M 325 95 L 325 205 L 455 205 L 455 95" fill="rgba(251,146,60,0.14)" stroke="#e4e4e7" strokeWidth="1.8" />
          <rect x="406" y="65" width="22" height="118" fill="#c2410c" stroke="#fdba74" />
          <text x="417" y="55" textAnchor="middle" fill="#34d399" fontSize="11.5" fontWeight="700">{spec.cathode || "Cu (+)"}</text>
          <text x="372" y="185" textAnchor="middle" fill="#fdba74" fontSize="10.5">Cu²⁺</text>
          <path d="M 168 155 L 168 96 C 168 82, 352 82, 352 96 L 352 155" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="14" strokeLinecap="round" />
          <path d="M 168 155 L 168 96 C 168 82, 352 82, 352 96 L 352 155" fill="none" stroke="#141820" strokeWidth="10" strokeLinecap="round" />
          <text x="260" y="76" textAnchor="middle" fill="#e4e4e7" fontSize="10.5">Pont salin (K⁺ / Cl⁻)</text>
          <polyline points="103,65 103,26 417,26 417,65" fill="none" stroke="#fbbf24" strokeWidth="2" />
          <circle cx="260" cy="26" r="14" fill="#0c0d10" stroke="#fbbf24" strokeWidth="1.8" />
          <text x="260" y="30" textAnchor="middle" fill="#fbbf24" fontSize="11" fontWeight="700">V</text>
          <line x1="150" y1="26" x2="215" y2="26" stroke="#38bdf8" strokeWidth="2" markerEnd="url(#arr-sky)" />
          <text x="180" y="17" textAnchor="middle" fill="#38bdf8" fontSize="10.5" fontWeight="700">e⁻</text>
          <line x1="365" y1="26" x2="305" y2="26" stroke="#fb7185" strokeWidth="2" markerEnd="url(#arr-rose)" />
          <text x="335" y="17" textAnchor="middle" fill="#fb7185" fontSize="10.5" fontWeight="700">I</text>
        </svg>
      )}

      {/* FRESNEL */}
      {spec.kind === "fresnel" && (() => {
        const rad = (phaseDeg * Math.PI) / 180;
        const ox = 135, oy = 185;
        const r1 = 155, r2 = 125;
        const x1 = ox + r1, y1 = oy;
        const x2 = ox + r2 * Math.cos(rad), y2 = oy - r2 * Math.sin(rad);
        const xs = x1 + r2 * Math.cos(rad), ys = y1 - r2 * Math.sin(rad);
        return (
          <>
            <svg width="520" height="240" viewBox="0 0 520 240" className="h-auto w-full rounded-xl border border-white/[0.06] bg-[#08090c]">
              <ArrowHeadDefs />
              <line x1="40" y1={oy} x2="480" y2={oy} stroke="rgba(255,255,255,0.28)" strokeDasharray="4 4" markerEnd="url(#arr-white)" />
              <line x1={ox} y1="220" x2={ox} y2="22" stroke="rgba(255,255,255,0.28)" strokeDasharray="4 4" markerEnd="url(#arr-white)" />
              <text x="462" y={oy + 18} fill="#a1a1aa" fontSize="11">Origine des phases</text>
              <line x1={ox} y1={oy} x2={x1} y2={y1} stroke="#38bdf8" strokeWidth="2.8" markerEnd="url(#arr-sky)" />
              <text x={(ox + x1) / 2} y={oy + 18} textAnchor="middle" fill="#38bdf8" fontSize="11.5" fontWeight="700">U₁</text>
              <line x1={ox} y1={oy} x2={x2} y2={y2} stroke="#fbbf24" strokeWidth="2.5" markerEnd="url(#arr-amber)" />
              <text x={x2 - 14} y={y2 - 8} fill="#fbbf24" fontSize="11.5" fontWeight="700">U₂</text>
              <line x1={x1} y1={y1} x2={xs} y2={ys} stroke="rgba(251,191,36,0.55)" strokeWidth="2" strokeDasharray="4 3" markerEnd="url(#arr-amber)" />
              <line x1={ox} y1={oy} x2={xs} y2={ys} stroke="#34d399" strokeWidth="2.8" markerEnd="url(#arr-emerald)" />
              <text x={xs + 8} y={ys} fill="#34d399" fontSize="12" fontWeight="700">U = U₁ + U₂</text>
              <path d={`M ${ox + 44} ${oy} A 44 44 0 0 0 ${ox + 44 * Math.cos(rad)} ${oy - 44 * Math.sin(rad)}`} fill="none" stroke="#c084fc" strokeWidth="1.8" />
              <text x={ox + 56} y={oy - 14} fill="#c084fc" fontSize="11.5" fontWeight="700">φ = {phaseDeg}°</text>
            </svg>
            <label className="mt-2.5 flex items-center gap-3 text-[11px] text-white/70">
              <span className="tabular-nums">Déphasage φ : {phaseDeg}°</span>
              <input type="range" min={0} max={150} value={phaseDeg} onChange={(e) => setPhaseDeg(Number(e.target.value))} className="flex-1" />
            </label>
          </>
        );
      })()}

      {/* THERMO PV */}
      {spec.kind === "pv" && (
        <svg width="520" height="240" viewBox="0 0 520 240" className="h-auto w-full rounded-xl border border-white/[0.06] bg-[#08090c]">
          <ArrowHeadDefs />
          <line x1="65" y1="205" x2="475" y2="205" stroke="#e4e4e7" strokeWidth="1.6" markerEnd="url(#arr-white)" />
          <line x1="65" y1="205" x2="65" y2="25" stroke="#e4e4e7" strokeWidth="1.6" markerEnd="url(#arr-white)" />
          <text x="482" y="209" fill="#e4e4e7" fontSize="11.5">V</text>
          <text x="48" y="24" fill="#e4e4e7" fontSize="11.5">P</text>
          <path d="M 140 58 Q 220 92 315 112 Q 365 148 395 170 Q 270 158 190 142 Q 158 108 140 58 Z" fill="rgba(56,189,248,0.12)" stroke="#38bdf8" strokeWidth="2.4" />
          {[["A", 140, 58, "#fb7185"], ["B", 315, 112, "#fbbf24"], ["C", 395, 170, "#38bdf8"], ["D", 190, 142, "#34d399"]].map(([lbl, x, y, col]) => (
            <g key={String(lbl)}>
              <circle cx={Number(x)} cy={Number(y)} r="4.5" fill={String(col)} />
              <text x={Number(x) + 8} y={Number(y) - 6} fill={String(col)} fontSize="12" fontWeight="700">{lbl}</text>
            </g>
          ))}
          <text x="275" y="132" textAnchor="middle" fill="#7dd3fc" fontSize="11.5" fontWeight="600">W_cycle (aire)</text>
          <text x="235" y="72" fill="#fda4af" fontSize="10.5">Isotherme T_c</text>
          <text x="260" y="176" fill="#6ee7b7" fontSize="10.5">Isotherme T_f</text>
        </svg>
      )}

      {/* WAVES */}
      {spec.kind === "waves" && (() => {
        const rad = (phaseDeg * Math.PI) / 180;
        const pts1: string[] = [];
        const pts2: string[] = [];
        const ptsS: string[] = [];
        for (let x = 0; x <= 420; x += 4) {
          const t = (x / 420) * Math.PI * 6;
          const y1 = Math.sin(t) * 28;
          const y2 = Math.sin(t + rad) * 28;
          pts1.push(`${50 + x},${85 - y1}`);
          pts2.push(`${50 + x},${85 - y2}`);
          ptsS.push(`${50 + x},${178 - (y1 + y2) * 0.72}`);
        }
        return (
          <>
            <svg width="520" height="240" viewBox="0 0 520 240" className="h-auto w-full rounded-xl border border-white/[0.06] bg-[#08090c]">
              <line x1="50" y1="85" x2="470" y2="85" stroke="rgba(255,255,255,0.16)" />
              <line x1="50" y1="178" x2="470" y2="178" stroke="rgba(255,255,255,0.16)" />
              <polyline points={pts1.join(" ")} fill="none" stroke="#38bdf8" strokeWidth="1.9" />
              <polyline points={pts2.join(" ")} fill="none" stroke="#fbbf24" strokeWidth="1.9" strokeDasharray="5 3" />
              <polyline points={ptsS.join(" ")} fill="none" stroke="#34d399" strokeWidth="2.5" />
              <text x="56" y="28" fill="#38bdf8" fontSize="11">Onde 1</text>
              <text x="115" y="28" fill="#fbbf24" fontSize="11">Onde 2 (Δφ = {phaseDeg}°)</text>
              <text x="56" y="138" fill="#34d399" fontSize="11.5" fontWeight="700">Somme s₁ + s₂ {phaseDeg < 35 || phaseDeg > 325 ? "(constructive)" : Math.abs(phaseDeg - 180) < 35 ? "(destructive)" : "(intermédiaire)"}</text>
            </svg>
            <label className="mt-2.5 flex items-center gap-3 text-[11px] text-white/70">
              <span className="tabular-nums">Déphasage Δφ : {phaseDeg}°</span>
              <input type="range" min={0} max={360} value={phaseDeg} onChange={(e) => setPhaseDeg(Number(e.target.value))} className="flex-1" />
            </label>
          </>
        );
      })()}

      {/* CRAM */}
      {spec.kind === "cram" && (
        <svg width="520" height="240" viewBox="0 0 520 240" className="h-auto w-full rounded-xl border border-white/[0.06] bg-[#08090c]">
          <line x1="255" y1="125" x2="255" y2="42" stroke="#e4e4e7" strokeWidth="2.6" />
          <line x1="255" y1="125" x2="165" y2="148" stroke="#e4e4e7" strokeWidth="2.6" />
          <polygon points="255,125 322,188 308,200" fill="#38bdf8" />
          {[0.2, 0.36, 0.52, 0.68, 0.84].map((t, i) => {
            const x = 255 + (335 - 255) * t;
            const y = 125 + (112 - 125) * t;
            const half = 2 + i * 2.2;
            return <line key={i} x1={x} y1={y - half} x2={x} y2={y + half} stroke="#fbbf24" strokeWidth="2.2" />;
          })}
          <circle cx="255" cy="125" r="16" fill="#111319" stroke="#e4e4e7" strokeWidth="1.2" />
          <text x="255" y="131" textAnchor="middle" fill="#e4e4e7" fontSize="16" fontWeight="700">C*</text>
          <text x="255" y="32" textAnchor="middle" fill="#e4e4e7" fontSize="14" fontWeight="700">A (dans le plan)</text>
          <text x="148" y="156" textAnchor="end" fill="#e4e4e7" fontSize="14" fontWeight="700">B (dans le plan)</text>
          <text x="330" y="205" fill="#7dd3fc" fontSize="13.5" fontWeight="700">D (en avant)</text>
          <text x="348" y="116" fill="#fbbf24" fontSize="13.5" fontWeight="700">E (en arrière)</text>
          <text x="28" y="220" fill="#a1a1aa" fontSize="11">Carbone asymétrique C* · Géométrie tétraédrique (109,5°)</text>
        </svg>
      )}

      {/* TITRATION SETUP */}
      {spec.kind === "titration-setup" && (
        <svg width="520" height="255" viewBox="0 0 520 255" className="h-auto w-full rounded-xl border border-white/[0.06] bg-[#08090c]">
          <line x1="175" y1="22" x2="175" y2="232" stroke="#71717a" strokeWidth="4" />
          <line x1="145" y1="232" x2="345" y2="232" stroke="#71717a" strokeWidth="5" />
          <line x1="175" y1="68" x2="255" y2="68" stroke="#71717a" strokeWidth="3" />
          <rect x="247" y="28" width="16" height="95" fill="rgba(56,189,248,0.2)" stroke="#e4e4e7" strokeWidth="1.5" />
          <line x1="255" y1="123" x2="255" y2="142" stroke="#e4e4e7" strokeWidth="2" />
          <line x1="242" y1="130" x2="268" y2="130" stroke="#fbbf24" strokeWidth="3" />
          <circle cx="255" cy="155" r="3" fill="#38bdf8" />
          <path d="M 225 162 L 225 224 L 305 224 L 305 162" fill="rgba(251,113,133,0.16)" stroke="#e4e4e7" strokeWidth="1.8" />
          <rect x="252" y="216" width="24" height="5" rx="2.5" fill="#fff" />
          <line x1="286" y1="142" x2="286" y2="208" stroke="#34d399" strokeWidth="3" />
          <polyline points="286,142 350,142 350,162" fill="none" stroke="#34d399" strokeWidth="1.8" />
          <rect x="330" y="162" width="76" height="44" rx="6" fill="#13161f" stroke="#34d399" strokeWidth="1.5" />
          <text x="368" y="182" textAnchor="middle" fill="#6ee7b7" fontSize="10.5" fontWeight="700">pH-mètre</text>
          <text x="368" y="198" textAnchor="middle" fill="#fff" fontSize="11" fontFamily="ui-monospace, monospace">7.00</text>
          <text x="275" y="65" fill="#7dd3fc" fontSize="11.5" fontWeight="600">Burette : solution titrante</text>
          <text x="265" y="248" textAnchor="middle" fill="#fda4af" fontSize="11">Solution titrée + agitateur magnétique</text>
        </svg>
      )}

      {spec.caption && (
        <p className="mt-2 text-[11.5px] leading-relaxed text-white/65">{spec.caption}</p>
      )}
    </div>
  );

  return (
    <>
      {renderSchema(false)}
      <ScienceFullscreenPortal
        open={isFullscreen}
        onClose={closeFullscreen}
        title={spec.title || info.name}
      >
        {renderSchema(true)}
      </ScienceFullscreenPortal>
    </>
  );
});
