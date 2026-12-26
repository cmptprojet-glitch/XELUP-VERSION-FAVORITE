"use client";

import React, { useEffect, useId, useLayoutEffect, useMemo, useRef } from "react";
import { RisingLevelArrows } from "./ui/LevelUpTrendBadge";
import { DIVISIONS, type DivisionId } from "../lib/progressionStore";

export interface DivisionPalette {
  arc: [string, string, string];
  glow1: string;
  glow2: string;
  glow3: string;
  glow4: string;
  glowLine: string;
  spill: string;
  accent: string;
  accentGlow: string;
  numGlow: string;
  head: string;
  halo: string;
}

export function getDivisionRingPalette(divisionId: DivisionId): DivisionPalette {
  switch (divisionId) {
    case "bronze":
      return {
        arc: ["#6e3b17", "#cd7f32", "#f6c18b"],
        glow1: "rgba(246, 193, 139, 1)",
        glow2: "rgba(205, 127, 50, 0.85)",
        glow3: "rgba(163, 91, 31, 0.34)",
        glow4: "rgba(205, 127, 50, 0.22)",
        glowLine: "#f0b27a",
        spill: "rgba(205, 127, 50, 0.24)",
        accent: "#f6c18b",
        accentGlow: "rgba(205, 127, 50, 0.45)",
        numGlow: "rgba(246, 193, 139, 0.16)",
        head: "#ffe1bd",
        halo: "#cd7f32",
      };
    case "argent":
      // Exact Ferro graphite/silver palette
      return {
        arc: ["#6f6f74", "#c9c9c6", "#ffffff"],
        glow1: "rgba(255, 255, 255, 1)",
        glow2: "rgba(236, 236, 234, 0.82)",
        glow3: "rgba(200, 200, 198, 0.3)",
        glow4: "rgba(255, 255, 255, 0.18)",
        glowLine: "#ffffff",
        spill: "rgba(255, 255, 255, 0.16)",
        accent: "#ffffff",
        accentGlow: "rgba(255, 255, 255, 0.28)",
        numGlow: "rgba(255, 255, 255, 0.1)",
        head: "#ffffff",
        halo: "#e2e8f0",
      };
    case "or":
      return {
        arc: ["#784c05", "#f59e0b", "#fef08a"],
        glow1: "rgba(254, 240, 138, 1)",
        glow2: "rgba(245, 158, 11, 0.86)",
        glow3: "rgba(180, 83, 9, 0.32)",
        glow4: "rgba(245, 158, 11, 0.22)",
        glowLine: "#fde047",
        spill: "rgba(245, 158, 11, 0.24)",
        accent: "#fde68a",
        accentGlow: "rgba(245, 158, 11, 0.45)",
        numGlow: "rgba(254, 240, 138, 0.16)",
        head: "#fef9c3",
        halo: "#f59e0b",
      };
    case "emeraude":
      return {
        arc: ["#065f46", "#10b981", "#a7f3d0"],
        glow1: "rgba(167, 243, 208, 1)",
        glow2: "rgba(16, 185, 129, 0.84)",
        glow3: "rgba(5, 150, 105, 0.32)",
        glow4: "rgba(16, 185, 129, 0.2)",
        glowLine: "#6ee7b7",
        spill: "rgba(16, 185, 129, 0.22)",
        accent: "#a7f3d0",
        accentGlow: "rgba(16, 185, 129, 0.45)",
        numGlow: "rgba(167, 243, 208, 0.15)",
        head: "#d1fae5",
        halo: "#10b981",
      };
    case "diamant":
      return {
        arc: ["#0369a1", "#38bdf8", "#e0f2fe"],
        glow1: "rgba(224, 242, 254, 1)",
        glow2: "rgba(56, 189, 248, 0.88)",
        glow3: "rgba(14, 165, 233, 0.34)",
        glow4: "rgba(56, 189, 248, 0.24)",
        glowLine: "#7dd3fc",
        spill: "rgba(56, 189, 248, 0.26)",
        accent: "#bae6fd",
        accentGlow: "rgba(56, 189, 248, 0.48)",
        numGlow: "rgba(224, 242, 254, 0.18)",
        head: "#f0f9ff",
        halo: "#38bdf8",
      };
  }
}

export function getDivisionSubRankLabel(divisionId: DivisionId, totalXp: number): string {
  const div = DIVISIONS.find((d) => d.id === divisionId) ?? DIVISIONS[0];
  let matched = div.subLevels[0]?.name ?? div.name;
  for (const sub of div.subLevels) {
    if (totalXp >= sub.points) matched = sub.name;
  }
  return matched;
}

// ── Exact Orvi Ring math & geometry ───────────────────────────────────────────
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const out5 = (x: number) => 1 - Math.pow(1 - x, 5);
const inOut = (x: number) =>
  x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const inOut5 = (x: number) =>
  x < 0.5 ? 16 * x ** 5 : 1 - Math.pow(-2 * x + 2, 5) / 2;
const bell = (t: number, at: number, w: number) =>
  Math.exp(-Math.pow((t - at) / w, 2));

const RING = { c: 180, r: 150, ticks: 60, tickIn: 166, tickOut: 170, tickMajor: 174 } as const;
const DIGIT_H = 104;
const DIGITS = Array.from({ length: 20 }, (_, i) => i % 10);

const TICKS = Array.from({ length: RING.ticks }, (_, i) => {
  const a = (i / RING.ticks) * Math.PI * 2 - Math.PI / 2;
  const major = i % 5 === 0;
  const r2 = major ? RING.tickMajor : RING.tickOut;
  return {
    x1: RING.c + Math.cos(a) * RING.tickIn,
    y1: RING.c + Math.sin(a) * RING.tickIn,
    x2: RING.c + Math.cos(a) * r2,
    y2: RING.c + Math.sin(a) * r2,
    stroke: `rgba(255,255,255,${major ? 0.3 : 0.12})`,
  };
});

function arcPath(p: number) {
  if (p <= 0.0005) return "M180 30";
  const a = Math.min(p, 0.9999) * Math.PI * 2;
  const x = RING.c + Math.sin(a) * RING.r;
  const y = RING.c - Math.cos(a) * RING.r;
  return `M180 30 A150 150 0 ${a > Math.PI ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)}`;
}

const STYLE_ID = "orvi-division-ring-styles";
const SCOPED_CSS = `
.orvi-wrap {
  position: relative;
  width: 600px;
  height: 680px;
  perspective: 1600px;
  font-family: "Inter", system-ui, sans-serif;
  -webkit-font-smoothing: antialiased;
  color: #f2f1ee;
}
.orvi-card {
  position: absolute;
  inset: 0;
  border-radius: 56px;
  transform-style: preserve-3d;
  will-change: transform, opacity, filter;
  background:
    repeating-linear-gradient(90deg, rgba(255,255,255,0.06) 0 1px, transparent 1px 3px),
    radial-gradient(60% 90% at 100% 30%, rgba(255,255,255,0.1), transparent 70%),
    linear-gradient(150deg, #0b0b0c 0%, #121214 34%, #1d1d21 66%, #2c2c30 100%);
  box-shadow:
    0 60px 120px -40px rgba(0,0,0,0.95),
    0 0 0 1px rgba(0,0,0,0.55);
}
.orvi-card::before {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: 56px;
  padding: 1px;
  pointer-events: none;
  background: linear-gradient(
    0deg,
    var(--orvi-rim-1, rgba(255,255,255,0.85)) 0%,
    rgba(255,255,255,0.24) 22%,
    rgba(255,255,255,0.05) 52%,
    rgba(255,255,255,0.05) 70%,
    rgba(255,255,255,0.26) 100%
  );
  -webkit-mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
}
.orvi-glow {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 320px;
  border-radius: 0 0 56px 56px;
  overflow: hidden;
  pointer-events: none;
}
.orvi-glow i {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(64% 46% at 50% 108%, var(--orvi-glow-1) 0%, var(--orvi-glow-2) 24%, var(--orvi-glow-3) 50%, transparent 78%),
    radial-gradient(90% 70% at 50% 112%, var(--orvi-glow-4), transparent 70%);
}
.orvi-glow b {
  position: absolute;
  left: 16%;
  right: 16%;
  bottom: -4px;
  height: 8px;
  border-radius: 8px;
  background: var(--orvi-glow-line);
  filter: blur(8px);
  opacity: 0.85;
}
.orvi-spill {
  position: absolute;
  left: 50%;
  bottom: -110px;
  width: 720px;
  height: 220px;
  margin-left: -360px;
  pointer-events: none;
  background: radial-gradient(50% 50% at 50% 30%, var(--orvi-spill), transparent 70%);
  filter: blur(20px);
}
.orvi-hd {
  position: absolute;
  left: 36px;
  right: 36px;
  top: 32px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 23px;
  line-height: 28px;
  font-weight: 500;
  color: rgba(242, 241, 238, 0.72);
}
.orvi-pill {
  position: relative;
  height: 48px;
  padding: 0 22px;
  border-radius: 24px;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 20px;
  font-weight: 600;
  color: #f2f1ee;
  background: linear-gradient(180deg, #202023, #141416);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.09),
    inset 0 0 0 1px rgba(255, 255, 255, 0.08),
    0 6px 16px -6px rgba(0, 0, 0, 0.8);
}
.orvi-ring {
  position: absolute;
  left: 50%;
  top: 136px;
  width: 360px;
  height: 360px;
  margin-left: -180px;
}
.orvi-ring svg {
  position: absolute;
  inset: 0;
  overflow: visible;
}
.orvi-mid {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 0 28px;
}
.orvi-lbl {
  font-size: 17px;
  line-height: 22px;
  color: rgba(242, 241, 238, 0.58);
}
.orvi-num {
  display: flex;
  align-items: flex-start;
  font-weight: 500;
  font-size: 96px;
  line-height: 104px;
  letter-spacing: -3px;
  font-variant-numeric: tabular-nums;
  margin-top: 2px;
  text-shadow: 0 0 24px var(--orvi-num-glow);
}
.orvi-col {
  position: relative;
  width: 60px;
  margin: 0 -16px;
  padding: 0 16px;
  box-sizing: content-box;
  height: 104px;
  overflow: hidden;
  -webkit-mask: linear-gradient(transparent, #000 22%, #000 78%, transparent);
  mask: linear-gradient(transparent, #000 22%, #000 78%, transparent);
}
.orvi-col div {
  position: absolute;
  left: 16px;
  right: 16px;
  top: 0;
  text-align: center;
}
.orvi-col div span {
  display: block;
  height: 104px;
}
.orvi-pct {
  font-size: 92px;
  margin-left: 2px;
}
.orvi-cap {
  margin-top: 10px;
  font-size: 17px;
  line-height: 22px;
  color: rgba(242, 241, 238, 0.56);
  display: flex;
  align-items: center;
  gap: 6px;
  font-variant-numeric: tabular-nums;
}
.orvi-cap em {
  font-style: normal;
  font-weight: 600;
  color: var(--orvi-accent);
  text-shadow: 0 0 12px var(--orvi-accent-glow);
}
.orvi-foot {
  position: absolute;
  left: 36px;
  right: 36px;
  bottom: 36px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  text-align: center;
}
.orvi-div-title {
  font-size: 36px;
  line-height: 40px;
  font-weight: 700;
  letter-spacing: -0.025em;
  color: var(--orvi-accent);
  text-shadow: 0 0 22px var(--orvi-accent-glow);
}
.orvi-level-line {
  font-size: 21px;
  line-height: 26px;
  font-weight: 500;
  color: rgba(242, 241, 238, 0.8);
  font-variant-numeric: tabular-nums;
}
`;

function ensureStyles() {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;
  const el = document.createElement("style");
  el.id = STYLE_ID;
  el.textContent = SCOPED_CSS;
  document.head.appendChild(el);
}

export interface DivisionRingCardProps {
  divisionId: DivisionId;
  totalXp: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  xpProgressPercent: number;
  level: number;
  nextLevel: number;
  /** Scale factor to fit inside dashboard card or stage overlay (e.g. 0.46 or 0.92). */
  scale?: number;
  /** Optional interactive click handler (e.g. open Niveaux tab). */
  onClick?: () => void;
  /** Animation key to replay the exact Orvi Ring entrance roll. */
  playKey?: number;
  /** Skip entrance delay for settled dashboard rendering. */
  instant?: boolean;
  className?: string;
}

export const DivisionRingCard: React.FC<DivisionRingCardProps> = ({
  divisionId,
  totalXp,
  xpIntoLevel,
  xpForNextLevel,
  xpProgressPercent,
  level,
  nextLevel,
  scale = 0.5,
  onClick,
  playKey = 0,
  instant = false,
  className = "",
}) => {
  useLayoutEffect(() => {
    ensureStyles();
  }, []);

  const uid = useId().replace(/:/g, "");
  const arcId = `orvi-arc-${uid}`;
  const blurId = `orvi-blur-${uid}`;
  const haloId = `orvi-halo-${uid}`;

  const palette = useMemo(() => getDivisionRingPalette(divisionId), [divisionId]);
  const subRank = useMemo(
    () => getDivisionSubRankLabel(divisionId, totalXp),
    [divisionId, totalXp]
  );
  const targetPct = Math.min(99, Math.max(0, Math.round(xpProgressPercent)));

  const wrapRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const glowLightRef = useRef<HTMLElement>(null);
  const spillRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const arcRef = useRef<SVGPathElement>(null);
  const arcGlowRef = useRef<SVGPathElement>(null);
  const haloRef = useRef<SVGCircleElement>(null);
  const headRef = useRef<SVGCircleElement>(null);
  const midRef = useRef<HTMLDivElement>(null);
  const tensColRef = useRef<HTMLDivElement>(null);
  const tensRef = useRef<HTMLDivElement>(null);
  const onesRef = useRef<HTMLDivElement>(null);
  const capRef = useRef<HTMLDivElement>(null);
  const totalXpRef = useRef<HTMLElement>(null);
  const footRef = useRef<HTMLDivElement>(null);
  const subRankRef = useRef<HTMLDivElement>(null);
  const lvFromRef = useRef<HTMLSpanElement>(null);
  const lvArrowRef = useRef<HTMLSpanElement>(null);
  const lvToRef = useRef<HTMLSpanElement>(null);
  const safeTotalXp = Number.isFinite(totalXp) ? Math.max(0, Math.round(totalXp)) : 0;

  useEffect(() => {
    const card = cardRef.current;
    const glow = glowRef.current;
    const glowLight = glowLightRef.current;
    const spill = spillRef.current;
    const header = headerRef.current;
    const ring = ringRef.current;
    const arc = arcRef.current;
    const arcGlow = arcGlowRef.current;
    const halo = haloRef.current;
    const head = headRef.current;
    const mid = midRef.current;
    const tensCol = tensColRef.current;
    const tensEl = tensRef.current;
    const onesEl = onesRef.current;
    const cap = capRef.current;
    const foot = footRef.current;
    if (
      !card || !glow || !glowLight || !spill || !header || !ring ||
      !arc || !arcGlow || !halo || !head || !mid || !tensCol || !tensEl || !onesEl || !cap || !foot
    ) {
      return;
    }

    const reduced =
      instant ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const tilt = { x: 0, y: 0 };
    const aim = { x: 0, y: 0 };

    const paint = (t: number) => {
      // Compress Orvi Ring entrance beats cleanly to ~2.4s so entering Progression feels snappy & regal
      const tin = reduced ? 1 : out5(seg(t, 0.0, 0.72));
      const rx = (1 - tin) * 10 + tilt.y * -5;
      const ry = tilt.x * 6;
      card.style.transform = `translateY(${(1 - tin) * 34}px) rotateX(${rx}deg) rotateY(${ry}deg) scale(${0.96 + 0.04 * tin})`;
      card.style.opacity = String(tin);
      card.style.filter = tin < 0.995 ? `blur(${(1 - tin) * 10}px)` : "none";

      const run = reduced ? 1 : inOut5(seg(t, 0.25, 1.75));
      const v = targetPct * run;
      const fl = reduced ? 0 : bell(t, 1.85, 0.28) * 0.42;
      const amb = reduced ? 0 : 0.06 * Math.sin(t * 1.3);
      const gI = tin * (0.72 + 0.28 * out5(seg(t, 0.25, 1.7)) + fl + amb);
      glow.style.opacity = String(clamp(gI, 0, 1.2));
      glowLight.style.transform = `scaleX(${1 + fl * 0.25}) scaleY(${0.9 + 0.1 * gI + fl * 0.3})`;
      spill.style.opacity = String(tin * (0.58 + fl * 1.15 + amb));

      const hd = reduced ? 1 : out5(seg(t, 0.12, 0.65));
      header.style.opacity = String(hd);
      header.style.transform = `translateY(${(1 - hd) * 10}px)`;

      const p = v / 100;
      const dStr = arcPath(p);
      arc.setAttribute("d", dStr);
      arcGlow.setAttribute("d", dStr);
      ring.style.opacity = String(reduced ? 1 : out5(seg(t, 0.16, 0.68)));

      const a = p * Math.PI * 2;
      const hx = RING.c + Math.sin(a) * RING.r;
      const hy = RING.c - Math.cos(a) * RING.r;
      halo.setAttribute("cx", String(hx));
      halo.setAttribute("cy", String(hy));
      head.setAttribute("cx", String(hx));
      head.setAttribute("cy", String(hy));

      const prevT = Math.max(0, t - 0.02);
      const nextT = t + 0.02;
      const vPrev = targetPct * inOut5(seg(prevT, 0.25, 1.75));
      const vNext = targetPct * inOut5(seg(nextT, 0.25, 1.75));
      const mv = reduced ? 0 : Math.abs(vNext - vPrev) / 0.04;
      halo.setAttribute("r", String(10 + clamp(mv / 20) * 6 + fl * 10));
      halo.style.opacity = String(0.55 + clamp(mv / 20) * 0.35 + fl);
      arcGlow.style.opacity = String(0.42 + fl * 0.8 + 0.05 * Math.sin(t * 1.3));

      // Two-column odometer rolling %
      const tens = Math.floor(v / 10) + clamp((v % 10) - 9);
      const ones = v % 10;
      const bl = clamp(mv / 16) * 2.8;
      const z = clamp((v - 8.6) / 1.4);
      tensCol.style.width = `${60 * inOut(z)}px`;
      tensCol.style.opacity = String(z);
      tensEl.style.transform = `translateY(${-tens * DIGIT_H}px)`;
      onesEl.style.transform = `translateY(${-ones * DIGIT_H}px)`;
      tensEl.style.filter = bl > 0.1 ? `blur(${bl * 0.5}px)` : "none";
      onesEl.style.filter = bl > 0.1 ? `blur(${bl}px)` : "none";
      mid.style.opacity = String(reduced ? 1 : out5(seg(t, 0.22, 0.72)));

      const cp = reduced ? 1 : out5(seg(t, 0.85, 1.45));
      cap.style.opacity = String(cp);
      cap.style.transform = `translateY(${(1 - cp) * 8}px)`;

      // Progressive reveal: 1) % + XP ring -> 2) subRank (Bronze 1) -> 3) Niveau X -> arrow -> Niveau Y
      foot.style.opacity = "1";
      foot.style.transform = "none";
      const subEl = subRankRef.current;
      const lvFrom = lvFromRef.current;
      const lvArrow = lvArrowRef.current;
      const lvTo = lvToRef.current;
      if (subEl) {
        const sp = reduced ? 1 : out5(seg(t, 1.42, 1.92));
        subEl.style.opacity = String(sp);
        subEl.style.transform = `translateY(${(1 - sp) * 12}px)`;
        subEl.style.filter = sp < 0.99 ? `blur(${((1 - sp) * 6).toFixed(2)}px)` : "none";
      }
      if (lvFrom) {
        const p1 = reduced ? 1 : out5(seg(t, 1.82, 2.22));
        lvFrom.style.opacity = String(p1);
        lvFrom.style.transform = `translateY(${(1 - p1) * 8}px)`;
      }
      if (lvArrow) {
        const p2 = reduced ? 1 : out5(seg(t, 2.02, 2.34));
        lvArrow.style.opacity = String(p2);
        lvArrow.style.transform = `translateX(${(1 - p2) * -6}px)`;
      }
      if (lvTo) {
        const p3 = reduced ? 1 : out5(seg(t, 2.18, 2.58));
        lvTo.style.opacity = String(p3);
        lvTo.style.transform = `translateY(${(1 - p3) * 8}px)`;
      }

      // Fast-skipping stepped XP counter (0 → totalXp, jumps rapidly across digits)
      const xpEl = totalXpRef.current;
      if (xpEl) {
        if (reduced || safeTotalXp === 0) {
          xpEl.textContent = `${safeTotalXp.toLocaleString("fr-FR")} XP`;
        } else {
          const xpProg = seg(t, 0.25, 1.65);
          if (xpProg >= 1) {
            xpEl.textContent = `${safeTotalXp.toLocaleString("fr-FR")} XP`;
          } else {
            const eased = out5(xpProg);
            const rawVal = safeTotalXp * eased;
            // Quantize into snappy skipped steps so numbers visibly jump instead of crawling +1
            const step = safeTotalXp >= 1000 ? 17 : safeTotalXp >= 200 ? 7 : 3;
            const snapped = Math.min(safeTotalXp, Math.round(rawVal / step) * step);
            xpEl.textContent = `${snapped.toLocaleString("fr-FR")} XP`;
          }
        }
      }
    };

    const wrap = wrapRef.current;
    const onMove = (e: PointerEvent) => {
      if (!wrap) return;
      const r = wrap.getBoundingClientRect();
      aim.x = clamp((e.clientX - r.left) / Math.max(1, r.width) - 0.5, -0.5, 0.5);
      aim.y = clamp((e.clientY - r.top) / Math.max(1, r.height) - 0.5, -0.5, 0.5);
    };
    const onLeave = () => {
      aim.x = 0;
      aim.y = 0;
    };
    wrap?.addEventListener("pointermove", onMove);
    wrap?.addEventListener("pointerleave", onLeave);

    let raf = 0;
    let disposed = false;
    const tStart = performance.now() / 1000;
    let last = tStart;

    const tick = (nowMs: number) => {
      if (disposed) return;
      const now = nowMs / 1000;
      const dt = Math.min(now - last, 0.1);
      last = now;
      const k = 1 - Math.pow(1 - 0.08, dt * 60);
      tilt.x += (aim.x - tilt.x) * k;
      tilt.y += (aim.y - tilt.y) * k;
      paint(now - tStart);
      raf = requestAnimationFrame(tick);
    };

    if (reduced) {
      paint(3);
    } else {
      paint(0);
      raf = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      wrap?.removeEventListener("pointermove", onMove);
      wrap?.removeEventListener("pointerleave", onLeave);
    };
  }, [instant, playKey, targetPct, safeTotalXp]);

  const outerW = Math.round(600 * scale);
  const outerH = Math.round(680 * scale);

  const cssVars = {
    "--orvi-glow-1": palette.glow1,
    "--orvi-glow-2": palette.glow2,
    "--orvi-glow-3": palette.glow3,
    "--orvi-glow-4": palette.glow4,
    "--orvi-glow-line": palette.glowLine,
    "--orvi-spill": palette.spill,
    "--orvi-accent": palette.accent,
    "--orvi-accent-glow": palette.accentGlow,
    "--orvi-num-glow": palette.numGlow,
    "--orvi-rim-1": palette.glow1,
  } as React.CSSProperties;

  return (
    <div
      className={`relative shrink-0 ${onClick ? "cursor-pointer" : ""} ${className}`}
      style={{ width: outerW, height: outerH }}
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      aria-label={`Division ${subRank}, Niveau ${level} vers Niveau ${nextLevel}, ${xpIntoLevel} sur ${xpForNextLevel} XP (${targetPct}%)`}
    >
      <div
        ref={wrapRef}
        className="orvi-wrap"
        style={{
          ...cssVars,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
        }}
      >
        <div className="orvi-spill" ref={spillRef} />
        <div className="orvi-card" ref={cardRef}>
          <div className="orvi-glow" ref={glowRef}>
            <i ref={glowLightRef} />
            <b />
          </div>

          <div className="orvi-hd" ref={headerRef}>
            <span className="font-mono font-medium tabular-nums">
              {xpIntoLevel} / {xpForNextLevel} XP
            </span>
            <div className="orvi-pill">
              <span style={{ color: palette.accent }}>{subRank}</span>
            </div>
          </div>

          <div className="orvi-ring" ref={ringRef}>
            <svg viewBox="0 0 360 360">
              <defs>
                <linearGradient id={arcId} x1="0" y1="1" x2="1" y2="0">
                  <stop offset="0" stopColor={palette.arc[0]} />
                  <stop offset=".55" stopColor={palette.arc[1]} />
                  <stop offset="1" stopColor={palette.arc[2]} />
                </linearGradient>
                <filter id={blurId} x="-50%" y="-50%" width="200%" height="200%">
                  <feGaussianBlur stdDeviation="8" />
                </filter>
                <filter id={haloId} x="-200%" y="-200%" width="500%" height="500%">
                  <feGaussianBlur stdDeviation="6" />
                </filter>
              </defs>
              <circle
                cx={RING.c}
                cy={RING.c}
                r={RING.r}
                fill="none"
                stroke="rgba(255,255,255,.1)"
                strokeWidth="2"
              />
              <g>
                {TICKS.map((k, i) => (
                  <line key={i} {...k} strokeWidth="1.4" strokeLinecap="round" />
                ))}
              </g>
              <path
                ref={arcGlowRef}
                fill="none"
                stroke={`url(#${arcId})`}
                strokeWidth="10"
                strokeLinecap="round"
                filter={`url(#${blurId})`}
                opacity=".55"
              />
              <path
                ref={arcRef}
                fill="none"
                stroke={`url(#${arcId})`}
                strokeWidth="4"
                strokeLinecap="round"
              />
              <circle
                ref={haloRef}
                r="12"
                fill={palette.halo}
                filter={`url(#${haloId})`}
                opacity=".8"
              />
              <circle ref={headRef} r="6" fill={palette.head} />
            </svg>

            <div className="orvi-mid" ref={midRef}>
              <div className="orvi-lbl">Progression</div>
              <div className="orvi-num">
                <div className="orvi-col" ref={tensColRef}>
                  <div ref={tensRef}>
                    {DIGITS.map((d, i) => (
                      <span key={i}>{d}</span>
                    ))}
                  </div>
                </div>
                <div className="orvi-col">
                  <div ref={onesRef}>
                    {DIGITS.map((d, i) => (
                      <span key={i}>{d}</span>
                    ))}
                  </div>
                </div>
                <span className="orvi-pct">%</span>
              </div>
              <div className="orvi-cap" ref={capRef}>
                <em ref={totalXpRef}>{safeTotalXp.toLocaleString("fr-FR")} XP</em> au total
              </div>
            </div>
          </div>

          <div className="orvi-foot" ref={footRef}>
            <div className="orvi-div-title" ref={subRankRef}>
              {subRank}
            </div>
            <div className="orvi-level-line flex items-center justify-center gap-2">
              <span ref={lvFromRef} className="inline-block will-change-transform">
                Niveau {level}
              </span>
              <span ref={lvArrowRef} className="inline-block will-change-transform opacity-75">
                →
              </span>
              <span
                ref={lvToRef}
                className="inline-block font-semibold will-change-transform"
                style={{ color: palette.accent }}
              >
                Niveau {nextLevel}
              </span>
              <RisingLevelArrows color={palette.accent} compact />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DivisionRingCard;
