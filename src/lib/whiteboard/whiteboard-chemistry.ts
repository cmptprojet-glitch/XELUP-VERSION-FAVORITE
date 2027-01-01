import SmilesDrawer from "smiles-drawer";
import {
  sanitizeTopologicalSmiles,
} from "../scienceLibraries";
import type { WhiteboardMoleculeSpec } from "./whiteboard.models";

const DARK_THEME = {
  C: "#f1f5f9",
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

const LIGHT_THEME = {
  C: "#0f172a",
  O: "#dc2626",
  N: "#2563eb",
  F: "#059669",
  CL: "#16a34a",
  BR: "#be123c",
  I: "#7c3aed",
  P: "#ea580c",
  S: "#ca8a04",
  B: "#d97706",
  SI: "#475569",
  H: "#334155",
  BACKGROUND: "transparent",
};

export function normalizeWhiteboardSmiles(raw: string): {
  smiles: string;
  isReaction: boolean;
} {
  let s = sanitizeTopologicalSmiles(raw.trim());
  const hashIdx = s.search(/\s+(#|\/\/)\s+/);
  if (hashIdx !== -1) {
    s = sanitizeTopologicalSmiles(s.slice(0, hashIdx).trim());
  }
  if (/\s*(?:->|=>|⇌|<=>|⟶)\s*/.test(s) && !s.includes(">>")) {
    s = s
      .replace(/\s*(?:->|=>|⇌|<=>|⟶)\s*/g, ">>")
      .replace(/\s+\+\s+/g, ".");
  }
  return {
    smiles: sanitizeTopologicalSmiles(s),
    isReaction: s.includes(">>"),
  };
}

const imageCache = new Map<string, HTMLImageElement>();
const failedCache = new Set<string>();

function isLightHex(hex: string): boolean {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex.trim());
  if (!m) return false;
  const r = parseInt(m[1].slice(0, 2), 16);
  const g = parseInt(m[1].slice(2, 4), 16);
  const b = parseInt(m[1].slice(4, 6), 16);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 140;
}

/**
 * Renders a SMILES molecule or chemical reaction into a cached HTMLImageElement
 * backed by an offscreen smiles-drawer SVG so Konva displays it natively on the canvas
 * and includes it cleanly in PNG exports.
 */
export function renderMoleculeToImage(
  spec: WhiteboardMoleculeSpec,
  paperHex: string,
  width: number,
  height: number,
  onReady: (img: HTMLImageElement) => void,
  onError?: (err: string) => void
): HTMLImageElement | null {
  if (typeof document === "undefined") return null;

  const isLight = isLightHex(paperHex);
  const { smiles, isReaction } = normalizeWhiteboardSmiles(spec.smiles);
  if (!smiles) {
    onError?.("Formule SMILES vide");
    return null;
  }

  const drawW = Math.max(180, Math.round(width));
  const drawH = Math.max(100, Math.round(height));
  const cacheKey = `${smiles}|${isLight ? "L" : "D"}|${spec.explicitHydrogens ? 1 : 0}|${spec.terminalCarbons ? 1 : 0}|${drawW}x${drawH}`;

  const cached = imageCache.get(cacheKey);
  if (cached) return cached;
  if (failedCache.has(cacheKey)) {
    onError?.("Syntaxe SMILES non reconnue");
    return null;
  }

  try {
    const svgEl = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svgEl.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    svgEl.setAttribute("width", String(drawW));
    svgEl.setAttribute("height", String(drawH));
    svgEl.setAttribute("viewBox", `0 0 ${drawW} ${drawH}`);

    const opts = {
      width: drawW,
      height: drawH,
      bondThickness: isReaction ? 1.8 : 2.1,
      bondLength: isReaction ? 16 : 20,
      shortBondLength: 0.85,
      bondSpacing: 0.19 * (isReaction ? 16 : 20),
      fontSizeLarge: isReaction ? 12 : 13,
      fontSizeSmall: 8.5,
      padding: 20,
      compactDrawing: false,
      terminalCarbons: Boolean(spec.terminalCarbons),
      explicitHydrogens: Boolean(spec.explicitHydrogens),
      themes: {
        dark: DARK_THEME,
        light: LIGHT_THEME,
      },
    };

    const drawer = new SmilesDrawer.SmiDrawer(opts, opts);
    drawer.draw(
      smiles,
      svgEl,
      isLight ? "light" : "dark",
      () => {
        try {
          if (!svgEl.getAttribute("xmlns")) {
            svgEl.setAttribute("xmlns", "http://www.w3.org/2000/svg");
          }
          const serializer = new XMLSerializer();
          const svgStr = serializer.serializeToString(svgEl);
          const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgStr)}`;
          const img = new Image();
          img.onload = () => {
            imageCache.set(cacheKey, img);
            onReady(img);
          };
          img.onerror = () => {
            failedCache.add(cacheKey);
            onError?.("Impossible de charger le rendu moléculaire");
          };
          img.src = dataUrl;
        } catch {
          failedCache.add(cacheKey);
          onError?.("Erreur de sérialisation SVG");
        }
      },
      (err: unknown) => {
        failedCache.add(cacheKey);
        onError?.(
          err instanceof Error
            ? err.message
            : "Syntaxe SMILES non reconnue"
        );
      }
    );
  } catch {
    failedCache.add(cacheKey);
    onError?.("Rendu moléculaire indisponible");
  }

  return null;
}

export function isLightCanvasColor(hex: string): boolean {
  return isLightHex(hex);
}
