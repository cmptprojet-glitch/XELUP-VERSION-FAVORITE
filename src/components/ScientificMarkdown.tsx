"use client";

import { onDemand } from "../lib/onDemand.tsx";
import React, { useMemo, useState } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import {
  renderSafeKatexHtml,
  replaceAllPuCommands,
} from "../lib/scienceLibraries";
import {
  formatMarkdownDocumentOffline,
  repairInlineLatexAndMarksOffline,
} from "../lib/offlineDocFormatter";
import { Check, Copy } from "lucide-react";
import { ScienceTableauSuggestion } from "./science/ScienceTableauSuggestion";
import {
  Mark,
  MarkerText,
  type MarkType,
} from "./ui/kokonut-marker-text";
import {
  MARKER_ROLE_HIGHLIGHT_COLORS,
  useMarkerSettings,
  type MarkerRoleKey,
} from "../types/markerSettings";

// Chaque schéma n'est téléchargé que s'il y en a un dans la réponse.
const CARD = {
  preload: false,
  fallback: <div className="xelup-glow my-4 h-40 w-full rounded-2xl bg-[var(--surface-subtle)]" aria-label="Schéma en préparation" />,
};
const AtomBohrCard = onDemand(() => import("./science/AtomBohrCard"), "AtomBohrCard", CARD);
const DnaStrandCard = onDemand(() => import("./science/DnaStrandCard"), "DnaStrandCard", CARD);
const MathPlotCard = onDemand(() => import("./science/MathPlotCard"), "MathPlotCard", CARD);
const MermaidDiagramCard = onDemand(() => import("./science/MermaidDiagramCard"), "MermaidDiagramCard", CARD);
const MoleculeCard = onDemand(() => import("./science/MoleculeCard"), "MoleculeCard", CARD);
const Molecule3DCard = onDemand(() => import("./science/Molecule3DCard"), "Molecule3DCard", CARD);
const PlotlySciCard = onDemand(() => import("./science/PlotlySciCard"), "PlotlySciCard", CARD);
const BioNetworkCard = onDemand(() => import("./science/BioNetworkCard"), "BioNetworkCard", CARD);
const InteractiveGeometryCard = onDemand(() => import("./science/InteractiveGeometryCard"), "InteractiveGeometryCard", CARD);
const JSXGraphStudio = onDemand(() => import("./science/JSXGraphStudio"), "JSXGraphStudio", CARD);
const CircuitOpticsCard = onDemand(() => import("./science/CircuitOpticsCard"), "CircuitOpticsCard", CARD);
const LewisStructureCard = onDemand(() => import("./science/LewisStructureCard"), "LewisStructureCard", CARD);
const PhysicsChemSchemaCard = onDemand(() => import("./science/PhysicsChemSchemaCard"), "PhysicsChemSchemaCard", CARD);
const TrigShapesCard = onDemand(() => import("./science/TrigShapesCard"), "TrigShapesCard", CARD);

const VISUAL_LANGUAGES = new Set([
  "atom",
  "bohr",
  "lewis",
  "smiles",
  "molecule",
  "molecule3d",
  "mol3d",
  "3dmol",
  "xyz",
  "pdb",
  "plot",
  "graph",
  "math-plot",
  "plotly",
  "spectrum",
  "titration",
  "geometry",
  "jsxgraph",
  "geo",
  "calculus",
  "proba",
  "probability",
  "vectors",
  "trig",
  "trigo",
  "unit-circle",
  "circle",
  "triangle",
  "right-triangle",
  "square",
  "rectangle",
  "circuit",
  "elec",
  "wheatstone",
  "opamp",
  "diode",
  "transformer",
  "oscilloscope",
  "optics",
  "optique",
  "lens",
  "refraction",
  "mirror",
  "prism",
  "telescope",
  "diffraction",
  "schema",
  "physics",
  "forces",
  "energy",
  "reaction-energy",
  "predominance",
  "battery",
  "pile",
  "fresnel",
  "pv",
  "carnot",
  "waves",
  "cram",
  "titration-setup",
  "projectile",
  "pendulum",
  "doppler",
  "radioactivity",
  "decay",
  "magnetic",
  "lorentz",
  "archimedes",
  "newman",
  "distillation",
  "reflux",
  "ccm",
  "electrolysis",
  "dna",
  "rna",
  "genetics",
  "adn",
  "arn",
  "bionetwork",
  "cytoscape",
  "pathway",
  "mermaid",
]);

type SimpleMdastNode = {
  type: string;
  value?: string;
  children?: SimpleMdastNode[];
  data?: {
    hName?: string;
    hProperties?: Record<string, string>;
  };
};

const SAFE_HEX_RE = /^#[0-9a-fA-F]{6}$/;
const SAFE_MARK_TYPES = new Set<MarkType>([
  "highlight",
  "underline",
  "circle",
  "box",
  "strike",
]);
const SAFE_MARKER_ROLES = new Set<MarkerRoleKey>([
  "definitions",
  "steps",
  "criticalTerms",
  "conclusions",
  "mistakes",
]);

function extractHtmlAttr(tag: string, attrName: string): string | null {
  const re = new RegExp(
    `\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`,
    "i"
  );
  const m = tag.match(re);
  return m ? (m[1] ?? m[2] ?? "").trim() : null;
}

function normalizeSemanticRole(raw: string): MarkerRoleKey | null {
  const clean = raw.trim().toLowerCase();
  if (!clean) return null;
  if (SAFE_MARKER_ROLES.has(raw.trim() as MarkerRoleKey)) {
    return raw.trim() as MarkerRoleKey;
  }
  if (/(?:formula|formule|definition|notion|theoreme)/.test(clean)) {
    return "definitions";
  }
  if (/(?:step|demarche|etape|methode|calcul)/.test(clean)) {
    return "steps";
  }
  if (/(?:result|resultat|reponse|conclusion)/.test(clean)) {
    return "conclusions";
  }
  if (/(?:critical|donnee|condition|valeurs)/.test(clean)) {
    return "criticalTerms";
  }
  if (/(?:mistake|erreur|piege)/.test(clean)) {
    return "mistakes";
  }
  return null;
}

function matchOpenTag(
  html: string
): { tag: string; hName: string; hProperties: Record<string, string> } | null {
  const trimmed = html.trim();
  if (/^<u>$/i.test(trimmed)) {
    return {
      tag: "u",
      hName: "u",
      hProperties: { className: "underline decoration-2 underline-offset-2" },
    };
  }
  if (/^<sub>$/i.test(trimmed)) {
    return { tag: "sub", hName: "sub", hProperties: {} };
  }
  if (/^<sup>$/i.test(trimmed)) {
    return { tag: "sup", hName: "sup", hProperties: {} };
  }
  if (/^<mark(?:\s+[^>]*)?>$/i.test(trimmed)) {
    const rawType = (
      extractHtmlAttr(trimmed, "type") ||
      extractHtmlAttr(trimmed, "data-mark") ||
      ""
    ).toLowerCase() as MarkType;
    const rawRoleAttr =
      extractHtmlAttr(trimmed, "data-role") ||
      extractHtmlAttr(trimmed, "role") ||
      "";
    const normalizedRole =
      normalizeSemanticRole(rawRoleAttr) ||
      normalizeSemanticRole(rawType);
    const rawColor =
      extractHtmlAttr(trimmed, "color") ||
      extractHtmlAttr(trimmed, "data-color") ||
      "";
    const hProperties: Record<string, string> = {};
    if (SAFE_MARK_TYPES.has(rawType)) {
      hProperties["data-mark"] = rawType;
    } else if (normalizedRole) {
      hProperties["data-mark"] =
        normalizedRole === "conclusions"
          ? "box"
          : normalizedRole === "mistakes"
            ? "strike"
            : normalizedRole === "criticalTerms"
              ? "circle"
              : "highlight";
    }
    if (normalizedRole) {
      hProperties["data-role"] = normalizedRole;
    }
    if (rawColor && SAFE_HEX_RE.test(rawColor)) {
      hProperties["data-bg"] = rawColor;
    } else if (!hProperties["data-mark"]) {
      hProperties["data-bg"] = normalizedRole
        ? MARKER_ROLE_HIGHLIGHT_COLORS[normalizedRole]
        : "#fef08a";
    }
    return {
      tag: "mark",
      hName: "mark",
      hProperties,
    };
  }
  const spanMatch = trimmed.match(
    /^<span\s+style=["']color:\s*(#[0-9a-fA-F]{6});?["']>$/i
  );
  if (spanMatch && SAFE_HEX_RE.test(spanMatch[1])) {
    return {
      tag: "span",
      hName: "span",
      hProperties: { "data-color": spanMatch[1] },
    };
  }
  const divMatch = trimmed.match(
    /^<div\s+style=["']text-align:\s*(left|center|right);?["']>$/i
  );
  if (divMatch) {
    return {
      tag: "div",
      hName: "div",
      hProperties: { "data-align": divMatch[1].toLowerCase() },
    };
  }
  return null;
}

function matchCloseTag(html: string): string | null {
  const m = html.trim().match(/^<\/(u|sub|sup|mark|span|div)>$/i);
  return m ? m[1].toLowerCase() : null;
}

function transformChildrenSafeFormatting(nodes: SimpleMdastNode[]): SimpleMdastNode[] {
  const result: SimpleMdastNode[] = [];
  let i = 0;
  while (i < nodes.length) {
    const node = nodes[i];
    if (node.type === "html" && typeof node.value === "string") {
      const openInfo = matchOpenTag(node.value);
      if (openInfo) {
        let depth = 1;
        let closeIdx = -1;
        for (let j = i + 1; j < nodes.length; j++) {
          const cand = nodes[j];
          if (cand.type === "html" && typeof cand.value === "string") {
            const subOpen = matchOpenTag(cand.value);
            if (subOpen && subOpen.tag === openInfo.tag) {
              depth += 1;
            } else if (matchCloseTag(cand.value) === openInfo.tag) {
              depth -= 1;
              if (depth === 0) {
                closeIdx = j;
                break;
              }
            }
          }
        }
        if (closeIdx !== -1) {
          const inner = transformChildrenSafeFormatting(
            nodes.slice(i + 1, closeIdx)
          );
          result.push({
            type: "safeFormattingWrapper",
            data: {
              hName: openInfo.hName,
              hProperties: openInfo.hProperties,
            },
            children: inner,
          });
          i = closeIdx + 1;
          continue;
        }
      }
      // Drop unmatched allowlisted or arbitrary html tags safely
      i += 1;
      continue;
    }

    if (Array.isArray(node.children)) {
      result.push({
        ...node,
        children: transformChildrenSafeFormatting(node.children),
      });
    } else {
      result.push(node);
    }
    i += 1;
  }
  return result;
}

function remarkSafeFormatting() {
  return (tree: SimpleMdastNode) => {
    if (Array.isArray(tree.children)) {
      tree.children = transformChildrenSafeFormatting(tree.children);
    }
  };
}

const REMARK_PLUGINS = [remarkGfm, remarkMath, remarkSafeFormatting];

const NESTED_BRACE_GROUP = String.raw`\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}`;
const SCRIPT_PART = String.raw`(?:[_^](?:${NESTED_BRACE_GROUP}|\\[a-zA-Z]+|[0-9a-zA-Z+\-]))`;
const BARE_LATEX_CMD_NAMES = [
  "dfrac",
  "tfrac",
  "cfrac",
  "frac",
  "dbinom",
  "tbinom",
  "binom",
  "sqrt",
  "overrightarrow",
  "overleftarrow",
  "overleftrightarrow",
  "overline",
  "underline",
  "widehat",
  "widetilde",
  "overset",
  "underset",
  "stackrel",
  "xrightarrow",
  "xleftarrow",
  "xrightleftharpoons",
  "rightleftharpoons",
  "leftrightharpoons",
  "eqchem",
  "vect",
  "vec",
  "uvec",
  "tensor",
  "hat",
  "bar",
  "dot",
  "ddot",
  "tilde",
  "boldsymbol",
  "boxed",
  "cancel",
  "bcancel",
  "xcancel",
  "mathbb",
  "mathcal",
  "mathfrak",
  "mathscr",
  "mathrm",
  "mathbf",
  "mathit",
  "mathsf",
  "mathtt",
  "operatorname",
  "isotope",
  "chem",
  "ce",
  "pu",
  "SI",
  "si",
  "qty",
  "num",
  "unit",
  "units",
  "degres",
  "vv",
  "braket",
  "ketbra",
  "mel",
  "ket",
  "bra",
  "comm",
  "acomm",
  "avg",
  "norm",
  "abs",
  "inner",
  "eval",
  "ppdv",
  "pdv",
  "ddv",
  "mdv",
  "dv",
  "grad",
  "rot",
  "curl",
  "laplacian",
  "dalembertian",
  "bmat",
  "vmat",
  "Vmat",
  "smat",
  "mat",
  "oiiint",
  "oiint",
  "oint",
  "iiint",
  "iint",
  "int",
  "bigoplus",
  "bigotimes",
  "bigcup",
  "bigcap",
  "bigsqcup",
  "bigvee",
  "bigwedge",
  "coprod",
  "sum",
  "prod",
  "liminf",
  "limsup",
  "lim",
  "varepsilon",
  "varphi",
  "vartheta",
  "varrho",
  "varsigma",
  "varkappa",
  "varpi",
  "alpha",
  "beta",
  "gamma",
  "Gamma",
  "delta",
  "Delta",
  "epsilon",
  "zeta",
  "eta",
  "theta",
  "Theta",
  "iota",
  "kappa",
  "lambda",
  "Lambda",
  "mu",
  "nu",
  "xi",
  "Xi",
  "pi",
  "Pi",
  "rho",
  "sigma",
  "Sigma",
  "tau",
  "upsilon",
  "Upsilon",
  "phi",
  "Phi",
  "chi",
  "psi",
  "Psi",
  "omega",
  "Omega",
  "hbar",
  "hslash",
  "ell",
  "aleph",
  "beth",
  "gimel",
  "daleth",
  "wp",
  "Re",
  "Im",
  "imath",
  "jmath",
  "leqslant",
  "geqslant",
  "leq",
  "geq",
  "ll",
  "gg",
  "prec",
  "succ",
  "preceq",
  "succeq",
  "neq",
  "approx",
  "asymp",
  "doteq",
  "equiv",
  "simeq",
  "cong",
  "propto",
  "sim",
  "vdash",
  "models",
  "oplus",
  "otimes",
  "odot",
  "wedge",
  "vee",
  "neg",
  "lnot",
  "times",
  "div",
  "cdot",
  "pm",
  "mp",
  "dagger",
  "ddagger",
  "infty",
  "partial",
  "nabla",
  "forall",
  "nexists",
  "exists",
  "notin",
  "ni",
  "in",
  "subseteq",
  "supseteq",
  "subsetneq",
  "supsetneq",
  "subset",
  "supset",
  "setminus",
  "varnothing",
  "emptyset",
  "cup",
  "cap",
  "sqcup",
  "sqcap",
  "nmid",
  "mid",
  "nparallel",
  "parallel",
  "perp",
  "Longleftrightarrow",
  "Longrightarrow",
  "Longleftarrow",
  "longrightarrow",
  "longleftarrow",
  "longleftrightarrow",
  "longmapsto",
  "Leftrightarrow",
  "Rightarrow",
  "Leftarrow",
  "rightarrow",
  "leftarrow",
  "leftrightarrow",
  "uparrow",
  "downarrow",
  "updownarrow",
  "Uparrow",
  "Downarrow",
  "nearrow",
  "searrow",
  "nwarrow",
  "swarrow",
  "implies",
  "impliedby",
  "iff",
  "mapsto",
  "hookrightarrow",
  "twoheadrightarrow",
  "to",
  "angle",
  "measuredangle",
  "triangle",
  "square",
  "blacksquare",
  "diamond",
  "celsius",
  "degC",
  "degree",
  "degre",
  "angstrom",
  "ohm",
  "micro",
  "emf",
  "eV",
  "keV",
  "MeV",
  "GeV",
  "mol",
  "mmol",
  "pH",
  "pOH",
  "pKa",
  "pKb",
  "pKe",
  "pKs",
  "DrH",
  "DrG",
  "DrS",
  "DfH",
  "DfG",
  "DfS",
  "circ",
  "ldots",
  "cdots",
  "vdots",
  "ddots",
  "dots",
  "arcsin",
  "arccos",
  "arctan",
  "argch",
  "argsh",
  "argth",
  "sinh",
  "cosh",
  "tanh",
  "sin",
  "cos",
  "tan",
  "cot",
  "sec",
  "csc",
  "sinc",
  "ln",
  "log",
  "exp",
  "det",
  "dim",
  "ker",
  "deg",
  "pgcd",
  "ppcm",
  "sgn",
  "le",
  "ge",
  "ne",
  "R",
  "N",
  "Z",
  "Q",
  "C",
  "K",
  "D",
  "F",
  "H",
  "E",
  "P",
  "V",
].join("|");

const BARE_LATEX_UNIT_RE = new RegExp(
  String.raw`(?<!\\)\\(?:${BARE_LATEX_CMD_NAMES})(?![a-zA-Z])(?:\[[^\]\n]*\])?(?:${NESTED_BRACE_GROUP}){0,3}(?:${SCRIPT_PART}){0,2}`,
  "g"
);

const INLINE_CODE_LATEX_HINT_RE =
  /\\(?:pu|ce|frac|dfrac|tfrac|sqrt|vect?|vv|overrightarrow|mathrm|mathbf|mathbb|mathcal|text|SI|si|qty|unit|units|Delta|alpha|beta|gamma|theta|lambda|mu|pi|sigma|omega|Omega|times|cdot|approx|neq|leq|geq|pm|infty|sum|int|lim|to|rightarrow|Rightarrow|Leftrightarrow|eqchem|degC|celsius|degree|degre|degres)\b/;

function unwrapBacktickedLatex(text: string): string {
  return text.replace(/`([^`\n]+)`/g, (full, inner: string) => {
    const trimmed = inner.trim();
    if (!trimmed || !trimmed.includes("\\")) return full;
    if (
      /(:\/\/|\.\/|\.\.\/|src\/|[A-Za-z]:\\|;|const\s|let\s|var\s|function\s|import\s|export\s)/.test(
        trimmed
      )
    ) {
      return full;
    }
    if (INLINE_CODE_LATEX_HINT_RE.test(trimmed)) {
      const cleaned = replaceAllPuCommands(trimmed, false);
      return `$${cleaned}$`;
    }
    return full;
  });
}

function wrapBareChemAndUnits(text: string): string {
  // Déplie d'abord les éventuelles formules LaTeX mises par erreur entre backticks `...`
  const unwrapped = repairInlineLatexAndMarksOffline(unwrapBacktickedLatex(text));
  // Split out existing $$...$$, $...$, and remaining inline `code` spans so we never double-wrap
  const segments = unwrapped.split(/(\$\$[\s\S]*?\$\$|\$[^$\n]+?\$|`[^`\n]+`)/g);
  return segments
    .map((seg, idx) => {
      if (idx % 2 === 1) {
        if (seg.startsWith("`")) return seg;
        // À l'intérieur de $...$ ou $$...$$, convertit tout \pu{...} en KaTeX standard
        return replaceAllPuCommands(seg, false);
      }
      // Hors délimiteurs : convertit tout \pu{...} en bloc math $...$ propre
      let out = replaceAllPuCommands(seg, true);
      // Enveloppe les commandes LaTeX nues restantes en $...$
      out = out.replace(BARE_LATEX_UNIT_RE, (match) => `$${match}$`);
      // Supprime toute commande \inconnue restante hors math/code (sauf \$ \% \\)
      out = out
        .split(/(\$\$[\s\S]*?\$\$|\$[^$\n]+?\$|`[^`\n]+`)/g)
        .map((sub, subIdx) => {
          if (subIdx % 2 === 1) return sub;
          return sub
            .replace(/\\([a-zA-Z]{2,})\{([^{}]*)\}/g, "$2")
            .replace(/(?<![A-Za-z0-9:/])\\([a-zA-Z]{2,})(?![a-zA-Z])/g, "");
        })
        .join("");
      return out;
    })
    .join("");
}

function normalizeOutsideCode(
  segment: string,
  isFinalSegment: boolean,
  isStreaming: boolean
): string {
  let out = segment;

  // Normalize \[ ... \] display math and \( ... \) inline math
  out = out.replace(
    /\\\[([\s\S]*?)\\\]/g,
    (_m, inner: string) => `\n\n$$\n${inner.trim()}\n$$\n\n`
  );
  out = out.replace(
    /\\\(([\s\S]*?)\\\)/g,
    (_m, inner: string) => `$${inner.trim()}$`
  );

  // Wrap standalone \begin{...}...\end{...} math/matrix environments if not already inside $$
  out = out.replace(
    /(^|\n)[ \t]*\\begin\{(equation\*?|align\*?|aligned|alignedat|gather\*?|gathered|cases|dcases|rcases|matrix|pmatrix|bmatrix|Bmatrix|vmatrix|Vmatrix|smallmatrix|array|split|eqnarray\*?|CD)\}([\s\S]*?)\\end\{\2\}/g,
    (full, lead: string, env: string, body: string, offset: number, src: string) => {
      const before = src.slice(0, offset);
      const ddCount = (before.match(/\$\$/g) || []).length;
      if (ddCount % 2 === 1) return full;
      return `${lead}\n$$\n\\begin{${env}}${body}\\end{${env}}\n$$\n`;
    }
  );

  // Ensure $$...$$ promotes cleanly to block display math
  out = out.replace(
    /\$\$([\s\S]+?)\$\$/g,
    (_m, inner: string) => `\n\n$$\n${inner.trim()}\n$$\n\n`
  );

  if (isStreaming && isFinalSegment) {
    // 1. Replace unclosed fenced visual block at end of stream
    const openFenceMatch = out.match(/```([a-zA-Z0-9_-]*)[ \t]*(?:\r?\n[\s\S]*)?$/);
    if (openFenceMatch) {
      const lang = (openFenceMatch[1] || "").toLowerCase();
      if (VISUAL_LANGUAGES.has(lang)) {
        out = out.replace(
          /```([a-zA-Z0-9_-]*)[ \t]*(?:\r?\n[\s\S]*)?$/,
          `\n\n\`\`\`pending-visual\n${lang}\n\`\`\`\n`
        );
        return wrapBareChemAndUnits(out);
      }
    }

    // 2. Hold back unclosed display math (`$$...` or `\[...`) cleanly so no raw tokens or placeholder boxes flash
    const ddMatches = out.match(/\$\$/g);
    if (ddMatches && ddMatches.length % 2 === 1) {
      const lastIdx = out.lastIndexOf("$$");
      out = out.slice(0, lastIdx);
      return wrapBareChemAndUnits(out);
    }

    const openBracketIdx = out.lastIndexOf("\\[");
    if (openBracketIdx !== -1 && out.indexOf("\\]", openBracketIdx) === -1) {
      out = out.slice(0, openBracketIdx);
      return wrapBareChemAndUnits(out);
    }

    // 3. Hold back an unclosed inline `$` or `\(` tail during active character reveal
    const withoutDisplay = out.replace(/\$\$[\s\S]*?\$\$/g, "");
    const singleDollars = (withoutDisplay.match(/(?<!\\)\$/g) || []).length;
    if (singleDollars % 2 === 1) {
      const lastSingle = out.lastIndexOf("$");
      if (lastSingle !== -1) {
        out = out.slice(0, lastSingle);
      }
    } else {
      const openParen = out.lastIndexOf("\\(");
      if (openParen !== -1 && out.indexOf("\\)", openParen) === -1) {
        out = out.slice(0, openParen);
      }
    }
  }

  if (isStreaming && isFinalSegment) {
    // Strip half-streamed trailing <mark ... or </ma tag fragments so raw HTML tokens never flash
    out = out.replace(/<\/?mark\b[^>]*$/i, "");
  }

  return wrapBareChemAndUnits(out);
}

function normalizeMathAndStreamingBlocks(
  raw: string,
  isStreaming: boolean
): string {
  const source = isStreaming ? raw : formatMarkdownDocumentOffline(raw);
  const parts = source.split(/(```[\s\S]*?```)/g);
  return parts
    .map((segment, index) => {
      if (index % 2 === 1) {
        return segment;
      }
      return normalizeOutsideCode(segment, index === parts.length - 1, isStreaming);
    })
    .join("");
}

const KatexFenceBlock = React.memo(function KatexFenceBlock({
  code,
}: {
  code: string;
}) {
  const html = useMemo(() => {
    try {
      const cleaned = code
        .trim()
        .replace(/^\$\$\s*/, "")
        .replace(/\s*\$\$$/, "")
        .replace(/^\\\[\s*/, "")
        .replace(/\s*\\\]$/, "");
      return renderSafeKatexHtml(cleaned, true);
    } catch {
      return null;
    }
  }, [code]);

  if (!html) {
    return <CodeBlockWithCopy language="latex" code={code} />;
  }

  return (
    <div
      className="katex-display my-3"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
});

const CodeBlockWithCopy = React.memo(function CodeBlockWithCopy({
  language,
  code,
}: {
  language: string;
  code: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard.writeText(code).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    });
  };

  return (
    <div className="my-3 overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--surface)]/70 px-3.5 py-1.5 text-[11px] text-[var(--foreground-muted)]">
        <span className="font-mono uppercase">{language || "code"}</span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label="Copier le code"
          className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[var(--foreground-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
        >
          {copied ? (
            <>
              <Check className="size-3 text-emerald-500" />
              <span className="text-emerald-500">Copié</span>
            </>
          ) : (
            <>
              <Copy className="size-3" />
              <span>Copier</span>
            </>
          )}
        </button>
      </div>
      <pre className="no-scrollbar overflow-x-auto p-3.5 text-[13px] leading-relaxed text-[var(--foreground)]">
        <code className="font-mono">{code}</code>
      </pre>
    </div>
  );
});

interface ScientificMarkdownProps {
  content: string;
  isStreaming?: boolean;
  compact?: boolean;
  inline?: boolean;
  showTableauSuggestion?: boolean;
  className?: string;
}

export const ScientificMarkdown = React.memo(function ScientificMarkdown({
  content,
  isStreaming = false,
  compact = false,
  inline = false,
  showTableauSuggestion = false,
  className = "",
}: ScientificMarkdownProps) {
  const markerSettings = useMarkerSettings();
  const prepared = useMemo(
    () => normalizeMathAndStreamingBlocks(content, isStreaming),
    [content, isStreaming]
  );

  const inferredTitle = useMemo(() => {
    const headingMatch = /^#{1,3}\s+([^\n]+)/m.exec(content);
    if (headingMatch?.[1]) {
      return headingMatch[1].replace(/[*_`]/g, "").trim().slice(0, 72);
    }
    const firstLine = content
      .replace(/```[\s\S]*?```/g, "")
      .replace(/[#*_`>$]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    return firstLine ? firstLine.slice(0, 72) : "";
  }, [content]);

  // Hoisted/memoized components map prevents ReactMarkdown from remounting
  // heavy science cards (MoleculeCard SMILES SVG, MathPlot, Mermaid, Bohr, DNA)
  const markdownComponents = useMemo<Components>(
    () => ({
      pre({ children }) {
        return <>{children}</>;
      },
      code({ className: codeClassName, children, ...props }) {
        const cls = codeClassName || "";
        const rawCode = String(children ?? "").replace(/\n$/, "");

        if (cls.includes("math-display")) {
          const html = renderSafeKatexHtml(rawCode, true);
          return (
            <div
              className="katex-display my-3"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          );
        }

        if (cls.includes("math-inline")) {
          const html = renderSafeKatexHtml(rawCode, false);
          return (
            <span
              className="katex-inline-wrap"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          );
        }

        const match = /language-([a-zA-Z0-9_-]+)/.exec(cls);
        const lang = (match?.[1] || "").toLowerCase();
        const isBlock = Boolean(match) || rawCode.includes("\n");

        if (!isBlock) {
          return (
            <code
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-1.5 py-0.5 font-mono text-[0.88em] text-[var(--foreground)]"
              {...props}
            >
              {children}
            </code>
          );
        }

        if (lang === "pending-visual") {
          const kind = rawCode.trim().toLowerCase();
          const label =
            kind === "formula"
              ? "Rédaction de la formule…"
              : "Préparation du schéma scientifique…";
          return (
            <div className="my-3 flex items-center gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 text-xs text-[var(--foreground-muted)]">
              <span className="inline-block size-2 rounded-full bg-[var(--foreground-muted)] animate-pulse" />
              <span>{label}</span>
            </div>
          );
        }

        if (lang === "math" || lang === "latex" || lang === "tex") {
          return <KatexFenceBlock code={rawCode} />;
        }

        const showCardBubble =
          showTableauSuggestion && !isStreaming && !compact && !inline;

        if (lang === "atom" || lang === "bohr") {
          return (
            <>
              <AtomBohrCard code={rawCode} />
              {showCardBubble && (
                <ScienceTableauSuggestion kind="atom" rawCode={rawCode} title={inferredTitle} responseText={content} />
              )}
            </>
          );
        }
        if (lang === "lewis") {
          return (
            <>
              <LewisStructureCard code={rawCode} />
              {showCardBubble && (
                <ScienceTableauSuggestion kind="lewis" rawCode={rawCode} title={inferredTitle} responseText={content} />
              )}
            </>
          );
        }
        if (lang === "smiles" || lang === "molecule") {
          return (
            <>
              <MoleculeCard code={rawCode} />
              {showCardBubble && (
                <ScienceTableauSuggestion kind="molecule" rawCode={rawCode} title={inferredTitle} responseText={content} />
              )}
            </>
          );
        }
        if (
          lang === "molecule3d" ||
          lang === "mol3d" ||
          lang === "3dmol" ||
          lang === "xyz" ||
          lang === "pdb"
        ) {
          return (
            <>
              <Molecule3DCard code={rawCode} />
              {showCardBubble && (
                <ScienceTableauSuggestion kind="molecule3d" rawCode={rawCode} title={inferredTitle} responseText={content} />
              )}
            </>
          );
        }
        if (lang === "plot" || lang === "graph" || lang === "math-plot") {
          return (
            <>
              <MathPlotCard code={rawCode} />
              {showCardBubble && (
                <ScienceTableauSuggestion kind="plot" rawCode={rawCode} title={inferredTitle} responseText={content} />
              )}
            </>
          );
        }
        if (
          lang === "plotly" ||
          lang === "spectrum" ||
          lang === "titration"
        ) {
          return (
            <>
              <PlotlySciCard code={rawCode} />
              {showCardBubble && (
                <ScienceTableauSuggestion kind="plotly" rawCode={rawCode} title={inferredTitle} responseText={content} />
              )}
            </>
          );
        }
        if (
          lang === "geometry" ||
          lang === "jsxgraph" ||
          lang === "geo" ||
          lang === "calculus" ||
          lang === "proba" ||
          lang === "probability" ||
          lang === "vectors"
        ) {
          const defaultMode =
            lang === "calculus"
              ? "calculus"
              : lang === "proba" || lang === "probability"
                ? "proba"
                : lang === "vectors"
                  ? "vectors"
                  : undefined;
          return (
            <>
              <InteractiveGeometryCard code={rawCode} defaultMode={defaultMode} />
              {showCardBubble && (
                <ScienceTableauSuggestion kind="geometry" rawCode={rawCode} title={inferredTitle} responseText={content} />
              )}
            </>
          );
        }
        if (
          lang === "trig" ||
          lang === "trigo" ||
          lang === "unit-circle" ||
          lang === "circle" ||
          lang === "triangle" ||
          lang === "right-triangle" ||
          lang === "square" ||
          lang === "rectangle"
        ) {
          let parsedTrig: Record<string, unknown> | null = null;
          if (rawCode.trim().startsWith("{")) {
            try {
              parsedTrig = JSON.parse(rawCode.trim().replace(/,\s*([}\]])/g, "$1")) as Record<string, unknown>;
            } catch {
              parsedTrig = null;
            }
          }
          const explicitMode = String(parsedTrig?.mode || "").toLowerCase();
          const useInteractiveJsxTrig =
            (lang === "trig" || lang === "trigo" || lang === "unit-circle") &&
            (!explicitMode || explicitMode === "unit-circle" || explicitMode === "trig");

          if (useInteractiveJsxTrig) {
            return (
              <>
                <JSXGraphStudio
                  className="my-3"
                  initialMode="trig"
                  spec={parsedTrig as never}
                  transparent={true}
                  compact={true}
                  allowModeSwitch={false}
                />
                {showCardBubble && (
                  <ScienceTableauSuggestion kind="trig" rawCode={rawCode} title={inferredTitle} responseText={content} />
                )}
              </>
            );
          }

          const hintedCode =
            rawCode.trim().startsWith("{") || lang === "trig" || lang === "trigo"
              ? rawCode
              : JSON.stringify({ mode: lang, title: rawCode.trim() });
          return (
            <>
              <TrigShapesCard code={hintedCode} />
              {showCardBubble && (
                <ScienceTableauSuggestion kind="trig" rawCode={rawCode} title={inferredTitle} responseText={content} />
              )}
            </>
          );
        }
        if (
          lang === "circuit" ||
          lang === "elec" ||
          lang === "wheatstone" ||
          lang === "opamp" ||
          lang === "diode" ||
          lang === "transformer" ||
          lang === "oscilloscope"
        ) {
          const hintedCode =
            rawCode.trim().startsWith("{") || lang === "circuit" || lang === "elec"
              ? rawCode
              : JSON.stringify({ preset: lang, title: rawCode.trim() });
          return (
            <>
              <CircuitOpticsCard code={hintedCode} defaultMode="circuit" />
              {showCardBubble && (
                <ScienceTableauSuggestion kind="circuit" rawCode={rawCode} title={inferredTitle} responseText={content} />
              )}
            </>
          );
        }
        if (
          lang === "optics" ||
          lang === "optique" ||
          lang === "lens" ||
          lang === "refraction" ||
          lang === "mirror" ||
          lang === "prism" ||
          lang === "telescope" ||
          lang === "diffraction"
        ) {
          const hintedCode =
            rawCode.trim().startsWith("{") || lang === "optics" || lang === "optique"
              ? rawCode
              : JSON.stringify({ preset: lang, title: rawCode.trim() });
          return (
            <>
              <CircuitOpticsCard code={hintedCode} defaultMode="optics" />
              {showCardBubble && (
                <ScienceTableauSuggestion kind="optics" rawCode={rawCode} title={inferredTitle} responseText={content} />
              )}
            </>
          );
        }
        if (
          lang === "schema" ||
          lang === "physics" ||
          lang === "forces" ||
          lang === "energy" ||
          lang === "reaction-energy" ||
          lang === "predominance" ||
          lang === "battery" ||
          lang === "pile" ||
          lang === "fresnel" ||
          lang === "pv" ||
          lang === "carnot" ||
          lang === "waves" ||
          lang === "cram" ||
          lang === "titration-setup" ||
          lang === "projectile" ||
          lang === "pendulum" ||
          lang === "doppler" ||
          lang === "radioactivity" ||
          lang === "decay" ||
          lang === "magnetic" ||
          lang === "lorentz" ||
          lang === "archimedes" ||
          lang === "newman" ||
          lang === "distillation" ||
          lang === "reflux" ||
          lang === "ccm" ||
          lang === "electrolysis"
        ) {
          const defaultKind =
            lang === "pile"
              ? "battery"
              : lang === "carnot"
                ? "pv"
                : lang === "decay"
                  ? "radioactivity"
                  : lang === "lorentz"
                    ? "magnetic"
                    : lang === "schema" || lang === "physics"
                      ? undefined
                      : (lang as never);
          return (
            <>
              <PhysicsChemSchemaCard code={rawCode} defaultKind={defaultKind} />
              {showCardBubble && (
                <ScienceTableauSuggestion kind="schema" rawCode={rawCode} title={inferredTitle} responseText={content} />
              )}
            </>
          );
        }
        if (
          lang === "bionetwork" ||
          lang === "cytoscape" ||
          lang === "pathway"
        ) {
          return (
            <>
              <BioNetworkCard code={rawCode} />
              {showCardBubble && (
                <ScienceTableauSuggestion kind="bionetwork" rawCode={rawCode} title={inferredTitle} responseText={content} />
              )}
            </>
          );
        }
        if (
          lang === "dna" ||
          lang === "rna" ||
          lang === "genetics" ||
          lang === "adn" ||
          lang === "arn"
        ) {
          return (
            <>
              <DnaStrandCard code={rawCode} />
              {showCardBubble && (
                <ScienceTableauSuggestion kind="dna" rawCode={rawCode} title={inferredTitle} responseText={content} />
              )}
            </>
          );
        }
        if (lang === "mermaid") {
          return (
            <>
              <MermaidDiagramCard code={rawCode} />
              {showCardBubble && (
                <ScienceTableauSuggestion kind="mermaid" rawCode={rawCode} title={inferredTitle} responseText={content} />
              )}
            </>
          );
        }

        return <CodeBlockWithCopy language={lang} code={rawCode} />;
      },
      h1({ children }) {
        return (
          <h1 className="mt-4 mb-2 text-lg font-bold tracking-tight text-[var(--foreground)] first:mt-0">
            {children}
          </h1>
        );
      },
      h2({ children }) {
        return (
          <h2 className="mt-3.5 mb-1.5 text-base font-semibold tracking-tight text-[var(--foreground)] first:mt-0">
            {children}
          </h2>
        );
      },
      h3({ children }) {
        return (
          <h3 className="mt-3 mb-1 text-[15px] font-semibold text-[var(--foreground)] first:mt-0">
            {children}
          </h3>
        );
      },
      h4({ children }) {
        return (
          <h4 className="mt-2.5 mb-1 text-sm font-semibold text-[var(--foreground)] first:mt-0">
            {children}
          </h4>
        );
      },
      p({ children }) {
        if (inline) {
          return <span>{children}</span>;
        }
        return (
          <p className="my-2 leading-relaxed text-[var(--foreground)] first:mt-0 last:mb-0">
            {children}
          </p>
        );
      },
      ul({ children }) {
        return (
          <ul className="my-2 list-disc space-y-1 pl-5 text-[var(--foreground)]">
            {children}
          </ul>
        );
      },
      ol({ children }) {
        return (
          <ol className="my-2 list-decimal space-y-1 pl-5 text-[var(--foreground)]">
            {children}
          </ol>
        );
      },
      li({ children }) {
        return <li className="leading-relaxed">{children}</li>;
      },
      blockquote({ children }) {
        return (
          <blockquote className="my-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-[var(--foreground)]">
            {children}
          </blockquote>
        );
      },
      hr() {
        return <hr className="my-3 border-[var(--border-subtle)]" />;
      },
      table({ children }) {
        return (
          <div className="no-scrollbar my-3 overflow-x-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)]">
            <table className="w-full border-collapse text-left text-xs tabular-nums sm:text-sm">
              {children}
            </table>
          </div>
        );
      },
      thead({ children }) {
        return (
          <thead className="border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--foreground)]">
            {children}
          </thead>
        );
      },
      th({ children }) {
        return (
          <th className="px-3.5 py-2 font-semibold whitespace-nowrap">
            {children}
          </th>
        );
      },
      td({ children }) {
        return (
          <td className="border-t border-[var(--border-subtle)] px-3.5 py-2 text-[var(--foreground-muted)]">
            {children}
          </td>
        );
      },
      a({ href, children }) {
        return (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sky-600 underline decoration-sky-500/40 underline-offset-2 hover:text-sky-500 dark:text-sky-300 dark:hover:text-sky-200"
          >
            {children}
          </a>
        );
      },
      strong({ children }) {
        return (
          <strong className="font-semibold text-[var(--foreground)]">
            {children}
          </strong>
        );
      },
      u({ children }) {
        return (
          <u className="underline decoration-2 underline-offset-2">{children}</u>
        );
      },
      mark({ children, ...rest }) {
        const propsObj = rest as Record<string, unknown>;
        const rawMark = propsObj["data-mark"];
        const rawRole = propsObj["data-role"];
        const bg = propsObj["data-bg"];
        const explicitColor =
          typeof bg === "string" && SAFE_HEX_RE.test(bg) ? bg : undefined;
        const hasExplicitMarkType =
          typeof rawMark === "string" &&
          SAFE_MARK_TYPES.has(rawMark as MarkType);
        const hasRole =
          typeof rawRole === "string" &&
          SAFE_MARKER_ROLES.has(rawRole as MarkerRoleKey);

        const roleKey = hasRole ? (rawRole as MarkerRoleKey) : null;
        const defaultHighlightForType = (t: MarkType): string | undefined => {
          if (t === "box") return MARKER_ROLE_HIGHLIGHT_COLORS.conclusions;
          if (t === "underline") return MARKER_ROLE_HIGHLIGHT_COLORS.steps;
          if (t === "circle") return MARKER_ROLE_HIGHLIGHT_COLORS.criticalTerms;
          return undefined;
        };

        // Explicit manual sheet/chat mark (<mark type="..." color="...">) without role
        if (!roleKey && (hasExplicitMarkType || explicitColor)) {
          const manualType: MarkType = hasExplicitMarkType
            ? (rawMark as MarkType)
            : "highlight";
          const manualFill =
            manualType === "box" || manualType === "underline" || manualType === "circle"
              ? explicitColor ?? defaultHighlightForType(manualType)
              : undefined;
          return (
            <Mark
              type={manualType}
              color={explicitColor}
              fillColor={manualFill}
            >
              {children}
            </Mark>
          );
        }

        if (!markerSettings.enabled) {
          return <span className="font-medium">{children}</span>;
        }

        let resolvedType: MarkType = "highlight";
        if (roleKey) {
          const mapped = markerSettings.roles[roleKey];
          if (mapped === "none") {
            return <span>{children}</span>;
          }
          resolvedType = mapped;
        } else if (hasExplicitMarkType) {
          resolvedType = rawMark as MarkType;
        }

        const styleOpt = markerSettings.styles[resolvedType];
        if (!styleOpt?.enabled) {
          return (
            <span className={resolvedType === "strike" ? "opacity-75" : "font-medium"}>
              {children}
            </span>
          );
        }

        const rolePaletteColor = roleKey
          ? MARKER_ROLE_HIGHLIGHT_COLORS[roleKey]
          : undefined;
        const resolvedColor =
          explicitColor ??
          rolePaletteColor ??
          (typeof styleOpt.color === "string" && SAFE_HEX_RE.test(styleOpt.color)
            ? styleOpt.color
            : undefined);

        const resolvedFill =
          resolvedType === "box" ||
          resolvedType === "underline" ||
          resolvedType === "circle"
            ? explicitColor ?? rolePaletteColor ?? defaultHighlightForType(resolvedType)
            : undefined;

        return (
          <Mark
            type={resolvedType}
            color={resolvedColor}
            fillColor={resolvedFill}
          >
            {children}
          </Mark>
        );
      },
      span({ children, ...rest }) {
        const col = (rest as Record<string, unknown>)["data-color"];
        if (typeof col === "string" && SAFE_HEX_RE.test(col)) {
          return <span style={{ color: col }}>{children}</span>;
        }
        return <span {...rest}>{children}</span>;
      },
      div({ children, ...rest }) {
        const align = (rest as Record<string, unknown>)["data-align"];
        if (align === "left" || align === "center" || align === "right") {
          return <div style={{ textAlign: align }}>{children}</div>;
        }
        return <div {...rest}>{children}</div>;
      },
    }),
    [markerSettings, inline, showTableauSuggestion, isStreaming, compact, content, inferredTitle]
  );

  const markdownTree = (
    <ReactMarkdown
      remarkPlugins={REMARK_PLUGINS}
      components={markdownComponents}
    >
      {prepared}
    </ReactMarkdown>
  );

  if (inline) {
    return (
      <span className={`science-prose-inline inline ${className}`}>
        {markdownTree}
      </span>
    );
  }

  return (
    <div
      className={`science-prose ${
        compact ? "science-prose-compact" : ""
      } min-w-0 max-w-full ${className}`}
    >
      {markerSettings.enabled ? (
        <MarkerText show={!isStreaming} gap={105}>
          {markdownTree}
        </MarkerText>
      ) : (
        markdownTree
      )}
    </div>
  );
});
