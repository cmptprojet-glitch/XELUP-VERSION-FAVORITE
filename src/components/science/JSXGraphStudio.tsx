"use client";

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { compile } from "mathjs";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Compass,
  Grid3X3,
  Layers,
  LocateFixed,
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
  setBoundingBox: (
    bbox: [number, number, number, number],
    keepaspectratio?: boolean
  ) => void;
  getBoundingBox: () => [number, number, number, number];
}

interface JxgElementLike {
  X?: () => number;
  Y?: () => number;
  moveTo?: (coords: number[], time?: number) => void;
  setPosition?: (method: number, coords: number[]) => void;
  on?: (event: string, fn: () => void) => void;
  create?: (
    type: string,
    parents: unknown[],
    attrs?: Record<string, unknown>
  ) => JxgElementLike;
  point1?: JxgElementLike;
  point2?: JxgElementLike;
}

interface JxgModuleLike {
  COORDS_BY_USER: number;
  JSXGraph: {
    initBoard: (id: string, opts: Record<string, unknown>) => JxgBoardLike;
    freeBoard: (board: JxgBoardLike) => void;
  };
}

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

const CALCULUS_PRESETS = [
  { label: "x² − 2", expr: "x^2 - 2" },
  { label: "x³ − 3x", expr: "x^3 - 3*x" },
  { label: "sin(x) + 0.3x", expr: "sin(x) + 0.3*x" },
  { label: "e^(−x²/2)", expr: "exp(-x^2 / 2)" },
  { label: "cos(2x)", expr: "cos(2*x)" },
  { label: "ln(x + 3)", expr: "ln(x + 3)" },
];

function fmt(n: number, decimals = 2): string {
  if (!Number.isFinite(n)) return "Indéfini";
  const rounded = Math.abs(n) < 1e-9 ? 0 : n;
  return rounded.toFixed(decimals).replace(".", ",");
}

function normalizeDeg(deg: number): number {
  const m = ((deg % 360) + 360) % 360;
  return m;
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
  allowModeSwitch = true,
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

  // Active module & structural flags
  const [moduleId, setModuleId] = useState<JSXGraphModuleId>(() =>
    resolveInitialModule(initialMode, spec)
  );
  const [frameType, setFrameType] = useState<FrameType>(
    () => spec?.frame || "orthonormal"
  );
  const [showAxes, setShowAxes] = useState<boolean>(spec?.axis !== false);
  const [showGrid, setShowGrid] = useState<boolean>(spec?.grid !== false);

  // Trig state (bidirectional with JSXGraph glider)
  const [angleDeg, setAngleDeg] = useState<number>(() => spec?.angleDeg ?? 30);
  const [trigRadius, setTrigRadius] = useState<number>(() => spec?.radius ?? 1);
  const [showTrigTangent, setShowTrigTangent] = useState<boolean>(true);
  const [showTrigWaves, setShowTrigWaves] = useState<boolean>(false);

  // Vectors 2D state (bidirectional with draggable points A and B)
  const [vecA, setVecA] = useState<[number, number]>([3, 1.5]);
  const [vecB, setVecB] = useState<[number, number]>([1, 2.5]);
  const [showSumVec, setShowSumVec] = useState<boolean>(true);
  const [showProjVec, setShowProjVec] = useState<boolean>(true);
  const [showNormalVec, setShowNormalVec] = useState<boolean>(true);

  // Calculus state
  const [fnExpr, setFnExpr] = useState<string>(
    () => spec?.fn || "0.25*x^3 - x + 0.5"
  );
  const [calcX0, setCalcX0] = useState<number>(() => spec?.x0 ?? 1.2);
  const [intBounds, setIntBounds] = useState<[number, number]>(
    () => spec?.integralBounds ?? [-1, 2]
  );
  const [showTangent, setShowTangent] = useState<boolean>(true);
  const [showDerivative, setShowDerivative] = useState<boolean>(true);
  const [showCurvature, setShowCurvature] = useState<boolean>(false);
  const [showIntegral, setShowIntegral] = useState<boolean>(true);

  // Probability distributions state
  const [probaLaw, setProbaLaw] = useState<ProbaLawId>(
    () => spec?.probaLaw || "normal"
  );
  const [mu, setMu] = useState<number>(() => spec?.mu ?? 0);
  const [sigma, setSigma] = useState<number>(() => spec?.sigma ?? 1);
  const [lambda, setLambda] = useState<number>(() => spec?.lambda ?? 0.8);
  const [uniRange, setUniRange] = useState<[number, number]>([-2, 3]);
  const [probaBounds, setProbaBounds] = useState<[number, number]>(
    () => spec?.bounds ?? [-1, 1]
  );

  // Custom editable layers when mode === "custom"
  const [customPoints, setCustomPoints] = useState<GeoPointSpec[]>(
    () => spec?.points ?? []
  );
  const [customReadout, setCustomReadout] = useState<
    Array<{ name: string; x: number; y: number }>
  >(() =>
    (spec?.points ?? []).map((p) => ({
      name: p.label ?? p.name,
      x: p.coords[0],
      y: p.coords[1],
    }))
  );

  useEffect(() => {
    if (!spec) return;
    setModuleId(resolveInitialModule(initialMode, spec));
    if (spec.points) {
      setCustomPoints(spec.points);
      setCustomReadout(
        spec.points.map((p) => ({
          name: p.label ?? p.name,
          x: p.coords[0],
          y: p.coords[1],
        }))
      );
    }
    if (typeof spec.angleDeg === "number") setAngleDeg(spec.angleDeg);
    if (typeof spec.fn === "string") setFnExpr(spec.fn);
  }, [spec, initialMode]);

  // Live imperative JSXGraph refs
  const jxgRef = useRef<JxgModuleLike | null>(null);
  const boardRef = useRef<JxgBoardLike | null>(null);
  const refs = useRef<{
    trigPoint?: JxgElementLike;
    vecPtA?: JxgElementLike;
    vecPtB?: JxgElementLike;
    calcX0Pt?: JxgElementLike;
    calcIntA?: JxgElementLike;
    calcIntB?: JxgElementLike;
    probaA?: JxgElementLike;
    probaB?: JxgElementLike;
  }>({});
  const syncingFromBoardRef = useRef(false);

  const fnCompiled = useMemo(() => safeCompileMath(fnExpr), [fnExpr]);

  // Derived numerical readouts in React state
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
    const det = vecA[0] * vecB[1] - vecA[1] * vecB[0];
    const denom = normU * normV;
    const cosAng = denom > 1e-9 ? Math.max(-1, Math.min(1, dot / denom)) : 1;
    const angle = (Math.acos(cosAng) * 180) / Math.PI;
    const v2 = vecB[0] * vecB[0] + vecB[1] * vecB[1];
    const proj: [number, number] =
      v2 > 1e-9 ? [(dot / v2) * vecB[0], (dot / v2) * vecB[1]] : [0, 0];
    return { normU, normV, dot, det, angle, proj };
  }, [vecA, vecB]);

  const calcMetrics = useMemo(() => {
    const h = 1e-4;
    const fx = fnCompiled(calcX0);
    const fp = (fnCompiled(calcX0 + h) - fnCompiled(calcX0 - h)) / (2 * h);
    const fpp =
      (fnCompiled(calcX0 + h) - 2 * fx + fnCompiled(calcX0 - h)) / (h * h);
    const kappa =
      Number.isFinite(fp) && Number.isFinite(fpp)
        ? Math.abs(fpp) / Math.pow(1 + fp * fp, 1.5)
        : NaN;
    const integralVal = simpsonIntegral(fnCompiled, intBounds[0], intBounds[1]);
    return { fx, fp, fpp, kappa, integralVal };
  }, [fnCompiled, calcX0, intBounds]);

  const probaMetrics = useMemo(() => {
    const lo = Math.min(probaBounds[0], probaBounds[1]);
    const hi = Math.max(probaBounds[0], probaBounds[1]);
    if (probaLaw === "normal") {
      const s = Math.max(0.1, sigma);
      const pInterval = Math.max(0, normalCdf(hi, mu, s) - normalCdf(lo, mu, s));
      const pLe = normalCdf(hi, mu, s);
      return {
        lo,
        hi,
        pInterval,
        pLe,
        mean: mu,
        std: s,
        lawLabel: `𝒩(${fmt(mu, 1)} ; ${fmt(s * s, 2)})`,
      };
    }
    if (probaLaw === "exponential") {
      const l = Math.max(0.1, lambda);
      const cdf = (x: number) => (x <= 0 ? 0 : 1 - Math.exp(-l * x));
      const pInterval = Math.max(0, cdf(hi) - cdf(lo));
      return {
        lo,
        hi,
        pInterval,
        pLe: cdf(hi),
        mean: 1 / l,
        std: 1 / l,
        lawLabel: `ℰ(λ = ${fmt(l, 2)})`,
      };
    }
    const u0 = Math.min(uniRange[0], uniRange[1]);
    const u1 = Math.max(uniRange[0] + 0.5, uniRange[1]);
    const span = u1 - u0;
    const cdf = (x: number) =>
      x <= u0 ? 0 : x >= u1 ? 1 : (x - u0) / span;
    return {
      lo,
      hi,
      pInterval: Math.max(0, cdf(hi) - cdf(lo)),
      pLe: cdf(hi),
      mean: (u0 + u1) / 2,
      std: span / Math.sqrt(12),
      lawLabel: `𝒰([${fmt(u0, 1)} ; ${fmt(u1, 1)}])`,
    };
  }, [probaLaw, mu, sigma, lambda, uniRange, probaBounds]);

  // Colors synced cleanly for transparent light/dark rendering
  const palette = useMemo(() => {
    return isLight
      ? {
          axis: "rgba(15, 23, 42, 0.58)",
          grid: "rgba(15, 23, 42, 0.11)",
          label: "#334155",
          ink: "#0f172a",
          muted: "rgba(15, 23, 42, 0.58)",
          trigCircle: "#0284c7",
          trigSin: "#e11d48",
          trigCos: "#059669",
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
          curvature: "#e11d48",
        }
      : {
          axis: "rgba(255, 255, 255, 0.42)",
          grid: "rgba(255, 255, 255, 0.09)",
          label: "#cbd5e1",
          ink: "#f8fafc",
          muted: "rgba(248, 250, 252, 0.58)",
          trigCircle: "#38bdf8",
          trigSin: "#fb7185",
          trigCos: "#34d399",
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
          curvature: "#fb7185",
        };
  }, [isLight]);

  const getInitialBoundingBox = useCallback((): [number, number, number, number] => {
    if (spec?.boundingbox) return spec.boundingbox;
    if (moduleId === "trig") {
      const r = Math.max(1, trigRadius);
      return showTrigWaves
        ? [-1.6 * r, 1.8 * r, 4.4 * r, -1.8 * r]
        : [-1.75 * r, 1.65 * r, 1.75 * r, -1.65 * r];
    }
    if (moduleId === "vectors") return [-4.5, 4.5, 4.5, -4.5];
    if (moduleId === "calculus") return [-4.5, 4.5, 4.5, -4.5];
    if (moduleId === "proba") {
      if (probaLaw === "exponential") return [-0.6, 1.5, 5.2, -0.35];
      if (probaLaw === "uniform") return [-3.5, 0.8, 4.5, -0.25];
      return [-4.2, 0.72, 4.2, -0.18];
    }
    return [-5, 5, 5, -5];
  }, [moduleId, probaLaw, showTrigWaves, spec?.boundingbox, trigRadius]);

  // Main JSXGraph board creation effect (structural dependencies only — drag stays silky smooth!)
  useEffect(() => {
    let cancelled = false;
    refs.current = {};

    const init = async () => {
      const mod = await import("jsxgraph");
      if (cancelled || !document.getElementById(boardId)) return;
      const JXG = ((mod as unknown as { default?: JxgModuleLike }).default ??
        mod) as unknown as JxgModuleLike;
      jxgRef.current = JXG;

      const isProba = moduleId === "proba";
      const bbox = getInitialBoundingBox();

      const board = JXG.JSXGraph.initBoard(boardId, {
        boundingbox: bbox,
        axis: showAxes && frameType !== "minimal",
        grid: showGrid && frameType !== "minimal",
        showCopyright: false,
        showNavigation: false,
        keepaspectratio: !isProba,
        pan: { enabled: true, needShift: false },
        zoom: { enabled: true, wheel: true, needShift: false, factorX: 1.15, factorY: 1.15 },
        defaultAxes: {
          x: {
            strokeColor: palette.axis,
            strokeWidth: 1.3,
            lastArrow: true,
            ticks: {
              strokeColor: palette.grid,
              majorHeight: frameType === "orthonormal" || frameType === "trig-pi" ? -1 : 8,
              drawZero: false,
              scale: frameType === "trig-pi" ? Math.PI / 2 : 1,
              scaleSymbol: frameType === "trig-pi" ? "π/2" : "",
              label: { strokeColor: palette.label, fontSize: 10 },
            },
          },
          y: {
            strokeColor: palette.axis,
            strokeWidth: 1.3,
            lastArrow: true,
            ticks: {
              strokeColor: palette.grid,
              majorHeight: frameType === "orthonormal" || frameType === "trig-pi" ? -1 : 8,
              drawZero: false,
              label: { strokeColor: palette.label, fontSize: 10 },
            },
          },
        },
      });
      boardRef.current = board;

      if (moduleId === "trig") {
        const R = Math.max(0.5, trigRadius);
        const O = board.create("point", [0, 0], {
          name: "O",
          fixed: true,
          size: 2.5,
          strokeColor: palette.ink,
          fillColor: palette.ink,
          label: { strokeColor: palette.ink, fontSize: 11, offset: [-12, -12] },
        });
        const XUnit = board.create("point", [R, 0], {
          visible: false,
          fixed: true,
        });
        const unitCircle = board.create("circle", [O, R], {
          strokeColor: palette.trigCircle,
          strokeWidth: 2,
          fillColor: palette.trigCircle,
          fillOpacity: 0.04,
        });

        const rad0 = (angleDeg * Math.PI) / 180;
        const M = board.create(
          "glider",
          [R * Math.cos(rad0), R * Math.sin(rad0), unitCircle],
          {
            name: "M",
            size: 5,
            strokeColor: accentHex,
            fillColor: accentHex,
            highlightFillColor: "#ffffff",
            label: { strokeColor: palette.ink, fontSize: 12, offset: [8, 10] },
          }
        );
        refs.current.trigPoint = M;

        // Radius segment OM
        board.create("segment", [O, M], {
          strokeColor: palette.ink,
          strokeWidth: 2,
        });

        // Angle arc sector
        board.create("angle", [XUnit, O, M], {
          radius: 0.34 * R,
          fillColor: accentHex,
          fillOpacity: 0.2,
          strokeColor: accentHex,
          strokeWidth: 1.6,
          name: "θ",
          label: { strokeColor: palette.ink, fontSize: 11 },
        });

        // Orthogonal projections onto Ox (cos) and Oy (sin)
        const H = board.create(
          "point",
          [() => M.X?.() ?? 0, 0],
          {
            name: "",
            size: 2.5,
            fixed: true,
            strokeColor: palette.trigCos,
            fillColor: palette.trigCos,
          }
        );
        const K = board.create(
          "point",
          [0, () => M.Y?.() ?? 0],
          {
            name: "",
            size: 2.5,
            fixed: true,
            strokeColor: palette.trigSin,
            fillColor: palette.trigSin,
          }
        );

        board.create("segment", [O, H], {
          strokeColor: palette.trigCos,
          strokeWidth: 3.2,
        });
        board.create("segment", [M, H], {
          strokeColor: palette.trigSin,
          strokeWidth: 1.5,
          dash: 2,
        });
        board.create("segment", [O, K], {
          strokeColor: palette.trigSin,
          strokeWidth: 3.2,
        });
        board.create("segment", [M, K], {
          strokeColor: palette.trigCos,
          strokeWidth: 1.5,
          dash: 2,
        });

        if (showTrigTangent) {
          // Tangent line x = R and point T(R, R*tan(theta))
          board.create("line", [[R, -1], [R, 1]], {
            strokeColor: palette.trigTan,
            strokeOpacity: 0.35,
            strokeWidth: 1.2,
            dash: 2,
            fixed: true,
          });
          const T = board.create(
            "point",
            [
              R,
              () => {
                const mx = M.X?.() ?? 0;
                const my = M.Y?.() ?? 0;
                if (Math.abs(mx) < 0.03 * R) return NaN;
                return (R * my) / mx;
              },
            ],
            {
              name: "T",
              size: 3,
              fixed: true,
              strokeColor: palette.trigTan,
              fillColor: palette.trigTan,
              label: { strokeColor: palette.trigTan, fontSize: 11, offset: [8, 4] },
            }
          );
          board.create("segment", [XUnit, T], {
            strokeColor: palette.trigTan,
            strokeWidth: 2.6,
          });
          board.create("line", [O, M], {
            strokeColor: palette.trigTan,
            strokeOpacity: 0.38,
            strokeWidth: 1.1,
            dash: 2,
          });
        }

        if (showTrigWaves) {
          board.create(
            "functiongraph",
            [(x: number) => (x >= 0 ? R * Math.sin(x) : NaN), 0, 4.2 * R],
            { strokeColor: palette.trigSin, strokeWidth: 2 }
          );
          board.create(
            "functiongraph",
            [(x: number) => (x >= 0 ? R * Math.cos(x) : NaN), 0, 4.2 * R],
            { strokeColor: palette.trigCos, strokeWidth: 1.8, dash: 2 }
          );
          board.create(
            "point",
            [
              () => {
                const a = Math.atan2(M.Y?.() ?? 0, M.X?.() ?? 1);
                return a < 0 ? a + 2 * Math.PI : a;
              },
              () => M.Y?.() ?? 0,
            ],
            {
              name: "",
              size: 3.5,
              fixed: true,
              strokeColor: palette.trigSin,
              fillColor: palette.trigSin,
            }
          );
        }

        // Sync glider M -> React angle state
        M.on?.("drag", () => {
          syncingFromBoardRef.current = true;
          const x = M.X?.() ?? 1;
          const y = M.Y?.() ?? 0;
          const deg = normalizeDeg((Math.atan2(y, x) * 180) / Math.PI);
          setAngleDeg(Math.round(deg * 10) / 10);
          queueMicrotask(() => {
            syncingFromBoardRef.current = false;
          });
        });
      } else if (moduleId === "vectors") {
        const O = board.create("point", [0, 0], {
          name: "O",
          fixed: true,
          size: 3,
          strokeColor: palette.ink,
          fillColor: palette.ink,
          label: { strokeColor: palette.ink, fontSize: 11, offset: [-12, -12] },
        });
        const A = board.create("point", vecA, {
          name: "A",
          size: 4.5,
          strokeColor: palette.vecU,
          fillColor: palette.vecU,
          label: { strokeColor: palette.vecU, fontSize: 12, offset: [7, 8] },
        });
        const B = board.create("point", vecB, {
          name: "B",
          size: 4.5,
          strokeColor: palette.vecV,
          fillColor: palette.vecV,
          label: { strokeColor: palette.vecV, fontSize: 12, offset: [7, 8] },
        });
        refs.current.vecPtA = A;
        refs.current.vecPtB = B;

        board.create("arrow", [O, A], {
          strokeColor: palette.vecU,
          strokeWidth: 2.5,
          name: "u",
          withLabel: true,
          label: { strokeColor: palette.vecU, fontSize: 12 },
        });
        board.create("arrow", [O, B], {
          strokeColor: palette.vecV,
          strokeWidth: 2.5,
          name: "v",
          withLabel: true,
          label: { strokeColor: palette.vecV, fontSize: 12 },
        });
        board.create("angle", [A, O, B], {
          radius: 0.65,
          fillColor: accentHex,
          fillOpacity: 0.16,
          strokeColor: accentHex,
          strokeWidth: 1.4,
          name: "α",
          label: { strokeColor: palette.ink, fontSize: 11 },
        });

        if (showSumVec) {
          const S = board.create(
            "point",
            [() => (A.X?.() ?? 0) + (B.X?.() ?? 0), () => (A.Y?.() ?? 0) + (B.Y?.() ?? 0)],
            {
              name: "A+B",
              size: 3,
              fixed: true,
              strokeColor: palette.vecSum,
              fillColor: palette.vecSum,
              label: { strokeColor: palette.vecSum, fontSize: 11, offset: [7, 7] },
            }
          );
          board.create("arrow", [O, S], {
            strokeColor: palette.vecSum,
            strokeWidth: 2.2,
            name: "u+v",
            withLabel: true,
            label: { strokeColor: palette.vecSum, fontSize: 11 },
          });
          board.create("segment", [A, S], {
            strokeColor: palette.vecSum,
            strokeOpacity: 0.45,
            strokeWidth: 1.2,
            dash: 2,
          });
          board.create("segment", [B, S], {
            strokeColor: palette.vecSum,
            strokeOpacity: 0.45,
            strokeWidth: 1.2,
            dash: 2,
          });
        }

        if (showProjVec) {
          // Supporting line along v
          board.create("line", [O, B], {
            strokeColor: palette.vecV,
            strokeOpacity: 0.28,
            strokeWidth: 1.1,
            dash: 2,
          });
          const P = board.create(
            "point",
            [
              () => {
                const ax = A.X?.() ?? 0;
                const ay = A.Y?.() ?? 0;
                const bx = B.X?.() ?? 0;
                const by = B.Y?.() ?? 0;
                const d2 = bx * bx + by * by;
                return d2 > 1e-8 ? ((ax * bx + ay * by) / d2) * bx : 0;
              },
              () => {
                const ax = A.X?.() ?? 0;
                const ay = A.Y?.() ?? 0;
                const bx = B.X?.() ?? 0;
                const by = B.Y?.() ?? 0;
                const d2 = bx * bx + by * by;
                return d2 > 1e-8 ? ((ax * bx + ay * by) / d2) * by : 0;
              },
            ],
            {
              name: "H",
              size: 3.2,
              fixed: true,
              strokeColor: palette.vecProj,
              fillColor: palette.vecProj,
              label: { strokeColor: palette.vecProj, fontSize: 11, offset: [6, -12] },
            }
          );
          board.create("arrow", [O, P], {
            strokeColor: palette.vecProj,
            strokeWidth: 2.3,
          });
          board.create("segment", [A, P], {
            strokeColor: palette.vecProj,
            strokeWidth: 1.6,
            dash: 2,
          });
        }

        if (showNormalVec) {
          const N = board.create(
            "point",
            [() => -(B.Y?.() ?? 0), () => B.X?.() ?? 0],
            {
              name: "n",
              size: 2.8,
              fixed: true,
              strokeColor: palette.vecNormal,
              fillColor: palette.vecNormal,
              label: { strokeColor: palette.vecNormal, fontSize: 11, offset: [6, 6] },
            }
          );
          board.create("arrow", [O, N], {
            strokeColor: palette.vecNormal,
            strokeWidth: 2,
            dash: 1,
          });
        }

        const syncVec = () => {
          syncingFromBoardRef.current = true;
          setVecA([
            Math.round((A.X?.() ?? 0) * 100) / 100,
            Math.round((A.Y?.() ?? 0) * 100) / 100,
          ]);
          setVecB([
            Math.round((B.X?.() ?? 0) * 100) / 100,
            Math.round((B.Y?.() ?? 0) * 100) / 100,
          ]);
          queueMicrotask(() => {
            syncingFromBoardRef.current = false;
          });
        };
        A.on?.("drag", syncVec);
        B.on?.("drag", syncVec);
      } else if (moduleId === "calculus") {
        const f = fnCompiled;
        const graph = board.create("functiongraph", [f], {
          strokeColor: palette.curve,
          strokeWidth: 2.6,
          name: "f",
        });

        if (showDerivative) {
          const h = 1e-4;
          board.create(
            "functiongraph",
            [(x: number) => (f(x + h) - f(x - h)) / (2 * h)],
            {
              strokeColor: palette.deriv,
              strokeWidth: 1.8,
              dash: 2,
              name: "f'",
            }
          );
        }

        const xAxis = board.create("line", [[0, 0], [1, 0]], {
          visible: false,
          fixed: true,
        });

        const X0 = board.create("glider", [calcX0, 0, xAxis], {
          name: "a",
          size: 4.5,
          strokeColor: palette.tangent,
          fillColor: palette.tangent,
          label: { strokeColor: palette.tangent, fontSize: 11, offset: [0, -14] },
        });
        refs.current.calcX0Pt = X0;

        const M = board.create(
          "point",
          [() => X0.X?.() ?? 0, () => f(X0.X?.() ?? 0)],
          {
            name: "M",
            size: 4,
            fixed: true,
            strokeColor: palette.tangent,
            fillColor: palette.tangent,
            label: { strokeColor: palette.ink, fontSize: 11, offset: [8, 8] },
          }
        );
        board.create("segment", [X0, M], {
          strokeColor: palette.tangent,
          strokeOpacity: 0.45,
          strokeWidth: 1.2,
          dash: 2,
        });

        if (showTangent) {
          const h = 1e-4;
          const T2 = board.create(
            "point",
            [
              () => (X0.X?.() ?? 0) + 1,
              () => {
                const x = X0.X?.() ?? 0;
                const fp = (f(x + h) - f(x - h)) / (2 * h);
                return f(x) + fp;
              },
            ],
            { visible: false, fixed: true }
          );
          board.create("line", [M, T2], {
            strokeColor: palette.tangent,
            strokeWidth: 2,
          });
        }

        if (showCurvature) {
          const h = 1e-3;
          const oscCenter = board.create(
            "point",
            [
              () => {
                const x = X0.X?.() ?? 0;
                const y = f(x);
                const fp = (f(x + h) - f(x - h)) / (2 * h);
                const fpp = (f(x + h) - 2 * y + f(x - h)) / (h * h);
                if (!Number.isFinite(fpp) || Math.abs(fpp) < 1e-4) return NaN;
                return x - (fp * (1 + fp * fp)) / fpp;
              },
              () => {
                const x = X0.X?.() ?? 0;
                const y = f(x);
                const fp = (f(x + h) - f(x - h)) / (2 * h);
                const fpp = (f(x + h) - 2 * y + f(x - h)) / (h * h);
                if (!Number.isFinite(fpp) || Math.abs(fpp) < 1e-4) return NaN;
                return y + (1 + fp * fp) / fpp;
              },
            ],
            {
              name: "C",
              size: 2.5,
              fixed: true,
              strokeColor: palette.curvature,
              fillColor: palette.curvature,
            }
          );
          board.create("circle", [oscCenter, M], {
            strokeColor: palette.curvature,
            strokeWidth: 1.5,
            dash: 2,
            fillColor: palette.curvature,
            fillOpacity: 0.04,
          });
        }

        if (showIntegral) {
          const gA = board.create("glider", [intBounds[0], 0, xAxis], {
            name: "α",
            size: 4,
            strokeColor: palette.integral,
            fillColor: palette.integral,
            label: { strokeColor: palette.integral, fontSize: 11, offset: [0, -14] },
          });
          const gB = board.create("glider", [intBounds[1], 0, xAxis], {
            name: "β",
            size: 4,
            strokeColor: palette.integral,
            fillColor: palette.integral,
            label: { strokeColor: palette.integral, fontSize: 11, offset: [0, -14] },
          });
          refs.current.calcIntA = gA;
          refs.current.calcIntB = gB;

          board.create("integral", [[() => gA.X?.() ?? -1, () => gB.X?.() ?? 1], graph], {
            fillColor: palette.integral,
            fillOpacity: 0.22,
            strokeWidth: 0,
            curveLeft: { visible: false },
            curveRight: { visible: false },
          });

          const syncInt = () => {
            syncingFromBoardRef.current = true;
            setIntBounds([
              Math.round((gA.X?.() ?? 0) * 100) / 100,
              Math.round((gB.X?.() ?? 0) * 100) / 100,
            ]);
            queueMicrotask(() => {
              syncingFromBoardRef.current = false;
            });
          };
          gA.on?.("drag", syncInt);
          gB.on?.("drag", syncInt);
        }

        X0.on?.("drag", () => {
          syncingFromBoardRef.current = true;
          setCalcX0(Math.round((X0.X?.() ?? 0) * 100) / 100);
          queueMicrotask(() => {
            syncingFromBoardRef.current = false;
          });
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

        const curve = board.create("functiongraph", [pdf], {
          strokeColor: palette.curve,
          strokeWidth: 2.5,
        });

        const xAxis = board.create("line", [[0, 0], [1, 0]], {
          visible: false,
          fixed: true,
        });

        const gA = board.create("glider", [probaBounds[0], 0, xAxis], {
          name: "a",
          size: 4.5,
          strokeColor: palette.integral,
          fillColor: palette.integral,
          label: { strokeColor: palette.integral, fontSize: 12, offset: [0, -14] },
        });
        const gB = board.create("glider", [probaBounds[1], 0, xAxis], {
          name: "b",
          size: 4.5,
          strokeColor: palette.integral,
          fillColor: palette.integral,
          label: { strokeColor: palette.integral, fontSize: 12, offset: [0, -14] },
        });
        refs.current.probaA = gA;
        refs.current.probaB = gB;

        board.create("integral", [[() => Math.min(gA.X?.() ?? 0, gB.X?.() ?? 0), () => Math.max(gA.X?.() ?? 0, gB.X?.() ?? 0)], curve], {
          fillColor: palette.integral,
          fillOpacity: 0.28,
          strokeWidth: 0,
          curveLeft: { visible: false },
          curveRight: { visible: false },
        });

        if (probaLaw === "normal") {
          const s = Math.max(0.1, sigma);
          board.create("segment", [[mu, 0], [mu, pdf(mu)]], {
            strokeColor: palette.tangent,
            strokeWidth: 1.5,
            dash: 2,
          });
          board.create("segment", [[mu - s, 0], [mu - s, pdf(mu - s)]], {
            strokeColor: palette.muted,
            strokeWidth: 1.1,
            dash: 3,
          });
          board.create("segment", [[mu + s, 0], [mu + s, pdf(mu + s)]], {
            strokeColor: palette.muted,
            strokeWidth: 1.1,
            dash: 3,
          });
        }

        const syncProba = () => {
          syncingFromBoardRef.current = true;
          setProbaBounds([
            Math.round((gA.X?.() ?? 0) * 100) / 100,
            Math.round((gB.X?.() ?? 0) * 100) / 100,
          ]);
          queueMicrotask(() => {
            syncingFromBoardRef.current = false;
          });
        };
        gA.on?.("drag", syncProba);
        gB.on?.("drag", syncProba);
      } else if (moduleId === "custom" && spec) {
        const pointMap = new Map<string, JxgElementLike>();
        const pointList: Array<{ name: string; el: JxgElementLike }> = [];
        for (const pt of customPoints) {
          const p = board.create("point", [pt.coords[0], pt.coords[1]], {
            name: pt.label ?? pt.name,
            size: 4,
            fixed: Boolean(pt.fixed),
            strokeColor: pt.color || accentHex,
            fillColor: pt.color || accentHex,
            label: { strokeColor: palette.ink, fontSize: 12, offset: [6, 8] },
          });
          pointMap.set(pt.name, p);
          pointList.push({ name: pt.label ?? pt.name, el: p });
          p.on?.("drag", () => {
            setCustomReadout(
              pointList.map((item) => ({
                name: item.name,
                x: Math.round((item.el.X?.() ?? 0) * 100) / 100,
                y: Math.round((item.el.Y?.() ?? 0) * 100) / 100,
              }))
            );
          });
        }

        for (const poly of spec.polygons ?? []) {
          const pts = poly.points.map((n) => pointMap.get(n)).filter(Boolean);
          if (pts.length >= 3) {
            board.create("polygon", pts, {
              fillColor: poly.color || accentHex,
              fillOpacity: 0.14,
              borders: { strokeColor: poly.color || accentHex, strokeWidth: 1.8 },
            });
          }
        }

        for (const c of spec.circles ?? []) {
          const center = pointMap.get(c.center);
          if (!center) continue;
          const through = c.through ? pointMap.get(c.through) : undefined;
          board.create("circle", [center, through ?? c.radius ?? 2], {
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
            strokeColor: seg.color || (seg.isVector ? "#fbbf24" : palette.ink),
            strokeWidth: seg.isVector ? 2.4 : 1.8,
            dash: seg.dashed ? 2 : 0,
            name: seg.label || "",
            withLabel: Boolean(seg.label),
            label: { strokeColor: seg.color || palette.ink, fontSize: 11 },
          });
        }

        for (const fnSpec of spec.functions ?? []) {
          const f = safeCompileMath(fnSpec.fn);
          board.create("functiongraph", [f], {
            strokeColor: fnSpec.color || "#34d399",
            strokeWidth: 2.3,
          });
        }
      }
    };

    void init();

    return () => {
      cancelled = true;
      const prev = boardRef.current;
      boardRef.current = null;
      if (prev && jxgRef.current) {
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
    trigRadius,
    showTrigTangent,
    showTrigWaves,
    showSumVec,
    showProjVec,
    showNormalVec,
    fnCompiled,
    showTangent,
    showDerivative,
    showCurvature,
    showIntegral,
    probaLaw,
    mu,
    sigma,
    lambda,
    uniRange,
    customPoints,
    spec,
    palette,
    accentHex,
    getInitialBoundingBox,
  ]);

  // Imperative React -> JSXGraph sync (keeps drags ultra-fluid without rebuilding board)
  useEffect(() => {
    if (syncingFromBoardRef.current || !boardRef.current) return;
    if (moduleId === "trig" && refs.current.trigPoint) {
      const r = Math.max(0.5, trigRadius);
      const rad = (angleDeg * Math.PI) / 180;
      refs.current.trigPoint.moveTo?.([r * Math.cos(rad), r * Math.sin(rad)], 0);
      boardRef.current.update();
    }
  }, [angleDeg, trigRadius, moduleId]);

  useEffect(() => {
    if (syncingFromBoardRef.current || !boardRef.current || moduleId !== "vectors") return;
    refs.current.vecPtA?.moveTo?.([vecA[0], vecA[1]], 0);
    refs.current.vecPtB?.moveTo?.([vecB[0], vecB[1]], 0);
    boardRef.current.update();
  }, [vecA, vecB, moduleId]);

  useEffect(() => {
    if (syncingFromBoardRef.current || !boardRef.current || moduleId !== "calculus") return;
    refs.current.calcX0Pt?.moveTo?.([calcX0, 0], 0);
    refs.current.calcIntA?.moveTo?.([intBounds[0], 0], 0);
    refs.current.calcIntB?.moveTo?.([intBounds[1], 0], 0);
    boardRef.current.update();
  }, [calcX0, intBounds, moduleId]);

  useEffect(() => {
    if (syncingFromBoardRef.current || !boardRef.current || moduleId !== "proba") return;
    refs.current.probaA?.moveTo?.([probaBounds[0], 0], 0);
    refs.current.probaB?.moveTo?.([probaBounds[1], 0], 0);
    boardRef.current.update();
  }, [probaBounds, moduleId]);

  // Smooth 2D pan & zoom controls
  const pan2D = useCallback((dxFrac: number, dyFrac: number) => {
    const b = boardRef.current;
    if (!b) return;
    const [left, top, right, bottom] = b.getBoundingBox();
    const w = right - left;
    const h = top - bottom;
    b.setBoundingBox(
      [left + dxFrac * w, top + dyFrac * h, right + dxFrac * w, bottom + dyFrac * h],
      moduleId !== "proba"
    );
  }, [moduleId]);

  const zoom2D = useCallback((factor: number) => {
    const b = boardRef.current;
    if (!b) return;
    const [left, top, right, bottom] = b.getBoundingBox();
    const cx = (left + right) / 2;
    const cy = (top + bottom) / 2;
    const hw = ((right - left) / 2) * factor;
    const hh = ((top - bottom) / 2) * factor;
    b.setBoundingBox([cx - hw, cy + hh, cx + hw, cy - hh], moduleId !== "proba");
  }, [moduleId]);

  const resetView = useCallback(() => {
    const b = boardRef.current;
    if (!b) return;
    b.setBoundingBox(getInitialBoundingBox(), moduleId !== "proba");
  }, [getInitialBoundingBox, moduleId]);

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
    return spec?.title || "Figure interactive JSXGraph";
  }, [
    calcMetrics,
    calcX0,
    fnExpr,
    intBounds,
    moduleId,
    probaMetrics,
    spec?.title,
    trigMetrics,
    vecA,
    vecB,
    vectorMetrics,
  ]);

  const cardShellClass = isTransparent
    ? isLight
      ? "border-black/10 bg-transparent text-slate-900"
      : "border-white/12 bg-transparent text-white"
    : isLight
      ? "border-slate-200 bg-white text-slate-900"
      : "border-white/10 bg-[#0c0d10] text-white";

  const controlSurfaceClass = isLight
    ? "border-black/10 bg-white/85 text-slate-800 backdrop-blur-md"
    : "border-white/12 bg-black/65 text-zinc-100 backdrop-blur-md";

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
    <div
      className={`rounded-2xl border p-3 sm:p-4 ${cardShellClass} ${className}`}
      style={{ backgroundColor: isTransparent ? "transparent" : undefined }}
    >
      {/* Top Studio Header & Module Switcher */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
        <div className="flex min-w-0 items-center gap-2 text-sm">
          <span
            className="text-[11px] font-semibold tracking-wide uppercase whitespace-nowrap"
            style={{ color: accentHex }}
          >
            Studio JSXGraph · 2D
          </span>
          {spec?.title && (
            <>
              <span aria-hidden="true" className="opacity-35">·</span>
              <span className="truncate font-semibold">{spec.title}</span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setShowAxes((a) => !a);
              setShowGrid((g) => !g);
            }}
            className={`inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-lg border px-2 text-[11px] font-medium whitespace-nowrap transition-colors ${controlSurfaceClass}`}
            title="Afficher ou masquer les axes et la grille"
          >
            <span>{showAxes && showGrid ? "Grille : ON" : "Grille : OFF"}</span>
          </button>
          <button
            type="button"
            onClick={() =>
              setFrameType((prev) =>
                prev === "orthonormal"
                  ? "trig-pi"
                  : prev === "trig-pi"
                    ? "minimal"
                    : "orthonormal"
              )
            }
            className={`inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-lg border px-2 text-[11px] font-medium whitespace-nowrap transition-colors ${controlSurfaceClass}`}
            title="Changer le type de repère"
          >
            <Grid3X3 className="size-3" />
            <span>
              {frameType === "orthonormal"
                ? "Repère orthonormé"
                : frameType === "trig-pi"
                  ? "Repère en π"
                  : "Fond épuré"}
            </span>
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

      {allowModeSwitch && (
        <div
          role="tablist"
          aria-label="Modules mathématiques JSXGraph"
          className="mb-3 flex flex-wrap items-center gap-1.5"
        >
          {moduleTabs.map((tab) => {
            const active = moduleId === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setModuleId(tab.id)}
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
          {spec && customPoints.length > 0 && (
            <button
              type="button"
              role="tab"
              aria-selected={moduleId === "custom"}
              onClick={() => setModuleId("custom")}
              className={`inline-flex h-7.5 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-[11.5px] font-medium whitespace-nowrap transition-colors ${
                moduleId === "custom"
                  ? isLight
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-white bg-white text-black"
                  : controlSurfaceClass
              }`}
            >
              <span>Figure JSON</span>
            </button>
          )}
        </div>
      )}

      {/* Two-zone layout: Transparent Interactive Stage + Modular Control & Readout Deck */}
      <div
        className={`grid gap-3 ${
          compact ? "grid-cols-1" : "grid-cols-1 lg:grid-cols-[1.55fr_1fr]"
        }`}
      >
        {/* Interactive Stage with true transparent background & dedicated pan/zoom/orbit overlay */}
        <div
          className={`relative overflow-hidden rounded-xl border ${
            isLight ? "border-black/12" : "border-white/12"
          }`}
          style={{ backgroundColor: "transparent" }}
        >
          <div
            id={boardId}
            className={`jxgbox ${isTransparent ? "jxg-transparent" : ""} w-full ${
              compact ? "h-[310px]" : "h-[370px]"
            }`}
            aria-label={`Espace interactif JSXGraph (${moduleId})`}
          />

          {/* Top-Left Live Hint */}
          <div
            className={`pointer-events-none absolute top-2.5 left-2.5 rounded-lg border px-2 py-1 text-[10.5px] font-medium ${controlSurfaceClass}`}
          >
            Déplacer les points directement sur le repère
          </div>

          {/* Dedicated Optimized Navigation Pad (Bottom-Right) */}
          <div className="absolute right-2.5 bottom-2.5 z-20 flex items-center gap-1">
            <div className="flex items-center gap-1">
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
        </div>

        {/* Modular Parameter Controls & Live Synced Readouts */}
        <div
          className={`flex flex-col gap-3 rounded-xl border p-3 ${
            isLight
              ? "border-black/10 bg-black/[0.025]"
              : "border-white/10 bg-white/[0.03]"
          }`}
        >
          {/* Module: TRIG */}
          {moduleId === "trig" && (
            <>
              <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                <div className="rounded-lg border border-[var(--border-subtle)] p-2">
                  <div className="text-[10.5px] opacity-65">Angle θ</div>
                  <div className="text-sm font-semibold">
                    {fmt(trigMetrics.deg, 1)}° ·{" "}
                    <span style={{ color: accentHex }}>
                      {trigMetrics.exact?.rad ?? `${fmt(trigMetrics.rad, 3)} rad`}
                    </span>
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] p-2">
                  <div className="text-[10.5px] opacity-65">cos(θ)</div>
                  <div className="text-sm font-semibold text-emerald-400">
                    {trigMetrics.exact?.cos ?? fmt(trigMetrics.cos, 4)}
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] p-2">
                  <div className="text-[10.5px] opacity-65">sin(θ)</div>
                  <div className="text-sm font-semibold text-rose-400">
                    {trigMetrics.exact?.sin ?? fmt(trigMetrics.sin, 4)}
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] p-2">
                  <div className="text-[10.5px] opacity-65">tan(θ)</div>
                  <div className="text-sm font-semibold text-amber-400">
                    {trigMetrics.exact?.tan ?? fmt(trigMetrics.tan, 4)}
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor={`${boardId}-angle`} className="font-medium">
                    Angle θ (degrés)
                  </label>
                  <span className="tabular-nums font-semibold">
                    {fmt(trigMetrics.deg, 1)}°
                  </span>
                </div>
                <input
                  id={`${boardId}-angle`}
                  type="range"
                  min={0}
                  max={360}
                  step={0.5}
                  value={trigMetrics.deg}
                  onChange={(e) => setAngleDeg(Number(e.target.value))}
                  className="w-full accent-sky-400"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor={`${boardId}-radius`} className="font-medium">
                    Rayon du cercle R
                  </label>
                  <span className="tabular-nums font-semibold">{fmt(trigRadius, 1)}</span>
                </div>
                <input
                  id={`${boardId}-radius`}
                  type="range"
                  min={1}
                  max={3}
                  step={0.5}
                  value={trigRadius}
                  onChange={(e) => setTrigRadius(Number(e.target.value))}
                  className="w-full accent-sky-400"
                />
              </div>

              <div>
                <div className="mb-1 text-[11px] font-medium opacity-70">
                  Angles remarquables
                </div>
                <div className="flex flex-wrap gap-1">
                  {[0, 30, 45, 60, 90, 120, 135, 150, 180, 270].map((d) => {
                    const meta = REMARKABLE_TRIG.find((r) => r.deg === d);
                    const isActive = Math.abs(trigMetrics.deg - d) <= 0.6;
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setAngleDeg(d)}
                        className={`h-6.5 cursor-pointer rounded-md border px-2 text-[11px] font-medium whitespace-nowrap transition-colors ${
                          isActive
                            ? "border-sky-400 bg-sky-500/20 text-sky-300"
                            : "border-[var(--border-subtle)] hover:bg-[var(--surface-subtle)]"
                        }`}
                      >
                        {meta?.rad ?? `${d}°`}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-1 text-xs">
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={showTrigTangent}
                    onChange={(e) => setShowTrigTangent(e.target.checked)}
                  />
                  <span>Axe & tangente tan(θ)</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={showTrigWaves}
                    onChange={(e) => setShowTrigWaves(e.target.checked)}
                  />
                  <span>Courbes sin / cos</span>
                </label>
              </div>
            </>
          )}

          {/* Module: VECTORS */}
          {moduleId === "vectors" && (
            <>
              <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                <div className="rounded-lg border border-[var(--border-subtle)] p-2">
                  <div className="text-[10.5px] opacity-65">Produit scalaire u · v</div>
                  <div className="text-sm font-semibold text-sky-400">
                    {fmt(vectorMetrics.dot, 2)}
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] p-2">
                  <div className="text-[10.5px] opacity-65">Angle (u, v)</div>
                  <div className="text-sm font-semibold">
                    {fmt(vectorMetrics.angle, 1)}°
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] p-2">
                  <div className="text-[10.5px] opacity-65">Normes ‖u‖ / ‖v‖</div>
                  <div className="text-xs font-semibold">
                    {fmt(vectorMetrics.normU, 2)} / {fmt(vectorMetrics.normV, 2)}
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] p-2">
                  <div className="text-[10.5px] opacity-65">Proj. orthogonale H</div>
                  <div className="text-xs font-semibold text-amber-400">
                    ({fmt(vectorMetrics.proj[0], 2)} ; {fmt(vectorMetrics.proj[1], 2)})
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-sky-400">
                    u = OA ({fmt(vecA[0], 1)} ; {fmt(vecA[1], 1)})
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      step={0.5}
                      value={vecA[0]}
                      onChange={(e) => setVecA([Number(e.target.value), vecA[1]])}
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-transparent px-2 py-1 tabular-nums"
                      aria-label="Composante x de u"
                    />
                    <input
                      type="number"
                      step={0.5}
                      value={vecA[1]}
                      onChange={(e) => setVecA([vecA[0], Number(e.target.value)])}
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-transparent px-2 py-1 tabular-nums"
                      aria-label="Composante y de u"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-violet-400">
                    v = OB ({fmt(vecB[0], 1)} ; {fmt(vecB[1], 1)})
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      step={0.5}
                      value={vecB[0]}
                      onChange={(e) => setVecB([Number(e.target.value), vecB[1]])}
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-transparent px-2 py-1 tabular-nums"
                      aria-label="Composante x de v"
                    />
                    <input
                      type="number"
                      step={0.5}
                      value={vecB[1]}
                      onChange={(e) => setVecB([vecB[0], Number(e.target.value)])}
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-transparent px-2 py-1 tabular-nums"
                      aria-label="Composante y de v"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-1.5 text-xs">
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={showSumVec}
                    onChange={(e) => setShowSumVec(e.target.checked)}
                  />
                  <span>Somme vectorielle u + v</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={showProjVec}
                    onChange={(e) => setShowProjVec(e.target.checked)}
                  />
                  <span>Projection orthogonale de u sur v</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={showNormalVec}
                    onChange={(e) => setShowNormalVec(e.target.checked)}
                  />
                  <span>Vecteur normal n ⊥ v</span>
                </label>
              </div>
            </>
          )}

          {/* Module: CALCULUS */}
          {moduleId === "calculus" && (
            <>
              <div>
                <label
                  htmlFor={`${boardId}-fn`}
                  className="mb-1 block text-[11px] font-medium opacity-75"
                >
                  Fonction f(x)
                </label>
                <input
                  id={`${boardId}-fn`}
                  type="text"
                  value={fnExpr}
                  onChange={(e) => setFnExpr(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-transparent px-2.5 py-1.5 font-mono text-xs outline-none focus:border-sky-400"
                  placeholder="ex: x^2 - 2 ou sin(x)"
                />
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {CALCULUS_PRESETS.map((p) => (
                    <button
                      key={p.expr}
                      type="button"
                      onClick={() => setFnExpr(p.expr)}
                      className="h-6 cursor-pointer rounded-md border border-[var(--border-subtle)] px-2 text-[10.5px] font-medium whitespace-nowrap hover:bg-[var(--surface-subtle)]"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                <div className="rounded-lg border border-[var(--border-subtle)] p-2">
                  <div className="text-[10.5px] opacity-65">f(a) en a = {fmt(calcX0, 2)}</div>
                  <div className="text-sm font-semibold text-sky-400">
                    {fmt(calcMetrics.fx, 3)}
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] p-2">
                  <div className="text-[10.5px] opacity-65">Dérivée f&apos;(a)</div>
                  <div className="text-sm font-semibold text-amber-400">
                    {fmt(calcMetrics.fp, 3)}
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] p-2">
                  <div className="text-[10.5px] opacity-65">
                    ∫[{fmt(intBounds[0], 1)} ; {fmt(intBounds[1], 1)}] f(t) dt
                  </div>
                  <div className="text-sm font-semibold text-emerald-400">
                    {fmt(calcMetrics.integralVal, 3)}
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] p-2">
                  <div className="text-[10.5px] opacity-65">Courbure κ(a)</div>
                  <div className="text-sm font-semibold text-rose-400">
                    {fmt(calcMetrics.kappa, 3)}
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor={`${boardId}-x0`} className="font-medium">
                    Abscisse du point M (a)
                  </label>
                  <span className="tabular-nums font-semibold">{fmt(calcX0, 2)}</span>
                </div>
                <input
                  id={`${boardId}-x0`}
                  type="range"
                  min={-4}
                  max={4}
                  step={0.05}
                  value={calcX0}
                  onChange={(e) => setCalcX0(Number(e.target.value))}
                  className="w-full accent-amber-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-1.5 text-xs">
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={showTangent}
                    onChange={(e) => setShowTangent(e.target.checked)}
                  />
                  <span>Tangente</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={showDerivative}
                    onChange={(e) => setShowDerivative(e.target.checked)}
                  />
                  <span>Courbe f&apos;(x)</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={showIntegral}
                    onChange={(e) => setShowIntegral(e.target.checked)}
                  />
                  <span>Intégrale ∫ f</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={showCurvature}
                    onChange={(e) => setShowCurvature(e.target.checked)}
                  />
                  <span>Cercle osculateur</span>
                </label>
              </div>
            </>
          )}

          {/* Module: PROBA */}
          {moduleId === "proba" && (
            <>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: "normal", label: "Normale 𝒩(μ, σ²)" },
                    { id: "exponential", label: "Exponentielle ℰ(λ)" },
                    { id: "uniform", label: "Uniforme 𝒰(a, b)" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setProbaLaw(item.id);
                      if (item.id === "exponential") setProbaBounds([0.4, 2.2]);
                      else if (item.id === "uniform") setProbaBounds([-1, 1.5]);
                      else setProbaBounds([-1, 1]);
                    }}
                    className={`h-7 cursor-pointer rounded-lg border px-2 text-[11px] font-medium whitespace-nowrap ${
                      probaLaw === item.id
                        ? "border-sky-400 bg-sky-500/20 text-sky-300"
                        : "border-[var(--border-subtle)]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                <div className="col-span-2 rounded-lg border border-[var(--border-subtle)] p-2">
                  <div className="text-[10.5px] opacity-65">
                    P({fmt(probaMetrics.lo, 2)} ≤ X ≤ {fmt(probaMetrics.hi, 2)}) · {probaMetrics.lawLabel}
                  </div>
                  <div className="text-base font-bold text-emerald-400">
                    {fmt(probaMetrics.pInterval, 4)} ({fmt(probaMetrics.pInterval * 100, 2)} %)
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] p-2">
                  <div className="text-[10.5px] opacity-65">Espérance E(X)</div>
                  <div className="text-sm font-semibold">{fmt(probaMetrics.mean, 2)}</div>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] p-2">
                  <div className="text-[10.5px] opacity-65">Écart-type σ(X)</div>
                  <div className="text-sm font-semibold">{fmt(probaMetrics.std, 2)}</div>
                </div>
              </div>

              {probaLaw === "normal" && (
                <div className="flex flex-col gap-2 text-xs">
                  <div>
                    <div className="flex justify-between">
                      <span>Moyenne μ</span>
                      <span className="tabular-nums font-semibold">{fmt(mu, 2)}</span>
                    </div>
                    <input
                      type="range"
                      min={-2.5}
                      max={2.5}
                      step={0.1}
                      value={mu}
                      onChange={(e) => setMu(Number(e.target.value))}
                      className="w-full accent-sky-400"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between">
                      <span>Écart-type σ</span>
                      <span className="tabular-nums font-semibold">{fmt(sigma, 2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.4}
                      max={2.2}
                      step={0.05}
                      value={sigma}
                      onChange={(e) => setSigma(Number(e.target.value))}
                      className="w-full accent-sky-400"
                    />
                  </div>
                </div>
              )}

              {probaLaw === "exponential" && (
                <div className="text-xs">
                  <div className="flex justify-between">
                    <span>Paramètre λ</span>
                    <span className="tabular-nums font-semibold">{fmt(lambda, 2)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.25}
                    max={2.5}
                    step={0.05}
                    value={lambda}
                    onChange={(e) => setLambda(Number(e.target.value))}
                    className="w-full accent-sky-400"
                  />
                </div>
              )}

              {probaLaw === "uniform" && (
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-[11px] opacity-70">Borne inf</span>
                    <input
                      type="number"
                      step={0.5}
                      value={uniRange[0]}
                      onChange={(e) => setUniRange([Number(e.target.value), uniRange[1]])}
                      className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-transparent px-2 py-1 tabular-nums"
                    />
                  </div>
                  <div>
                    <span className="text-[11px] opacity-70">Borne sup</span>
                    <input
                      type="number"
                      step={0.5}
                      value={uniRange[1]}
                      onChange={(e) => setUniRange([uniRange[0], Number(e.target.value)])}
                      className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-transparent px-2 py-1 tabular-nums"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-[11px] opacity-70">Borne a</span>
                  <input
                    type="number"
                    step={0.1}
                    value={probaBounds[0]}
                    onChange={(e) =>
                      setProbaBounds([Number(e.target.value), probaBounds[1]])
                    }
                    className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-transparent px-2 py-1 tabular-nums"
                  />
                </div>
                <div>
                  <span className="text-[11px] opacity-70">Borne b</span>
                  <input
                    type="number"
                    step={0.1}
                    value={probaBounds[1]}
                    onChange={(e) =>
                      setProbaBounds([probaBounds[0], Number(e.target.value)])
                    }
                    className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-transparent px-2 py-1 tabular-nums"
                  />
                </div>
              </div>
            </>
          )}

          {/* Module: CUSTOM JSON */}
          {moduleId === "custom" && (
            <div className="flex flex-col gap-2 text-xs">
              <div className="font-medium opacity-75">
                Points manipulables ({customReadout.length})
              </div>
              {customReadout.map((pt, idx) => (
                <div
                  key={`${pt.name}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 tabular-nums"
                >
                  <span className="font-semibold">{pt.name}</span>
                  <span>
                    ({fmt(pt.x, 2)} ; {fmt(pt.y, 2)})
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {spec?.caption && (
        <p className="mt-2.5 text-[11.5px] opacity-70">{spec.caption}</p>
      )}
    </div>
  );
});
