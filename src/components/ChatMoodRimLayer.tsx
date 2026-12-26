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

/**
 * Computes a point at perimeter fraction `f` (0..1) along a rounded rectangle
 * so the perimeter light travels at constant linear velocity along every side & corner.
 */
function pointOnRoundedRect(
  f: number,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): [number, number] {
  const safeR = Math.min(r, w / 2 - 1, h / 2 - 1);
  const straightW = Math.max(0, w - 2 * safeR);
  const straightH = Math.max(0, h - 2 * safeR);
  const q = (Math.PI * safeR) / 2;
  const perimeter = 2 * straightW + 2 * straightH + 4 * q;
  if (perimeter <= 0) return [x, y];

  let d = mod1(f) * perimeter;
  const arc = (cx: number, cy: number, deg: number): [number, number] => {
    const rad = (deg * Math.PI) / 180;
    return [cx + safeR * Math.cos(rad), cy + safeR * Math.sin(rad)];
  };

  const segs: Array<[number, (t: number) => [number, number]]> = [
    [straightW, (t) => [x + safeR + t, y]],
    [q, (t) => arc(x + w - safeR, y + safeR, -90 + (90 * t) / q)],
    [straightH, (t) => [x + w, y + safeR + t]],
    [q, (t) => arc(x + w - safeR, y + h - safeR, (90 * t) / q)],
    [straightW, (t) => [x + w - safeR - t, y + h]],
    [q, (t) => arc(x + safeR, y + h - safeR, 90 + (90 * t) / q)],
    [straightH, (t) => [x, y + h - safeR - t]],
    [q, (t) => arc(x + safeR, y + safeR, 180 + (90 * t) / q)],
  ];

  for (const [len, fn] of segs) {
    if (d <= len || len === 0) {
      return fn(Math.min(d, len));
    }
    d -= len;
  }
  return [x + safeR, y];
}

const LINE_PAD = 14;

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

    let boxW = host.clientWidth || 720;
    let boxH = host.clientHeight || 110;
    let dpr = Math.max(1.5, Math.min(3, window.devicePixelRatio || 1));

    const resizeCanvases = () => {
      boxW = Math.max(120, host.clientWidth || 720);
      boxH = Math.max(60, host.clientHeight || 110);
      dpr = Math.max(1.5, Math.min(3, window.devicePixelRatio || 1));

      aura.width = Math.round(boxW * dpr);
      aura.height = Math.round(boxH * dpr);
      line.width = Math.round((boxW + LINE_PAD * 2) * dpr);
      line.height = Math.round((boxH + LINE_PAD * 2) * dpr);
    };

    resizeCanvases();
    const ro = new ResizeObserver(resizeCanvases);
    ro.observe(host);

    // Animated beam physics state
    const beam = {
      pos: 0.62,
      speed: 0.08,
      len: 0.24,
      alpha: 0.45,
      glow: 0.45,
    };

    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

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
        ? mixRgb(headColor, [255, 255, 255], 0.48)
        : mixRgb(headColor, [255, 255, 255], 0.35);

      let targetSpeed = 0.085;
      let targetLen = 0.22;
      let targetAlpha = isLight ? 0.38 : 0.42;
      let targetGlow = isLight ? 0.25 : 0.38;

      if (sending || voice) {
        targetSpeed = 0.56;
        targetLen = 0.16;
        targetAlpha = 1;
        targetGlow = isLight ? 0.7 : 0.95;
      } else if (recentlyTyped) {
        targetSpeed = 0.27;
        targetLen = 0.34;
        targetAlpha = 0.95;
        targetGlow = isLight ? 0.55 : 0.78;
      } else if (typing) {
        targetSpeed = 0.16;
        targetLen = 0.30;
        targetAlpha = 0.78;
        targetGlow = isLight ? 0.42 : 0.62;
      }

      if (reducedMotion) {
        targetSpeed = 0;
      }

      beam.speed = approach(beam.speed, targetSpeed, 4.5, dt);
      beam.len = approach(beam.len, targetLen, 4.0, dt);
      beam.alpha = approach(beam.alpha, targetAlpha, 4.5, dt);
      beam.glow = approach(beam.glow, targetGlow, 4.0, dt);
      beam.pos = mod1(beam.pos + beam.speed * dt);

      const safeR = Math.min(radius, boxW / 2 - 1, boxH / 2 - 1);
      const perimeter =
        2 * Math.max(0, boxW - 2 * safeR) +
        2 * Math.max(0, boxH - 2 * safeR) +
        2 * Math.PI * safeR;

      // 1. Inner Aura Canvas (soft luminous pools sliding under the glass near the border)
      ax.setTransform(dpr, 0, 0, dpr, 0, 0);
      ax.clearRect(0, 0, boxW, boxH);
      if (beam.alpha > 0.01 && beam.glow > 0.01) {
        ax.save();
        ax.beginPath();
        ax.roundRect(0, 0, boxW, boxH, safeR);
        ax.clip();

        const poolSteps = 8;
        const span = Math.max(beam.len, 0.04);
        for (let j = poolSteps; j >= 0; j--) {
          const k = j / poolSteps;
          const [px, py] = pointOnRoundedRect(
            beam.pos - span * k,
            0.5,
            0.5,
            boxW - 1,
            boxH - 1,
            safeR
          );
          const poolRadius = lerp(92, 48, k) * (sending ? 0.85 : 1);
          const poolAlpha =
            beam.alpha *
            beam.glow *
            (isLight ? 0.18 : 0.24) *
            Math.pow(1 - k, 1.35);
          const poolColor = mixRgb(headColor, tailColor, k);
          const grad = ax.createRadialGradient(
            px,
            py,
            0,
            px,
            py,
            poolRadius
          );
          grad.addColorStop(0, rgba(poolColor, poolAlpha));
          grad.addColorStop(0.5, rgba(poolColor, poolAlpha * 0.35));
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

      // 2. Crisp Tapered Perimeter Rim Light Canvas
      lx.setTransform(dpr, 0, 0, dpr, 0, 0);
      lx.clearRect(0, 0, boxW + LINE_PAD * 2, boxH + LINE_PAD * 2);
      lx.lineCap = "round";

      if (beam.alpha > 0.01) {
        const steps = Math.max(10, Math.round((beam.len * perimeter) / 4));
        const rx = LINE_PAD + 0.5;
        const ry = LINE_PAD + 0.5;
        const rw = boxW - 1;
        const rh = boxH - 1;

        for (let j = 0; j < steps; j++) {
          const k0 = j / steps;
          const k1 = (j + 1) / steps;
          const [x0, y0] = pointOnRoundedRect(
            beam.pos - beam.len * k0,
            rx,
            ry,
            rw,
            rh,
            safeR
          );
          const [x1, y1] = pointOnRoundedRect(
            beam.pos - beam.len * k1,
            rx,
            ry,
            rw,
            rh,
            safeR
          );

          lx.beginPath();
          lx.moveTo(x0, y0);
          lx.lineTo(x1, y1);
          lx.strokeStyle = rgba(
            mixRgb(headColor, tailColor, k0),
            beam.alpha * Math.pow(1 - k0, 1.5)
          );
          lx.lineWidth = lerp(sending ? 2.4 : 2.0, 0.55, k0);
          lx.stroke();
        }

        // Luminous head dot + crisp white core
        const [hx, hy] = pointOnRoundedRect(
          beam.pos,
          rx,
          ry,
          rw,
          rh,
          safeR
        );
        const haloR = sending ? 7.5 : 5.5;
        const halo = lx.createRadialGradient(hx, hy, 0, hx, hy, haloR);
        halo.addColorStop(0, rgba(headColor, beam.alpha * 0.52));
        halo.addColorStop(1, rgba(headColor, 0));
        lx.fillStyle = halo;
        lx.beginPath();
        lx.arc(hx, hy, haloR, 0, Math.PI * 2);
        lx.fill();

        lx.fillStyle = rgba(headColor, beam.alpha);
        lx.beginPath();
        lx.arc(hx, hy, sending ? 2.0 : 1.6, 0, Math.PI * 2);
        lx.fill();

        lx.fillStyle = `rgba(255,255,255,${(beam.alpha * 0.92).toFixed(3)})`;
        lx.beginPath();
        lx.arc(hx, hy, 0.85, 0, Math.PI * 2);
        lx.fill();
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
      className="pointer-events-none absolute inset-0 z-[1]"
    >
      <canvas
        ref={auraCanvasRef}
        style={{ borderRadius }}
        className="pointer-events-none absolute inset-0 h-full w-full"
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
