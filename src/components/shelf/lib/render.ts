// One frame of the loop. Two copies of the window (mint on top, lavender under it) are drawn from the same time t;
// the tint swap dissolves the top one away. Hover pill, row highlight and folder lift ease toward their targets
// (frame-rate independent), so `render(t)` replays them from 0 when it jumps: a pure function of t.
import { FILE, ITEMS, TARGET } from "../content";
import { cursorAt } from "./cursor";
import { SWAP_AT, drawDust, maskURL } from "./dust";
import { CX, CY, G, ICON_H, ICON_W, LIST_ROWS, LIST_TOP, ROW, SECH, gridPos, itemPos } from "./layout";
import { T, cl, eio, eoq, eout, lerp, listAmt, pressAmt, prog } from "./timeline";

type ItemParts = {
  el: HTMLElement;
  ic: HTMLElement;
  nm: HTMLElement;
  mt: HTMLElement;
  ex: HTMLElement;
  fold: HTMLElement | null;
  fr: HTMLElement | null;
  pps: HTMLElement[];
  gl: HTMLElement | null;
  rolls: HTMLElement[];
};

type LayerParts = {
  el: HTMLElement;
  its: ItemParts[];
  drag: HTMLElement;
  badge: HTMLElement;
  hov: HTMLElement;
  items: HTMLElement[];
  sw: HTMLElement;
  th: HTMLElement;
  fill: HTMLElement;
  ind: HTMLElement;
  segG: HTMLElement;
  segL: HTMLElement;
  secs: HTMLElement[];
  cols: HTMLElement;
  rowhl: HTMLElement;
  secRolls: HTMLElement[];
};

export type Parts = {
  stage: HTMLElement;
  A: LayerParts;
  B: LayerParts;
  dust: CanvasRenderingContext2D;
  cursor: SVGElement;
  /** Dust colours of the first and second swap (read from the tokens). */
  palettes: [string[], string[]];
};

const q = <E extends Element = HTMLElement>(root: ParentNode, part: string) =>
  root.querySelector<E>(`[data-part="${part}"]`)!;
const qa = (root: ParentNode, part: string) => [...root.querySelectorAll<HTMLElement>(`[data-part="${part}"]`)];

function layerParts(el: HTMLElement): LayerParts {
  const its = qa(el, "it").map((d) => {
    const fold = d.querySelector<HTMLElement>('[data-part="fold"]');
    const roll = d.querySelector<HTMLElement>('[data-part="roll"]');
    return {
      el: d,
      ic: q(d, "ic"),
      nm: q(d, "nm"),
      mt: q(d, "mt"),
      ex: q(d, "ex"),
      fold,
      fr: fold && q(fold, "fr"),
      pps: fold ? qa(fold, "pp") : [],
      gl: fold && q(fold, "gl"),
      rolls: roll ? [...roll.querySelectorAll<HTMLElement>("i")] : [],
    };
  });
  return {
    el,
    its,
    drag: q(el, "drag"),
    badge: q(el, "badge"),
    hov: q(el, "hov"),
    items: qa(q(el, "pinned"), "item"),
    sw: q(el, "switch"),
    th: q(el, "thumb"),
    fill: q(el, "fill"),
    ind: q(el, "ind"),
    segG: q(el, "seg-grid"),
    segL: q(el, "seg-list"),
    secs: qa(el, "sec"),
    cols: q(el, "cols"),
    rowhl: q(el, "rowhl"),
    secRolls: [...q(el, "sec-count").querySelectorAll<HTMLElement>("i")],
  };
}

function palette(el: HTMLElement) {
  const cs = getComputedStyle(el);
  return [1, 2, 3, 4, 5].map((n) => cs.getPropertyValue(`--dust-${n}`).trim());
}

export function collectParts(stage: HTMLElement): Parts {
  const A = layerParts(q(stage, "layer-a"));
  const B = layerParts(q(stage, "layer-b"));
  return {
    stage,
    A,
    B,
    dust: q<HTMLCanvasElement>(stage, "dust").getContext("2d")!,
    cursor: q<SVGElement>(stage, "cursor"),
    palettes: [palette(A.el), palette(B.el)],
  };
}

/* ---------- eased state, per layer ---------- */

type LayerState = { open: number[]; hov: number; hy: number; rh: number; ry: number };
type Key = "A" | "B";

let st: Record<Key, LayerState>;
let lastT = -1;
let wasDrawn: Record<Key, boolean> = { A: false, B: false };
let masked = false;

export function resetRenderState() {
  lastT = -1;
  wasDrawn = { A: false, B: false };
  masked = false;
}

function resetState() {
  const fresh = (): LayerState => ({
    open: new Array(ITEMS.length).fill(0),
    hov: 0,
    hy: G.items[1].y - G.navTop,
    rh: 0,
    ry: LIST_TOP,
  });
  st = { A: fresh(), B: fresh() };
}

/** Eases one layer's hover pill, list-row highlight and folder lifts toward where the cursor is. */
function step(s: LayerState, t: number, dt: number, moved: boolean) {
  const [mx, my] = cursorAt(t);
  const dragging = moved && t >= T.press && t < T.release;
  const kk = 1 - Math.exp(-dt * 14);
  // the pill follows the hovered pinned item (not the open one)
  let hi = -1;
  G.items.forEach((r, i) => {
    if (mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h) hi = i;
  });
  s.hov += ((hi >= 0 && hi !== 1 ? 1 : 0) - s.hov) * kk;
  if (hi >= 0) s.hy += (G.items[hi].y - G.navTop - s.hy) * (1 - Math.exp(-dt * 16));
  // the row under the cursor once the list is in
  const la = listAmt(t, 0);
  let hr = -1;
  if (la > 0.95) {
    const ry = my - CY - LIST_TOP;
    const r = Math.floor(ry / ROW);
    if (mx > CX - 12 && mx < CX + 1536 + 12 && ry >= 0 && r < LIST_ROWS) hr = r;
  }
  s.rh += ((hr >= 0 ? 1 : 0) - s.rh) * kk;
  if (hr >= 0) s.ry += (LIST_TOP + hr * ROW + 2 - s.ry) * (1 - Math.exp(-dt * 18));
  // folders lift open under the cursor: a little on hover, more under a dragged file, all the way for the target
  ITEMS.forEach((it, i) => {
    if (it.file) return;
    const p = itemPos(i, moved, t);
    const ix = CX + p.icx;
    const iy = CY + p.icy;
    const w = ICON_W * p.s;
    const h = ICON_H * p.s;
    const inside = p.a < 0.5 && mx >= ix - 10 && mx <= ix + w + 10 && my >= iy - 14 && my <= iy + h + 40;
    let target = 0;
    if (inside) target = dragging ? (i === TARGET ? 1 : 0.42) : 0.55;
    if (i === TARGET && moved && t >= T.release && t < T.release + 0.45) target = 1;
    const sp = target > s.open[i] ? 11 : 6.5;
    s.open[i] += (target - s.open[i]) * (1 - Math.exp(-dt * sp));
  });
}

/** Which layer is on top at t, and how far into a swap (null when none is running). */
function layersAt(t: number): { top: Key; bottom: Key; local: number | null } {
  const d1 = t - T.dis1;
  const d2 = t - T.dis2;
  if (t < T.dis1) return { top: "A", bottom: "B", local: null };
  if (t < T.dis2) return d1 < SWAP_AT ? { top: "A", bottom: "B", local: d1 } : { top: "B", bottom: "A", local: null };
  return d2 < SWAP_AT ? { top: "B", bottom: "A", local: d2 } : { top: "A", bottom: "B", local: null };
}

/** The mint layer is the one the photo was dragged out of; it is set back (photo home) under the second swap. */
const movedOf = (k: Key, t: number) => (k === "A" ? t < T.dis2 : true);

/** Advances the eased state to t. Only drawn layers move; a layer coming into view takes the other one's state. */
function advance(t: number, dt: number) {
  const L = layersAt(t);
  const drawn: Key[] = L.local !== null ? [L.top, L.bottom] : [L.top];
  for (const k of drawn) {
    if (!wasDrawn[k]) {
      const o = st[k === "A" ? "B" : "A"];
      st[k] = { open: o.open.slice(), hov: o.hov, hy: o.hy, rh: o.rh, ry: o.ry };
    }
    step(st[k], t, dt, movedOf(k, t));
  }
  wasDrawn = { A: false, B: false };
  for (const k of drawn) wasDrawn[k] = true;
  return { ...L, drawn };
}

/* ---------- drawing ---------- */

function drawLayer(L: LayerParts, s: LayerState, t: number, moved: boolean) {
  const dragging = moved && t >= T.press && t < T.release;

  L.hov.style.transform = `translateY(${s.hy.toFixed(2)}px)`;
  L.hov.style.opacity = s.hov.toFixed(3);

  const la = listAmt(t, 0);
  // the view toggle's indicator slides to List and back
  L.ind.style.transform = `translateX(${(eio(prog(t, T.list, T.list + 0.35)) * (1 - eio(prog(t, T.grid, T.grid + 0.35))) * 40).toFixed(2)}px)`;
  L.segG.style.color = `rgba(238,242,241,${(0.95 - 0.45 * la).toFixed(3)})`;
  L.segL.style.color = `rgba(238,242,241,${(0.5 + 0.45 * la).toFixed(3)})`;
  // section heads give way to the column heads
  L.secs.forEach((e, r) => {
    const a = listAmt(t, r * 6);
    e.style.opacity = (1 - a).toFixed(3);
    e.style.transform = `translateY(${(r * SECH + a * -12).toFixed(1)}px)`;
  });
  L.cols.style.opacity = la.toFixed(3);
  L.cols.style.transform = `translateY(${((1 - la) * 8).toFixed(1)}px)`;
  const todayRoll = moved ? eio(prog(t, T.release + 0.5, T.release + 0.9)) : 0;
  L.secRolls.forEach((e) => (e.style.transform = `translateY(${(-todayRoll * 18).toFixed(2)}px)`));

  L.rowhl.style.opacity = (s.rh * la).toFixed(3);
  L.rowhl.style.transform = `translateY(${s.ry.toFixed(2)}px)`;

  ITEMS.forEach((_, i) => {
    const o = L.its[i];
    const p = itemPos(i, moved, t);
    // the list shows 13 rows; the rest fade out
    const row = moved && i > FILE ? i - 1 : i;
    let vis = 1;
    if (row >= LIST_ROWS) vis = 1 - p.a;
    if (i === FILE && moved) vis = t < T.release ? 1 : 1 - prog(t, T.release, T.release + 0.25);
    o.el.style.opacity = vis.toFixed(3);
    o.ic.style.transform = `translate(${p.icx.toFixed(2)}px,${p.icy.toFixed(2)}px) scale(${p.s.toFixed(4)})`;
    o.nm.style.transform = `translate(${p.nx.toFixed(2)}px,${p.ny.toFixed(2)}px)`;
    o.mt.style.transform = `translate(${p.mx.toFixed(2)}px,${p.my.toFixed(2)}px)`;
    o.ex.style.opacity = p.a.toFixed(3);
    o.ex.style.transform = `translate(0px,${(LIST_TOP + row * ROW + (1 - p.a) * 10).toFixed(1)}px)`;
    // the photo's own tile stays as a ghost while it is dragged away
    if (i === FILE) o.ic.style.opacity = dragging || (moved && t >= T.release) ? ".28" : "1";
    if (o.fold && o.fr && o.gl) {
      const op = s.open[i] * (1 - p.a);
      const bump = i === TARGET && moved ? Math.sin(Math.PI * prog(t, T.release + 0.38, T.release + 0.86)) * 0.07 : 0;
      o.fold.style.transform = `translateY(${(-op * 8).toFixed(2)}px) scale(${(1 + op * 0.05 + bump).toFixed(4)})`;
      o.fr.style.transform = `rotateX(${(-op * 36).toFixed(2)}deg)`;
      o.pps[0].style.transform = `translateY(${(18 - op * 24).toFixed(2)}px) rotate(${(2 + op * 4).toFixed(2)}deg)`;
      // Brand Kit's photo print shows only once the file has landed
      const landed = i === TARGET && moved ? eout(prog(t, T.release + 0.15, T.release + 0.6)) : 0;
      if (i === TARGET) {
        o.pps[1].style.opacity = landed.toFixed(3);
        o.pps[1].style.transform = `translateY(${(30 - landed * 12 - op * 30).toFixed(2)}px) rotate(-2deg)`;
      } else o.pps[1].style.transform = `translateY(${(22 - op * 20).toFixed(2)}px)`;
      o.gl.style.opacity = (0.12 + op * 0.5).toFixed(3);
      const rr = i === TARGET && moved ? eio(prog(t, T.release + 0.5, T.release + 0.9)) : 0;
      o.rolls.forEach((e) => (e.style.transform = `translateY(${(-rr * 18).toFixed(2)}px)`));
    }
  });

  // the dragged photo: lifts off its tile, trails the cursor with a lean, then shrinks into Brand Kit
  let dOp = 0;
  let dx = 0;
  let dy = 0;
  let dsc = 1;
  let drot = 0;
  if (moved && t >= T.press && t < T.release + 0.5) {
    const lift = eoq(prog(t, T.press, T.press + 0.3));
    const [lx, ly] = cursorAt(Math.max(T.press, t - 0.05));
    const [px, py] = cursorAt(Math.max(T.press, t - 0.13));
    const fp = itemPos(FILE, false, T.press);
    const ox = CX + fp.icx + 16;
    const oy = CY + fp.icy;
    const hx = lx - 68 - 12;
    const hy = ly - 68 - 10;
    dx = lerp(ox, hx, lift);
    dy = lerp(oy, hy, lift);
    dsc = 1 + 0.05 * lift - 0.04 * Math.sin(Math.PI * prog(t, T.press, T.press + 0.25));
    drot = cl((lx - px) * 0.06, -9, 9) * lift + cl((ly - py) * 0.02, -3, 3);
    dOp = 1;
    if (t >= T.release) {
      const u = eio(prog(t, T.release, T.release + 0.36));
      const g = gridPos(0, 0, 0);
      const tx = CX + g.icx + 16;
      const ty = CY + g.icy - 10;
      dx = lerp(dx, tx, u);
      dy = lerp(dy, ty, u);
      dsc = lerp(dsc, 0.5, u);
      drot = lerp(drot, -4, u);
      dOp = 1 - prog(t, T.release + 0.14, T.release + 0.34);
    }
  }
  L.drag.style.opacity = dOp.toFixed(3);
  L.drag.style.transform = `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px) rotate(${drot.toFixed(2)}deg) scale(${dsc.toFixed(3)})`;
  L.badge.style.transform = `scale(${eoq(prog(t, T.press + 0.12, T.press + 0.4)).toFixed(3)})`;

  // the tint switch: same in both layers, a little squash as it flips
  const on = eio(prog(t, T.tint1, T.tint1 + 0.36)) * (1 - eio(prog(t, T.tint2, T.tint2 + 0.36)));
  const squash =
    1 + 0.18 * Math.sin(Math.PI * prog(t, T.tint1, T.tint1 + 0.36)) + 0.18 * Math.sin(Math.PI * prog(t, T.tint2, T.tint2 + 0.36));
  L.th.style.transform = `translateX(${(on * 28).toFixed(2)}px) scaleX(${squash.toFixed(3)})`;
  L.fill.style.opacity = on.toFixed(3);
}

/** Draws the loop at t seconds (wrapped to 0–21). */
export function render(P: Parts, time: number) {
  const t = ((time % T.LOOP) + T.LOOP) % T.LOOP;
  let dt = t - lastT;
  if (dt < 0 || dt > 0.25 || lastT < 0) {
    // a jump: replay the eased state from 0 at 60 fps, so any t looks as it does in playback
    resetState();
    wasDrawn = { A: true, B: true };
    lastT = -1;
    for (let k = 0; k / 60 < t; k++) {
      const f = k / 60;
      advance(f, lastT < 0 ? 1 / 60 : f - lastT);
      lastT = f;
    }
    dt = lastT < 0 ? 1 / 60 : t - lastT;
  }
  lastT = t;
  const { top, bottom, local, drawn } = advance(t, dt);
  const layer = (k: Key) => (k === "A" ? P.A : P.B);
  for (const k of drawn) drawLayer(layer(k), st[k], t, movedOf(k, t));

  const Top = layer(top);
  const Bottom = layer(bottom);
  Top.el.style.zIndex = "2";
  Bottom.el.style.zIndex = "1";
  if (local !== null) {
    const u = maskURL(local);
    Top.el.style.webkitMaskImage = Top.el.style.maskImage = `url(${u})`;
    Top.el.style.webkitMaskSize = Top.el.style.maskSize = "100% 100%";
    Bottom.el.style.webkitMaskImage = Bottom.el.style.maskImage = "none";
    masked = true;
  } else if (masked) {
    for (const L of [P.A, P.B]) L.el.style.webkitMaskImage = L.el.style.maskImage = "none";
    masked = false;
  }
  Bottom.el.style.visibility = local === null ? "hidden" : "visible";
  Top.el.style.visibility = "visible";

  drawDust(P.dust, t, P.palettes);
  const [cx, cy] = cursorAt(t);
  const pr = pressAmt(t);
  P.cursor.style.transform = `translate(${(cx - 4).toFixed(1)}px,${(cy - 3).toFixed(1)}px) scale(${(1 - pr * 0.12).toFixed(3)})`;
}
