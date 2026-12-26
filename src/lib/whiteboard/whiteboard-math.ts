import type { WhiteboardElement } from "./whiteboard.models";

/** 1 unité de quadrillage = 20 px en espace canevas. */
export const WHITEBOARD_GRID_SIZE = 20;

export function snapCoordToGrid(
  value: number,
  gridSize = WHITEBOARD_GRID_SIZE
): number {
  return Math.round(value / gridSize) * gridSize;
}

export function formatMathNumber(n: number): string {
  if (!Number.isFinite(n)) return "0";
  const rounded = Math.round(n * 100) / 100;
  if (Math.abs(rounded - Math.round(rounded)) < 1e-6) {
    return String(Math.round(rounded));
  }
  return rounded.toFixed(2).replace(/\.?0+$/, "").replace(".", ",");
}

/** Extracts the last signed/positive number from a label such as "c = 5" or "12,5 cm". */
export function parseEditedNumber(raw: string): number | null {
  const cleaned = raw.replace(/\s+/g, " ").trim().replace(/,/g, ".");
  // Prefer value after "=" if present, e.g., "c = 10" or "u₀ = 4"
  const afterEq = cleaned.includes("=")
    ? cleaned.slice(cleaned.lastIndexOf("=") + 1)
    : cleaned;
  const match = afterEq.match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) ? parsed : null;
}

function makePts(x1: number, y1: number, x2: number, y2: number) {
  const minX = Math.min(x1, x2);
  const minY = Math.min(y1, y2);
  return {
    x: minX,
    y: minY,
    width: Math.max(1, Math.abs(x2 - x1)),
    height: Math.max(1, Math.abs(y2 - y1)),
    points: [x1 - minX, y1 - minY, x2 - minX, y2 - minY] as readonly number[],
  };
}

/**
 * Computes grid-aligned width and height for a right triangle (legs a vertical, b horizontal)
 * so each grid cell (20px) represents a consistent visual unit while keeping the figure readable.
 */
export function pythagoreGridDimensions(a: number, b: number): {
  w: number;
  h: number;
} {
  const maxLeg = Math.max(a, b, 1);
  // Pick a clean grid scale (px per unit) so the larger leg fits nicely between 80px and 200px
  let unitPx = WHITEBOARD_GRID_SIZE;
  if (maxLeg * WHITEBOARD_GRID_SIZE > 200) {
    unitPx = Math.max(8, Math.floor(180 / maxLeg));
  } else if (maxLeg * WHITEBOARD_GRID_SIZE < 80) {
    unitPx = Math.min(40, Math.ceil(100 / maxLeg));
  }
  const rawW = Math.max(60, Math.min(220, b * unitPx));
  const rawH = Math.max(60, Math.min(180, a * unitPx));
  return {
    w: snapCoordToGrid(rawW, WHITEBOARD_GRID_SIZE),
    h: snapCoordToGrid(rawH, WHITEBOARD_GRID_SIZE),
  };
}

/**
 * When a user edits a text/value element belonging to a reactive mathematical group
 * (e.g. changing side "c = 5" -> "10", or "a = 3" -> "6", or "u₀ = 1" -> "4"),
 * recomputes all linked labels, formulas, numeric substitutions, results, and grid-aligned geometry.
 */
export function recomputeLinkedMathElements(
  previousElements: readonly WhiteboardElement[],
  nextElements: readonly WhiteboardElement[]
): readonly WhiteboardElement[] {
  // Find which element changed text
  const prevMap = new Map(previousElements.map((e) => [e.id, e]));
  const edited = nextElements.find((el) => {
    const prev = prevMap.get(el.id);
    return prev && prev.text !== el.text && el.calcSpec;
  });

  if (!edited || !edited.calcSpec) return nextElements;
  const spec = edited.calcSpec;

  if (spec.kind === "pythagore") {
    const newVal = parseEditedNumber(edited.text ?? "");
    if (newVal === null || newVal <= 0) return nextElements;

    // Collect current a, b, c from the group (falling back to spec defaults)
    const peers = nextElements.filter(
      (e) => e.calcSpec?.kind === "pythagore" && e.calcSpec.calcGroup === spec.calcGroup
    );
    const refWithValues = peers.find((e) => e.calcSpec?.a && e.calcSpec?.b) ?? edited;
    let a = refWithValues.calcSpec?.a ?? 3;
    let b = refWithValues.calcSpec?.b ?? 4;
    let c = refWithValues.calcSpec?.c ?? Math.hypot(a, b);

    if (spec.role === "side-a") {
      a = newVal;
      c = Math.round(Math.hypot(a, b) * 100) / 100;
    } else if (spec.role === "side-b") {
      b = newVal;
      c = Math.round(Math.hypot(a, b) * 100) / 100;
    } else if (spec.role === "side-c") {
      c = newVal;
      if (c > a) {
        b = Math.round(Math.sqrt(Math.max(0.01, c * c - a * a)) * 100) / 100;
      } else {
        // Keep clean 3-4-5 right triangle proportions when new hypotenuse is smaller than old leg a
        a = Math.round(c * 0.6 * 100) / 100;
        b = Math.round(c * 0.8 * 100) / 100;
      }
    } else {
      return nextElements;
    }

    const a2 = Math.round(a * a * 100) / 100;
    const b2 = Math.round(b * b * 100) / 100;
    const c2 = Math.round((a2 + b2) * 100) / 100;

    // Locate origin from edge-a or spec
    const edgeA = peers.find((e) => e.calcSpec?.role === "edge-a");
    const ox = snapCoordToGrid(
      edgeA?.calcSpec?.originX ?? edgeA?.x ?? spec.originX ?? 100
    );
    const oy = snapCoordToGrid(
      edgeA?.calcSpec?.originY ?? edgeA?.y ?? spec.originY ?? 60
    );
    const { w, h } = pythagoreGridDimensions(a, b);
    const sq = 16;

    return nextElements.map((el) => {
      if (
        !el.calcSpec ||
        el.calcSpec.kind !== "pythagore" ||
        el.calcSpec.calcGroup !== spec.calcGroup
      ) {
        return el;
      }
      const nextSpec = { ...el.calcSpec, a, b, c, originX: ox, originY: oy };
      switch (el.calcSpec.role) {
        case "side-a":
          return {
            ...el,
            calcSpec: nextSpec,
            x: ox - 60,
            y: oy - 24,
            text: `a = ${formatMathNumber(a)}`,
          };
        case "side-b":
          return {
            ...el,
            calcSpec: nextSpec,
            x: ox + w / 2 - 26,
            y: oy + h + 10,
            text: `b = ${formatMathNumber(b)}`,
          };
        case "side-c":
          return {
            ...el,
            calcSpec: nextSpec,
            x: ox + w * 0.54,
            y: oy + h * 0.34 - 10,
            text: `c = ${formatMathNumber(c)}`,
          };
        case "area-a":
        case "box-a":
          return {
            ...el,
            calcSpec: nextSpec,
            x: ox - 60,
            y: oy,
            width: 56,
            height: h,
            text: `${formatMathNumber(a)}²\n=${formatMathNumber(a2)}`,
          };
        case "area-b":
        case "box-b":
          return {
            ...el,
            calcSpec: nextSpec,
            x: ox,
            y: oy + h + 32,
            width: w,
            height: 44,
            text: `${formatMathNumber(b)}² = ${formatMathNumber(b2)}`,
          };
        case "edge-a":
          return { ...el, calcSpec: nextSpec, ...makePts(ox, oy, ox, oy + h) };
        case "edge-b":
          return { ...el, calcSpec: nextSpec, ...makePts(ox, oy + h, ox + w, oy + h) };
        case "edge-c":
          return { ...el, calcSpec: nextSpec, ...makePts(ox, oy, ox + w, oy + h) };
        case "right-angle-1":
          return {
            ...el,
            calcSpec: nextSpec,
            ...makePts(ox, oy + h - sq, ox + sq, oy + h - sq),
          };
        case "right-angle-2":
          return {
            ...el,
            calcSpec: nextSpec,
            ...makePts(ox + sq, oy + h - sq, ox + sq, oy + h),
          };
        case "formula":
          return {
            ...el,
            calcSpec: nextSpec,
            text: `c² = a² + b²`,
          };
        case "substitution":
          return {
            ...el,
            calcSpec: nextSpec,
            text: `c² = ${formatMathNumber(a)}² + ${formatMathNumber(b)}² = ${formatMathNumber(a2)} + ${formatMathNumber(b2)} = ${formatMathNumber(c2)}`,
          };
        case "result":
          return {
            ...el,
            calcSpec: nextSpec,
            text: `c = √${formatMathNumber(c2)} = ${formatMathNumber(c)}`,
          };
        default:
          return { ...el, calcSpec: nextSpec };
      }
    });
  }

  if (spec.kind === "suite-arith") {
    const newVal = parseEditedNumber(edited.text ?? "");
    if (newVal === null) return nextElements;
    const peers = nextElements.filter(
      (e) =>
        e.calcSpec?.kind === "suite-arith" &&
        e.calcSpec.calcGroup === spec.calcGroup
    );
    const ref = peers.find((e) => e.calcSpec?.u0 !== undefined) ?? edited;
    let u0 = ref.calcSpec?.u0 ?? 1;
    let r = ref.calcSpec?.r ?? 2;

    if (spec.role === "u0") u0 = newVal;
    else if (spec.role === "ratio") r = newVal;
    else return nextElements;

    return nextElements.map((el) => {
      if (
        !el.calcSpec ||
        el.calcSpec.kind !== "suite-arith" ||
        el.calcSpec.calcGroup !== spec.calcGroup
      ) {
        return el;
      }
      const nextSpec = { ...el.calcSpec, u0, r };
      if (el.calcSpec.role === "u0") {
        return { ...el, calcSpec: nextSpec, text: `u₀ = ${formatMathNumber(u0)}` };
      }
      if (el.calcSpec.role === "ratio") {
        const sign = r >= 0 ? "+" : "";
        return { ...el, calcSpec: nextSpec, text: `${sign}${formatMathNumber(r)}` };
      }
      if (el.calcSpec.role === "suite-step" && el.calcSpec.stepIndex !== undefined) {
        const idx = el.calcSpec.stepIndex;
        const val = u0 + idx * r;
        const sub = ["₀", "₁", "₂", "₃", "₄", "₅"][idx] ?? `_${idx}`;
        return {
          ...el,
          calcSpec: nextSpec,
          text: `u${sub} = ${formatMathNumber(val)}`,
        };
      }
      if (el.calcSpec.role === "substitution") {
        const sign = r >= 0 ? `+ ${formatMathNumber(r)}` : `- ${formatMathNumber(Math.abs(r))}`;
        return {
          ...el,
          calcSpec: nextSpec,
          text: `uₙ = ${formatMathNumber(u0)} + n × (${formatMathNumber(r)}) (${sign})`,
        };
      }
      if (el.calcSpec.role === "result") {
        const u3 = u0 + 3 * r;
        return {
          ...el,
          calcSpec: nextSpec,
          text: `u₃ = ${formatMathNumber(u0)} + 3×(${formatMathNumber(r)}) = ${formatMathNumber(u3)}`,
        };
      }
      return { ...el, calcSpec: nextSpec };
    });
  }

  return nextElements;
}
