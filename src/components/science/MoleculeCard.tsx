"use client";

import SmilesDrawer from "smiles-drawer";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  sanitizeTopologicalSmiles,
} from "../../lib/scienceLibraries";

interface ParsedMolecule {
  smiles: string;
  title?: string;
  formula?: string;
  isReaction: boolean;
}

function normalizeSmilesLine(rawLine: string): {
  smiles: string;
  inlineTitle?: string;
} {
  let line = sanitizeTopologicalSmiles(rawLine.trim());
  let inlineTitle: string | undefined;

  // Strip trailing inline comment like "CCO # Éthanol"
  const hashIdx = line.search(/\s+(#|\/\/)\s+/);
  if (hashIdx !== -1) {
    inlineTitle = sanitizeTopologicalSmiles(
      line.slice(hashIdx).replace(/^\s*(#|\/\/)\s*/, "").trim()
    );
    line = sanitizeTopologicalSmiles(line.slice(0, hashIdx).trim());
  }

  // Normalize reaction arrows that models sometimes emit instead of ">>"
  if (/\s*(?:->|=>|⇌|<=>|⟶)\s*/.test(line) && !line.includes(">>")) {
    line = line
      .replace(/\s*(?:->|=>|⇌|<=>|⟶)\s*/g, ">>")
      .replace(/\s+\+\s+/g, ".");
  }

  return { smiles: sanitizeTopologicalSmiles(line), inlineTitle };
}

function parseSmilesBlock(raw: string): ParsedMolecule | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("{")) {
    try {
      const cleaned = trimmed.replace(/,\s*([}\]])/g, "$1");
      const obj = JSON.parse(cleaned) as {
        smiles?: string;
        reaction?: string;
        title?: string;
        name?: string;
        formula?: string;
      };
      const rawSmiles = sanitizeTopologicalSmiles(
        (obj.smiles || obj.reaction || "").trim()
      );
      if (!rawSmiles) return null;
      const norm = normalizeSmilesLine(rawSmiles);
      return {
        smiles: norm.smiles,
        title: obj.title || obj.name || norm.inlineTitle,
        formula: obj.formula
          ? sanitizeTopologicalSmiles(obj.formula)
          : undefined,
        isReaction: norm.smiles.includes(">>"),
      };
    } catch {
      return null;
    }
  }

  let title: string | undefined;
  const lines = trimmed
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const smileLines: string[] = [];
  for (const line of lines) {
    if (line.startsWith("#") || line.startsWith("//")) {
      title = sanitizeTopologicalSmiles(
        line.replace(/^(#|\/\/)\s*/, "").trim()
      );
    } else if (/^(smiles|reaction)\s*:/i.test(line)) {
      smileLines.push(line.replace(/^(smiles|reaction)\s*:\s*/i, ""));
    } else {
      smileLines.push(line);
    }
  }

  const candidate = smileLines[0];
  if (!candidate) return null;
  const norm = normalizeSmilesLine(candidate);
  if (!norm.smiles) return null;

  return {
    smiles: norm.smiles,
    title: title || norm.inlineTitle,
    isReaction: norm.smiles.includes(">>"),
  };
}

const DARK_SMILES_THEME = {
  C: "#f4f4f5",
  O: "#fb7185",
  N: "#60a5fa",
  F: "#34d399",
  CL: "#4ade80",
  BR: "#f43f5e",
  I: "#c084fc",
  P: "#fb923c",
  S: "#facc15",
  B: "#f59e0b",
  SI: "#94a3b8",
  H: "#cbd5e1",
  BACKGROUND: "transparent",
};

export const MoleculeCard = React.memo(function MoleculeCard({
  code,
}: {
  code: string;
}) {
  const parsed = useMemo(() => parseSmilesBlock(code), [code]);
  const svgRef = useRef<SVGSVGElement>(null);
  const lastDrawnKeyRef = useRef<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl || !parsed) return;
    if (
      lastDrawnKeyRef.current === parsed.smiles &&
      svgEl.childNodes.length > 0
    ) {
      return;
    }

    lastDrawnKeyRef.current = parsed.smiles;
    setError(null);
    while (svgEl.firstChild) {
      svgEl.removeChild(svgEl.firstChild);
    }

    const width = parsed.isReaction ? 520 : 400;
    const height = parsed.isReaction ? 200 : 220;
    svgEl.setAttribute("width", String(width));
    svgEl.setAttribute("height", String(height));
    svgEl.setAttribute("viewBox", `0 0 ${width} ${height}`);

    const sharedOptions = {
      width,
      height,
      bondThickness: 1.6,
      bondLength: 16,
      shortBondLength: 0.85,
      bondSpacing: 0.18 * 16,
      fontSizeLarge: 12,
      fontSizeSmall: 8,
      padding: 22,
      compactDrawing: false,
      terminalCarbons: false,
      explicitHydrogens: false,
      themes: {
        dark: DARK_SMILES_THEME,
      },
    };

    try {
      const drawer = new SmilesDrawer.SmiDrawer(sharedOptions, sharedOptions);

      drawer.draw(
        parsed.smiles,
        svgEl,
        "dark",
        () => {
          setError(null);
        },
        (err: unknown) => {
          setError(
            err instanceof Error
              ? err.message
              : "Impossible de représenter cette structure SMILES."
          );
        }
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossible de représenter cette structure SMILES."
      );
    }
  }, [parsed]);

  if (!parsed) {
    return (
      <pre className="my-3 overflow-x-auto rounded-2xl border border-white/10 bg-[#0d0d10] p-3.5 text-xs text-white/80">
        <code>{sanitizeTopologicalSmiles(code)}</code>
      </pre>
    );
  }

  return (
    <div className="my-3 overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0c0d10] p-4 shadow-[0_12px_32px_-14px_rgba(0,0,0,0.9)]">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-2">
        <div className="flex items-center gap-2 text-sm">
          <span className="text-[11px] font-medium text-emerald-300">
            {parsed.isReaction ? "Réaction chimique" : "Structure 2D"}
          </span>
          <span aria-hidden="true" className="text-white/30">·</span>
          <span className="font-medium text-white">
            {parsed.title || (parsed.isReaction ? "Schéma réactionnel" : "Formule topologique")}
          </span>
        </div>
        <span className="font-mono text-[11px] text-white/50">
          {parsed.formula || parsed.smiles}
        </span>
      </div>

      {error ? (
        <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-white/75">
          <div className="font-mono text-white/90">{parsed.smiles}</div>
          <div className="mt-1 text-[11px] text-white/50">
            Représentation brute (syntaxe SMILES non reconnue).
          </div>
        </div>
      ) : (
        <div className="no-scrollbar flex items-center justify-center overflow-x-auto rounded-xl bg-[#0c0d10] py-1">
          <svg
            ref={svgRef}
            className="h-auto max-w-full"
            role="img"
            aria-label={parsed.title || `Structure moléculaire ${parsed.smiles}`}
          />
        </div>
      )}
    </div>
  );
});
