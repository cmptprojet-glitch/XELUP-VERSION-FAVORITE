"use client";

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { compile } from "mathjs";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Compass,
  Grid3X3,
  Layers,
  LocateFixed,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  PlusCircle,
  Sigma,
  TrendingUp,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

export type JSXGraphModuleId =
  | "trig"
  | "vectors"
  | "calculus"
  | "proba"
  | "custom";

export type ProbaLawId = "normal" | "exponential" | "uniform";
export type FrameType = "orthonormal" | "trig-pi" | "minimal";

export interface GeoPointSpec {
  name: string;
  coords: [number, number];
  color?: string;
  fixed?: boolean;
  label?: string;
}

export interface GeoSegmentSpec {
  from: string;
  to: string;
  color?: string;
  dashed?: boolean;
  label?: string;
  isVector?: boolean;
}

export interface GeoCircleSpec {
  center: string;
  radius?: number;
  through?: string;
  color?: string;
}

export interface GeoFunctionSpec {
  fn: string;
  color?: string;
  label?: string;
}

export interface GeoAngleSpec {
  points: [string, string, string];
  label?: string;
  color?: string;
  radius?: number;
}

export interface JSXGraphStudioSpec {
  mode?: JSXGraphModuleId | "unit-circle";
  title?: string;
  caption?: string;
  boundingbox?: [number, number, number, number];
  axis?: boolean;
  grid?: boolean;
  frame?: FrameType;
  transparent?: boolean;
  angleDeg?: number;
  radius?: number;
  fn?: string;
  x0?: number;
  integralBounds?: [number, number];
  probaLaw?: ProbaLawId;
  mu?: number;
  sigma?: number;
  lambda?: number;
  bounds?: [number, number];
  points?: GeoPointSpec[];
  segments?: GeoSegmentSpec[];
  vectors?: GeoSegmentSpec[];
  circles?: GeoCircleSpec[];
  polygons?: Array<{ points: string[]; color?: string }>;
  angles?: GeoAngleSpec[];
  functions?: GeoFunctionSpec[];
}

export interface JSXGraphStudioProps {
  initialMode?: JSXGraphModuleId;
  spec?: JSXGraphStudioSpec | null;
  transparent?: boolean;
  themeMode?: "dark" | "light";
  accentHex?: string;
  compact?: boolean;
  allowModeSwitch?: boolean;
  className?: string;
  onInsertToBoard?: (summary: string) => void;
}

interface JxgBoardLike {
  renderer?: { resize?: (width: number, height: number) => void } | null;
  create: (
    type: string,
    parents: unknown[],
    attrs?: Record<string, unknown>
  ) => JxgElementLike;
  on: (event: string, fn: () => void) => void;
  off?: (event: string, fn: () => void) => void;
  update: () => void;
  suspendUpdate: () => void;
  unsuspendUpdate: () => void;
  resizeContainer?: (width: number, height: number, dontset?: boolean, dontSetBoundingBox?: boolean) => void;
  setBoundingBox: (
    bbox: [number, number, number, number],
    keepaspectratio?: boolean
  ) => void;
  getBoundingBox: () => [number, number, number, number];
}

interface JxgElementLike {
  X?: () => number;
  Y?: () => number;
}

interface JxgModuleLike {
  JSXGraph: {
    initBoard: (id: string, opts: Record<string, unknown>) => JxgBoardLike;
    freeBoard: (board: JxgBoardLike) => void;
  };
}

interface IntervalPreset {
  id: string;
  label: string;
  bbox: [number, number, number, number];
  tickStep: number;
  isPi?: boolean;
}

const INTERVAL_PRESETS: IntervalPreset[] = [
  {
    id: "unit",
    label: "[-1,5 ; 1,5] · pas 0,5",
    bbox: [-1.55, 1.48, 1.55, -1.48],
    tickStep: 0.5,
  },
  {
    id: "std2",
    label: "[-2 ; 2] · pas 0,5",
    bbox: [-2.2, 2.2, 2.2, -2.2],
    tickStep: 0.5,
  },
  {
    id: "std5",
    label: "[-5 ; 5] · pas 1",
    bbox: [-5, 5, 5, -5],
    tickStep: 1,
  },
  {
    id: "wide10",
    label: "[-10 ; 10] · pas 2",
    bbox: [-10, 10, 10, -10],
    tickStep: 2,
  },
  {
    id: "trigpi",
    label: "[-2π ; 2π] · pas π/2",
    bbox: [-6.6, 2.2, 6.6, -2.2],
    tickStep: Math.PI / 2,
    isPi: true,
  },
];

const TICK_STEPS: Array<{ label: string; value: number; isPi?: boolean }> = [
  { label: "0,25", value: 0.25 },
  { label: "0,5", value: 0.5 },
  { label: "1", value: 1 },
  { label: "2", value: 2 },
  { label: "π/2", value: Math.PI / 2, isPi: true },
];

const REMARKABLE_TRIG: Array<{
  deg: number;
  rad: string;
  cos: string;
  sin: string;
  tan: string;
}> = [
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

function fmt(n: number, decimals = 2): string {
  if (!Number.isFinite(n)) return "Indéfini";
  const rounded = Math.abs(n) < 1e-9 ? 0 : n;
  return rounded.toFixed(decimals).replace(".", ",");
}

function normalizeDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function parseFractionParts(raw: string): {
  sign: string;
  num: string;
  den: string;
} | null {
  const trimmed = raw.trim();
  const slashIdx = trimmed.indexOf("/");
  if (slashIdx <= 0 || slashIdx >= trimmed.length - 1) return null;
  let num = trimmed.slice(0, slashIdx).trim();
  const den = trimmed.slice(slashIdx + 1).trim();
  let sign = "";
  if (num.startsWith("−") || num.startsWith("-")) {
    sign = "−";
    num = num.slice(1).trim();
  }
  if (!num || !den) return null;
  return { sign, num, den };
}

function formatTrigFractionHtml(raw: string, fontSizePx = 11): string {
  const parts = parseFractionParts(raw);
  if (!parts) {
    return `<span style="display:inline-flex;align-items:center;justify-content:center;font-size:${fontSizePx}px;line-height:1;">${raw}</span>`;
  }
  const subPx = Math.max(8.5, Number((fontSizePx * 0.84).toFixed(1)));
  const signHtml = parts.sign
    ? `<span style="font-size:${fontSizePx}px;line-height:1;margin-right:1px;">${parts.sign}</span>`
    : "";
  return `<span style="display:inline-flex;align-items:center;justify-content:center;line-height:1;vertical-align:middle;">${signHtml}<span style="display:inline-flex;flex-direction:column;align-items:center;line-height:1.05;font-size:${subPx}px;"><span style="padding:0 2.5px 1.5px;border-bottom:1.25px solid currentColor;text-align:center;">${parts.num}</span><span style="padding:1.5px 2px 0;text-align:center;">${parts.den}</span></span></span>`;
}

function StackedMathValue({ value }: { value: string }) {
  const parts = parseFractionParts(value);
  if (!parts) return <span>{value}</span>;
  return (
    <span className="inline-flex items-center align-middle leading-none">
      {parts.sign && <span className="mr-0.5">{parts.sign}</span>}
      <span className="inline-flex flex-col items-center text-[0.82em] leading-[1.05]">
        <span className="border-b border-current px-1 pb-[1px] text-center">
          {parts.num}
        </span>
        <span className="px-0.5 pt-[1.5px] text-center">{parts.den}</span>
      </span>
    </span>
  );
}

function erfApprox(x: number): number {
  const sign = x >= 0 ? 1 : -1;
  const ax = Math.abs(x);
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;
  const t = 1 / (1 + p * ax);
  const y =
    1 -
    (((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t) *
      Math.exp(-ax * ax);
  return sign * y;
}

function normalCdf(x: number, mu: number, sigma: number): number {
  return 0.5 * (1 + erfApprox((x - mu) / (sigma * Math.SQRT2)));
}

function simpsonIntegral(
  fn: (x: number) => number,
  a: number,
  b: number,
  steps = 80
): number {
  if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(b - a) < 1e-9) {
    return 0;
  }
  const sign = b >= a ? 1 : -1;
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  const n = steps % 2 === 0 ? steps : steps + 1;
  const h = (hi - lo) / n;
  let sum = 0;
  for (let i = 0; i <= n; i++) {
    const x = lo + i * h;
    const y = fn(x);
    if (!Number.isFinite(y)) return NaN;
    const w = i === 0 || i === n ? 1 : i % 2 === 1 ? 4 : 2;
    sum += w * y;
  }
  return sign * ((h / 3) * sum);
}

function detectDocumentLightMode(): boolean {
  if (typeof document === "undefined") return false;
  return !document.documentElement.classList.contains("dark");
}

function resolveInitialModule(
  initialMode?: JSXGraphModuleId,
  spec?: JSXGraphStudioSpec | null
): JSXGraphModuleId {
  const m = spec?.mode;
  if (m === "trig" || m === "unit-circle") return "trig";
  if (m === "vectors") return "vectors";
  if (m === "calculus") return "calculus";
  if (m === "proba") return "proba";
  if (m === "custom") return "custom";
  if (
    spec &&
    (spec.points?.length ||
      spec.polygons?.length ||
      spec.circles?.length ||
      spec.segments?.length ||
      spec.vectors?.length ||
      spec.functions?.length)
  ) {
    return "custom";
  }
  return initialMode || "trig";
}

/** Courbe de y = f(x). JSXGraph fabrique la fonction des abscisses avec « eval », que la
 *  sécurité du site interdit : on la donne nous-mêmes. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function plotFunction(board: any, parents: unknown[], attributes: Record<string, unknown>) {
  const [f, from, to] = parents;
  return board.create(
    "curve",
    [
      (x: number) => x,
      f,
      from ?? (() => board.getBoundingBox()[0]),
      to ?? (() => board.getBoundingBox()[2]),
    ],
    attributes
  );
}

function safeCompileMath(expr: string): (x: number) => number {
  const cleaned = expr
    .trim()
    .replace(/^y\s*=\s*/i, "")
    .replace(/^f\(x\)\s*=\s*/i, "")
    .replace(/\bln\(/g, "log(")
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .replace(/π/g, "pi");
  try {
    const compiled = compile(cleaned || "x");
    return (x: number) => {
      try {
        const res = compiled.evaluate({ x, pi: Math.PI, e: Math.E });
        return typeof res === "number" && Number.isFinite(res) ? res : NaN;
      } catch {
        return NaN;
      }
    };
  } catch {
    return () => NaN;
  }
}

export const JSXGraphStudio = React.memo(function JSXGraphStudio({
  initialMode,
  spec = null,
  transparent = true,
  themeMode,
  accentHex = "#38bdf8",
  compact = false,
  allowModeSwitch = false,
  className = "",
  onInsertToBoard,
}: JSXGraphStudioProps) {
  const reactId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const boardId = `jxg-studio-${reactId}`;

  const [docLight, setDocLight] = useState<boolean>(() =>
    themeMode ? themeMode === "light" : detectDocumentLightMode()
  );

  useEffect(() => {
    if (themeMode) {
      setDocLight(themeMode === "light");
      return;
    }
    setDocLight(detectDocumentLightMode());
    if (typeof MutationObserver === "undefined") return;
    const obs = new MutationObserver(() => {
      setDocLight(detectDocumentLightMode());
    });
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => obs.disconnect();
  }, [themeMode]);

  const isLight = themeMode ? themeMode === "light" : docLight;
  const isTransparent = spec?.transparent ?? transparent;

  const [moduleId, setModuleId] = useState<JSXGraphModuleId>(() =>
    resolveInitialModule(initialMode, spec)
  );
  const [frameType, setFrameType] = useState<FrameType>(
    () => spec?.frame || "orthonormal"
  );
  // Axes visibles par défaut, grille masquée par défaut
  const [showAxes, setShowAxes] = useState<boolean>(spec?.axis !== false);
  const [showGrid, setShowGrid] = useState<boolean>(spec?.grid === true);
  const [angleUnit, setAngleUnit] = useState<"rad" | "deg">("rad");
  const [intervalMenuOpen, setIntervalMenuOpen] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const [userBbox, setUserBbox] = useState<[number, number, number, number] | null>(null);
  const [tickStep, setTickStep] = useState<number>(() =>
    resolveInitialModule(initialMode, spec) === "trig" ? 0.5 : 1
  );

  const customBbox = useMemo<[number, number, number, number] | null>(() => {
    if (userBbox) return userBbox;
    const raw = spec?.boundingbox;
    if (!raw) return null;
    if (moduleId === "trig") {
      const r = Math.max(0.5, spec?.radius ?? 1);
      const spanX = Math.abs(raw[2] - raw[0]);
      const spanY = Math.abs(raw[1] - raw[3]);
      // Prevent oversized AI bboxes (e.g. [-8, 8, 8, -8]) from shrinking the unit circle
      if (spanX > 4.6 * r || spanY > 4.6 * r || spanX < 2.2 * r || spanY < 2.2 * r) {
        return null;
      }
    }
    return raw;
  }, [userBbox, spec?.boundingbox, spec?.radius, moduleId]);

  const angleDeg = spec?.angleDeg ?? 30;
  const trigRadius = spec?.radius ?? 1;
  const vecA: [number, number] = [3, 1.5];
  const vecB: [number, number] = [1, 2.5];
  const fnExpr = spec?.fn || "0.25*x^3 - x + 0.5";
  const calcX0 = spec?.x0 ?? 1.2;
  const intBounds: [number, number] = spec?.integralBounds ?? [-1, 2];
  const probaLaw: ProbaLawId = spec?.probaLaw || "normal";
  const mu = spec?.mu ?? 0;
  const sigma = spec?.sigma ?? 1;
  const lambda = spec?.lambda ?? 0.8;
  const uniRange: [number, number] = [-2, 3];
  const probaBounds: [number, number] = spec?.bounds ?? [-1, 1];
  const customPoints = useMemo(() => spec?.points ?? [], [spec?.points]);

  useEffect(() => {
    if (!spec) return;
    const nextMod = resolveInitialModule(initialMode, spec);
    setModuleId(nextMod);
    setUserBbox(null);
    setTickStep(nextMod === "trig" ? 0.5 : 1);
  }, [spec, initialMode]);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsFullscreen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isFullscreen]);

  const jxgRef = useRef<JxgModuleLike | null>(null);
  const boardRef = useRef<JxgBoardLike | null>(null);
  const stageWrapRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!intervalMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIntervalMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [intervalMenuOpen]);

  const fnCompiled = useMemo(() => safeCompileMath(fnExpr), [fnExpr]);

  const trigMetrics = useMemo(() => {
    const deg = normalizeDeg(angleDeg);
    const rad = (deg * Math.PI) / 180;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    const t = Math.abs(c) < 1e-4 ? NaN : s / c;
    const exact = REMARKABLE_TRIG.find((r) => Math.abs(r.deg - deg) <= 0.6);
    return { deg, rad, cos: c, sin: s, tan: t, exact };
  }, [angleDeg]);

  const vectorMetrics = useMemo(() => {
    const normU = Math.hypot(vecA[0], vecA[1]);
    const normV = Math.hypot(vecB[0], vecB[1]);
    const dot = vecA[0] * vecB[0] + vecA[1] * vecB[1];
    const denom = normU * normV;
    const cosAng = denom > 1e-9 ? Math.max(-1, Math.min(1, dot / denom)) : 1;
    const angle = (Math.acos(cosAng) * 180) / Math.PI;
    const v2 = vecB[0] * vecB[0] + vecB[1] * vecB[1];
    const proj: [number, number] =
      v2 > 1e-9 ? [(dot / v2) * vecB[0], (dot / v2) * vecB[1]] : [0, 0];
    return { normU, normV, dot, angle, proj };
  }, []);

  const calcMetrics = useMemo(() => {
    const h = 1e-4;
    const fx = fnCompiled(calcX0);
    const fp = (fnCompiled(calcX0 + h) - fnCompiled(calcX0 - h)) / (2 * h);
    const integralVal = simpsonIntegral(fnCompiled, intBounds[0], intBounds[1]);
    return { fx, fp, integralVal };
  }, [fnCompiled, calcX0, intBounds]);

  const probaMetrics = useMemo(() => {
    const lo = Math.min(probaBounds[0], probaBounds[1]);
    const hi = Math.max(probaBounds[0], probaBounds[1]);
    if (probaLaw === "normal") {
      const s = Math.max(0.1, sigma);
      const pInterval = Math.max(0, normalCdf(hi, mu, s) - normalCdf(lo, mu, s));
      return {
        lo,
        hi,
        pInterval,
        mean: mu,
        std: s,
        lawLabel: `𝒩(${fmt(mu, 1)} ; ${fmt(s * s, 2)})`,
      };
    }
    if (probaLaw === "exponential") {
      const l = Math.max(0.1, lambda);
      const cdf = (x: number) => (x <= 0 ? 0 : 1 - Math.exp(-l * x));
      return {
        lo,
        hi,
        pInterval: Math.max(0, cdf(hi) - cdf(lo)),
        mean: 1 / l,
        std: 1 / l,
        lawLabel: `ℰ(λ = ${fmt(l, 2)})`,
      };
    }
    const u0 = Math.min(uniRange[0], uniRange[1]);
    const u1 = Math.max(uniRange[0] + 0.5, uniRange[1]);
    const span = u1 - u0;
    const cdf = (x: number) => (x <= u0 ? 0 : x >= u1 ? 1 : (x - u0) / span);
    return {
      lo,
      hi,
      pInterval: Math.max(0, cdf(hi) - cdf(lo)),
      mean: (u0 + u1) / 2,
      std: span / Math.sqrt(12),
      lawLabel: `𝒰([${fmt(u0, 1)} ; ${fmt(u1, 1)}])`,
    };
  }, [probaLaw, mu, sigma, lambda, probaBounds]);

  const palette = useMemo(() => {
    return isLight
      ? {
          axis: "rgba(15, 23, 42, 0.58)",
          grid: "rgba(15, 23, 42, 0.11)",
          label: "#334155",
          ink: "#0f172a",
          muted: "rgba(15, 23, 42, 0.58)",
          trigCircle: "#7c3aed",
          trigAngle: "#e11d48",
          trigCos: "#0284c7",
          trigSin: "#059669",
          trigTan: "#d97706",
          vecU: "#0284c7",
          vecV: "#7c3aed",
          vecSum: "#059669",
          vecProj: "#d97706",
          vecNormal: "#db2777",
          curve: "#0284c7",
          deriv: "#7c3aed",
          tangent: "#d97706",
          integral: "#10b981",
        }
      : {
          axis: "rgba(255, 255, 255, 0.44)",
          grid: "rgba(255, 255, 255, 0.09)",
          label: "#cbd5e1",
          ink: "#f8fafc",
          muted: "rgba(248, 250, 252, 0.58)",
          trigCircle: "#c084fc",
          trigAngle: "#fb7185",
          trigCos: "#38bdf8",
          trigSin: "#34d399",
          trigTan: "#fbbf24",
          vecU: "#38bdf8",
          vecV: "#a78bfa",
          vecSum: "#34d399",
          vecProj: "#fbbf24",
          vecNormal: "#f472b6",
          curve: "#38bdf8",
          deriv: "#c084fc",
          tangent: "#fbbf24",
          integral: "#34d399",
        };
  }, [isLight]);

  const getInitialBoundingBox = useCallback((): [number, number, number, number] => {
    if (customBbox) return customBbox;
    if (moduleId === "trig") {
      const r = Math.max(0.5, trigRadius);
      return [-2.06 * r, 2.02 * r, 2.06 * r, -2.02 * r];
    }
    if (moduleId === "vectors") return [-4.5, 4.5, 4.5, -4.5];
    if (moduleId === "calculus") return [-4.5, 4.5, 4.5, -4.5];
    if (moduleId === "proba") {
      if (probaLaw === "exponential") return [-0.6, 1.5, 5.2, -0.35];
      if (probaLaw === "uniform") return [-3.5, 0.8, 4.5, -0.25];
      return [-4.2, 0.72, 4.2, -0.18];
    }
    return [-5, 5, 5, -5];
  }, [customBbox, moduleId, probaLaw, trigRadius]);

  // Safe, lifecycle-managed ResizeObserver (replaces JSXGraph's internal uncancelled setTimeout observer)
  useEffect(() => {
    const el = stageWrapRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let rafId = 0;
    let lastW = 0;
    let lastH = 0;
    const obs = new ResizeObserver((entries) => {
      const rect = entries[entries.length - 1]?.contentRect;
      if (!rect) return;
      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      if (w <= 40 || h <= 40 || (w === lastW && h === lastH)) return;
      lastW = w;
      lastH = h;
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        const b = boardRef.current;
        if (b && b.renderer && typeof b.resizeContainer === "function") {
          try {
            b.resizeContainer(w, h, true);
            b.setBoundingBox(b.getBoundingBox(), moduleId !== "proba");
            b.update();
          } catch {
            // ignore transient layout errors
          }
        }
      });
    });
    obs.observe(el);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      obs.disconnect();
    };
  }, [moduleId]);

  // Resize JSXGraph container smoothly when fullscreen changes
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const b = boardRef.current;
      const el = stageWrapRef.current;
      if (b && b.renderer && typeof b.resizeContainer === "function" && el) {
        const w = el.clientWidth;
        const h = el.clientHeight;
        if (w > 40 && h > 40) {
          try {
            b.resizeContainer(w, h);
            b.setBoundingBox(b.getBoundingBox(), moduleId !== "proba");
            b.update();
          } catch {
            // ignore transient resize errors
          }
        }
      }
    }, 60);
    return () => window.clearTimeout(timer);
  }, [isFullscreen, moduleId]);

  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      const mod = await import("jsxgraph");
      const host = document.getElementById(boardId);
      if (cancelled || !host) return;
      const JXG = ((mod as unknown as { default?: JxgModuleLike }).default ??
        mod) as unknown as JxgModuleLike;
      jxgRef.current = JXG;

      const isProba = moduleId === "proba";
      const bbox = getInitialBoundingBox();
      const usePiScale = frameType === "trig-pi" || Math.abs(tickStep - Math.PI / 2) < 1e-3;
      const majorTickSize = showGrid && frameType !== "minimal" ? -1 : 6;

      const isTrig = moduleId === "trig";
      const board = JXG.JSXGraph.initBoard(boardId, {
        boundingbox: bbox,
        axis: showAxes && frameType !== "minimal",
        grid: showGrid && frameType !== "minimal",
        showCopyright: false,
        showNavigation: false,
        keepaspectratio: !isProba,
        resize: { enabled: false },
        pan: { enabled: true, needShift: false },
        zoom: { enabled: true, wheel: true, needShift: false, factorX: 1.15, factorY: 1.15 },
        defaultAxes: {
          x: {
            strokeColor: palette.axis,
            strokeWidth: 1.3,
            lastArrow: true,
            ticks: {
              strokeColor: showGrid ? palette.grid : palette.axis,
              majorHeight: majorTickSize,
              minorTicks: showGrid ? 1 : 0,
              ticksDistance: tickStep,
              insertTicks: false,
              drawZero: false,
              drawLabels: !isTrig,
              scale: usePiScale ? Math.PI / 2 : 1,
              scaleSymbol: usePiScale ? "π/2" : "",
              label: { strokeColor: palette.label, fontSize: 10 },
            },
          },
          y: {
            strokeColor: palette.axis,
            strokeWidth: 1.3,
            lastArrow: true,
            ticks: {
              strokeColor: showGrid ? palette.grid : palette.axis,
              majorHeight: majorTickSize,
              minorTicks: showGrid ? 1 : 0,
              ticksDistance: moduleId === "proba" ? 0.2 : tickStep,
              insertTicks: false,
              drawZero: false,
              drawLabels: !isTrig,
              label: { strokeColor: palette.label, fontSize: 10 },
            },
          },
        },
      });
      boardRef.current = board;

      if (isTrig) {
        const R = Math.max(0.5, trigRadius);
        const O = board.create("point", [0, 0], {
          name: "O",
          fixed: true,
          highlight: false,
          showInfobox: false,
          size: 2.5,
          strokeColor: palette.ink,
          fillColor: palette.ink,
          label: { strokeColor: palette.ink, fontSize: 11, offset: [-16, -15] },
        });
        const XUnit = board.create("point", [R, 0], {
          visible: false,
          fixed: true,
        });
        board.create("circle", [O, R], {
          fixed: true,
          highlight: false,
          strokeColor: palette.trigCircle,
          strokeWidth: 2,
          fillColor: palette.trigCircle,
          fillOpacity: 0.04,
        });

        if (showAxes && frameType !== "minimal") {
          const bNow = board.getBoundingBox();
          board.create("text", [Math.min(bNow[2] - 0.14 * R, 1.86 * R), -0.15 * R, "x"], {
            fixed: true,
            highlight: false,
            strokeColor: palette.label,
            fontSize: 11,
            cssStyle: "font-weight:600;font-style:italic;",
          });
          board.create("text", [-0.15 * R, Math.min(bNow[1] - 0.16 * R, 1.76 * R), "y"], {
            fixed: true,
            highlight: false,
            strokeColor: palette.label,
            fontSize: 11,
            cssStyle: "font-weight:600;font-style:italic;",
          });
        }

        // Tous les 16 angles remarquables centrés radialement dans l'axe exact de leur point
        // avec décalage radial alterné pour que les fractions empilées ne se chevauchent jamais verticalement
        for (const ang of REMARKABLE_TRIG) {
          const aRad = (ang.deg * Math.PI) / 180;
          const px = R * Math.cos(aRad);
          const py = R * Math.sin(aRad);
          const isCurrent = Math.abs(normalizeDeg(angleDeg) - ang.deg) <= 0.6;
          const activeAngColor = palette.trigAngle;

          board.create(
            "segment",
            [
              [0.955 * px, 0.955 * py],
              [1.055 * px, 1.055 * py],
            ],
            {
              fixed: true,
              highlight: false,
              strokeColor: isCurrent ? activeAngColor : palette.trigCircle,
              strokeWidth: isCurrent ? 2.2 : 1.25,
              strokeOpacity: isCurrent ? 0.95 : 0.68,
            }
          );

          board.create("point", [px, py], {
            name: "",
            fixed: true,
            highlight: false,
            showInfobox: false,
            size: isCurrent ? 3.8 : 2.3,
            strokeColor: isCurrent ? activeAngColor : palette.trigCircle,
            fillColor: isCurrent ? activeAngColor : palette.ink,
          });

          const isCardinal = ang.deg === 0 || ang.deg === 90 || ang.deg === 180 || ang.deg === 270;
          const isNear45 = ang.deg % 90 === 45;
          const isNear30Or60 = ang.deg % 90 === 30 || ang.deg % 90 === 60;
          const outerRadius = isCardinal
            ? 1.26 * R
            : isNear45
              ? 1.44 * R
              : isNear30Or60
                ? 1.33 * R
                : 1.36 * R;
          let lx = outerRadius * Math.cos(aRad);
          let ly = outerRadius * Math.sin(aRad);
          if (ang.deg === 0) {
            lx = 1.18 * R;
            ly = -0.17 * R;
          } else if (ang.deg === 180) {
            lx = -1.2 * R;
            ly = 0.16 * R;
          } else if (ang.deg === 90) {
            lx = 0.17 * R;
            ly = 1.34 * R;
          } else if (ang.deg === 270) {
            lx = 0.19 * R;
            ly = -1.36 * R;
          } else if (ang.deg === 30 || ang.deg === 150 || ang.deg === 210 || ang.deg === 330) {
            ly *= 0.94;
            lx *= 1.04;
          } else if (ang.deg === 60 || ang.deg === 120 || ang.deg === 240 || ang.deg === 300) {
            ly *= 1.08;
            lx *= 0.94;
          }

          const rawText = angleUnit === "rad" ? ang.rad : `${ang.deg}°`;
          const labelHtml =
            angleUnit === "rad"
              ? formatTrigFractionHtml(rawText, isCurrent ? 12 : 10)
              : rawText;

          board.create("text", [lx, ly, labelHtml], {
            fixed: true,
            highlight: false,
            display: "html",
            strokeColor: isCurrent ? activeAngColor : palette.label,
            fontSize: isCurrent ? 12 : 10,
            cssStyle: isCurrent ? "font-weight:700;" : "font-weight:500;",
            anchorX: "middle",
            anchorY: "middle",
          });
        }

        const rad0 = (angleDeg * Math.PI) / 180;
        const mx = R * Math.cos(rad0);
        const my = R * Math.sin(rad0);
        const mLabelDir = -16;
        const M = board.create("point", [mx, my], {
          name: "M",
          fixed: true,
          highlight: false,
          showInfobox: false,
          size: 4.8,
          strokeColor: palette.trigAngle,
          fillColor: palette.trigAngle,
          label: {
            strokeColor: palette.ink,
            fontSize: 12,
            offset: [
              Math.round(mLabelDir * Math.cos(rad0)),
              Math.round(mLabelDir * Math.sin(rad0)) || -13,
            ],
          },
        });

        board.create("segment", [O, M], {
          fixed: true,
          highlight: false,
          strokeColor: palette.trigAngle,
          strokeWidth: 2.1,
        });

        board.create("angle", [XUnit, O, M], {
          fixed: true,
          highlight: false,
          radius: 0.34 * R,
          fillColor: palette.trigAngle,
          fillOpacity: 0.18,
          strokeColor: palette.trigAngle,
          strokeWidth: 1.7,
          name: "θ",
          label: { strokeColor: palette.trigAngle, fontSize: 11.5 },
        });

        // Projections orthogonales cos(θ) et sin(θ) avec repères d'angle droit explicites
        const H = board.create("point", [mx, 0], {
          name: "",
          size: 2.8,
          fixed: true,
          highlight: false,
          showInfobox: false,
          strokeColor: palette.trigCos,
          fillColor: palette.trigCos,
        });
        const K = board.create("point", [0, my], {
          name: "",
          size: 2.8,
          fixed: true,
          highlight: false,
          showInfobox: false,
          strokeColor: palette.trigSin,
          fillColor: palette.trigSin,
        });

        board.create("segment", [O, H], {
          fixed: true,
          highlight: false,
          strokeColor: palette.trigCos,
          strokeWidth: 3.4,
        });
        // Ligne de projection verticale vers l'axe des cosinus (x)
        board.create("segment", [M, H], {
          fixed: true,
          highlight: false,
          strokeColor: palette.trigCos,
          strokeOpacity: 0.48,
          strokeWidth: 1.3,
          dash: 2,
        });
        board.create("segment", [O, K], {
          fixed: true,
          highlight: false,
          strokeColor: palette.trigSin,
          strokeWidth: 3.4,
        });
        // Ligne de projection horizontale vers l'axe des sinus (y)
        board.create("segment", [M, K], {
          fixed: true,
          highlight: false,
          strokeColor: palette.trigSin,
          strokeOpacity: 0.48,
          strokeWidth: 1.3,
          dash: 2,
        });

        // Petits angles droits de projection sur H et K (lèvent toute ambiguïté sur les pointillés)
        const sqSize = 0.055 * R;
        if (Math.abs(mx) > 0.14 * R && Math.abs(my) > 0.14 * R) {
          const sx = mx >= 0 ? -1 : 1;
          const sy = my >= 0 ? 1 : -1;
          board.create(
            "curve",
            [
              [mx + sx * sqSize, mx + sx * sqSize, mx],
              [0, sy * sqSize, sy * sqSize],
            ],
            {
              fixed: true,
              highlight: false,
              strokeColor: palette.trigCos,
              strokeOpacity: 0.6,
              strokeWidth: 1.1,
            }
          );
          board.create(
            "curve",
            [
              [0, -sx * sqSize, -sx * sqSize],
              [my - sy * sqSize, my - sy * sqSize, my],
            ],
            {
              fixed: true,
              highlight: false,
              strokeColor: palette.trigSin,
              strokeOpacity: 0.6,
              strokeWidth: 1.1,
            }
          );
        }

        // Étiquettes directes cos θ et sin θ sur les segments projetés
        if (Math.abs(mx) > 0.22 * R) {
          board.create(
            "text",
            [mx * 0.5, my >= 0 ? -0.1 * R : 0.1 * R, "cos θ"],
            {
              fixed: true,
              highlight: false,
              strokeColor: palette.trigCos,
              fontSize: 10.5,
              cssStyle: "font-weight:700;",
              anchorX: "middle",
              anchorY: "middle",
            }
          );
        }
        if (Math.abs(my) > 0.22 * R) {
          board.create(
            "text",
            [mx >= 0 ? -0.14 * R : 0.14 * R, my * 0.5, "sin θ"],
            {
              fixed: true,
              highlight: false,
              strokeColor: palette.trigSin,
              fontSize: 10.5,
              cssStyle: "font-weight:700;",
              anchorX: "middle",
              anchorY: "middle",
            }
          );
        }

        // Axe des tangentes (droite x = R) et segment tan(θ) en couleur assortie (#fbbf24)
        board.create("line", [[R, -1], [R, 1]], {
          strokeColor: palette.trigTan,
          strokeOpacity: 0.34,
          strokeWidth: 1.2,
          dash: 2,
          fixed: true,
          highlight: false,
        });

        if (Math.abs(mx) > 0.08 * R) {
          const tanY = (R * my) / mx;
          if (Math.abs(tanY) <= 2.4 * R) {
            const T = board.create("point", [R, tanY], {
              name: "T",
              size: 3.4,
              fixed: true,
              highlight: false,
              showInfobox: false,
              strokeColor: palette.trigTan,
              fillColor: palette.trigTan,
              label: { strokeColor: palette.trigTan, fontSize: 11, offset: [9, tanY >= 0 ? 8 : -10] },
            });
            board.create("segment", [XUnit, T], {
              fixed: true,
              highlight: false,
              strokeColor: palette.trigTan,
              strokeWidth: 2.8,
            });
            if (Math.abs(tanY) > 0.22 * R) {
              board.create("text", [R + 0.14 * R, tanY * 0.56, "tan θ"], {
                fixed: true,
                highlight: false,
                strokeColor: palette.trigTan,
                fontSize: 10.5,
                cssStyle: "font-weight:700;",
                anchorX: "left",
                anchorY: "middle",
              });
            }
            board.create("line", [O, M], {
              fixed: true,
              highlight: false,
              strokeColor: palette.trigTan,
              strokeOpacity: 0.36,
              strokeWidth: 1.1,
              dash: 2,
            });
          }
        }
      } else if (moduleId === "vectors") {
        const O = board.create("point", [0, 0], {
          name: "O",
          fixed: true,
          highlight: false,
          showInfobox: false,
          size: 3,
          strokeColor: palette.ink,
          fillColor: palette.ink,
          label: { strokeColor: palette.ink, fontSize: 11, offset: [-14, -12] },
        });
        const A = board.create("point", vecA, {
          name: "A",
          fixed: true,
          highlight: false,
          showInfobox: false,
          size: 4,
          strokeColor: palette.vecU,
          fillColor: palette.vecU,
          label: { strokeColor: palette.vecU, fontSize: 12, offset: [8, 8] },
        });
        const B = board.create("point", vecB, {
          name: "B",
          fixed: true,
          highlight: false,
          showInfobox: false,
          size: 4,
          strokeColor: palette.vecV,
          fillColor: palette.vecV,
          label: { strokeColor: palette.vecV, fontSize: 12, offset: [8, 8] },
        });

        board.create("arrow", [O, A], {
          fixed: true,
          highlight: false,
          strokeColor: palette.vecU,
          strokeWidth: 2.5,
          name: "u",
          withLabel: true,
          label: { strokeColor: palette.vecU, fontSize: 12, offset: [-8, -12] },
        });
        board.create("arrow", [O, B], {
          fixed: true,
          highlight: false,
          strokeColor: palette.vecV,
          strokeWidth: 2.5,
          name: "v",
          withLabel: true,
          label: { strokeColor: palette.vecV, fontSize: 12, offset: [-14, 6] },
        });
        board.create("angle", [A, O, B], {
          fixed: true,
          highlight: false,
          radius: 0.65,
          fillColor: accentHex,
          fillOpacity: 0.16,
          strokeColor: accentHex,
          strokeWidth: 1.4,
          name: "α",
          label: { strokeColor: palette.ink, fontSize: 11 },
        });

        const S = board.create("point", [vecA[0] + vecB[0], vecA[1] + vecB[1]], {
          name: "A+B",
          size: 3,
          fixed: true,
          highlight: false,
          showInfobox: false,
          strokeColor: palette.vecSum,
          fillColor: palette.vecSum,
          label: { strokeColor: palette.vecSum, fontSize: 11, offset: [8, 6] },
        });
        board.create("arrow", [O, S], {
          fixed: true,
          highlight: false,
          strokeColor: palette.vecSum,
          strokeWidth: 2.2,
          name: "u+v",
          withLabel: true,
          label: { strokeColor: palette.vecSum, fontSize: 11, offset: [6, 12] },
        });
        board.create("segment", [A, S], {
          fixed: true,
          highlight: false,
          strokeColor: palette.vecSum,
          strokeOpacity: 0.45,
          strokeWidth: 1.2,
          dash: 2,
        });
        board.create("segment", [B, S], {
          fixed: true,
          highlight: false,
          strokeColor: palette.vecSum,
          strokeOpacity: 0.45,
          strokeWidth: 1.2,
          dash: 2,
        });

        board.create("line", [O, B], {
          fixed: true,
          highlight: false,
          strokeColor: palette.vecV,
          strokeOpacity: 0.28,
          strokeWidth: 1.1,
          dash: 2,
        });
        const P = board.create("point", vectorMetrics.proj, {
          name: "H",
          size: 3.2,
          fixed: true,
          highlight: false,
          showInfobox: false,
          strokeColor: palette.vecProj,
          fillColor: palette.vecProj,
          label: { strokeColor: palette.vecProj, fontSize: 11, offset: [8, -12] },
        });
        board.create("arrow", [O, P], {
          fixed: true,
          highlight: false,
          strokeColor: palette.vecProj,
          strokeWidth: 2.3,
        });
        board.create("segment", [A, P], {
          fixed: true,
          highlight: false,
          strokeColor: palette.vecProj,
          strokeWidth: 1.6,
          dash: 2,
        });

        const N = board.create("point", [-vecB[1], vecB[0]], {
          name: "n",
          size: 2.8,
          fixed: true,
          highlight: false,
          showInfobox: false,
          strokeColor: palette.vecNormal,
          fillColor: palette.vecNormal,
          label: { strokeColor: palette.vecNormal, fontSize: 11, offset: [-14, 6] },
        });
        board.create("arrow", [O, N], {
          fixed: true,
          highlight: false,
          strokeColor: palette.vecNormal,
          strokeWidth: 2,
          dash: 1,
        });
      } else if (moduleId === "calculus") {
        const f = fnCompiled;
        const graph = plotFunction(board, [f], {
          strokeColor: palette.curve,
          strokeWidth: 2.6,
          highlight: false,
        });

        const h = 1e-4;
        plotFunction(board, [(x: number) => (f(x + h) - f(x - h)) / (2 * h)],
          {
            strokeColor: palette.deriv,
            strokeWidth: 1.8,
            dash: 2,
            highlight: false,
          }
        );

        const X0 = board.create("point", [calcX0, 0], {
          name: "a",
          size: 3.8,
          fixed: true,
          highlight: false,
          showInfobox: false,
          strokeColor: palette.tangent,
          fillColor: palette.tangent,
          label: { strokeColor: palette.tangent, fontSize: 11, offset: [0, -15] },
        });

        const M = board.create("point", [calcX0, f(calcX0)], {
          name: "M",
          size: 4,
          fixed: true,
          highlight: false,
          showInfobox: false,
          strokeColor: palette.tangent,
          fillColor: palette.tangent,
          label: { strokeColor: palette.ink, fontSize: 11, offset: [8, 10] },
        });
        board.create("segment", [X0, M], {
          fixed: true,
          highlight: false,
          strokeColor: palette.tangent,
          strokeOpacity: 0.45,
          strokeWidth: 1.2,
          dash: 2,
        });

        const fp = (f(calcX0 + h) - f(calcX0 - h)) / (2 * h);
        const T2 = board.create("point", [calcX0 + 1, f(calcX0) + fp], {
          visible: false,
          fixed: true,
        });
        board.create("line", [M, T2], {
          fixed: true,
          highlight: false,
          strokeColor: palette.tangent,
          strokeWidth: 2,
        });

        board.create("integral", [[intBounds[0], intBounds[1]], graph], {
          fillColor: palette.integral,
          fillOpacity: 0.22,
          strokeWidth: 0,
          highlight: false,
          curveLeft: { visible: false },
          curveRight: { visible: false },
        });
      } else if (moduleId === "proba") {
        const pdf = (x: number): number => {
          if (probaLaw === "normal") {
            const s = Math.max(0.1, sigma);
            const z = (x - mu) / s;
            return (1 / (s * Math.sqrt(2 * Math.PI))) * Math.exp(-0.5 * z * z);
          }
          if (probaLaw === "exponential") {
            const l = Math.max(0.1, lambda);
            return x < 0 ? 0 : l * Math.exp(-l * x);
          }
          const u0 = Math.min(uniRange[0], uniRange[1]);
          const u1 = Math.max(uniRange[0] + 0.5, uniRange[1]);
          return x >= u0 && x <= u1 ? 1 / (u1 - u0) : 0;
        };

        const curve = plotFunction(board, [pdf], {
          strokeColor: palette.curve,
          strokeWidth: 2.5,
          highlight: false,
        });

        const lo = Math.min(probaBounds[0], probaBounds[1]);
        const hi = Math.max(probaBounds[0], probaBounds[1]);
        board.create("point", [lo, 0], {
          name: "a",
          size: 3.5,
          fixed: true,
          highlight: false,
          showInfobox: false,
          strokeColor: palette.integral,
          fillColor: palette.integral,
          label: { strokeColor: palette.integral, fontSize: 11, offset: [-6, -15] },
        });
        board.create("point", [hi, 0], {
          name: "b",
          size: 3.5,
          fixed: true,
          highlight: false,
          showInfobox: false,
          strokeColor: palette.integral,
          fillColor: palette.integral,
          label: { strokeColor: palette.integral, fontSize: 11, offset: [4, -15] },
        });

        board.create("integral", [[lo, hi], curve], {
          fillColor: palette.integral,
          fillOpacity: 0.28,
          strokeWidth: 0,
          highlight: false,
          curveLeft: { visible: false },
          curveRight: { visible: false },
        });

        if (probaLaw === "normal") {
          const s = Math.max(0.1, sigma);
          board.create("segment", [[mu, 0], [mu, pdf(mu)]], {
            fixed: true,
            highlight: false,
            strokeColor: palette.tangent,
            strokeWidth: 1.5,
            dash: 2,
          });
          board.create("segment", [[mu - s, 0], [mu - s, pdf(mu - s)]], {
            fixed: true,
            highlight: false,
            strokeColor: palette.muted,
            strokeWidth: 1.1,
            dash: 3,
          });
          board.create("segment", [[mu + s, 0], [mu + s, pdf(mu + s)]], {
            fixed: true,
            highlight: false,
            strokeColor: palette.muted,
            strokeWidth: 1.1,
            dash: 3,
          });
        }
      } else if (moduleId === "custom" && spec) {
        const pointMap = new Map<string, JxgElementLike>();
        for (const pt of customPoints) {
          const ox = pt.coords[0] >= 0 ? 8 : -12;
          const oy = pt.coords[1] >= 0 ? 10 : -14;
          const p = board.create("point", [pt.coords[0], pt.coords[1]], {
            name: pt.label ?? pt.name,
            size: 3.8,
            fixed: true,
            highlight: false,
            showInfobox: false,
            strokeColor: pt.color || accentHex,
            fillColor: pt.color || accentHex,
            label: { strokeColor: palette.ink, fontSize: 11.5, offset: [ox, oy] },
          });
          pointMap.set(pt.name, p);
        }

        for (const poly of spec.polygons ?? []) {
          const pts = poly.points.map((n) => pointMap.get(n)).filter(Boolean);
          if (pts.length >= 3) {
            board.create("polygon", pts, {
              fixed: true,
              highlight: false,
              fillColor: poly.color || accentHex,
              fillOpacity: 0.14,
              borders: { strokeColor: poly.color || accentHex, strokeWidth: 1.8, highlight: false },
            });
          }
        }

        for (const c of spec.circles ?? []) {
          const center = pointMap.get(c.center);
          if (!center) continue;
          const through = c.through ? pointMap.get(c.through) : undefined;
          board.create("circle", [center, through ?? c.radius ?? 2], {
            fixed: true,
            highlight: false,
            strokeColor: c.color || "#c084fc",
            strokeWidth: 1.9,
            fillColor: c.color || "#c084fc",
            fillOpacity: 0.05,
          });
        }

        for (const ang of spec.angles ?? []) {
          const [n1, n2, n3] = ang.points;
          const p1 = pointMap.get(n1);
          const p2 = pointMap.get(n2);
          const p3 = pointMap.get(n3);
          if (p1 && p2 && p3) {
            board.create("angle", [p1, p2, p3], {
              fixed: true,
              highlight: false,
              radius: ang.radius ?? 0.6,
              strokeColor: ang.color || "#fbbf24",
              fillColor: ang.color || "#fbbf24",
              fillOpacity: 0.18,
              name: ang.label || "α",
              label: { strokeColor: palette.ink, fontSize: 11 },
            });
          }
        }

        for (const seg of [
          ...(spec.segments ?? []),
          ...(spec.vectors ?? []).map((v) => ({ ...v, isVector: true })),
        ]) {
          const a = pointMap.get(seg.from);
          const b = pointMap.get(seg.to);
          if (!a || !b) continue;
          board.create(seg.isVector ? "arrow" : "segment", [a, b], {
            fixed: true,
            highlight: false,
            strokeColor: seg.color || (seg.isVector ? "#fbbf24" : palette.ink),
            strokeWidth: seg.isVector ? 2.4 : 1.8,
            dash: seg.dashed ? 2 : 0,
            name: seg.label || "",
            withLabel: Boolean(seg.label),
            label: { strokeColor: seg.color || palette.ink, fontSize: 11, offset: [6, 10] },
          });
        }

        for (const fnSpec of spec.functions ?? []) {
          const f = safeCompileMath(fnSpec.fn);
          plotFunction(board, [f], {
            strokeColor: fnSpec.color || "#34d399",
            strokeWidth: 2.3,
            highlight: false,
          });
        }
      }
    };

    void init();

    return () => {
      cancelled = true;
      const prev = boardRef.current;
      boardRef.current = null;
      if (prev && prev.renderer && jxgRef.current) {
        try {
          jxgRef.current.JSXGraph.freeBoard(prev);
        } catch {
          // ignore cleanup
        }
      }
    };
  }, [
    boardId,
    moduleId,
    frameType,
    showAxes,
    showGrid,
    angleUnit,
    tickStep,
    angleDeg,
    trigRadius,
    fnCompiled,
    calcX0,
    intBounds,
    probaLaw,
    mu,
    sigma,
    lambda,
    probaBounds,
    customPoints,
    vectorMetrics.proj,
    spec,
    palette,
    accentHex,
    getInitialBoundingBox,
  ]);

  // Pan & zoom controls
  const pan2D = useCallback(
    (dxFrac: number, dyFrac: number) => {
      const b = boardRef.current;
      if (!b || !b.renderer) return;
      const [left, top, right, bottom] = b.getBoundingBox();
      const w = right - left;
      const h = top - bottom;
      b.setBoundingBox(
        [left + dxFrac * w, top + dyFrac * h, right + dxFrac * w, bottom + dyFrac * h],
        moduleId !== "proba"
      );
    },
    [moduleId]
  );

  const zoom2D = useCallback(
    (factor: number) => {
      const b = boardRef.current;
      if (!b || !b.renderer) return;
      const [left, top, right, bottom] = b.getBoundingBox();
      const cx = (left + right) / 2;
      const cy = (top + bottom) / 2;
      const hw = ((right - left) / 2) * factor;
      const hh = ((top - bottom) / 2) * factor;
      b.setBoundingBox([cx - hw, cy + hh, cx + hw, cy - hh], moduleId !== "proba");
    },
    [moduleId]
  );

  const resetView = useCallback(() => {
    setUserBbox(null);
    setTickStep(moduleId === "trig" ? 0.5 : 1);
    const b = boardRef.current;
    if (b && b.renderer) {
      const r = Math.max(0.5, trigRadius);
      const fallbackBox: [number, number, number, number] =
        moduleId === "trig"
          ? [-2.06 * r, 2.02 * r, 2.06 * r, -2.02 * r]
          : spec?.boundingbox ??
            (moduleId === "proba"
              ? [-4.2, 0.72, 4.2, -0.18]
              : [-4.5, 4.5, 4.5, -4.5]);
      b.setBoundingBox(fallbackBox, moduleId !== "proba");
    }
  }, [moduleId, spec?.boundingbox, trigRadius]);

  const applyIntervalPreset = useCallback(
    (preset: IntervalPreset) => {
      setUserBbox(preset.bbox);
      setTickStep(preset.tickStep);
      setFrameType(preset.isPi ? "trig-pi" : "orthonormal");
      setIntervalMenuOpen(false);
    },
    []
  );

  const buildSummaryText = useCallback((): string => {
    if (moduleId === "trig") {
      return `Trigonométrie : θ = ${fmt(trigMetrics.deg, 1)}° (${trigMetrics.exact?.rad ?? `${fmt(trigMetrics.rad, 3)} rad`}), cos(θ) = ${trigMetrics.exact?.cos ?? fmt(trigMetrics.cos, 3)}, sin(θ) = ${trigMetrics.exact?.sin ?? fmt(trigMetrics.sin, 3)}`;
    }
    if (moduleId === "vectors") {
      return `Vecteurs : u(${fmt(vecA[0], 1)} ; ${fmt(vecA[1], 1)}), v(${fmt(vecB[0], 1)} ; ${fmt(vecB[1], 1)}), u·v = ${fmt(vectorMetrics.dot, 2)}, θ = ${fmt(vectorMetrics.angle, 1)}°`;
    }
    if (moduleId === "calculus") {
      return `Analyse f(x) = ${fnExpr} : f(${fmt(calcX0, 2)}) = ${fmt(calcMetrics.fx, 2)}, f'(${fmt(calcX0, 2)}) = ${fmt(calcMetrics.fp, 2)}, ∫[${fmt(intBounds[0], 1)};${fmt(intBounds[1], 1)}] f(t)dt = ${fmt(calcMetrics.integralVal, 3)}`;
    }
    if (moduleId === "proba") {
      return `${probaMetrics.lawLabel} : P(${fmt(probaMetrics.lo, 2)} ≤ X ≤ ${fmt(probaMetrics.hi, 2)}) = ${fmt(probaMetrics.pInterval, 4)}`;
    }
    return spec?.title || "Figure géométrique";
  }, [
    calcMetrics,
    calcX0,
    fnExpr,
    intBounds,
    moduleId,
    probaMetrics,
    spec?.title,
    trigMetrics,
    vectorMetrics.dot,
    vectorMetrics.angle,
  ]);

  const defaultTitleByModule: Record<JSXGraphModuleId, string> = {
    trig: "Cercle trigonométrique · cosinus, sinus et tangente",
    vectors: "Vecteurs & Projection orthogonale",
    calculus: "Analyse de courbe · tangente et intégrale",
    proba: "Loi de probabilité continue",
    custom: "Figure géométrique annotée",
  };
  const resolvedTitle = spec?.title?.trim() || defaultTitleByModule[moduleId];

  const legendItems = useMemo<
    Array<{ color: string; prefix?: string; mathValue?: string; label: string }>
  >(() => {
    if (moduleId === "trig") {
      const angLabel =
        angleUnit === "rad"
          ? trigMetrics.exact?.rad ?? `${fmt(trigMetrics.rad, 2)} rad`
          : `${fmt(trigMetrics.deg, 1)}°`;
      const cosVal = trigMetrics.exact?.cos ?? fmt(trigMetrics.cos, 3);
      const sinVal = trigMetrics.exact?.sin ?? fmt(trigMetrics.sin, 3);
      const tanVal = trigMetrics.exact?.tan ?? fmt(trigMetrics.tan, 3);
      return [
        { color: palette.trigCircle, prefix: "", label: `Cercle unité (r=${fmt(trigRadius, 1).replace(",0", "")})` },
        { color: palette.trigAngle, prefix: "θ = ", mathValue: angLabel, label: `θ = ${angLabel}` },
        { color: palette.trigCos, prefix: "cos(θ) = ", mathValue: cosVal, label: `cos(θ) = ${cosVal}` },
        { color: palette.trigSin, prefix: "sin(θ) = ", mathValue: sinVal, label: `sin(θ) = ${sinVal}` },
        { color: palette.trigTan, prefix: "tan(θ) = ", mathValue: tanVal, label: `tan(θ) = ${tanVal}` },
      ];
    }
    if (moduleId === "vectors") {
      return [
        { color: palette.vecU, prefix: "", label: `u = (${fmt(vecA[0], 1)} ; ${fmt(vecA[1], 1)})` },
        { color: palette.vecV, prefix: "", label: `v = (${fmt(vecB[0], 1)} ; ${fmt(vecB[1], 1)})` },
        { color: palette.vecSum, prefix: "", label: "u + v" },
        { color: palette.vecProj, prefix: "", label: `Proj. H (${fmt(vectorMetrics.proj[0], 2)} ; ${fmt(vectorMetrics.proj[1], 2)})` },
        { color: palette.vecNormal, prefix: "", label: "Normale n ⊥ v" },
      ];
    }
    if (moduleId === "calculus") {
      return [
        { color: palette.curve, label: `f(x) = ${fnExpr}` },
        { color: palette.deriv, label: `f'(x) · f'(${fmt(calcX0, 1)}) = ${fmt(calcMetrics.fp, 2)}` },
        { color: palette.tangent, label: `Tangente en a = ${fmt(calcX0, 1)}` },
        { color: palette.integral, label: `∫[${fmt(intBounds[0], 1)} ; ${fmt(intBounds[1], 1)}] = ${fmt(calcMetrics.integralVal, 2)}` },
      ];
    }
    if (moduleId === "proba") {
      return [
        { color: palette.curve, label: `Densité ${probaMetrics.lawLabel}` },
        { color: palette.integral, label: `P(${fmt(probaMetrics.lo, 1)} ≤ X ≤ ${fmt(probaMetrics.hi, 1)}) = ${fmt(probaMetrics.pInterval, 3)}` },
        { color: palette.tangent, label: `E(X) = ${fmt(probaMetrics.mean, 2)} · σ = ${fmt(probaMetrics.std, 2)}` },
      ];
    }
    const items: Array<{ color: string; label: string }> = [];
    for (const v of spec?.vectors ?? []) {
      items.push({ color: v.color || "#fbbf24", label: v.label || `${v.from}→${v.to}` });
    }
    for (const f of spec?.functions ?? []) {
      items.push({ color: f.color || "#34d399", label: f.label || f.fn });
    }
    for (const pt of customPoints.slice(0, 4)) {
      items.push({
        color: pt.color || accentHex,
        label: `${pt.label ?? pt.name}(${fmt(pt.coords[0], 1)} ; ${fmt(pt.coords[1], 1)})`,
      });
    }
    return items;
  }, [
    accentHex,
    angleUnit,
    calcMetrics.fp,
    calcMetrics.integralVal,
    calcX0,
    customPoints,
    fnExpr,
    intBounds,
    moduleId,
    palette,
    probaMetrics,
    spec?.functions,
    spec?.vectors,
    trigMetrics,
    trigRadius,
    vectorMetrics.proj,
  ]);

  const cardShellClass = isFullscreen
    ? isLight
      ? "border-slate-200 bg-white/95 text-slate-900 shadow-2xl backdrop-blur-xl"
      : "border-white/15 bg-[#090a0e]/95 text-white shadow-2xl backdrop-blur-xl"
    : isTransparent
      ? isLight
        ? "border-black/10 bg-transparent text-slate-900"
        : "border-white/12 bg-transparent text-white"
      : isLight
        ? "border-slate-200 bg-white text-slate-900"
        : "border-white/10 bg-[#0c0d10] text-white";

  const controlSurfaceClass = isLight
    ? "border-black/10 bg-white/85 text-slate-800 backdrop-blur-md hover:bg-slate-100"
    : "border-white/12 bg-black/65 text-zinc-100 backdrop-blur-md hover:bg-white/12";

  const navBtnClass = `inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors whitespace-nowrap ${
    isLight
      ? "border-black/12 bg-white/85 text-slate-800 hover:bg-slate-100"
      : "border-white/14 bg-black/60 text-white/85 hover:bg-white/14 hover:text-white"
  }`;

  const moduleTabs: Array<{
    id: JSXGraphModuleId;
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: "trig", label: "Trigonométrie", icon: <Compass className="size-3.5" /> },
    { id: "vectors", label: "Vecteurs", icon: <Layers className="size-3.5" /> },
    { id: "calculus", label: "Analyse & Intégrale", icon: <TrendingUp className="size-3.5" /> },
    { id: "proba", label: "Probabilités", icon: <Sigma className="size-3.5" /> },
  ];

  return (
    <>
      {isFullscreen && (
        <div
          className="fixed inset-0 z-[255] bg-black/75 backdrop-blur-md"
          onClick={() => setIsFullscreen(false)}
          aria-hidden="true"
        />
      )}

      <div
        className={
          isFullscreen
            ? `fixed inset-3 z-[260] flex flex-col rounded-2xl border p-4 sm:inset-6 sm:p-5 ${cardShellClass}`
            : `rounded-2xl border p-3 sm:p-4 ${cardShellClass} ${className}`
        }
        style={{ backgroundColor: !isFullscreen && isTransparent ? "transparent" : undefined }}
      >
        {/* En-tête propre isolé au-dessus du graphe (zéro chevauchement avec le repère) */}
        <div className="relative z-10 mb-3 flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--border-subtle)] pb-3">
          <div className="min-w-[180px] flex-1 text-sm leading-snug">
            <h4 className="font-semibold text-balance">{resolvedTitle}</h4>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {moduleId === "trig" && (
              <div
                className={`inline-flex h-7 items-center rounded-lg border p-0.5 text-[11px] ${
                  isLight ? "border-black/10 bg-black/[0.03]" : "border-white/12 bg-white/[0.04]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setAngleUnit("deg")}
                  className={`h-5.5 cursor-pointer rounded-md px-2 font-medium transition-colors ${
                    angleUnit === "deg"
                      ? isLight
                        ? "bg-slate-900 text-white"
                        : "bg-white text-black"
                      : "opacity-70 hover:opacity-100"
                  }`}
                >
                  Degrés
                </button>
                <button
                  type="button"
                  onClick={() => setAngleUnit("rad")}
                  className={`h-5.5 cursor-pointer rounded-md px-2 font-medium transition-colors ${
                    angleUnit === "rad"
                      ? isLight
                        ? "bg-slate-900 text-white"
                        : "bg-white text-black"
                      : "opacity-70 hover:opacity-100"
                  }`}
                >
                  Radians
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowAxes((a) => !a)}
              className={`inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-lg border px-2 text-[11px] font-medium whitespace-nowrap transition-colors ${controlSurfaceClass}`}
              title="Afficher ou masquer les axes O, x, y"
            >
              <span>{showAxes ? "Axes : ON" : "Axes : OFF"}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowGrid((g) => !g)}
              className={`inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-lg border px-2 text-[11px] font-medium whitespace-nowrap transition-colors ${controlSurfaceClass}`}
              title="Afficher ou masquer la grille"
            >
              <Grid3X3 className="size-3" />
              <span>{showGrid ? "Grille : ON" : "Grille : OFF"}</span>
            </button>

            {/* Menu d'intervalles & pas des graduations (⋯) */}
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setIntervalMenuOpen((o) => !o)}
                className={`inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors ${controlSurfaceClass}`}
                title="Intervalles et graduations"
                aria-label="Intervalles et graduations"
                aria-expanded={intervalMenuOpen}
              >
                <MoreHorizontal className="size-3.5" />
              </button>

              {intervalMenuOpen && (
                <div
                  className={`absolute top-8.5 right-0 z-40 w-56 rounded-xl border p-2 shadow-xl backdrop-blur-xl ${
                    isLight
                      ? "border-black/12 bg-white/95 text-slate-900"
                      : "border-white/14 bg-[#111319]/95 text-white"
                  }`}
                >
                  <div className="px-2 py-1 text-[10px] font-semibold tracking-wider uppercase opacity-60">
                    Intervalle du repère
                  </div>
                  <div className="flex flex-col gap-0.5">
                    {INTERVAL_PRESETS.map((preset) => {
                      const active =
                        customBbox &&
                        Math.abs(customBbox[0] - preset.bbox[0]) < 0.1 &&
                        Math.abs(tickStep - preset.tickStep) < 0.05;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => applyIntervalPreset(preset)}
                          className={`flex w-full cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-left text-[11.5px] transition-colors ${
                            active
                              ? isLight
                                ? "bg-slate-900 text-white"
                                : "bg-white/15 text-white"
                              : isLight
                                ? "hover:bg-slate-100"
                                : "hover:bg-white/[0.08]"
                          }`}
                        >
                          <span>{preset.label}</span>
                          {active && <Check className="size-3" />}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-2 border-t border-[var(--border-subtle)] pt-2">
                    <div className="px-2 pb-1 text-[10px] font-semibold tracking-wider uppercase opacity-60">
                      Pas des graduations
                    </div>
                    <div className="flex flex-wrap gap-1 px-1">
                      {TICK_STEPS.map((st) => {
                        const isCur = Math.abs(tickStep - st.value) < 0.02;
                        return (
                          <button
                            key={st.label}
                            type="button"
                            onClick={() => {
                              setTickStep(st.value);
                              setFrameType(st.isPi ? "trig-pi" : "orthonormal");
                              setIntervalMenuOpen(false);
                            }}
                            className={`cursor-pointer rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                              isCur
                                ? "border-sky-400 bg-sky-500/20 text-sky-400"
                                : "border-[var(--border-subtle)] opacity-80 hover:opacity-100"
                            }`}
                          >
                            {st.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsFullscreen((f) => !f)}
              className={`inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-lg border px-2 text-[11px] font-medium whitespace-nowrap transition-colors ${controlSurfaceClass}`}
              title={isFullscreen ? "Quitter le plein écran" : "Plein écran"}
              aria-label={isFullscreen ? "Quitter le plein écran" : "Plein écran"}
            >
              {isFullscreen ? <Minimize2 className="size-3" /> : <Maximize2 className="size-3" />}
              <span className="hidden sm:inline">{isFullscreen ? "Réduire" : "Plein écran"}</span>
            </button>

            {onInsertToBoard && (
              <button
                type="button"
                onClick={() => onInsertToBoard(buildSummaryText())}
                className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold whitespace-nowrap transition-opacity hover:opacity-90"
                style={{
                  backgroundColor: accentHex,
                  borderColor: accentHex,
                  color: "#090b10",
                }}
              >
                <PlusCircle className="size-3" />
                <span>Insérer au tableau</span>
              </button>
            )}
          </div>
        </div>

        {/* Sélecteur de module (affiché uniquement dans le tiroir autonome du Tableau blanc) */}
        {allowModeSwitch && (
          <div
            role="tablist"
            aria-label="Modules mathématiques JSXGraph"
            className="mb-2.5 flex flex-wrap items-center gap-1.5"
          >
            {moduleTabs.map((tab) => {
              const active = moduleId === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setModuleId(tab.id);
                    setUserBbox(null);
                    setTickStep(tab.id === "trig" ? 0.5 : 1);
                  }}
                  className={`inline-flex h-7.5 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-[11.5px] font-medium whitespace-nowrap transition-colors ${
                    active
                      ? isLight
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-white bg-white text-black"
                      : controlSurfaceClass
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Légende simplifiée par couleur en haut du graphe */}
        {legendItems.length > 0 && (
          <div className="mb-2.5 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11.5px]">
            {legendItems.map((item, idx) => (
              <span key={idx} className="inline-flex items-center gap-1.5 font-medium tabular-nums">
                <span
                  className="inline-block size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
                {item.mathValue ? (
                  <span style={{ color: item.color }}>
                    {item.prefix}
                    <StackedMathValue value={item.mathValue} />
                  </span>
                ) : (
                  <span>{item.label}</span>
                )}
              </span>
            ))}
          </div>
        )}

        {/* Espace JSXGraph en lecture seule (déplacement & zoom uniquement) */}
        <div
          ref={stageWrapRef}
          className={`relative overflow-hidden rounded-xl border ${
            isLight ? "border-black/12" : "border-white/12"
          } ${isFullscreen ? "min-h-0 flex-1" : ""}`}
          style={{ backgroundColor: "transparent" }}
        >
          <div
            id={boardId}
            className={`jxgbox ${isTransparent ? "jxg-transparent" : ""} w-full ${
              isFullscreen
                ? "h-full min-h-[420px]"
                : moduleId === "trig"
                  ? compact
                    ? "h-[365px]"
                    : "h-[410px]"
                  : compact
                    ? "h-[330px]"
                    : "h-[380px]"
            }`}
            aria-label={`Repère interactif (${moduleId})`}
          />

          {/* Contrôles de déplacement & zoom (Bas-droite) */}
          <div className="absolute right-2.5 bottom-2.5 z-20 flex items-center gap-1">
            <button
              type="button"
              onClick={() => pan2D(-0.18, 0)}
              className={navBtnClass}
              title="Déplacer à gauche"
              aria-label="Déplacer à gauche"
            >
              <ArrowLeft className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => pan2D(0, 0.18)}
              className={navBtnClass}
              title="Déplacer en haut"
              aria-label="Déplacer en haut"
            >
              <ArrowUp className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => pan2D(0, -0.18)}
              className={navBtnClass}
              title="Déplacer en bas"
              aria-label="Déplacer en bas"
            >
              <ArrowDown className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => pan2D(0.18, 0)}
              className={navBtnClass}
              title="Déplacer à droite"
              aria-label="Déplacer à droite"
            >
              <ArrowRight className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => zoom2D(0.8)}
              className={navBtnClass}
              title="Zoomer"
              aria-label="Zoomer"
            >
              <ZoomIn className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => zoom2D(1.25)}
              className={navBtnClass}
              title="Dézoomer"
              aria-label="Dézoomer"
            >
              <ZoomOut className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={resetView}
              className={navBtnClass}
              title="Recentrer le repère"
              aria-label="Recentrer le repère"
            >
              <LocateFixed className="size-3.5" />
            </button>
          </div>
        </div>

        {spec?.caption && (
          <p className="mt-2.5 text-[11.5px] opacity-70">{spec.caption}</p>
        )}
      </div>
    </>
  );
});
