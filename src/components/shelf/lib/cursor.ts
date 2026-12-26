// The cursor's route through the loop: [time, x, y] stops on the stage, eased between with a slight bow.
import { ITEMS } from "../content";
import { CX, CY, G, ICON_H, ICON_W, LIST_TOP, ROW, gridPos } from "./layout";
import { eio, lerp, prog } from "./timeline";

type Stop = [number, number, number];
let PATH: Stop[] = [];

/** A pinned item's hover point. */
const navPt = (i: number): [number, number] => {
  const r = G.items[i];
  return [r.x + 140, r.y + r.h / 2];
};

/** Built after measuring: every stop is on a real part (pinned items, icons, the view toggle, the tint switch). */
export function buildPath() {
  const sw: [number, number] = [G.sw.cx + 8, G.sw.cy + 2];
  const gL: [number, number] = [G.segL.x + G.segL.w / 2 + 2, G.segL.y + G.segL.h / 2 + 2];
  const gG: [number, number] = [G.segG.x + G.segG.w / 2 + 2, G.segG.y + G.segG.h / 2 + 2];
  // A point on item i's icon in the grid (fx, fy: fractions of the icon box), at its own or a given column.
  const g = (i: number, fx: number, fy: number): [number, number] => {
    const p = gridPos(ITEMS[i].sec, i % 6, i);
    return [CX + p.icx + ICON_W * fx, CY + p.icy + ICON_H * fy];
  };
  const gm = (i: number, col: number, fx: number, fy: number): [number, number] => {
    const p = gridPos(ITEMS[i].sec, col, i);
    return [CX + p.icx + ICON_W * fx, CY + p.icy + ICON_H * fy];
  };
  const row = (r: number): [number, number] => [CX + 520, CY + LIST_TOP + r * ROW + 32];
  PATH = [
    // hover the pinned items
    [0.0, 1600, 1010], [1.0, ...navPt(2)], [1.4, ...navPt(2)], [1.8, ...navPt(3)], [2.1, ...navPt(3)],
    // rest on Launch Film (it lifts open), then pick up the photo
    [2.9, ...g(1, 0.55, 0.55)], [3.5, ...g(1, 0.55, 0.55)],
    [4.05, ...g(4, 0.5, 0.48)], [4.2, ...g(4, 0.5, 0.48)],
    // drag it over the folders into Brand Kit
    [5.0, ...g(3, 0.5, 0.25)], [5.7, ...g(2, 0.45, 0.3)], [6.2, ...g(0, 0.52, 0.45)], [6.45, ...g(0, 0.5, 0.5)],
    // list view, down the rows, back to grid
    [7.4, ...g(0, 1.2, 1.5)], [8.4, ...gL], [8.75, ...gL],
    [9.6, ...row(1)], [10.2, ...row(3)], [10.8, ...row(6)], [11.5, ...gG], [11.85, ...gG],
    // the tint switch, twice
    [12.8, ...gm(5, 4, 0.5, 1.4)], [13.5, ...sw], [13.85, ...sw],
    [15.2, ...g(9, 0.4, 0.9)], [16.0, ...g(7, 0.52, 0.5)], [17.0, ...g(7, 0.52, 0.5)], [18.1, ...sw], [18.45, ...sw],
    [19.8, ...g(10, 0.6, 1.3)], [21, 1600, 1010],
  ];
}

/** The cursor at time t: eased in-out between stops, bowed sideways by up to 35 px; still on a hold. */
export function cursorAt(t: number): [number, number] {
  for (let i = 0; i < PATH.length - 1; i++) {
    const a = PATH[i];
    const b = PATH[i + 1];
    if (t <= b[0]) {
      const u = eio(prog(t, a[0], b[0]));
      const dx = b[1] - a[1];
      const dy = b[2] - a[2];
      const len = Math.hypot(dx, dy);
      if (!len) return [a[1], a[2]];
      const bow = Math.sin(u * Math.PI) * Math.min(70, len * 0.09);
      return [lerp(a[1], b[1], u) + (-dy / len) * bow * 0.5, lerp(a[2], b[2], u) + (dx / len) * bow * 0.5];
    }
  }
  const l = PATH[PATH.length - 1];
  return [l[1], l[2]];
}
