"use client";

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Trash2 } from "lucide-react";
import type { WhiteboardDocument } from "../lib/whiteboard/whiteboard.models";
import { getSubjectColor } from "../lib/subjectColors";

export interface TableauCardSwatch {
  hex: string;
  deep: string;
  glowRgb: [number, number, number];
}

export function getSubjectSwatch(category: string): TableauCardSwatch {
  const key = category.toLowerCase();
  if (key.includes("chimie")) {
    return { hex: "#FF8A5C", deep: "#a33b16", glowRgb: [255, 138, 92] };
  }
  if (key.includes("physique") || key.includes("phys")) {
    return { hex: "#8A7CFF", deep: "#3626a0", glowRgb: [138, 124, 255] };
  }
  if (key.includes("math")) {
    return { hex: "#7CF5D2", deep: "#1f7f6c", glowRgb: [124, 245, 210] };
  }
  if (key.includes("svt") || key.includes("bio")) {
    return { hex: "#6EE7B7", deep: "#065f46", glowRgb: [110, 231, 183] };
  }
  if (key.includes("philo")) {
    return { hex: "#FBBF24", deep: "#854d0e", glowRgb: [251, 191, 36] };
  }
  if (
    key.includes("hist") ||
    key.includes("géo") ||
    key.includes("geo") ||
    key.includes("lettre") ||
    key.includes("fran") ||
    key.includes("litt")
  ) {
    return { hex: "#F472B6", deep: "#831843", glowRgb: [244, 114, 182] };
  }
  if (key.includes("lang") || key.includes("angl") || key.includes("espa")) {
    return { hex: "#38BDF8", deep: "#075985", glowRgb: [56, 189, 248] };
  }
  const token = getSubjectColor(category);
  const parts = token.rgb.split(",").map((n) => parseInt(n.trim(), 10));
  const glowRgb: [number, number, number] = [
    parts[0] || 124,
    parts[1] || 245,
    parts[2] || 210,
  ];
  return { hex: token.hex, deep: token.lightHex, glowRgb };
}

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const eio = (u: number) =>
  u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
const eout = (u: number) => 1 - Math.pow(1 - u, 3);
const ein = (u: number) => u * u * u;
const smooth = (u: number) => {
  const c = clamp(u);
  return c * c * c * (c * (c * 6 - 15) + 10);
};

const M = {
  FLY_START: 0.0,
  FLY_STAGGER: 0.036,
  FLY_TIME: 0.36,
  FLY_ARC: 46,
  FLY_SHRINK: 0.7,
  FLY_FADE_START: 0.7,
  FLY_FADE_TIME: 0.3,
  TRAIL_LAG: 0.08,
  TRAIL_OPACITY: 0.36,
  GULP_AT: 0.42,
  GULP_HALF: 0.2,
  GULP_BUMP: 0.11,
  CARD_DIP: 4,
  OPEN_START: 0.44,
  CLOSE_START: 1.48,
  FOLD_TIME: 0.36,
  ICON_OUT: 3,
  ICON_SHRINK: 0.3,
  DONE_IN: 0.3,
  DONE_RAMP: 0.38,
  CHECK_START: 0.64,
  CHECK_TIME: 0.32,
  SHINE_START: 0.46,
  SHINE_TIME: 0.72,
  BACK_START: 0.96,
  BACK_STAGGER: 0.028,
  BACK_TIME: 0.36,
  BACK_BLUR: 7,
  BACK_DROP: 7,
  COMMIT_AT: 1.05,
  TOTAL: 1.98,
} as const;

const TEXT_RGB: [number, number, number] = [238, 241, 240];
const flyColor = ([r, g, b]: [number, number, number], q: number) =>
  `rgb(${Math.round(lerp(TEXT_RGB[0], r, q))},${Math.round(
    lerp(TEXT_RGB[1], g, q)
  )},${Math.round(lerp(TEXT_RGB[2], b, q))})`;

const buttonFill = ([r, g, b]: [number, number, number], open: number) =>
  `linear-gradient(180deg,rgba(${r},${g},${b},${(0.06 + 0.2 * open).toFixed(
    3
  )}),rgba(${r},${g},${b},${(0.03 + 0.1 * open).toFixed(3)}))`;

const buttonShadow = (
  [r, g, b]: [number, number, number],
  open: number,
  gulp: number
) =>
  `inset 0 0 0 1px rgba(${
    open > 0.01
      ? `${r},${g},${b},${(0.14 + 0.52 * open).toFixed(3)}`
      : "255,255,255,.12"
  }),inset 0 1px 0 rgba(255,255,255,.12),0 0 ${Math.round(
    38 * open + 24 * gulp
  )}px -8px rgba(${r},${g},${b},${(0.55 * Math.max(open, gulp)).toFixed(3)})`;

const GRAIN_URL = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='200' height='200'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>")`;

const SCOPED_STYLE_ID = "copy-hex-tableau-card-styles-v2";
const SCOPED_CSS = `
.tgc-card {
  position: relative;
  width: 100%;
  aspect-ratio: 1 / 1.02;
  border-radius: 22px;
  background: linear-gradient(180deg, #141414, #0a0a0a);
  box-shadow:
    inset 0 0 0 1px rgba(255, 255, 255, 0.09),
    inset 0 1px 0 rgba(255, 255, 255, 0.12),
    0 20px 38px -22px rgba(0, 0, 0, 0.9);
  color: #eef1f0;
  font-family: "Geist", "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif;
  transition: box-shadow 220ms ease, transform 220ms ease;
  user-select: none;
  cursor: pointer;
}
.tgc-card:hover {
  box-shadow:
    inset 0 0 0 1px rgba(255, 255, 255, 0.14),
    inset 0 1px 0 rgba(255, 255, 255, 0.22),
    0 26px 46px -22px rgba(0, 0, 0, 0.92);
}
.tgc-swatch {
  position: absolute;
  left: 8px;
  right: 8px;
  top: 8px;
  height: 59%;
  border-radius: 16px;
  overflow: hidden;
  isolation: isolate;
}
.tgc-swatch-bg {
  position: absolute;
  inset: 0;
}
.tgc-shine {
  position: absolute;
  top: -22px;
  bottom: -22px;
  width: 82px;
  background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.36), transparent);
  transform: skewX(-18deg);
  mix-blend-mode: overlay;
  opacity: 0;
  pointer-events: none;
}
.tgc-grain {
  position: absolute;
  inset: 0;
  opacity: 0.18;
  mix-blend-mode: overlay;
  background-image: ${GRAIN_URL};
  pointer-events: none;
}
.tgc-sheen {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  box-shadow:
    inset 0 0 0 1px rgba(255, 255, 255, 0.16),
    inset 0 1px 0 rgba(255, 255, 255, 0.32);
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.16), transparent 38%),
    radial-gradient(80% 60% at 20% 0%, rgba(255, 255, 255, 0.18), transparent 60%);
  pointer-events: none;
}
.tgc-meta {
  position: absolute;
  left: 14px;
  right: 14px;
  top: calc(59% + 14px);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 10.5px;
  line-height: 14px;
  color: rgba(238, 241, 240, 0.58);
}
.tgc-time {
  font-family: "Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 9.5px;
  color: rgba(238, 241, 240, 0.44);
  white-space: nowrap;
}
.tgc-title-row {
  position: absolute;
  left: 14px;
  right: 54px;
  bottom: 13px;
  height: 36px;
  display: flex;
  align-items: center;
  font-family: "Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: clamp(14.5px, 1.35vw, 19px);
  font-weight: 600;
  letter-spacing: -0.025em;
  white-space: nowrap;
  overflow: visible;
  color: #eef1f0;
}
.tgc-title-row span {
  display: inline-block;
  min-width: 0.38ch;
  text-align: center;
}
.tgc-pin-hint {
  position: absolute;
  right: 56px;
  bottom: 20px;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.01em;
  white-space: nowrap;
  color: rgba(238, 241, 240, 0.72);
  background: rgba(14, 16, 18, 0.85);
  border: 1px solid rgba(255, 255, 255, 0.14);
  padding: 2px 7px;
  border-radius: 999px;
  pointer-events: none;
  opacity: 0;
  transform: translateX(6px);
  transition: opacity 180ms ease, transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
  z-index: 5;
}
.tgc-pin-wrap:hover .tgc-pin-hint,
.tgc-pin-wrap:focus-within .tgc-pin-hint {
  opacity: 1;
  transform: translateX(0);
}
.tgc-btn {
  position: absolute;
  right: 12px;
  bottom: 13px;
  width: 36px;
  height: 36px;
  border-radius: 12px;
  overflow: hidden;
  border: 0;
  padding: 0;
  background: rgba(255, 255, 255, 0.05);
  box-shadow:
    inset 0 0 0 1px rgba(255, 255, 255, 0.1),
    inset 0 1px 0 rgba(255, 255, 255, 0.08);
  transform-origin: 100% 50%;
  cursor: pointer;
  z-index: 7;
}
.tgc-btn:focus-visible {
  outline: 2px solid rgba(255, 255, 255, 0.55);
  outline-offset: 2px;
}
.tgc-icon {
  position: absolute;
  left: 9px;
  top: 9px;
  width: 18px;
  height: 18px;
  fill: none;
  stroke: #eef1f0;
  stroke-width: 1.9;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: stroke 180ms ease, transform 180ms ease;
}
.tgc-done {
  position: absolute;
  left: 0;
  top: 0;
  height: 36px;
  display: flex;
  align-items: center;
  gap: 5px;
  padding-left: 10px;
  font-size: 11.5px;
  font-weight: 600;
  white-space: nowrap;
  opacity: 0;
  pointer-events: none;
}
.tgc-check {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.tgc-fly,
.tgc-trail {
  position: absolute;
  font-family: "Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: clamp(14.5px, 1.35vw, 19px);
  font-weight: 600;
  line-height: 1;
  pointer-events: none;
  opacity: 0;
  text-align: center;
  will-change: transform, opacity, left, top;
}
.tgc-fly {
  z-index: 12;
}
.tgc-trail {
  z-index: 11;
  filter: blur(2.6px);
}
`;

function ensureCardStyles() {
  if (typeof document === "undefined") return;
  if (document.getElementById(SCOPED_STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = SCOPED_STYLE_ID;
  style.textContent = SCOPED_CSS;
  document.head.appendChild(style);
}

function BoardMiniPreview({
  title,
  zonesCount,
  editedDoc,
  responseText,
}: {
  title: string;
  zonesCount: number;
  editedDoc?: WhiteboardDocument | null;
  responseText: string;
}) {
  const layout = useMemo(() => {
    const els = editedDoc?.elements ?? [];
    if (els.length > 0) {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      const sample = els.slice(0, 24);
      for (const el of sample) {
        const x = Number((el as { x?: number }).x) || 0;
        const y = Number((el as { y?: number }).y) || 0;
        const w = Math.max(24, Number((el as { width?: number }).width) || 90);
        const h = Math.max(16, Number((el as { height?: number }).height) || 40);
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x + w);
        maxY = Math.max(maxY, y + h);
      }
      if (Number.isFinite(minX) && maxX > minX && maxY > minY) {
        const spanW = Math.max(1, maxX - minX);
        const spanH = Math.max(1, maxY - minY);
        return {
          mode: "elements" as const,
          boxes: sample.map((el, idx) => {
            const x = Number((el as { x?: number }).x) || 0;
            const y = Number((el as { y?: number }).y) || 0;
            const w = Math.max(24, Number((el as { width?: number }).width) || 90);
            const h = Math.max(16, Number((el as { height?: number }).height) || 40);
            return {
              id: `${idx}`,
              left: 8 + ((x - minX) / spanW) * 84,
              top: 12 + ((y - minY) / spanH) * 76,
              width: Math.max(7, Math.min(60, (w / spanW) * 84)),
              height: Math.max(5, Math.min(48, (h / spanH) * 76)),
              isText: el.type === "text",
            };
          }),
        };
      }
    }

    const zoneTitles = Array.from(
      responseText.matchAll(/"title"\s*:\s*"([^"]{2,42})"/g)
    ).map((m) => m[1]);
    const count = Math.min(2, Math.max(1, zoneTitles.length || zonesCount || 2));
    return {
      mode: "zones" as const,
      zones: Array.from({ length: count }, (_, idx) => ({
        id: `z-${idx}`,
        label: zoneTitles[idx] || (idx === 0 ? title : `Zone ${idx + 1}`),
      })),
    };
  }, [editedDoc, responseText, title, zonesCount]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex flex-col justify-between p-2.5"
    >
      <div className="flex items-center gap-1.5 opacity-95">
        <span className="size-1.5 shrink-0 rounded-full bg-white/85" />
        <span className="line-clamp-1 text-[9.5px] font-semibold tracking-tight text-white/95 drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)]">
          {title}
        </span>
      </div>

      <div className="relative mt-1.5 flex-1 overflow-hidden rounded-[10px] border border-white/20 bg-black/22 p-2 backdrop-blur-[2px]">
        <div
          className="absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              "radial-gradient(rgba(255,255,255,0.65) 0.7px, transparent 0.7px)",
            backgroundSize: "10px 10px",
          }}
        />

        {layout.mode === "elements" ? (
          <div className="relative h-full w-full">
            {layout.boxes.map((b) => (
              <div
                key={b.id}
                style={{
                  left: `${b.left}%`,
                  top: `${b.top}%`,
                  width: `${b.width}%`,
                  height: `${b.height}%`,
                }}
                className={
                  b.isText
                    ? "absolute rounded-[2px] bg-white/55"
                    : "absolute rounded-md border border-white/38 bg-white/14"
                }
              />
            ))}
          </div>
        ) : (
          <div
            className={`relative grid h-full gap-1.5 ${
              layout.zones.length > 1 ? "grid-cols-2" : "grid-cols-1"
            }`}
          >
            {layout.zones.map((z, idx) => (
              <div
                key={z.id}
                className="flex flex-col justify-between rounded-md border border-white/28 bg-white/12 p-1.5 shadow-inner"
              >
                <div className="space-y-1">
                  <div className="h-1 w-3/4 rounded-full bg-white/65" />
                  <div className="h-1 w-1/2 rounded-full bg-white/35" />
                </div>
                <div className="mt-1 flex items-center justify-center">
                  {idx === 0 ? (
                    <svg
                      viewBox="0 0 60 32"
                      className="h-6 w-full opacity-80"
                      fill="none"
                      stroke="rgba(255,255,255,0.88)"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M8 26 L44 26 L8 6 Z" />
                      <path d="M8 21 H13 V26" opacity="0.65" />
                      <circle cx="44" cy="26" r="1.5" fill="#fff" />
                    </svg>
                  ) : (
                    <div className="w-full space-y-1">
                      <div className="h-1 w-full rounded-full bg-white/45" />
                      <div className="h-1 w-5/6 rounded-full bg-white/30" />
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export interface TableauGalleryCardProps {
  title: string;
  category: string;
  zonesCount: number;
  relativeTime: string;
  pinned: boolean;
  editedDoc?: WhiteboardDocument | null;
  responseText: string;
  onOpen: () => void;
  onTogglePin: () => void;
  onDelete: (e: React.MouseEvent) => void;
}

export const TableauGalleryCard: React.FC<TableauGalleryCardProps> = ({
  title,
  category,
  zonesCount,
  relativeTime,
  pinned,
  editedDoc,
  responseText,
  onOpen,
  onTogglePin,
  onDelete,
}) => {
  useLayoutEffect(() => {
    ensureCardStyles();
  }, []);

  const swatch = useMemo(() => getSubjectSwatch(category), [category]);
  const displayLabel = useMemo(() => {
    const clean = category.trim() || "Tableau";
    return clean.length > 13 ? `${clean.slice(0, 12)}…` : clean;
  }, [category]);
  const chars = useMemo(() => Array.from(displayLabel), [displayLabel]);

  const [animLabel, setAnimLabel] = useState<string>(pinned ? "Épinglé" : "Retiré");
  const [isAnimatingPin, setIsAnimatingPin] = useState(false);

  const cardRef = useRef<HTMLDivElement>(null);
  const shineRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const iconRef = useRef<SVGSVGElement>(null);
  const doneRef = useRef<HTMLDivElement>(null);
  const checkRef = useRef<SVGPathElement>(null);
  const charRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const flyRefs = useRef<(HTMLDivElement | null)[]>([]);
  const trailRefs = useRef<(HTMLDivElement | null)[]>([]);
  const rafRef = useRef<number>(0);
  const commitTimerRef = useRef<number | null>(null);
  const animatingRef = useRef(false);

  const resetRestingVisuals = useCallback(
    (isPinned: boolean) => {
      const card = cardRef.current;
      const btn = buttonRef.current;
      const icon = iconRef.current;
      const done = doneRef.current;
      const check = checkRef.current;
      const shine = shineRef.current;
      if (card) card.style.transform = "";
      if (shine) {
        shine.style.opacity = "0";
        shine.style.left = "-100px";
      }
      if (btn) {
        btn.style.width = "36px";
        btn.style.transform = "scale(1)";
        btn.style.background = isPinned
          ? buttonFill(swatch.glowRgb, 0.55)
          : "rgba(255, 255, 255, 0.05)";
        btn.style.boxShadow = isPinned
          ? buttonShadow(swatch.glowRgb, 0.55, 0)
          : "inset 0 0 0 1px rgba(255,255,255,0.12), inset 0 1px 0 rgba(255,255,255,0.08)";
      }
      if (icon) {
        icon.style.opacity = "1";
        icon.style.transform = isPinned ? "scale(1) rotate(-32deg)" : "scale(1) rotate(0deg)";
        icon.style.stroke = isPinned ? swatch.hex : "#eef1f0";
        icon.style.fill = isPinned ? `${swatch.hex}33` : "none";
      }
      if (done) {
        done.style.opacity = "0";
        done.style.color = swatch.hex;
      }
      if (check) {
        check.setAttribute("stroke-dashoffset", "1");
      }
      charRefs.current.forEach((el) => {
        if (!el) return;
        el.style.opacity = "1";
        el.style.filter = "none";
        el.style.transform = "none";
      });
      flyRefs.current.forEach((el) => {
        if (el) el.style.opacity = "0";
      });
      trailRefs.current.forEach((el) => {
        if (el) el.style.opacity = "0";
      });
    },
    [swatch]
  );

  useEffect(() => {
    if (!animatingRef.current) {
      resetRestingVisuals(pinned);
    }
  }, [pinned, resetRestingVisuals]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (commitTimerRef.current !== null) {
        window.clearTimeout(commitTimerRef.current);
      }
    };
  }, []);

  const playPinAnimation = useCallback(
    (targetPinned: boolean) => {
      const card = cardRef.current;
      const btn = buttonRef.current;
      const icon = iconRef.current;
      const done = doneRef.current;
      const check = checkRef.current;
      const shine = shineRef.current;
      if (!card || !btn || !icon || !done || !check || !shine) {
        onTogglePin();
        return;
      }

      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (commitTimerRef.current !== null) {
        window.clearTimeout(commitTimerRef.current);
      }

      setAnimLabel(targetPinned ? "Épinglé" : "Retiré");
      setIsAnimatingPin(true);

      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        resetRestingVisuals(targetPinned);
        setIsAnimatingPin(false);
        onTogglePin();
        return;
      }

      const cardRect = card.getBoundingClientRect();
      const btnRect = btn.getBoundingClientRect();
      const targetX = btnRect.left - cardRect.left + btnRect.width * 0.5 - 8;
      const targetY = btnRect.top - cardRect.top + btnRect.height * 0.5 - 10;

      const starts = charRefs.current.map((el) => {
        if (!el) return { x: 14, y: cardRect.height - 44 };
        const r = el.getBoundingClientRect();
        return { x: r.left - cardRect.left, y: r.top - cardRect.top };
      });

      const restW = 36;
      const pillW = targetPinned ? 94 : 88;
      const rgb: [number, number, number] = targetPinned
        ? swatch.glowRgb
        : [203, 213, 225];
      done.style.color = targetPinned ? swatch.hex : "#e2e8f0";
      const t0 = performance.now() / 1000;
      animatingRef.current = true;

      commitTimerRef.current = window.setTimeout(() => {
        commitTimerRef.current = null;
        onTogglePin();
      }, Math.round(M.COMMIT_AT * 1000));

      const frame = (now: number) => {
        const t = now / 1000 - t0;
        if (t >= M.TOTAL) {
          animatingRef.current = false;
          setIsAnimatingPin(false);
          resetRestingVisuals(targetPinned);
          return;
        }

        chars.forEach((ch, i) => {
          const e = charRefs.current[i];
          const f = flyRefs.current[i];
          const tr = trailRefs.current[i];
          if (!e || !f || !tr) return;
          const x0 = starts[i]?.x ?? 14;
          const y0 = starts[i]?.y ?? cardRect.height - 44;
          const idxOrder = targetPinned ? i : chars.length - 1 - i;
          const u = clamp(
            (t - (M.FLY_START + idxOrder * M.FLY_STAGGER)) / M.FLY_TIME
          );
          const back = clamp(
            (t - M.BACK_START - i * M.BACK_STAGGER) / M.BACK_TIME
          );

          if (u <= 0) {
            f.style.opacity = "0";
            tr.style.opacity = "0";
            return;
          }
          if (u < 1) {
            e.style.opacity = "0";
            const q = eio(u);
            const arcDir = targetPinned ? 1 : -0.65;
            const x = lerp(x0, targetX, q);
            const y = lerp(y0, targetY, q) - Math.sin(Math.PI * q) * M.FLY_ARC * arcDir;
            f.textContent = ch;
            f.style.left = `${x.toFixed(1)}px`;
            f.style.top = `${y.toFixed(1)}px`;
            f.style.opacity = (
              1 - ein(clamp((u - M.FLY_FADE_START) / M.FLY_FADE_TIME))
            ).toFixed(3);
            f.style.transform = `scale(${(1 - M.FLY_SHRINK * ein(u)).toFixed(3)})`;
            f.style.color = flyColor(rgb, q);

            const qb = eio(clamp(u - M.TRAIL_LAG));
            tr.textContent = ch;
            tr.style.left = `${lerp(x0, targetX, qb).toFixed(1)}px`;
            tr.style.top = `${(
              lerp(y0, targetY, qb) - Math.sin(Math.PI * qb) * M.FLY_ARC * arcDir
            ).toFixed(1)}px`;
            tr.style.opacity = (M.TRAIL_OPACITY * (1 - u)).toFixed(3);
            tr.style.color = f.style.color;
            tr.style.transform = `scale(${(1 - M.FLY_SHRINK * ein(qb)).toFixed(3)})`;
            return;
          }
          f.style.opacity = "0";
          tr.style.opacity = "0";
          if (back <= 0) {
            e.style.opacity = "0";
            return;
          }
          const v = eout(back);
          e.style.opacity = v.toFixed(3);
          e.style.filter =
            v < 0.99 ? `blur(${((1 - v) * M.BACK_BLUR).toFixed(1)}px)` : "none";
          e.style.transform = `translateY(${((1 - v) * M.BACK_DROP).toFixed(1)}px)`;
        });

        const gulp = Math.max(0, 1 - Math.abs(t - M.GULP_AT) / M.GULP_HALF);
        const open =
          smooth(clamp((t - M.OPEN_START) / M.FOLD_TIME)) *
          (1 - smooth(clamp((t - M.CLOSE_START) / M.FOLD_TIME)));
        btn.style.width = `${lerp(restW, pillW, open).toFixed(1)}px`;
        btn.style.transform = `scale(${(1 + gulp * M.GULP_BUMP).toFixed(3)})`;
        btn.style.background = buttonFill(rgb, open);
        btn.style.boxShadow = buttonShadow(rgb, open, gulp);
        icon.style.opacity = (1 - clamp(open * M.ICON_OUT)).toFixed(3);
        icon.style.transform = `scale(${(
          1 - M.ICON_SHRINK * clamp(open * M.ICON_OUT)
        ).toFixed(3)}) rotate(${targetPinned ? "-32deg" : "0deg"})`;
        done.style.opacity = clamp((open - M.DONE_IN) / M.DONE_RAMP).toFixed(3);
        check.setAttribute(
          "stroke-dashoffset",
          (1 - smooth(clamp((t - M.CHECK_START) / M.CHECK_TIME))).toFixed(3)
        );

        const sh = clamp((t - M.SHINE_START) / M.SHINE_TIME);
        shine.style.left = `${lerp(-100, cardRect.width + 50, eio(sh)).toFixed(1)}px`;
        shine.style.opacity = Math.sin(Math.PI * sh).toFixed(3);
        card.style.transform = `translateY(${(gulp * M.CARD_DIP * (targetPinned ? 1 : -0.6)).toFixed(1)}px)`;

        rafRef.current = requestAnimationFrame(frame);
      };

      rafRef.current = requestAnimationFrame(frame);
    },
    [chars, onTogglePin, resetRestingVisuals, swatch]
  );

  const handlePinClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isAnimatingPin) return;
    playPinAnimation(!pinned);
  };

  const zonesLabel = `${zonesCount} ${zonesCount > 1 ? "zones" : "zone"}`;

  return (
    <div className="group relative">
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -inset-1.5 -z-10 rounded-[28px] blur-xl transition-opacity duration-300 ${
          pinned ? "opacity-30" : "opacity-0 group-hover:opacity-24"
        }`}
        style={{
          background: `radial-gradient(closest-side, ${swatch.hex}, transparent)`,
        }}
      />

      <div
        ref={cardRef}
        role="button"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onOpen();
          }
        }}
        aria-label={`Ouvrir le tableau ${title}`}
        className="tgc-card"
      >
        <div className="tgc-swatch">
          <div
            className="tgc-swatch-bg"
            style={{
              background: `radial-gradient(130% 100% at 24% 6%, ${swatch.hex} 0%, ${swatch.hex} 18%, ${swatch.deep} 92%)`,
            }}
          />
          <BoardMiniPreview
            title={title}
            zonesCount={zonesCount}
            editedDoc={editedDoc}
            responseText={responseText}
          />
          <div ref={shineRef} className="tgc-shine" />
          <div className="tgc-grain" />
          <div className="tgc-sheen" />

          {pinned && (
            <span
              className="absolute top-2 left-2 z-10 inline-flex items-center gap-1 rounded-full bg-black/48 px-2 py-0.5 text-[9.5px] font-semibold text-white/95 backdrop-blur-md"
              style={{ border: `1px solid ${swatch.hex}66` }}
            >
              <span
                className="size-1.5 rounded-full"
                style={{ backgroundColor: swatch.hex }}
              />
              Épinglé
            </span>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(e);
            }}
            aria-label={`Supprimer ${title}`}
            title="Supprimer ce tableau"
            className="absolute top-2 right-2 z-10 inline-flex size-6.5 cursor-pointer items-center justify-center rounded-full bg-black/45 text-white/80 opacity-0 backdrop-blur-md transition-all group-hover:opacity-100 hover:bg-rose-500/80 hover:text-white focus-visible:opacity-100"
          >
            <Trash2 className="size-3" />
          </button>
        </div>

        <div className="tgc-meta">
          <span className="truncate font-medium">{zonesLabel}</span>
          <span className="tgc-time tabular-nums">{relativeTime}</span>
        </div>

        <div className="tgc-title-row" aria-label={category}>
          {chars.map((ch, i) => (
            <span
              key={i}
              ref={(el) => {
                charRefs.current[i] = el;
              }}
            >
              {ch === " " ? "\u00A0" : ch}
            </span>
          ))}
        </div>

        <div aria-hidden="true">
          {chars.map((_, i) => (
            <React.Fragment key={i}>
              <div
                ref={(el) => {
                  trailRefs.current[i] = el;
                }}
                className="tgc-trail"
              />
              <div
                ref={(el) => {
                  flyRefs.current[i] = el;
                }}
                className="tgc-fly"
              />
            </React.Fragment>
          ))}
        </div>

        <div className="tgc-pin-wrap">
          {!isAnimatingPin && (
            <span className="tgc-pin-hint">
              {pinned ? "Désépingler" : "Épingler"}
            </span>
          )}
          <button
            ref={buttonRef}
            type="button"
            onClick={handlePinClick}
            aria-pressed={pinned}
            aria-label={pinned ? `Désépingler ${title}` : `Épingler ${title}`}
            title={pinned ? "Désépingler ce tableau" : "Épingler ce tableau"}
            className="tgc-btn"
          >
            <svg ref={iconRef} className="tgc-icon" viewBox="0 0 24 24">
              <path d="M12 17v5" />
              <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
            </svg>
            <div ref={doneRef} className="tgc-done">
              <svg className="tgc-check" viewBox="0 0 24 24">
                {animLabel === "Épinglé" ? (
                  <path
                    ref={checkRef}
                    d="M5 12.5l4.5 4.5L19 7.5"
                    pathLength={1}
                    strokeDasharray="1"
                    strokeDashoffset="1"
                  />
                ) : (
                  <path
                    ref={checkRef}
                    d="M6 6l12 12M18 6L6 18"
                    pathLength={1}
                    strokeDasharray="1"
                    strokeDashoffset="1"
                  />
                )}
              </svg>
              <span>{animLabel}</span>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};

export default TableauGalleryCard;
