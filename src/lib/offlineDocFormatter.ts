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

  // Keep valid matched <mark ...>...</mark> tags for rich visual rendering,
  // but repair/strip any unmatched opening or closing <mark> / <span> / <u> tags.
  const segments = out.split(/(```[\s\S]*?```|`[^`\n]+`|\$\$[\s\S]*?\$\$|\$[^$\n]+\$)/g);
  out = segments
    .map((seg, idx) => {
      if (idx % 2 === 1) return seg;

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
