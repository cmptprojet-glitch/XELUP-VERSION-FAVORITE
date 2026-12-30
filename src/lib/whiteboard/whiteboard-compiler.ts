import type {
  WhiteboardCalcSpec,
  WhiteboardDocument,
  WhiteboardElement,
  WhiteboardLineStyle,
} from "./whiteboard.models";
import {
  WHITEBOARD_GRID_SIZE,
  formatMathNumber,
  parseEditedNumber,
  pythagoreGridDimensions,
  snapCoordToGrid,
} from "./whiteboard-math";
import { compileScienceOp } from "./whiteboard-science-ops";

export { buildUnifiedZonesDocument } from "./whiteboard-science-ops";

export interface CompiledWhiteboardBoard {
  id: string;
  title?: string;
  subtitle?: string;
  commandCount: number;
  document: WhiteboardDocument;
}

export interface CompiledWhiteboardResult {
  /** Markdown text with all ```wb / ```whiteboard blocks stripped cleanly (including unclosed streaming tails). */
  prose: string;
  /** True as soon as a whiteboard block starts in the message. */
  hasWhiteboard: boolean;
  /** Primary board title from {"op":"board", ...}. */
  title?: string;
  /** Primary board subtitle from {"op":"board", ...}. */
  subtitle?: string;
  /** Total number of parsed commands so far. */
  commandCount: number;
  /** Primary WhiteboardDocument (backwards compatibility). */
  document: WhiteboardDocument;
  /** All distinct boards (Tableau 1 Définition, Tableau 2 Exemple, etc.). */
  boards: CompiledWhiteboardBoard[];
}

const ACCENT_PALETTE = [
  "#38bdf8",
  "#a78bfa",
  "#34d399",
  "#fbbf24",
  "#fb7185",
  "#60a5fa",
];

function adaptStrokeForTheme(
  rawColor: unknown,
  isLight: boolean,
  fallbackIndex = 0
): string {
  const fallback = isLight ? "#0f172a" : "#e2e8f0";
  if (typeof rawColor !== "string" || !rawColor.trim()) {
    return fallbackIndex > 0
      ? ACCENT_PALETTE[(fallbackIndex - 1) % ACCENT_PALETTE.length]
      : fallback;
  }
  const c = rawColor.trim();
  const low = c.toLowerCase();
  if (
    isLight &&
    (low === "#fff" ||
      low === "#ffffff" ||
      low === "white" ||
      low === "#e2e8f0" ||
      low === "#f1f5f9" ||
      low === "#f8fafc")
  ) {
    return "#0f172a";
  }
  if (
    !isLight &&
    (low === "#000" ||
      low === "#000000" ||
      low === "black" ||
      low === "#0f172a")
  ) {
    return "#f1f5f9";
  }
  if (isLight && low === "#38bdf8") return "#0284c7";
  if (isLight && low === "#34d399") return "#059669";
  if (isLight && low === "#fbbf24") return "#d97706";
  if (isLight && low === "#a78bfa") return "#7c3aed";
  if (isLight && low === "#fb7185") return "#e11d48";
  return c;
}

function softTintFill(strokeHex: string, alpha = 0.12): string {
  const m6 = /^#([0-9a-fA-F]{6})$/.exec(strokeHex.trim());
  if (m6) {
    const r = parseInt(m6[1].slice(0, 2), 16);
    const g = parseInt(m6[1].slice(2, 4), 16);
    const b = parseInt(m6[1].slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return "transparent";
}

function num(v: unknown, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

const SUP_MAP: Record<string, string> = {
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹",
  "+": "⁺",
  "-": "⁻",
  "=": "⁼",
  "(": "⁽",
  ")": "⁾",
  n: "ⁿ",
  i: "ⁱ",
};

const SUB_MAP: Record<string, string> = {
  "0": "₀",
  "1": "₁",
  "2": "₂",
  "3": "₃",
  "4": "₄",
  "5": "₅",
  "6": "₆",
  "7": "₇",
  "8": "₈",
  "9": "₉",
  "+": "₊",
  "-": "₋",
  "=": "₌",
  "(": "₍",
  ")": "₎",
  a: "ₐ",
  e: "ₑ",
  i: "ᵢ",
  j: "ⱼ",
  k: "ₖ",
  n: "ₙ",
  o: "ₒ",
  p: "ₚ",
  r: "ᵣ",
  s: "ₛ",
  t: "ₜ",
  u: "ᵤ",
  v: "ᵥ",
  x: "ₓ",
};

function toScriptChars(raw: string, map: Record<string, string>): string | null {
  let out = "";
  for (const ch of raw) {
    if (ch === " ") continue;
    const mapped = map[ch];
    if (!mapped) return null;
    out += mapped;
  }
  return out;
}

function formatCanvasPu(inner: string): string {
  let s = inner.trim();
  s = s.replace(
    /(^|[\s(])(-?\d+(?:[.,]\d+)?)[eE]([+-]?\d+)/g,
    (_m, lead: string, mantissa: string, exp: string) =>
      `${lead}${mantissa} × 10${toScriptChars(exp.replace(/^\+/, ""), SUP_MAP) ?? `^${exp}`}`
  );
  s = s
    .replace(/([A-Za-zµΩÅ]+)\s*\^\s*\{([^{}]+)\}/g, (_m, sym: string, exp: string) => {
      const sup = toScriptChars(exp, SUP_MAP);
      return sup ? `${sym}${sup}` : `${sym}^${exp}`;
    })
    .replace(/([A-Za-zµΩÅ]+)([+-]?\d+)/g, (_m, sym: string, exp: string) => {
      const sup = toScriptChars(exp, SUP_MAP);
      return sup ? `${sym}${sup}` : `${sym}^${exp}`;
    })
    .replace(/(?<=[A-Za-z0-9})°⁰¹²³⁴⁵⁶⁷⁸⁹])\.(?=[A-Za-z(µΩÅ])/g, "·")
    .replace(/\s*\*\s*/g, "·");
  return s;
}

function formatCanvasCe(inner: string): string {
  return inner
    .trim()
    .replace(/<=>/g, "⇌")
    .replace(/->/g, "→")
    .replace(/<-/g, "←")
    .replace(/\s*\^\s*\{([^{}]+)\}/g, (_m, exp: string) => toScriptChars(exp, SUP_MAP) ?? `^${exp}`)
    .replace(/([A-Za-z)\]])(\d+)/g, (_m, base: string, digits: string) => `${base}${toScriptChars(digits, SUB_MAP) ?? digits}`);
}

function formatCanvasLabel(raw: string): string {
  if (
    !raw ||
    (!raw.includes("\\") && !raw.includes("^") && !raw.includes("_") && !raw.includes("$"))
  ) {
    return raw;
  }

  let s = raw
    .replace(/\\pu\{((?:[^{}]|\{[^{}]*\})*)\}/g, (_m, inner: string) => formatCanvasPu(inner))
    .replace(/\\ce\{((?:[^{}]|\{[^{}]*\})*)\}/g, (_m, inner: string) => formatCanvasCe(inner))
    .replace(/\\chem\{((?:[^{}]|\{[^{}]*\})*)\}/g, (_m, inner: string) => formatCanvasCe(inner))
    .replace(/\\SI\{([^{}]*)\}\{([^{}]*)\}/g, (_m, v: string, u: string) => `${v} ${formatCanvasPu(u)}`)
    .replace(/\\qty\{([^{}]*)\}\{([^{}]*)\}/g, (_m, v: string, u: string) => `${v} ${formatCanvasPu(u)}`)
    .replace(/\\(?:si|unit|units)\{([^{}]*)\}/g, (_m, u: string) => formatCanvasPu(u))
    .replace(/\\num\{([^{}]*)\}/g, "$1")
    .replace(/\\(?:overrightarrow|overleftarrow|vect?|vv)\{([^{}]*)\}/g, "$1⃗")
    .replace(/\\(?:text|mathrm|mathbf|mathit|mathsf|mathtt|mathbb|mathcal|mathfrak|mathscr|operatorname|boxed)\{((?:[^{}]|\{[^{}]*\})*)\}/g, "$1")
    .replace(/\\sqrt\[([^\]]+)\]\{((?:[^{}]|\{[^{}]*\})*)\}/g, "$1√($2)")
    .replace(/\\sqrt\{((?:[^{}]|\{[^{}]*\})*)\}/g, "√($1)")
    .replace(/\\(?:d|t|c)?frac\{((?:[^{}]|\{[^{}]*\})*)\}\{((?:[^{}]|\{[^{}]*\})*)\}/g, "($1)/($2)")
    .replace(/\\left\s*([([{|.])|\\right\s*([)\]}|.])/g, (_m, l: string, r: string) => {
      const ch = l ?? r ?? "";
      return ch === "." ? "" : ch;
    })
    .replace(/\\[,;:!]|\\quad|\\qquad/g, " ")
    .replace(/\\degree\b|\\degres?\b/g, "°")
    .replace(/\\celsius\b|\\degC\b/g, "°C")
    .replace(/\\ohm\b/g, "Ω")
    .replace(/\\micro\b/g, "µ")
    .replace(/\\angstrom\b/g, "Å")
    .replace(/\\times\b/g, "×")
    .replace(/\\cdot\b/g, "·")
    .replace(/\\div\b/g, "÷")
    .replace(/\\approx\b/g, "≈")
    .replace(/\\neq\b|\\ne\b/g, "≠")
    .replace(/\\leqslant\b|\\leq\b|\\le\b/g, "≤")
    .replace(/\\geqslant\b|\\geq\b|\\ge\b/g, "≥")
    .replace(/\\equiv\b/g, "≡")
    .replace(/\\pm\b/g, "±")
    .replace(/\\mp\b/g, "∓")
    .replace(/\\propto\b/g, "∝")
    .replace(/\\infty\b/g, "∞")
    .replace(/\\partial\b/g, "∂")
    .replace(/\\nabla\b/g, "∇")
    .replace(/\\forall\b/g, "∀")
    .replace(/\\exists\b/g, "∃")
    .replace(/\\notin\b/g, "∉")
    .replace(/\\in\b/g, "∈")
    .replace(/\\subseteq\b/g, "⊆")
    .replace(/\\subset\b/g, "⊂")
    .replace(/\\cup\b/g, "∪")
    .replace(/\\cap\b/g, "∩")
    .replace(/\\emptyset\b|\\varnothing\b/g, "∅")
    .replace(/\\perp\b/g, "⊥")
    .replace(/\\parallel\b/g, "∥")
    .replace(/\\angle\b/g, "∠")
    .replace(/\\sum\b/g, "∑")
    .replace(/\\prod\b/g, "∏")
    .replace(/\\int\b/g, "∫")
    .replace(/\\pi\b/g, "π")
    .replace(/\\Pi\b/g, "Π")
    .replace(/\\alpha\b/g, "α")
    .replace(/\\beta\b/g, "β")
    .replace(/\\gamma\b/g, "γ")
    .replace(/\\Gamma\b/g, "Γ")
    .replace(/\\delta\b/g, "δ")
    .replace(/\\Delta\b/g, "Δ")
    .replace(/\\varepsilon\b|\\epsilon\b/g, "ε")
    .replace(/\\zeta\b/g, "ζ")
    .replace(/\\eta\b/g, "η")
    .replace(/\\theta\b/g, "θ")
    .replace(/\\Theta\b/g, "Θ")
    .replace(/\\kappa\b/g, "κ")
    .replace(/\\lambda\b/g, "λ")
    .replace(/\\Lambda\b/g, "Λ")
    .replace(/\\mu\b/g, "μ")
    .replace(/\\nu\b/g, "ν")
    .replace(/\\xi\b/g, "ξ")
    .replace(/\\rho\b/g, "ρ")
    .replace(/\\sigma\b/g, "σ")
    .replace(/\\Sigma\b/g, "Σ")
    .replace(/\\tau\b/g, "τ")
    .replace(/\\varphi\b|\\phi\b/g, "φ")
    .replace(/\\Phi\b/g, "Φ")
    .replace(/\\chi\b/g, "χ")
    .replace(/\\psi\b/g, "ψ")
    .replace(/\\Psi\b/g, "Ψ")
    .replace(/\\omega\b/g, "ω")
    .replace(/\\Omega\b/g, "Ω")
    .replace(/\\rightleftharpoons\b|\\eqchem\b/g, "⇌")
    .replace(/\\longrightarrow\b|\\rightarrow\b|\\to\b/g, "→")
    .replace(/\\longleftarrow\b|\\leftarrow\b/g, "←")
    .replace(/\\leftrightarrow\b/g, "↔")
    .replace(/\\Longrightarrow\b|\\Rightarrow\b|\\implies\b/g, "⇒")
    .replace(/\\Longleftrightarrow\b|\\Leftrightarrow\b|\\iff\b/g, "⇔")
    .replace(/\\mathbb\{([A-Za-z])\}/g, "$1")
    .replace(/\\([a-zA-Z]+)\{([^{}]*)\}/g, "$2")
    .replace(/\\([a-zA-Z]+)/g, "$1")
    .replace(/\^\{([^{}]+)\}/g, (_m, exp: string) => toScriptChars(exp, SUP_MAP) ?? `^(${exp})`)
    .replace(/\^([0-9+\-ni])/g, (_m, exp: string) => SUP_MAP[exp] ?? `^${exp}`)
    .replace(/_\{([^{}]+)\}/g, (_m, sub: string) => toScriptChars(sub, SUB_MAP) ?? `_${sub}`)
    .replace(/_([0-9aeijkoprstuvx+\-])/g, (_m, sub: string) => SUB_MAP[sub] ?? `_${sub}`)
    .replace(/\$+/g, "")
    .replace(/\{([^{}]+)\}/g, "$1")
    .replace(/ {2,}/g, " ")
    .trim();

  return s;
}

function str(v: unknown, fallback = ""): string {
  return typeof v === "string" ? formatCanvasLabel(v) : fallback;
}

function strArr(v: unknown): string[] {
  return Array.isArray(v)
    ? v.filter((x): x is string => typeof x === "string").map(formatCanvasLabel)
    : [];
}

function lineStyleOf(cmd: Record<string, unknown>): WhiteboardLineStyle {
  if (cmd.dashed === true || cmd.lineStyle === "dashed") return "dashed";
  if (cmd.dotted === true || cmd.lineStyle === "dotted") return "dotted";
  return "solid";
}

function makeTextEl(
  id: string,
  x: number,
  y: number,
  text: string,
  stroke: string,
  opts?: {
    fontSize?: number;
    fontWeight?: number;
    textAlign?: "left" | "center" | "right";
    width?: number;
    groupId?: string;
    groupLabel?: string;
    calcSpec?: WhiteboardCalcSpec;
  }
): WhiteboardElement {
  const fontSize = opts?.fontSize ?? 15;
  const lines = text.split("\n");
  const maxLineLen = lines.reduce((m, l) => Math.max(m, l.length), 1);
  const estWidth =
    opts?.width ??
    Math.max(54, Math.min(440, maxLineLen * fontSize * 0.62 + 16));
  const charsPerLine = opts?.width
    ? Math.max(12, Math.floor(estWidth / (fontSize * 0.56)))
    : Infinity;
  const wrappedLines = Number.isFinite(charsPerLine)
    ? lines.reduce((sum, l) => sum + Math.max(1, Math.ceil(l.length / charsPerLine)), 0)
    : lines.length;
  const estHeight = Math.max(fontSize * 1.4, wrappedLines * fontSize * 1.45);
  return {
    id,
    type: "text",
    x,
    y,
    width: estWidth,
    height: estHeight,
    stroke,
    fill: "transparent",
    strokeWidth: 1,
    opacity: 1,
    lineStyle: "solid",
    fontSize,
    fontWeight: opts?.fontWeight ?? 600,
    textAlign: opts?.textAlign ?? "left",
    text,
    ...(opts?.groupId ? { groupId: opts.groupId } : {}),
    ...(opts?.groupLabel ? { groupLabel: opts.groupLabel } : {}),
    ...(opts?.calcSpec ? { calcSpec: opts.calcSpec } : {}),
  };
}

function makeLineEl(
  id: string,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  stroke: string,
  opts?: {
    strokeWidth?: number;
    lineStyle?: WhiteboardLineStyle;
    opacity?: number;
    arrow?: boolean;
    bend?: [number, number];
    groupId?: string;
    groupLabel?: string;
    calcSpec?: WhiteboardCalcSpec;
  }
): WhiteboardElement {
  const minX = Math.min(x1, x2);
  const minY = Math.min(y1, y2);
  const pts = [x1 - minX, y1 - minY, x2 - minX, y2 - minY];
  return {
    id,
    type: opts?.arrow ? "arrow" : "line",
    x: minX,
    y: minY,
    width: Math.max(1, Math.abs(x2 - x1)),
    height: Math.max(1, Math.abs(y2 - y1)),
    stroke,
    fill: opts?.arrow ? stroke : "transparent",
    strokeWidth: opts?.strokeWidth ?? 2.2,
    opacity: opts?.opacity ?? 1,
    lineStyle: opts?.lineStyle ?? "solid",
    fontSize: 14,
    points: pts,
    ...(opts?.bend
      ? { bend: [opts.bend[0] - minX, opts.bend[1] - minY] as const }
      : {}),
    ...(opts?.groupId ? { groupId: opts.groupId } : {}),
    ...(opts?.groupLabel ? { groupLabel: opts.groupLabel } : {}),
    ...(opts?.calcSpec ? { calcSpec: opts.calcSpec } : {}),
  };
}

export function compileCommand(
  cmd: Record<string, unknown>,
  cmdIndex: number,
  isLight: boolean
): WhiteboardElement[] {
  const out: WhiteboardElement[] = [];
  const pid = (sub: number) => `wb-${cmdIndex}-${sub}`;
  let sub = 0;

  // Support raw WhiteboardElement format directly
  if (
    typeof cmd.type === "string" &&
    !cmd.op &&
    [
      "pencil",
      "rectangle",
      "diamond",
      "ellipse",
      "arrow",
      "line",
      "text",
      "note",
    ].includes(cmd.type)
  ) {
    const stroke = adaptStrokeForTheme(cmd.stroke ?? cmd.color, isLight, cmdIndex);
    const fill =
      typeof cmd.fill === "string" && cmd.fill.trim()
        ? cmd.fill
        : cmd.type === "note"
          ? "#fef08a"
          : "transparent";
    out.push({
      id: typeof cmd.id === "string" && cmd.id ? cmd.id : pid(sub++),
      type: cmd.type as WhiteboardElement["type"],
      x: snapCoordToGrid(num(cmd.x, 40)),
      y: snapCoordToGrid(num(cmd.y, 40)),
      width: Math.max(1, num(cmd.width ?? cmd.w, 120)),
      height: Math.max(1, num(cmd.height ?? cmd.h, 80)),
      stroke: cmd.type === "note" ? "#1e293b" : stroke,
      fill,
      strokeWidth: Math.max(1, num(cmd.strokeWidth, 2)),
      opacity: Math.max(0.05, Math.min(1, num(cmd.opacity, 1))),
      lineStyle: lineStyleOf(cmd),
      fontSize: Math.max(10, num(cmd.fontSize ?? cmd.size, 15)),
      ...(typeof cmd.groupId === "string" ? { groupId: cmd.groupId } : {}),
      ...(typeof cmd.groupLabel === "string"
        ? { groupLabel: cmd.groupLabel }
        : {}),
      ...(Array.isArray(cmd.points)
        ? { points: cmd.points.map((p) => Number(p) || 0) }
        : {}),
      ...(typeof cmd.text === "string" ? { text: cmd.text } : {}),
      ...(typeof cmd.fontWeight === "number"
        ? { fontWeight: cmd.fontWeight }
        : {}),
      ...(cmd.textAlign === "left" ||
      cmd.textAlign === "center" ||
      cmd.textAlign === "right"
        ? { textAlign: cmd.textAlign }
        : {}),
    });
    return out;
  }

  const op = str(cmd.op).toLowerCase().trim();
  const color = adaptStrokeForTheme(cmd.color ?? cmd.stroke, isLight, cmdIndex);
  const neutralStroke = isLight ? "#1e293b" : "#e2e8f0";
  const defaultGroupId =
    typeof cmd.groupId === "string" && cmd.groupId.trim()
      ? cmd.groupId.trim()
      : `grp-${cmdIndex}`;

  switch (op) {
    case "rect":
    case "rectangle":
    case "square": {
      const x = snapCoordToGrid(num(cmd.x, 60));
      const y = snapCoordToGrid(num(cmd.y, 60));
      const w = Math.max(
        24,
        num(cmd.w ?? cmd.width ?? cmd.size, op === "square" ? 120 : 180)
      );
      const h = Math.max(
        24,
        num(cmd.h ?? cmd.height ?? cmd.size, op === "square" ? w : 86)
      );
      const text = str(cmd.text ?? cmd.label);
      const fill =
        typeof cmd.fill === "string" && cmd.fill.trim()
          ? cmd.fill
          : softTintFill(color, isLight ? 0.1 : 0.14);
      out.push({
        id: pid(sub++),
        type: "rectangle",
        x,
        y,
        width: w,
        height: h,
        cornerRadius: num(cmd.radius ?? cmd.cornerRadius, 10),
        stroke: color,
        fill,
        strokeWidth: num(cmd.strokeWidth, 2.2),
        opacity: num(cmd.opacity, 1),
        lineStyle: lineStyleOf(cmd),
        fontSize: num(cmd.fontSize, 15),
        fontWeight: 600,
        textAlign: "center",
        groupId: defaultGroupId,
        groupLabel: str(cmd.groupLabel, text ? text.slice(0, 28) : "Bloc"),
        ...(text ? { text } : {}),
      });
      break;
    }

    case "diamond": {
      const x = snapCoordToGrid(num(cmd.x, 120));
      const y = snapCoordToGrid(num(cmd.y, 60));
      const w = Math.max(40, num(cmd.w ?? cmd.width, 140));
      const h = Math.max(40, num(cmd.h ?? cmd.height, 90));
      const text = str(cmd.text ?? cmd.label);
      const fill =
        typeof cmd.fill === "string" && cmd.fill.trim()
          ? cmd.fill
          : softTintFill(color, isLight ? 0.1 : 0.14);
      out.push({
        id: pid(sub++),
        type: "diamond",
        x,
        y,
        width: w,
        height: h,
        stroke: color,
        fill,
        strokeWidth: 2.2,
        opacity: 1,
        lineStyle: lineStyleOf(cmd),
        fontSize: 14,
        fontWeight: 600,
        textAlign: "center",
        groupId: defaultGroupId,
        groupLabel: str(cmd.groupLabel, "Losange"),
        ...(text ? { text } : {}),
      });
      break;
    }

    case "ellipse":
    case "circle":
    case "rond": {
      const r = num(cmd.r ?? cmd.radius, 64);
      const w = num(cmd.w ?? cmd.width, r * 2);
      const h = num(cmd.h ?? cmd.height, op === "ellipse" ? r * 1.45 : r * 2);
      const x = snapCoordToGrid(
        cmd.cx !== undefined ? num(cmd.cx, 180) - w / 2 : num(cmd.x, 100)
      );
      const y = snapCoordToGrid(
        cmd.cy !== undefined ? num(cmd.cy, 140) - h / 2 : num(cmd.y, 60)
      );
      const cx = x + w / 2;
      const cy = y + h / 2;
      const fill =
        typeof cmd.fill === "string" && cmd.fill.trim()
          ? cmd.fill
          : softTintFill(color, isLight ? 0.08 : 0.12);
      const grp = defaultGroupId;
      const grpLabel = str(cmd.groupLabel, "Cercle");
      out.push({
        id: pid(sub++),
        type: "ellipse",
        x,
        y,
        width: w,
        height: h,
        stroke: color,
        fill,
        strokeWidth: 2.4,
        opacity: 1,
        lineStyle: lineStyleOf(cmd),
        fontSize: 14,
        groupId: grp,
        groupLabel: grpLabel,
      });
      const centerLabel = str(cmd.center ?? cmd.centerLabel);
      const radiusLabel = str(cmd.radiusLabel ?? cmd.rLabel);
      const diameterLabel = str(cmd.diameterLabel ?? cmd.dLabel);
      const innerLabel = str(cmd.label ?? cmd.text);
      if (centerLabel || cmd.showRadius || radiusLabel) {
        out.push({
          id: pid(sub++),
          type: "ellipse",
          x: cx - 3.5,
          y: cy - 3.5,
          width: 7,
          height: 7,
          stroke: color,
          fill: color,
          strokeWidth: 1,
          opacity: 1,
          lineStyle: "solid",
          fontSize: 12,
          groupId: grp,
          groupLabel: grpLabel,
        });
      }
      if (centerLabel) {
        out.push(
          makeTextEl(pid(sub++), cx - 18, cy + 6, centerLabel, color, {
            fontSize: 14,
            groupId: grp,
            groupLabel: grpLabel,
          })
        );
      }
      if (cmd.showRadius || radiusLabel) {
        out.push(
          makeLineEl(pid(sub++), cx, cy, cx + w / 2, cy, color, {
            strokeWidth: 2,
            arrow: true,
            groupId: grp,
            groupLabel: grpLabel,
          })
        );
        if (radiusLabel) {
          out.push(
            makeTextEl(
              pid(sub++),
              cx + w / 4 - 16,
              cy - 22,
              radiusLabel,
              color,
              { fontSize: 14, groupId: grp, groupLabel: grpLabel }
            )
          );
        }
      }
      if (cmd.showDiameter || diameterLabel) {
        out.push(
          makeLineEl(
            pid(sub++),
            cx - w / 2,
            cy + 16,
            cx + w / 2,
            cy + 16,
            neutralStroke,
            {
              strokeWidth: 1.6,
              lineStyle: "dashed",
              groupId: grp,
              groupLabel: grpLabel,
            }
          )
        );
        if (diameterLabel) {
          out.push(
            makeTextEl(
              pid(sub++),
              cx - 24,
              cy + 22,
              diameterLabel,
              neutralStroke,
              { fontSize: 13, groupId: grp, groupLabel: grpLabel }
            )
          );
        }
      }
      if (innerLabel) {
        out.push(
          makeTextEl(
            pid(sub++),
            x + 12,
            cy - 10,
            innerLabel,
            neutralStroke,
            {
              fontSize: 14,
              textAlign: "center",
              width: Math.max(40, w - 24),
              groupId: grp,
              groupLabel: grpLabel,
            }
          )
        );
      }
      break;
    }

    case "triangle":
    case "right-triangle": {
      const x = snapCoordToGrid(num(cmd.x, 80));
      const y = snapCoordToGrid(num(cmd.y, 60));
      const w = snapCoordToGrid(Math.max(80, num(cmd.w ?? cmd.width, 160)));
      const h = snapCoordToGrid(Math.max(60, num(cmd.h ?? cmd.height, 120)));
      const rightAngle = str(
        cmd.rightAngle,
        op === "right-triangle" ? "BL" : "none"
      ).toUpperCase();
      const verts = strArr(cmd.vertices);
      const sides = strArr(cmd.sides);
      const grp = defaultGroupId;
      const grpLabel = str(
        cmd.groupLabel,
        op === "right-triangle" ? "Triangle rectangle" : "Triangle"
      );

      let ax = x + w * 0.45;
      const ay = y;
      const bx = x;
      const by = y + h;
      const cx = x + w;
      const cy = y + h;
      if (rightAngle === "BL") ax = bx;
      else if (rightAngle === "BR") ax = cx;

      out.push(
        makeLineEl(pid(sub++), ax, ay, bx, by, color, {
          strokeWidth: 2.6,
          groupId: grp,
          groupLabel: grpLabel,
        })
      );
      out.push(
        makeLineEl(pid(sub++), bx, by, cx, cy, color, {
          strokeWidth: 2.6,
          groupId: grp,
          groupLabel: grpLabel,
        })
      );
      out.push(
        makeLineEl(pid(sub++), cx, cy, ax, ay, color, {
          strokeWidth: 2.6,
          groupId: grp,
          groupLabel: grpLabel,
        })
      );

      const sq = Math.min(18, w * 0.14, h * 0.16);
      if (rightAngle === "BL") {
        out.push(
          makeLineEl(pid(sub++), bx, by - sq, bx + sq, by - sq, neutralStroke, {
            strokeWidth: 1.7,
            groupId: grp,
            groupLabel: grpLabel,
          })
        );
        out.push(
          makeLineEl(pid(sub++), bx + sq, by - sq, bx + sq, by, neutralStroke, {
            strokeWidth: 1.7,
            groupId: grp,
            groupLabel: grpLabel,
          })
        );
      } else if (rightAngle === "BR") {
        out.push(
          makeLineEl(pid(sub++), cx, cy - sq, cx - sq, cy - sq, neutralStroke, {
            strokeWidth: 1.7,
            groupId: grp,
            groupLabel: grpLabel,
          })
        );
        out.push(
          makeLineEl(pid(sub++), cx - sq, cy - sq, cx - sq, cy, neutralStroke, {
            strokeWidth: 1.7,
            groupId: grp,
            groupLabel: grpLabel,
          })
        );
      }

      if (verts[0]) {
        out.push(
          makeTextEl(pid(sub++), ax - 8, ay - 24, verts[0], neutralStroke, {
            fontSize: 15,
            groupId: grp,
            groupLabel: grpLabel,
          })
        );
      }
      if (verts[1]) {
        out.push(
          makeTextEl(pid(sub++), bx - 20, by + 4, verts[1], neutralStroke, {
            fontSize: 15,
            groupId: grp,
            groupLabel: grpLabel,
          })
        );
      }
      if (verts[2]) {
        out.push(
          makeTextEl(pid(sub++), cx + 6, cy + 4, verts[2], neutralStroke, {
            fontSize: 15,
            groupId: grp,
            groupLabel: grpLabel,
          })
        );
      }
      if (sides[0]) {
        out.push(
          makeTextEl(
            pid(sub++),
            (ax + bx) / 2 - 58,
            (ay + by) / 2 - 10,
            sides[0],
            color,
            { fontSize: 14, groupId: grp, groupLabel: grpLabel }
          )
        );
      }
      if (sides[1]) {
        out.push(
          makeTextEl(
            pid(sub++),
            (bx + cx) / 2 - 24,
            by + 10,
            sides[1],
            color,
            { fontSize: 14, groupId: grp, groupLabel: grpLabel }
          )
        );
      }
      if (sides[2]) {
        out.push(
          makeTextEl(
            pid(sub++),
            (ax + cx) / 2 + 10,
            (ay + cy) / 2 - 16,
            sides[2],
            color,
            { fontSize: 14, groupId: grp, groupLabel: grpLabel }
          )
        );
      }
      break;
    }

    case "pythagore": {
      const ox = snapCoordToGrid(num(cmd.x, 100));
      const oy = snapCoordToGrid(num(cmd.y, 60));
      const rawA = str(cmd.a, "a");
      const rawB = str(cmd.b, "b");
      const rawC = str(cmd.c, "c");

      const numA = parseEditedNumber(rawA);
      const numB = parseEditedNumber(rawB);
      const numC = parseEditedNumber(rawC);
      const isNumericExample =
        numA !== null && numB !== null && numA > 0 && numB > 0;
      const calcA = isNumericExample ? numA : 3;
      const calcB = isNumericExample ? numB : 4;
      const calcC =
        isNumericExample && numC !== null && numC > 0
          ? numC
          : Math.round(Math.hypot(calcA, calcB) * 100) / 100;

      const { w, h } = isNumericExample
        ? pythagoreGridDimensions(calcA, calcB)
        : { w: 140, h: 100 };

      const aColor = adaptStrokeForTheme("#38bdf8", isLight);
      const bColor = adaptStrokeForTheme("#a78bfa", isLight);
      const cColor = adaptStrokeForTheme("#34d399", isLight);
      const figGroupId = `pyth-fig-${cmdIndex}`;
      const figGroupLabel = "Triangle rectangle";
      const calcGroup = `calc-pyth-${cmdIndex}`;
      const sq = 16;

      const baseCalc = isNumericExample
        ? {
            kind: "pythagore" as const,
            calcGroup,
            a: calcA,
            b: calcB,
            c: calcC,
            originX: ox,
            originY: oy,
          }
        : undefined;

      // Edges a (vertical), b (horizontal), c (hypotenuse)
      out.push(
        makeLineEl(pid(sub++), ox, oy, ox, oy + h, aColor, {
          strokeWidth: 2.8,
          groupId: figGroupId,
          groupLabel: figGroupLabel,
          ...(baseCalc ? { calcSpec: { ...baseCalc, role: "edge-a" } } : {}),
        })
      );
      out.push(
        makeLineEl(pid(sub++), ox, oy + h, ox + w, oy + h, bColor, {
          strokeWidth: 2.8,
          groupId: figGroupId,
          groupLabel: figGroupLabel,
          ...(baseCalc ? { calcSpec: { ...baseCalc, role: "edge-b" } } : {}),
        })
      );
      out.push(
        makeLineEl(pid(sub++), ox, oy, ox + w, oy + h, cColor, {
          strokeWidth: 3,
          groupId: figGroupId,
          groupLabel: figGroupLabel,
          ...(baseCalc ? { calcSpec: { ...baseCalc, role: "edge-c" } } : {}),
        })
      );

      // Right-angle corner square
      out.push(
        makeLineEl(pid(sub++), ox, oy + h - sq, ox + sq, oy + h - sq, neutralStroke, {
          strokeWidth: 1.7,
          groupId: figGroupId,
          groupLabel: figGroupLabel,
          ...(baseCalc
            ? { calcSpec: { ...baseCalc, role: "right-angle-1" } }
            : {}),
        })
      );
      out.push(
        makeLineEl(pid(sub++), ox + sq, oy + h - sq, ox + sq, oy + h, neutralStroke, {
          strokeWidth: 1.7,
          groupId: figGroupId,
          groupLabel: figGroupLabel,
          ...(baseCalc
            ? { calcSpec: { ...baseCalc, role: "right-angle-2" } }
            : {}),
        })
      );

      const a2Text = isNumericExample
        ? `${formatMathNumber(calcA)}²\n=${formatMathNumber(calcA * calcA)}`
        : `${rawA}²`;
      const b2Text = isNumericExample
        ? `${formatMathNumber(calcB)}² = ${formatMathNumber(calcB * calcB)}`
        : `${rawB}²`;

      // Square on side a (left of vertical leg, x = ox - 60)
      out.push({
        id: pid(sub++),
        type: "rectangle",
        x: ox - 60,
        y: oy,
        width: 56,
        height: h,
        cornerRadius: 6,
        stroke: aColor,
        fill: softTintFill(aColor, 0.14),
        strokeWidth: 1.8,
        opacity: 1,
        lineStyle: "solid",
        fontSize: 13,
        fontWeight: 700,
        textAlign: "center",
        text: a2Text,
        groupId: figGroupId,
        groupLabel: figGroupLabel,
        ...(baseCalc ? { calcSpec: { ...baseCalc, role: "area-a" } } : {}),
      });

      // Square on side b (below base label, y = oy + h + 32)
      out.push({
        id: pid(sub++),
        type: "rectangle",
        x: ox,
        y: oy + h + 32,
        width: w,
        height: 44,
        cornerRadius: 6,
        stroke: bColor,
        fill: softTintFill(bColor, 0.14),
        strokeWidth: 1.8,
        opacity: 1,
        lineStyle: "solid",
        fontSize: 13,
        fontWeight: 700,
        textAlign: "center",
        text: b2Text,
        groupId: figGroupId,
        groupLabel: figGroupLabel,
        ...(baseCalc ? { calcSpec: { ...baseCalc, role: "area-b" } } : {}),
      });

      // Editable side labels cleanly separated from squares and lines
      const aLabelText = isNumericExample
        ? rawA.includes("=")
          ? rawA
          : `a = ${formatMathNumber(calcA)}`
        : rawA;
      const bLabelText = isNumericExample
        ? rawB.includes("=")
          ? rawB
          : `b = ${formatMathNumber(calcB)}`
        : rawB;
      const cLabelText = isNumericExample
        ? rawC.includes("=")
          ? rawC
          : `c = ${formatMathNumber(calcC)}`
        : rawC;

      out.push(
        makeTextEl(pid(sub++), ox - 60, oy - 24, aLabelText, aColor, {
          fontSize: 14,
          fontWeight: 700,
          groupId: figGroupId,
          groupLabel: figGroupLabel,
          ...(baseCalc ? { calcSpec: { ...baseCalc, role: "side-a" } } : {}),
        })
      );
      out.push(
        makeTextEl(pid(sub++), ox + w / 2 - 26, oy + h + 10, bLabelText, bColor, {
          fontSize: 14,
          fontWeight: 700,
          groupId: figGroupId,
          groupLabel: figGroupLabel,
          ...(baseCalc ? { calcSpec: { ...baseCalc, role: "side-b" } } : {}),
        })
      );
      out.push(
        makeTextEl(
          pid(sub++),
          ox + w * 0.54,
          oy + h * 0.34 - 10,
          cLabelText,
          cColor,
          {
            fontSize: 15,
            fontWeight: 700,
            groupId: figGroupId,
            groupLabel: figGroupLabel,
            ...(baseCalc ? { calcSpec: { ...baseCalc, role: "side-c" } } : {}),
          }
        )
      );

      // Separate movable Golden Rule card cleanly positioned in the right zone (only for conceptual figure or if explicitly requested)
      if (!isNumericExample && cmd.showRule !== false) {
        out.push({
          id: pid(sub++),
          type: "rectangle",
          x: 380,
          y: 40,
          width: 260,
          height: 76,
          cornerRadius: 12,
          stroke: cColor,
          fill: softTintFill(cColor, 0.12),
          strokeWidth: 2,
          opacity: 1,
          lineStyle: "solid",
          fontSize: 15,
          fontWeight: 700,
          textAlign: "center",
          text: `Règle d'or\n${rawC}² = ${rawA}² + ${rawB}²`,
          groupId: `pyth-rule-${cmdIndex}`,
          groupLabel: "Règle d'or",
        });
      }
      break;
    }

    case "thales": {
      const x = snapCoordToGrid(num(cmd.x, 80));
      const y = snapCoordToGrid(num(cmd.y, 40));
      const w = snapCoordToGrid(Math.max(140, num(cmd.w ?? cmd.width, 200)));
      const h = snapCoordToGrid(Math.max(120, num(cmd.h ?? cmd.height, 160)));
      const variant = str(cmd.variant, "nested").toLowerCase();
      const verts = strArr(cmd.vertices);
      const A = verts[0] || "A";
      const B = verts[1] || "B";
      const C = verts[2] || "C";
      const M = verts[3] || "M";
      const N = verts[4] || "N";
      const parallelColor = adaptStrokeForTheme("#34d399", isLight);
      const ratios = str(
        cmd.ratios,
        `${A}${M}/${A}${B} = ${A}${N}/${A}${C} = ${M}${N}/${B}${C}`
      );
      const figGroupId = `thales-fig-${cmdIndex}`;
      const figGroupLabel = "Configuration de Thalès";

      if (variant === "hourglass") {
        const ax = x + w * 0.5;
        const ay = y + h * 0.48;
        const mx = x + w * 0.22;
        const my = y + 10;
        const nx = x + w * 0.78;
        const ny = y + 10;
        const bx = x + w * 0.9;
        const by = y + h - 8;
        const cx = x + w * 0.1;
        const cy = y + h - 8;
        out.push(
          makeLineEl(pid(sub++), mx, my, bx, by, color, {
            strokeWidth: 2.3,
            groupId: figGroupId,
            groupLabel: figGroupLabel,
          })
        );
        out.push(
          makeLineEl(pid(sub++), nx, ny, cx, cy, color, {
            strokeWidth: 2.3,
            groupId: figGroupId,
            groupLabel: figGroupLabel,
          })
        );
        out.push(
          makeLineEl(pid(sub++), mx, my, nx, ny, parallelColor, {
            strokeWidth: 2.7,
            groupId: figGroupId,
            groupLabel: figGroupLabel,
          })
        );
        out.push(
          makeLineEl(pid(sub++), cx, cy, bx, by, parallelColor, {
            strokeWidth: 2.7,
            groupId: figGroupId,
            groupLabel: figGroupLabel,
          })
        );
        out.push(
          makeTextEl(pid(sub++), ax + 10, ay - 8, A, neutralStroke, {
            fontSize: 14,
            groupId: figGroupId,
            groupLabel: figGroupLabel,
          })
        );
        out.push(
          makeTextEl(pid(sub++), mx - 18, my - 12, M, neutralStroke, {
            fontSize: 14,
            groupId: figGroupId,
            groupLabel: figGroupLabel,
          })
        );
        out.push(
          makeTextEl(pid(sub++), nx + 6, ny - 12, N, neutralStroke, {
            fontSize: 14,
            groupId: figGroupId,
            groupLabel: figGroupLabel,
          })
        );
        out.push(
          makeTextEl(pid(sub++), cx - 18, cy + 4, C, neutralStroke, {
            fontSize: 14,
            groupId: figGroupId,
            groupLabel: figGroupLabel,
          })
        );
        out.push(
          makeTextEl(pid(sub++), bx + 6, by + 4, B, neutralStroke, {
            fontSize: 14,
            groupId: figGroupId,
            groupLabel: figGroupLabel,
          })
        );
      } else {
        const ax = x + w * 0.45;
        const ay = y;
        const bx = x;
        const by = y + h;
        const cx = x + w;
        const cy = y + h;
        const t = 0.48;
        const mx = ax + (bx - ax) * t;
        const my = ay + (by - ay) * t;
        const nx = ax + (cx - ax) * t;
        const ny = ay + (cy - ay) * t;

        out.push(
          makeLineEl(pid(sub++), ax, ay, bx, by, color, {
            strokeWidth: 2.3,
            groupId: figGroupId,
            groupLabel: figGroupLabel,
          })
        );
        out.push(
          makeLineEl(pid(sub++), ax, ay, cx, cy, color, {
            strokeWidth: 2.3,
            groupId: figGroupId,
            groupLabel: figGroupLabel,
          })
        );
        out.push(
          makeLineEl(pid(sub++), mx, my, nx, ny, parallelColor, {
            strokeWidth: 2.7,
            groupId: figGroupId,
            groupLabel: figGroupLabel,
          })
        );
        out.push(
          makeLineEl(pid(sub++), bx, by, cx, cy, parallelColor, {
            strokeWidth: 2.7,
            groupId: figGroupId,
            groupLabel: figGroupLabel,
          })
        );

        out.push(
          makeTextEl(pid(sub++), ax - 6, ay - 22, A, neutralStroke, {
            fontSize: 14,
            groupId: figGroupId,
            groupLabel: figGroupLabel,
          })
        );
        out.push(
          makeTextEl(pid(sub++), mx - 24, my - 10, M, parallelColor, {
            fontSize: 14,
            groupId: figGroupId,
            groupLabel: figGroupLabel,
          })
        );
        out.push(
          makeTextEl(pid(sub++), nx + 8, ny - 10, N, parallelColor, {
            fontSize: 14,
            groupId: figGroupId,
            groupLabel: figGroupLabel,
          })
        );
        out.push(
          makeTextEl(pid(sub++), bx - 18, by + 4, B, neutralStroke, {
            fontSize: 14,
            groupId: figGroupId,
            groupLabel: figGroupLabel,
          })
        );
        out.push(
          makeTextEl(pid(sub++), cx + 6, cy + 4, C, neutralStroke, {
            fontSize: 14,
            groupId: figGroupId,
            groupLabel: figGroupLabel,
          })
        );
      }

      if (cmd.showRule !== false) {
        out.push({
          id: pid(sub++),
          type: "rectangle",
          x: 380,
          y: 40,
          width: 260,
          height: 76,
          cornerRadius: 12,
          stroke: parallelColor,
          fill: softTintFill(parallelColor, 0.11),
          strokeWidth: 1.9,
          opacity: 1,
          lineStyle: "solid",
          fontSize: 14,
          fontWeight: 700,
          textAlign: "center",
          text: `(${M}${N}) // (${B}${C})\n${ratios}`,
          groupId: `thales-rule-${cmdIndex}`,
          groupLabel: "Égalité des rapports",
        });
      }
      break;
    }

    case "tetrahedron":
    case "tetraedre": {
      const x = snapCoordToGrid(num(cmd.x, 80));
      const y = snapCoordToGrid(num(cmd.y, 40));
      const w = snapCoordToGrid(Math.max(120, num(cmd.w ?? cmd.width, 180)));
      const h = snapCoordToGrid(Math.max(120, num(cmd.h ?? cmd.height, 160)));
      const verts = strArr(cmd.vertices);
      const S = verts[0] || "S";
      const A = verts[1] || "A";
      const B = verts[2] || "B";
      const C = verts[3] || "C";
      const grp = defaultGroupId;
      const grpLabel = "Tétraèdre";

      const sx = x + w * 0.48;
      const sy = y;
      const ax = x;
      const ay = y + h * 0.78;
      const bx = x + w * 0.52;
      const by = y + h;
      const cx = x + w;
      const cy = y + h * 0.68;

      out.push(
        makeLineEl(pid(sub++), sx, sy, ax, ay, color, {
          strokeWidth: 2.4,
          groupId: grp,
          groupLabel: grpLabel,
        })
      );
      out.push(
        makeLineEl(pid(sub++), sx, sy, bx, by, color, {
          strokeWidth: 2.4,
          groupId: grp,
          groupLabel: grpLabel,
        })
      );
      out.push(
        makeLineEl(pid(sub++), sx, sy, cx, cy, color, {
          strokeWidth: 2.4,
          groupId: grp,
          groupLabel: grpLabel,
        })
      );
      out.push(
        makeLineEl(pid(sub++), ax, ay, bx, by, color, {
          strokeWidth: 2.4,
          groupId: grp,
          groupLabel: grpLabel,
        })
      );
      out.push(
        makeLineEl(pid(sub++), bx, by, cx, cy, color, {
          strokeWidth: 2.4,
          groupId: grp,
          groupLabel: grpLabel,
        })
      );
      out.push(
        makeLineEl(pid(sub++), ax, ay, cx, cy, color, {
          strokeWidth: 1.9,
          lineStyle: "dashed",
          opacity: 0.72,
          groupId: grp,
          groupLabel: grpLabel,
        })
      );

      if (cmd.showHeight !== false) {
        const ox = (ax + bx + cx) / 3;
        const oy = (ay + by + cy) / 3;
        const hColor = adaptStrokeForTheme("#fbbf24", isLight);
        out.push(
          makeLineEl(pid(sub++), sx, sy, ox, oy, hColor, {
            strokeWidth: 1.8,
            lineStyle: "dashed",
            groupId: grp,
            groupLabel: grpLabel,
          })
        );
        out.push(
          makeTextEl(pid(sub++), ox + 5, oy - 4, "O", hColor, {
            fontSize: 13,
            groupId: grp,
            groupLabel: grpLabel,
          })
        );
      }

      out.push(
        makeTextEl(pid(sub++), sx - 6, sy - 22, S, neutralStroke, {
          fontSize: 15,
          groupId: grp,
          groupLabel: grpLabel,
        })
      );
      out.push(
        makeTextEl(pid(sub++), ax - 18, ay - 4, A, neutralStroke, {
          fontSize: 15,
          groupId: grp,
          groupLabel: grpLabel,
        })
      );
      out.push(
        makeTextEl(pid(sub++), bx - 4, by + 6, B, neutralStroke, {
          fontSize: 15,
          groupId: grp,
          groupLabel: grpLabel,
        })
      );
      out.push(
        makeTextEl(pid(sub++), cx + 6, cy - 6, C, neutralStroke, {
          fontSize: 15,
          groupId: grp,
          groupLabel: grpLabel,
        })
      );
      break;
    }

    case "cube":
    case "prism": {
      const x = snapCoordToGrid(num(cmd.x, 80));
      const y = snapCoordToGrid(num(cmd.y, 80));
      const size = snapCoordToGrid(Math.max(60, num(cmd.size ?? cmd.w, 100)));
      const dx = size * 0.42;
      const dy = -size * 0.34;
      const grp = defaultGroupId;
      const grpLabel = "Solide 3D";
      out.push({
        id: pid(sub++),
        type: "rectangle",
        x,
        y,
        width: size,
        height: size,
        cornerRadius: 0,
        stroke: color,
        fill: softTintFill(color, 0.08),
        strokeWidth: 2.3,
        opacity: 1,
        lineStyle: "solid",
        fontSize: 14,
        groupId: grp,
        groupLabel: grpLabel,
      });
      out.push(
        makeLineEl(pid(sub++), x, y, x + dx, y + dy, color, {
          strokeWidth: 2.2,
          groupId: grp,
          groupLabel: grpLabel,
        })
      );
      out.push(
        makeLineEl(pid(sub++), x + size, y, x + size + dx, y + dy, color, {
          strokeWidth: 2.2,
          groupId: grp,
          groupLabel: grpLabel,
        })
      );
      out.push(
        makeLineEl(
          pid(sub++),
          x + size,
          y + size,
          x + size + dx,
          y + size + dy,
          color,
          { strokeWidth: 2.2, groupId: grp, groupLabel: grpLabel }
        )
      );
      out.push(
        makeLineEl(pid(sub++), x + dx, y + dy, x + size + dx, y + dy, color, {
          strokeWidth: 2.2,
          groupId: grp,
          groupLabel: grpLabel,
        })
      );
      out.push(
        makeLineEl(
          pid(sub++),
          x + size + dx,
          y + dy,
          x + size + dx,
          y + size + dy,
          color,
          { strokeWidth: 2.2, groupId: grp, groupLabel: grpLabel }
        )
      );
      out.push(
        makeLineEl(pid(sub++), x, y + size, x + dx, y + size + dy, color, {
          strokeWidth: 1.8,
          lineStyle: "dashed",
          opacity: 0.65,
          groupId: grp,
          groupLabel: grpLabel,
        })
      );
      out.push(
        makeLineEl(pid(sub++), x + dx, y + dy, x + dx, y + size + dy, color, {
          strokeWidth: 1.8,
          lineStyle: "dashed",
          opacity: 0.65,
          groupId: grp,
          groupLabel: grpLabel,
        })
      );
      out.push(
        makeLineEl(
          pid(sub++),
          x + dx,
          y + size + dy,
          x + size + dx,
          y + size + dy,
          color,
          {
            strokeWidth: 1.8,
            lineStyle: "dashed",
            opacity: 0.65,
            groupId: grp,
            groupLabel: grpLabel,
          }
        )
      );
      break;
    }

    case "polygon": {
      const rawPts = Array.isArray(cmd.points) ? cmd.points : [];
      const flat: number[] = [];
      for (const p of rawPts) {
        if (typeof p === "number" && Number.isFinite(p)) flat.push(p);
        else if (Array.isArray(p) && p.length >= 2) {
          flat.push(Number(p[0]) || 0, Number(p[1]) || 0);
        }
      }
      const grp = defaultGroupId;
      const grpLabel = "Polygone";
      if (flat.length >= 6) {
        const closed = cmd.closed !== false;
        const n = flat.length / 2;
        for (let i = 0; i < (closed ? n : n - 1); i++) {
          const j = (i + 1) % n;
          out.push(
            makeLineEl(
              pid(sub++),
              flat[i * 2],
              flat[i * 2 + 1],
              flat[j * 2],
              flat[j * 2 + 1],
              color,
              {
                strokeWidth: 2.3,
                lineStyle: lineStyleOf(cmd),
                groupId: grp,
                groupLabel: grpLabel,
              }
            )
          );
        }
        const labels = strArr(cmd.labels ?? cmd.vertices);
        labels.forEach((lbl, idx) => {
          if (idx < n && lbl) {
            out.push(
              makeTextEl(
                pid(sub++),
                flat[idx * 2] - 8,
                flat[idx * 2 + 1] - 20,
                lbl,
                neutralStroke,
                { fontSize: 14, groupId: grp, groupLabel: grpLabel }
              )
            );
          }
        });
      }
      break;
    }

    case "line": {
      const from = Array.isArray(cmd.from) ? cmd.from : null;
      const to = Array.isArray(cmd.to) ? cmd.to : null;
      const pts = Array.isArray(cmd.points) ? cmd.points : null;
      const x1 = from
        ? num(from[0], 40)
        : pts
          ? num(pts[0], 40)
          : num(cmd.x1, 40);
      const y1 = from
        ? num(from[1], 100)
        : pts
          ? num(pts[1], 100)
          : num(cmd.y1, 100);
      const x2 = to
        ? num(to[0], 220)
        : pts
          ? num(pts[2], 220)
          : num(cmd.x2, 220);
      const y2 = to
        ? num(to[1], 100)
        : pts
          ? num(pts[3], 100)
          : num(cmd.y2, 100);
      const grp = defaultGroupId;
      out.push(
        makeLineEl(pid(sub++), x1, y1, x2, y2, color, {
          strokeWidth: num(cmd.strokeWidth, 2.2),
          lineStyle: lineStyleOf(cmd),
          groupId: grp,
          groupLabel: "Segment",
        })
      );
      const label = str(cmd.label ?? cmd.text);
      if (label) {
        out.push(
          makeTextEl(
            pid(sub++),
            (x1 + x2) / 2 - 20,
            (y1 + y2) / 2 - 22,
            label,
            color,
            { fontSize: 13, groupId: grp, groupLabel: "Segment" }
          )
        );
      }
      break;
    }

    case "arrow": {
      const from = Array.isArray(cmd.from) ? cmd.from : null;
      const to = Array.isArray(cmd.to) ? cmd.to : null;
      const pts = Array.isArray(cmd.points) ? cmd.points : null;
      const x1 = from
        ? num(from[0], 40)
        : pts
          ? num(pts[0], 40)
          : num(cmd.x1, 40);
      const y1 = from
        ? num(from[1], 120)
        : pts
          ? num(pts[1], 120)
          : num(cmd.y1, 120);
      const x2 = to
        ? num(to[0], 200)
        : pts
          ? num(pts[2], 200)
          : num(cmd.x2, 200);
      const y2 = to
        ? num(to[1], 120)
        : pts
          ? num(pts[3], 120)
          : num(cmd.y2, 120);
      const bend =
        Array.isArray(cmd.bend) && cmd.bend.length >= 2
          ? ([
              num(cmd.bend[0], (x1 + x2) / 2),
              num(cmd.bend[1], (y1 + y2) / 2),
            ] as [number, number])
          : undefined;
      const grp = defaultGroupId;
      out.push(
        makeLineEl(pid(sub++), x1, y1, x2, y2, color, {
          strokeWidth: num(cmd.strokeWidth, 2.3),
          lineStyle: lineStyleOf(cmd),
          arrow: true,
          bend,
          groupId: grp,
          groupLabel: "Flèche",
        })
      );
      const label = str(cmd.label ?? cmd.text);
      if (label) {
        const mx = bend ? bend[0] : (x1 + x2) / 2;
        const my = bend ? bend[1] : (y1 + y2) / 2;
        out.push(
          makeTextEl(pid(sub++), mx - 24, my - 24, label, color, {
            fontSize: 13,
            groupId: grp,
            groupLabel: "Flèche",
          })
        );
      }
      break;
    }

    case "text": {
      const text = str(cmd.text ?? cmd.label);
      if (text) {
        out.push(
          makeTextEl(
            pid(sub++),
            snapCoordToGrid(num(cmd.x, 40)),
            snapCoordToGrid(num(cmd.y, 40)),
            text,
            color,
            {
              fontSize: num(cmd.size ?? cmd.fontSize, 15),
              fontWeight: cmd.bold === false ? 500 : 700,
              textAlign:
                cmd.align === "center" || cmd.align === "right"
                  ? cmd.align
                  : "left",
              width: typeof cmd.w === "number" ? cmd.w : undefined,
              groupId: defaultGroupId,
              groupLabel: "Texte",
            }
          )
        );
      }
      break;
    }

    case "note": {
      const text = str(cmd.text ?? cmd.label);
      if (text) {
        const w = Math.max(160, num(cmd.w ?? cmd.width, 240));
        const lines = Math.max(2, Math.ceil(text.length / 30));
        const h = Math.max(84, num(cmd.h ?? cmd.height, lines * 22 + 36));
        out.push({
          id: pid(sub++),
          type: "note",
          x: snapCoordToGrid(num(cmd.x, 380)),
          y: snapCoordToGrid(num(cmd.y, 180)),
          width: w,
          height: h,
          cornerRadius: 10,
          stroke: "#1e293b",
          fill:
            typeof cmd.fill === "string" && cmd.fill.trim()
              ? cmd.fill
              : "#fef08a",
          strokeWidth: 1,
          opacity: 1,
          lineStyle: "solid",
          fontSize: 14,
          fontWeight: 500,
          textAlign: "left",
          text,
          groupId: defaultGroupId,
          groupLabel: "Note",
        });
      }
      break;
    }

    case "equation":
    case "steps": {
      const x = snapCoordToGrid(num(cmd.x, 400));
      const y = snapCoordToGrid(num(cmd.y, 40));
      const steps = strArr(cmd.steps ?? cmd.lines);
      const title = str(cmd.title);
      const highlightLast = cmd.highlightLast !== false;
      const grp = `eq-${cmdIndex}`;
      const grpLabel = title || "Calcul pas à pas";

      // Compute roomy container card with per-step wrapped height so lines never overlap or overflow
      const maxLen = Math.max(
        title.length,
        ...steps.map((s) => s.length),
        18
      );
      const panelW = Math.max(300, Math.min(460, Math.round(maxLen * 8.6 + 48)));
      const innerTextW = panelW - 36;
      const titleCharsPerLine = Math.max(22, Math.floor((panelW - 32) / 8.2));
      const titleLines = title
        ? Math.max(title.split("\n").length, Math.ceil(title.length / titleCharsPerLine))
        : 0;
      const titleBlockH = title ? titleLines * 20 + 14 : 0;

      const stepCharsPerLine = Math.max(22, Math.floor(innerTextW / 8.7));
      const stepHeights = steps.map((step) => {
        const lines = Math.max(
          step.split("\n").length,
          Math.ceil(step.length / stepCharsPerLine)
        );
        return Math.max(34, lines * 22 + 12);
      });
      const stepGap = 8;
      const totalStepsH =
        stepHeights.reduce((acc, h) => acc + h, 0) +
        Math.max(0, steps.length - 1) * stepGap;
      const panelH = 16 + titleBlockH + Math.max(36, totalStepsH) + 18;

      out.push({
        id: pid(sub++),
        type: "rectangle",
        x,
        y,
        width: panelW,
        height: panelH,
        cornerRadius: 14,
        stroke: color,
        fill: softTintFill(color, isLight ? 0.06 : 0.09),
        strokeWidth: 1.6,
        opacity: 1,
        lineStyle: "solid",
        fontSize: 14,
        groupId: grp,
        groupLabel: grpLabel,
      });

      let curY = y + 14;
      if (title) {
        out.push(
          makeTextEl(pid(sub++), x + 16, curY, title, color, {
            fontSize: 14,
            fontWeight: 700,
            width: panelW - 32,
            groupId: grp,
            groupLabel: grpLabel,
          })
        );
        curY += titleBlockH;
      }

      steps.forEach((step, idx) => {
        const isLast = highlightLast && idx === steps.length - 1;
        const stepH = stepHeights[idx] || 36;
        if (isLast) {
          out.push({
            id: pid(sub++),
            type: "rectangle",
            x: x + 12,
            y: curY - 3,
            width: panelW - 24,
            height: stepH + 4,
            cornerRadius: 8,
            stroke: color,
            fill: softTintFill(color, 0.16),
            strokeWidth: 1.8,
            opacity: 1,
            lineStyle: "solid",
            fontSize: 15,
            fontWeight: 700,
            textAlign: "left",
            groupId: grp,
            groupLabel: grpLabel,
          });
        }
        out.push(
          makeTextEl(
            pid(sub++),
            x + 18,
            curY + (isLast ? 4 : 1),
            step,
            isLast ? color : neutralStroke,
            {
              fontSize: 15,
              fontWeight: isLast ? 700 : 600,
              width: innerTextW,
              groupId: grp,
              groupLabel: grpLabel,
            }
          )
        );
        curY += stepH + stepGap;
      });
      break;
    }

    case "numberline":
    case "suite": {
      const x = snapCoordToGrid(num(cmd.x, 60));
      const y = snapCoordToGrid(num(cmd.y, 140));
      const w = snapCoordToGrid(Math.max(240, num(cmd.w ?? cmd.width, 400)));
      const grp = `suite-${cmdIndex}`;
      const grpLabel = "Axe de suite";
      const calcGroup = `calc-suite-${cmdIndex}`;

      out.push(
        makeLineEl(pid(sub++), x, y, x + w, y, neutralStroke, {
          strokeWidth: 2.3,
          arrow: true,
          groupId: grp,
          groupLabel: grpLabel,
        })
      );

      const rawTicks = Array.isArray(cmd.ticks) ? cmd.ticks : [];
      const count = Math.max(1, rawTicks.length - 1);
      const xForIndex = (idx: number) =>
        rawTicks.length <= 1 ? x + w * 0.5 : x + 32 + ((w - 84) * idx) / count;

      const parsedTickVals = rawTicks.map((tick) => {
        const obj = (
          tick && typeof tick === "object"
            ? tick
            : { label: String(tick ?? "") }
        ) as Record<string, unknown>;
        return parseEditedNumber(str(obj.label ?? obj.text));
      });
      const firstArc = Array.isArray(cmd.arcs) && cmd.arcs[0] && typeof cmd.arcs[0] === "object"
        ? (cmd.arcs[0] as Record<string, unknown>)
        : null;
      const parsedRatio = firstArc ? parseEditedNumber(str(firstArc.label)) : null;
      const u0Val = parsedTickVals[0];
      const rVal =
        parsedRatio ??
        (u0Val !== null &&
        parsedTickVals[1] !== null &&
        parsedTickVals.length >= 2
          ? parsedTickVals[1] - u0Val
          : null);
      const isArithSuite = u0Val !== null && rVal !== null;

      rawTicks.forEach((tick, idx) => {
        const obj = (
          tick && typeof tick === "object"
            ? tick
            : { label: String(tick ?? "") }
        ) as Record<string, unknown>;
        const tx = xForIndex(idx);
        out.push(
          makeLineEl(pid(sub++), tx, y - 8, tx, y + 8, color, {
            strokeWidth: 2.3,
            groupId: grp,
            groupLabel: grpLabel,
          })
        );
        const label = str(obj.label ?? obj.text);
        if (label) {
          out.push(
            makeTextEl(pid(sub++), tx - 24, y + 14, label, neutralStroke, {
              fontSize: 14,
              groupId: grp,
              groupLabel: grpLabel,
              ...(isArithSuite
                ? {
                    calcSpec: {
                      kind: "suite-arith",
                      calcGroup,
                      role: idx === 0 ? "u0" : "suite-step",
                      u0: u0Val,
                      r: rVal,
                      stepIndex: idx,
                    },
                  }
                : {}),
            })
          );
        }
      });

      const arcs = Array.isArray(cmd.arcs) ? cmd.arcs : [];
      arcs.forEach((arc, arcIdx) => {
        if (!arc || typeof arc !== "object") return;
        const a = arc as Record<string, unknown>;
        const fromIdx = Math.max(
          0,
          Math.min(rawTicks.length - 1, num(a.from, 0))
        );
        const toIdx = Math.max(
          0,
          Math.min(rawTicks.length - 1, num(a.to, fromIdx + 1))
        );
        const x1 = xForIndex(fromIdx);
        const x2 = xForIndex(toIdx);
        const midX = (x1 + x2) / 2;
        out.push(
          makeLineEl(pid(sub++), x1, y - 10, x2, y - 10, color, {
            strokeWidth: 2,
            arrow: true,
            bend: [midX, y - 48],
            groupId: grp,
            groupLabel: grpLabel,
          })
        );
        const label = str(a.label);
        if (label) {
          out.push(
            makeTextEl(pid(sub++), midX - 18, y - 72, label, color, {
              fontSize: 14,
              groupId: grp,
              groupLabel: grpLabel,
              ...(isArithSuite && arcIdx === 0
                ? {
                    calcSpec: {
                      kind: "suite-arith",
                      calcGroup,
                      role: "ratio",
                      u0: u0Val,
                      r: rVal,
                    },
                  }
                : {}),
            })
          );
        }
      });
      break;
    }

    case "pencil": {
      const pts = Array.isArray(cmd.points)
        ? cmd.points.map((p) => Number(p) || 0)
        : [];
      if (pts.length >= 4) {
        out.push({
          id: pid(sub++),
          type: "pencil",
          x: num(cmd.x, 0),
          y: num(cmd.y, 0),
          width: 100,
          height: 100,
          stroke: color,
          fill: "transparent",
          strokeWidth: num(cmd.strokeWidth, 2.4),
          opacity: 1,
          lineStyle: "solid",
          fontSize: 14,
          points: pts,
          groupId: defaultGroupId,
          groupLabel: "Tracé",
        });
      }
      break;
    }

    default: {
      const sciEls = compileScienceOp(op, {
        cmd,
        cmdIndex,
        isLight,
        color,
        neutralStroke,
        pid,
        nextSub: () => sub++,
        str,
        num,
        lineStyleOf,
        softTintFill,
        makeTextEl,
        makeLineEl,
      });
      if (sciEls) {
        out.push(...sciEls);
      }
      break;
    }
  }

  return out;
}

/** Connects `equation` step labels to `pythagore` or `suite-arith` calcGroups on the same board. */
function linkBoardCalcSpecs(elements: WhiteboardElement[]): WhiteboardElement[] {
  const pythRef = elements.find((e) => e.calcSpec?.kind === "pythagore");
  const suiteRef = elements.find((e) => e.calcSpec?.kind === "suite-arith");
  if (!pythRef?.calcSpec && !suiteRef?.calcSpec) return elements;

  return elements.map((el) => {
    if (el.type !== "text" || el.calcSpec || !el.groupId?.startsWith("eq-")) {
      return el;
    }
    const t = el.text ?? "";
    if (pythRef?.calcSpec) {
      const cs = pythRef.calcSpec;
      if (/²\s*=\s*[a-z]\s*²\s*\+\s*[a-z]\s*²/i.test(t)) {
        return { ...el, calcSpec: { ...cs, role: "formula" } };
      }
      if (/²\s*=\s*[\d.,]+\s*²/.test(t) || /².*\+.*=/.test(t)) {
        return { ...el, calcSpec: { ...cs, role: "substitution" } };
      }
      if (/√/.test(t) || (/=/.test(t) && /^c\s*=/.test(t.trim().toLowerCase()))) {
        return { ...el, calcSpec: { ...cs, role: "result" } };
      }
    }
    if (suiteRef?.calcSpec) {
      const cs = suiteRef.calcSpec;
      if (/u[ₙn]\s*=/.test(t) && /\+/.test(t)) {
        return { ...el, calcSpec: { ...cs, role: "substitution" } };
      }
      if (/u[₃3]\s*=/.test(t)) {
        return { ...el, calcSpec: { ...cs, role: "result" } };
      }
    }
    return el;
  });
}

function elementBounds(el: WhiteboardElement): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  if (el.points && el.points.length >= 2) {
    let minX = el.x;
    let minY = el.y;
    let maxX = el.x;
    let maxY = el.y;
    for (let i = 0; i < el.points.length; i += 2) {
      const px = el.x + el.points[i];
      const py = el.y + el.points[i + 1];
      minX = Math.min(minX, px);
      minY = Math.min(minY, py);
      maxX = Math.max(maxX, px);
      maxY = Math.max(maxY, py);
    }
    if (el.bend) {
      minX = Math.min(minX, el.x + el.bend[0]);
      minY = Math.min(minY, el.y + el.bend[1]);
      maxX = Math.max(maxX, el.x + el.bend[0]);
      maxY = Math.max(maxY, el.y + el.bend[1]);
    }
    return { minX, minY, maxX: Math.max(maxX, minX + 4), maxY: Math.max(maxY, minY + 4) };
  }
  return {
    minX: el.x,
    minY: el.y,
    maxX: el.x + Math.max(12, el.width),
    maxY: el.y + Math.max(12, el.height),
  };
}

function boxesOverlap(
  a: { minX: number; minY: number; maxX: number; maxY: number },
  b: { minX: number; minY: number; maxX: number; maxY: number },
  padding = 20
): boolean {
  return !(
    a.maxX + padding <= b.minX ||
    b.maxX + padding <= a.minX ||
    a.maxY + padding <= b.minY ||
    b.maxY + padding <= a.minY
  );
}

/**
 * Clusters ungrouped raw geometric primitives (`grp-*` elements like circle + lines + arrows + annotations
 * drawn in the same figure region) so `resolveBoardOverlaps` NEVER explodes a geometric schema into
 * scattered floating segments down the page.
 */
function clusterDiagramPrimitives(elements: WhiteboardElement[]): WhiteboardElement[] {
  if (elements.length <= 1) return elements;

  const isFreePrimitive = (el: WhiteboardElement): boolean => {
    const gid = el.groupId ?? "";
    return (!gid || gid.startsWith("grp-")) && el.type !== "note";
  };

  const primIndices: number[] = [];
  for (let i = 0; i < elements.length; i++) {
    if (isFreePrimitive(elements[i])) primIndices.push(i);
  }
  if (primIndices.length <= 1) return elements;

  const parent = new Map<number, number>();
  for (const i of primIndices) parent.set(i, i);
  const find = (x: number): number => {
    let p = parent.get(x)!;
    while (p !== parent.get(p)!) p = parent.get(p)!;
    let cur = x;
    while (cur !== p) {
      const nxt = parent.get(cur)!;
      parent.set(cur, p);
      cur = nxt;
    }
    return p;
  };
  const unite = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  };

  const bounds = primIndices.map((idx) => ({ idx, box: elementBounds(elements[idx]) }));
  for (let i = 0; i < bounds.length; i++) {
    for (let j = i + 1; j < bounds.length; j++) {
      const a = bounds[i];
      const b = bounds[j];
      const sameGroup =
        elements[a.idx].groupId && elements[a.idx].groupId === elements[b.idx].groupId;
      const bothInLeftSchemaZone = a.box.maxX < 395 && b.box.maxX < 395;
      const near = boxesOverlap(a.box, b.box, 56);
      if (sameGroup || near || (bothInLeftSchemaZone && boxesOverlap(a.box, b.box, 140))) {
        unite(a.idx, b.idx);
      }
    }
  }

  // Group sizes; only re-tag clusters with >= 2 distinct commands or >= 2 elements
  const clusters = new Map<number, number[]>();
  for (const idx of primIndices) {
    const root = find(idx);
    const arr = clusters.get(root) ?? [];
    arr.push(idx);
    clusters.set(root, arr);
  }

  const out = [...elements];
  clusters.forEach((idxs, root) => {
    if (idxs.length <= 1) return;
    const labelPieces = idxs
      .map((i) => elements[i].text?.trim() || elements[i].groupLabel?.trim() || "")
      .filter((t) => t.length > 0 && !/^(?:Cercle|Bloc|Ligne|Flèche)$/i.test(t));
    const mergedLabel =
      labelPieces.slice(0, 4).join(" · ").slice(0, 120) || "Schéma géométrique annoté";
    const clusterGid = `diagram-cluster-${root}`;
    for (const i of idxs) {
      out[i] = {
        ...out[i],
        groupId: clusterGid,
        groupLabel: mergedLabel,
      };
    }
  });
  return out;
}

/**
 * Guarantees zero visual overlap between distinct logical component groups
 * (e.g. a left diagram vs a right-hand Golden Rule / calculation / sticky note).
 */
function resolveBoardOverlaps(elements: WhiteboardElement[]): WhiteboardElement[] {
  if (elements.length <= 1) return elements;
  const clustered = clusterDiagramPrimitives(elements);

  // Preserve group appearance order
  const groupOrder: string[] = [];
  const groupMap = new Map<string, WhiteboardElement[]>();
  for (const el of clustered) {
    const gid = el.groupId ?? el.id;
    let bucket = groupMap.get(gid);
    if (!bucket) {
      bucket = [];
      groupMap.set(gid, bucket);
      groupOrder.push(gid);
    }
    bucket.push(el);
  }

  const getGroupBox = (items: WhiteboardElement[]) => {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const el of items) {
      const b = elementBounds(el);
      minX = Math.min(minX, b.minX);
      minY = Math.min(minY, b.minY);
      maxX = Math.max(maxX, b.maxX);
      maxY = Math.max(maxY, b.maxY);
    }
    return { minX, minY, maxX, maxY };
  };

  const shiftGroup = (items: WhiteboardElement[], dx: number, dy: number) => {
    if (dx === 0 && dy === 0) return items;
    return items.map((el) => ({
      ...el,
      x: el.x + dx,
      y: el.y + dy,
      ...(el.calcSpec && el.calcSpec.originX !== undefined
        ? {
            calcSpec: {
              ...el.calcSpec,
              originX: el.calcSpec.originX + dx,
              originY: (el.calcSpec.originY ?? 0) + dy,
            },
          }
        : {}),
    }));
  };

  const placedBoxes: Array<{
    gid: string;
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  }> = [];

  for (const gid of groupOrder) {
    let items = groupMap.get(gid)!;
    let box = getGroupBox(items);
    const isDiagramCluster =
      gid.startsWith("diagram-cluster-") || gid.startsWith("trig-");
    const isRightCandidate =
      !isDiagramCluster &&
      (gid.startsWith("eq-") ||
        gid.startsWith("legend-") ||
        gid.includes("rule") ||
        items.some((e) => e.type === "note") ||
        box.minX >= 340);

    // First pass: if colliding with a left-side figure, push cleanly into right column (x >= 400)
    for (const prev of placedBoxes) {
      if (boxesOverlap(box, prev, 28)) {
        const prevCenter = (prev.minX + prev.maxX) / 2;
        if (prevCenter < 350 && isRightCandidate) {
          const targetX = Math.max(
            400,
            snapCoordToGrid(prev.maxX + 48, WHITEBOARD_GRID_SIZE)
          );
          const dx = Math.max(0, targetX - box.minX);
          if (dx > 0) {
            items = shiftGroup(items, dx, 0);
            box = getGroupBox(items);
          }
        }
      }
    }

    // Second pass: resolve any vertical collisions in the same column
    let safety = 0;
    while (safety < 12) {
      const collider = placedBoxes.find((prev) => boxesOverlap(box, prev, 26));
      if (!collider) break;
      const dy = Math.max(
        WHITEBOARD_GRID_SIZE,
        snapCoordToGrid(collider.maxY + 28 - box.minY, WHITEBOARD_GRID_SIZE)
      );
      items = shiftGroup(items, 0, dy);
      box = getGroupBox(items);
      safety += 1;
    }

    groupMap.set(gid, items);
    placedBoxes.push({ gid, ...box });
  }

  return groupOrder.flatMap((gid) => groupMap.get(gid)!);
}

interface BoardBuilder {
  title?: string;
  subtitle?: string;
  commandCount: number;
  elements: WhiteboardElement[];
}

/**
 * Extracts all ```wb / ```whiteboard fenced blocks (including an open, actively-streaming tail)
 * and builds 1 or more non-overlapping WhiteboardDocuments (e.g. Tableau 1 Définition + Tableau 2 Exemple).
 */
export function compileWhiteboardFromStream(
  rawText: string,
  isLight = false,
  options?: { embedStandaloneSmiles?: boolean }
): CompiledWhiteboardResult {
  const wbFenceRegex = /```(?:wb|whiteboard)\b[^\n]*\r?\n([\s\S]*?)(?:```|$)/gi;
  const proseParts: string[] = [];
  let lastIdx = 0;
  let hasWhiteboard = false;
  let totalCommands = 0;

  const boardBuilders: BoardBuilder[] = [
    { commandCount: 0, elements: [] },
  ];
  let activeBoardIdx = 0;

  let match: RegExpExecArray | null;
  while ((match = wbFenceRegex.exec(rawText)) !== null) {
    hasWhiteboard = true;
    proseParts.push(rawText.slice(lastIdx, match.index));
    lastIdx = match.index + match[0].length;

    const fullMatch = match[0];
    const isClosed = fullMatch.endsWith("```");
    const body = match[1] ?? "";
    const rawLines = body.split(/\r?\n/);
    const completeLines = isClosed ? rawLines : rawLines.slice(0, -1);

    for (const rawLine of completeLines) {
      const line = rawLine.trim();
      if (!line || line === "[" || line === "]" || line === ",") continue;
      const cleaned = line.replace(/,\s*$/, "");
      if (!cleaned.startsWith("{")) continue;
      try {
        const parsed = JSON.parse(cleaned) as Record<string, unknown>;
        totalCommands += 1;
        let current = boardBuilders[activeBoardIdx];

        // Whole WhiteboardDocument snapshot
        if (parsed.version === 1 && Array.isArray(parsed.elements)) {
          for (const el of parsed.elements) {
            if (el && typeof el === "object") {
              current.elements.push(
                ...compileCommand(
                  el as Record<string, unknown>,
                  totalCommands,
                  isLight
                )
              );
              current.commandCount += 1;
              totalCommands += 1;
            }
          }
          continue;
        }

        const op =
          typeof parsed.op === "string" ? parsed.op.toLowerCase().trim() : "";

        if (op === "board" || op === "new-board" || op === "new_board") {
          // If the active board already has drawn content, start a new distinct board!
          if (current.elements.length > 0) {
            activeBoardIdx = boardBuilders.length;
            current = { commandCount: 0, elements: [] };
            boardBuilders.push(current);
          }
          if (typeof parsed.title === "string" && parsed.title.trim()) {
            current.title = parsed.title.trim();
          }
          if (typeof parsed.subtitle === "string" && parsed.subtitle.trim()) {
            current.subtitle = parsed.subtitle.trim();
          }
          continue;
        }

        if (op === "clear") {
          current.elements = [];
          continue;
        }

        current.elements.push(
          ...compileCommand(parsed, totalCommands, isLight)
        );
        current.commandCount += 1;
      } catch {
        // Ignore malformed / partial JSON line safely
      }
    }
  }

  proseParts.push(rawText.slice(lastIdx));
  const prose = proseParts
    .join("")
    .replace(/```(?:wb|whiteboard)\b[^\n]*$/i, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!hasWhiteboard && /```(?:wb|whiteboard)\b/i.test(rawText)) {
    hasWhiteboard = true;
  }

  // Embed standalone visual blocks (```smiles, ```trig, ```circuit, ```optics, ```geometry, etc.)
  // into the whiteboard ONLY when explicitly requested (e.g. inside TableauWorkspace)
  if (options?.embedStandaloneSmiles) {
    const existingSmiles = new Set<string>();
    for (const b of boardBuilders) {
      for (const el of b.elements) {
        if (el.type === "molecule" && el.moleculeSpec?.smiles) {
          existingSmiles.add(el.moleculeSpec.smiles.trim());
        }
      }
    }
    const smilesFenceRegex = /```(?:smiles|molecule)\b[^\n]*\r?\n([\s\S]*?)```/gi;
    let smMatch: RegExpExecArray | null;
    let smIdx = 0;
    while ((smMatch = smilesFenceRegex.exec(rawText)) !== null) {
      const rawBlock = (smMatch[1] ?? "").trim();
      if (!rawBlock) continue;
      let molTitle = "";
      let molSmiles = "";
      let molFormula = "";
      if (rawBlock.startsWith("{")) {
        try {
          const obj = JSON.parse(rawBlock) as {
            smiles?: string;
            reaction?: string;
            title?: string;
            name?: string;
            formula?: string;
          };
          molSmiles = (obj.smiles || obj.reaction || "").trim();
          molTitle = (obj.title || obj.name || "").trim();
          molFormula = (obj.formula || "").trim();
        } catch {
          continue;
        }
      } else {
        const lines = rawBlock.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        for (const l of lines) {
          if (l.startsWith("#") || l.startsWith("//")) {
            molTitle = l.replace(/^(#|\/\/)\s*/, "").trim();
          } else if (!molSmiles) {
            molSmiles = l.replace(/^(smiles|reaction)\s*:\s*/i, "").trim();
          }
        }
      }
      if (!molSmiles || existingSmiles.has(molSmiles)) continue;
      existingSmiles.add(molSmiles);
      hasWhiteboard = true;
      totalCommands += 1;
      const targetBoard = boardBuilders[0];
      const autoEls = compileCommand(
        {
          op: "molecule",
          smiles: molSmiles,
          title: molTitle || undefined,
          formula: molFormula || undefined,
          x: 60 + smIdx * 300,
          y: targetBoard.elements.length > 0 ? 280 : 60,
        },
        totalCommands,
        isLight
      );
      targetBoard.elements.push(...autoEls);
      targetBoard.commandCount += 1;
      smIdx += 1;
    }

    // If no ```wb diagram elements were drawn yet, synthesize whiteboard visuals from standalone science fences
    const totalCurrentElements = boardBuilders.reduce(
      (sum, b) => sum + b.elements.length,
      0
    );
    if (totalCurrentElements === 0) {
      const targetBoard = boardBuilders[0];
      const visualFenceRegex =
        /```(trig|trigo|unit-circle|circle|triangle|right-triangle|geometry|jsxgraph|geo|calculus|proba|probability|vectors|plot|graph|math-plot|circuit|elec|wheatstone|opamp|diode|transformer|oscilloscope|optics|optique|lens|refraction|mirror|prism|telescope|diffraction|schema|physics|forces|energy)\b[^\n]*\r?\n([\s\S]*?)```/gi;
      let visMatch: RegExpExecArray | null;
      let visCount = 0;

      while ((visMatch = visualFenceRegex.exec(rawText)) !== null && visCount < 2) {
        const vLang = (visMatch[1] || "").toLowerCase();
        const vRaw = (visMatch[2] ?? "").trim();
        let parsedObj: Record<string, unknown> = {};
        if (vRaw.startsWith("{")) {
          try {
            parsedObj = JSON.parse(vRaw.replace(/,\s*([}\]])/g, "$1")) as Record<string, unknown>;
          } catch {
            parsedObj = {};
          }
        }
        const vTitle =
          typeof parsedObj.title === "string" && parsedObj.title.trim()
            ? parsedObj.title.trim()
            : "";

        if (
          vLang === "trig" ||
          vLang === "trigo" ||
          vLang === "unit-circle" ||
          parsedObj.mode === "trig" ||
          parsedObj.mode === "unit-circle"
        ) {
          const angleDegRaw = Number(
            parsedObj.angleDeg ?? parsedObj.angle ?? parsedObj.deg ?? 30
          );
          const angleDeg = Number.isFinite(angleDegRaw) ? angleDegRaw : 30;
          const diagTitle = vTitle || "Cercle trigonométrique";
          hasWhiteboard = true;
          totalCommands += 1;
          targetBoard.elements.push(
            ...compileCommand(
              {
                op: "trig",
                x: 40,
                y: 35 + visCount * 360,
                angleDeg,
                title: diagTitle,
              },
              totalCommands,
              isLight
            )
          );
          totalCommands += 1;
          targetBoard.elements.push(
            ...compileCommand(
              {
                op: "legend",
                x: 400,
                y: 35 + visCount * 360,
                w: 360,
                title: "1. Les bases : Cercle unité, sinus, cosinus, tangente",
                items: [
                  { symbol: "Cercle (R=1)", label: "Rayon = 1 : tout point M a pour coordonnées (cos θ ; sin θ)", color: isLight ? "#7c3aed" : "#c084fc" },
                  { symbol: "θ & [OM]", label: "Angle orienté depuis (Ox) : demi-tour = π rad = 180°", color: isLight ? "#e11d48" : "#fb7185" },
                  { symbol: "cos θ", label: "Abscisse horizontale de M sur l'axe (Ox)", color: isLight ? "#0284c7" : "#38bdf8" },
                  { symbol: "sin θ", label: "Ordonnée verticale de M sur l'axe (Oy)", color: isLight ? "#059669" : "#34d399" },
                  { symbol: "tan θ", label: "Pente sin θ / cos θ lue sur la droite x = 1", color: isLight ? "#d97706" : "#fbbf24" },
                ],
              },
              totalCommands,
              isLight
            )
          );
          totalCommands += 1;
          targetBoard.elements.push(
            ...compileCommand(
              {
                op: "equation",
                x: 400,
                y: 280 + visCount * 360,
                title: "2. Passage pas à pas (π/6 ↔ 30°) :",
                steps: [
                  "Conversion : π rad = 180° ⇒ π/6 = 180°/6 = 30°",
                  "Dans le demi-triangle équilatéral (R = 1) : sin(π/6) = 1/2",
                  "Pythagore : cos²(π/6) + (1/2)² = 1 ⇒ cos(π/6) = √3/2",
                  "Identité générale : cos² θ + sin² θ = 1",
                ],
                color: isLight ? "#0284c7" : "#38bdf8",
              },
              totalCommands,
              isLight
            )
          );
          if (!targetBoard.title) {
            targetBoard.title = `1. Bases & Démarche — ${diagTitle}`;
          }
          targetBoard.commandCount += 3;
          visCount += 1;
        } else if (vLang === "right-triangle" || vLang === "triangle") {
          const diagTitle = vTitle || "Triangle rectangle & trigonométrie";
          hasWhiteboard = true;
          totalCommands += 1;
          targetBoard.elements.push(
            ...compileCommand(
              {
                op: "right-triangle",
                x: 70,
                y: 55 + visCount * 280,
                w: 200,
                h: 150,
                vertices: ["A", "B", "C"],
                sides: ["Opp. (sin)", "Adj. (cos)", "Hyp."],
              },
              totalCommands,
              isLight
            )
          );
          totalCommands += 1;
          targetBoard.elements.push(
            ...compileCommand(
              {
                op: "legend",
                x: 360,
                y: 45 + visCount * 280,
                w: 320,
                title: diagTitle,
                items: [
                  { symbol: "cos θ", label: "Côté adjacent / Hypoténuse", color: isLight ? "#0284c7" : "#38bdf8" },
                  { symbol: "sin θ", label: "Côté opposé / Hypoténuse", color: isLight ? "#059669" : "#34d399" },
                  { symbol: "tan θ", label: "Côté opposé / Côté adjacent = sin θ / cos θ", color: isLight ? "#d97706" : "#fbbf24" },
                ],
              },
              totalCommands,
              isLight
            )
          );
          if (!targetBoard.title) targetBoard.title = `1. Figure — ${diagTitle}`;
          targetBoard.commandCount += 2;
          visCount += 1;
        } else if (
          vLang === "circuit" ||
          vLang === "elec" ||
          vLang === "wheatstone" ||
          vLang === "opamp" ||
          vLang === "diode" ||
          vLang === "transformer" ||
          vLang === "oscilloscope"
        ) {
          const diagTitle = vTitle || "Circuit électrique";
          hasWhiteboard = true;
          totalCommands += 1;
          targetBoard.elements.push(
            ...compileCommand(
              {
                op: "experiment",
                kind: "circuit",
                x: 60,
                y: 45 + visCount * 280,
                title: diagTitle,
              },
              totalCommands,
              isLight
            )
          );
          if (!targetBoard.title) targetBoard.title = `1. Schéma — ${diagTitle}`;
          targetBoard.commandCount += 1;
          visCount += 1;
        } else if (
          vLang === "optics" ||
          vLang === "optique" ||
          vLang === "lens" ||
          vLang === "refraction" ||
          vLang === "mirror" ||
          vLang === "prism" ||
          vLang === "telescope" ||
          vLang === "diffraction"
        ) {
          const diagTitle = vTitle || "Optique géométrique";
          hasWhiteboard = true;
          totalCommands += 1;
          targetBoard.elements.push(
            ...compileCommand(
              {
                op: "experiment",
                kind: "optics",
                x: 60,
                y: 45 + visCount * 280,
                title: diagTitle,
              },
              totalCommands,
              isLight
            )
          );
          if (!targetBoard.title) targetBoard.title = `1. Optique — ${diagTitle}`;
          targetBoard.commandCount += 1;
          visCount += 1;
        } else if (
          vLang === "geometry" ||
          vLang === "jsxgraph" ||
          vLang === "geo" ||
          vLang === "calculus" ||
          vLang === "proba" ||
          vLang === "probability" ||
          vLang === "vectors" ||
          vLang === "plot" ||
          vLang === "graph" ||
          vLang === "math-plot" ||
          vLang === "circle"
        ) {
          const diagTitle = vTitle || "Figure géométrique & repère";
          hasWhiteboard = true;
          totalCommands += 1;
          targetBoard.elements.push(
            ...compileCommand(
              {
                op: "trig",
                x: 40,
                y: 40 + visCount * 320,
                angleDeg: 45,
                title: diagTitle,
              },
              totalCommands,
              isLight
            )
          );
          if (!targetBoard.title) targetBoard.title = `1. Repère & Analyse — ${diagTitle}`;
          targetBoard.commandCount += 1;
          visCount += 1;
        } else if (
          vLang === "forces" ||
          vLang === "physics" ||
          vLang === "schema" ||
          vLang === "energy"
        ) {
          const diagTitle = vTitle || "Schéma de physique-chimie";
          hasWhiteboard = true;
          totalCommands += 1;
          targetBoard.elements.push(
            ...compileCommand(
              {
                op: "experiment",
                kind: vLang === "forces" || vLang === "physics" ? "forces" : "beaker",
                x: 60,
                y: 45 + visCount * 280,
                title: diagTitle,
              },
              totalCommands,
              isLight
            )
          );
          if (!targetBoard.title) targetBoard.title = `1. Schéma — ${diagTitle}`;
          targetBoard.commandCount += 1;
          visCount += 1;
        }
      }
    }
  }

  // Filter out empty trailing placeholder boards if at least one non-empty board exists
  const nonEmptyBuilders = boardBuilders.filter(
    (b, idx) => b.elements.length > 0 || b.title || idx === 0
  );

  const compiledBoards: CompiledWhiteboardBoard[] = nonEmptyBuilders.map(
    (b, idx) => {
      const linked = linkBoardCalcSpecs(b.elements);
      const resolved = resolveBoardOverlaps(linked);
      return {
        id: `board-${idx + 1}`,
        title:
          b.title ||
          (nonEmptyBuilders.length > 1
            ? idx === 0
              ? "1. Définition & principe"
              : `${idx + 1}. Exemple résolu pas à pas`
            : undefined),
        subtitle: b.subtitle,
        commandCount: b.commandCount,
        document: {
          version: 1,
          elements: resolved,
        },
      };
    }
  );

  const primary = compiledBoards[0] ?? {
    id: "board-1",
    commandCount: 0,
    document: { version: 1 as const, elements: [] },
  };

  return {
    prose,
    hasWhiteboard,
    title: primary.title,
    subtitle: primary.subtitle,
    commandCount: totalCommands,
    document: primary.document,
    boards: compiledBoards,
  };
}
