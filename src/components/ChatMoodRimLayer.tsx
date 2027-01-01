"use client";

import React, { useEffect, useRef } from "react";
import { type ColorThemeMode } from "../types/themeMode";

export interface ChatMoodRimLayerProps {
  /** Whether the assistant is currently generating / thinking / streaming. */
  isSending: boolean;
  /** Whether user text is present in the composer. */
  hasText: boolean;
  /** Current text length / typing activity counter to smoothly boost rim velocity while actively typing. */
  activityTick: number;
  /** Whether voice dictation / voice assistant is active. */
  isVoiceActive?: boolean;
  /** RGB string formatted as "r, g, b" matching the active workspace theme. */
  accentRgb: string;
  /** Light or dark mode. */
  themeMode: ColorThemeMode;
  /** Corner radius of the host bubble in px (default 26). */
  borderRadius?: number;
}

type RGB = [number, number, number];

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const approach = (v: number, target: number, rate: number, dt: number) =>
  v + (target - v) * (1 - Math.exp(-rate * dt));
const mod1 = (v: number) => v - Math.floor(v);
const mixRgb = (a: RGB, b: RGB, t: number): RGB => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];
const rgba = (c: RGB, a: number) =>
  `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${clamp(a).toFixed(4)})`;

function parseRgbString(raw: string): RGB {
  const parts = raw
    .split(/[,\s]+/)
    .map((p) => Number(p.trim()))
    .filter((n) => !Number.isNaN(n));
  if (parts.length >= 3) {
    return [parts[0], parts[1], parts[2]];
  }
  return [255, 138, 76];
}

interface RoundedRectMetrics {
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
  straightW: number;
  straightH: number;
  q: number;
  perimeter: number;
}

function getMetrics(
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
): RoundedRectMetrics {
  const r = Math.max(0, Math.min(radius, w / 2 - 0.5, h / 2 - 0.5));
  const straightW = Math.max(0, w - 2 * r);
  const straightH = Math.max(0, h - 2 * r);
  const q = (Math.PI * r) / 2;
  const perimeter = 2 * straightW + 2 * straightH + 4 * q;
  return { x, y, w, h, r, straightW, straightH, q, perimeter };
}

/**
 * Computes an exact point along the rounded-rect perimeter at fraction `f` (0..1).
 */
function pointOnMetrics(f: number, m: RoundedRectMetrics): [number, number] {
  if (m.perimeter <= 0) return [m.x, m.y];
  let d = mod1(f) * m.perimeter;

  if (d <= m.straightW) return [m.x + m.r + d, m.y];
  d -= m.straightW;

  if (d <= m.q && m.q > 0) {
    const a = -Math.PI / 2 + (Math.PI / 2) * (d / m.q);
    return [
      m.x + m.w - m.r + m.r * Math.cos(a),
      m.y + m.r + m.r * Math.sin(a),
    ];
  }
  d -= m.q;

  if (d <= m.straightH) return [m.x + m.w, m.y + m.r + d];
  d -= m.straightH;

  if (d <= m.q && m.q > 0) {
    const a = (Math.PI / 2) * (d / m.q);
    return [
      m.x + m.w - m.r + m.r * Math.cos(a),
      m.y + m.h - m.r + m.r * Math.sin(a),
    ];
  }
  d -= m.q;

  if (d <= m.straightW) return [m.x + m.w - m.r - d, m.y + m.h];
  d -= m.straightW;

  if (d <= m.q && m.q > 0) {
    const a = Math.PI / 2 + (Math.PI / 2) * (d / m.q);
    return [
      m.x + m.r + m.r * Math.cos(a),
      m.y + m.h - m.r + m.r * Math.sin(a),
    ];
  }
  d -= m.q;

  if (d <= m.straightH) return [m.x, m.y + m.h - m.r - d];
  d -= m.straightH;

  if (m.q > 0) {
    const a = Math.PI + (Math.PI / 2) * (Math.min(d, m.q) / m.q);
    return [m.x + m.r + m.r * Math.cos(a), m.y + m.r + m.r * Math.sin(a)];
  }
  return [m.x + m.r, m.y];
}

/**
 * Traces an exact analytical sub-path along a rounded rectangle between
 * distance `startD` and `endD` (clockwise, `endD - startD < perimeter`)
 * using native lines and arcs so corners are razor-smooth and there are zero
 * discrete segment joints or dotted artifacts.
 */
function traceSubRange(
  ctx: CanvasRenderingContext2D,
  m: RoundedRectMetrics,
  d0: number,
  d1: number
): void {
  if (d1 <= d0 || m.perimeter <= 0) return;

  const { x, y, w, h, r, straightW, straightH, q } = m;
  let cursor = 0;
  let started = false;

  const pushLine = (
    segLen: number,
    ax: number,
    ay: number,
    bx: number,
    by: number
  ) => {
    const s0 = cursor;
    const s1 = cursor + segLen;
    cursor = s1;
    if (segLen <= 0 || d1 <= s0 || d0 >= s1) return;
    const t0 = clamp((Math.max(d0, s0) - s0) / segLen);
    const t1 = clamp((Math.min(d1, s1) - s0) / segLen);
    const px0 = lerp(ax, bx, t0);
    const py0 = lerp(ay, by, t0);
    const px1 = lerp(ax, bx, t1);
    const py1 = lerp(ay, by, t1);
    if (!started) {
      ctx.moveTo(px0, py0);
      started = true;
    }
    ctx.lineTo(px1, py1);
  };

  const pushArc = (
    segLen: number,
    cx: number,
    cy: number,
    aStart: number,
    aEnd: number
  ) => {
    const s0 = cursor;
    const s1 = cursor + segLen;
    cursor = s1;
    if (segLen <= 0 || d1 <= s0 || d0 >= s1) return;
    const t0 = clamp((Math.max(d0, s0) - s0) / segLen);
    const t1 = clamp((Math.min(d1, s1) - s0) / segLen);
    const ang0 = lerp(aStart, aEnd, t0);
    const ang1 = lerp(aStart, aEnd, t1);
    if (!started) {
      ctx.moveTo(cx + r * Math.cos(ang0), cy + r * Math.sin(ang0));
      started = true;
    }
    ctx.arc(cx, cy, r, ang0, ang1, false);
  };

  pushLine(straightW, x + r, y, x + w - r, y);
  pushArc(q, x + w - r, y + r, -Math.PI / 2, 0);
  pushLine(straightH, x + w, y + r, x + w, y + h - r);
  pushArc(q, x + w - r, y + h - r, 0, Math.PI / 2);
  pushLine(straightW, x + w - r, y + h, x + r, y + h);
  pushArc(q, x + r, y + h - r, Math.PI / 2, Math.PI);
  pushLine(straightH, x, y + h - r, x, y + r);
  pushArc(q, x + r, y + r, Math.PI, (3 * Math.PI) / 2);
}

/**
 * Strokes one continuous wrapped arc from `headFrac - lenFrac` to `headFrac`
 * in a single `beginPath`/`stroke` call so there are zero overlapping joints.
 */
function strokeContinuousArc(
  ctx: CanvasRenderingContext2D,
  m: RoundedRectMetrics,
  headFrac: number,
  lenFrac: number
): void {
  const span = Math.min(Math.max(0, lenFrac), 0.995) * m.perimeter;
  if (span <= 0.25) return;

  const endD = mod1(headFrac) * m.perimeter;
  const startD = endD - span;

  ctx.beginPath();
  if (startD < 0) {
    traceSubRange(ctx, m, startD + m.perimeter, m.perimeter);
    traceSubRange(ctx, m, 0, endD);
  } else {
    traceSubRange(ctx, m, startD, endD);
  }
  ctx.stroke();
}

/**
 * Draws a buttery-smooth, dot-free comet trail using nested continuous strokes
 * from longest/faintest tail to shortest/brightest head.
 */
function drawSmoothTrail(
  ctx: CanvasRenderingContext2D,
  m: RoundedRectMetrics,
  headFrac: number,
  lenFrac: number,
  alpha: number,
  baseWidth: number,
  headColor: RGB,
  tailColor: RGB,
  isLight: boolean
): void {
  if (alpha <= 0.008 || lenFrac <= 0.005) return;

  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Soft wide ambient halo layered continuously underneath
  const haloLayers = 8;
  for (let i = 0; i < haloLayers; i++) {
    const t = i / (haloLayers - 1);
    const segLen = lenFrac * lerp(1.0, 0.2, t);
    const layerAlpha =
      alpha * (isLight ? 0.022 : 0.032) * lerp(0.55, 1.35, t);
    ctx.strokeStyle = rgba(mixRgb(tailColor, headColor, t), layerAlpha);
    ctx.lineWidth = baseWidth + lerp(2.5, 5.5, 1 - t);
    strokeContinuousArc(ctx, m, headFrac, segLen);
  }

  // Ultra-smooth continuous tapered core (zero segment seams, zero dots)
  const coreLayers = 14;
  for (let i = 0; i < coreLayers; i++) {
    const t = i / (coreLayers - 1);
    const ease = t * t;
    const segLen = lenFrac * lerp(1.0, 0.06, Math.pow(t, 0.85));
    const layerAlpha = alpha * lerp(0.03, 0.17, ease);
    ctx.strokeStyle = rgba(mixRgb(tailColor, headColor, t), layerAlpha);
    ctx.lineWidth = baseWidth * lerp(0.45, 1.0, t);
    strokeContinuousArc(ctx, m, headFrac, segLen);
  }

  // Soft diffused head sheen (no stark pinhole dot or hard white edge)
  const [hx, hy] = pointOnMetrics(headFrac, m);
  const headR = baseWidth * 3.8;
  const glow = ctx.createRadialGradient(hx, hy, 0, hx, hy, headR);
  glow.addColorStop(0, rgba(mixRgb(headColor, [255, 255, 255], 0.45), alpha * 0.42));
  glow.addColorStop(0.45, rgba(headColor, alpha * 0.16));
  glow.addColorStop(1, rgba(headColor, 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(hx, hy, headR, 0, Math.PI * 2);
  ctx.fill();
}

const LINE_PAD = 12;

export const ChatMoodRimLayer: React.FC<ChatMoodRimLayerProps> = ({
  isSending,
  hasText,
  activityTick,
  isVoiceActive = false,
  accentRgb,
  themeMode,
  borderRadius = 26,
}) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const auraCanvasRef = useRef<HTMLCanvasElement>(null);
  const lineCanvasRef = useRef<HTMLCanvasElement>(null);

  const propsRef = useRef({
    isSending,
    hasText,
    isVoiceActive,
    accentRgb,
    themeMode,
    borderRadius,
  });
  propsRef.current = {
    isSending,
    hasText,
    isVoiceActive,
    accentRgb,
    themeMode,
    borderRadius,
  };

  // Boost typing energy temporarily on each keystroke
  const lastTypingAtRef = useRef(0);
  const prevTickRef = useRef(activityTick);
  if (prevTickRef.current !== activityTick) {
    prevTickRef.current = activityTick;
    if (activityTick > 0) {
      lastTypingAtRef.current = performance.now();
    }
  }

  useEffect(() => {
    const host = hostRef.current;
    const aura = auraCanvasRef.current;
    const line = lineCanvasRef.current;
    if (!host || !aura || !line) return;

    const ax = aura.getContext("2d");
    const lx = line.getContext("2d");
    if (!ax || !lx) return;

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let boxW = 0;
    let boxH = 0;
    let dpr = 1;

    const resizeCanvases = () => {
      const nextW = Math.max(120, Math.round(host.clientWidth || 720));
      const nextH = Math.max(60, Math.round(host.clientHeight || 110));
      const nextDpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));

      if (nextW === boxW && nextH === boxH && nextDpr === dpr) return;
      boxW = nextW;
      boxH = nextH;
      dpr = nextDpr;

      const innerW = Math.max(1, boxW - 2);
      const innerH = Math.max(1, boxH - 2);
      aura.width = Math.round(innerW * dpr);
      aura.height = Math.round(innerH * dpr);
      line.width = Math.round((boxW + LINE_PAD * 2) * dpr);
      line.height = Math.round((boxH + LINE_PAD * 2) * dpr);
    };

    resizeCanvases();
    const ro = new ResizeObserver(resizeCanvases);
    ro.observe(host);

    // Animated beam physics state
    const beam = {
      pos: 0.14,
      speed: 0.062,
      len: 0.22,
      alpha: 0.36,
      glow: 0.32,
    };

    let rafId = 0;
    let lastTime = performance.now();
    let smoothDt = 1 / 60;

    const frame = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      smoothDt = lerp(smoothDt, rawDt, 0.22);

      const {
        isSending: sending,
        hasText: typing,
        isVoiceActive: voice,
        accentRgb: rgbRaw,
        themeMode: mode,
        borderRadius: radius,
      } = propsRef.current;

      const recentlyTyped = now - lastTypingAtRef.current < 900;
      const isLight = mode === "light";

      const baseAccent = parseRgbString(rgbRaw);
      const isVeryDarkMono =
        baseAccent[0] + baseAccent[1] + baseAccent[2] < 90;
      const headColor: RGB =
        isVeryDarkMono && !isLight
          ? [235, 238, 245]
          : isVeryDarkMono && isLight
            ? [32, 36, 48]
            : baseAccent;
      const tailColor: RGB = isLight
        ? mixRgb(headColor, [255, 255, 255], 0.45)
        : mixRgb(headColor, [255, 255, 255], 0.28);

      let targetSpeed = 0.062;
      let targetLen = 0.22;
      let targetAlpha = isLight ? 0.34 : 0.42;
      let targetGlow = isLight ? 0.2 : 0.32;

      if (sending || voice) {
        targetSpeed = 0.38;
        targetLen = 0.2;
        targetAlpha = isLight ? 0.78 : 0.88;
        targetGlow = isLight ? 0.5 : 0.72;
      } else if (recentlyTyped) {
        targetSpeed = 0.19;
        targetLen = 0.28;
        targetAlpha = isLight ? 0.68 : 0.78;
        targetGlow = isLight ? 0.4 : 0.56;
      } else if (typing) {
        targetSpeed = 0.115;
        targetLen = 0.25;
        targetAlpha = isLight ? 0.54 : 0.64;
        targetGlow = isLight ? 0.3 : 0.46;
      }

      if (reducedMotion) {
        targetSpeed = 0;
      }

      beam.speed = approach(beam.speed, targetSpeed, 3.6, smoothDt);
      beam.len = approach(beam.len, targetLen, 3.2, smoothDt);
      beam.alpha = approach(beam.alpha, targetAlpha, 3.6, smoothDt);
      beam.glow = approach(beam.glow, targetGlow, 3.2, smoothDt);
      beam.pos = mod1(beam.pos + beam.speed * rawDt);

      const innerW = Math.max(1, boxW - 2);
      const innerH = Math.max(1, boxH - 2);
      const innerMetrics = getMetrics(0, 0, innerW, innerH, Math.max(0, radius - 1));
      const rimMetrics = getMetrics(
        LINE_PAD + 0.5,
        LINE_PAD + 0.5,
        boxW - 1,
        boxH - 1,
        Math.max(0, radius - 0.5)
      );

      // 1. Soft Inner Aura Canvas (clipped cleanly inside the border)
      ax.setTransform(dpr, 0, 0, dpr, 0, 0);
      ax.clearRect(0, 0, innerW, innerH);
      if (beam.alpha > 0.01 && beam.glow > 0.01) {
        ax.save();
        ax.beginPath();
        ax.roundRect(0, 0, innerW, innerH, innerMetrics.r);
        ax.clip();

        const poolSteps = 10;
        const span = Math.max(beam.len, 0.05);
        for (let j = poolSteps; j >= 0; j--) {
          const k = j / poolSteps;
          const [px, py] = pointOnMetrics(beam.pos - span * k, innerMetrics);
          const poolRadius = lerp(96, 56, k) * (sending ? 0.92 : 1);
          const poolAlpha =
            beam.alpha *
            beam.glow *
            (isLight ? 0.1 : 0.14) *
            Math.pow(1 - k, 1.45);
          const poolColor = mixRgb(headColor, tailColor, k);
          const grad = ax.createRadialGradient(px, py, 0, px, py, poolRadius);
          grad.addColorStop(0, rgba(poolColor, poolAlpha));
          grad.addColorStop(0.55, rgba(poolColor, poolAlpha * 0.28));
          grad.addColorStop(1, rgba(poolColor, 0));
          ax.fillStyle = grad;
          ax.fillRect(
            px - poolRadius,
            py - poolRadius,
            poolRadius * 2,
            poolRadius * 2
          );
        }
        ax.restore();
      }

      // 2. Silky-Smooth Continuous Perimeter Light Trails (zero dots / zero edge bars)
      lx.setTransform(dpr, 0, 0, dpr, 0, 0);
      lx.clearRect(0, 0, boxW + LINE_PAD * 2, boxH + LINE_PAD * 2);

      if (beam.alpha > 0.01) {
        const lineW = sending || voice ? 1.65 : typing || recentlyTyped ? 1.45 : 1.25;

        // Primary smooth orbiting trail
        drawSmoothTrail(
          lx,
          rimMetrics,
          beam.pos,
          beam.len,
          beam.alpha,
          lineW,
          headColor,
          tailColor,
          isLight
        );

        // Balanced softer counter-trail for continuous fluid motion
        drawSmoothTrail(
          lx,
          rimMetrics,
          beam.pos + 0.5,
          beam.len * 0.72,
          beam.alpha * 0.55,
          lineW * 0.92,
          headColor,
          tailColor,
          isLight
        );
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="pointer-events-none absolute -inset-px z-[1]"
    >
      <canvas
        ref={auraCanvasRef}
        style={{ borderRadius: Math.max(0, borderRadius - 1) }}
        className="pointer-events-none absolute inset-[1px] h-[calc(100%-2px)] w-[calc(100%-2px)]"
      />
      <canvas
        ref={lineCanvasRef}
        style={{
          top: -LINE_PAD,
          left: -LINE_PAD,
          width: `calc(100% + ${LINE_PAD * 2}px)`,
          height: `calc(100% + ${LINE_PAD * 2}px)`,
        }}
        className="pointer-events-none absolute"
      />
    </div>
  );
};

export default ChatMoodRimLayer;
