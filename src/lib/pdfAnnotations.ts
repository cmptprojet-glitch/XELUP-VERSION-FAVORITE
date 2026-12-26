import { type MarkType } from "../components/ui/kokonut-marker-text";

export interface PdfNormalizedRect {
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
}

export interface PdfMarkAnnotation {
  id: string;
  kind: "mark";
  pageNumber: number;
  markType: MarkType;
  color: string;
  rects: PdfNormalizedRect[];
  createdAt: number;
}

export interface PdfNoteAnnotation {
  id: string;
  kind: "note";
  pageNumber: number;
  xPct: number;
  yPct: number;
  color: string;
  text: string;
  createdAt: number;
}

export type PdfAnnotation = PdfMarkAnnotation | PdfNoteAnnotation;

const STORAGE_KEY = "atelier_noir_pdf_annotations_v1";

function readAllAnnotationsMap(): Record<string, PdfAnnotation[]> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    return parsed as Record<string, PdfAnnotation[]>;
  } catch {
    return {};
  }
}

export function loadPdfAnnotations(documentKey: string): PdfAnnotation[] {
  if (!documentKey) return [];
  const all = readAllAnnotationsMap();
  const list = all[documentKey];
  return Array.isArray(list) ? list : [];
}

export function savePdfAnnotations(
  documentKey: string,
  annotations: PdfAnnotation[]
): void {
  if (typeof window === "undefined" || !documentKey) return;
  try {
    const all = readAllAnnotationsMap();
    if (annotations.length === 0) {
      delete all[documentKey];
    } else {
      all[documentKey] = annotations;
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore storage quota failures
  }
}

/**
 * Merges adjacent horizontal fragments belonging to the same text line.
 * For "circle" and "box", consolidates the full selection into a single
 * enclosing bounding box so the entire phrase is cleanly wrapped.
 */
export function mergeNormalizedRects(
  rects: PdfNormalizedRect[],
  markType?: MarkType
): PdfNormalizedRect[] {
  const valid = rects
    .map((r) => {
      const xPct = Math.max(0, Math.min(100, r.xPct));
      const yPct = Math.max(0, Math.min(100, r.yPct));
      const wPct = Math.max(0, Math.min(100 - xPct, r.wPct));
      const hPct = Math.max(0, Math.min(100 - yPct, r.hPct));
      return { xPct, yPct, wPct, hPct };
    })
    .filter((r) => r.wPct >= 0.15 && r.hPct >= 0.15);

  if (valid.length === 0) return [];

  if (markType === "circle" || markType === "box") {
    const minX = Math.min(...valid.map((r) => r.xPct));
    const minY = Math.min(...valid.map((r) => r.yPct));
    const maxX = Math.max(...valid.map((r) => r.xPct + r.wPct));
    const maxY = Math.max(...valid.map((r) => r.yPct + r.hPct));
    return [
      {
        xPct: minX,
        yPct: minY,
        wPct: Math.min(100 - minX, Math.max(0.4, maxX - minX)),
        hPct: Math.min(100 - minY, Math.max(0.4, maxY - minY)),
      },
    ];
  }

  const sorted = [...valid].sort((a, b) => a.yPct - b.yPct || a.xPct - b.xPct);
  const lines: Array<{
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  }> = [];

  for (const r of sorted) {
    const rx0 = r.xPct;
    const ry0 = r.yPct;
    const rx1 = r.xPct + r.wPct;
    const ry1 = r.yPct + r.hPct;
    const rH = ry1 - ry0;

    // Match an existing line with generous vertical overlap and horizontal proximity
    // so multi-word selections on one line never break into partial fragments.
    const match = lines.find((line) => {
      const lH = line.y1 - line.y0;
      const overlapY = Math.min(line.y1, ry1) - Math.max(line.y0, ry0);
      const minH = Math.min(lH, rH);
      const sameLine = minH > 0 && overlapY >= minH * 0.45;
      if (!sameLine) return false;
      const gapX = rx0 - line.x1;
      const reverseGapX = line.x0 - rx1;
      return gapX <= 12 && reverseGapX <= 12;
    });

    if (match) {
      match.x0 = Math.min(match.x0, rx0);
      match.y0 = Math.min(match.y0, ry0);
      match.x1 = Math.max(match.x1, rx1);
      match.y1 = Math.max(match.y1, ry1);
    } else {
      lines.push({ x0: rx0, y0: ry0, x1: rx1, y1: ry1 });
    }
  }

  return lines.map((l) => ({
    xPct: l.x0,
    yPct: l.y0,
    wPct: Math.min(100 - l.x0, Math.max(0.25, l.x1 - l.x0)),
    hPct: Math.min(100 - l.y0, Math.max(0.25, l.y1 - l.y0)),
  }));
}

export function getRectsBoundingBox(
  rects: PdfNormalizedRect[]
): PdfNormalizedRect | null {
  if (rects.length === 0) return null;
  const minX = Math.min(...rects.map((r) => r.xPct));
  const minY = Math.min(...rects.map((r) => r.yPct));
  const maxX = Math.max(...rects.map((r) => r.xPct + r.wPct));
  const maxY = Math.max(...rects.map((r) => r.yPct + r.hPct));
  return {
    xPct: minX,
    yPct: minY,
    wPct: Math.max(0, maxX - minX),
    hPct: Math.max(0, maxY - minY),
  };
}

function rectIntersectionArea(a: PdfNormalizedRect, b: PdfNormalizedRect): number {
  const x0 = Math.max(a.xPct, b.xPct);
  const y0 = Math.max(a.yPct, b.yPct);
  const x1 = Math.min(a.xPct + a.wPct, b.xPct + b.wPct);
  const y1 = Math.min(a.yPct + a.hPct, b.yPct + b.hPct);
  if (x1 <= x0 || y1 <= y0) return 0;
  return (x1 - x0) * (y1 - y0);
}

export function doRectListsOverlap(
  aList: PdfNormalizedRect[],
  bList: PdfNormalizedRect[],
  threshold = 0.22
): boolean {
  for (const a of aList) {
    const areaA = Math.max(0.01, a.wPct * a.hPct);
    for (const b of bList) {
      const areaB = Math.max(0.01, b.wPct * b.hPct);
      const inter = rectIntersectionArea(a, b);
      if (inter <= 0) continue;
      const ratio = inter / Math.min(areaA, areaB);
      if (ratio >= threshold) return true;
    }
  }
  return false;
}

/**
 * Adds a mark annotation, OR if an overlapping mark of the same type already
 * exists on the same page, remodulates that existing mark's bounds & color
 * instead of stacking a duplicate mark.
 */
export function upsertOrRemodulateMark(
  annotations: PdfAnnotation[],
  payload: {
    idPrefix?: string;
    pageNumber: number;
    markType: MarkType;
    color: string;
    rects: PdfNormalizedRect[];
  }
): {
  nextAnnotations: PdfAnnotation[];
  remodulated: boolean;
  targetId: string;
} {
  const mergedIncoming = mergeNormalizedRects(payload.rects, payload.markType);
  if (mergedIncoming.length === 0) {
    return { nextAnnotations: annotations, remodulated: false, targetId: "" };
  }

  const existingMatch = annotations.find(
    (ann): ann is PdfMarkAnnotation =>
      ann.kind === "mark" &&
      ann.pageNumber === payload.pageNumber &&
      ann.markType === payload.markType &&
      doRectListsOverlap(ann.rects, mergedIncoming, 0.22)
  );

  if (existingMatch) {
    const remodulatedRects = mergeNormalizedRects(
      mergedIncoming,
      payload.markType
    );
    return {
      remodulated: true,
      targetId: existingMatch.id,
      nextAnnotations: annotations.map((ann) =>
        ann.id === existingMatch.id && ann.kind === "mark"
          ? {
              ...ann,
              color: payload.color,
              rects: remodulatedRects,
              createdAt: Date.now(),
            }
          : ann
      ),
    };
  }

  const prefix = payload.idPrefix ?? "pdf-mark";
  const newId = `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  return {
    remodulated: false,
    targetId: newId,
    nextAnnotations: [
      ...annotations,
      {
        id: newId,
        kind: "mark",
        pageNumber: payload.pageNumber,
        markType: payload.markType,
        color: payload.color,
        rects: mergedIncoming,
        createdAt: Date.now(),
      },
    ],
  };
}

function seededRand(seedInput: string): () => number {
  let seed = 17;
  for (let i = 0; i < seedInput.length; i += 1) {
    seed = (seed * 31 + seedInput.charCodeAt(i)) % 1_000_003;
  }
  return () => {
    seed += 1;
    const x = Math.sin(seed * 12.9898 + 78.233) * 43_758.5453;
    return x - Math.floor(x);
  };
}

/**
 * Deterministic hand-drawn SVG path data in a 0..100 x 0..100 coordinate box,
 * designed to render crisply with `vectorEffect="non-scaling-stroke"`.
 */
export function buildHandDrawnPdfStrokePath(
  markType: MarkType,
  seedId: string
): string {
  const rand = seededRand(seedId);

  if (markType === "highlight") {
    const tilt = (rand() - 0.5) * 1.2;
    const topL = 0.5 + rand() * 0.8;
    const topR = 99.5 - rand() * 0.6;
    const botL = Math.max(0, topL - 0.6);
    const botR = Math.min(100, topR - 0.5);
    const yTop = 4 + rand() * 1.5;
    const yBot = 96 - rand() * 1.5;
    return `M${topL.toFixed(1)} ${(yTop + tilt).toFixed(1)} Q50 ${(
      yTop -
      0.6 +
      (rand() - 0.5) * 0.8
    ).toFixed(1)} ${topR.toFixed(1)} ${(yTop - tilt).toFixed(
      1
    )} L${botR.toFixed(1)} ${(yBot - tilt).toFixed(1)} Q50 ${(
      yBot +
      0.6 +
      (rand() - 0.5) * 0.8
    ).toFixed(1)} ${botL.toFixed(1)} ${(yBot + tilt).toFixed(1)} Z`;
  }

  if (markType === "underline") {
    const y0 = 95 + (rand() - 0.5) * 1.4;
    const yMid = 96 + (rand() - 0.5) * 1.2;
    const y1 = 94.8 + (rand() - 0.5) * 1.4;
    return `M0 ${y0.toFixed(1)} Q50 ${yMid.toFixed(1)} 100 ${y1.toFixed(1)}`;
  }

  if (markType === "strike") {
    const y0 = 51 + (rand() - 0.5) * 1.8;
    const yMid = 51.5 + (rand() - 0.5) * 1.5;
    const y1 = 50.5 + (rand() - 0.5) * 1.8;
    return `M0 ${y0.toFixed(1)} Q50 ${yMid.toFixed(1)} 100 ${y1.toFixed(1)}`;
  }

  if (markType === "box") {
    const j = () => (rand() - 0.5) * 0.9;
    const xL = 1;
    const xR = 99;
    const yT = 2;
    const yB = 98;
    return [
      `M${xL.toFixed(1)} ${yT.toFixed(1)}`,
      `Q50 ${(yT + j()).toFixed(1)} ${xR.toFixed(1)} ${(yT + j() * 0.4).toFixed(1)}`,
      `Q${(xR + j() * 0.3).toFixed(1)} 50 ${xR.toFixed(1)} ${yB.toFixed(1)}`,
      `Q50 ${(yB + j()).toFixed(1)} ${xL.toFixed(1)} ${yB.toFixed(1)}`,
      `Q${(xL + j() * 0.3).toFixed(1)} 50 ${xL.toFixed(1)} ${yT.toFixed(1)}`,
      `Z`,
    ].join(" ");
  }

  // Circle: clean tight ellipse hugging the selected text
  const cx = 50;
  const cy = 50;
  const rx = 49.2;
  const ry = 48.5;
  const start = -Math.PI * (0.62 + rand() * 0.06);
  const sweep = Math.PI * 2 + 0.22;
  const steps = 44;
  const pts: string[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const a = start + sweep * t;
    const wobble = 0.99 + 0.02 * t + Math.sin(t * 7) * 0.008;
    const x = cx + Math.cos(a) * rx * wobble;
    const y = cy + Math.sin(a) * ry * wobble;
    pts.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return pts.join(" ");
}
