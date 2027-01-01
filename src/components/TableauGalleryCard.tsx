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

function darkenHex(hex: string, factor = 0.45): string {
  const clean = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return "#0f172a";
  const r = Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * factor));
  const g = Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * factor));
  const b = Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * factor));
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}

export function getSubjectSwatch(category: string): TableauCardSwatch {
  const key = category.toLowerCase();
  if (key.includes("chimie") || key.includes("physique") || key.includes("phys")) {
    return { hex: "#a78bfa", deep: "#4c1d95", glowRgb: [167, 139, 250] };
  }
  if (key.includes("math")) {
    return { hex: "#38bdf8", deep: "#0369a1", glowRgb: [56, 189, 248] };
  }
  const token = getSubjectColor(category);
  const parts = token.rgb.split(",").map((n) => parseInt(n.trim(), 10));
  const glowRgb: [number, number, number] = [
    parts[0] || 56,
    parts[1] || 189,
    parts[2] || 248,
  ];
  return { hex: token.hex, deep: darkenHex(token.hex, 0.46), glowRgb };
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

const DARK_TEXT_RGB: [number, number, number] = [238, 241, 240];
const LIGHT_TEXT_RGB: [number, number, number] = [15, 23, 42];
const flyColor = (
  [r, g, b]: [number, number, number],
  q: number,
  isLight: boolean
) => {
  const base = isLight ? LIGHT_TEXT_RGB : DARK_TEXT_RGB;
  return `rgb(${Math.round(lerp(base[0], r, q))},${Math.round(
    lerp(base[1], g, q)
  )},${Math.round(lerp(base[2], b, q))})`;
};

const buttonFill = (
  [r, g, b]: [number, number, number],
  open: number,
  isLight: boolean
) =>
  isLight
    ? `linear-gradient(180deg,rgba(${r},${g},${b},${(0.14 + 0.22 * open).toFixed(
        3
      )}),rgba(${r},${g},${b},${(0.08 + 0.14 * open).toFixed(3)}))`
    : `linear-gradient(180deg,rgba(${r},${g},${b},${(0.08 + 0.2 * open).toFixed(
        3
      )}),rgba(${r},${g},${b},${(0.04 + 0.1 * open).toFixed(3)}))`;

const buttonShadow = (
  [r, g, b]: [number, number, number],
  open: number,
  gulp: number,
  isLight: boolean
) =>
  `inset 0 0 0 1px rgba(${
    open > 0.01
      ? `${r},${g},${b},${(0.18 + 0.52 * open).toFixed(3)}`
      : isLight
        ? "15,23,42,.12"
        : "255,255,255,.12"
  }),inset 0 1px 0 rgba(255,255,255,${isLight ? ".65" : ".12"}),0 0 ${Math.round(
    38 * open + 24 * gulp
  )}px -8px rgba(${r},${g},${b},${(0.55 * Math.max(open, gulp)).toFixed(3)})`;

const GRAIN_URL = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='200' height='200'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>")`;

const SCOPED_STYLE_ID = "copy-hex-tableau-card-styles-v4";
const SCOPED_CSS = `
.tgc-card {
  position: relative;
  width: 100%;
  border-radius: 22px;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  background: linear-gradient(180deg, #141414, #0a0a0a);
  box-shadow:
    inset 0 0 0 1px rgba(255, 255, 255, 0.11),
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
    inset 0 0 0 1px rgba(255, 255, 255, 0.16),
    inset 0 1px 0 rgba(255, 255, 255, 0.22),
    0 26px 46px -22px rgba(0, 0, 0, 0.92);
}
.tgc-card-light {
  background: linear-gradient(180deg, #ffffff, #f5f6f8);
  box-shadow:
    inset 0 0 0 1px rgba(15, 23, 42, 0.1),
    inset 0 1px 0 rgba(255, 255, 255, 0.8),
    0 14px 28px -20px rgba(15, 23, 42, 0.25);
  color: #0f172a;
}
.tgc-card-light:hover {
  box-shadow:
    inset 0 0 0 1px rgba(15, 23, 42, 0.16),
    0 18px 34px -20px rgba(15, 23, 42, 0.32);
}
.tgc-swatch {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 10;
  border-radius: 15px;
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
  background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.42), transparent);
  transform: skewX(-18deg);
  mix-blend-mode: overlay;
  opacity: 0;
  pointer-events: none;
}
.tgc-grain {
  position: absolute;
  inset: 0;
  opacity: 0.15;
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
    inset 0 1px 0 rgba(255, 255, 255, 0.26);
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.15), transparent 42%);
  pointer-events: none;
}
.tgc-footer {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 0 42px 2px 2px;
  min-width: 0;
}
.tgc-subject-row {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 22px;
  font-family: "Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: -0.02em;
  white-space: nowrap;
  overflow: visible;
}
.tgc-subject-chars {
  display: inline-flex;
  align-items: center;
}
.tgc-subject-chars span {
  display: inline-block;
  min-width: 0.34ch;
  text-align: center;
}
.tgc-pin-hint {
  position: absolute;
  right: 52px;
  bottom: 16px;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.01em;
  white-space: nowrap;
  color: rgba(238, 241, 240, 0.82);
  background: rgba(14, 16, 18, 0.88);
  border: 1px solid rgba(255, 255, 255, 0.14);
  padding: 2px 8px;
  border-radius: 999px;
  pointer-events: none;
  opacity: 0;
  transform: translateX(6px);
  transition: opacity 180ms ease, transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
  z-index: 6;
}
.tgc-pin-wrap:hover .tgc-pin-hint,
.tgc-pin-wrap:focus-within .tgc-pin-hint {
  opacity: 1;
  transform: translateX(0);
}
.tgc-btn {
  position: absolute;
  right: 10px;
  bottom: 10px;
  width: 34px;
  height: 34px;
  border-radius: 11px;
  overflow: hidden;
  border: 0;
  padding: 0;
  background: rgba(255, 255, 255, 0.06);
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
  left: 8px;
  top: 8px;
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
  height: 34px;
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
  font-size: 12.5px;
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
  filter: blur(2.4px);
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

export interface TableauGalleryCardProps {
  title: string;
  category: string;
  zonesCount: number;
  relativeTime: string;
  pinned: boolean;
  isLight?: boolean;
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
  isLight = false,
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
    return clean.length > 16 ? `${clean.slice(0, 15)}…` : clean;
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
        btn.style.width = "34px";
        btn.style.transform = "scale(1)";
        btn.style.background = isPinned
          ? buttonFill(swatch.glowRgb, 0.55, isLight)
          : isLight
            ? "rgba(15, 23, 42, 0.05)"
            : "rgba(255, 255, 255, 0.06)";
        btn.style.boxShadow = isPinned
          ? buttonShadow(swatch.glowRgb, 0.55, 0, isLight)
          : isLight
            ? "inset 0 0 0 1px rgba(15,23,42,0.12)"
            : "inset 0 0 0 1px rgba(255,255,255,0.12), inset 0 1px 0 rgba(255,255,255,0.08)";
      }
      if (icon) {
        icon.style.opacity = "1";
        icon.style.transform = isPinned
          ? "scale(1) rotate(-32deg)"
          : "scale(1) rotate(0deg)";
        icon.style.stroke = isPinned
          ? swatch.hex
          : isLight
            ? "#0f172a"
            : "#eef1f0";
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
    [swatch, isLight]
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
      const targetX = btnRect.left - cardRect.left + btnRect.width * 0.5 - 6;
      const targetY = btnRect.top - cardRect.top + btnRect.height * 0.5 - 7;

      const starts = charRefs.current.map((el) => {
        if (!el) return { x: 18, y: cardRect.height - 26 };
        const r = el.getBoundingClientRect();
        return { x: r.left - cardRect.left, y: r.top - cardRect.top };
      });

      const restW = 34;
      const pillW = targetPinned ? 92 : 86;
      const rgb: [number, number, number] = targetPinned
        ? swatch.glowRgb
        : isLight
          ? [71, 85, 105]
          : [203, 213, 225];
      done.style.color = targetPinned ? swatch.hex : isLight ? "#334155" : "#e2e8f0";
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
          const x0 = starts[i]?.x ?? 18;
          const y0 = starts[i]?.y ?? cardRect.height - 26;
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
            f.style.color = flyColor(rgb, q, isLight);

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
        btn.style.background = buttonFill(rgb, open, isLight);
        btn.style.boxShadow = buttonShadow(rgb, open, gulp, isLight);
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
        card.style.transform = `translateY(${(
          gulp * M.CARD_DIP * (targetPinned ? 1 : -0.6)
        ).toFixed(1)}px)`;

        rafRef.current = requestAnimationFrame(frame);
      };

      rafRef.current = requestAnimationFrame(frame);
    },
    [chars, onTogglePin, resetRestingVisuals, swatch, isLight]
  );

  const handlePinClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isAnimatingPin) return;
    playPinAnimation(!pinned);
  };

  const zonesLabel = `${zonesCount} zone${zonesCount > 1 ? "s" : ""}`;

  return (
    <div className="group relative w-full">
      {/* Restored ambient glow on hover / pinned */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -inset-1.5 -z-10 rounded-[28px] blur-xl transition-opacity duration-300 ${
          pinned ? "opacity-30" : "opacity-0 group-hover:opacity-22"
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
        className={`tgc-card ${isLight ? "tgc-card-light" : ""}`}
      >
        {/* Top subject-colored grid preview (quadrillage, zero dots) + restored shine/grain/sheen */}
        <div className="tgc-swatch">
          <div
            className="tgc-swatch-bg"
            style={{
              background: `linear-gradient(145deg, ${swatch.hex}dd, ${swatch.deep})`,
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-22"
            style={{
              backgroundImage:
                "linear-gradient(to right, rgba(255,255,255,0.38) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.38) 1px, transparent 1px)",
              backgroundSize: "18px 18px",
            }}
          />
          <div ref={shineRef} className="tgc-shine" />
          <div className="tgc-grain" />
          <div className="tgc-sheen" />

          {/* Pinned dot top-left matching Overview widget */}
          {pinned && (
            <span
              className="absolute top-2.5 left-2.5 z-10 size-2.5 rounded-full bg-amber-400 shadow-sm"
              aria-label="Épinglé"
              title="Épinglé"
            />
          )}

          {/* Zone count pill top-right */}
          <span className="absolute top-2 right-2 z-10 rounded-full bg-black/48 px-2.5 py-0.5 text-[11px] font-semibold tracking-tight text-white/95 tabular-nums backdrop-blur-sm">
            {zonesLabel}
          </span>

          {/* Trash button revealed on hover (moves board to 30-day trash) */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(e);
            }}
            aria-label={`Mettre ${title} à la corbeille`}
            title="Mettre à la corbeille (30 j)"
            className="absolute right-2 bottom-2 z-10 inline-flex size-7 cursor-pointer items-center justify-center rounded-full bg-black/48 text-white/85 opacity-80 backdrop-blur-md transition-all hover:bg-rose-500/85 hover:text-white sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"
          >
            <Trash2 className="size-3.5" />
          </button>
        </div>

        {/* Footer matching Overview widget + restored flying-letter animated subject row */}
        <div className="tgc-footer">
          <div className="flex items-center justify-between gap-2">
            <p
              className={`truncate text-[14px] font-semibold leading-snug tracking-tight ${
                isLight ? "text-slate-900" : "text-white"
              }`}
            >
              {title}
            </p>
          </div>
          <div className="tgc-subject-row" aria-label={category}>
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: swatch.hex }}
            />
            <span
              className={`tgc-subject-chars ${
                isLight ? "text-slate-600" : "text-white/65"
              }`}
            >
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
            </span>
            {relativeTime && (
              <span
                className={`ml-auto shrink-0 font-sans text-[10px] font-normal tabular-nums ${
                  isLight ? "text-slate-400" : "text-white/38"
                }`}
              >
                {relativeTime}
              </span>
            )}
          </div>
        </div>

        {/* Flying letter trails for restored pin animation */}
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

        {/* Restored animated expanding Pin button + hover hint */}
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
