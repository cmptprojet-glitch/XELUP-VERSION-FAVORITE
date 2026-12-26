// The 21-second loop: its beats, the eases and the press pulses of the cursor.

/** Seconds. press/release: the photo drag; list/grid: the view toggles; tint1/tint2: the two tint swaps. */
export const T = {
  press: 4.2,
  release: 6.45,
  list: 8.6,
  grid: 11.7,
  tint1: 13.7,
  tint2: 18.3,
  LOOP: 21,
  /** Each dissolve starts 0.1 s after its click (set below). */
  dis1: 0,
  dis2: 0,
};
T.dis1 = T.tint1 + 0.1;
T.dis2 = T.tint2 + 0.1;

export const cl = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Cubic in-out. */
export const eio = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** Quartic out. */
export const eout = (t: number) => 1 - Math.pow(1 - t, 4);
/** Quintic out. */
export const eoq = (t: number) => 1 - Math.pow(1 - t, 5);
/** 0 → 1 as t goes from a to b, clamped. */
export const prog = (t: number, a: number, b: number) => cl((t - a) / (b - a));

/** How far item k is into list view (0 grid, 1 list): each item follows 0.026 s after the one before. */
export function listAmt(t: number, k: number) {
  const d = k * 0.026;
  return eio(prog(t, T.list + d, T.list + d + 0.7)) * (1 - eio(prog(t, T.grid + d, T.grid + d + 0.7)));
}

/** The cursor's press (it shrinks 12 %): short pulses on each click, held while dragging. */
export function pressAmt(t: number) {
  const p = (c: number) => Math.exp(-Math.pow((t - c) / 0.09, 2));
  return Math.max(
    p(T.list),
    p(T.grid),
    p(T.tint1),
    p(T.tint2),
    t > T.press && t < T.release ? 1 : 0,
    p(T.press),
    p(T.release),
  );
}
