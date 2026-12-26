// Geometry on the 1920 × 1080 stage: the measured parts, and where each item sits in grid and list view.
import { FILE, ITEMS } from "../content";
import { T, eio, lerp, listAmt, prog } from "./timeline";

export const S = 1920;
export const SH = 1080;
/** The content box's origin on the stage (sidebar 304 + padding 40, toolbar 88 + 28). */
export const CX = 304 + 40;
export const CY = 116;
/** Grid: column pitch, section height. Icons are 168 × 136. */
export const PITCH = 256;
export const SECH = 300;
export const ICON_W = 168;
export const ICON_H = 136;
/** List: rows of 64 from y 52, 13 rows visible. */
export const ROW = 64;
export const LIST_TOP = 52;
export const LIST_ROWS = 13;

export type Rect = { x: number; y: number; w: number; h: number };

/** Measured once the fonts are in: name and meta widths (to centre them), the pinned items, the switch, the view toggle. */
export const G = {
  nmW: [] as number[],
  mtW: [] as number[],
  items: [] as Rect[],
  navTop: 0,
  sw: { x: 0, y: 0, w: 0, h: 0, cx: 0, cy: 0 },
  segG: { x: 0, y: 0, w: 0, h: 0 } as Rect,
  segL: { x: 0, y: 0, w: 0, h: 0 } as Rect,
};

/** An element's box in stage pixels, whatever the stage's scale. */
export function rectOf(el: Element, stage: HTMLElement): Rect {
  const r = el.getBoundingClientRect();
  const s = stage.getBoundingClientRect();
  const k = s.width / S;
  return { x: (r.left - s.left) / k, y: (r.top - s.top) / k, w: r.width / k, h: r.height / k };
}

export type Pos = { icx: number; icy: number; s: number; nx: number; ny: number; mx: number; my: number };

/** Grid: icon at the column, name and meta centred under it. */
export function gridPos(sec: number, col: number, i: number): Pos {
  const top = sec * SECH + 48;
  return {
    icx: col * PITCH + 44,
    icy: top,
    s: 1,
    nx: col * PITCH + 128 - G.nmW[i] / 2,
    ny: top + 156,
    mx: col * PITCH + 128 - G.mtW[i] / 2,
    my: top + 180,
  };
}

/** List: a 0.3-scale icon, the name beside it, the count in the Size column. */
export function listPos(row: number): Pos {
  const y = LIST_TOP + row * ROW;
  return { icx: 16, icy: y + 12, s: 0.3, nx: 84, ny: y + 22, mx: 760, my: y + 23 };
}

/**
 * Where item i is at time t. `moved`: the photo has been (or is being) dragged out in this layer,
 * so once it drops the items after it close the gap, one after another.
 */
export function itemPos(i: number, moved: boolean, t: number): Pos & { a: number } {
  const it = ITEMS[i];
  let col = i % 6;
  let row = i;
  if (it.sec === 0 && i > FILE && moved) {
    const u = eio(prog(t, T.release + 0.3 + (i - FILE) * 0.04, T.release + 0.9 + (i - FILE) * 0.04));
    col = lerp(i % 6, (i % 6) - 1, u);
  }
  if (i > FILE && moved) {
    const u = eio(prog(t, T.release + 0.3 + (i - FILE) * 0.025, T.release + 0.9 + (i - FILE) * 0.025));
    row = lerp(i, i - 1, u);
  }
  const g = gridPos(it.sec, col, i);
  const l = listPos(row);
  const a = listAmt(t, i);
  return {
    icx: lerp(g.icx, l.icx, a),
    icy: lerp(g.icy, l.icy, a),
    s: lerp(g.s, l.s, a),
    nx: lerp(g.nx, l.nx, a),
    ny: lerp(g.ny, l.ny, a),
    mx: lerp(g.mx, l.mx, a),
    my: lerp(g.my, l.my, a),
    a,
  };
}
