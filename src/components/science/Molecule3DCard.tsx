"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";

interface Molecule3DSpec {
  title?: string;
  formula?: string;
  xyz?: string;
  sdf?: string;
  pdb?: string;
  smiles?: string;
  description?: string;
}

type RenderStyle = "ballstick" | "stick" | "sphere";

// Accurate built-in 3D XYZ coordinates (in Ångströms) for classic molecules
const BUILTIN_XYZ: Record<string, { title: string; formula: string; xyz: string }> = {
  n2: {
    title: "Diazote (N₂)",
    formula: "N₂ · Triple liaison N≡N (1,10 Å)",
    xyz: `2
Diazote N2
N  -0.5488  0.0000  0.0000
N   0.5488  0.0000  0.0000`,
  },
  o2: {
    title: "Dioxygène (O₂)",
    formula: "O₂ · Double liaison O=O (1,21 Å)",
    xyz: `2
Dioxygene O2
O  -0.6040  0.0000  0.0000
O   0.6040  0.0000  0.0000`,
  },
  h2: {
    title: "Dihydrogène (H₂)",
    formula: "H₂ · Liaison simple H–H (0,74 Å)",
    xyz: `2
Dihydrogene H2
H  -0.3700  0.0000  0.0000
H   0.3700  0.0000  0.0000`,
  },
  h2o: {
    title: "Eau (H₂O)",
    formula: "H₂O · Coudée (104,5°)",
    xyz: `3
Eau H2O
O   0.0000  0.0000  0.1173
H   0.0000  0.7572 -0.4692
H   0.0000 -0.7572 -0.4692`,
  },
  co2: {
    title: "Dioxyde de carbone (CO₂)",
    formula: "CO₂ · Linéaire (180°)",
    xyz: `3
CO2
C   0.0000  0.0000  0.0000
O   0.0000  0.0000  1.1600
O   0.0000  0.0000 -1.1600`,
  },
  nh3: {
    title: "Ammoniac (NH₃)",
    formula: "NH₃ · Pyramide trigonale (107°)",
    xyz: `4
Ammoniac NH3
N   0.0000  0.0000  0.0000
H   0.0000 -0.9377 -0.3816
H   0.8121  0.4689 -0.3816
H  -0.8121  0.4689 -0.3816`,
  },
  ch4: {
    title: "Méthane (CH₄)",
    formula: "CH₄ · Tétraédrique (109,5°)",
    xyz: `5
Methane CH4
C   0.0000  0.0000  0.0000
H   0.6291  0.6291  0.6291
H  -0.6291 -0.6291  0.6291
H  -0.6291  0.6291 -0.6291
H   0.6291 -0.6291 -0.6291`,
  },
  c2h4: {
    title: "Éthène (C₂H₄)",
    formula: "C₂H₄ · Plane (120°)",
    xyz: `6
Ethene C2H4
C   0.0000  0.0000  0.6695
C   0.0000  0.0000 -0.6695
H   0.0000  0.9289  1.2321
H   0.0000 -0.9289  1.2321
H   0.0000  0.9289 -1.2321
H   0.0000 -0.9289 -1.2321`,
  },
  c2h2: {
    title: "Éthyne / Acétylène (C₂H₂)",
    formula: "C₂H₂ · Linéaire (180°)",
    xyz: `4
Ethyne C2H2
C   0.0000  0.0000  0.6000
C   0.0000  0.0000 -0.6000
H   0.0000  0.0000  1.6600
H   0.0000  0.0000 -1.6600`,
  },
  c2h6: {
    title: "Éthane (C₂H₆)",
    formula: "C₂H₆ · Conformation décalée",
    xyz: `8
Ethane C2H6
C   0.0000  0.0000  0.7680
C   0.0000  0.0000 -0.7680
H  -1.0192  0.0000  1.1573
H   0.5096  0.8826  1.1573
H   0.5096 -0.8826  1.1573
H   1.0192  0.0000 -1.1573
H  -0.5096  0.8826 -1.1573
H  -0.5096 -0.8826 -1.1573`,
  },
  c2h5oh: {
    title: "Éthanol (C₂H₅OH)",
    formula: "CH₃–CH₂–OH",
    xyz: `9
Ethanol C2H5OH
C  -0.7500 -0.2500  0.0000
C   0.7000  0.2200  0.0000
O   1.5500 -0.9200  0.0000
H  -1.3600  0.6500  0.0000
H  -0.9600 -0.8200  0.9000
H  -0.9600 -0.8200 -0.9000
H   0.8900  0.8200  0.8900
H   0.8900  0.8200 -0.8900
H   2.4500 -0.6000  0.0000`,
  },
  ch3cooh: {
    title: "Acide éthanoïque (CH₃COOH)",
    formula: "CH₃–COOH · Groupe carboxyle",
    xyz: `8
Acide ethanoique
C  -1.1500  0.0000  0.0000
C   0.3500  0.0500  0.0000
O   0.9800  1.0900  0.0000
O   1.0200 -1.1300  0.0000
H  -1.5000 -0.5100  0.8900
H  -1.5000 -0.5100 -0.8900
H  -1.5200  1.0200  0.0000
H   1.9600 -0.9600  0.0000`,
  },
  c6h6: {
    title: "Benzène (C₆H₆)",
    formula: "C₆H₆ · Cycle aromatique plan",
    xyz: `12
Benzene C6H6
C   1.3900  0.0000  0.0000
C   0.6950  1.2038  0.0000
C  -0.6950  1.2038  0.0000
C  -1.3900  0.0000  0.0000
C  -0.6950 -1.2038  0.0000
C   0.6950 -1.2038  0.0000
H   2.4700  0.0000  0.0000
H   1.2350  2.1391  0.0000
H  -1.2350  2.1391  0.0000
H  -2.4700  0.0000  0.0000
H  -1.2350 -2.1391  0.0000
H   1.2350 -2.1391  0.0000`,
  },
  hcl: {
    title: "Chlorure d'hydrogène (HCl)",
    formula: "HCl · Molécule polaire (1,27 Å)",
    xyz: `2
HCl
H  -0.6350  0.0000  0.0000
Cl  0.6350  0.0000  0.0000`,
  },
  so2: {
    title: "Dioxyde de soufre (SO₂)",
    formula: "SO₂ · Coudée (119°)",
    xyz: `3
SO2
S   0.0000  0.0000  0.3000
O   0.0000  1.2300 -0.4300
O   0.0000 -1.2300 -0.4300`,
  },
  h2so4: {
    title: "Acide sulfurique (H₂SO₄)",
    formula: "H₂SO₄ · Tétraédrique autour de S",
    xyz: `7
H2SO4
S   0.0000  0.0000  0.0000
O   0.0000  1.1800  0.8000
O   0.0000 -1.1800  0.8000
O   1.2400  0.0000 -0.9600
O  -1.2400  0.0000 -0.9600
H   1.9800  0.4800 -0.5600
H  -1.9800 -0.4800 -0.5600`,
  },
};

const ALIAS_MAP: Record<string, string> = {
  "n#n": "n2",
  "diazote": "n2",
  "azote": "n2",
  "nitrogen": "n2",
  "o=o": "o2",
  "dioxygene": "o2",
  "oxygene": "o2",
  "h-h": "h2",
  "[h][h]": "h2",
  "dihydrogene": "h2",
  "eau": "h2o",
  "water": "h2o",
  "o": "h2o",
  "o=c=o": "co2",
  "dioxyde de carbone": "co2",
  "n": "nh3",
  "ammoniac": "nh3",
  "c": "ch4",
  "methane": "ch4",
  "c=c": "c2h4",
  "ethene": "c2h4",
  "ethylene": "c2h4",
  "c#c": "c2h2",
  "ethyne": "c2h2",
  "acetylene": "c2h2",
  "cc": "c2h6",
  "ethane": "c2h6",
  "cco": "c2h5oh",
  "ethanol": "c2h5oh",
  "cc(=o)o": "ch3cooh",
  "acide ethanoique": "ch3cooh",
  "acide acetique": "ch3cooh",
  "c1=cc=cc=c1": "c6h6",
  "benzene": "c6h6",
  "hcl": "hcl",
  "o=s=o": "so2",
  "so2": "so2",
  "h2so4": "h2so4",
  "acide sulfurique": "h2so4",
};

function normalizeKey(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[₀₁₂₃₄₅₆₇₈₉]/g, (ch) => String("₀₁₂₃₄₅₆₇₈₉".indexOf(ch)))
    .trim();
}

function parseMolecule3DSpec(raw: string): {
  data: string;
  format: "xyz" | "sdf" | "pdb";
  title: string;
  formula?: string;
  description?: string;
} | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("{")) {
    try {
      const obj = JSON.parse(trimmed.replace(/,\s*([}\]])/g, "$1")) as Molecule3DSpec;
      if (obj.xyz?.trim()) {
        return {
          data: obj.xyz.trim(),
          format: "xyz",
          title: obj.title || obj.formula || "Structure 3D",
          formula: obj.formula,
          description: obj.description,
        };
      }
      if (obj.sdf?.trim()) {
        return {
          data: obj.sdf.trim(),
          format: "sdf",
          title: obj.title || obj.formula || "Structure 3D (SDF)",
          formula: obj.formula,
          description: obj.description,
        };
      }
      if (obj.pdb?.trim()) {
        return {
          data: obj.pdb.trim(),
          format: "pdb",
          title: obj.title || obj.formula || "Macromolécule 3D (PDB)",
          formula: obj.formula,
          description: obj.description,
        };
      }
      const candidates = [obj.formula, obj.smiles, obj.title].filter(
        (v): v is string => typeof v === "string" && v.trim().length > 0
      );
      for (const c of candidates) {
        const key = normalizeKey(c);
        const hitKey = BUILTIN_XYZ[key] ? key : ALIAS_MAP[key];
        if (hitKey && BUILTIN_XYZ[hitKey]) {
          const b = BUILTIN_XYZ[hitKey];
          return {
            data: b.xyz,
            format: "xyz",
            title: obj.title || b.title,
            formula: obj.formula || b.formula,
            description: obj.description,
          };
        }
      }
      return null;
    } catch {
      return null;
    }
  }

  // Raw PDB or XYZ directly
  if (/^(ATOM|HETATM|HEADER)\s/m.test(trimmed)) {
    return { data: trimmed, format: "pdb", title: "Macromolécule 3D (PDB)" };
  }
  const lines = trimmed.split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length >= 3 && /^\d+$/.test(lines[0])) {
    return { data: trimmed, format: "xyz", title: lines[1] || "Structure 3D" };
  }

  // Lookup by name / formula / SMILES
  const key = normalizeKey(lines[0].replace(/^#\s*/, ""));
  const hitKey = BUILTIN_XYZ[key] ? key : ALIAS_MAP[key];
  if (hitKey && BUILTIN_XYZ[hitKey]) {
    const b = BUILTIN_XYZ[hitKey];
    return { data: b.xyz, format: "xyz", title: b.title, formula: b.formula };
  }
  return null;
}

const ELEMENT_COLORS: Record<string, string> = {
  H: "#e4e4e7",
  C: "#71717a",
  N: "#60a5fa",
  O: "#fb7185",
  S: "#facc15",
  P: "#fb923c",
  Cl: "#4ade80",
  CL: "#4ade80",
  F: "#34d399",
};

interface ViewerHandle {
  setStyle: (sel: Record<string, unknown>, style: Record<string, unknown>) => void;
  render: () => void;
  zoomTo: () => void;
  spin: (on: boolean) => void;
  clear: () => void;
  addModel: (data: string, format: string) => void;
}

function parseXyzFallbackAtoms(xyz: string): Array<{ el: string; x: number; y: number; z: number }> {
  const lines = xyz.split("\n").map((l) => l.trim()).filter(Boolean);
  const out: Array<{ el: string; x: number; y: number; z: number }> = [];
  for (let i = 2; i < lines.length; i++) {
    const parts = lines[i].split(/\s+/);
    if (parts.length >= 4) {
      const x = Number(parts[1]);
      const y = Number(parts[2]);
      const z = Number(parts[3]);
      if ([x, y, z].every(Number.isFinite)) {
        out.push({ el: parts[0], x, y, z });
      }
    }
  }
  return out;
}

export const Molecule3DCard = React.memo(function Molecule3DCard({
  code,
}: {
  code: string;
}) {
  const parsed = useMemo(() => parseMolecule3DSpec(code), [code]);
  const containerRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<ViewerHandle | null>(null);
  const [styleMode, setStyleMode] = useState<RenderStyle>("ballstick");
  const [webglFailed, setWebglFailed] = useState(false);

  const applyStyle = (viewer: ViewerHandle, mode: RenderStyle) => {
    if (mode === "ballstick") {
      viewer.setStyle({}, { stick: { radius: 0.14 }, sphere: { scale: 0.28 } });
    } else if (mode === "stick") {
      viewer.setStyle({}, { stick: { radius: 0.18 } });
    } else {
      viewer.setStyle({}, { sphere: { scale: 0.88 } });
    }
    viewer.render();
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !parsed) return;
    let cancelled = false;

    const init = async () => {
      try {
        const $3Dmol = await import("3dmol");
        if (cancelled || !containerRef.current) return;
        const createViewer =
          $3Dmol.createViewer ?? ($3Dmol as unknown as { default?: { createViewer: typeof $3Dmol.createViewer } }).default?.createViewer;
        if (!createViewer) {
          setWebglFailed(true);
          return;
        }
        containerRef.current.innerHTML = "";
        const viewer = createViewer(containerRef.current, {
          backgroundColor: "#0c0d10",
          antialias: true,
        }) as unknown as ViewerHandle;
        viewer.addModel(parsed.data, parsed.format);
        applyStyle(viewer, styleMode);
        viewer.zoomTo();
        viewer.spin(true);
        viewer.render();
        viewerRef.current = viewer;
        setWebglFailed(false);
      } catch {
        if (!cancelled) setWebglFailed(true);
      }
    };

    void init();

    return () => {
      cancelled = true;
      try {
        viewerRef.current?.spin(false);
        viewerRef.current?.clear();
      } catch {
        // ignore cleanup errors
      }
      viewerRef.current = null;
    };
  }, [parsed]);

  useEffect(() => {
    if (viewerRef.current) {
      applyStyle(viewerRef.current, styleMode);
    }
  }, [styleMode]);

  const fallbackAtoms = useMemo(
    () => (parsed?.format === "xyz" ? parseXyzFallbackAtoms(parsed.data) : []),
    [parsed]
  );

  if (!parsed) {
    return (
      <pre className="my-3 overflow-x-auto rounded-2xl border border-white/10 bg-[#0d0d10] p-3.5 text-xs text-white/80">
        <code>{code}</code>
      </pre>
    );
  }

  return (
    <div className="my-3 overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0c0d10] p-4 shadow-[0_12px_32px_-14px_rgba(0,0,0,0.9)]">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-2">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-[11px] font-medium text-sky-300">
            Modèle 3D · 3Dmol
          </span>
          <span aria-hidden="true" className="text-white/30">·</span>
          <span className="font-medium text-white">{parsed.title}</span>
        </div>
        <div className="flex items-center gap-1">
          {(
            [
              ["ballstick", "Boules & bâtons"],
              ["stick", "Bâtons"],
              ["sphere", "Compact"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setStyleMode(id)}
              className={`cursor-pointer rounded-md border px-2 py-0.5 text-[10.5px] font-medium transition-colors ${
                styleMode === id
                  ? "border-sky-400/50 bg-sky-400/15 text-sky-200"
                  : "border-white/10 bg-white/[0.03] text-white/60 hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            title="Recentrer"
            aria-label="Recentrer le modèle 3D"
            onClick={() => {
              viewerRef.current?.zoomTo();
              viewerRef.current?.render();
            }}
            className="ml-1 inline-flex size-6 cursor-pointer items-center justify-center rounded-md border border-white/10 bg-white/[0.03] text-white/60 hover:text-white"
          >
            <RotateCcw className="size-3" />
          </button>
        </div>
      </div>

      {parsed.formula && (
        <div className="mb-2 font-mono text-[11px] text-white/55">
          {parsed.formula}
        </div>
      )}

      {webglFailed ? (
        <div className="flex h-[240px] flex-col items-center justify-center rounded-xl border border-white/[0.06] bg-[#08090c]">
          <svg width="260" height="180" viewBox="-3 -2 6 4" aria-label={parsed.title}>
            {fallbackAtoms.map((a, i) =>
              fallbackAtoms.slice(i + 1).map((b, j) => {
                const dist = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
                if (dist > 1.75) return null;
                return (
                  <line
                    key={`${i}-${j}`}
                    x1={a.x}
                    y1={-a.y}
                    x2={b.x}
                    y2={-b.y}
                    stroke="#a1a1aa"
                    strokeWidth={0.08}
                  />
                );
              })
            )}
            {fallbackAtoms.map((a, idx) => (
              <g key={idx}>
                <circle
                  cx={a.x}
                  cy={-a.y}
                  r={a.el === "H" ? 0.22 : 0.34}
                  fill={ELEMENT_COLORS[a.el] ?? "#94a3b8"}
                />
                <text
                  x={a.x}
                  y={-a.y + 0.11}
                  textAnchor="middle"
                  fill="#09090b"
                  fontSize="0.28"
                  fontWeight="700"
                >
                  {a.el}
                </text>
              </g>
            ))}
          </svg>
          <span className="mt-1 text-[10.5px] text-white/45">
            Projection 2D (WebGL indisponible sur ce navigateur)
          </span>
        </div>
      ) : (
        <div className="relative overflow-hidden rounded-xl border border-white/[0.06] bg-[#0c0d10]">
          <div
            ref={containerRef}
            className="h-[260px] w-full cursor-grab active:cursor-grabbing"
            aria-label={`Modèle moléculaire 3D interactif : ${parsed.title}`}
          />
          <span className="pointer-events-none absolute right-2.5 bottom-2 text-[10px] text-white/40">
            Glisser pour pivoter · Molette pour zoomer
          </span>
        </div>
      )}

      {parsed.description && (
        <p className="mt-2 text-[11.5px] leading-relaxed text-white/60">
          {parsed.description}
        </p>
      )}
    </div>
  );
});
