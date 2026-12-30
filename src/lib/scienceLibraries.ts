import katex from "katex";
import "katex/contrib/mhchem";
import "katex/dist/katex.min.css";
import SmilesDrawer from "smiles-drawer";
import * as math from "mathjs";

/**
 * Bibliothèques scientifiques unifiées (Mathématiques, Physique & Chimie)
 * importées globalement dans toute l'application.
 */
export const SCIENCE_KATEX_MACROS: Record<string, string> = {
  // Ensembles, algèbre & probabilités (Mathématiques avancées)
  "\\R": "\\mathbb{R}",
  "\\N": "\\mathbb{N}",
  "\\Z": "\\mathbb{Z}",
  "\\Q": "\\mathbb{Q}",
  "\\C": "\\mathbb{C}",
  "\\K": "\\mathbb{K}",
  "\\D": "\\mathbb{D}",
  "\\F": "\\mathbb{F}",
  "\\H": "\\mathbb{H}",
  "\\E": "\\mathbb{E}",
  "\\P": "\\mathbb{P}",
  "\\V": "\\mathbb{V}",
  "\\Cov": "\\mathrm{Cov}",
  "\\Var": "\\mathrm{Var}",
  "\\Corr": "\\mathrm{Corr}",
  "\\ind": "\\mathbf{1}",
  "\\Card": "\\mathrm{Card}",
  "\\rk": "\\mathrm{rg}",
  "\\rg": "\\mathrm{rg}",
  "\\tr": "\\mathrm{tr}",
  "\\Tr": "\\mathrm{Tr}",
  "\\Sp": "\\mathrm{Sp}",
  "\\Spec": "\\mathrm{Spec}",
  "\\Vect": "\\mathrm{Vect}",
  "\\Span": "\\mathrm{Span}",
  "\\diag": "\\mathrm{diag}",
  "\\Com": "\\mathrm{Com}",
  "\\Id": "\\mathrm{Id}",
  "\\Im": "\\mathrm{Im}",
  "\\Ker": "\\mathrm{Ker}",
  "\\End": "\\mathrm{End}",
  "\\Aut": "\\mathrm{Aut}",
  "\\Hom": "\\mathrm{Hom}",
  "\\GL": "\\mathrm{GL}",
  "\\SL": "\\mathrm{SL}",
  "\\SO": "\\mathrm{SO}",
  "\\SU": "\\mathrm{SU}",
  "\\sgn": "\\mathrm{sgn}",
  "\\sinc": "\\mathrm{sinc}",
  "\\ch": "\\cosh",
  "\\sh": "\\sinh",
  "\\th": "\\tanh",
  "\\argch": "\\operatorname{argch}",
  "\\argsh": "\\operatorname{argsh}",
  "\\argth": "\\operatorname{argth}",
  "\\arcsin": "\\operatorname{arcsin}",
  "\\arccos": "\\operatorname{arccos}",
  "\\arctan": "\\operatorname{arctan}",
  "\\pgcd": "\\operatorname{pgcd}",
  "\\ppcm": "\\operatorname{ppcm}",
  "\\mat": "\\begin{pmatrix}#1\\end{pmatrix}",
  "\\bmat": "\\begin{bmatrix}#1\\end{bmatrix}",
  "\\vmat": "\\begin{vmatrix}#1\\end{vmatrix}",
  "\\Vmat": "\\begin{Vmatrix}#1\\end{Vmatrix}",
  "\\smat": "\\left(\\begin{smallmatrix}#1\\end{smallmatrix}\\right)",
  "\\transpose": "{}^{\\mathsf{T}}",
  "\\herm": "{}^{\\dagger}",
  "\\inv": "^{-1}",

  // Calcul différentiel, vecteurs, tenseurs & analyse (Maths & Physique)
  "\\vect": "\\overrightarrow{#1}",
  "\\vec": "\\overrightarrow{#1}",
  "\\uvec": "\\hat{\\mathbf{#1}}",
  "\\tensor": "\\overset{\\leftrightarrow}{#1}",
  "\\norm": "\\left\\|#1\\right\\|",
  "\\abs": "\\left|#1\\right|",
  "\\inner": "\\left\\langle#1,#2\\right\\rangle",
  "\\dd": "\\mathrm{d}",
  "\\dx": "\\mathrm{d}x",
  "\\dy": "\\mathrm{d}y",
  "\\dz": "\\mathrm{d}z",
  "\\dt": "\\mathrm{d}t",
  "\\du": "\\mathrm{d}u",
  "\\dv": "\\frac{\\mathrm{d}#1}{\\mathrm{d}#2}",
  "\\ddv": "\\frac{\\mathrm{d}^2#1}{\\mathrm{d}#2^2}",
  "\\pdv": "\\frac{\\partial #1}{\\partial #2}",
  "\\ppdv": "\\frac{\\partial^2 #1}{\\partial #2^2}",
  "\\mdv": "\\frac{\\mathrm{D}#1}{\\mathrm{D}#2}",
  "\\grad": "\\overrightarrow{\\mathrm{grad}}\\,{#1}",
  "\\div": "\\mathrm{div}\\,{#1}",
  "\\rot": "\\overrightarrow{\\mathrm{rot}}\\,{#1}",
  "\\curl": "\\nabla \\times {#1}",
  "\\laplacian": "\\Delta {#1}",
  "\\dalembertian": "\\square {#1}",
  "\\eval": "\\left.#1\\right|_{#2}^{#3}",
  "\\const": "\\mathrm{cste}",
  "\\cste": "\\mathrm{cste}",

  // Mécanique quantique, relativité, électromagnétisme & thermodynamique
  "\\ket": "\\left|#1\\right\\rangle",
  "\\bra": "\\left\\langle#1\\right|",
  "\\braket": "\\left\\langle#1\\middle|#2\\right\\rangle",
  "\\mel": "\\left\\langle#1\\middle|#2\\middle|#3\\right\\rangle",
  "\\ketbra": "\\left|#1\\right\\rangle\\!\\left\\langle#2\\right|",
  "\\comm": "\\left[#1,#2\\right]",
  "\\acomm": "\\left\\{#1,#2\\right\\}",
  "\\avg": "\\left\\langle#1\\right\\rangle",
  "\\hbar": "\\hslash",
  "\\emf": "\\mathcal{E}",
  "\\eps": "\\varepsilon",
  "\\eps0": "\\varepsilon_0",
  "\\mu0": "\\mu_0",
  "\\kB": "k_{\\mathrm{B}}",
  "\\NA": "N_{\\mathrm{A}}",
  "\\eV": "\\mathrm{eV}",
  "\\keV": "\\mathrm{keV}",
  "\\MeV": "\\mathrm{MeV}",
  "\\GeV": "\\mathrm{GeV}",
  "\\Hz": "\\mathrm{Hz}",
  "\\kHz": "\\mathrm{kHz}",
  "\\MHz": "\\mathrm{MHz}",
  "\\GHz": "\\mathrm{GHz}",
  "\\Pa": "\\mathrm{Pa}",
  "\\hPa": "\\mathrm{hPa}",
  "\\kPa": "\\mathrm{kPa}",
  "\\barunit": "\\mathrm{bar}",
  "\\atm": "\\mathrm{atm}",
  "\\Joule": "\\mathrm{J}",
  "\\kJ": "\\mathrm{kJ}",
  "\\Wb": "\\mathrm{Wb}",
  "\\Tesla": "\\mathrm{T}",
  "\\Hzunit": "\\mathrm{Hz}",
  "\\rad": "\\mathrm{rad}",
  "\\sr": "\\mathrm{sr}",

  // Grandeurs, unités SI & Chimie (Physique-Chimie)
  "\\degree": "^\\circ",
  "\\degre": "^\\circ",
  "\\degres": "^\\circ",
  "\\celsius": "^\\circ\\mathrm{C}",
  "\\degC": "^\\circ\\mathrm{C}",
  "\\kelvin": "\\mathrm{K}",
  "\\ohm": "\\Omega",
  "\\micro": "\\mu",
  "\\angstrom": "\\text{\\AA}",
  "\\euro": "\\text{€}",
  "\\vv": "\\overrightarrow{#1}",
  "\\SI": "{#1}\\,\\mathrm{#2}",
  "\\si": "\\mathrm{#1}",
  "\\qty": "{#1}\\,\\mathrm{#2}",
  "\\num": "{#1}",
  "\\unit": "\\mathrm{#1}",
  "\\units": "\\mathrm{#1}",
  "\\mol": "\\mathrm{mol}",
  "\\mmol": "\\mathrm{mmol}",
  "\\molL": "\\mathrm{mol\\cdot L^{-1}}",
  "\\gmol": "\\mathrm{g\\cdot mol^{-1}}",
  "\\mL": "\\mathrm{mL}",
  "\\pH": "\\mathrm{pH}",
  "\\pOH": "\\mathrm{pOH}",
  "\\pKa": "\\mathrm{p}K_{\\mathrm{a}}",
  "\\pKb": "\\mathrm{p}K_{\\mathrm{b}}",
  "\\pKe": "\\mathrm{p}K_{\\mathrm{e}}",
  "\\pKs": "\\mathrm{p}K_{\\mathrm{s}}",
  "\\Ka": "K_{\\mathrm{a}}",
  "\\Kb": "K_{\\mathrm{b}}",
  "\\Ke": "K_{\\mathrm{e}}",
  "\\Ks": "K_{\\mathrm{s}}",
  "\\Qr": "Q_{\\mathrm{r}}",
  "\\Qreq": "Q_{\\mathrm{r,\\acute{e}q}}",
  "\\DrH": "\\Delta_{\\mathrm{r}}H^\\circ",
  "\\DrG": "\\Delta_{\\mathrm{r}}G^\\circ",
  "\\DrS": "\\Delta_{\\mathrm{r}}S^\\circ",
  "\\DfH": "\\Delta_{\\mathrm{f}}H^\\circ",
  "\\DfG": "\\Delta_{\\mathrm{f}}G^\\circ",
  "\\DfS": "\\Delta_{\\mathrm{f}}S^\\circ",
  "\\eqchem": "\\rightleftharpoons",
  "\\aq": "\\mathrm{(aq)}",
  "\\sol": "\\mathrm{(s)}",
  "\\liq": "\\mathrm{(l)}",
  "\\gaz": "\\mathrm{(g)}",
  "\\chem": "\\ce{#1}",
  "\\std": "^{\\circ}",
  "\\isotope": "{}^{#1}_{#2}\\mathrm{#3}",
};

export interface PhysicsConstant {
  symbol: string;
  name: string;
  value: number;
  unit: string;
}

export const PHYSICS_CHEMISTRY_CONSTANTS: PhysicsConstant[] = [
  { symbol: "c", name: "Célérité de la lumière", value: 299792458, unit: "m·s⁻¹" },
  { symbol: "h", name: "Constante de Planck", value: 6.62607015e-34, unit: "J·s" },
  { symbol: "N_A", name: "Nombre d'Avogadro", value: 6.02214076e23, unit: "mol⁻¹" },
  { symbol: "R", name: "Constante des gaz parfaits", value: 8.314462618, unit: "J·mol⁻¹·K⁻¹" },
  { symbol: "k_B", name: "Constante de Boltzmann", value: 1.380649e-23, unit: "J·K⁻¹" },
  { symbol: "e", name: "Charge élémentaire", value: 1.602176634e-19, unit: "C" },
  { symbol: "G", name: "Constante gravitationnelle", value: 6.6743e-11, unit: "N·m²·kg⁻²" },
  { symbol: "F", name: "Constante de Faraday", value: 96485.33212, unit: "C·mol⁻¹" },
  { symbol: "g", name: "Pesanteur standard", value: 9.80665, unit: "m·s⁻²" },
];

/**
 * Extrait le contenu équilibré entre accolades `{...}` à partir de `openBraceIdx`.
 */
export function readBalancedBraces(
  text: string,
  openBraceIdx: number
): { content: string; endIdx: number } | null {
  if (text[openBraceIdx] !== "{") return null;
  let depth = 0;
  for (let i = openBraceIdx; i < text.length; i++) {
    const ch = text[i];
    if (ch === "\\" && i + 1 < text.length) {
      i += 1;
      continue;
    }
    if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        return { content: text.slice(openBraceIdx + 1, i), endIdx: i + 1 };
      }
    }
  }
  return null;
}

/**
 * Convertit l'argument d'un `\pu{...}` en expression KaTeX standard (sans `\pu`),
 * afin que ni `\pu` ni aucun symbole d'appel technique ne s'affiche jamais.
 */
export function formatPuContentToKatex(inner: string): string {
  let s = inner.trim();
  if (!s) return "";

  // Remplace les exposants scientifiques du type 1.0e-3 ou 6,67E11 -> 1.0 \times 10^{-3}
  s = s.replace(
    /(^|[\s(])(-?\d+(?:[.,]\d+)?)[eE]([+-]?\d+)/g,
    (_m, lead: string, mantissa: string, exp: string) =>
      `${lead}${mantissa}\\times 10^{${exp.replace(/^\+/, "")}}`
  );

  // Cas d'un nombre seul sans unité
  if (/^[+-]?\d+(?:[.,]\d+)?(?:\s*\\times\s*10\^\{[+-]?\d+\})?$/.test(s)) {
    return s;
  }

  // Sépare la valeur numérique initiale (y compris \times 10^{...}) et les unités
  const splitMatch = s.match(
    /^([+-]?\d+(?:[.,]\d+)?(?:\s*\\times\s*10\^\{[+-]?\d+\})?)\s+(.+)$/
  );
  const formatUnitTokens = (unitPart: string): string => {
    let u = unitPart.trim();
    u = u
      .replace(/\\cdot/g, "·")
      .replace(/\\times/g, "×")
      .replace(/°C/g, "^\\circ\\mathrm{C}")
      .replace(/°/g, "^\\circ");

    // Transforme s^{-2}, s^-2, m2, L-1 -> unités KaTeX propres
    u = u.replace(
      /([A-Za-zµΩÅ]+)\s*\^\s*\{([^{}]+)\}/g,
      (_m, sym: string, exp: string) => `\\mathrm{${sym}}^{${exp}}`
    );
    u = u.replace(
      /([A-Za-zµΩÅ]+)\s*\^\s*([+-]?\d+)/g,
      (_m, sym: string, exp: string) => `\\mathrm{${sym}}^{${exp}}`
    );
    u = u.replace(
      /([A-Za-zµΩÅ]+)([+-]?\d+)/g,
      (_m, sym: string, exp: string) => `\\mathrm{${sym}}^{${exp}}`
    );
    // Enveloppe les symboles d'unités restants qui ne sont pas déjà dans \mathrm{...}
    u = u.replace(/(?<!\\)(?<!\{)\b([A-Za-z]{1,4})\b(?!\})/g, (sym) => {
      if (sym === "mathrm" || sym === "text" || sym === "cdot" || sym === "times") {
        return sym;
      }
      return `\\mathrm{${sym}}`;
    });
    u = u
      .replace(/\s*·\s*/g, "\\cdot ")
      .replace(/(?<=[A-Za-z0-9})°])\s*\.\s*(?=[A-Za-z(µΩÅ\\])/g, "\\cdot ")
      .replace(/\s*\*\s*/g, "\\cdot ")
      .replace(/\s*\/\s*/g, "/")
      .replace(/µ/g, "\\mu ")
      .replace(/Ω/g, "\\Omega ")
      .replace(/Å/g, "\\text{\\AA}");
    return u;
  };

  if (splitMatch) {
    return `${splitMatch[1].trim()}\\,${formatUnitTokens(splitMatch[2])}`;
  }
  return formatUnitTokens(s);
}

/**
 * Remplace toutes les occurrences de `\pu{...}` (y compris accolades imbriquées)
 * par leur notation KaTeX standard équivalente.
 */
export function replaceAllPuCommands(
  text: string,
  wrapMathDelimiters = false
): string {
  if (!text.includes("\\pu")) return text;
  let result = "";
  let i = 0;
  while (i < text.length) {
    if (
      text.startsWith("\\pu", i) &&
      (i === 0 || text[i - 1] !== "\\") &&
      !/[a-zA-Z]/.test(text[i + 3] ?? "")
    ) {
      let j = i + 3;
      while (j < text.length && text[j] === " ") j += 1;
      if (text[j] === "{") {
        const parsed = readBalancedBraces(text, j);
        if (parsed) {
          const converted = formatPuContentToKatex(parsed.content);
          result += wrapMathDelimiters ? `$${converted}$` : converted;
          i = parsed.endIdx;
          continue;
        }
      }
      // Cas dégradé: \pu sans accolades -> supprime le préfixe technique
      i = j;
      continue;
    }
    result += text[i];
    i += 1;
  }
  return result;
}

/**
 * Supprime les commandes LaTeX inconnues ou invalides dans une chaîne mathématique
 * pour qu'aucun `\commande` parasite ne s'affiche en rouge à l'utilisateur.
 */
export function cleanKatexInput(rawLatex: string): string {
  const stripDelims = (s: string) =>
    s
      .replace(/\$\$/g, "")
      .replace(/\$/g, "")
      .replace(/\\\[|\\\]|\\\(|\\\)/g, "")
      .trim();

  let out = replaceAllPuCommands(rawLatex.trim(), false);
  // Déplie toute commande englobant un $...$ parasite (ex: \boxed{$C_A \times V_A$})
  out = out.replace(
    /\\(boxed|fbox|underline|overline|cancel|bcancel|xcancel|boldsymbol|mathbf|mathrm|text)\{((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)\}/g,
    (full, cmd: string, inner: string) => {
      if (!/\$|\\\[|\\\]|\\\(|\\\)/.test(inner)) return full;
      const cleanInner = stripDelims(inner);
      return cmd === "text" ? `\\text{${cleanInner}}` : `\\${cmd}{${cleanInner}}`;
    }
  );
  // Convertit toute balise <mark ...>...</mark> égarée dans \text{...}, \mathrm{...} ou en brut LaTeX
  out = out
    .replace(
      /\\(?:text|mathrm|mathbf)\{\s*<mark\b[^>]*type=["']?(?:box|circle)["']?[^>]*>([\s\S]*?)<\/mark>\s*\}/gi,
      (_m, inner: string) => `\\boxed{${stripDelims(inner)}}`
    )
    .replace(
      /\\(?:text|mathrm|mathbf)\{\s*<mark\b[^>]*type=["']?underline["']?[^>]*>([\s\S]*?)<\/mark>\s*\}/gi,
      (_m, inner: string) => `\\underline{${stripDelims(inner)}}`
    )
    .replace(
      /\\(?:text|mathrm|mathbf)\{\s*<mark\b[^>]*type=["']?strike["']?[^>]*>([\s\S]*?)<\/mark>\s*\}/gi,
      (_m, inner: string) => `\\cancel{${stripDelims(inner)}}`
    )
    .replace(
      /\\(?:text|mathrm|mathbf)\{\s*<mark\b[^>]*>([\s\S]*?)<\/mark>\s*\}/gi,
      (_m, inner: string) => `\\boxed{${stripDelims(inner)}}`
    )
    .replace(
      /<mark\b[^>]*type=["']?(?:box|circle)["']?[^>]*>([\s\S]*?)<\/mark>/gi,
      (_m, inner: string) => `\\boxed{${stripDelims(inner)}}`
    )
    .replace(
      /<mark\b[^>]*type=["']?underline["']?[^>]*>([\s\S]*?)<\/mark>/gi,
      (_m, inner: string) => `\\underline{${stripDelims(inner)}}`
    )
    .replace(
      /<mark\b[^>]*type=["']?strike["']?[^>]*>([\s\S]*?)<\/mark>/gi,
      (_m, inner: string) => `\\cancel{${stripDelims(inner)}}`
    )
    .replace(/<mark\b[^>]*>([\s\S]*?)<\/mark>/gi, "$1")
    .replace(/<\/?(?:mark|span|u|b|i|em|strong|sub|sup|code)\b[^>]*>/gi, "");

  // Nettoie tout délimiteur mathématique résiduel à l'intérieur du bloc KaTeX
  out = out.replace(/^\s*\$\$|\$\$\s*$/g, "").replace(/^\s*\$|\$\s*$/g, "");

  // Harmonise les espaces et flèches fréquentes mal échappées
  out = out
    .replace(/\\degres\b/g, "^\\circ")
    .replace(/\\degree\b/g, "^\\circ")
    .replace(/\\degre\b/g, "^\\circ");
  return out;
}

/**
 * Rend une formule LaTeX via l'instance unifiée KaTeX (+ mhchem + macros scientifiques)
 * en garantissant qu'aucune commande technique (`\pu`, `\commandeInconnue`) ne fuite.
 */
export function renderSafeKatexHtml(
  rawLatex: string,
  displayMode: boolean
): string {
  const cleaned = cleanKatexInput(rawLatex);
  const opts = {
    displayMode,
    strict: false as const,
    trust: true,
    macros: SCIENCE_KATEX_MACROS,
  };

  try {
    return katex.renderToString(cleaned || "\\square", {
      ...opts,
      throwOnError: true,
    });
  } catch {
    // Nettoie d'éventuelles commandes inconnues en conservant leur contenu
    let fallback = cleaned;
    const htmlWithErrors = katex.renderToString(fallback || "\\square", {
      ...opts,
      throwOnError: false,
    });
    if (!htmlWithErrors.includes("color:#cc0000")) {
      return htmlWithErrors;
    }

    // Extrait les commandes en erreur et les remplace proprement par leur contenu lisible
    const errCmds = new Set<string>();
    const errRegex = /color:#cc0000[^>]*>(\\[a-zA-Z]+)</g;
    let m: RegExpExecArray | null;
    while ((m = errRegex.exec(htmlWithErrors)) !== null) {
      if (m[1]) errCmds.add(m[1]);
    }
    for (const cmd of errCmds) {
      const escapedCmd = cmd.replace(/\\/g, "\\\\");
      fallback = fallback
        .replace(
          new RegExp(`${escapedCmd}(?![a-zA-Z])\\s*\\{([^{}]*)\\}`, "g"),
          "$1"
        )
        .replace(new RegExp(`${escapedCmd}(?![a-zA-Z])`, "g"), "");
    }

    try {
      return katex.renderToString(fallback.trim() || "\\text{ }", {
        ...opts,
        throwOnError: false,
      });
    } catch {
      return `<span>${fallback
        .replace(/\\([a-zA-Z]+)\{([^{}]*)\}/g, "$2")
        .replace(/\\([a-zA-Z]+)/g, "")
        .replace(/[{}]/g, "")}</span>`;
    }
  }
}

/**
 * Nettoie toute écriture topologique SMILES ou étiquette chimique
 * pour supprimer les marqueurs "/cc" parasites et garantir une notation pure.
 */
export function sanitizeTopologicalSmiles(raw: string): string {
  return raw
    .replace(/\/+cc\b/gi, "")
    .replace(/\\+cc\b/gi, "")
    .replace(/\s+\/cc(?=\s|$)/gi, "")
    .replace(/\/cc/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export { katex, math, SmilesDrawer };
