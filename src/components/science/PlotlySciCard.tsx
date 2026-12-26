"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { compile } from "mathjs";

interface PlotlySpec {
  mode?: "titration" | "spectrum" | "vectorField" | "custom";
  title?: string;
  xLabel?: string;
  yLabel?: string;
  zLabel?: string;
  fn?: string;
  fx?: string;
  fy?: string;
  x?: number[];
  y?: number[];
  domain?: [number, number];
  yDomain?: [number, number];
  pKa?: number;
  Ca?: number;
  Cb?: number;
  Va?: number;
  data?: Array<Record<string, unknown>>;
  layout?: Record<string, unknown>;
}

function parsePlotlySpec(raw: string): PlotlySpec | null {
  const trimmed = raw.trim();
  if (!trimmed || !trimmed.startsWith("{")) return null;
  try {
    return JSON.parse(trimmed.replace(/,\s*([}\]])/g, "$1")) as PlotlySpec;
  } catch {
    return null;
  }
}

function buildTracesAndLayout(spec: PlotlySpec): {
  data: Array<Record<string, unknown>>;
  layout: Record<string, unknown>;
  badge: string;
} {
  const baseLayout: Record<string, unknown> = {
    paper_bgcolor: "#0c0d10",
    plot_bgcolor: "#0c0d10",
    font: { color: "#e4e4e7", family: '"Plus Jakarta Sans", ui-sans-serif, sans-serif', size: 11 },
    margin: { l: 48, r: 20, t: 28, b: 44 },
    autosize: true,
    xaxis: {
      title: spec.xLabel,
      gridcolor: "rgba(255,255,255,0.08)",
      zerolinecolor: "rgba(255,255,255,0.28)",
    },
    yaxis: {
      title: spec.yLabel,
      gridcolor: "rgba(255,255,255,0.08)",
      zerolinecolor: "rgba(255,255,255,0.28)",
    },
  };

  if (spec.mode === "titration") {
    const pKa = spec.pKa ?? 4.76;
    const Ca = spec.Ca ?? 0.1;
    const Cb = spec.Cb ?? 0.1;
    const Va = spec.Va ?? 20;
    const Ve = (Ca * Va) / Cb;
    const vs: number[] = [];
    const phs: number[] = [];
    const dpH: number[] = [];
    for (let v = 0; v <= Ve * 1.8; v += Ve / 80) {
      vs.push(Number(v.toFixed(2)));
      let pH = 7;
      if (v < 0.01) {
        pH = 0.5 * (pKa - Math.log10(Ca));
      } else if (v < Ve * 0.995) {
        pH = pKa + Math.log10(v / (Ve - v));
      } else if (Math.abs(v - Ve) <= Ve * 0.01) {
        const cSalt = (Ca * Va) / (Va + v);
        pH = 7 + 0.5 * (pKa + Math.log10(Math.max(cSalt, 1e-9)));
      } else {
        const cExc = (Cb * (v - Ve)) / (Va + v);
        pH = Math.min(14, 14 + Math.log10(Math.max(cExc, 1e-9)));
      }
      phs.push(Number(Math.max(0, Math.min(14, pH)).toFixed(2)));
    }
    for (let i = 1; i < phs.length - 1; i++) {
      dpH.push(Number(((phs[i + 1] - phs[i - 1]) / (vs[i + 1] - vs[i - 1] || 1)).toFixed(2)));
    }
    return {
      badge: "Titrage pH · Plotly",
      data: [
        {
          x: vs,
          y: phs,
          name: "pH(V)",
          type: "scatter",
          mode: "lines",
          line: { color: "#38bdf8", width: 2.5 },
        },
        {
          x: vs.slice(1, -1),
          y: dpH,
          name: "dpH/dV",
          yaxis: "y2",
          type: "scatter",
          mode: "lines",
          line: { color: "#fb923c", width: 1.5, dash: "dot" },
        },
      ],
      layout: {
        ...baseLayout,
        xaxis: { ...((baseLayout.xaxis as object) || {}), title: spec.xLabel || "Volume versé V (mL)" },
        yaxis: { ...((baseLayout.yaxis as object) || {}), title: "pH", range: [0, 14] },
        yaxis2: {
          title: "dpH/dV",
          overlaying: "y",
          side: "right",
          showgrid: false,
          color: "#fb923c",
        },
        legend: { orientation: "h", y: 1.12 },
      },
    };
  }

  if (spec.mode === "vectorField" && spec.fx && spec.fy) {
    const [xMin, xMax] = spec.x?.length === 2 ? spec.x : [-3, 3];
    const [yMin, yMax] = spec.y?.length === 2 ? spec.y : [-3, 3];
    const fxC = compile(spec.fx);
    const fyC = compile(spec.fy);
    const segX: Array<number | null> = [];
    const segY: Array<number | null> = [];
    const steps = 9;
    for (let ix = 0; ix < steps; ix++) {
      for (let iy = 0; iy < steps; iy++) {
        const x = xMin + ((xMax - xMin) * ix) / (steps - 1);
        const y = yMin + ((yMax - yMin) * iy) / (steps - 1);
        try {
          const u = Number(fxC.evaluate({ x, y }));
          const v = Number(fyC.evaluate({ x, y }));
          const norm = Math.hypot(u, v) || 1;
          const scale = Math.min(0.45, ((xMax - xMin) / steps) * 0.45);
          segX.push(x, x + (u / norm) * scale, null);
          segY.push(y, y + (v / norm) * scale, null);
        } catch {
          // skip
        }
      }
    }
    return {
      badge: "Champ de vecteurs · Plotly",
      data: [
        {
          x: segX,
          y: segY,
          type: "scatter",
          mode: "lines",
          line: { color: "#34d399", width: 1.8 },
          hoverinfo: "skip",
        },
      ],
      layout: baseLayout,
    };
  }

  if (spec.mode === "spectrum") {
    return {
      badge: "Spectre · Plotly",
      data: spec.data ?? [
        {
          x: spec.x ?? [],
          y: spec.y ?? [],
          type: "scatter",
          mode: "lines",
          line: { color: "#c084fc", width: 2 },
        },
      ],
      layout: {
        ...baseLayout,
        xaxis: {
          ...((baseLayout.xaxis as object) || {}),
          title: spec.xLabel || "Nombre d'onde (cm⁻¹)",
          autorange: "reversed",
        },
        yaxis: {
          ...((baseLayout.yaxis as object) || {}),
          title: spec.yLabel || "Transmittance (%)",
        },
      },
    };
  }

  return {
    badge: "Graphique · Plotly",
    data: spec.data ?? [],
    layout: {
      ...baseLayout,
      ...(spec.layout ?? {}),
      paper_bgcolor: "#0c0d10",
      plot_bgcolor: "#0c0d10",
      font: { color: "#e4e4e7", size: 11 },
    },
  };
}

export const PlotlySciCard = React.memo(function PlotlySciCard({
  code,
}: {
  code: string;
}) {
  const spec = useMemo(() => parsePlotlySpec(code), [code]);
  const built = useMemo(() => (spec ? buildTracesAndLayout(spec) : null), [spec]);
  const plotRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const el = plotRef.current;
    if (!el || !built) return;
    let cancelled = false;
    let purgeFn: ((target: HTMLElement) => void) | null = null;

    const render = async () => {
      try {
        const mod = await import("plotly.js-dist-min");
        if (cancelled || !plotRef.current) return;
        const Plotly = (mod.default ?? mod) as unknown as {
          newPlot: (
            el: HTMLElement,
            data: Array<Record<string, unknown>>,
            layout: Record<string, unknown>,
            config?: Record<string, unknown>
          ) => Promise<void>;
          purge: (el: HTMLElement) => void;
        };
        purgeFn = Plotly.purge;
        await Plotly.newPlot(plotRef.current, built.data, built.layout, {
          responsive: true,
          displaylogo: false,
          modeBarButtonsToRemove: ["lasso2d", "select2d"],
        });
        setError(false);
      } catch {
        if (!cancelled) setError(true);
      }
    };

    void render();
    return () => {
      cancelled = true;
      if (purgeFn && el) {
        try {
          purgeFn(el);
        } catch {
          // ignore
        }
      }
    };
  }, [built]);

  if (!spec || !built) {
    return (
      <pre className="my-3 overflow-x-auto rounded-2xl border border-white/10 bg-[#0d0d10] p-3.5 text-xs text-white/80">
        <code>{code}</code>
      </pre>
    );
  }

  return (
    <div className="my-3 overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0c0d10] p-4 shadow-[0_12px_32px_-14px_rgba(0,0,0,0.9)]">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-2">
        <div className="flex items-center gap-2 text-sm">
          <span className="text-[11px] font-medium text-amber-300">
            {built.badge}
          </span>
          {spec.title && (
            <>
              <span aria-hidden="true" className="text-white/30">·</span>
              <span className="font-medium text-white">{spec.title}</span>
            </>
          )}
        </div>
      </div>
      {error ? (
        <div className="py-6 text-center text-xs text-white/55">
          Impossible de tracer ce graphique Plotly.
        </div>
      ) : (
        <div
          ref={plotRef}
          className="h-[300px] w-full"
          aria-label={spec.title || "Graphique scientifique interactif"}
        />
      )}
    </div>
  );
});
