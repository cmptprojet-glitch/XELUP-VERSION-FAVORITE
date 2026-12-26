"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";

interface BioNodeSpec {
  id: string;
  label: string;
  group?: string;
  color?: string;
}

interface BioEdgeSpec {
  from: string;
  to: string;
  label?: string;
  kind?: "activate" | "inhibit" | "transport" | "default";
}

interface BioNetworkSpec {
  title?: string;
  layout?: "breadthfirst" | "circle" | "cose" | "grid" | "concentric";
  nodes: BioNodeSpec[];
  edges: BioEdgeSpec[];
}

const GROUP_COLORS: Record<string, string> = {
  organ: "#fb7185",
  hormone: "#fbbf24",
  cell: "#34d399",
  molecule: "#38bdf8",
  gene: "#c084fc",
  enzyme: "#fb923c",
};

function parseBioNetwork(raw: string): BioNetworkSpec | null {
  const trimmed = raw.trim();
  if (!trimmed || !trimmed.startsWith("{")) return null;
  try {
    const obj = JSON.parse(trimmed.replace(/,\s*([}\]])/g, "$1")) as BioNetworkSpec;
    if (!Array.isArray(obj.nodes) || obj.nodes.length === 0) return null;
    return {
      title: obj.title,
      layout: obj.layout || "breadthfirst",
      nodes: obj.nodes.filter((n) => n && n.id && n.label),
      edges: Array.isArray(obj.edges) ? obj.edges.filter((e) => e && e.from && e.to) : [],
    };
  } catch {
    return null;
  }
}

export const BioNetworkCard = React.memo(function BioNetworkCard({
  code,
}: {
  code: string;
}) {
  const spec = useMemo(() => parseBioNetwork(code), [code]);
  const containerRef = useRef<HTMLDivElement>(null);
  const cyRef = useRef<{ destroy: () => void; fit: () => void; layout: (opts: { name: string; directed?: boolean; padding?: number; animate?: boolean }) => { run: () => void } } | null>(null);
  const [layoutMode, setLayoutMode] = useState<string>(spec?.layout || "breadthfirst");

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !spec) return;
    let cancelled = false;

    const init = async () => {
      try {
        const mod = await import("cytoscape");
        if (cancelled || !containerRef.current) return;
        const cytoscape = mod.default ?? mod;
        const elements = [
          ...spec.nodes.map((n, i) => ({
            data: {
              id: n.id,
              label: n.label,
              bg: n.color || (n.group ? GROUP_COLORS[n.group.toLowerCase()] : undefined) || ["#38bdf8", "#34d399", "#fbbf24", "#c084fc", "#fb7185"][i % 5],
            },
          })),
          ...spec.edges.map((e, i) => ({
            data: {
              id: `e-${i}`,
              source: e.from,
              target: e.to,
              label: e.label || "",
              kind: e.kind || "default",
            },
          })),
        ];

        const cy = cytoscape({
          container: containerRef.current,
          elements,
          style: [
            {
              selector: "node",
              style: {
                "background-color": "#13151b",
                "border-width": 1.6,
                "border-color": "data(bg)",
                label: "data(label)",
                color: "#f4f4f5",
                "font-size": "11px",
                "font-weight": 600,
                "text-valign": "center",
                "text-halign": "center",
                "text-wrap": "wrap",
                "text-max-width": "110px",
                shape: "round-rectangle",
                width: "label",
                height: "label",
                padding: "10px",
              },
            },
            {
              selector: "edge",
              style: {
                width: 1.8,
                "line-color": "#a1a1aa",
                "target-arrow-color": "#a1a1aa",
                "target-arrow-shape": "triangle",
                "curve-style": "bezier",
                label: "data(label)",
                color: "#d4d4d8",
                "font-size": "9.5px",
                "text-background-color": "#0c0d10",
                "text-background-opacity": 0.9,
                "text-background-padding": "2px",
              },
            },
            {
              selector: 'edge[kind="activate"]',
              style: {
                "line-color": "#34d399",
                "target-arrow-color": "#34d399",
              },
            },
            {
              selector: 'edge[kind="inhibit"]',
              style: {
                "line-color": "#fb7185",
                "target-arrow-color": "#fb7185",
                "target-arrow-shape": "tee",
                "line-style": "dashed",
              },
            },
            {
              selector: 'edge[kind="transport"]',
              style: {
                "line-color": "#38bdf8",
                "target-arrow-color": "#38bdf8",
                "line-style": "dotted",
              },
            },
          ],
          layout: {
            name: layoutMode,
            directed: true,
            padding: 26,
            animate: false,
          } as { name: "breadthfirst" | "circle" | "cose" | "grid" | "concentric"; directed: boolean; padding: number; animate: boolean },
          minZoom: 0.45,
          maxZoom: 2.2,
          wheelSensitivity: 0.25,
        });

        cyRef.current = cy as unknown as typeof cyRef.current;
      } catch {
        // leave empty safely
      }
    };

    void init();
    return () => {
      cancelled = true;
      try {
        cyRef.current?.destroy();
      } catch {
        // ignore
      }
      cyRef.current = null;
    };
  }, [spec, layoutMode]);

  if (!spec) {
    return (
      <pre className="my-3 overflow-x-auto rounded-2xl border border-white/10 bg-[#0d0d10] p-3.5 text-xs text-white/80">
        <code>{code}</code>
      </pre>
    );
  }

  return (
    <div className="my-3 overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0c0d10] p-4 shadow-[0_12px_32px_-14px_rgba(0,0,0,0.9)]">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-2">
        <div className="flex items-center gap-2 text-sm">
          <span className="text-[11px] font-medium text-emerald-300">
            Réseau biologique · Cytoscape
          </span>
          {spec.title && (
            <>
              <span aria-hidden="true" className="text-white/30">·</span>
              <span className="font-medium text-white">{spec.title}</span>
            </>
          )}
        </div>
        <div className="flex items-center gap-1">
          {(
            [
              ["breadthfirst", "Hiérarchique"],
              ["circle", "Cercle"],
              ["cose", "Réseau"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setLayoutMode(id)}
              className={`cursor-pointer rounded-md border px-2 py-0.5 text-[10.5px] font-medium transition-colors ${
                layoutMode === id
                  ? "border-emerald-400/50 bg-emerald-400/15 text-emerald-200"
                  : "border-white/10 bg-white/[0.03] text-white/60 hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            title="Recentrer"
            aria-label="Recentrer le réseau"
            onClick={() => cyRef.current?.fit()}
            className="ml-1 inline-flex size-6 cursor-pointer items-center justify-center rounded-md border border-white/10 bg-white/[0.03] text-white/60 hover:text-white"
          >
            <RotateCcw className="size-3" />
          </button>
        </div>
      </div>

      <div
        ref={containerRef}
        className="h-[290px] w-full rounded-xl border border-white/[0.06] bg-[#08090c]"
        aria-label={spec.title || "Réseau biologique interactif"}
      />

      <div className="mt-2 flex flex-wrap items-center gap-3 text-[10.5px] text-white/50">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 bg-emerald-400" /> Activation / Flux
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 border-t border-dashed border-rose-400" /> Inhibition
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 border-t border-dotted border-sky-400" /> Transport
        </span>
        <span className="ml-auto">Nœuds déplaçables à la souris</span>
      </div>
    </div>
  );
});
