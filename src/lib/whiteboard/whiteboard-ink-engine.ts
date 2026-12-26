export type InkMode = "text" | "math" | "ink" | "annotation";

export type NativeGestureKind =
  | "none"
  | "scribble"
  | "strikethrough"
  | "lasso_circle"
  | "brace"
  | "connector_line";

export interface InkPoint {
  x: number;
  y: number;
  t: number;
  pressure: number;
  tiltX?: number;
  tiltY?: number;
  pointerType: string;
}

export interface InkBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
}

export interface TimestampedStroke {
  id: string;
  points: InkPoint[];
  startTime: number;
  endTime: number;
  bounds: InkBounds;
  pathLength: number;
  avgSpeed: number;
  mode: InkMode;
  pointerType: string;
}

export interface StrokeGroup {
  id: string;
  strokes: TimestampedStroke[];
  bounds: InkBounds;
  baselineY: number;
  medianHeight: number;
  mode: InkMode;
  startedAt: number;
  lastUpdatedAt: number;
}

export interface NativeGestureDetection {
  kind: NativeGestureKind;
  confidence: number;
  bounds: InkBounds;
  targetIds: string[];
  /** For connector lines, the start and end points. */
  endpoints?: { x0: number; y0: number; x1: number; y1: number };
}

export interface InkElementBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export function computeBounds(points: Array<{ x: number; y: number }>): InkBounds {
  if (points.length === 0) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0, cx: 0, cy: 0 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const width = Math.max(0, maxX - minX);
  const height = Math.max(0, maxY - minY);
  return { minX, minY, maxX, maxY, width, height, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
}

export function mergeBounds(a: InkBounds, b: InkBounds): InkBounds {
  const minX = Math.min(a.minX, b.minX);
  const minY = Math.min(a.minY, b.minY);
  const maxX = Math.max(a.maxX, b.maxX);
  const maxY = Math.max(a.maxY, b.maxY);
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
  };
}

export function computePathLength(points: Array<{ x: number; y: number }>): number {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  return total;
}

/**
 * Fixed-frequency spatial resampling so strokes stay uniform across
 * slow precision writing and fast stylus flicks, keeping pressure & tilt aligned.
 */
export function resampleStroke(points: InkPoint[], spacing = 2.0): InkPoint[] {
  if (points.length <= 2) return points;
  const out: InkPoint[] = [points[0]];
  let accum = 0;
  let prev = points[0];

  for (let i = 1; i < points.length; i += 1) {
    const curr = points[i];
    const segLen = Math.hypot(curr.x - prev.x, curr.y - prev.y);
    if (segLen < 0.001) continue;
    if (accum + segLen >= spacing) {
      let remaining = spacing - accum;
      while (remaining <= segLen) {
        const ratio = remaining / segLen;
        const interp: InkPoint = {
          x: prev.x + (curr.x - prev.x) * ratio,
          y: prev.y + (curr.y - prev.y) * ratio,
          t: prev.t + (curr.t - prev.t) * ratio,
          pressure: prev.pressure + (curr.pressure - prev.pressure) * ratio,
          tiltX:
            prev.tiltX !== undefined && curr.tiltX !== undefined
              ? prev.tiltX + (curr.tiltX - prev.tiltX) * ratio
              : curr.tiltX ?? prev.tiltX,
          tiltY:
            prev.tiltY !== undefined && curr.tiltY !== undefined
              ? prev.tiltY + (curr.tiltY - prev.tiltY) * ratio
              : curr.tiltY ?? prev.tiltY,
          pointerType: curr.pointerType,
        };
        out.push(interp);
        remaining += spacing;
      }
      accum = segLen - (remaining - spacing);
    } else {
      accum += segLen;
    }
    prev = curr;
  }

  const last = points[points.length - 1];
  const lastOut = out[out.length - 1];
  if (Math.hypot(last.x - lastOut.x, last.y - lastOut.y) > 0.3) {
    out.push(last);
  }
  return out;
}

/**
 * Computes turn angle (radians) at vertex `curr` between (prev -> curr) and (curr -> next).
 * Used to distinguish crisp letter corners (L, V, W, M, N, K, E, F, T, Z, A, 4, 7)
 * from smooth curved arcs (a, b, c, d, e, g, o, p, q, s, C, G, O, Q, S, U, 2, 3, 5, 6, 8, 9).
 */
function turnAngleRad(
  prev: { x: number; y: number },
  curr: { x: number; y: number },
  next: { x: number; y: number }
): number {
  const v1x = curr.x - prev.x;
  const v1y = curr.y - prev.y;
  const v2x = next.x - curr.x;
  const v2y = next.y - curr.y;
  const len1 = Math.hypot(v1x, v1y);
  const len2 = Math.hypot(v2x, v2y);
  if (len1 < 0.001 || len2 < 0.001) return 0;
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (len1 * len2)));
  return Math.acos(cos);
}

/**
 * Adaptive low-pass jitter filter (inspired by One-Euro filter) that removes
 * micro-tremor on slow curves while staying razor-sharp on fast strokes & corners.
 */
export function denoiseInkPoints(points: InkPoint[]): InkPoint[] {
  if (points.length <= 3) return points;
  const out: InkPoint[] = [points[0]];

  for (let i = 1; i < points.length - 1; i += 1) {
    const prev = out[out.length - 1];
    const curr = points[i];
    const next = points[i + 1];

    const angle = turnAngleRad(prev, curr, next);
    // Preserve sharp corners (L, V, W, K, Z, M, N, A, E, F, T) faithfully!
    if (angle >= 0.72) {
      out.push(curr);
      continue;
    }

    const dt = Math.max(4, Math.min(80, curr.t - prev.t));
    const speed = Math.hypot(curr.x - prev.x, curr.y - prev.y) / (dt / 16.67);
    // Fast strokes follow pointer closely (alpha ~0.88); slow curves filter tremor (alpha ~0.58)
    const alpha = Math.max(0.55, Math.min(0.92, 0.55 + speed * 0.045));
    const x = prev.x + (curr.x - prev.x) * alpha * 0.65 + ((prev.x + next.x) * 0.5 - prev.x) * (1 - alpha) * 0.35;
    const y = prev.y + (curr.y - prev.y) * alpha * 0.65 + ((prev.y + next.y) * 0.5 - prev.y) * (1 - alpha) * 0.35;
    const pressure = prev.pressure + (curr.pressure - prev.pressure) * Math.max(0.45, alpha);

    out.push({
      ...curr,
      x: curr.x * 0.65 + x * 0.35,
      y: curr.y * 0.65 + y * 0.35,
      pressure,
    });
  }

  out.push(points[points.length - 1]);
  return out;
}

/**
 * Corner-preserving Centripetal Catmull-Rom spline smoothing.
 * - Splits automatically at sharp corners (turn angle >= 50 deg) so an `L`
 *   stays crisp and geometric with zero rubbery overshoot.
 * - Uses centripetal parameterization (alpha = 0.5) on smooth segments so
 *   tight cursive loops (e, l, o, a, g, s, b, d) never self-intersect or cusp.
 * - Synchronizes `pressure` cleanly across every generated sample.
 */
export function smoothPointsSpline(points: InkPoint[], subdivisions = 3): InkPoint[] {
  if (points.length < 3) return points;
  const cleaned = denoiseInkPoints(points);

  // Split into smooth sub-chains separated at genuine sharp corners (e.g. L, V, W, M, N, K, Z, E, F, T)
  const chains: InkPoint[][] = [[cleaned[0]]];
  for (let i = 1; i < cleaned.length - 1; i += 1) {
    const prev = cleaned[Math.max(0, i - 1)];
    const curr = cleaned[i];
    const next = cleaned[i + 1];
    chains[chains.length - 1].push(curr);
    // Look ahead with a small chord for reliable corner detection even at high sampling rate
    const back = cleaned[Math.max(0, i - 2)];
    const fwd = cleaned[Math.min(cleaned.length - 1, i + 2)];
    const localAngle = Math.max(turnAngleRad(prev, curr, next), turnAngleRad(back, curr, fwd));
    if (localAngle >= 0.87) {
      // Genuine sharp corner (~50°+) -> anchor exactly and start a fresh chain
      chains.push([curr]);
    }
  }
  chains[chains.length - 1].push(cleaned[cleaned.length - 1]);

  const result: InkPoint[] = [];

  for (let cIdx = 0; cIdx < chains.length; cIdx += 1) {
    const chain = chains[cIdx];
    if (chain.length < 3) {
      for (let k = cIdx === 0 ? 0 : 1; k < chain.length; k += 1) {
        result.push(chain[k]);
      }
      continue;
    }

    if (cIdx === 0) result.push(chain[0]);

    for (let i = 0; i < chain.length - 1; i += 1) {
      const p0 = chain[Math.max(0, i - 1)];
      const p1 = chain[i];
      const p2 = chain[i + 1];
      const p3 = chain[Math.min(chain.length - 1, i + 2)];

      const d01 = Math.max(0.05, Math.sqrt(Math.hypot(p1.x - p0.x, p1.y - p0.y)));
      const d12 = Math.max(0.05, Math.sqrt(Math.hypot(p2.x - p1.x, p2.y - p1.y)));
      const d23 = Math.max(0.05, Math.sqrt(Math.hypot(p3.x - p2.x, p3.y - p2.y)));

      const t0 = 0;
      const t1 = t0 + (i === 0 ? d12 : d01);
      const t2 = t1 + d12;
      const t3 = t2 + (i === chain.length - 2 ? d12 : d23);

      const segSteps = Math.max(1, Math.min(subdivisions, Math.ceil(Math.hypot(p2.x - p1.x, p2.y - p1.y) / 2.2)));

      for (let step = 1; step <= segSteps; step += 1) {
        const u = step / segSteps;
        const t = t1 + (t2 - t1) * u;

        const lerpCoord = (a: number, b: number, ta: number, tb: number) =>
          Math.abs(tb - ta) < 1e-4 ? b : ((tb - t) / (tb - ta)) * a + ((t - ta) / (tb - ta)) * b;

        const a1x = lerpCoord(p0.x, p1.x, t0, t1);
        const a1y = lerpCoord(p0.y, p1.y, t0, t1);
        const a2x = lerpCoord(p1.x, p2.x, t1, t2);
        const a2y = lerpCoord(p1.y, p2.y, t1, t2);
        const a3x = lerpCoord(p2.x, p3.x, t2, t3);
        const a3y = lerpCoord(p2.y, p3.y, t2, t3);

        const b1x = lerpCoord(a1x, a2x, t0, t2);
        const b1y = lerpCoord(a1y, a2y, t0, t2);
        const b2x = lerpCoord(a2x, a3x, t1, t3);
        const b2y = lerpCoord(a2y, a3y, t1, t3);

        const x = lerpCoord(b1x, b2x, t1, t2);
        const y = lerpCoord(b1y, b2y, t1, t2);

        // Guard against any numerical NaN or runaway overshoot
        const safeX = Number.isFinite(x) ? x : p1.x + (p2.x - p1.x) * u;
        const safeY = Number.isFinite(y) ? y : p1.y + (p2.y - p1.y) * u;

        result.push({
          x: safeX,
          y: safeY,
          t: p1.t + (p2.t - p1.t) * u,
          pressure: Math.max(0.08, Math.min(1, p1.pressure + (p2.pressure - p1.pressure) * u)),
          tiltX: p2.tiltX ?? p1.tiltX,
          tiltY: p2.tiltY ?? p1.tiltY,
          pointerType: p2.pointerType,
        });
      }
    }
  }

  return result;
}

/**
 * Corner-aware 1–2 frame trajectory prediction to mask stylus latency.
 * Automatically suppresses overshoot whenever the user turns sharply (e.g. drawing `L`, `V`, `M`).
 */
export function predictNextPoints(
  points: Array<{ x: number; y: number; t?: number }>,
  frames = 2
): Array<{ x: number; y: number }> {
  const n = points.length;
  if (n < 3 || frames <= 0) return [];
  const a = points[n - 3];
  const b = points[n - 2];
  const c = points[n - 1];

  // Suppress prediction right on sharp corners to avoid ugly spikes on letters like L, V, W, Z
  const angle = turnAngleRad(a, b, c);
  if (angle >= 0.55) return [];

  const vx2 = c.x - b.x;
  const vy2 = c.y - b.y;
  const speed = Math.hypot(vx2, vy2);
  if (speed < 1.4 || speed > 36) return [];

  // Keep subtle single-frame lead during gentle curvature so strokes feel instant & fluid
  const effectiveFrames = angle >= 0.25 ? 1 : Math.min(2, frames);
  const out: Array<{ x: number; y: number }> = [];
  let px = c.x;
  let py = c.y;
  let vx = vx2 * 0.6;
  let vy = vy2 * 0.6;

  for (let f = 1; f <= effectiveFrames; f += 1) {
    px += vx;
    py += vy;
    out.push({ x: px, y: py });
    vx *= 0.65;
    vy *= 0.65;
  }
  return out;
}

/**
 * Heuristic strict separation between freehand drawing (`ink`), mathematical
 * strokes (`math`), margin annotations (`annotation`), and natural writing (`text`).
 */
export function classifyInkMode(
  stroke: { bounds: InkBounds; pathLength: number; points: InkPoint[] },
  canvasWidth = 1200
): InkMode {
  const { bounds, pathLength } = stroke;
  // Margin zone check -> treat as annotation
  if (canvasWidth > 400 && (bounds.maxX < canvasWidth * 0.08 || bounds.minX > canvasWidth * 0.92)) {
    return "annotation";
  }

  const maxDim = Math.max(bounds.width, bounds.height, 1);
  // Large shapes / sketches / diagrams
  if (maxDim > 180 && pathLength > 340) {
    return "ink";
  }

  // Flat short horizontal bars (fraction bars, minus, equals) or tall slender marks
  const aspect = bounds.width / Math.max(1, bounds.height);
  if ((bounds.height < 14 && bounds.width >= 18 && bounds.width <= 160 && aspect >= 2.8) ||
      (bounds.width < 16 && bounds.height >= 22 && bounds.height <= 90 && aspect <= 0.32)) {
    return "math";
  }

  return "text";
}

function pointInPolygon(x: number, y: number, poly: Array<{ x: number; y: number }>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 0.0001) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function boxesOverlap(a: InkBounds, b: InkElementBox, pad = 6): boolean {
  return (
    a.minX - pad <= b.x + b.width &&
    a.maxX + pad >= b.x &&
    a.minY - pad <= b.y + b.height &&
    a.maxY + pad >= b.y
  );
}

/**
 * Runs native editing gesture recognition BEFORE invoking handwriting OCR.
 * Recognizes: scribble/scratch-out, strikethrough, lasso circle, brace, connector line.
 */
export function detectNativeGesture(
  stroke: TimestampedStroke,
  existingElements: InkElementBox[]
): NativeGestureDetection {
  const pts = stroke.points;
  const b = stroke.bounds;
  if (pts.length < 4 || existingElements.length === 0) {
    return { kind: "none", confidence: 0, bounds: b, targetIds: [] };
  }

  const start = pts[0];
  const end = pts[pts.length - 1];
  const diag = Math.hypot(b.width, b.height);
  const closeDist = Math.hypot(end.x - start.x, end.y - start.y);

  // 1. Scribble / scratch-out (multiple horizontal/diagonal direction reversals overlapping elements)
  let xReversals = 0;
  let lastSignX = 0;
  for (let i = 2; i < pts.length; i += 2) {
    const dx = pts[i].x - pts[i - 2].x;
    if (Math.abs(dx) < 3) continue;
    const sign = dx > 0 ? 1 : -1;
    if (lastSignX !== 0 && sign !== lastSignX) xReversals += 1;
    lastSignX = sign;
  }
  const overlapping = existingElements.filter((el) => boxesOverlap(b, el, 4));
  if (xReversals >= 4 && overlapping.length > 0 && stroke.pathLength > diag * 2.1) {
    return {
      kind: "scribble",
      confidence: Math.min(0.98, 0.55 + xReversals * 0.08),
      bounds: b,
      targetIds: overlapping.map((e) => e.id),
    };
  }

  // 2. Lasso circle (closed loop enclosing one or more elements)
  if (diag > 48 && closeDist < diag * 0.34 && stroke.pathLength > Math.max(b.width, b.height) * 2.4) {
    const enclosed = existingElements.filter((el) =>
      pointInPolygon(el.x + el.width / 2, el.y + el.height / 2, pts)
    );
    if (enclosed.length > 0) {
      return {
        kind: "lasso_circle",
        confidence: 0.88,
        bounds: b,
        targetIds: enclosed.map((e) => e.id),
      };
    }
  }

  // 3. Horizontal strikethrough across existing elements
  if (b.width > 42 && b.height < Math.max(24, b.width * 0.25) && overlapping.length > 0) {
    const straightness = closeDist / Math.max(1, stroke.pathLength);
    if (straightness > 0.86) {
      return {
        kind: "strikethrough",
        confidence: 0.82,
        bounds: b,
        targetIds: overlapping.map((e) => e.id),
      };
    }
  }

  // 4. Vertical brace `{` or `}` beside adjacent elements
  if (b.height > 48 && b.width > 10 && b.width < b.height * 0.45 && pts.length >= 10) {
    const mid = pts[Math.floor(pts.length / 2)];
    const centerShift = Math.abs(mid.x - (start.x + end.x) / 2);
    if (centerShift > 6 && closeDist > b.height * 0.72) {
      const adjacent = existingElements.filter((el) => {
        const verticalOverlap =
          Math.min(b.maxY, el.y + el.height) - Math.max(b.minY, el.y) > 0;
        const horizontalDist = Math.min(
          Math.abs(el.x - b.maxX),
          Math.abs(el.x + el.width - b.minX)
        );
        return verticalOverlap && horizontalDist < 90;
      });
      if (adjacent.length >= 2) {
        return {
          kind: "brace",
          confidence: 0.76,
          bounds: b,
          targetIds: adjacent.map((e) => e.id),
        };
      }
    }
  }

  // 5. Connector line joining two separate elements
  if (diag > 60) {
    const straightness = closeDist / Math.max(1, stroke.pathLength);
    if (straightness > 0.9) {
      const startEl = existingElements.find(
        (el) =>
          start.x >= el.x - 24 &&
          start.x <= el.x + el.width + 24 &&
          start.y >= el.y - 24 &&
          start.y <= el.y + el.height + 24
      );
      const endEl = existingElements.find(
        (el) =>
          el.id !== startEl?.id &&
          end.x >= el.x - 24 &&
          end.x <= el.x + el.width + 24 &&
          end.y >= el.y - 24 &&
          end.y <= el.y + el.height + 24
      );
      if (startEl && endEl) {
        return {
          kind: "connector_line",
          confidence: 0.85,
          bounds: b,
          targetIds: [startEl.id, endEl.id],
          endpoints: { x0: start.x, y0: start.y, x1: end.x, y1: end.y },
        };
      }
    }
  }

  return { kind: "none", confidence: 0, bounds: b, targetIds: [] };
}

/**
 * Multi-criteria stroke fusion score deciding whether a new stroke belongs
 * to the active word/sentence/equation group (including superscripts/subscripts).
 * Returns a score in [0, 1]. Scores >= 0.45 fuse into the group.
 */
export function scoreStrokeFusion(
  candidate: TimestampedStroke,
  group: StrokeGroup
): number {
  const refSize = Math.max(18, Math.min(96, group.medianHeight || 34));
  const dx = Math.max(
    0,
    candidate.bounds.minX - group.bounds.maxX,
    group.bounds.minX - candidate.bounds.maxX
  );
  const dy = Math.max(
    0,
    candidate.bounds.minY - group.bounds.maxY,
    group.bounds.minY - candidate.bounds.maxY
  );

  // Normalized distance relative to stroke scale
  const normDist = Math.hypot(dx, dy * 1.1) / refSize;
  if (normDist > 4.2) return 0;

  // Baseline alignment + superscript/subscript vertical offset tolerance
  const verticalDelta = Math.abs(candidate.bounds.maxY - group.baselineY);
  const isSupOrSub =
    candidate.bounds.height <= refSize * 0.72 &&
    dx <= refSize * 1.4 &&
    (Math.abs(candidate.bounds.maxY - group.bounds.minY) <= refSize * 0.65 ||
      Math.abs(candidate.bounds.minY - group.baselineY) <= refSize * 0.55);

  const baselineScore = isSupOrSub
    ? 0.9
    : Math.max(0, 1 - verticalDelta / (refSize * 1.35));

  // Temporal continuity (within 1.5s gets boost)
  const dt = Math.max(0, candidate.startTime - group.lastUpdatedAt);
  const timeScore = dt < 450 ? 1 : dt < 900 ? 0.75 : dt < 1600 ? 0.45 : 0.15;

  // Mode compatibility
  const modeScore =
    candidate.mode === group.mode
      ? 1
      : (candidate.mode === "math" && group.mode === "text") ||
          (candidate.mode === "text" && group.mode === "math")
        ? 0.7
        : 0.2;

  const distScore = Math.max(0, 1 - normDist / 3.8);

  return distScore * 0.36 + baselineScore * 0.28 + timeScore * 0.22 + modeScore * 0.14;
}

export function buildTimestampedStroke(
  id: string,
  rawPoints: InkPoint[],
  canvasWidth = 1200
): TimestampedStroke {
  const resampled = resampleStroke(rawPoints, 1.8);
  const smoothed = smoothPointsSpline(resampled, 3);
  const bounds = computeBounds(smoothed);
  const pathLength = computePathLength(smoothed);
  const startTime = rawPoints[0]?.t ?? Date.now();
  const endTime = rawPoints[rawPoints.length - 1]?.t ?? startTime;
  const dtSec = Math.max(0.016, (endTime - startTime) / 1000);
  const mode = classifyInkMode({ bounds, pathLength, points: smoothed }, canvasWidth);

  return {
    id,
    points: smoothed,
    startTime,
    endTime,
    bounds,
    pathLength,
    avgSpeed: pathLength / dtSec,
    mode,
    pointerType: rawPoints[0]?.pointerType ?? "pen",
  };
}

/**
 * Adaptive 400–600 ms lift timer manager that groups consecutive strokes into
 * complete words, phrases, or equations before emitting `onGroupReady`.
 * Lifting the stylus briefly after one letter extends/cancels the timer instead
 * of finalizing a single letter prematurely.
 */
export class InkGroupManager {
  private activeGroup: StrokeGroup | null = null;
  private timerId: ReturnType<typeof setTimeout> | null = null;
  private readonly onGroupReady: (group: StrokeGroup) => void;

  constructor(onGroupReady: (group: StrokeGroup) => void) {
    this.onGroupReady = onGroupReady;
  }

  /** Computes an adaptive delay strictly in the 400–600 ms range based on cadence. */
  private getAdaptiveDelayMs(stroke: TimestampedStroke): number {
    // Fast cursive/word writing uses a slightly longer pause so mid-word lifts never split words.
    if (stroke.avgSpeed > 260) return 580;
    if (stroke.mode === "math") return 600;
    if (stroke.bounds.width < 20 && stroke.bounds.height < 28) return 560;
    return 480;
  }

  pushStroke(stroke: TimestampedStroke): { groupId: string; fused: boolean } {
    this.clearTimer();

    if (!this.activeGroup) {
      this.activeGroup = this.createGroup(stroke);
      this.scheduleFlush(this.getAdaptiveDelayMs(stroke));
      return { groupId: this.activeGroup.id, fused: false };
    }

    const score = scoreStrokeFusion(stroke, this.activeGroup);
    if (score >= 0.45) {
      const nextStrokes = [...this.activeGroup.strokes, stroke];
      const heights = nextStrokes
        .map((s) => s.bounds.height)
        .filter((h) => h >= 6)
        .sort((a, b) => a - b);
      const medianHeight =
        heights.length > 0 ? heights[Math.floor(heights.length / 2)] : this.activeGroup.medianHeight;

      this.activeGroup = {
        ...this.activeGroup,
        strokes: nextStrokes,
        bounds: mergeBounds(this.activeGroup.bounds, stroke.bounds),
        baselineY: this.activeGroup.baselineY * 0.72 + stroke.bounds.maxY * 0.28,
        medianHeight,
        mode: stroke.mode === "math" ? "math" : this.activeGroup.mode,
        lastUpdatedAt: stroke.endTime,
      };
      this.scheduleFlush(this.getAdaptiveDelayMs(stroke));
      return { groupId: this.activeGroup.id, fused: true };
    }

    // Flush the previous group immediately and start a fresh one for the distant stroke
    const prev = this.activeGroup;
    this.activeGroup = this.createGroup(stroke);
    this.onGroupReady(prev);
    this.scheduleFlush(this.getAdaptiveDelayMs(stroke));
    return { groupId: this.activeGroup.id, fused: false };
  }

  notifyPenDown(): void {
    // Pause finalization immediately as soon as the stylus touches back down!
    this.clearTimer();
  }

  flushNow(): void {
    this.clearTimer();
    if (this.activeGroup) {
      const ready = this.activeGroup;
      this.activeGroup = null;
      this.onGroupReady(ready);
    }
  }

  cancel(): void {
    this.clearTimer();
    this.activeGroup = null;
  }

  private createGroup(stroke: TimestampedStroke): StrokeGroup {
    return {
      id: `ink-grp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      strokes: [stroke],
      bounds: stroke.bounds,
      baselineY: stroke.bounds.maxY,
      medianHeight: Math.max(18, stroke.bounds.height),
      mode: stroke.mode,
      startedAt: stroke.startTime,
      lastUpdatedAt: stroke.endTime,
    };
  }

  private scheduleFlush(delayMs: number): void {
    const clamped = Math.max(400, Math.min(600, delayMs));
    this.timerId = setTimeout(() => {
      this.timerId = null;
      this.flushNow();
    }, clamped);
  }

  private clearTimer(): void {
    if (this.timerId !== null) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
  }
}

/**
 * Splits a narration step sentence into compact, readable chunks sized so
 * subtitles ALWAYS occupy a maximum of 2 lines.
 */
export function splitIntoTwoLineChunks(text: string, maxCharsPerChunk = 108): string[] {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxCharsPerChunk) return [cleaned];

  const words = cleaned.split(" ");
  const chunks: string[] = [];
  let current = "";
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxCharsPerChunk) {
      current += ` ${word}`;
    } else {
      chunks.push(current);
      current = word;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}
