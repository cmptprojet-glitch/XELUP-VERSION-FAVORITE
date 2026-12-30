"use client";

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { SidebarThemePresetId } from "../types/sidebarTheme";

export interface VortexNotificationItem {
  id: string;
  app: string;
  time: string;
  title: string;
  body: string;
  hue: [string, string];
  icon?: string;
  initials?: string;
  unread: boolean;
  onClick?: () => void;
}

export interface VortexNotificationsPanelProps {
  open: boolean;
  items: VortexNotificationItem[];
  isLight?: boolean;
  themePresetId?: SidebarThemePresetId;
  accentHex?: string;
  onMarkAllRead: () => void;
  onRestoreList?: () => void;
  onClose: () => void;
}

const SW = 344;
const CW = 316;
const CH = 76;
const GAP = 8;
const Y0 = 76;
const R = 2;

const cl = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const seg = (t: number, a: number, b: number) => cl((t - a) / (b - a));
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
const eo = (p: number) => 1 - Math.pow(1 - p, 3);
const eio = (p: number) =>
  p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;

function hexToRgb(h: string): [number, number, number] {
  const clean = /^#?([0-9a-f]{6})$/i.exec(h.trim());
  if (!clean) return [120, 130, 145];
  const s = clean[1];
  return [
    parseInt(s.slice(0, 2), 16),
    parseInt(s.slice(2, 4), 16),
    parseInt(s.slice(4, 6), 16),
  ];
}

function truncateText(
  c: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (c.measureText(text).width <= maxWidth) return text;
  let s = text;
  while (s.length > 1 && c.measureText(`${s}…`).width > maxWidth) {
    s = s.slice(0, -1);
  }
  return `${s}…`;
}

function drawRoundedRect(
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

interface ResolvedTheme {
  isLight: boolean;
  isMono: boolean;
  shellBg: string;
  titleColor: string;
  mutedColor: string;
  cardTop: string;
  cardBottom: string;
  cardTopRead: string;
  cardBottomRead: string;
  cardBorder: string;
  cardBorderRead: string;
  cardTitle: string;
  cardBody: string;
  cardMeta: string;
  accentHex: string;
  coreBg: string;
  coreRing: string;
  sparkFallback: [number, number, number];
  glowAlpha: number;
  glowEmptyAlpha: number;
}

function resolveVisualTheme(
  isLight: boolean,
  themePresetId: SidebarThemePresetId | undefined,
  accentHex: string | undefined
): ResolvedTheme {
  const isMono = themePresetId === "monochrome";
  if (isLight) {
    return {
      isLight: true,
      isMono,
      shellBg: "#ffffff",
      titleColor: "#12141a",
      mutedColor: "rgba(18, 20, 26, 0.58)",
      cardTop: isMono ? "#f4f4f5" : "#fbfbfc",
      cardBottom: isMono ? "#e8e8eb" : "#f1f2f5",
      cardTopRead: isMono ? "#f7f7f8" : "#f6f7f9",
      cardBottomRead: isMono ? "#efefef" : "#eceef2",
      cardBorder: "rgba(18, 20, 26, 0.11)",
      cardBorderRead: "rgba(18, 20, 26, 0.06)",
      cardTitle: "#12141a",
      cardBody: "rgba(18, 20, 26, 0.66)",
      cardMeta: "rgba(18, 20, 26, 0.5)",
      accentHex: isMono ? "#12141a" : accentHex || "#12141a",
      coreBg: "#f4f4f5",
      coreRing: "rgba(18, 20, 26, 0.55)",
      sparkFallback: isMono ? [40, 40, 46] : hexToRgb(accentHex || "#52525b"),
      glowAlpha: isMono ? 0.14 : 0.22,
      glowEmptyAlpha: isMono ? 0.09 : 0.14,
    };
  }
  return {
    isLight: false,
    isMono,
    shellBg: isMono ? "#09090b" : "#070709",
    titleColor: "#ffffff",
    mutedColor: "rgba(255, 255, 255, 0.58)",
    cardTop: isMono ? "#222226" : "#27272d",
    cardBottom: isMono ? "#111113" : "#15151a",
    cardTopRead: isMono ? "#18181b" : "#1d1d22",
    cardBottomRead: isMono ? "#0e0e10" : "#111115",
    cardBorder: isMono ? "rgba(255,255,255,0.13)" : "rgba(255,255,255,0.14)",
    cardBorderRead: "rgba(255,255,255,0.07)",
    cardTitle: "#ffffff",
    cardBody: "rgba(255,255,255,0.68)",
    cardMeta: "rgba(255,255,255,0.52)",
    accentHex: isMono ? "#ffffff" : accentHex || "#ededef",
    coreBg: "#050506",
    coreRing: "rgba(255,255,255,0.72)",
    sparkFallback: isMono ? [230, 230, 236] : hexToRgb(accentHex || "#d4d4d8"),
    glowAlpha: isMono ? 0.18 : 0.65,
    glowEmptyAlpha: isMono ? 0.1 : 0.34,
  };
}

function getEffectiveHue(
  n: VortexNotificationItem,
  _theme: ResolvedTheme
): [string, string] {
  // Always keep distinct category colors on notification icons even in monochrome mode
  return n.hue;
}

function renderCardCanvas(
  n: VortexNotificationItem,
  theme: ResolvedTheme
): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = CW * R;
  cv.height = CH * R;
  const c = cv.getContext("2d")!;
  c.scale(R, R);
  const [h1, h2] = getEffectiveHue(n, theme);

  drawRoundedRect(c, 0, 0, CW, CH, 18);
  c.save();
  c.clip();
  let g = c.createLinearGradient(0, 0, 0, CH);
  g.addColorStop(0, n.unread ? theme.cardTop : theme.cardTopRead);
  g.addColorStop(1, n.unread ? theme.cardBottom : theme.cardBottomRead);
  c.fillStyle = g;
  c.fillRect(0, 0, CW, CH);

  // Colored or monochrome glow rising softly from bottom edge
  c.save();
  c.translate(CW * 0.62, CH + 22);
  c.scale(1, 0.28);
  g = c.createRadialGradient(0, 0, 0, 0, 0, 260);
  const alphaHex = theme.isMono ? (theme.isLight ? "22" : "33") : theme.isLight ? "35" : "b0";
  const alphaHex2 = theme.isMono ? "0f" : theme.isLight ? "18" : "4d";
  g.addColorStop(0, `${h1}${alphaHex}`);
  g.addColorStop(0.45, `${h1}${alphaHex2}`);
  g.addColorStop(1, `${h2}00`);
  c.fillStyle = g;
  c.fillRect(-320, -320, 640, 640);
  c.restore();
  c.restore();

  // Hairline edge
  drawRoundedRect(c, 0.5, 0.5, CW - 1, CH - 1, 18);
  c.strokeStyle = n.unread ? theme.cardBorder : theme.cardBorderRead;
  c.lineWidth = 1;
  c.stroke();

  // Icon box
  if (n.initials) {
    g = c.createLinearGradient(12, 16, 46, 50);
    g.addColorStop(0, h1);
    g.addColorStop(1, h2);
    c.fillStyle = g;
    c.beginPath();
    c.arc(29, 34, 17, 0, Math.PI * 2);
    c.fill();
    c.font = '600 13.5px "Plus Jakarta Sans", "Inter", system-ui, sans-serif';
    c.fillStyle = "#fff";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(n.initials, 29, 35);
    c.textAlign = "left";
    c.textBaseline = "alphabetic";
  } else {
    g = c.createLinearGradient(12, 17, 46, 51);
    g.addColorStop(0, h1);
    g.addColorStop(1, h2);
    c.fillStyle = g;
    drawRoundedRect(c, 12, 18, 34, 34, 10);
    c.fill();
    if (n.icon) {
      c.save();
      c.translate(18.5, 24.5);
      c.scale(0.88, 0.88);
      c.strokeStyle = "#fff";
      c.lineWidth = 2.1;
      c.lineCap = "round";
      c.lineJoin = "round";
      c.stroke(new Path2D(n.icon));
      c.restore();
    }
  }

  // Category & timestamp
  c.font = '600 10px "Plus Jakarta Sans", "Inter", system-ui, sans-serif';
  c.fillStyle = theme.cardMeta;
  c.fillText(n.app.toUpperCase(), 56, 23);

  c.font = '500 10px "Plus Jakarta Sans", "Inter", system-ui, sans-serif';
  c.textAlign = "right";
  c.fillText(n.time, CW - 14, 23);
  c.textAlign = "left";

  // Unread dot vs explicit read badge ("Lue")
  if (n.unread) {
    c.fillStyle = theme.isMono
      ? theme.isLight
        ? "#12141a"
        : "#ffffff"
      : h1;
    c.beginPath();
    c.arc(CW - 15, 42, 3, 0, Math.PI * 2);
    c.fill();
  } else {
    const badgeW = 38;
    const badgeH = 16;
    const badgeX = CW - 14 - badgeW;
    const badgeY = 31;
    drawRoundedRect(c, badgeX, badgeY, badgeW, badgeH, 8);
    c.fillStyle = theme.isLight
      ? "rgba(18, 20, 26, 0.08)"
      : "rgba(255, 255, 255, 0.09)";
    c.fill();
    c.strokeStyle = theme.isLight
      ? "rgba(18, 20, 26, 0.14)"
      : "rgba(255, 255, 255, 0.16)";
    c.lineWidth = 0.8;
    c.stroke();

    c.font = '600 9px "Plus Jakarta Sans", "Inter", system-ui, sans-serif';
    c.fillStyle = theme.cardMeta;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("✓ Lue", badgeX + badgeW / 2, badgeY + badgeH / 2 + 0.3);
    c.textAlign = "left";
    c.textBaseline = "alphabetic";
  }

  // Title & subtitle
  c.font = '600 13.5px "Plus Jakarta Sans", "Inter", system-ui, sans-serif';
  c.fillStyle = theme.cardTitle;
  c.fillText(truncateText(c, n.title, n.unread ? CW - 84 : CW - 108), 56, 43);

  c.font = '400 11.5px "Plus Jakarta Sans", "Inter", system-ui, sans-serif';
  c.fillStyle = theme.cardBody;
  c.fillText(truncateText(c, n.body, CW - 72), 56, 60);

  return cv;
}

function drawSwirl(
  ctx: CanvasRenderingContext2D,
  img: HTMLCanvasElement,
  x: number,
  y: number,
  p: number,
  V: [number, number]
) {
  const nx = 44;
  const ny = 12;
  const tw = CW / nx;
  const th = CH / ny;
  let rmax = 0;
  for (let a = 0; a < 4; a++) {
    const px = x + (a & 1) * CW;
    const py = y + (a >> 1) * CH;
    rmax = Math.max(rmax, Math.hypot(px - V[0], py - V[1]));
  }
  const rmin = Math.max(
    0,
    Math.min(
      Math.abs(y + CH - V[1]),
      Math.hypot(x + CW / 2 - V[0], y + CH - V[1])
    )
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
        gx * tw * R,
        gy * th * R,
        tw * R,
        th * R,
        -tw / 2,
        -th / 2,
        tw,
        th
      );
      ctx.restore();
    }
  }
}

function drawSparks(
  ctx: CanvasRenderingContext2D,
  hueHex: string,
  p: number,
  V: [number, number],
  theme: ResolvedTheme
) {
  if (p <= 0 || p >= 1) return;
  const c = hexToRgb(hueHex);
  ctx.save();
  ctx.globalCompositeOperation = theme.isLight ? "source-over" : "lighter";
  for (let k = 0; k < 28; k++) {
    const s = (p * 1.6 + k * 0.061) % 1;
    const fade = Math.sin(Math.PI * cl(p * 1.3));
    const r0 = 48 + ((k * 37) % 115);
    const a0 = k * 2.39;
    const r = r0 * Math.pow(1 - s, 1.6);
    const a = a0 - s * 5.5;
    ctx.fillStyle = `rgba(${c},${((theme.isLight ? 0.55 : 0.78) * fade * (1 - s)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(
      V[0] + Math.cos(a) * r,
      V[1] + Math.sin(a) * r * 0.8,
      1.5 * (1 - s) + 0.5,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
  ctx.restore();
}

function drawCore(
  ctx: CanvasRenderingContext2D,
  V: [number, number],
  size: number,
  cols: [number, number, number][],
  t: number,
  strength: number,
  theme: ResolvedTheme
) {
  if (size < 0.5) return;
  ctx.save();
  ctx.globalCompositeOperation = theme.isLight ? "source-over" : "lighter";
  const halo = ctx.createRadialGradient(
    V[0],
    V[1],
    size * 0.6,
    V[0],
    V[1],
    size * 4
  );
  const cm = cols.length ? cols[cols.length - 1] : theme.sparkFallback;
  halo.addColorStop(0, `rgba(${cm},${(theme.isLight ? 0.2 : 0.38) * strength})`);
  halo.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(V[0], V[1], size * 4, 0, Math.PI * 2);
  ctx.fill();
  for (let k = 0; k < 56; k++) {
    const rr0 = size * (1.05 + (((k * 53) % 100) / 100) * 1.55);
    const sp = 3.2 / (rr0 / size);
    const a = k * 1.7 + t * sp;
    const col = cols.length ? cols[k % cols.length] : theme.sparkFallback;
    ctx.strokeStyle = `rgba(${col},${(
      (theme.isLight ? 0.42 : 0.5) *
      strength *
      (1.4 - rr0 / size / 2)
    ).toFixed(3)})`;
    ctx.lineWidth = 0.85 + (k % 3) * 0.45;
    ctx.beginPath();
    ctx.ellipse(V[0], V[1], rr0, rr0 * 0.82, -0.3, a, a + 0.55 + (k % 5) * 0.12);
    ctx.stroke();
  }
  ctx.restore();

  const core = ctx.createRadialGradient(V[0], V[1], 0, V[0], V[1], size * 1.1);
  core.addColorStop(0, theme.coreBg);
  core.addColorStop(0.82, theme.coreBg);
  core.addColorStop(1, theme.isLight ? "rgba(244,244,245,0)" : "rgba(0,0,0,0)");
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(V[0], V[1], size * 1.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = theme.coreRing;
  ctx.globalAlpha = strength;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(V[0], V[1], size * 1.02, size * 0.86, -0.3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function drawWallpaper(
  b: CanvasRenderingContext2D,
  height: number,
  top: [number, number, number],
  top2: [number, number, number],
  gl: number,
  theme: ResolvedTheme
) {
  b.fillStyle = theme.shellBg;
  b.fillRect(0, 0, SW, height);
  b.save();
  b.translate(SW / 2, -24);
  b.scale(1.3, 1);
  const g = b.createRadialGradient(0, 0, 0, 0, 0, 320);
  g.addColorStop(0, `rgba(${top},${gl})`);
  g.addColorStop(0.45, `rgba(${top2},${0.6 * gl})`);
  g.addColorStop(0.85, "rgba(0,0,0,0)");
  b.fillStyle = g;
  b.fillRect(-340, -40, 680, height);
  b.restore();
}

function formatCountLabel(unread: number, totalDisplayed = 0): string {
  if (unread > 0) {
    return unread === 1 ? "1 nouvelle" : `${unread} nouvelles`;
  }
  if (totalDisplayed > 0) {
    return totalDisplayed === 1
      ? "1 notification · lue"
      : `${totalDisplayed} notifications · lues`;
  }
  return "Aucune notification";
}

type RollingEl = HTMLElement & { __k?: string; __ch?: [HTMLElement, boolean][] };
function rollInto(el: RollingEl, a: string, b: string, p: number) {
  const key = `${a}|${b}`;
  if (el.__k !== key) {
    el.__k = key;
    el.textContent = "";
    el.__ch = [];
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const x = a[i] || "";
      const y = b[i] || "";
      const w = document.createElement("span");
      w.className = "vx-ch";
      const s1 = document.createElement("span");
      const s2 = document.createElement("span");
      s1.textContent = x === " " ? "\u00A0" : x;
      s2.textContent = y === " " ? "\u00A0" : y;
      s2.style.position = "relative";
      if (x === y) {
        s1.style.display = "none";
      } else {
        s1.style.position = "absolute";
        s1.style.left = "0";
        s1.style.right = "0";
      }
      w.appendChild(s1);
      w.appendChild(s2);
      el.appendChild(w);
      el.__ch.push([w, x !== y]);
    }
  }
  el.__ch?.forEach(([w, changed], i) => {
    if (!changed) return;
    const q = eo(cl(p * 1.4 - i * 0.06));
    const first = w.children[0] as HTMLElement;
    const second = w.children[1] as HTMLElement;
    first.style.transform = `translateY(${-q * 100}%)`;
    first.style.opacity = String(1 - q);
    second.style.transform = `translateY(${(1 - q) * 100}%)`;
    second.style.opacity = String(q);
  });
}

const STYLE_ID = "vortex-notifications-styles-v2";
const SCOPED_CSS = `
.vx-shell {
  position: relative;
  width: 344px;
  max-width: calc(100vw - 24px);
  border-radius: 26px;
  overflow: hidden;
  font-family: "Plus Jakarta Sans", "Inter", system-ui, sans-serif;
}
.vx-shell-dark {
  background: #070709;
  color: #fff;
  box-shadow:
    0 1px 0 0 rgba(255,255,255,0.12) inset,
    0 0 0 1px rgba(255,255,255,0.12),
    0 24px 64px -18px rgba(0, 0, 0, 0.88);
}
.vx-shell-light {
  background: #ffffff;
  color: #12141a;
  box-shadow:
    0 0 0 1px rgba(18,20,26,0.1),
    0 22px 54px -18px rgba(18, 20, 26, 0.28);
}
.vx-title {
  position: absolute;
  left: 18px;
  top: 18px;
  font-size: 16px;
  line-height: 20px;
  font-weight: 700;
  letter-spacing: -0.02em;
  z-index: 6;
}
.vx-count {
  position: absolute;
  left: 18px;
  top: 40px;
  font-size: 12px;
  line-height: 16px;
  font-weight: 500;
  display: flex;
  white-space: nowrap;
  z-index: 6;
}
.vx-ch {
  position: relative;
  display: inline-block;
  overflow: hidden;
  text-align: center;
  vertical-align: top;
}
.vx-pill {
  position: absolute;
  left: 172px;
  bottom: 16px;
  width: 148px;
  height: 38px;
  margin-left: -74px;
  border-radius: 19px;
  border: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  font-size: 12.5px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  z-index: 8;
  transition: background-color 150ms ease;
}
.vx-shell-dark .vx-pill {
  background: rgba(255, 255, 255, 0.1);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.14);
  color: #fff;
}
.vx-shell-dark .vx-pill:hover {
  background: rgba(255, 255, 255, 0.17);
}
.vx-shell-light .vx-pill {
  background: rgba(18, 20, 26, 0.065);
  box-shadow: inset 0 0 0 1px rgba(18, 20, 26, 0.12);
  color: #12141a;
}
.vx-shell-light .vx-pill:hover {
  background: rgba(18, 20, 26, 0.12);
}
.vx-ring {
  position: absolute;
  left: -3px;
  top: -3px;
  width: 154px;
  height: 44px;
  overflow: visible;
  pointer-events: none;
}
.vx-fill {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 0;
  border-radius: 19px;
  pointer-events: none;
}
.vx-shell-dark .vx-fill {
  background: rgba(255, 255, 255, 0.14);
}
.vx-shell-light .vx-fill {
  background: rgba(18, 20, 26, 0.1);
}
.vx-empty {
  position: absolute;
  left: 0;
  right: 0;
  text-align: center;
  z-index: 7;
  pointer-events: none;
}
.vx-empty b {
  display: block;
  font-size: 16.5px;
  line-height: 22px;
  font-weight: 700;
  letter-spacing: -0.02em;
}
.vx-empty span {
  display: block;
  margin-top: 4px;
  font-size: 12px;
  line-height: 16px;
}
.vx-empty em {
  display: inline-block;
  margin-top: 12px;
  font-style: normal;
  font-size: 11.5px;
  line-height: 15px;
  font-weight: 600;
  padding: 6px 12px;
  border-radius: 14px;
  pointer-events: auto;
  cursor: pointer;
}
.vx-shell-dark .vx-empty em {
  color: rgba(255, 255, 255, 0.72);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.16);
}
.vx-shell-dark .vx-empty em:hover {
  background: rgba(255, 255, 255, 0.1);
  color: #fff;
}
.vx-shell-light .vx-empty em {
  color: rgba(18, 20, 26, 0.74);
  box-shadow: inset 0 0 0 1px rgba(18, 20, 26, 0.14);
}
.vx-shell-light .vx-empty em:hover {
  background: rgba(18, 20, 26, 0.06);
  color: #12141a;
}
`;

function ensureStyles() {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = SCOPED_CSS;
  document.head.appendChild(style);
}

export const VortexNotificationsPanel: React.FC<VortexNotificationsPanelProps> = ({
  open,
  items,
  isLight = false,
  themePresetId,
  accentHex,
  onMarkAllRead,
  onRestoreList,
  onClose,
}) => {
  useLayoutEffect(() => {
    ensureStyles();
  }, []);

  const theme = useMemo(
    () => resolveVisualTheme(isLight, themePresetId, accentHex),
    [isLight, themePresetId, accentHex]
  );

  const visibleItems = useMemo(() => items.slice(0, 5), [items]);
  const count = visibleItems.length;
  const totalUnread = useMemo(
    () => items.filter((i) => i.unread).length,
    [items]
  );
  // Display count falls back cleanly: always show real unread count
  const panelHeight = Math.max(
    280,
    Math.min(540, Y0 + Math.max(2, count) * (CH + GAP) + 66)
  );
  const V_EAT: [number, number] = [SW / 2, panelHeight - 36];
  const V_ORB: [number, number] = [SW / 2, panelHeight * 0.42];

  const bgRef = useRef<HTMLCanvasElement>(null);
  const fxRef = useRef<HTMLCanvasElement>(null);
  const countRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLButtonElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const ringRectRef = useRef<SVGRectElement>(null);
  const emptyRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const artRef = useRef<HTMLCanvasElement[]>([]);
  const rafRef = useRef<number>(0);

  const [mode, setMode] = useState<"idle" | "clearing" | "cleared">("idle");
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const prevCountLabelRef = useRef(formatCountLabel(totalUnread, visibleItems.length));
  const itemsSignature = visibleItems
    .map((i) => `${i.id}:${i.unread ? 1 : 0}:${i.title}`)
    .join("|");

  // Keep counter label strictly synced whenever unread or visible count changes in idle/cleared state
  useEffect(() => {
    if (!open || mode === "clearing") return;
    const targetText =
      mode === "cleared"
        ? formatCountLabel(0, 0)
        : formatCountLabel(totalUnread, visibleItems.length);
    const el = countRef.current;
    if (el) {
      el.textContent = targetText;
      (el as RollingEl).__k = undefined;
    }
    prevCountLabelRef.current = targetText;
  }, [open, totalUnread, visibleItems.length, mode]);

  // Pre-render cards when items or theme change
  useEffect(() => {
    if (!open) return;
    artRef.current = visibleItems.map((item) => renderCardCanvas(item, theme));
    if (modeRef.current !== "clearing") {
      setMode(items.length === 0 ? "cleared" : "idle");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, items.length, itemsSignature, theme]);

  const drawFrame = (
    t: number,
    phase: "idle" | "clearing" | "cleared",
    animElapsed = 0
  ) => {
    const bg = bgRef.current?.getContext("2d");
    const fx = fxRef.current?.getContext("2d");
    if (!bg || !fx) return;

    const list = visibleItems;
    const n = list.length;
    const arts = artRef.current;

    const durEat = 0.62;
    const startAt = (j: number) => 0.08 + j * 0.28;
    const endEat = n > 0 ? startAt(n - 1) + durEat : 0;

    const T_HOLD = 0.28;
    const T_OPEN = 0.5;
    const T_RISE0 = T_OPEN + endEat;
    const T_RISE1 = T_RISE0 + 0.44;

    let eatClock = 0;
    let openAmt = 0;
    let riseAmt = 0;
    let holdProg = 0;
    let pinch = 0;

    if (phase === "clearing") {
      holdProg = seg(animElapsed, 0, T_HOLD);
      pinch = eio(seg(animElapsed, T_HOLD - 0.04, T_OPEN));
      openAmt = eio(seg(animElapsed, T_HOLD, T_OPEN));
      eatClock = Math.max(0, Math.min(endEat, animElapsed - T_OPEN));
      riseAmt = eio(seg(animElapsed, T_RISE0, T_RISE1));
    } else if (phase === "cleared") {
      openAmt = 1;
      riseAmt = 1;
      pinch = 1;
      eatClock = endEat;
    }

    const order = (i: number) => n - 1 - i;
    const eatP = (i: number) =>
      seg(eatClock, startAt(order(i)), startAt(order(i)) + durEat);
    const fallen = (i: number) => {
      let f = 0;
      for (let k = i + 1; k < n; k++) {
        const s = startAt(order(k));
        f += eio(seg(eatClock, s + 0.16, s + 0.52));
      }
      return f;
    };

    const V: [number, number] = [
      lerp(V_EAT[0], V_ORB[0], riseAmt),
      lerp(V_EAT[1], V_ORB[1], riseAmt),
    ];

    const eatenCols: [number, number, number][] = [];
    for (let i = n - 1; i >= 0; i--) {
      if (eatP(i) > 0.48) {
        eatenCols.push(hexToRgb(getEffectiveHue(list[i], theme)[0]));
      }
    }
    const swallowing = list.some((_, i) => {
      const p = eatP(i);
      return p > 0 && p < 1;
    });
    const coreSize =
      phase === "idle"
        ? 0
        : openAmt * (8 + eatenCols.length * 1.8 + (swallowing ? 2.5 : 0) + riseAmt * 11);

    const remaining = list
      .map((item, i) => ({ item, i }))
      .filter(({ i }) => eatP(i) < 0.6);

    const topHue = remaining.length
      ? getEffectiveHue(remaining[0].item, theme)
      : null;
    const topColor = theme.isMono
      ? theme.sparkFallback
      : topHue
        ? hexToRgb(topHue[0])
        : eatenCols.length
          ? eatenCols[eatenCols.length - 1]
          : theme.sparkFallback;
    const topColor2 = theme.isMono
      ? theme.isLight
        ? ([160, 160, 168] as [number, number, number])
        : ([64, 64, 72] as [number, number, number])
      : topHue
        ? hexToRgb(topHue[1])
        : theme.sparkFallback;

    bg.setTransform(R, 0, 0, R, 0, 0);
    drawWallpaper(
      bg,
      panelHeight,
      topColor,
      topColor2,
      remaining.length ? theme.glowAlpha : theme.glowEmptyAlpha,
      theme
    );

    fx.setTransform(R, 0, 0, R, 0, 0);
    fx.clearRect(0, 0, SW, panelHeight);

    for (let i = 0; i < n; i++) {
      const p = eatP(i);
      if (p >= 1 || !arts[i]) continue;
      const y = Y0 + (i + fallen(i)) * (CH + GAP);
      const x = (SW - CW) / 2;
      const s = startAt(order(i));
      const pre = eio(seg(eatClock, s - 0.25, s)) * (eatClock > 0 ? 1 : 0);
      const lean = openAmt * (1.8 + i * 0.9) + pre * 10;
      if (p <= 0) {
        fx.save();
        fx.translate(x + CW / 2, y + CH / 2 + lean);
        fx.rotate(pre * 0.018 * (i % 2 ? 1 : -1));
        fx.scale(1 - pre * 0.02, 1 + pre * 0.04);
        fx.drawImage(arts[i], -CW / 2, -CH / 2, CW, CH);
        fx.restore();
      } else {
        drawSwirl(fx, arts[i], x, y + lean, p, V);
      }
    }

    for (let i = 0; i < n; i++) {
      drawSparks(fx, getEffectiveHue(list[i], theme)[0], eatP(i), V, theme);
    }

    drawCore(fx, V, coreSize, eatenCols, t, openAmt, theme);

    const pill = pillRef.current;
    const fill = fillRef.current;
    const ringRect = ringRectRef.current;
    const empty = emptyRef.current;
    const countEl = countRef.current;
    const lbl = labelRef.current;

    if (pill) {
      pill.style.opacity = (1 - pinch).toFixed(3);
      pill.style.pointerEvents = phase === "idle" && n > 0 ? "auto" : "none";
      pill.style.transform = `scale(${(
        (1 - 0.04 * (holdProg > 0 && holdProg < 1 ? 1 : 0)) *
        lerp(1, 0.14, pinch)
      ).toFixed(3)})`;
    }
    if (ringRect) {
      ringRect.style.strokeDashoffset = (380 * (1 - eio(holdProg))).toFixed(1);
    }
    if (fill) {
      fill.style.width = `${(eio(holdProg) * 100).toFixed(1)}%`;
    }
    if (lbl) {
      const targetText =
        phase === "clearing" && holdProg > 0.1 ? "Lecture…" : "Tout lire";
      if (lbl.textContent !== targetText) lbl.textContent = targetText;
    }
    if (empty) {
      const eIn =
        phase === "cleared"
          ? 1
          : phase === "clearing"
            ? eo(seg(animElapsed, T_RISE0 + 0.08, T_RISE1 + 0.15))
            : 0;
      empty.style.opacity = eIn.toFixed(3);
      empty.style.transform = `translateY(${((1 - eIn) * 10).toFixed(1)}px)`;
      empty.style.pointerEvents = eIn > 0.5 ? "auto" : "none";
    }
    if (countEl && phase === "clearing") {
      const eatenUnread = list.filter(
        (item, i) => item.unread && eatP(i) >= 0.85
      ).length;
      const unreadRemaining = Math.max(0, totalUnread - eatenUnread);
      const nextText = formatCountLabel(unreadRemaining, Math.max(0, n - list.filter((_, i) => eatP(i) >= 0.85).length));
      if (nextText !== prevCountLabelRef.current) {
        rollInto(countEl as RollingEl, prevCountLabelRef.current, nextText, 1);
        prevCountLabelRef.current = nextText;
      }
    }
  };

  useEffect(() => {
    if (!open || mode === "clearing") return;
    if (mode === "idle") {
      drawFrame(0, "idle");
      return;
    }
    let disposed = false;
    const t0 = performance.now() / 1000;
    const tick = (now: number) => {
      if (disposed) return;
      drawFrame(now / 1000 - t0, "cleared");
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      disposed = true;
      cancelAnimationFrame(rafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode, items.length, itemsSignature, panelHeight, theme]);

  const handleMarkAllRead = () => {
    if (modeRef.current !== "idle" || visibleItems.length === 0) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      onMarkAllRead();
      setMode("cleared");
      return;
    }

    setMode("clearing");
    const n = visibleItems.length;
    const endEat = n > 0 ? 0.08 + (n - 1) * 0.28 + 0.62 : 0;
    const totalDur = 0.5 + endEat + 0.52;
    const t0 = performance.now() / 1000;

    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    const tick = (now: number) => {
      const elapsed = now / 1000 - t0;
      drawFrame(elapsed, "clearing", elapsed);
      if (elapsed >= totalDur) {
        onMarkAllRead();
        setMode("cleared");
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (mode !== "idle" || visibleItems.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleY = panelHeight / Math.max(1, rect.height);
    const localY = (e.clientY - rect.top) * scaleY;
    for (let i = 0; i < visibleItems.length; i++) {
      const top = Y0 + i * (CH + GAP);
      if (localY >= top && localY <= top + CH) {
        visibleItems[i].onClick?.();
        return;
      }
    }
  };

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  if (!open) return null;

  return (
    <div
      className={`vx-shell ${isLight ? "vx-shell-light" : "vx-shell-dark"}`}
      style={{ height: panelHeight }}
      role="dialog"
      aria-label="Notifications"
    >
      <canvas
        ref={bgRef}
        width={SW * R}
        height={panelHeight * R}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
      />
      <div className="vx-title" style={{ color: theme.titleColor }}>
        Notifications
      </div>
      <div ref={countRef} className="vx-count" style={{ color: theme.mutedColor }}>
        {formatCountLabel(totalUnread, visibleItems.length)}
      </div>

      {/* Close button */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Fermer les notifications"
        className={`absolute top-4 right-4 z-10 inline-flex size-7 cursor-pointer items-center justify-center rounded-full transition-colors ${
          isLight
            ? "bg-black/[0.06] text-[#12141a]/70 hover:bg-black/[0.12] hover:text-[#12141a]"
            : "bg-white/10 text-white/75 hover:bg-white/20 hover:text-white"
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          className="size-3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        >
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>

      {/* Interactive cards & vortex swirl canvas */}
      <canvas
        ref={fxRef}
        width={SW * R}
        height={panelHeight * R}
        onClick={handleCanvasClick}
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          zIndex: 5,
          cursor:
            mode === "idle" && visibleItems.length > 0 ? "pointer" : "default",
        }}
      />

      {/* Empty / "Tout est lu" state */}
      <div
        ref={emptyRef}
        className="vx-empty"
        style={{
          top: V_ORB[1] + 42,
          opacity: mode === "cleared" ? 1 : 0,
        }}
      >
        <b style={{ color: theme.titleColor }}>Tout est lu</b>
        <span style={{ color: theme.mutedColor }}>
          {items.length > 0
            ? `${items.length} notification${items.length > 1 ? "s" : ""} balayée${items.length > 1 ? "s" : ""}`
            : "Aucune alerte en attente"}
        </span>
        {items.length > 0 && (
          <em
            role="button"
            tabIndex={0}
            onClick={() => {
              onRestoreList?.();
              setMode("idle");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onRestoreList?.();
                setMode("idle");
              }
            }}
          >
            Réafficher la liste
          </em>
        )}
      </div>

      {/* Bottom glass pill "Tout lire" */}
      {visibleItems.length > 0 && (
        <button
          ref={pillRef}
          type="button"
          onClick={handleMarkAllRead}
          className="vx-pill"
          aria-label="Tout marquer comme lu"
        >
          <div ref={fillRef} className="vx-fill" />
          <svg className="vx-ring" viewBox="0 0 154 44">
            <rect
              ref={ringRectRef}
              x="2"
              y="2"
              width="150"
              height="40"
              rx="20"
              fill="none"
              stroke={isLight ? "rgba(18,20,26,0.8)" : "rgba(255,255,255,0.92)"}
              strokeWidth="2.2"
              strokeDasharray="380"
              strokeDashoffset="380"
            />
          </svg>
          <svg
            viewBox="0 0 24 24"
            className="size-3.5 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <path d="M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5M12 11a1 1 0 1 0 1 1" />
          </svg>
          <span ref={labelRef}>Tout lire</span>
        </button>
      )}
    </div>
  );
};

export default VortexNotificationsPanel;
