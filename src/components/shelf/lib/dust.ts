// The tint swap: a noise mask that eats the top layer outward from the switch, and the dust it sheds.
import { FILE, ITEMS } from "../content";
import { CX, CY, G, ICON_W, S, SH, gridPos } from "./layout";
import { T, cl, lerp } from "./timeline";

/** The mask is a quarter-size alpha map (one cell per 4 × 4 stage pixels). */
const MW = 480;
const MH = 270;
/** The soft edge of the dissolve front, in noise units. */
const EDGE = 0.06;
/** How long the dust of one swap lives, and when the swap is done (the layers trade places). */
const DUST_LIFE = 3.6;
export const SWAP_AT = 1.9;

function hash(x: number, y: number) {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return h - Math.floor(h);
}
function vnoise(x: number, y: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), u), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v);
}

type Particle = {
  x: number;
  y: number;
  /** When this grain lets go (the mask's threshold under it). */
  T: number;
  dx: number;
  dy: number;
  s: number;
  life: number;
  k: number;
  ph: number;
  /** Palette slot 0–3; sparks use slot 4. */
  ci: number;
  sp: boolean;
};

let NOISE = new Float32Array(0);
let MAXD = 1;
let PARTS: Particle[] = [];
let mctx: CanvasRenderingContext2D;
let mimg: ImageData;
let mcv: HTMLCanvasElement;

/** Distance from the switch plus value noise (large blobs, finer breakup, grain): the order things dissolve in. */
function noiseAt(X: number, Y: number, x: number, y: number) {
  const d = Math.hypot(X - G.sw.cx, Y - G.sw.cy) / MAXD;
  const n = vnoise(X / 170, Y / 170) * 0.62 + vnoise(X / 44, Y / 44) * 0.22 + hash(x, y) * 0.16;
  return d * 1.2 + n * 0.42;
}

export function buildNoise() {
  mcv = document.createElement("canvas");
  mcv.width = MW;
  mcv.height = MH;
  mctx = mcv.getContext("2d")!;
  mimg = mctx.createImageData(MW, MH);
  NOISE = new Float32Array(MW * MH);
  MAXD = Math.hypot(Math.max(G.sw.cx, S - G.sw.cx), Math.max(G.sw.cy, SH - G.sw.cy));
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) NOISE[y * MW + x] = noiseAt(x * 4, y * 4, x, y);
}

/** The mask at `local` seconds into a swap, as a PNG data URL (white, alpha = what is still there). */
export function maskURL(local: number) {
  const a = mimg.data;
  for (let i = 0; i < MW * MH; i++) {
    const v = cl(1 - (local - NOISE[i]) / EDGE);
    a[i * 4] = a[i * 4 + 1] = a[i * 4 + 2] = 255;
    a[i * 4 + 3] = (v * 255) | 0;
  }
  mctx.putImageData(mimg, 0, 0);
  return mcv.toDataURL();
}

function mk(x: number, y: number, ci: number, rnd: () => number): Particle {
  const dx = x - G.sw.cx;
  const dy = y - G.sw.cy;
  const dl = Math.hypot(dx, dy) || 1;
  const mx = cl((x / 4) | 0, 0, MW - 1);
  const my = cl((y / 4) | 0, 0, MH - 1);
  return {
    x,
    y,
    T: NOISE[my * MW + mx],
    dx: dx / dl,
    dy: dy / dl,
    s: 1.4 + rnd() * 2.4,
    life: 1.1 + rnd() * 0.8,
    k: rnd(),
    ph: rnd() * 6.28,
    ci,
    sp: rnd() < 0.08,
  };
}

/** Grains only where the look changes: 300 on each folder, a few on the active pill, the switch, the mark and the storage bar. */
export function buildParts() {
  PARTS = [];
  let seed = 11;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < ITEMS.length; i++) {
    if (ITEMS[i].file) continue;
    const p = gridPos(ITEMS[i].sec, ITEMS[i].sec === 0 && i > FILE ? (i % 6) - 1 : i % 6, i);
    const x0 = CX + p.icx;
    const y0 = CY + p.icy;
    for (let k = 0; k < 300; k++) {
      const u = rnd();
      const v = rnd();
      const x = x0 + u * ICON_W;
      const y = y0 + 8 + v * 128;
      const front = v > 0.22;
      PARTS.push(mk(x, y, front ? (v > 0.5 ? 1 : 0) : 2 + (rnd() < 0.4 ? 1 : 0), rnd));
    }
  }
  const pill = G.items[1];
  const extras: [number, number, number, number, number][] = [
    [pill.x, pill.y, pill.w, pill.h, 120],
    [G.sw.x, G.sw.y, G.sw.w, G.sw.h, 60],
    [16 + 12, 24 + 4, 32, 32, 40],
    [32, 1030, 180, 6, 40],
  ];
  for (const [x, y, w, h, n] of extras)
    for (let k = 0; k < n; k++) PARTS.push(mk(x + rnd() * w, y + rnd() * h, rnd() < 0.5 ? 0 : 1, rnd));
}

/** Draws both swaps' dust at time t: each grain drifts up-left and away from the switch, wobbles, shrinks and fades. */
export function drawDust(ctx: CanvasRenderingContext2D, t: number, palettes: [string[], string[]]) {
  ctx.clearRect(0, 0, S, SH);
  for (const [t0, pal] of [
    [T.dis1, palettes[0]],
    [T.dis2, palettes[1]],
  ] as const) {
    const local = t - t0;
    if (local < -0.01 || local > DUST_LIFE) continue;
    for (const p of PARTS) {
      const tau = local - p.T;
      if (tau < 0 || tau > p.life) continue;
      const u = tau / p.life;
      const e = 1 - Math.pow(1 - u, 2.2);
      const sp = 90 + p.k * 150;
      let x = p.x;
      let y = p.y;
      x += (p.dx * sp * 0.5 - 70 - p.k * 90) * e * 1.5 + Math.sin(tau * 4 + p.ph) * 12 * u;
      y += (p.dy * sp * 0.5 - 110 - p.k * 150) * e * 1.4 + Math.cos(tau * 3.2 + p.ph) * 9 * u;
      ctx.globalAlpha = Math.pow(1 - u, 1.5) * (p.sp ? 1 : 0.9);
      ctx.fillStyle = p.sp ? pal[4] : pal[p.ci];
      const s = p.s * (1 - u * 0.55);
      ctx.fillRect(x, y, s, s);
    }
  }
  ctx.globalAlpha = 1;
}
