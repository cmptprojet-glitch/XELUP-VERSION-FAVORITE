// The clock: fit the stage, measure, then play the loop (or hold still for ?rec, ?t= and reduced motion).
import { buildPath } from "./cursor";
import { buildNoise, buildParts } from "./dust";
import { loadAssets } from "./fonts";
import { G, S, SH, rectOf } from "./layout";
import { collectParts, render, resetRenderState } from "./render";
import { T } from "./timeline";

declare global {
  interface Window {
    __render?: (t: number) => void;
    __seek?: (t: number) => void;
    __ready?: Promise<void>;
    __DUR?: number;
  }
}

/** Reduced motion: the photo held over the folders, mid-drag (the cover). */
const STILL_T = 5.6;

function measure(stage: HTMLElement, P: ReturnType<typeof collectParts>) {
  const A = P.A;
  G.nmW = A.its.map((o) => o.nm.offsetWidth);
  G.mtW = A.its.map((o) => o.mt.offsetWidth);
  G.items = A.items.map((e) => rectOf(e, stage));
  G.navTop = G.items[0].y;
  const sw = rectOf(A.sw, stage);
  G.sw = { ...sw, cx: sw.x + sw.w / 2, cy: sw.y + sw.h / 2 };
  G.segG = rectOf(A.segG, stage);
  G.segL = rectOf(A.segL, stage);
}

export function startEngine(stage: HTMLElement) {
  resetRenderState();
  const params = new URLSearchParams(location.search);
  const rec = params.has("rec");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const tParam = params.get("t");

  const host = stage.parentElement;
  const fit = () => {
    const w = host?.clientWidth || innerWidth;
    const h = host?.clientHeight || innerHeight;
    const k = Math.min(w / S, h / SH);
    stage.style.left = `${(w - S) / 2}px`;
    stage.style.top = `${(h - SH) / 2}px`;
    stage.style.transform = `scale(${k})`;
  };
  fit();
  addEventListener("resize", fit);

  let ro: ResizeObserver | null = null;
  if (host && typeof ResizeObserver !== "undefined") {
    ro = new ResizeObserver(fit);
    ro.observe(host);
  }

  let raf = 0;
  let alive = true;
  window.__DUR = T.LOOP;
  window.__ready = loadAssets().then(() => {
    if (!alive) return;
    const P = collectParts(stage);
    measure(stage, P);
    buildPath();
    buildNoise();
    buildParts();
    window.__render = (t: number) => render(P, t);
    window.__seek = window.__render;
    if (rec || reduced || tParam !== null) {
      render(P, rec ? 0 : tParam !== null ? Number(tParam) || 0 : STILL_T);
      return;
    }
    const t0 = performance.now();
    const loop = (now: number) => {
      if (!alive) return;
      render(P, (now - t0) / 1000);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  });

  return () => {
    alive = false;
    cancelAnimationFrame(raf);
    removeEventListener("resize", fit);
    ro?.disconnect();
  };
}
