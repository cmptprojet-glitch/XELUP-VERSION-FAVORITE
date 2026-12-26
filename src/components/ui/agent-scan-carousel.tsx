"use client";

import * as React from "react";
import { formatPlainTextOffline } from "../../lib/offlineDocFormatter";

export interface AgentScanPageItem {
  id: string;
  pageNumber: number;
  totalPages: number;
  label: string;
  fileName?: string;
  previewUrl?: string;
  isPdf?: boolean;
  sizeLabel?: string;
  /** Structured / transcribed text revealed on the left side of the scanner beam. */
  transcribedText: string;
  /** Structural diagnostics shown in the secondary mono column. */
  notes?: string[];
  /** Total letters/characters in the target or transcribed page. */
  letterCount?: number;
}

export interface AgentScanCarouselProps {
  pages: AgentScanPageItem[];
  counterLabel?: string;
  /** Live overall transcription status; when scanning, cards auto-reveal and stream letters. */
  isScanning?: boolean;
  /** When true, stops the automatic beam/drift animation cleanly (e.g. after scan finishes). */
  paused?: boolean;
  /** Live cumulative letters transcribed across the document while scanning. */
  liveLettersCount?: number;
  /** Live overall progress 0..100 while scanning. */
  livePercent?: number;
  /** Drift speed in px per second at full size. */
  speed?: number;
  /** Beam, pixels and counter pill accent color. */
  accent?: string;
  /** Container height; must be a definite length. */
  height?: string;
  isLight?: boolean;
  className?: string;
}

const CARD_W = 800;
const CARD_H = 500;
const GAP = 76;
const PITCH = CARD_W + GAP;
const STAGE_H = 580;
const CARD_TOP = 44;

export function wrap(x: number, period: number): number {
  return ((x % period) + period) % period;
}

export function slotX(
  i: number,
  offset: number,
  pitch: number,
  period: number
): number {
  return wrap(i * pitch + offset + pitch, period) - pitch;
}

export function scanProgress(
  scanX: number,
  cardX: number,
  cardW: number
): number {
  if (scanX < cardX || scanX > cardX + cardW) return -1;
  return (scanX - cardX) / cardW;
}

export function relaxVelocity(
  v: number,
  base: number,
  dt: number,
  tau: number
): number {
  return base + (v - base) * Math.exp(-dt / tau);
}

export function fitScale(stageW: number, availH: number): number {
  const byW = Math.max(280, stageW - 32) / CARD_W;
  const byH = Math.max(240, availH) / STAGE_H;
  return Math.max(0.32, Math.min(1, byW, byH));
}

function countReadableLetters(text: string): number {
  return text.replace(/\s+/g, "").length;
}

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  cream: boolean;
};

const reducedMotion = () =>
  typeof window !== "undefined" &&
  Boolean(window.matchMedia) &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const buildScopedCss = (isLight: boolean) => `
.asc-root{position:relative;width:100%;overflow:hidden;border-radius:22px;background:${
  isLight
    ? "radial-gradient(circle at 50% 42%,rgba(216,252,59,0.08),transparent 60%),#f6f4ee"
    : "radial-gradient(circle at 50% 42%,rgba(216,252,59,0.07),transparent 62%),#121318"
};color:${
  isLight ? "#12141a" : "#f4f4f6"
};display:flex;flex-direction:column;justify-content:center;font-family:Inter,ui-sans-serif,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
.asc-gridlines{position:absolute;inset:0;pointer-events:none;opacity:${
  isLight ? ".36" : ".22"
};-webkit-mask-image:radial-gradient(circle at 50% 50%,#000 0,rgba(0,0,0,.55) 55%,transparent 90%);mask-image:radial-gradient(circle at 50% 50%,#000 0,rgba(0,0,0,.55) 55%,transparent 90%)}
.asc-stage{position:relative;z-index:1;width:100%;flex:none;cursor:grab;touch-action:pan-y;-webkit-user-select:none;user-select:none;outline:none}
.asc-stage[data-drag='1']{cursor:grabbing}
.asc-stage:focus-visible{outline:2px solid var(--asc-accent);outline-offset:4px}
.asc-fade{position:absolute;inset:0;-webkit-mask-image:linear-gradient(to right,transparent 0,#000 5%,#000 95%,transparent 100%);mask-image:linear-gradient(to right,transparent 0,#000 5%,#000 95%,transparent 100%)}
.asc-card{position:absolute;left:0;top:0;width:800px;height:500px;transform-origin:0 0;will-change:transform}
.asc-face{position:absolute;inset:0;border-radius:30px;overflow:hidden;will-change:clip-path;border:1px solid ${
  isLight ? "rgba(18,20,26,0.12)" : "rgba(255,255,255,0.14)"
};background:${isLight ? "#ffffff" : "#1a1c24"};box-shadow:0 22px 48px rgba(0,0,0,${
  isLight ? "0.14" : "0.45"
})}
.asc-face img{max-width:none;display:block}
.asc-code{position:absolute;inset:0;border-radius:30px;overflow:hidden;will-change:clip-path;display:flex;font-family:'IBM Plex Mono',ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12.5px;line-height:18px;white-space:pre-wrap;padding:24px 26px;box-sizing:border-box;border:1px solid ${
  isLight ? "rgba(18,20,26,0.10)" : "rgba(255,255,255,0.12)"
};background:${
  isLight
    ? "linear-gradient(145deg,#ffffff 0%,#f7f8fb 100%)"
    : "linear-gradient(145deg,#171922 0%,#101218 100%)"
};box-shadow:0 22px 48px rgba(0,0,0,${isLight ? "0.10" : "0.42"})}
.asc-code-main{width:468px;flex:none;padding-right:20px;box-sizing:border-box;overflow:hidden;color:${
  isLight ? "rgba(18,20,26,0.88)" : "rgba(244,244,248,0.88)"
}}
.asc-code-notes{width:276px;flex:none;border-left:1px dashed ${
  isLight ? "rgba(18,20,26,0.12)" : "rgba(255,255,255,0.14)"
};padding-left:18px;box-sizing:border-box;overflow:hidden;color:${
  isLight ? "rgba(18,20,26,0.52)" : "rgba(255,255,255,0.48)"
}}
.asc-canvas{position:absolute;left:0;top:0;pointer-events:none;z-index:3}
.asc-meter{position:absolute;z-index:4;display:flex;flex-direction:column;align-items:center;pointer-events:none;transform:translateX(-50%)}
.asc-meter-label{font-size:12px;line-height:18px;font-weight:600;white-space:nowrap;margin-bottom:7px;letter-spacing:.01em;color:${
  isLight ? "rgba(18,20,26,0.68)" : "rgba(244,244,248,0.72)"
}}
.asc-pill{display:flex;align-items:center;gap:20px;height:32px;padding:6px 16px;box-sizing:border-box;border-radius:999px;background:var(--asc-accent);box-shadow:0 0 26px 0 var(--asc-glow);color:#2d4000;white-space:nowrap}
.asc-pill-n{font-family:'IBM Plex Mono',ui-monospace,monospace;font-size:13.5px;line-height:20px;font-weight:600;min-width:10ch;font-variant-numeric:tabular-nums}
.asc-pill-p{font-size:12px;line-height:20px;font-weight:800;font-variant-numeric:tabular-nums}
.asc-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
`;

function PageSourceFace({
  page,
  isLight,
}: {
  page: AgentScanPageItem;
  isLight: boolean;
}) {
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        background: isLight ? "#f8f9fc" : "#181a22",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Top badge bar */}
      <div
        style={{
          height: 44,
          padding: "0 20px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderBottom: isLight
            ? "1px solid rgba(18,20,26,0.08)"
            : "1px solid rgba(255,255,255,0.08)",
          background: isLight ? "rgba(255,255,255,0.9)" : "rgba(20,22,30,0.92)",
          fontSize: 12,
          fontWeight: 600,
          color: isLight ? "#12141a" : "#f4f4f6",
        }}
      >
        <span style={{ maxWidth: 460, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          Original · {page.fileName || page.label}
        </span>
        <span
          style={{
            fontFamily: "ui-monospace, monospace",
            fontSize: 11,
            padding: "3px 9px",
            borderRadius: 999,
            background: isLight ? "rgba(18,20,26,0.07)" : "rgba(255,255,255,0.1)",
          }}
        >
          Page {page.pageNumber} / {page.totalPages}
        </span>
      </div>

      {/* Page Visual Area */}
      <div
        style={{
          position: "relative",
          flex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 18,
          overflow: "hidden",
          background: isLight
            ? "linear-gradient(160deg,#eef1f6 0%,#e5e9f1 100%)"
            : "linear-gradient(160deg,#15171e 0%,#101218 100%)",
        }}
      >
        {page.previewUrl && !page.isPdf ? (
          <img
            src={page.previewUrl}
            alt={page.label}
            draggable={false}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "contain",
              borderRadius: 14,
              background: "#ffffff",
              boxShadow: "0 8px 26px rgba(0,0,0,0.18)",
            }}
          />
        ) : (
          <div
            style={{
              width: 320,
              height: 410,
              borderRadius: 14,
              background: "#ffffff",
              color: "#12141a",
              padding: "24px 26px",
              boxShadow: "0 14px 36px rgba(0,0,0,0.22)",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              border: "1px solid rgba(18,20,26,0.08)",
            }}
          >
            <div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: 16,
                  paddingBottom: 10,
                  borderBottom: "1px solid #e5e7eb",
                }}
              >
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 800,
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                    color: "#dc2626",
                    background: "#fee2e2",
                    padding: "3px 8px",
                    borderRadius: 6,
                  }}
                >
                  {page.isPdf ? "PDF SOURCE" : "DOCUMENT"}
                </span>
                <span style={{ fontSize: 11, color: "#6b7280", fontFamily: "ui-monospace, monospace" }}>
                  p.{page.pageNumber}
                </span>
              </div>
              <div style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.35, marginBottom: 14 }}>
                {page.fileName || page.label}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {[92, 84, 96, 72, 88, 79, 90, 64].map((w, idx) => (
                  <div
                    key={idx}
                    style={{
                      height: 8,
                      width: `${w}%`,
                      borderRadius: 4,
                      background: idx === 0 ? "#cbd5e1" : "#e5e7eb",
                    }}
                  />
                ))}
              </div>
            </div>
            <div style={{ fontSize: 11, color: "#6b7280", display: "flex", justifyContent: "space-between" }}>
              <span>{page.sizeLabel || "Document prêt"}</span>
              <span>Analyse OCR / Structure</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function AgentScanCarousel({
  pages,
  counterLabel = "Retranscription en direct",
  isScanning = false,
  paused = false,
  liveLettersCount,
  livePercent,
  speed = 54,
  accent = "#d8fc3b",
  height = "520px",
  isLight = false,
  className,
}: AgentScanCarouselProps) {
  const patternId = React.useId();
  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const stageRef = React.useRef<HTMLDivElement | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const meterRef = React.useRef<HTMLDivElement | null>(null);
  const numRef = React.useRef<HTMLSpanElement | null>(null);
  const pctRef = React.useRef<HTMLSpanElement | null>(null);
  const cardEls = React.useRef<(HTMLDivElement | null)[]>([]);
  const faceEls = React.useRef<(HTMLDivElement | null)[]>([]);
  const codeEls = React.useRef<(HTMLDivElement | null)[]>([]);
  const [copies, setCopies] = React.useState(2);

  const liveMetricsRef = React.useRef({
    isScanning,
    paused,
    liveLettersCount,
    livePercent,
  });
  liveMetricsRef.current = { isScanning, paused, liveLettersCount, livePercent };

  const live = React.useRef({
    offset: 0,
    vel: -speed,
    drag: false,
    lastX: 0,
    lastT: 0,
    dragVel: 0,
    scale: 1,
    stageW: 0,
    placed: false,
  });

  const list = React.useMemo(() => pages, [pages]);
  const n = Math.max(1, list.length);
  const slots = list.length > 0 ? n * copies : 0;

  React.useEffect(() => {
    const root = rootRef.current;
    const stage = stageRef.current;
    if (!root || !stage || list.length === 0) return;

    const fit = () => {
      const w = root.clientWidth;
      const h = root.clientHeight;
      const avail = Math.max(260, h - 24);
      const s = fitScale(w, avail);
      const L = live.current;
      L.scale = s;
      L.stageW = w;
      stage.style.height = STAGE_H * s + "px";
      const need = Math.max(
        2,
        Math.ceil((w + 2 * PITCH * s) / (list.length * PITCH * s))
      );
      setCopies((c) => (c === need ? c : need));
      if (!L.placed) {
        L.offset = w / 2 - 0.45 * CARD_W * s;
        L.placed = true;
      }
    };

    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(root);
    return () => ro.disconnect();
  }, [list.length]);

  React.useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas || list.length === 0 || slots === 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const L = live.current;
    const reduce = reducedMotion();
    const base = reduce ? 0 : -Math.abs(speed);
    if (!L.drag) L.vel = base;
    const particles: Particle[] = [];
    let intensity = 0;
    let spawnAcc = 0;
    let last = performance.now();
    let raf = 0;
    let visible = true;
    let shown = "";
    let cw = 0;
    let ch = 0;
    let dpr = 1;
    const clipCache: string[] = [];
    const posCache: string[] = [];

    const accentRgb = (() => {
      const m = /^#?([0-9a-f]{6})$/i.exec(accent.trim());
      const v = m ? parseInt(m[1], 16) : 0xd8fc3b;
      return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
    })();
    const rgba = (a: number) =>
      `rgba(${accentRgb[0]},${accentRgb[1]},${accentRgb[2]},${a})`;

    const sizeCanvas = () => {
      const s = L.scale;
      const w = L.stageW || stage.clientWidth;
      const h = STAGE_H * s;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      if (cw !== w || ch !== h) {
        cw = w;
        ch = h;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        canvas.style.width = w + "px";
        canvas.style.height = h + "px";
      }
    };

    const drawBeam = (scanX: number, s: number) => {
      const top = (CARD_TOP - 24) * s;
      const bot = (CARD_TOP + CARD_H + 36) * s;
      const core = Math.max(4, 8 * s);
      const left = scanX - core / 2 - 56 * s;
      const right = scanX + core / 2 + 48 * s;
      const g = ctx.createLinearGradient(left, 0, right, 0);
      const span = right - left;
      const at = (x: number) => Math.min(1, Math.max(0, (x - left) / span));
      g.addColorStop(0, rgba(0));
      g.addColorStop(at(scanX - core / 2 - 40 * s), rgba(0.1));
      g.addColorStop(at(scanX - core / 2 - 24 * s), rgba(0.25));
      g.addColorStop(at(scanX - core / 2 - 10 * s), rgba(0.52));
      g.addColorStop(at(scanX - core / 2 - 2 * s), rgba(0.9));
      g.addColorStop(at(scanX - core / 2), rgba(1));
      g.addColorStop(at(scanX + core / 2), rgba(1));
      g.addColorStop(at(scanX + core / 2 + 6 * s), rgba(0.62));
      g.addColorStop(at(scanX + core / 2 + 14 * s), rgba(0.36));
      g.addColorStop(at(scanX + core / 2 + 26 * s), rgba(0.14));
      g.addColorStop(1, rgba(0));
      ctx.save();
      ctx.fillStyle = g;
      ctx.fillRect(left, top, span, bot - top);
      ctx.globalCompositeOperation = "destination-out";
      const fade = 32 * s;
      const gt = ctx.createLinearGradient(0, top, 0, top + fade);
      gt.addColorStop(0, "rgba(0,0,0,1)");
      gt.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = gt;
      ctx.fillRect(left, top, span, fade);
      const gb = ctx.createLinearGradient(0, bot - fade, 0, bot);
      gb.addColorStop(0, "rgba(0,0,0,0)");
      gb.addColorStop(1, "rgba(0,0,0,1)");
      ctx.fillStyle = gb;
      ctx.fillRect(left, bot - fade, span, fade);
      ctx.restore();
    };

    const frame = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const s = L.scale;
      const pitch = PITCH * s;
      const period = slots * pitch;
      const scanX = Math.round((L.stageW || stage.clientWidth) / 2);

      const metricsNow = liveMetricsRef.current;
      const shouldDrift = !reduce && !metricsNow.paused;
      if (!L.drag) {
        L.vel = shouldDrift ? relaxVelocity(L.vel, base, dt, 0.55) : 0;
        L.offset += L.vel * dt;
      }
      L.offset = wrap(L.offset, period);

      let over = -1;
      let overP = 0;
      for (let i = 0; i < slots; i++) {
        const el = cardEls.current[i];
        if (!el) continue;
        const x = slotX(i, L.offset, pitch, period);
        const pos = `translate3d(${x.toFixed(2)}px,${(CARD_TOP * s).toFixed(2)}px,0) scale(${s})`;
        if (posCache[i] !== pos) {
          el.style.transform = pos;
          posCache[i] = pos;
        }
        const local = Math.min(CARD_W, Math.max(0, (scanX - x) / s));
        const clip = local.toFixed(1);
        if (clipCache[i] !== clip) {
          clipCache[i] = clip;
          const f = faceEls.current[i];
          const c = codeEls.current[i];
          if (f) f.style.clipPath = `inset(0 0 0 ${clip}px)`;
          if (c) {
            c.style.clipPath = `inset(0 ${(CARD_W - local).toFixed(1)}px 0 0)`;
            c.style.visibility = local <= 0 ? "hidden" : "visible";
          }
        }
        const p = scanProgress(scanX, x, CARD_W * s);
        if (p >= 0) {
          over = i % n;
          overP = p;
        }
      }

      const metrics = liveMetricsRef.current;
      let readoutLetters = 0;
      let readoutPercent = 0;
      if (metrics.isScanning) {
        readoutLetters = Math.max(0, Math.round(metrics.liveLettersCount ?? 0));
        readoutPercent = Math.min(99, Math.max(0, Math.round(metrics.livePercent ?? 0)));
      } else if (over >= 0) {
        const page = list[over];
        const total =
          page.letterCount ??
          Math.max(120, countReadableLetters(page.transcribedText));
        const q = Math.min(1, Math.max(0, overP));
        readoutLetters = Math.round(q * total);
        readoutPercent = Math.round(q * 100);
      } else if (typeof metrics.livePercent === "number") {
        readoutLetters = Math.max(0, Math.round(metrics.liveLettersCount ?? 0));
        readoutPercent = Math.min(100, Math.max(0, Math.round(metrics.livePercent)));
      }

      const txt = `${readoutLetters}|${readoutPercent}`;
      if (txt !== shown) {
        shown = txt;
        if (numRef.current) {
          numRef.current.textContent = `+${readoutLetters.toLocaleString("fr-FR")} lettres`;
        }
        if (pctRef.current) {
          pctRef.current.textContent = `${readoutPercent}%`;
        }
      }

      sizeCanvas();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cw, ch);
      drawBeam(scanX, s);

      if (!reduce && !metrics.paused) {
        const target = metrics.isScanning || over >= 0 ? 1 : 0.2;
        intensity +=
          (target - intensity) * (1 - Math.exp(-dt / (target > intensity ? 1.1 : 0.5)));
        spawnAcc += 820 * intensity * s * dt;
        const top = CARD_TOP * s;
        const hgt = CARD_H * s;
        const drift = Math.min(0, L.drag ? L.dragVel : L.vel);
        while (spawnAcc >= 1 && particles.length < 3000) {
          spawnAcc -= 1;
          particles.push({
            x:
              scanX +
              5 * s +
              (Math.random() < 0.96
                ? Math.pow(Math.random(), 1.75) * 196
                : 140 + Math.random() * 140) *
                s,
            y: top - 28 * s + Math.random() * (hgt + 56 * s),
            vx: (4 + Math.random() * 22) * s,
            vy: (Math.random() - 0.5) * 8 * s,
            age: 0,
            life: 0.7 + Math.random() * 1.4,
            size:
              [2, 3, 3, 4, 4, 5, 5, 6][(Math.random() * 8) | 0] *
              Math.max(0.6, s),
            cream: Math.random() < 0.22,
          });
        }
        if (spawnAcc > 1) spawnAcc = 0;
        const reach = 300 * s;
        let k = 0;
        for (let i = 0; i < particles.length; i++) {
          const q = particles[i];
          q.age += dt;
          q.x += (q.vx + drift * 0.15) * dt;
          q.y += q.vy * dt;
          const dx = q.x - scanX;
          if (q.age >= q.life || dx > reach || dx < -6) continue;
          particles[k++] = q;
          const fadeT = Math.min(1, (q.life - q.age) / 0.25, q.age / 0.06);
          const fadeX = 1 - Math.pow(Math.min(1, dx / reach), 6);
          const a = fadeT * fadeX;
          if (a <= 0.02) continue;
          ctx.globalAlpha = a;
          ctx.fillStyle = q.cream ? "#f1e8c7" : accent;
          ctx.fillRect(Math.round(q.x), Math.round(q.y), q.size, q.size);
        }
        particles.length = k;
        ctx.globalAlpha = 1;
      }

      if (meterRef.current) {
        meterRef.current.style.left = `${scanX}px`;
        meterRef.current.style.top = `${Math.max(2, CARD_TOP * s - 46)}px`;
      }

      if (
        visible &&
        !document.hidden &&
        (!reduce || L.drag) &&
        (!metrics.paused || L.drag || particles.length > 0)
      ) {
        raf = requestAnimationFrame(frame);
      }
    };

    const kick = () => {
      if (!raf && visible && !document.hidden) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };
    const io = new IntersectionObserver((e) => {
      visible = e[0] ? e[0].isIntersecting : true;
      if (visible) kick();
    });
    io.observe(stage);
    const onVis = () => kick();
    document.addEventListener("visibilitychange", onVis);
    const ro = new ResizeObserver(() => {
      if (reduce) {
        last = performance.now();
        frame(last);
      } else kick();
    });
    ro.observe(stage);

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      L.drag = true;
      L.lastX = e.clientX;
      L.lastT = performance.now();
      L.dragVel = 0;
      stage.dataset.drag = "1";
      try {
        stage.setPointerCapture(e.pointerId);
      } catch {
        // ignore capture errors
      }
      kick();
    };
    const onMove = (e: PointerEvent) => {
      if (!L.drag) return;
      const t = performance.now();
      const dx = e.clientX - L.lastX;
      const dts = Math.max(0.001, (t - L.lastT) / 1000);
      L.offset += dx;
      L.dragVel = L.dragVel * 0.6 + (dx / dts) * 0.4;
      L.lastX = e.clientX;
      L.lastT = t;
      if (reduce) {
        last = t;
        frame(t);
      } else kick();
    };
    const onUp = (e: PointerEvent) => {
      if (!L.drag) return;
      L.drag = false;
      delete stage.dataset.drag;
      const idle = performance.now() - L.lastT > 90;
      L.vel = reduce
        ? 0
        : idle
          ? base
          : Math.max(-4200, Math.min(4200, L.dragVel));
      try {
        stage.releasePointerCapture(e.pointerId);
      } catch {
        // ignore capture release errors
      }
      kick();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      const dir = e.key === "ArrowLeft" ? -1 : 1;
      if (reduce) {
        L.offset += dir * PITCH * L.scale * 0.25;
        last = performance.now();
        frame(last);
      } else {
        L.vel += dir * 900;
        kick();
      }
    };

    stage.addEventListener("pointerdown", onDown);
    stage.addEventListener("pointermove", onMove);
    stage.addEventListener("pointerup", onUp);
    stage.addEventListener("pointercancel", onUp);
    stage.addEventListener("keydown", onKey);
    kick();
    if (reduce) frame(performance.now());

    return () => {
      if (raf) cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      stage.removeEventListener("pointerdown", onDown);
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerup", onUp);
      stage.removeEventListener("pointercancel", onUp);
      stage.removeEventListener("keydown", onKey);
    };
  }, [slots, n, list, speed, accent, paused]);

  const scopedCss = React.useMemo(() => buildScopedCss(isLight), [isLight]);

  const vars = {
    height,
    width: "100%",
    "--asc-accent": accent,
    "--asc-glow": `color-mix(in oklab,${accent} 42%,transparent)`,
  } as React.CSSProperties;

  return (
    <div
      ref={rootRef}
      className={`asc-root${className ? ` ${className}` : ""}`}
      style={vars}
    >
      <style>{scopedCss}</style>
      <svg
        className="asc-gridlines"
        width="100%"
        height="100%"
        aria-hidden="true"
      >
        <defs>
          <pattern
            id={patternId}
            width="96"
            height="96"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M96 0.5H0.5V96"
              fill="none"
              stroke="#9ca3af"
              strokeDasharray="4 4"
              strokeOpacity="0.45"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${patternId})`} />
      </svg>

      <div
        ref={stageRef}
        className="asc-stage"
        tabIndex={0}
        role="region"
        aria-roledescription="carousel"
        aria-label="Animation de scan et retranscription page par page. Faites glisser ou utilisez les flèches du clavier."
        style={{ height: STAGE_H }}
      >
        <div className="asc-fade">
          {Array.from({ length: slots }, (_, i) => {
            const p = list[i % n];
            const dup = i >= n;
            const defaultNotes = [
              `<!-- Page ${p.pageNumber} / ${p.totalPages} -->`,
              `<!-- Source : ${p.fileName || p.label} -->`,
              `<!-- Caractères : ${(
                p.letterCount ?? countReadableLetters(p.transcribedText)
              ).toLocaleString("fr-FR")} -->`,
              isScanning
                ? "<!-- État : Retranscription IA en direct -->"
                : "<!-- État : Prêt pour PDF / DOCX / MD -->",
            ];
            const notes = p.notes && p.notes.length > 0 ? p.notes : defaultNotes;
            return (
              <div
                key={`${p.id}-${i}`}
                ref={(el) => {
                  cardEls.current[i] = el;
                }}
                className="asc-card"
                aria-hidden={dup ? true : undefined}
              >
                <div
                  className="asc-code"
                  ref={(el) => {
                    codeEls.current[i] = el;
                  }}
                  aria-hidden="true"
                  style={{ visibility: "hidden" }}
                >
                  <div className="asc-code-main">
                    {formatPlainTextOffline(p.transcribedText)}
                  </div>
                  <div className="asc-code-notes">{notes.join("\n")}</div>
                </div>
                <div
                  className="asc-face"
                  role={dup ? undefined : "img"}
                  aria-label={dup ? undefined : p.label}
                  ref={(el) => {
                    faceEls.current[i] = el;
                  }}
                >
                  <PageSourceFace page={p} isLight={isLight} />
                </div>
              </div>
            );
          })}
        </div>
        <canvas ref={canvasRef} className="asc-canvas" aria-hidden="true" />
        <div
          ref={meterRef}
          className="asc-meter"
          aria-hidden="true"
          style={{ left: "50%", top: 4 }}
        >
          <div className="asc-meter-label">{counterLabel}</div>
          <div className="asc-pill">
            <span ref={numRef} className="asc-pill-n">
              +0 lettres
            </span>
            <span ref={pctRef} className="asc-pill-p">
              0%
            </span>
          </div>
        </div>
      </div>
      <span className="asc-sr">
        {list
          .map(
            (p) =>
              `${p.label} : ${(
                p.letterCount ?? countReadableLetters(p.transcribedText)
              ).toLocaleString("fr-FR")} lettres retranscrites.`
          )
          .join(" ")}
      </span>
    </div>
  );
}
