"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Check,
  ClipboardCheck,
  FileCode2,
  FileImage,
  FileText,
  FolderOpen,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import { type CourseFile, type SubjectChapter, type SubjectsTrashItem } from "./SubjectsManager";

export interface TrashVortexWorkspaceProps {
  items: SubjectsTrashItem[];
  isLight: boolean;
  themeHex: string;
  onRestoreOne: (item: SubjectsTrashItem) => void;
  onRestoreMany: (ids: string[]) => void;
  onPermanentDeleteMany: (ids: string[]) => void;
  onBackToSubjects: () => void;
}

type Point = [number, number];

interface SwirlTarget {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  hue: [string, string];
  rgb: [number, number, number];
  startSec: number;
  durSec: number;
  canvas: HTMLCanvasElement;
}

const cl = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const seg = (t: number, a: number, b: number) => cl((t - a) / Math.max(0.0001, b - a));
const eio = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/, "");
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return [242, 84, 45];
  return [r, g, b];
}

function getTrashItemHue(item: SubjectsTrashItem): [string, string] {
  if (item.kind === "chapter") return ["#7a5ae0", "#5438b0"];
  if (item.targetKind === "exercise") return ["#f2542d", "#c23e1c"];
  const file = item.data as CourseFile;
  const ext = (file.fileExtension || file.name.split(".").pop() || "").toLowerCase();
  if (file.dataUrl?.startsWith("data:image/") || ["png", "jpg", "jpeg", "webp"].includes(ext)) {
    return ["#1e8a4c", "#14693a"];
  }
  if (ext === "pdf") return ["#e11d48", "#be123c"];
  return ["#3f6be0", "#2b4aa8"];
}

function getTrashItemLabel(item: SubjectsTrashItem): string {
  if (item.kind === "chapter") {
    return (item.data as SubjectChapter).title || "Chapitre sans titre";
  }
  return (item.data as CourseFile).name || "Document";
}

function getTrashItemPreviewExcerpt(item: SubjectsTrashItem): {
  badge: string;
  headline: string;
  lines: string[];
  meta: string;
  isImage: boolean;
  imageSrc?: string;
} {
  if (item.kind === "chapter") {
    const chap = item.data as SubjectChapter;
    const totalFiles = chap.files.length;
    const totalEx = chap.exercises?.length ?? 0;
    const sampleNames = [...chap.files, ...(chap.exercises ?? [])]
      .slice(0, 3)
      .map((f) => f.name);
    return {
      badge: `Ch. ${chap.number}`,
      headline: `${totalFiles} cours · ${totalEx} exo${totalEx > 1 ? "s" : ""}`,
      lines:
        sampleNames.length > 0
          ? sampleNames
          : ["Chapitre prêt à être restauré dans son dossier."],
      meta: item.subjectName,
      isImage: false,
    };
  }

  const file = item.data as CourseFile;
  const isImage = Boolean(file.dataUrl?.startsWith("data:image/"));
  const rawExt = (
    file.fileExtension ||
    file.fileName?.split(".").pop() ||
    (item.targetKind === "exercise" ? "EXO" : "DOC")
  )
    .toUpperCase()
    .slice(0, 6);
  const summaryClean = (file.summary || "").replace(/\s+/g, " ").trim();

  return {
    badge: rawExt,
    headline: file.fileName || file.name,
    lines: [
      summaryClean ||
        `${item.targetKind === "exercise" ? "Fiche d'exercice" : "Support de cours"} · ${file.size || "Archive locale"}`,
    ],
    meta: `${item.subjectName}${item.chapterTitle ? ` · ${item.chapterTitle}` : ""}`,
    isImage,
    imageSrc: isImage ? file.dataUrl : undefined,
  };
}

function roundRectPath(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}

/** Paint a square trash card into an offscreen high-DPI canvas for the Vortex swirl */
function renderCardSnapshotCanvas(
  item: SubjectsTrashItem,
  w: number,
  h: number,
  dpr: number,
  isLight: boolean
): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = Math.max(1, Math.round(w * dpr));
  cv.height = Math.max(1, Math.round(h * dpr));
  const c = cv.getContext("2d");
  if (!c) return cv;
  c.scale(dpr, dpr);

  const [h1, h2] = getTrashItemHue(item);
  const label = getTrashItemLabel(item);
  const preview = getTrashItemPreviewExcerpt(item);
  const radius = 20;

  roundRectPath(c, 0, 0, w, h, radius);
  c.save();
  c.clip();

  // Paper / dark card base + subtle lower tint + 2px bottom edge (Dots aesthetic)
  c.fillStyle = isLight ? "#ffffff" : "#181920";
  c.fillRect(0, 0, w, h);

  const grad = c.createLinearGradient(0, h * 0.4, 0, h);
  grad.addColorStop(0, `${h1}00`);
  grad.addColorStop(1, isLight ? `${h1}24` : `${h1}30`);
  c.fillStyle = grad;
  c.fillRect(0, 0, w, h);

  c.fillStyle = `${h2}66`;
  c.fillRect(0, h - 2.5, w, 2.5);
  c.restore();

  roundRectPath(c, 0.5, 0.5, w - 1, h - 1, radius);
  c.strokeStyle = isLight ? "rgba(17,17,17,0.12)" : "rgba(255,255,255,0.14)";
  c.lineWidth = 1;
  c.stroke();

  // Top badge
  c.font = "600 10px sans-serif";
  c.fillStyle = h1;
  c.fillText(
    item.kind === "chapter"
      ? "CHAPITRE"
      : item.targetKind === "exercise"
        ? "EXERCICE"
        : "COURS",
    16,
    24
  );

  // Large central icon tile inside miniature preview frame
  const boxX = 16;
  const boxY = 38;
  const boxW = w - 32;
  const boxH = Math.max(60, h * 0.44);
  roundRectPath(c, boxX, boxY, boxW, boxH, 12);
  c.fillStyle = isLight ? "rgba(17,17,17,0.035)" : "rgba(255,255,255,0.05)";
  c.fill();

  const tileSize = Math.min(44, Math.max(32, Math.round(boxH * 0.46)));
  roundRectPath(c, boxX + 12, boxY + 12, tileSize, tileSize, 11);
  c.fillStyle = h1;
  c.fill();

  // Minimal white glyph inside tile
  c.strokeStyle = "#ffffff";
  c.lineWidth = 2;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.save();
  const iconPad = (tileSize - 20) / 2;
  c.translate(boxX + 12 + iconPad, boxY + 12 + iconPad);
  c.scale(20 / 24, 20 / 24);
  const pathStr =
    item.kind === "chapter"
      ? "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"
      : "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h5";
  c.stroke(new Path2D(pathStr));
  c.restore();

  // Preview lines
  c.font = "500 11px sans-serif";
  c.fillStyle = isLight ? "#4a4a50" : "rgba(255,255,255,0.72)";
  const lineText = (preview.lines[0] || label).slice(0, 46);
  c.fillText(lineText, boxX + 12, boxY + 12 + tileSize + 20, boxW - 24);

  // Title
  c.font = "600 13px sans-serif";
  c.fillStyle = isLight ? "#111111" : "#f4f4f6";
  c.fillText(label.slice(0, 28), 16, h - 38, w - 32);

  c.font = "500 11px sans-serif";
  c.fillStyle = isLight ? "#6a6a70" : "rgba(255,255,255,0.52)";
  c.fillText(preview.meta.slice(0, 32), 16, h - 20, w - 32);

  return cv;
}

/** Draw card broken into tiles spiralling around the Vortex Core V */
function drawSwirlTiles(
  ctx: CanvasRenderingContext2D,
  img: HTMLCanvasElement,
  x: number,
  y: number,
  w: number,
  h: number,
  dpr: number,
  p: number,
  V: Point
) {
  const nx = 26;
  const ny = 26;
  const tw = w / nx;
  const th = h / ny;

  let rmax = 0;
  for (let a = 0; a < 4; a++) {
    const px = x + (a & 1) * w;
    const py = y + (a >> 1) * h;
    rmax = Math.max(rmax, Math.hypot(px - V[0], py - V[1]));
  }
  const rmin = Math.max(
    0,
    Math.min(Math.abs(y + h - V[1]), Math.hypot(x + w / 2 - V[0], y + h - V[1]))
  );

  for (let gy = 0; gy < ny; gy++) {
    for (let gx = 0; gx < nx; gx++) {
      const cx0 = x + (gx + 0.5) * tw;
      const cy0 = y + (gy + 0.5) * th;
      const dx = cx0 - V[0];
      const dy = cy0 - V[1];
      const r0 = Math.hypot(dx, dy);
      const a0 = Math.atan2(dy, dx);
      const near = cl((r0 - rmin) / Math.max(1, rmax - rmin));
      const q = cl(p * 1.75 - near * 0.75);
      const e = q * q * (1.6 - 0.6 * q);
      if (e >= 0.995) continue;

      const r = r0 * (1 - e);
      const twist = e * (2.4 + 2.2 * (1 - near));
      const a = a0 - twist;
      const sc = Math.pow(1 - e, 0.75) * (1.06 + 0.5 * Math.min(1, e * 4));

      ctx.save();
      ctx.globalAlpha = cl(r / 14) * (1 - e * e * 0.5);
      ctx.translate(V[0] + Math.cos(a) * r, V[1] + Math.sin(a) * r);
      ctx.rotate(-twist);
      ctx.scale(sc, sc);
      ctx.drawImage(
        img,
        gx * tw * dpr,
        gy * th * dpr,
        tw * dpr,
        th * dpr,
        -tw / 2,
        -th / 2,
        tw + 0.5,
        th + 0.5
      );
      ctx.restore();
    }
  }
}

function drawVortexSparks(
  ctx: CanvasRenderingContext2D,
  rgb: [number, number, number],
  p: number,
  V: Point
) {
  if (p <= 0 || p >= 1) return;
  ctx.save();
  for (let k = 0; k < 34; k++) {
    const s = (p * 1.6 + k * 0.061) % 1;
    const fade = Math.sin(Math.PI * cl(p * 1.3));
    const r0 = 56 + ((k * 37) % 135);
    const a0 = k * 2.39;
    const r = r0 * Math.pow(1 - s, 1.6);
    const a = a0 - s * 5.5;
    ctx.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${(0.92 * fade * (1 - s)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(V[0] + Math.cos(a) * r, V[1] + Math.sin(a) * r * 0.8, 1.9 * (1 - s) + 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawVortexCore(
  ctx: CanvasRenderingContext2D,
  V: Point,
  size: number,
  cols: [number, number, number][],
  t: number,
  strength: number,
  isLight: boolean
) {
  if (size < 0.5) return;
  ctx.save();
  for (let k = 0; k < 70; k++) {
    const rr0 = size * (1.05 + (((k * 53) % 100) / 100) * 1.65);
    const sp = 3.2 / (rr0 / size);
    const a = k * 1.7 + t * sp;
    const col = cols.length ? cols[k % cols.length] : isLight ? [17, 17, 17] : [245, 245, 248];
    ctx.strokeStyle = `rgba(${col[0]},${col[1]},${col[2]},${(0.66 * strength * (1.4 - rr0 / size / 2)).toFixed(3)})`;
    ctx.lineWidth = 0.9 + (k % 3) * 0.5;
    ctx.beginPath();
    ctx.ellipse(V[0], V[1], rr0, rr0 * 0.82, -0.3, a, a + 0.55 + (k % 5) * 0.12);
    ctx.stroke();
  }
  ctx.restore();

  const coreFill = isLight ? "#111111" : "#090a0f";
  const core = ctx.createRadialGradient(V[0], V[1], 0, V[0], V[1], size * 1.12);
  core.addColorStop(0, coreFill);
  core.addColorStop(0.82, coreFill);
  core.addColorStop(1, "rgba(17,17,17,0)");
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(V[0], V[1], size * 1.12, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = isLight
    ? `rgba(17,17,17,${(0.9 * strength).toFixed(3)})`
    : `rgba(255,255,255,${(0.75 * strength).toFixed(3)})`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(V[0], V[1], size * 1.2, size * 1.0, -0.3, 0, Math.PI * 2);
  ctx.stroke();
}

function renderCardIcon(item: SubjectsTrashItem) {
  if (item.kind === "chapter") {
    return <FolderOpen className="size-6 text-white" />;
  }
  if (item.targetKind === "exercise") {
    return <ClipboardCheck className="size-6 text-white" />;
  }
  const file = item.data as CourseFile;
  const ext = (file.fileExtension || file.name.split(".").pop() || "").toLowerCase();
  if (file.dataUrl?.startsWith("data:image/") || ["png", "jpg", "jpeg", "webp"].includes(ext)) {
    return <FileImage className="size-6 text-white" />;
  }
  if (["py", "ts", "tsx", "js", "html", "css", "json"].includes(ext)) {
    return <FileCode2 className="size-6 text-white" />;
  }
  if (ext === "pdf") {
    return <BookOpen className="size-6 text-white" />;
  }
  return <FileText className="size-6 text-white" />;
}

export function TrashVortexWorkspace({
  items,
  isLight,
  themeHex,
  onRestoreOne,
  onRestoreMany,
  onPermanentDeleteMany,
  onBackToSubjects,
}: TrashVortexWorkspaceProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement>(null);
  const fxCanvasRef = useRef<HTMLCanvasElement>(null);
  const vortexPillRef = useRef<HTMLButtonElement>(null);
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [eatingIds, setEatingIds] = useState<Set<string>>(() => new Set());
  const [emptyConfirmOpen, setEmptyConfirmOpen] = useState(false);
  const [vortexHint, setVortexHint] = useState(false);
  const [pillVisual, setPillVisual] = useState<{ scale: number; opacity: number }>({
    scale: 1,
    opacity: 1,
  });

  const isAnimating = eatingIds.size > 0;
  const activeItems = useMemo(
    () => items.filter((item) => !eatingIds.has(item.id)),
    [items, eatingIds]
  );

  useEffect(() => {
    const valid = new Set(items.map((i) => i.id));
    setSelectedIds((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (valid.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [items]);

  const registerCardRef = useCallback((id: string, el: HTMLDivElement | null) => {
    if (el) cardRefs.current.set(id, el);
    else cardRefs.current.delete(id);
  }, []);

  // Draw subtle Dots wallpaper grid behind the trash stage
  useEffect(() => {
    const stage = stageRef.current;
    const bgCanvas = bgCanvasRef.current;
    if (!stage || !bgCanvas) return;

    const paintDots = () => {
      const rect = stage.getBoundingClientRect();
      const w = Math.max(1, Math.floor(rect.width));
      const h = Math.max(1, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      bgCanvas.width = w * dpr;
      bgCanvas.height = h * dpr;
      const ctx = bgCanvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const topRgb =
        items.length > 0
          ? hexToRgbTuple(getTrashItemHue(items[0])[0])
          : hexToRgbTuple(themeHex);
      const step = 16;
      for (let y = 8; y < h; y += step) {
        const f = cl(1 - y / 280);
        if (f > 0) {
          ctx.fillStyle = `rgba(${topRgb[0]},${topRgb[1]},${topRgb[2]},${(
            (isLight ? 0.14 : 0.16) +
            0.34 * f
          ).toFixed(3)})`;
        } else {
          ctx.fillStyle = isLight ? "rgba(17,17,17,0.085)" : "rgba(255,255,255,0.07)";
        }
        ctx.beginPath();
        for (let x = 8; x < w; x += step) {
          ctx.moveTo(x + 1.25, y);
          ctx.arc(x, y, 1.25, 0, Math.PI * 2);
        }
        ctx.fill();
      }
    };

    paintDots();
    const ro = new ResizeObserver(paintDots);
    ro.observe(stage);
    return () => ro.disconnect();
  }, [items, isLight, themeHex]);

  const animRafRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (animRafRef.current) cancelAnimationFrame(animRafRef.current);
    };
  }, []);

  const triggerVortexDelete = useCallback(
    (targetIds: string[]) => {
      if (targetIds.length === 0 || isAnimating) return;

      const stage = stageRef.current;
      const fxCanvas = fxCanvasRef.current;
      const pill = vortexPillRef.current;
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      if (!stage || !fxCanvas || !pill || reducedMotion) {
        onPermanentDeleteMany(targetIds);
        return;
      }

      const stageRect = stage.getBoundingClientRect();
      const pillRect = pill.getBoundingClientRect();
      const V: Point = [
        pillRect.left - stageRect.left + pillRect.width / 2,
        pillRect.top - stageRect.top + pillRect.height / 2,
      ];

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const sw = Math.max(1, Math.round(stageRect.width));
      const sh = Math.max(1, Math.round(stageRect.height));
      fxCanvas.width = sw * dpr;
      fxCanvas.height = sh * dpr;

      const targetItems = targetIds
        .map((id) => items.find((it) => it.id === id))
        .filter((it): it is SubjectsTrashItem => Boolean(it));

      const stagger = targetItems.length > 6 ? 0.14 : targetItems.length > 1 ? 0.22 : 0;
      const durPerCard = 0.78;
      const openDur = 0.18;

      const targets: SwirlTarget[] = [];
      targetItems.forEach((item, idx) => {
        const cardEl = cardRefs.current.get(item.id);
        if (!cardEl) return;
        const r = cardEl.getBoundingClientRect();
        const w = Math.max(40, r.width);
        const h = Math.max(40, r.height);
        const hue = getTrashItemHue(item);
        targets.push({
          id: item.id,
          x: r.left - stageRect.left,
          y: r.top - stageRect.top,
          w,
          h,
          hue,
          rgb: hexToRgbTuple(hue[0]),
          startSec: openDur + idx * stagger,
          durSec: durPerCard,
          canvas: renderCardSnapshotCanvas(item, w, h, dpr, isLight),
        });
      });

      if (targets.length === 0) {
        onPermanentDeleteMany(targetIds);
        return;
      }

      const lastEatEnd = Math.max(...targets.map((t) => t.startSec + t.durSec));
      const closeDur = 0.26;
      const totalDur = lastEatEnd + closeDur;

      setEatingIds(new Set(targetIds));
      const tStart = performance.now();

      const frame = (now: number) => {
        const elapsed = (now - tStart) / 1000;
        const ctx = fxCanvas.getContext("2d");
        if (!ctx) return;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, sw, sh);

        const open =
          eio(seg(elapsed, 0, openDur)) *
          (1 - eio(seg(elapsed, lastEatEnd, totalDur)));

        setPillVisual({
          scale: Math.max(0.14, 1 - open * 0.86),
          opacity: Math.max(0, 1 - open),
        });

        const eatenColors: [number, number, number][] = [];
        let swallowing = false;

        for (const tg of targets) {
          const p = seg(elapsed, tg.startSec, tg.startSec + tg.durSec);
          if (p > 0.4) eatenColors.push(tg.rgb);
          if (p > 0 && p < 1) swallowing = true;

          if (p >= 1) continue;
          if (p <= 0) {
            const pre = eio(seg(elapsed, Math.max(0, tg.startSec - 0.16), tg.startSec));
            ctx.save();
            ctx.translate(tg.x + tg.w / 2, tg.y + tg.h / 2 + pre * 6);
            ctx.scale(1 - pre * 0.03, 1 - pre * 0.03);
            ctx.drawImage(tg.canvas, -tg.w / 2, -tg.h / 2, tg.w, tg.h);
            ctx.restore();
          } else {
            drawSwirlTiles(ctx, tg.canvas, tg.x, tg.y, tg.w, tg.h, dpr, p, V);
          }
        }

        for (const tg of targets) {
          const p = seg(elapsed, tg.startSec, tg.startSec + tg.durSec);
          drawVortexSparks(ctx, tg.rgb, p, V);
        }

        const coreSize = open * (13 + eatenColors.length * 2.4 + (swallowing ? 4 : 0));
        drawVortexCore(ctx, V, coreSize, eatenColors, elapsed, open, isLight);

        if (elapsed < totalDur) {
          animRafRef.current = requestAnimationFrame(frame);
        } else {
          ctx.clearRect(0, 0, sw, sh);
          setPillVisual({ scale: 1, opacity: 1 });
          setEatingIds(new Set());
          setSelectedIds((prev) => {
            const next = new Set(prev);
            targetIds.forEach((id) => next.delete(id));
            return next;
          });
          onPermanentDeleteMany(targetIds);
        }
      };

      animRafRef.current = requestAnimationFrame(frame);
    },
    [isAnimating, items, isLight, onPermanentDeleteMany]
  );

  const toggleSelect = (id: string) => {
    if (isAnimating) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allSelected = activeItems.length > 0 && selectedIds.size === activeItems.length;

  const handleToggleSelectAll = () => {
    if (isAnimating) return;
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(activeItems.map((i) => i.id)));
    }
  };

  const handleRestoreSelected = () => {
    if (selectedIds.size === 0 || isAnimating) return;
    const ids = [...selectedIds];
    onRestoreMany(ids);
    setSelectedIds(new Set());
  };

  const handleDeleteSelected = () => {
    if (selectedIds.size === 0 || isAnimating) return;
    triggerVortexDelete([...selectedIds]);
  };

  const handleVortexSingleClick = () => {
    if (items.length === 0 || isAnimating) return;
    setVortexHint(true);
    window.setTimeout(() => setVortexHint(false), 1800);
  };

  const handleVortexDoubleClick = () => {
    if (items.length === 0 || isAnimating) return;
    setVortexHint(false);
    setEmptyConfirmOpen(true);
  };

  const handleConfirmEmptyAll = () => {
    setEmptyConfirmOpen(false);
    const allIds = items.map((i) => i.id);
    triggerVortexDelete(allIds);
  };

  const mutedTextCls = isLight ? "text-slate-600" : "text-white/65";
  const faintTextCls = isLight ? "text-slate-500" : "text-white/45";

  return (
    <div
      ref={stageRef}
      className="relative flex min-h-full flex-col justify-between overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface)]/55 p-5 sm:p-6"
    >
      {/* Dots Wallpaper Background */}
      <canvas
        ref={bgCanvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      {/* Vortex Swirl & Sparks Canvas Overlay */}
      <canvas
        ref={fxCanvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-30 h-full w-full"
      />

      <div className="relative z-10 space-y-5">
        {/* Top Bar (WITHOUT "Vider la corbeille" — replaced by Bottom Vortex) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold text-[var(--foreground)]">
              Éléments supprimés ({items.length})
            </h2>
            <p className={`mt-0.5 text-xs ${mutedTextCls}`}>
              Les chapitres et documents restent récupérables pendant 30 jours avant suppression définitive.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeItems.length > 0 && (
              <button
                type="button"
                onClick={handleToggleSelectAll}
                disabled={isAnimating}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)] transition-colors hover:border-[var(--border-strong)] disabled:opacity-50"
              >
                <span
                  className={`inline-flex size-3.5 items-center justify-center rounded-[4px] border ${
                    allSelected
                      ? "border-transparent bg-[var(--foreground)] text-[var(--surface)]"
                      : "border-[var(--border-strong)]"
                  }`}
                >
                  {allSelected && <Check className="size-2.5" />}
                </span>
                <span>{allSelected ? "Tout désélectionner" : "Tout sélectionner"}</span>
              </button>
            )}

            {selectedIds.size > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleRestoreSelected}
                  disabled={isAnimating}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/12 px-3 py-1.5 text-xs font-semibold text-emerald-600 transition-colors hover:bg-emerald-500/20 disabled:opacity-50 dark:text-emerald-400"
                >
                  <RotateCcw className="size-3.5" />
                  <span>Restaurer ({selectedIds.size})</span>
                </button>
                <button
                  type="button"
                  onClick={handleDeleteSelected}
                  disabled={isAnimating}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/12 px-3 py-1.5 text-xs font-semibold text-rose-500 transition-colors hover:bg-rose-500/22 disabled:opacity-50"
                >
                  <Trash2 className="size-3.5" />
                  <span>Supprimer ({selectedIds.size})</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onBackToSubjects}
              className="cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)] hover:border-[var(--border-strong)]"
            >
              Retour aux matières
            </button>
          </div>
        </div>

        {/* Empty State or 4-per-row Square Cards Grid */}
        {items.length === 0 ? (
          <div className="flex min-h-[300px] flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)]/75 p-8 text-center backdrop-blur-xs">
            <div className="mb-3 grid size-14 place-items-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]">
              <Trash2 className={`size-6 ${faintTextCls}`} />
            </div>
            <p className="text-sm font-semibold text-[var(--foreground)]">
              La corbeille est vide
            </p>
            <p className={`mt-1 max-w-sm text-xs ${mutedTextCls}`}>
              Les cours, exercices et chapitres supprimés apparaîtront ici avec un aperçu de leur contenu pendant 30 jours.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {items.map((item) => {
              const isSelected = selectedIds.has(item.id);
              const isBeingEaten = eatingIds.has(item.id);
              const [h1, h2] = getTrashItemHue(item);
              const label = getTrashItemLabel(item);
              const preview = getTrashItemPreviewExcerpt(item);
              const daysElapsed = Math.floor((Date.now() - item.deletedAt) / 86_400_000);
              const daysLeft = Math.max(1, 30 - daysElapsed);

              return (
                <div
                  key={item.id}
                  ref={(el) => registerCardRef(item.id, el)}
                  style={{
                    opacity: isBeingEaten ? 0 : 1,
                    pointerEvents: isBeingEaten ? "none" : "auto",
                    background: isLight
                      ? `linear-gradient(180deg, #ffffff 42%, ${h1}1a 100%)`
                      : `linear-gradient(180deg, #17181f 42%, ${h1}26 100%)`,
                    borderBottom: `2.5px solid ${h2}88`,
                  }}
                  className={`group relative flex aspect-square flex-col justify-between overflow-hidden rounded-[20px] border p-3.5 shadow-xs transition-all duration-200 ${
                    isSelected
                      ? "border-[var(--foreground)] ring-2 ring-[var(--foreground)]/20"
                      : "border-[var(--border-subtle)] hover:border-[var(--border-strong)] hover:shadow-md"
                  }`}
                >
                  {/* Clickable Card Body & In-Card Content Preview (Sibling to Footer Action Buttons) */}
                  <button
                    type="button"
                    onClick={() => toggleSelect(item.id)}
                    aria-pressed={isSelected}
                    aria-label={`${isSelected ? "Désélectionner" : "Sélectionner"} ${label}`}
                    className="flex min-h-0 flex-1 cursor-pointer flex-col justify-between gap-2 text-left focus:outline-none"
                  >
                    {/* Card Top Metadata Row */}
                    <div className="flex w-full items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`inline-flex size-5 shrink-0 items-center justify-center rounded-[7px] border transition-colors ${
                            isSelected
                              ? "border-transparent text-white"
                              : isLight
                                ? "border-black/15 bg-white/80 text-transparent group-hover:border-black/30"
                                : "border-white/20 bg-black/30 text-transparent group-hover:border-white/40"
                          }`}
                          style={isSelected ? { backgroundColor: h1 } : undefined}
                        >
                          <Check className="size-3" />
                        </span>
                        <span
                          className="rounded-md px-1.5 py-0.5 font-mono text-[9.5px] font-bold tracking-wider uppercase"
                          style={{
                            backgroundColor: `${h1}1c`,
                            color: h1,
                          }}
                        >
                          {item.kind === "chapter"
                            ? "Chapitre"
                            : item.targetKind === "exercise"
                              ? "Exercice"
                              : "Cours"}
                        </span>
                      </div>
                      <span className="font-mono text-[10px] font-semibold text-amber-500 tabular-nums">
                        {daysLeft} j
                      </span>
                    </div>

                    {/* Large Icon + Immediate In-Card Content Preview */}
                    <div
                      className={`relative flex min-h-0 w-full flex-1 flex-col justify-between overflow-hidden rounded-xl border p-2.5 ${
                        isLight
                          ? "border-black/[0.06] bg-white/80"
                          : "border-white/[0.07] bg-black/25"
                      }`}
                    >
                      {preview.isImage && preview.imageSrc ? (
                        <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-lg">
                          <img
                            src={preview.imageSrc}
                            alt={label}
                            className="h-full w-full object-cover"
                          />
                          <div
                            className="absolute top-1.5 left-1.5 grid size-8 place-items-center rounded-lg shadow-sm"
                            style={{ backgroundColor: h1 }}
                          >
                            {renderCardIcon(item)}
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-start justify-between gap-2">
                            <div
                              className="grid size-11 shrink-0 place-items-center rounded-xl shadow-xs"
                              style={{ backgroundColor: h1 }}
                            >
                              {renderCardIcon(item)}
                            </div>
                            <span
                              className={`rounded-md px-1.5 py-0.5 font-mono text-[9.5px] font-semibold ${
                                isLight
                                  ? "bg-black/[0.05] text-slate-600"
                                  : "bg-white/[0.08] text-white/75"
                              }`}
                            >
                              {preview.badge}
                            </span>
                          </div>

                          <div className="mt-1.5 space-y-0.5 overflow-hidden">
                            {item.kind === "chapter" ? (
                              <>
                                <div className="text-[10.5px] font-semibold text-[var(--foreground)]">
                                  {preview.headline}
                                </div>
                                {preview.lines.slice(0, 2).map((line, idx) => (
                                  <div
                                    key={idx}
                                    className={`truncate text-[10.5px] ${mutedTextCls}`}
                                  >
                                    • {line}
                                  </div>
                                ))}
                              </>
                            ) : (
                              <p
                                className={`line-clamp-3 text-[10.5px] leading-snug ${mutedTextCls}`}
                              >
                                {preview.lines[0]}
                              </p>
                            )}
                          </div>
                        </>
                      )}
                    </div>

                    {/* Card Title & Subject Footer */}
                    <div className="w-full space-y-0.5">
                      <div className="truncate text-[13px] font-semibold text-[var(--foreground)]">
                        {label}
                      </div>
                      <div className={`truncate text-[10.5px] ${faintTextCls}`}>
                        {preview.meta}
                      </div>
                    </div>
                  </button>

                  {/* Card Actions (Sibling Buttons — Restore / Delete) */}
                  <div className="mt-2 grid grid-cols-2 gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => onRestoreOne(item)}
                      disabled={isAnimating}
                      className={`inline-flex cursor-pointer items-center justify-center gap-1 rounded-xl border py-1.5 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                        isLight
                          ? "border-black/10 bg-white/85 text-slate-800 hover:bg-white"
                          : "border-white/12 bg-white/[0.06] text-white/90 hover:bg-white/[0.12]"
                      }`}
                    >
                      <RotateCcw className="size-3" />
                      <span>Restaurer</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerVortexDelete([item.id])}
                      disabled={isAnimating}
                      className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-xl border border-rose-500/25 bg-rose-500/10 py-1.5 text-[11px] font-semibold text-rose-500 transition-colors hover:bg-rose-500/20 disabled:opacity-50"
                    >
                      <Trash2 className="size-3" />
                      <span>Supprimer</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Vortex Pill Control ("Double-cliquez pour vider la corbeille") */}
      <div className="sticky bottom-2 z-20 mt-8 flex flex-col items-center gap-2 pt-2 pointer-events-none">
        {vortexHint && items.length > 0 && (
          <div
            className={`rounded-full border px-3 py-1 text-[11px] font-medium shadow-sm ${
              isLight
                ? "border-black/10 bg-white text-slate-700"
                : "border-white/15 bg-[#1c1d24] text-white/85"
            }`}
          >
            Double-cliquez sur le vortex pour vider la corbeille
          </div>
        )}

        <button
          ref={vortexPillRef}
          type="button"
          onClick={handleVortexSingleClick}
          onDoubleClick={handleVortexDoubleClick}
          disabled={items.length === 0 || isAnimating}
          style={{
            transform: `scale(${pillVisual.scale})`,
            opacity: items.length === 0 ? 0.55 : pillVisual.opacity,
          }}
          className={`group/vortex pointer-events-auto relative inline-flex h-[52px] items-center justify-center gap-2.5 overflow-hidden rounded-full border px-6 text-[13.5px] font-semibold whitespace-nowrap transition-[transform,box-shadow,background-color,border-color] duration-200 ${
            items.length === 0
              ? isLight
                ? "cursor-default border-black/10 bg-white/80 text-slate-400"
                : "cursor-default border-white/10 bg-[#17181f]/80 text-white/40"
              : isLight
                ? "cursor-pointer border-black/20 bg-white text-[#111111] shadow-[0_10px_28px_rgba(20,20,30,0.12),0_1px_3px_rgba(20,20,30,0.06)] hover:border-black/60 hover:shadow-[0_12px_32px_rgba(20,20,30,0.18)] active:scale-[0.97]"
                : "cursor-pointer border-white/25 bg-[#14151b] text-white shadow-[0_12px_32px_rgba(0,0,0,0.45)] hover:border-white/60 active:scale-[0.97]"
          }`}
        >
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 transition-opacity duration-300 ${
              items.length === 0
                ? "opacity-0"
                : isLight
                  ? "bg-black/[0.04] opacity-0 group-hover/vortex:opacity-100"
                  : "bg-white/[0.06] opacity-0 group-hover/vortex:opacity-100"
            }`}
          />
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            className={`relative z-10 size-[18px] shrink-0 transition-transform duration-500 ${
              items.length > 0 ? "group-hover/vortex:rotate-[-90deg]" : ""
            }`}
            aria-hidden="true"
          >
            <path d="M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5M12 11a1 1 0 1 0 1 1" />
          </svg>
          <span className="relative z-10">
            {items.length === 0
              ? "Corbeille vide"
              : "Double-cliquez pour vider la corbeille"}
          </span>
        </button>
      </div>

      {/* Confirmation Dialog ("Êtes-vous sûr de vouloir vider la corbeille ?") */}
      {emptyConfirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="empty-trash-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-rose-500/12 text-rose-500">
                  <Trash2 className="size-5" />
                </div>
                <div>
                  <h3
                    id="empty-trash-confirm-title"
                    className="text-sm font-semibold text-[var(--foreground)]"
                  >
                    Êtes-vous sûr de vouloir vider la corbeille ?
                  </h3>
                  <p className={`mt-1 text-xs ${mutedTextCls}`}>
                    {items.length} élément{items.length > 1 ? "s" : ""} seront définitivement supprimés dans le vortex.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEmptyConfirmOpen(false)}
                aria-label="Fermer"
                className="cursor-pointer rounded-lg p-1 text-[var(--foreground-faint)] hover:text-[var(--foreground)]"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEmptyConfirmOpen(false)}
                className="cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--foreground)] hover:border-[var(--border-strong)]"
              >
                Non, annuler
              </button>
              <button
                type="button"
                onClick={handleConfirmEmptyAll}
                className="cursor-pointer rounded-xl bg-rose-500 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-rose-600"
              >
                Oui, vider la corbeille
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
export default TrashVortexWorkspace;
