"use client";

import { useEffect, useRef, useState } from "react";
import type { ComponentProps } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { cn } from "../../lib/utils";

export type GridRevealProps = Omit<ComponentProps<"div">, "children"> & {
  src?: string | null;
  alt?: string;
  progress?: number;
  aspect?: number;
  caption?: string;
  accentColor?: string;
  themeMode?: "light" | "dark";
  estimatedDuration?: number;
  completing?: boolean;
  onRevealComplete?: () => void;
  onError?: () => void;
};

const CELLS = 180;
const OPENING_CELLS = 4;
// hold short of the end so the run can never finish before the image does
const HOLD = 0.9;
// the grid stops splitting here while waiting, leaving arrival somewhere to go
const WAIT_CAP = 0.72;
const LAST_SPLIT = 0.92;
// how long one cell takes to separate, in progress units
const MORPH = 0.055;
const SAMPLE = 128;
const COLOR_MS = 420;
const GUTTER_FROM = 0.35;
const GUTTER_TO = 0.75;
const PHOTO_FROM = 0.93;

const SHIMMER = {
  backgroundImage:
    "linear-gradient(90deg, rgba(255,255,255,0.5) 40%, rgba(255,255,255,0.98) 50%, rgba(255,255,255,0.5) 60%)",
  backgroundSize: "250% 100%",
} as const;

type Cell = {
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
  g: number;
  b: number;
  tone: number;
  from: number;
  level: number;
};

function hexToRgbTuple(hex?: string): [number, number, number] {
  if (!hex) return [96, 165, 250];
  const clean = hex.trim().replace(/^#/, "");
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
  }
  return [96, 165, 250];
}

function seededRandom(seed: number) {
  let state = seed | 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function easeOutQuint(x: number) {
  return 1 - Math.pow(1 - x, 5);
}

function clamp01(x: number) {
  return Math.max(0, Math.min(1, x));
}

function smoothstep(from: number, to: number, x: number) {
  const t = clamp01((x - from) / (to - from));
  return t * t * (3 - 2 * t);
}

function mix(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function sampleImage(
  img: HTMLImageElement
): { data: Uint8ClampedArray; w: number; h: number } | null {
  try {
    const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
    const w = aspect >= 1 ? SAMPLE : Math.round(SAMPLE * aspect);
    const h = aspect >= 1 ? Math.round(SAMPLE / aspect) : SAMPLE;
    const off = document.createElement("canvas");
    off.width = w;
    off.height = h;
    const octx = off.getContext("2d");
    if (!octx) return null;
    octx.drawImage(img, 0, 0, w, h);
    return { data: octx.getImageData(0, 0, w, h).data, w, h };
  } catch {
    return null;
  }
}

function averageColor(
  pixels: Uint8ClampedArray | null,
  pw: number,
  ph: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number
): [number, number, number] {
  if (!pixels) return [128, 128, 128];
  const x0 = Math.max(0, Math.floor(rx * pw));
  const y0 = Math.max(0, Math.floor(ry * ph));
  const x1 = Math.min(pw, Math.max(x0 + 1, Math.ceil((rx + rw) * pw)));
  const y1 = Math.min(ph, Math.max(y0 + 1, Math.ceil((ry + rh) * ph)));
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * pw + x) * 4;
      r += pixels[i];
      g += pixels[i + 1];
      b += pixels[i + 2];
      n++;
    }
  }
  return n ? [r / n, g / n, b / n] : [128, 128, 128];
}

function buildPlan(aspect: number, seed: number): Cell[] {
  const rand = seededRandom(seed);
  const cols = Math.round(Math.sqrt(OPENING_CELLS * aspect));
  const rows = Math.max(1, Math.round(OPENING_CELLS / cols));
  const cw = 1 / cols;
  const ch = 1 / rows;
  const roots: Cell[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      roots.push({
        x: col * cw,
        y: row * ch,
        w: cw,
        h: ch,
        r: 128,
        g: 128,
        b: 128,
        tone: 0.25 + rand() * 0.7,
        from: 0,
        level: 0,
      });
    }
  }

  let leaves = [...roots];
  const all = [...roots];

  while (leaves.length < CELLS) {
    // split the largest cell first so tiles stay near the frame aspect
    let pick = 0;
    let best = -1;
    for (let i = 0; i < leaves.length; i++) {
      const s =
        Math.max(leaves[i].w * aspect, leaves[i].h) * (0.7 + rand() * 0.6);
      if (s > best) {
        best = s;
        pick = i;
      }
    }
    const parent = leaves.splice(pick, 1)[0];
    const vertical = parent.w * aspect >= parent.h;
    const f = 0.4 + rand() * 0.2;
    const from =
      ((all.length - roots.length) / (CELLS * 2)) * LAST_SPLIT;

    const a: Cell = vertical
      ? {
          ...parent,
          w: parent.w * f,
          tone: clamp01(parent.tone + (rand() - 0.5) * 0.35),
          from,
          level: parent.level + 1,
        }
      : {
          ...parent,
          h: parent.h * f,
          tone: clamp01(parent.tone + (rand() - 0.5) * 0.35),
          from,
          level: parent.level + 1,
        };
    const b: Cell = vertical
      ? {
          ...parent,
          x: parent.x + a.w,
          w: parent.w - a.w,
          tone: clamp01(parent.tone + (rand() - 0.5) * 0.35),
          from,
          level: parent.level + 1,
        }
      : {
          ...parent,
          y: parent.y + a.h,
          h: parent.h - a.h,
          tone: clamp01(parent.tone + (rand() - 0.5) * 0.35),
          from,
          level: parent.level + 1,
        };

    leaves.push(a, b);
    all.push(a, b);
  }

  // color runs along a second pass after the geometry is fixed
  for (const c of all) {
    c.r = c.tone * 255;
    c.g = c.tone * 255;
    c.b = c.tone * 255;
  }
  return all;
}

function drawScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  cells: Cell[],
  progress: number,
  colorMix: number,
  clock: number,
  accentRgb: [number, number, number],
  isLight: boolean,
  image: HTMLImageElement | null
) {
  const gutterBase = isLight ? "#f4f5f7" : "#111216";
  const gutterFill = image ? "#fff" : gutterBase;
  ctx.fillStyle = gutterFill;
  ctx.fillRect(0, 0, w, h);

  const gutter =
    Math.min(w, h) *
    0.018 *
    (1 - smoothstep(GUTTER_FROM, GUTTER_TO, progress));
  const photo = image ? smoothstep(PHOTO_FROM, 1, progress) : 0;

  if (photo < 1) {
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      const t = easeOutQuint(clamp01((progress - c.from) / MORPH));
      if (t <= 0) continue;

      const x = c.x * w + gutter / 2;
      const y = c.y * h + gutter / 2;
      const cw = Math.max(1, c.w * w - gutter);
      const ch = Math.max(1, c.h * h - gutter);
      if (cw <= 0.5 || ch <= 0.5) continue;

      const r = Math.min(cw, ch) * 0.22 * (1 - photo);
      const wave = 0.5 + 0.5 * Math.sin(clock * 2.4 + c.x * 5.2 + c.y * 4.4);
      const [ar, ag, ab] = accentRgb;

      if (image) {
        const neutral = 250 - (1 - c.tone) * 32;
        const cr = Math.round(mix(neutral, c.r, colorMix));
        const cg = Math.round(mix(neutral, c.g, colorMix));
        const cb = Math.round(mix(neutral, c.b, colorMix));
        ctx.fillStyle = `rgb(${cr}, ${cg}, ${cb})`;
      } else {
        // Tint mosaic dynamically with the flashcard subject's color
        const depth = 0.34 + c.tone * 0.44 + wave * 0.16;
        const baseFloor = isLight ? 236 : 24;
        const cr = Math.round(mix(baseFloor, ar, depth));
        const cg = Math.round(mix(baseFloor, ag, depth));
        const cb = Math.round(mix(baseFloor, ab, depth));
        ctx.fillStyle = `rgb(${cr}, ${cg}, ${cb})`;
      }

      roundedRect(ctx, x, y, cw, ch, r);
      ctx.fill();

      if (!image) {
        const rimAlpha = isLight ? 0.14 + wave * 0.14 : 0.12 + wave * 0.16;
        ctx.strokeStyle = `rgba(255,255,255,${rimAlpha.toFixed(2)})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
  }

  if (image && photo > 0) {
    ctx.save();
    ctx.globalAlpha = photo;
    ctx.drawImage(image, 0, 0, w, h);
    ctx.restore();
  }
}

function GridReveal({
  src,
  alt = "",
  progress: controlled,
  aspect: givenAspect,
  caption = "Generating flashcard",
  accentColor,
  themeMode = "dark",
  estimatedDuration = 3800,
  completing = false,
  onRevealComplete,
  onError,
  className,
  ...props
}: GridRevealProps) {
  const reduced = !!useReducedMotion();
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  const [size, setSize] = useState({ w: 0, h: 0 });
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [phase, setPhase] = useState<"idle" | "revealing" | "done">("idle");
  const isLight = themeMode === "light";
  const accentRgb = hexToRgbTuple(accentColor);

  const aspect =
    givenAspect ??
    (image
      ? image.naturalWidth / Math.max(1, image.naturalHeight)
      : 4 / 3);

  const seed = useRef(
    Math.floor(Math.random() * 0xffffffff)
  ).current;

  const progress = useRef(0);
  const target = useRef(0);
  const colorMix = useRef(0);
  const colorAt = useRef<number | null>(null);
  const completed = useRef(false);
  const cells = useRef<Cell[]>([]);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const reducedRef = useRef(reduced);
  const accentRgbRef = useRef(accentRgb);
  const isLightRef = useRef(isLight);
  const completingRef = useRef(completing);
  reducedRef.current = reduced;
  accentRgbRef.current = accentRgb;
  isLightRef.current = isLight;
  completingRef.current = completing;

  const onCompleteRef = useRef(onRevealComplete);
  onCompleteRef.current = onRevealComplete;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  // rebuild the split tree when the frame proportions change
  useEffect(() => {
    cells.current = buildPlan(aspect, seed);
    if (imageRef.current) {
      const sampled = sampleImage(imageRef.current);
      if (sampled) {
        for (const c of cells.current) {
          const [r, g, b] = averageColor(
            sampled.data,
            sampled.w,
            sampled.h,
            c.x,
            c.y,
            c.w,
            c.h
          );
          c.r = r;
          c.g = g;
          c.b = b;
        }
      }
    }
  }, [aspect, seed]);

  useEffect(() => {
    if (!src) {
      imageRef.current = null;
      setImage(null);
      setPhase("idle");
      colorMix.current = 0;
      colorAt.current = null;
      completed.current = false;
      progress.current = 0;
      target.current = 0;
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (cancelled) return;
      imageRef.current = img;
      setImage(img);
      setPhase("revealing");
      const sampled = sampleImage(img);
      if (sampled) {
        for (const c of cells.current) {
          const [r, g, b] = averageColor(
            sampled.data,
            sampled.w,
            sampled.h,
            c.x,
            c.y,
            c.w,
            c.h
          );
          c.r = r;
          c.g = g;
          c.b = b;
        }
      }
      colorAt.current = performance.now();
    };
    img.onerror = () => {
      if (!cancelled) onErrorRef.current?.();
    };
    img.src = src;

    return () => {
      cancelled = true;
    };
  }, [src]);

  useEffect(() => {
    if (controlled !== undefined) target.current = clamp01(controlled);
  }, [controlled]);

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setSize({ w: Math.round(r.width), h: Math.round(r.height) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // paint loop — one rAF drives progress, color cross-fade, and arrival
  useEffect(() => {
    if (size.w === 0 || size.h === 0) return;

    let raf = 0;
    const started = performance.now();
    let prev = started;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;

      if (controlled !== undefined) {
        progress.current +=
          (target.current - progress.current) * (1 - Math.exp(-10 * dt));
      } else if (imageRef.current) {
        progress.current +=
          (1 - progress.current) * (1 - Math.exp(-3.4 * dt));
        if (progress.current > 0.996) progress.current = 1;
      } else if (completingRef.current) {
        // Sweep cleanly toward full cell subdivision during the extra 2s hold before reveal
        progress.current +=
          (0.99 - progress.current) * (1 - Math.exp(-1.9 * dt));
      } else {
        const t = (now - started) / Math.max(1000, estimatedDuration);
        progress.current = HOLD * (1 - Math.exp(-2.8 * t));
      }

      if (colorAt.current !== null) {
        colorMix.current = clamp01((now - colorAt.current) / COLOR_MS);
      }

      const shown =
        imageRef.current || completingRef.current
          ? progress.current
          : Math.min(progress.current, WAIT_CAP);

      const el = canvas.current;
      if (el) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const bw = Math.round(size.w * dpr);
        const bh = Math.round(size.h * dpr);
        if (el.width !== bw || el.height !== bh) {
          el.width = bw;
          el.height = bh;
        }
        const ctx = el.getContext("2d");
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          drawScene(
            ctx,
            size.w,
            size.h,
            cells.current,
            shown,
            colorMix.current,
            (now - started) / 1000,
            accentRgbRef.current,
            isLightRef.current,
            imageRef.current
          );
        }
      }

      if (imageRef.current && progress.current >= 1 && !completed.current) {
        completed.current = true;
        setPhase("done");
        onCompleteRef.current?.();
      }

      const stillMoving =
        !completed.current ||
        colorMix.current < 1 ||
        Math.abs(target.current - progress.current) > 0.001;

      if (stillMoving) {
        raf = requestAnimationFrame(tick);
      }
    };

    if (reducedRef.current && imageRef.current) {
      progress.current = 1;
      colorMix.current = 1;
      completed.current = true;
      setPhase("done");
      onCompleteRef.current?.();
      tick(started);
      return;
    }

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [size.w, size.h, controlled, estimatedDuration, image]);

  return (
    <div
      ref={frame}
      data-slot="grid-reveal"
      data-phase={phase}
      style={{
        aspectRatio: String(aspect),
        borderColor: accentColor
          ? `${accentColor}45`
          : isLight
            ? "rgba(18,20,26,0.12)"
            : "rgba(255,255,255,0.12)",
      }}
      className={cn(
        "relative w-full overflow-hidden rounded-[20px] border shadow-sm",
        isLight ? "bg-[#f4f5f7]" : "bg-[#111216]",
        className
      )}
      {...props}
    >
      <canvas
        ref={canvas}
        role={image ? "img" : undefined}
        aria-label={image ? alt : undefined}
        className="block size-full"
      />
      <AnimatePresence>
        {phase === "idle" && caption && (
          <motion.span
            key="caption"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.25 }}
            className="pointer-events-none absolute bottom-3 left-3 inline-flex max-w-[calc(100%-24px)] items-center gap-2 rounded-full border px-3 py-1.5 text-[11.5px] font-medium backdrop-blur-md"
            style={{
              backgroundColor: isLight
                ? "rgba(255,255,255,0.82)"
                : "rgba(12,13,17,0.74)",
              borderColor: accentColor
                ? `${accentColor}45`
                : isLight
                  ? "rgba(18,20,26,0.12)"
                  : "rgba(255,255,255,0.14)",
            }}
          >
            {reduced ? (
              <span
                className="size-2 shrink-0 rounded-full"
                style={{
                  backgroundColor:
                    accentColor ?? (isLight ? "#12141a" : "#ffffff"),
                }}
              />
            ) : (
              <motion.span
                className="size-2 shrink-0 rounded-full"
                style={{
                  backgroundColor:
                    accentColor ?? (isLight ? "#12141a" : "#ffffff"),
                }}
                animate={{ scale: [0.85, 1.2, 0.85], opacity: [0.6, 1, 0.6] }}
                transition={{
                  duration: 1.4,
                  ease: "easeInOut",
                  repeat: Infinity,
                }}
              />
            )}
            {reduced ? (
              <span
                className={cn(
                  "truncate",
                  isLight ? "text-[#12141a]/85" : "text-white/90"
                )}
              >
                {caption}
              </span>
            ) : (
              <motion.span
                className="truncate bg-clip-text text-transparent"
                style={{
                  ...SHIMMER,
                  backgroundImage: isLight
                    ? `linear-gradient(90deg, rgba(18,20,26,0.62) 38%, ${accentColor ?? "#12141a"} 50%, rgba(18,20,26,0.62) 62%)`
                    : `linear-gradient(90deg, rgba(255,255,255,0.58) 38%, #ffffff 50%, rgba(255,255,255,0.58) 62%)`,
                }}
                initial={{ backgroundPosition: "120% 0" }}
                animate={{ backgroundPosition: "-20% 0" }}
                transition={{
                  duration: 1.9,
                  ease: "linear",
                  repeat: Infinity,
                }}
              >
                {caption}
              </motion.span>
            )}
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  );
}

export { GridReveal };
export default GridReveal;
