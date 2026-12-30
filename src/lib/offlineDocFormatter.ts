/**
 * Permanent offline document formatter.
 * Guarantees that raw markup tags (e.g. <mark type="...">, <u>, <span>, HTML comments,
 * broken/unclosed fragments) and raw markdown symbols never leak as literal text
 * in scanned documents, live previews, or PDF/DOCX/TXT exports.
 * Works 100% deterministically with zero network requests.
 */

const HTML_ENTITY_MAP: Record<string, string> = {
  "&nbsp;": " ",
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&rsquo;": "’",
  "&lsquo;": "‘",
  "&rdquo;": "”",
  "&ldquo;": "“",
  "&ndash;": "–",
  "&mdash;": "—",
  "&hellip;": "…",
  "&times;": "×",
  "&divide;": "÷",
  "&plusmn;": "±",
  "&le;": "≤",
  "&ge;": "≥",
  "&ne;": "≠",
  "&approx;": "≈",
  "&rarr;": "→",
  "&larr;": "←",
  "&harr;": "↔",
  "&rArr;": "⇒",
};

export function decodeHtmlEntitiesOffline(input: string): string {
  if (!input || !input.includes("&")) return input;
  return input
    .replace(/&[a-zA-Z]+;|&#\d+;/g, (entity) => {
      if (entity in HTML_ENTITY_MAP) return HTML_ENTITY_MAP[entity];
      const numMatch = /^&#(\d+);$/.exec(entity);
      if (numMatch) {
        const code = Number.parseInt(numMatch[1], 10);
        if (Number.isFinite(code) && code > 0 && code < 0x10ffff) {
          return String.fromCodePoint(code);
        }
      }
      return entity;
    });
}

/**
 * Strips all HTML annotation tags (including unclosed/malformed fragments such as
 * `<mark type="highlight">` or `</ma`) while preserving inner readable text.
 */
export function stripMarkupTagsOffline(input: string): string {
  if (!input) return "";
  let out = input;

  // Remove HTML comments except explicit page breaks handled separately by callers
  out = out.replace(/<!--(?!\s*PAGE_BREAK\s*-->)[\s\S]*?-->/gi, "");

  // Convert block-level break tags into newlines
  out = out.replace(/<br\s*\/?>/gi, "\n");
  out = out.replace(/<\/(p|div|li|tr|h[1-6]|blockquote)>/gi, "\n");

  // Unwrap inline formatting tags while keeping inner text intact
  // Repeat once to handle nested tags cleanly
  for (let pass = 0; pass < 2; pass++) {
    out = out.replace(
      /<(mark|u|b|i|em|strong|s|del|ins|span|sub|sup|small|font|code|a)(?:\s+[^>]*)?>([\s\S]*?)<\/\1>/gi,
      "$2"
    );
  }

  // Strip any remaining opening, closing, self-closing, or truncated markup tags
  out = out.replace(
    /<\/?(?:mark|u|b|i|em|strong|s|del|ins|span|div|p|section|article|header|footer|sub|sup|small|font|code|a|h[1-6]|ul|ol|li|table|thead|tbody|tr|th|td|blockquote)(?:\s+[^>]*)?\/?>/gi,
    ""
  );
  // Strip truncated trailing fragments like `<mark type="highl` or `</ma`
  out = out.replace(/<\/?(?:mark|span|div|strong|em|code)\b[^>]*$/gi, "");

  return decodeHtmlEntitiesOffline(out);
}

/**
 * Normalise le vocabulaire et les notations scientifiques (maths, physique, chimie)
 * issus d'une transcription vocale, OCR ou réponse IA sans réseau.
 */
export function normalizeStemVocabularyOffline(input: string): string {
  if (!input) return "";
  let out = input;

  // Normalisation de symboles et unités de physique-chimie mal transcrits
  out = out
    .replace(/\b(le|du|au|de|un|en|avec)\s+Ph\b/g, "$1 pH")
    .replace(/\bPH\b/g, "pH")
    .replace(/\bp\s*h\b(?=\s*(?:=|<|>|≤|≥|du|de|à|a|neutre|acide|basique|est|et|\d))/gi, "pH")
    .replace(/\bp\s*k\s*a\b/gi, "pKa")
    .replace(/\bp\s*k\s*b\b/gi, "pKb")
    .replace(/\bp\s*k\s*e\b/gi, "pKe")
    .replace(/\bmol\s*(?:par|\/)\s*(?:l|litre)s?\b/gi, "mol/L")
    .replace(/\bm\s*(?:par|\/)\s*s(?:ec(?:onde)?s?)?\b(?=\s|$|[.,;:!?)\]])/gi, "m/s")
    .replace(/\bkj\s*(?:par|\/)\s*mol\b/gi, "kJ/mol")
    .replace(/\bdegr[ée]s?\s+celsius\b/gi, "°C")
    .replace(/(\d)\s*°\s*[cC]\b/g, "$1 °C")
    .replace(/\boxydo[-\s]+r[eé]duction\b|\boxidor[eé]duction\b/gi, "oxydoréduction")
    .replace(/\bst[oeœ]+chiom[eé]tri(e|que)s?\b/gi, (_m, sfx: string) =>
      sfx.toLowerCase() === "que" ? "stœchiométrique" : "stœchiométrie"
    )
    .replace(/\bconductim[eé]tri(e|que)\b/gi, (_m, sfx: string) =>
      sfx.toLowerCase() === "que" ? "conductimétrique" : "conductimétrie"
    );

  return out;
}

/**
 * Répare de façon généralisée les commandes LaTeX contenant des délimiteurs $...$ imbriqués
 * (ex: \boxed{$C_A \times V_A = C_B \times V_{E}$}, \text{$x=2$}, \underline{$...$}),
 * les balises <mark> égarées dans du LaTeX, et enveloppe les équations LaTeX nues hors $...$.
 */
export function repairInlineLatexAndMarksOffline(segment: string): string {
  if (!segment) return "";
  let out = segment;

  // 0. Répare de manière générale toute commande LaTeX englobant par erreur $...$ ou \(...\) à l'intérieur de ses accolades
  //    Ex: \boxed{$C_A \times V_A = C_B \times V_{E}$} -> $\boxed{C_A \times V_A = C_B \times V_{E}}$ (si hors $...$)
  //    ou \boxed{C_A \times V_A = C_B \times V_{E}} (si déjà dans $...$ / $$...$$)
  const cmdWrapRe =
    /\\(boxed|fbox|underline|overline|cancel|bcancel|xcancel|boldsymbol|mathbf|mathrm|mathit|mathsf|text|vec|overrightarrow|sqrt)\{((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)\}/g;

  const stripInnerMathDelimiters = (body: string): string =>
    body
      .replace(/^\s*\$\$|\$\$\s*$/g, "")
      .replace(/^\s*\$|\$\s*$/g, "")
      .replace(/\\\[|\\\]|\\\(|\\\)/g, "")
      .replace(/\$/g, "")
      .trim();

  // Passe A : à l'intérieur des blocs $...$ et $$...$$ déjà délimités, retire tout $ ou <mark> parasite imbriqué
  out = out.replace(/(\$\$[\s\S]*?\$\$|\$[^$\n]+\$)/g, (mathSeg) => {
    let cleaned = mathSeg
      .replace(
        /\\(?:text|mathrm|mathbf)\{\s*<mark\b[^>]*type=["']?(?:box|circle)["']?[^>]*>([\s\S]*?)<\/mark>\s*\}/gi,
        (_m, inner: string) => `\\boxed{${stripInnerMathDelimiters(inner)}}`
      )
      .replace(
        /\\(?:text|mathrm|mathbf)\{\s*<mark\b[^>]*type=["']?underline["']?[^>]*>([\s\S]*?)<\/mark>\s*\}/gi,
        (_m, inner: string) => `\\underline{${stripInnerMathDelimiters(inner)}}`
      )
      .replace(
        /\\(?:text|mathrm|mathbf)\{\s*<mark\b[^>]*type=["']?strike["']?[^>]*>([\s\S]*?)<\/mark>\s*\}/gi,
        (_m, inner: string) => `\\cancel{${stripInnerMathDelimiters(inner)}}`
      )
      .replace(
        /\\(?:text|mathrm|mathbf)\{\s*<mark\b[^>]*>([\s\S]*?)<\/mark>\s*\}/gi,
        (_m, inner: string) => `\\boxed{${stripInnerMathDelimiters(inner)}}`
      )
      .replace(
        /<mark\b[^>]*type=["']?(?:box|circle)["']?[^>]*>([\s\S]*?)<\/mark>/gi,
        (_m, inner: string) => `\\boxed{${stripInnerMathDelimiters(inner)}}`
      )
      .replace(
        /<mark\b[^>]*type=["']?underline["']?[^>]*>([\s\S]*?)<\/mark>/gi,
        (_m, inner: string) => `\\underline{${stripInnerMathDelimiters(inner)}}`
      )
      .replace(
        /<mark\b[^>]*type=["']?strike["']?[^>]*>([\s\S]*?)<\/mark>/gi,
        (_m, inner: string) => `\\cancel{${stripInnerMathDelimiters(inner)}}`
      )
      .replace(/<mark\b[^>]*>([\s\S]*?)<\/mark>/gi, "$1")
      .replace(/<\/?(?:mark|span|u|b|i|em|strong|code)\b[^>]*>/gi, "");

    // Retire d'éventuels $ internes supplémentaires dans une commande \boxed{$...$} imbriquée
    cleaned = cleaned.replace(cmdWrapRe, (full, cmd: string, inner: string) => {
      if (!/\$|\\\[|\\\]|\\\(|\\\)/.test(inner)) return full;
      return `\\${cmd}{${stripInnerMathDelimiters(inner)}}`;
    });
    return cleaned;
  });

  // Passe B : hors $...$ et hors code, répare \boxed{$...$}, \text{<mark>...</mark>} et \cmd{$...$} AVANT de couper sur $
  out = out
    .split(/(```[\s\S]*?```|`[^`\n]+`)/g)
    .map((chunk, idx) => {
      if (idx % 2 === 1) return chunk;
      let fixed = chunk
        .replace(
          /\\(?:text|mathrm|mathbf)\{\s*<mark\b[^>]*type=["']?(?:box|circle)["']?[^>]*>([\s\S]*?)<\/mark>\s*\}/gi,
          (_m, inner: string) => `$\\boxed{${stripInnerMathDelimiters(inner)}}$`
        )
        .replace(
          /\\(?:text|mathrm|mathbf)\{\s*<mark\b[^>]*type=["']?underline["']?[^>]*>([\s\S]*?)<\/mark>\s*\}/gi,
          (_m, inner: string) => `$\\underline{${stripInnerMathDelimiters(inner)}}$`
        )
        .replace(
          /\\(?:text|mathrm|mathbf)\{\s*<mark\b[^>]*type=["']?strike["']?[^>]*>([\s\S]*?)<\/mark>\s*\}/gi,
          (_m, inner: string) => `$\\cancel{${stripInnerMathDelimiters(inner)}}$`
        )
        .replace(
          /\\(?:text|mathrm|mathbf)\{\s*<mark\b[^>]*>([\s\S]*?)<\/mark>\s*\}/gi,
          (_m, inner: string) => `$\\boxed{${stripInnerMathDelimiters(inner)}}$`
        );

      // Répare toute commande LaTeX \boxed{$...$} / \text{$...$} / \underline{$...$} placée hors délimiteurs
      // On vérifie si elle se trouve déjà à l'intérieur d'un bloc $...$ ou $$...$$ ; sinon on l'enveloppe proprement !
      let rebuilt = "";
      let cursor = 0;
      const tokens = fixed.split(/(\$\$[\s\S]*?\$\$|\$[^$\n]+\$)/g);
      // Si un $ était piégé dans \boxed{$...$}, le split naïf aurait découpé dessus ; donc on répare d'abord cmdWrapRe hors blocs $$...$$ complets
      const outerParts = fixed.split(/(\$\$[\s\S]*?\$\$)/g);
      rebuilt = outerParts
        .map((part, pIdx) => {
          if (pIdx % 2 === 1) return part;
          return part.replace(cmdWrapRe, (full, cmd: string, inner: string, offset: number, src: string) => {
            if (!/\$|\\\[|\\\]|\\\(|\\\)/.test(inner)) return full;
            const before = src.slice(0, offset);
            const unescapedDollars = (before.match(/(?<!\\)\$/g) || []).length;
            const cleanInner = stripInnerMathDelimiters(inner);
            const latexCmd = cmd === "text" ? cleanInner : `\\${cmd}{${cleanInner}}`;
            return unescapedDollars % 2 === 1 ? latexCmd : `$${latexCmd}$`;
          });
        })
        .join("");
      void tokens;
      void cursor;
      return rebuilt;
    })
    .join("");

  // 2. Nettoie d'éventuels <mark> résiduels à l'intérieur des blocs $...$ ou $$...$$ créés ou existants
  out = out.replace(/(\$\$[\s\S]*?\$\$|\$[^$\n]+\$)/g, (mathSeg) =>
    mathSeg
      .replace(
        /<mark\b[^>]*type=["']?(?:box|circle)["']?[^>]*>([\s\S]*?)<\/mark>/gi,
        (_m, inner: string) => `\\boxed{${stripInnerMathDelimiters(inner)}}`
      )
      .replace(
        /<mark\b[^>]*type=["']?underline["']?[^>]*>([\s\S]*?)<\/mark>/gi,
        (_m, inner: string) => `\\underline{${stripInnerMathDelimiters(inner)}}`
      )
      .replace(
        /<mark\b[^>]*type=["']?strike["']?[^>]*>([\s\S]*?)<\/mark>/gi,
        (_m, inner: string) => `\\cancel{${stripInnerMathDelimiters(inner)}}`
      )
      .replace(/<mark\b[^>]*>([\s\S]*?)<\/mark>/gi, "$1")
      .replace(/<\/?(?:mark|span|u|b|i|em|strong|code)\b[^>]*>/gi, "")
  );

  // 3. Enveloppe les équations et commandes LaTeX complètes laissées hors $...$
  //    (ex: \sigma(Y) = 1{,}5 \times 3 = \boxed{4{,}5}, \boxed{C_A \times V_A = C_B \times V_E}, C_A \times V_A = C_B \times V_E)
  const latexCmdRe =
    /\\(?:sigma|mu|lambda|alpha|beta|gamma|delta|Delta|theta|omega|Omega|phi|pi|rho|tau|varepsilon|varphi|frac|dfrac|tfrac|sqrt|times|cdot|div|pm|approx|neq|leq|geq|le|ge|equiv|boxed|text|mathrm|mathbf|mathbb|vec|vect|overrightarrow|bar|hat|sum|int|prod|lim|infty|ce|sin|cos|tan|ln|log|exp|Var|Cov|Card|to|rightarrow|Rightarrow|Leftrightarrow)\b/;
  const nestedBrace = String.raw`\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}`;
  const mathAtom = String.raw`(?:\\[a-zA-Z]+(?:\[[^\]\n]*\])?(?:${nestedBrace})*(?:[_^](?:${nestedBrace}|\\[a-zA-Z]+|[0-9a-zA-Z+\-]))?(?:\([^()\n]{1,18}\))?|[A-Za-z](?:[_^](?:${nestedBrace}|[0-9a-zA-Z+\-]+))?(?:\([^()\n]{1,18}\))?|\d+(?:\{,\}|[.,])\d+|\d+)`;
  const bareEqRe = new RegExp(
    String.raw`(^|[\s:;(\[])(${mathAtom}(?:\s*(?:[=+\-*/<>≤≥≈±]|\\times|\\cdot|\\div|\\approx|\\neq|\\leq|\\geq|\\le|\\ge|\\equiv|\\to|\\rightarrow|\\Rightarrow|\\Leftrightarrow)\s*${mathAtom})+)(?=$|[\s.,;:!?)\]])`,
    "g"
  );
  const standaloneWrappedCmdRe = new RegExp(
    String.raw`(^|[\s:;(\[])(\\(?:boxed|fbox|frac|dfrac|tfrac|sqrt|ce|overrightarrow|vec|vect)(?:\[[^\]\n]*\])?(?:${nestedBrace}){1,2})(?=$|[\s.,;:!?)\]])`,
    "g"
  );

  out = out
    .split(/(```[\s\S]*?```|`[^`\n]+`|\$\$[\s\S]*?\$\$|\$[^$\n]+\$|<mark\b[^>]*>[\s\S]*?<\/mark>)/g)
    .map((chunk, idx) => {
      if (idx % 2 === 1) return chunk;
      let fixed = normalizeStemVocabularyOffline(chunk);
      fixed = fixed.replace(bareEqRe, (full, lead: string, expr: string) => {
        if (!latexCmdRe.test(expr) && !/\d+\{,\}\d+/.test(expr) && !/[A-Za-z]_(?:\{?[A-Za-z0-9]+\}?)/.test(expr)) {
          return full;
        }
        return `${lead}$${expr.trim()}$`;
      });
      // Re-split pour éviter de double-envelopper une commande déjà capturée par bareEqRe
      fixed = fixed
        .split(/(\$\$[\s\S]*?\$\$|\$[^$\n]+\$)/g)
        .map((sub, sIdx) =>
          sIdx % 2 === 1
            ? sub
            : sub.replace(standaloneWrappedCmdRe, (_m, lead: string, expr: string) => `${lead}$${expr.trim()}$`)
        )
        .join("");
      // Nettoie tout séparateur décimal {,} isolé resté en texte courant
      fixed = fixed.replace(/(\d+)\{,\}(\d+)/g, "$1,$2");
      return fixed;
    })
    .join("");

  // 4. Mise en forme globale en fractions verticales empilées (numérateur au-dessus, dénominateur en dessous)
  //    à travers Chat, Explications, Fiches, Cahiers, Cours, Flashcards et Quiz.
  out = formatStackedFractionsOffline(out);

  return out;
}

const SKIP_UNIT_SLASH_RE =
  /^(?:km\/h|m\/s[²2]?|cm\/s|mm\/s|mol\/[Ll]|mmol\/[Ll]|[µu]mol\/[Ll]|g\/[Ll]|mg\/[Ll]|kg\/[Ll]|[µu]g\/[Ll]|g\/mol|kg\/mol|kJ\/mol|J\/mol|J\/kg|J\/g|N\/m|N\/kg|W\/m[²2]?|V\/m|A\/m|rad\/s|tr\/min|L\/min|mL\/min|kg\/m[³3]|g\/cm[³3]|mg\/mL|g\/mL|mEq\/L|UI\/L|octet\/s|Mo\/s|Go\/s|bit\/s)$/i;

const UNIT_WORDS_SET = new Set([
  "km", "h", "m", "s", "cm", "mm", "mol", "l", "mmol", "g", "mg", "kg",
  "kj", "j", "n", "w", "v", "a", "rad", "tr", "min", "ml", "octet", "mo", "go", "bit",
]);

function readBalancedBraces(src: string, openIdx: number): { content: string; endIdx: number } | null {
  if (src[openIdx] !== "{") return null;
  let depth = 0;
  for (let i = openIdx; i < src.length; i += 1) {
    if (src[i] === "\\" && i + 1 < src.length) {
      i += 1;
      continue;
    }
    if (src[i] === "{") depth += 1;
    else if (src[i] === "}") {
      depth -= 1;
      if (depth === 0) {
        return { content: src.slice(openIdx + 1, i), endIdx: i };
      }
    }
  }
  return null;
}

function toLatexFractionAtom(raw: string): string {
  return raw
    .trim()
    .replace(/−/g, "-")
    .replace(/π/g, "\\pi ")
    .replace(/θ/g, "\\theta ")
    .replace(/α/g, "\\alpha ")
    .replace(/β/g, "\\beta ")
    .replace(/(\d+)\s*\\pi/g, "$1\\pi")
    .replace(/√\(([^()]+)\)/g, "\\sqrt{$1}")
    .replace(/√([0-9]+|[a-zA-Z])/g, "\\sqrt{$1}")
    .replace(/√\{([^{}]+)\}/g, "\\sqrt{$1}")
    .replace(/\s+/g, " ")
    .trim();
}

function stripOuterParensIfSimple(expr: string): string {
  const s = expr.trim();
  if (s.startsWith("(") && s.endsWith(")")) {
    let depth = 0;
    let wrapsWhole = true;
    for (let i = 0; i < s.length; i += 1) {
      if (s[i] === "(") depth += 1;
      else if (s[i] === ")") {
        depth -= 1;
        if (depth === 0 && i < s.length - 1) {
          wrapsWhole = false;
          break;
        }
      }
    }
    if (wrapsWhole) return s.slice(1, -1).trim();
  }
  return s;
}

function convertMathBodyFractions(body: string): string {
  if (!body) return body;
  // Pass 1: Upgrade inline \frac / \tfrac -> \dfrac outside ^, _, \text, \ce, \pu, \mathrm
  let pass1 = "";
  let idx = 0;
  while (idx < body.length) {
    const ch = body[idx];
    if (ch === "^" || ch === "_") {
      pass1 += ch;
      idx += 1;
      while (idx < body.length && body[idx] === " ") {
        pass1 += body[idx++];
      }
      if (idx < body.length && body[idx] === "{") {
        const grp = readBalancedBraces(body, idx);
        if (grp) {
          pass1 += body.slice(idx, grp.endIdx + 1);
          idx = grp.endIdx + 1;
          continue;
        }
      }
      continue;
    }

    if (ch === "\\") {
      const rest = body.slice(idx);
      const verbatimCmd = /^\\(?:text|mathrm|mathbf|ce|pu|url|href)\s*\{/.exec(rest);
      if (verbatimCmd) {
        const braceStart = idx + verbatimCmd[0].length - 1;
        const grp = readBalancedBraces(body, braceStart);
        if (grp) {
          pass1 += body.slice(idx, grp.endIdx + 1);
          idx = grp.endIdx + 1;
          continue;
        }
      }
      const fracCmd = /^\\(t?frac)\s*\{/.exec(rest);
      if (fracCmd) {
        const braceStart = idx + fracCmd[0].length - 1;
        pass1 += "\\dfrac{";
        idx = braceStart + 1;
        continue;
      }
    }

    pass1 += ch;
    idx += 1;
  }

  // Pass 2: Convert inline a/b slash fractions inside $...$ / $$...$$ into \dfrac{a}{b}
  // while skipping commands, exponents/subscripts, \text/\ce/\pu, and double-slashes (\\)
  let out = "";
  idx = 0;
  while (idx < pass1.length) {
    const ch = pass1[idx];
    if (ch === "^" || ch === "_") {
      out += ch;
      idx += 1;
      while (idx < pass1.length && pass1[idx] === " ") {
        out += pass1[idx++];
      }
      if (idx < pass1.length && pass1[idx] === "{") {
        const grp = readBalancedBraces(pass1, idx);
        if (grp) {
          out += pass1.slice(idx, grp.endIdx + 1);
          idx = grp.endIdx + 1;
          continue;
        }
      }
      continue;
    }

    if (ch === "\\") {
      const rest = pass1.slice(idx);
      const verbatimCmd = /^\\(?:text|mathrm|ce|pu|url|href)\s*\{/.exec(rest);
      if (verbatimCmd) {
        const braceStart = idx + verbatimCmd[0].length - 1;
        const grp = readBalancedBraces(pass1, braceStart);
        if (grp) {
          out += pass1.slice(idx, grp.endIdx + 1);
          idx = grp.endIdx + 1;
          continue;
        }
      }
      out += ch;
      idx += 1;
      continue;
    }

    if (
      ch === "/" &&
      pass1[idx - 1] !== "\\" &&
      pass1[idx - 1] !== "/" &&
      pass1[idx + 1] !== "/"
    ) {
      const numMatch =
        /(\([^()\n]{1,42}\)|(?:(?:\d+[.,]?\d*\s*)?(?:\\(?:pi|theta|alpha|beta|gamma|omega|Delta|sqrt(?:\{[^}]+\}))|√\{[^}]+\}|√[0-9a-zA-Z]|π|[A-Za-z](?:_[A-Za-z0-9]+|\^\{?[0-9a-zA-Z]+\}?)?|\d+(?:\{,\}|[.,])\d+|\d+))+)\s*$/.exec(
          out
        );
      const afterSlash = pass1.slice(idx + 1);
      const denMatch =
        /^\s*(\([^()\n]{1,42}\)|(?:(?:\d+[.,]?\d*\s*)?(?:\\(?:pi|theta|alpha|beta|gamma|omega|Delta|sqrt(?:\{[^}]+\}))|√\{[^}]+\}|√[0-9a-zA-Z]|π|[A-Za-z](?:_[A-Za-z0-9]+|\^\{?[0-9a-zA-Z]+\}?)?|\d+(?:\{,\}|[.,])\d+|\d+))+)/.exec(
          afterSlash
        );

      if (numMatch && denMatch) {
        const rawNum = numMatch[1].trim();
        const rawDen = denMatch[1].trim();
        if (
          rawNum &&
          rawDen &&
          !UNIT_WORDS_SET.has(rawNum.toLowerCase()) &&
          !UNIT_WORDS_SET.has(rawDen.toLowerCase())
        ) {
          const cleanNum = stripOuterParensIfSimple(toLatexFractionAtom(rawNum));
          const cleanDen = stripOuterParensIfSimple(toLatexFractionAtom(rawDen));
          out = out.slice(0, out.length - numMatch[0].length);
          out += `\\dfrac{${cleanNum}}{${cleanDen}}`;
          idx += 1 + denMatch[0].length;
          continue;
        }
      }
    }

    out += ch;
    idx += 1;
  }

  return out;
}

export function formatStackedFractionsOffline(input: string): string {
  if (!input || (!input.includes("/") && !input.includes("\\frac") && !input.includes("\\tfrac"))) {
    return input;
  }

  // Split out code fences, inline code, display/inline math, and <mark> tags cleanly
  const segments = input.split(
    /(```[\s\S]*?```|`[^`\n]+`|\$\$[\s\S]*?\$\$|\$[^$\n]+\$|<\/?mark\b[^>]*>)/g
  );

  return segments
    .map((seg, idx) => {
      if (idx % 2 === 1) {
        if (seg.startsWith("$$") && seg.endsWith("$$") && seg.length > 4) {
          const inner = seg.slice(2, -2);
          return `$$${convertMathBodyFractions(inner)}$$`;
        }
        if (seg.startsWith("$") && seg.endsWith("$") && seg.length > 2) {
          const inner = seg.slice(1, -1);
          return `$${convertMathBodyFractions(inner)}$`;
        }
        return seg;
      }

      // Protect markdown links [label](url), bare URLs, HTML tags, paths, and dates before replacing math fractions
      const placeholders: string[] = [];
      const hold = (token: string) => {
        const key = `@@EDULIA_FRAC_HOLD_${placeholders.length}@@`;
        placeholders.push(token);
        return key;
      };

      let safe = seg
        // Markdown links & images
        .replace(/!?\[[^\]\n]*\]\([^)\n]+\)/g, hold)
        // URLs
        .replace(/https?:\/\/[^\s<>)\]]+/gi, hold)
        // Slash file / API paths with 2+ slashes like /api/tts or src/components/Foo.tsx
        .replace(/(?<![\w])(?:\/[A-Za-z0-9._-]+){2,}|[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+\/[A-Za-z0-9._/-]*/g, hold)
        // Full dates DD/MM/YYYY or YYYY/MM/DD
        .replace(/\b\d{1,4}\/\d{1,2}\/\d{1,4}\b/g, hold)
        // Date prepositions + DD/MM ("le 12/05", "du 5/12", "03/04")
        .replace(/\b(?:le|du|au)\s+\d{1,2}\/\d{1,2}\b/gi, hold)
        .replace(/\b0\d\/\d{1,2}\b|\b\d{1,2}\/0\d\b/g, hold)
        // Common everyday ratios
        .replace(/\b(?:24\/7|7\/7|24\/24|100\/100|16\/9)\b/g, hold)
        // Physical / chemical / data unit ratios (mol/L, m/s, km/h, etc.)
        .replace(
          /\b(?:km\/h|m\/s[²2]?|cm\/s|mm\/s|mol\/[Ll]|mmol\/[Ll]|[µu]mol\/[Ll]|g\/[Ll]|mg\/[Ll]|kg\/[Ll]|[µu]g\/[Ll]|g\/mol|kg\/mol|kJ\/mol|J\/mol|J\/kg|J\/g|N\/m|N\/kg|W\/m[²2]?|V\/m|A\/m|rad\/s|tr\/min|L\/min|mL\/min|kg\/m[³3]|g\/cm[³3]|mg\/mL|g\/mL|mEq\/L|UI\/L|octet\/s|Mo\/s|Go\/s|bit\/s)\b/gi,
          hold
        );

      // 1. Trig & radical fractions in prose (e.g. 2π/3, π/6, -√3/2, √2/2, π/√2, cos θ/sin θ)
      const trigAtom = String.raw`(?:\d*\s*π|√\([^()\n]+\)|√[0-9a-zA-Z]+|[A-Za-z]?[π]|θ|α|β)`;
      const proseTrigFracRe = new RegExp(
        String.raw`(^|[\s(=+\-×*,:;(\[])([−-]?)\s*(${trigAtom}|\d+)\s*\/\s*(${trigAtom}|\d+)(?=$|[\s.,;:!?)\]=+\-×*])`,
        "g"
      );
      safe = safe.replace(
        proseTrigFracRe,
        (full, lead: string, sign: string, num: string, den: string) => {
          if (!/[π√θαβ]/.test(num) && !/[π√θαβ]/.test(den)) return full;
          if (SKIP_UNIT_SLASH_RE.test(`${num}/${den}`)) return full;
          const lNum = toLatexFractionAtom(num);
          const lDen = toLatexFractionAtom(den);
          const signPrefix = sign ? "-" : "";
          return `${lead}$${signPrefix}\\dfrac{${lNum}}{${lDen}}$`;
        }
      );

      // 2. Clean numeric rational fractions in prose (e.g. 1/2, 3/4, 5/6, -1/2)
      safe = safe.replace(
        /(^|[\s(=+\-×*,:;(\[])([−-]?)(\d{1,3})\s*\/\s*(\d{1,3})(?=$|[\s.,;:!?)\]=+\-×*])/g,
        (full, lead: string, sign: string, num: string, den: string) => {
          if (num.startsWith("0") && num.length > 1) return full;
          if (den.startsWith("0")) return full;
          const nVal = Number(num);
          const dVal = Number(den);
          if (!Number.isFinite(nVal) || !Number.isFinite(dVal) || dVal <= 1) return full;
          const signPrefix = sign ? "-" : "";
          return `${lead}$${signPrefix}\\dfrac{${num}}{${den}}$`;
        }
      );

      // Restore held tokens
      return safe.replace(/@@EDULIA_FRAC_HOLD_(\d+)@@/g, (_m, iStr: string) => {
        const index = Number(iStr);
        return placeholders[index] ?? "";
      });
    })
    .join("");
}

/**
 * Normalizes a scanned/OCR/AI Markdown document offline so it renders cleanly
 * with valid balanced formatting and zero leaked stray tags or broken markers.
 */
export function formatMarkdownDocumentOffline(raw: string): string {
  if (!raw) return "";
  let out = raw.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  // Normalize HTML comments other than PAGE_BREAK
  out = out.replace(/<!--(?!\s*PAGE_BREAK\s*-->)[\s\S]*?-->/gi, "");

  // Convert <br> tags to real newlines
  out = out.replace(/<br\s*\/?>/gi, "\n");

  // Repair \boxed{$...$}, \text{<mark ...>} and bare LaTeX equations before segment splitting
  out = out
    .split(/(```[\s\S]*?```|`[^`\n]+`)/g)
    .map((seg, idx) => (idx % 2 === 1 ? seg : repairInlineLatexAndMarksOffline(seg)))
    .join("");

  // Keep valid matched <mark ...>...</mark> tags for rich visual rendering,
  // but repair/strip any unmatched opening or closing <mark> / <span> / <u> tags.
  const segments = out.split(/(```[\s\S]*?```|`[^`\n]+`|\$\$[\s\S]*?\$\$|\$[^$\n]+\$)/g);
  out = segments
    .map((seg, idx) => {
      if (idx % 2 === 1) {
        if (seg.startsWith("$")) {
          const stripDelims = (s: string) =>
            s.replace(/\$\$/g, "").replace(/\$/g, "").replace(/\\\[|\\\]|\\\(|\\\)/g, "").trim();
          return seg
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
            .replace(/<\/?(?:mark|span|u|b|i|em|strong|code)\b[^>]*>/gi, "");
        }
        return seg;
      }

      let clean = seg;

      // Replace <mark type="..." ...> inner </mark> with clean styled text only if valid;
      // normalize weird attribute syntax like type='...' or extra whitespace
      clean = clean.replace(/<mark\b([^>]*)>/gi, (_full, attrs: string) => {
        const typeMatch = /\b(?:type|data-mark)\s*=\s*(?:"([^"]*)"|'([^']*)'|([a-z]+))/i.exec(attrs);
        const roleMatch = /\b(?:data-role|role)\s*=\s*(?:"([^"]*)"|'([^']*)'|([a-zA-Z]+))/i.exec(attrs);
        const colorMatch = /\b(?:color|data-color)\s*=\s*(?:"(#[0-9a-fA-F]{6})"|'(#[0-9a-fA-F]{6})')/i.exec(attrs);
        const mType = (typeMatch?.[1] ?? typeMatch?.[2] ?? typeMatch?.[3] ?? "").toLowerCase();
        const mRole = roleMatch?.[1] ?? roleMatch?.[2] ?? roleMatch?.[3] ?? "";
        const mColor = colorMatch?.[1] ?? colorMatch?.[2] ?? "";
        const parts: string[] = [];
        if (["highlight", "underline", "circle", "box", "strike"].includes(mType)) {
          parts.push(`type="${mType}"`);
        }
        if (["definitions", "steps", "criticalTerms", "conclusions", "mistakes"].includes(mRole)) {
          parts.push(`data-role="${mRole}"`);
        }
        if (mColor) {
          parts.push(`color="${mColor}"`);
        }
        return parts.length > 0 ? `<mark ${parts.join(" ")}>` : "<mark>";
      });

      // Verify <mark> tags are balanced; if unbalanced, unwrap all stray tags safely
      const openMarks = (clean.match(/<mark(?:\s+[^>]*)?>/gi) || []).length;
      const closeMarks = (clean.match(/<\/mark>/gi) || []).length;
      if (openMarks !== closeMarks) {
        clean = clean.replace(/<\/?mark(?:\s+[^>]*)?>/gi, "");
      }

      // Drop any trailing truncated tag fragments
      clean = clean.replace(/<\/?(?:mark|span|div|strong|em|u)\b[^>]*$/gi, "");

      // Normalize non-standard bullets (•, ▪, ▸, ◦) at line start into Markdown `- `
      clean = clean.replace(/^([ \t]*)[•▪▸◦‣]\s+/gm, "$1- ");

      // Normalize heading spacing (`##Titre` -> `## Titre`)
      clean = clean.replace(/^(#{1,6})([^\s#])/gm, "$1 $2");

      // Fix accidental duplicate asterisks or unclosed standalone ** at line ends
      clean = clean.replace(/\*{4,}/g, "**");
      clean = clean.replace(/^[ \t]*\*\*[ \t]*$/gm, "");

      return decodeHtmlEntitiesOffline(clean);
    })
    .join("");

  // Collapse excessive blank lines while preserving section breaks
  out = out.replace(/\n{4,}/g, "\n\n\n");
  return out.trim();
}

/**
 * Converts Markdown (including any <mark>, <u>, <span>, LaTeX delimiters, and code fences)
 * into clean human-readable formatted plain text with zero raw tags or Markdown syntax.
 * Ideal for scan previews, PDF text output, DOCX runs, and TXT exports.
 */
export function formatPlainTextOffline(raw: string): string {
  if (!raw) return "";
  let out = raw.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  // Unwrap fenced code blocks cleanly (preserve contents without ``` fences)
  out = out.replace(/```[^\n]*\n?([\s\S]*?)```/g, (_m, body: string) => body.trim());

  // Strip HTML / <mark> / <u> / <span> tags completely while keeping text
  out = stripMarkupTagsOffline(out);

  // Unwrap LaTeX math delimiters cleanly without destroying formulas
  out = out.replace(/\$\$([\s\S]*?)\$\$/g, (_m, inner: string) => inner.trim());
  out = out.replace(/\$([^$\n]+)\$/g, "$1");
  out = out.replace(/\\\[([\s\S]*?)\\\]/g, (_m, inner: string) => inner.trim());
  out = out.replace(/\\\(([\s\S]*?)\\\)/g, "$1");

  // Strip inline markdown links [label](url) -> label
  out = out.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");

  // Line-by-line structural cleanup
  const formattedLines = out.split("\n").map((line) => {
    const trimmed = line.trimEnd();
    if (!trimmed.trim()) return "";

    // Preserve explicit page breaks
    if (/^\f$/.test(trimmed.trim()) || /^<!--\s*PAGE_BREAK\s*-->$/i.test(trimmed.trim())) {
      return trimmed.trim();
    }

    // Headings: remove leading # symbols cleanly
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+?)\s*#*$/);
    if (headingMatch) {
      return cleanInlineMarkdownMarkers(headingMatch[2]);
    }

    // Blockquotes: remove leading >
    const quoteMatch = trimmed.match(/^>\s*(.+)$/);
    if (quoteMatch) {
      return `  ${cleanInlineMarkdownMarkers(quoteMatch[1])}`;
    }

    // Bullets: normalize to typographic bullet
    const bulletMatch = trimmed.match(/^([ \t]*)[-*+•▪▸◦]\s+(.+)$/);
    if (bulletMatch) {
      const indent = bulletMatch[1].length >= 2 ? "  • " : "• ";
      return `${indent}${cleanInlineMarkdownMarkers(bulletMatch[2])}`;
    }

    // Horizontal rules
    if (/^[-*_]{3,}$/.test(trimmed.trim())) {
      return "────────────────────────────────";
    }

    return cleanInlineMarkdownMarkers(trimmed);
  });

  return formattedLines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function cleanInlineMarkdownMarkers(text: string): string {
  let s = text;
  // Bold/italic combinations
  s = s.replace(/\*\*\*([^*]+)\*\*\*/g, "$1");
  s = s.replace(/___([^_]+)___/g, "$1");
  s = s.replace(/\*\*([^*]+)\*\*/g, "$1");
  s = s.replace(/__([^_]+)__/g, "$1");
  s = s.replace(/(^|\s)\*([^*\n]+)\*(?=\s|$|[.,;:!?)\]])/g, "$1$2");
  s = s.replace(/(^|\s)_([^_\n]+)_(?=\s|$|[.,;:!?)\]])/g, "$1$2");
  s = s.replace(/~~([^~]+)~~/g, "$1");
  s = s.replace(/`([^`]+)`/g, "$1");
  // Clean stray double asterisks / backticks left unclosed
  s = s.replace(/\*\*/g, "").replace(/`/g, "");
  return s;
}
