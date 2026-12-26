"use client";

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";
import {
  cleanKatexInput,
  renderSafeKatexHtml,
} from "../../lib/scienceLibraries";
import { type MarkType } from "./kokonut-marker-text";
import { type ToolbarActionId } from "./toolbar";

export interface ActiveEditorFormattingState {
  activeFormats: Set<string>;
  align: "left" | "center" | "right";
}

export interface RichMathSheetEditorHandle {
  applyFormat: (action: ToolbarActionId) => void;
  insertLink: (label: string, url: string) => void;
  applyColor: (hex: string) => void;
  applyHighlight: (hex: string) => void;
  applyMarker: (type: MarkType, hex: string) => void;
  clearMarker: () => void;
  insertOrUpdateMath: (
    latex: string,
    displayMode: boolean,
    editingNodeId?: string | null
  ) => void;
  appendMarkdown: (markdown: string) => void;
  focus: () => void;
}

interface RichMathSheetEditorProps {
  value: string;
  onChange: (nextMarkdown: string) => void;
  onActiveFormattingChange?: (state: ActiveEditorFormattingState) => void;
  onEditMathNode?: (nodeInfo: {
    id: string;
    latex: string;
    displayMode: boolean;
  }) => void;
  placeholder?: string;
  accentHex?: string;
  className?: string;
}

let mathNodeCounter = 0;
function nextMathNodeId(): string {
  mathNodeCounter += 1;
  return `xelup-math-${Date.now()}-${mathNodeCounter}`;
}

function escapeHtmlAttr(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeHtmlText(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function rgbToHex(color: string): string {
  const clean = color.trim();
  if (/^#[0-9a-fA-F]{6}$/i.test(clean)) return clean.toLowerCase();
  const shortMatch = clean.match(/^#([0-9a-fA-F]{3})$/i);
  if (shortMatch) {
    return `#${shortMatch[1]
      .split("")
      .map((c) => c + c)
      .join("")
      .toLowerCase()}`;
  }
  const m = clean.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (!m) return "";
  const toHex = (n: string) =>
    Math.max(0, Math.min(255, Number(n)))
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(m[1])}${toHex(m[2])}${toHex(m[3])}`;
}

function renderMathNodeHtml(
  latex: string,
  displayMode: boolean,
  id: string = nextMathNodeId()
): string {
  const trimmed = cleanKatexInput(latex);
  let rendered = "";
  try {
    rendered = renderSafeKatexHtml(trimmed || "\\square", displayMode);
  } catch {
    rendered = `<span>${escapeHtmlText(trimmed)}</span>`;
  }

  const encoded = encodeURIComponent(trimmed);
  if (displayMode) {
    return `<div class="xelup-math-node xelup-math-block" contenteditable="false" data-math-id="${escapeHtmlAttr(
      id
    )}" data-display="block" data-latex="${escapeHtmlAttr(
      encoded
    )}" title="Cliquer pour modifier cette formule">${rendered}</div>`;
  }
  return `<span class="xelup-math-node xelup-math-inline" contenteditable="false" data-math-id="${escapeHtmlAttr(
    id
  )}" data-display="inline" data-latex="${escapeHtmlAttr(
    encoded
  )}" title="Cliquer pour modifier cette formule">${rendered}</span>`;
}

function applyInlineMarkStyling(el: HTMLElement, type: MarkType, hex: string) {
  el.setAttribute("data-mark", type);
  el.setAttribute("data-color", hex);
  el.style.backgroundColor = "transparent";
  el.style.color = "inherit";
  el.style.textDecorationLine = "none";
  el.style.border = "none";
  el.style.borderRadius = "";
  el.style.padding = "";

  if (type === "highlight") {
    el.style.backgroundColor = hex;
    el.style.color = "#12141a";
    el.style.borderRadius = "4px";
    el.style.padding = "0 3px";
  } else if (type === "underline") {
    el.style.textDecorationLine = "underline";
    el.style.textDecorationColor = hex;
    el.style.textDecorationThickness = "2.5px";
    el.style.textUnderlineOffset = "3px";
  } else if (type === "circle") {
    el.style.border = `2px solid ${hex}`;
    el.style.borderRadius = "9999px";
    el.style.padding = "0 2.5px";
  } else if (type === "box") {
    el.style.border = `2px solid ${hex}`;
    el.style.borderRadius = "4px";
    el.style.padding = "0 2px";
  } else if (type === "strike") {
    el.style.textDecorationLine = "line-through";
    el.style.textDecorationColor = hex;
    el.style.textDecorationThickness = "2.5px";
  }
}

function buildInlineMarkCss(type: MarkType, hex: string): string {
  if (type === "underline") {
    return `background:transparent;color:inherit;text-decoration:underline;text-decoration-color:${hex};text-decoration-thickness:2.5px;text-underline-offset:3px`;
  }
  if (type === "circle") {
    return `background:transparent;color:inherit;border:2px solid ${hex};border-radius:9999px;padding:0 2.5px`;
  }
  if (type === "box") {
    return `background:transparent;color:inherit;border:2px solid ${hex};border-radius:4px;padding:0 2px`;
  }
  if (type === "strike") {
    return `background:transparent;color:inherit;text-decoration:line-through;text-decoration-color:${hex};text-decoration-thickness:2.5px`;
  }
  return `background-color:${hex};color:#12141a;border-radius:4px;padding:0 3px`;
}

function renderInlineMarkdownToHtml(raw: string): string {
  const tokens: Array<{ key: string; html: string }> = [];
  let tokenIdx = 0;
  const stash = (html: string) => {
    const key = `@@XELUP_TOK_${tokenIdx++}@@`;
    tokens.push({ key, html });
    return key;
  };

  let working = raw;

  // Inline LaTeX $...$ (non-escaped)
  working = working.replace(/\$([^$\n]+?)\$/g, (_m, inner: string) =>
    stash(renderMathNodeHtml(inner, false))
  );

  // Bare \ce{...} / \pu{...}
  working = working.replace(
    /\\(?:ce|pu)\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}/g,
    (match) => stash(renderMathNodeHtml(match, false))
  );

  // Safe inline formatting tags produced by our toolbar (including all 5 kokonut-marker-text styles)
  working = working.replace(
    /<mark(?:\s+([^>]*))?>([\s\S]*?)<\/mark>/gi,
    (_m, attrs = "", inner: string) => {
      const typeMatch = attrs.match(
        /(?:data-)?type=["']?(highlight|underline|circle|box|strike)["']?|(?:data-mark)=["']?(highlight|underline|circle|box|strike)["']?/i
      );
      const colorMatch = attrs.match(
        /(?:data-)?color=["']?(#[0-9a-fA-F]{3,8}|[a-zA-Z]+)["']?/i
      );
      const rawType = (
        typeMatch?.[1] ||
        typeMatch?.[2] ||
        "highlight"
      ).toLowerCase() as MarkType;
      const hex = colorMatch?.[1] || "#fef08a";
      return stash(
        `<mark data-mark="${rawType}" data-color="${escapeHtmlAttr(
          hex
        )}" style="${buildInlineMarkCss(rawType, hex)}">${renderInlineMarkdownToHtml(
          inner
        )}</mark>`
      );
    }
  );
  working = working.replace(
    /<span\s+style=["']color:\s*(#[0-9a-fA-F]{6});?["']\s*>([\s\S]*?)<\/span>/gi,
    (_m, hex: string, inner: string) =>
      stash(
        `<span style="color:${hex}">${renderInlineMarkdownToHtml(inner)}</span>`
      )
  );
  working = working.replace(
    /<u>([\s\S]*?)<\/u>/gi,
    (_m, inner: string) => stash(`<u>${renderInlineMarkdownToHtml(inner)}</u>`)
  );

  // Links [label](url)
  working = working.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    (_m, label: string, url: string) =>
      stash(
        `<a href="${escapeHtmlAttr(
          url
        )}" target="_blank" rel="noopener noreferrer">${escapeHtmlText(label)}</a>`
      )
  );

  // Inline code `code`
  working = working.replace(
    /`([^`\n]+)`/g,
    (_m, code: string) => stash(`<code>${escapeHtmlText(code)}</code>`)
  );

  working = escapeHtmlText(working);

  working = working.replace(/\*\*([\s\S]+?)\*\*/g, "<strong>$1</strong>");
  working = working.replace(/~~([\s\S]+?)~~/g, "<s>$1</s>");
  working = working.replace(/(^|[^*])\*([^*\n]+?)\*/g, "$1<em>$2</em>");

  for (let pass = 0; pass < 3; pass++) {
    let replacedAny = false;
    for (const tok of tokens) {
      if (working.includes(tok.key)) {
        working = working.split(tok.key).join(tok.html);
        replacedAny = true;
      }
    }
    if (!replacedAny) break;
  }

  return working;
}

export function markdownLatexToEditorHtml(markdown: string): string {
  const normalized = markdown.replace(/\r\n/g, "\n").trim();
  if (!normalized) return "<p><br></p>";

  const blockMathTokens: Array<{ key: string; html: string }> = [];
  let working = normalized.replace(
    /\\\[([\s\S]*?)\\\]/g,
    (_m, inner: string) => `\n\n$$\n${inner.trim()}\n$$\n\n`
  );
  working = working.replace(/\$\$([\s\S]+?)\$\$/g, (_m, inner: string) => {
    const key = `@@XELUP_DMATH_${blockMathTokens.length}@@`;
    blockMathTokens.push({
      key,
      html: renderMathNodeHtml(inner.trim(), true),
    });
    return `\n\n${key}\n\n`;
  });

  const alignedTokens: Array<{
    key: string;
    align: string;
    body: string;
  }> = [];
  working = working.replace(
    /<div\s+style=["']text-align:\s*(left|center|right);?["']\s*>([\s\S]*?)<\/div>/gi,
    (_m, align: string, inner: string) => {
      const key = `@@XELUP_ALIGN_${alignedTokens.length}@@`;
      alignedTokens.push({ key, align: align.toLowerCase(), body: inner.trim() });
      return `\n\n${key}\n\n`;
    }
  );

  const lines = working.split("\n");
  const htmlBlocks: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const trimmed = lines[i].trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    const dmath = blockMathTokens.find((t) => trimmed === t.key);
    if (dmath) {
      htmlBlocks.push(dmath.html);
      i += 1;
      continue;
    }

    const alignTok = alignedTokens.find((t) => trimmed === t.key);
    if (alignTok) {
      htmlBlocks.push(
        `<p style="text-align:${alignTok.align}">${renderInlineMarkdownToHtml(
          alignTok.body
        )}</p>`
      );
      i += 1;
      continue;
    }

    const h3 = trimmed.match(/^###\s+(.+)$/);
    if (h3) {
      htmlBlocks.push(`<h3>${renderInlineMarkdownToHtml(h3[1])}</h3>`);
      i += 1;
      continue;
    }
    const h2 = trimmed.match(/^##\s+(.+)$/);
    if (h2) {
      htmlBlocks.push(`<h2>${renderInlineMarkdownToHtml(h2[1])}</h2>`);
      i += 1;
      continue;
    }
    const h1 = trimmed.match(/^#\s+(.+)$/);
    if (h1) {
      htmlBlocks.push(`<h1>${renderInlineMarkdownToHtml(h1[1])}</h1>`);
      i += 1;
      continue;
    }

    if (trimmed.startsWith(">")) {
      const qLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i += 1;
      }
      htmlBlocks.push(
        `<blockquote>${qLines
          .map((l) => renderInlineMarkdownToHtml(l))
          .join("<br>")}</blockquote>`
      );
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(
          `<li>${renderInlineMarkdownToHtml(
            lines[i].trim().replace(/^[-*]\s+/, "")
          )}</li>`
        );
        i += 1;
      }
      htmlBlocks.push(`<ul>${items.join("")}</ul>`);
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(
          `<li>${renderInlineMarkdownToHtml(
            lines[i].trim().replace(/^\d+\.\s+/, "")
          )}</li>`
        );
        i += 1;
      }
      htmlBlocks.push(`<ol>${items.join("")}</ol>`);
      continue;
    }

    const pLines: string[] = [];
    while (i < lines.length) {
      const t = lines[i].trim();
      if (
        !t ||
        blockMathTokens.some((tok) => t === tok.key) ||
        alignedTokens.some((tok) => t === tok.key) ||
        /^#{1,3}\s+/.test(t) ||
        t.startsWith(">") ||
        /^[-*]\s+/.test(t) ||
        /^\d+\.\s+/.test(t)
      ) {
        break;
      }
      pLines.push(lines[i]);
      i += 1;
    }
    htmlBlocks.push(
      `<p>${pLines.map((l) => renderInlineMarkdownToHtml(l)).join("<br>")}</p>`
    );
  }

  let out = htmlBlocks.join("");
  for (const tok of blockMathTokens) {
    out = out.split(tok.key).join(tok.html);
  }
  return out || "<p><br></p>";
}

function serializeInlineChildren(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return (node.textContent ?? "").replace(/\u00a0/g, " ");
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return "";
  const el = node as HTMLElement;

  const rawLatexAttr = el.getAttribute("data-latex");
  if (rawLatexAttr !== null) {
    let latex = rawLatexAttr;
    try {
      latex = decodeURIComponent(rawLatexAttr);
    } catch {
      // keep raw
    }
    const isBlock = el.getAttribute("data-display") === "block";
    return isBlock ? `\n\n$$\n${latex.trim()}\n$$\n\n` : `$${latex.trim()}$`;
  }

  const tag = el.tagName.toLowerCase();
  if (tag === "br") return "\n";

  const inner = Array.from(el.childNodes).map(serializeInlineChildren).join("");

  if (tag === "strong" || tag === "b") {
    return inner ? `**${inner}**` : "";
  }
  if (tag === "em" || tag === "i") {
    return inner ? `*${inner}*` : "";
  }
  if (tag === "u") {
    return inner ? `<u>${inner}</u>` : "";
  }
  if (tag === "s" || tag === "strike" || tag === "del") {
    return inner ? `~~${inner}~~` : "";
  }
  if (tag === "code") {
    return inner ? `\`${inner}\`` : "";
  }
  if (tag === "a") {
    const href = el.getAttribute("href") || "https://";
    return `[${inner || href}](${href})`;
  }
  if (tag === "mark") {
    const markType = (el.getAttribute("data-mark") ||
      el.getAttribute("type") ||
      "highlight") as MarkType;
    const hex =
      el.getAttribute("data-color") ||
      el.getAttribute("color") ||
      rgbToHex(el.style.backgroundColor || "") ||
      "#fef08a";
    if (!inner) return "";
    if (markType !== "highlight" || el.hasAttribute("data-mark")) {
      return `<mark type="${markType}" color="${hex}">${inner}</mark>`;
    }
    return `<mark data-color="${hex}">${inner}</mark>`;
  }
  if (tag === "span") {
    let result = inner;
    if (!result) return "";
    const textDec = el.style.textDecorationLine || el.style.textDecoration || "";
    if (textDec.includes("line-through")) {
      result = `~~${result}~~`;
    }
    if (textDec.includes("underline")) {
      result = `<u>${result}</u>`;
    }
    if (el.style.fontWeight === "bold" || Number(el.style.fontWeight) >= 600) {
      result = `**${result}**`;
    }
    if (el.style.fontStyle === "italic") {
      result = `*${result}*`;
    }
    if (el.style.backgroundColor && el.style.backgroundColor !== "transparent") {
      const bgHex = rgbToHex(el.style.backgroundColor);
      if (bgHex) {
        result = `<mark data-color="${bgHex}">${result}</mark>`;
      }
    }
    if (el.style.color) {
      const colHex = rgbToHex(el.style.color);
      if (colHex && colHex !== "#12141a") {
        result = `<span style="color:${colHex}">${result}</span>`;
      }
    }
    return result;
  }
  if (tag === "font") {
    const col = el.getAttribute("color");
    const hex = col ? rgbToHex(col) : "";
    return hex && hex !== "#12141a" && inner
      ? `<span style="color:${hex}">${inner}</span>`
      : inner;
  }

  return inner;
}

export function editorElementToMarkdownLatex(root: HTMLElement): string {
  const blocks: string[] = [];

  const pushCleanBlock = (text: string) => {
    const cleaned = text.replace(/\n{3,}/g, "\n\n").trim();
    if (cleaned) blocks.push(cleaned);
  };

  for (const child of Array.from(root.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      const txt = (child.textContent ?? "").replace(/\u00a0/g, " ").trim();
      if (txt) blocks.push(txt);
      continue;
    }
    if (child.nodeType !== Node.ELEMENT_NODE) continue;

    const el = child as HTMLElement;
    const rawLatexAttr = el.getAttribute("data-latex");
    if (rawLatexAttr !== null) {
      let latex = rawLatexAttr;
      try {
        latex = decodeURIComponent(rawLatexAttr);
      } catch {
        // keep raw
      }
      const isBlock = el.getAttribute("data-display") === "block";
      pushCleanBlock(isBlock ? `$$\n${latex.trim()}\n$$` : `$${latex.trim()}$`);
      continue;
    }

    const tag = el.tagName.toLowerCase();
    if (tag === "h1") {
      pushCleanBlock(`# ${serializeInlineChildren(el).trim()}`);
      continue;
    }
    if (tag === "h2") {
      pushCleanBlock(`## ${serializeInlineChildren(el).trim()}`);
      continue;
    }
    if (tag === "h3" || tag === "h4") {
      pushCleanBlock(`### ${serializeInlineChildren(el).trim()}`);
      continue;
    }
    if (tag === "blockquote") {
      const inner = serializeInlineChildren(el).trim();
      if (inner) {
        pushCleanBlock(
          inner
            .split("\n")
            .map((l) => `> ${l}`)
            .join("\n")
        );
      }
      continue;
    }
    if (tag === "ul") {
      const items = Array.from(el.querySelectorAll(":scope > li"))
        .map((li) => `- ${serializeInlineChildren(li).trim()}`)
        .filter((line) => line !== "-");
      if (items.length > 0) pushCleanBlock(items.join("\n"));
      continue;
    }
    if (tag === "ol") {
      const items = Array.from(el.querySelectorAll(":scope > li"))
        .map((li, idx) => `${idx + 1}. ${serializeInlineChildren(li).trim()}`)
        .filter((line) => !/^\d+\.\s*$/.test(line));
      if (items.length > 0) pushCleanBlock(items.join("\n"));
      continue;
    }

    const align = el.style.textAlign;
    const inner = serializeInlineChildren(el)
      .replace(/\n+$/, "")
      .trim();
    if (!inner) continue;

    if (align === "center" || align === "right") {
      pushCleanBlock(
        `<div style="text-align:${align}">\n\n${inner}\n\n</div>`
      );
    } else {
      pushCleanBlock(inner);
    }
  }

  return blocks.join("\n\n").replace(/\n{3,}/g, "\n\n").trim();
}

function createMathDomElement(
  latex: string,
  displayMode: boolean,
  id: string = nextMathNodeId()
): HTMLElement {
  const wrapper = document.createElement("div");
  wrapper.innerHTML = renderMathNodeHtml(latex, displayMode, id);
  return wrapper.firstElementChild as HTMLElement;
}

export const RichMathSheetEditor = forwardRef<
  RichMathSheetEditorHandle,
  RichMathSheetEditorProps
>(function RichMathSheetEditor(
  {
    value,
    onChange,
    onActiveFormattingChange,
    onEditMathNode,
    placeholder = "Rédigez librement votre fiche ici…",
    accentHex = "#ff8a4c",
    className = "",
  },
  ref
) {
  const rootRef = useRef<HTMLDivElement>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const lastSerializedRef = useRef<string | null>(null);
  const isEditingLocallyRef = useRef(false);

  const syncFromExternalValue = useCallback((markdown: string) => {
    const root = rootRef.current;
    if (!root) return;
    root.innerHTML = markdownLatexToEditorHtml(markdown);
    lastSerializedRef.current = markdown;
  }, []);

  useEffect(() => {
    try {
      document.execCommand("defaultParagraphSeparator", false, "p");
    } catch {
      // ignore unsupported command
    }
  }, []);

  useEffect(() => {
    if (isEditingLocallyRef.current) {
      isEditingLocallyRef.current = false;
      return;
    }
    if (lastSerializedRef.current === null || value !== lastSerializedRef.current) {
      syncFromExternalValue(value);
    }
  }, [value, syncFromExternalValue]);

  const emitChange = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;
    const md = editorElementToMarkdownLatex(root);
    lastSerializedRef.current = md;
    isEditingLocallyRef.current = true;
    onChange(md);
  }, [onChange]);

  const saveCurrentSelection = useCallback(() => {
    const root = rootRef.current;
    const sel = window.getSelection();
    if (!root || !sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (root.contains(range.commonAncestorContainer)) {
      savedRangeRef.current = range.cloneRange();
    }
  }, []);

  const restoreSavedSelection = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;
    root.focus({ preventScroll: true });
    const sel = window.getSelection();
    if (!sel) return;
    if (
      savedRangeRef.current &&
      root.contains(savedRangeRef.current.commonAncestorContainer)
    ) {
      try {
        sel.removeAllRanges();
        sel.addRange(savedRangeRef.current);
        return;
      } catch {
        // fallback below
      }
    }
    if (sel.rangeCount === 0 || !root.contains(sel.anchorNode)) {
      const range = document.createRange();
      range.selectNodeContents(root);
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
    }
  }, []);

  const inspectActiveFormatting = useCallback(() => {
    const root = rootRef.current;
    if (!root || !onActiveFormattingChange) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !root.contains(sel.anchorNode)) return;

    const activeFormats = new Set<string>();
    try {
      if (document.queryCommandState("bold")) activeFormats.add("bold");
      if (document.queryCommandState("italic")) activeFormats.add("italic");
      if (document.queryCommandState("underline")) activeFormats.add("underline");
      if (document.queryCommandState("strikeThrough")) {
        activeFormats.add("strikethrough");
      }
      if (document.queryCommandState("insertUnorderedList")) {
        activeFormats.add("bulletList");
      }
      if (document.queryCommandState("insertOrderedList")) {
        activeFormats.add("orderedList");
      }
    } catch {
      // ignore unsupported queryCommandState
    }

    let node: Node | null = sel.anchorNode;
    let align: "left" | "center" | "right" = "left";
    while (node && node !== root) {
      if (node.nodeType === Node.ELEMENT_NODE) {
        const el = node as HTMLElement;
        const tag = el.tagName.toLowerCase();
        if (tag === "h1") activeFormats.add("h1");
        if (tag === "h2" || tag === "h3") activeFormats.add("heading");
        if (tag === "blockquote") activeFormats.add("quote");
        if (tag === "ul") activeFormats.add("bulletList");
        if (tag === "ol") activeFormats.add("orderedList");
        if (tag === "u") activeFormats.add("underline");
        if (tag === "s" || tag === "strike" || tag === "del") {
          activeFormats.add("strikethrough");
        }
        if (
          el.style.textAlign === "center" ||
          el.style.textAlign === "right" ||
          el.style.textAlign === "left"
        ) {
          align = el.style.textAlign;
        }
      }
      node = node.parentNode;
    }

    onActiveFormattingChange({ activeFormats, align });
  }, [onActiveFormattingChange]);

  useEffect(() => {
    const handleSelChange = () => {
      saveCurrentSelection();
      inspectActiveFormatting();
    };
    document.addEventListener("selectionchange", handleSelChange);
    return () => document.removeEventListener("selectionchange", handleSelChange);
  }, [saveCurrentSelection, inspectActiveFormatting]);

  const getClosestBlock = (node: Node | null): HTMLElement | null => {
    const root = rootRef.current;
    if (!root) return null;
    let cur: Node | null = node;
    while (cur && cur !== root) {
      if (cur.nodeType === Node.ELEMENT_NODE) {
        const tag = (cur as HTMLElement).tagName.toLowerCase();
        if (
          tag === "p" ||
          tag === "div" ||
          tag === "h1" ||
          tag === "h2" ||
          tag === "h3" ||
          tag === "blockquote" ||
          tag === "li"
        ) {
          return cur as HTMLElement;
        }
      }
      cur = cur.parentNode;
    }
    return null;
  };

  // Auto-convert inline $...$ typed by the user into live KaTeX visual math node
  const tryConvertTypedInlineMath = useCallback((): boolean => {
    const root = rootRef.current;
    const sel = window.getSelection();
    if (!root || !sel || sel.rangeCount === 0 || !sel.isCollapsed) return false;
    const anchor = sel.anchorNode;
    if (!anchor || anchor.nodeType !== Node.TEXT_NODE) return false;
    if ((anchor.parentElement)?.closest("[data-math-id]")) return false;

    const text = anchor.textContent ?? "";
    const caret = sel.anchorOffset;
    const beforeCaret = text.slice(0, caret);

    // Match completed $latex$ right before caret (either just typed closing $, or followed by space)
    const match = beforeCaret.match(/(?:^|[^$])\$([^$\n]{1,120})\$$/);
    if (!match) return false;

    const innerLatex = match[1].trim();
    if (!innerLatex) return false;

    const matchStartInBefore =
      match.index! + (match[0].startsWith("$") ? 0 : 1);
    const afterCaret = text.slice(caret);
    const prefixText = beforeCaret.slice(0, matchStartInBefore);

    const parent = anchor.parentNode;
    if (!parent) return false;

    const mathEl = createMathDomElement(innerLatex, false);
    const spaceAfter = document.createTextNode(
      afterCaret.length > 0 ? afterCaret : "\u00a0"
    );

    if (prefixText) {
      anchor.textContent = prefixText;
      const nextSib = anchor.nextSibling;
      parent.insertBefore(mathEl, nextSib);
      parent.insertBefore(spaceAfter, nextSib);
    } else {
      parent.insertBefore(mathEl, anchor);
      parent.insertBefore(spaceAfter, anchor);
      parent.removeChild(anchor);
    }

    const nextRange = document.createRange();
    nextRange.setStart(spaceAfter, afterCaret.length > 0 ? 0 : 1);
    nextRange.collapse(true);
    sel.removeAllRanges();
    sel.addRange(nextRange);
    saveCurrentSelection();
    return true;
  }, [saveCurrentSelection]);

  // Smart markdown block shortcuts on Space (# , ## , ### , - , 1. , > )
  const tryConvertBlockShortcut = useCallback((): boolean => {
    const root = rootRef.current;
    const sel = window.getSelection();
    if (!root || !sel || sel.rangeCount === 0 || !sel.isCollapsed) return false;
    const block = getClosestBlock(sel.anchorNode);
    if (!block || !root.contains(block)) return false;
    const text = (block.textContent ?? "").replace(/\u00a0/g, " ");

    const applyBlock = (cmd: string, val?: string) => {
      block.textContent = "";
      const r = document.createRange();
      r.selectNodeContents(block);
      r.collapse(true);
      sel.removeAllRanges();
      sel.addRange(r);
      document.execCommand(cmd, false, val);
    };

    if (text === "# ") {
      applyBlock("formatBlock", "h1");
      return true;
    }
    if (text === "## ") {
      applyBlock("formatBlock", "h2");
      return true;
    }
    if (text === "### ") {
      applyBlock("formatBlock", "h3");
      return true;
    }
    if (text === "> ") {
      applyBlock("formatBlock", "blockquote");
      return true;
    }
    if (text === "- " || text === "* ") {
      applyBlock("insertUnorderedList");
      return true;
    }
    if (text === "1. ") {
      applyBlock("insertOrderedList");
      return true;
    }
    return false;
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      focus() {
        restoreSavedSelection();
      },
      applyFormat(action: ToolbarActionId) {
        const root = rootRef.current;
        if (!root) return;
        restoreSavedSelection();

        switch (action) {
          case "undo":
            document.execCommand("undo");
            break;
          case "redo":
            document.execCommand("redo");
            break;
          case "bold":
            document.execCommand("styleWithCSS", false, "false");
            document.execCommand("bold");
            break;
          case "italic":
            document.execCommand("styleWithCSS", false, "false");
            document.execCommand("italic");
            break;
          case "underline":
            document.execCommand("styleWithCSS", false, "false");
            document.execCommand("underline");
            break;
          case "strikethrough":
            document.execCommand("styleWithCSS", false, "false");
            document.execCommand("strikeThrough");
            break;
          case "h1": {
            const sel = window.getSelection();
            const block = getClosestBlock(sel?.anchorNode ?? null);
            const isH1 = block && block.tagName.toLowerCase() === "h1";
            document.execCommand("formatBlock", false, isH1 ? "p" : "h1");
            break;
          }
          case "heading": {
            const sel = window.getSelection();
            const block = getClosestBlock(sel?.anchorNode ?? null);
            const isHeading =
              block && /^h[2-3]$/i.test(block.tagName);
            document.execCommand("formatBlock", false, isHeading ? "p" : "h2");
            break;
          }
          case "bulletList":
            document.execCommand("insertUnorderedList");
            break;
          case "orderedList":
            document.execCommand("insertOrderedList");
            break;
          case "quote": {
            const sel = window.getSelection();
            const block = getClosestBlock(sel?.anchorNode ?? null);
            const isQuote =
              block && block.tagName.toLowerCase() === "blockquote";
            document.execCommand(
              "formatBlock",
              false,
              isQuote ? "p" : "blockquote"
            );
            break;
          }
          case "alignLeft":
            document.execCommand("justifyLeft");
            break;
          case "alignCenter":
            document.execCommand("justifyCenter");
            break;
          case "alignRight":
            document.execCommand("justifyRight");
            break;
        }

        saveCurrentSelection();
        inspectActiveFormatting();
        emitChange();
      },
      insertLink(label: string, url: string) {
        const root = rootRef.current;
        if (!root) return;
        restoreSavedSelection();
        const sel = window.getSelection();
        const safeUrl = /^https?:\/\//i.test(url.trim())
          ? url.trim()
          : `https://${url.trim()}`;
        if (sel && sel.rangeCount > 0) {
          const range = sel.getRangeAt(0);
          const selectedText = range.toString().trim();
          const a = document.createElement("a");
          a.href = safeUrl;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          a.textContent = selectedText || label.trim() || safeUrl;
          range.deleteContents();
          range.insertNode(a);
          range.setStartAfter(a);
          range.collapse(true);
          sel.removeAllRanges();
          sel.addRange(range);
        }
        saveCurrentSelection();
        emitChange();
      },
      applyColor(hex: string) {
        const root = rootRef.current;
        if (!root) return;
        restoreSavedSelection();
        document.execCommand("styleWithCSS", false, "true");
        document.execCommand("foreColor", false, hex);
        saveCurrentSelection();
        emitChange();
      },
      applyHighlight(hex: string) {
        const root = rootRef.current;
        if (!root) return;
        restoreSavedSelection();
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0 && !sel.getRangeAt(0).collapsed) {
          const range = sel.getRangeAt(0);
          const mark = document.createElement("mark");
          applyInlineMarkStyling(mark, "highlight", hex);
          try {
            range.surroundContents(mark);
          } catch {
            const frag = range.extractContents();
            mark.appendChild(frag);
            range.insertNode(mark);
          }
          range.setStartAfter(mark);
          range.collapse(true);
          sel.removeAllRanges();
          sel.addRange(range);
        } else {
          document.execCommand("styleWithCSS", false, "true");
          document.execCommand("hiliteColor", false, hex);
        }
        saveCurrentSelection();
        emitChange();
      },
      applyMarker(type: MarkType, hex: string) {
        const root = rootRef.current;
        if (!root) return;
        restoreSavedSelection();
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0) return;
        const range = sel.getRangeAt(0);

        if (range.collapsed) {
          const existingMark =
            range.startContainer.parentElement?.closest<HTMLElement>("mark");
          if (existingMark && root.contains(existingMark)) {
            applyInlineMarkStyling(existingMark, type, hex);
            saveCurrentSelection();
            emitChange();
          }
          return;
        }

        const mark = document.createElement("mark");
        applyInlineMarkStyling(mark, type, hex);
        try {
          range.surroundContents(mark);
        } catch {
          const frag = range.extractContents();
          mark.appendChild(frag);
          range.insertNode(mark);
        }
        range.setStartAfter(mark);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
        saveCurrentSelection();
        emitChange();
      },
      clearMarker() {
        const root = rootRef.current;
        if (!root) return;
        restoreSavedSelection();
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0) return;
        const range = sel.getRangeAt(0);
        const startEl =
          range.startContainer.nodeType === Node.ELEMENT_NODE
            ? (range.startContainer as HTMLElement)
            : range.startContainer.parentElement;
        const markEl = startEl?.closest<HTMLElement>("mark");
        if (markEl && root.contains(markEl)) {
          const parent = markEl.parentNode;
          if (parent) {
            while (markEl.firstChild) {
              parent.insertBefore(markEl.firstChild, markEl);
            }
            parent.removeChild(markEl);
          }
          saveCurrentSelection();
          emitChange();
        }
      },
      insertOrUpdateMath(
        latex: string,
        displayMode: boolean,
        editingNodeId?: string | null
      ) {
        const root = rootRef.current;
        if (!root) return;
        const cleanLatex = latex.trim();
        if (!cleanLatex) return;

        if (editingNodeId) {
          const existing = root.querySelector<HTMLElement>(
            `[data-math-id="${CSS.escape(editingNodeId)}"]`
          );
          if (existing) {
            const replacement = createMathDomElement(
              cleanLatex,
              displayMode,
              editingNodeId
            );
            existing.replaceWith(replacement);
            emitChange();
            return;
          }
        }

        restoreSavedSelection();
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0) return;

        const range = sel.getRangeAt(0);
        range.deleteContents();
        const mathEl = createMathDomElement(cleanLatex, displayMode);
        range.insertNode(mathEl);

        if (displayMode) {
          const nextP = document.createElement("p");
          nextP.innerHTML = "<br>";
          mathEl.insertAdjacentElement("afterend", nextP);
          range.setStart(nextP, 0);
          range.collapse(true);
        } else {
          const space = document.createTextNode("\u00a0");
          mathEl.after(space);
          range.setStartAfter(space);
          range.collapse(true);
        }

        sel.removeAllRanges();
        sel.addRange(range);
        saveCurrentSelection();
        emitChange();
      },
      appendMarkdown(markdown: string) {
        const root = rootRef.current;
        if (!root || !markdown.trim()) return;
        const html = markdownLatexToEditorHtml(markdown);
        const container = document.createElement("div");
        container.innerHTML = html;
        if (root.innerHTML.trim() === "<p><br></p>") {
          root.innerHTML = "";
        }
        while (container.firstChild) {
          root.appendChild(container.firstChild);
        }
        emitChange();
      },
    }),
    [emitChange, inspectActiveFormatting, restoreSavedSelection, saveCurrentSelection]
  );

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    const mathEl = target?.closest<HTMLElement>("[data-math-id][data-latex]");
    if (mathEl && onEditMathNode) {
      e.preventDefault();
      e.stopPropagation();
      const id = mathEl.getAttribute("data-math-id") || "";
      const encoded = mathEl.getAttribute("data-latex") || "";
      let latex = encoded;
      try {
        latex = decodeURIComponent(encoded);
      } catch {
        // keep encoded
      }
      const displayMode = mathEl.getAttribute("data-display") === "block";
      onEditMathNode({ id, latex, displayMode });
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      // Allow exiting blockquote smoothly on empty Enter
      const sel = window.getSelection();
      const block = getClosestBlock(sel?.anchorNode ?? null);
      if (
        block &&
        block.tagName.toLowerCase() === "blockquote" &&
        !(block.textContent ?? "").trim()
      ) {
        e.preventDefault();
        document.execCommand("formatBlock", false, "p");
        emitChange();
      }
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const text = e.clipboardData.getData("text/plain");
    if (!text) return;
    if (/\$|\\ce\{|\\pu\{|^#{1,3}\s|^[-*]\s/m.test(text)) {
      e.preventDefault();
      const html = markdownLatexToEditorHtml(text);
      document.execCommand("insertHTML", false, html);
      emitChange();
    }
  };

  const isEmpty = !value.trim();

  return (
    <div
      className={`relative flex flex-1 flex-col ${className}`}
      style={{ ["--xelup-editor-accent" as string]: accentHex }}
    >
      {isEmpty && (
        <div className="pointer-events-none absolute top-1 left-0 right-0 text-[15px] leading-relaxed text-[#9ca3af]">
          {placeholder}
        </div>
      )}
      <div
        ref={rootRef}
        contentEditable
        suppressContentEditableWarning
        onInput={() => {
          tryConvertBlockShortcut();
          tryConvertTypedInlineMath();
          saveCurrentSelection();
          inspectActiveFormatting();
          emitChange();
        }}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        onKeyUp={() => {
          saveCurrentSelection();
          inspectActiveFormatting();
        }}
        onMouseUp={() => {
          saveCurrentSelection();
          inspectActiveFormatting();
        }}
        onPaste={handlePaste}
        role="textbox"
        aria-multiline="true"
        aria-label="Zone de rédaction de la fiche avec affichage mathématique en direct"
        className="xelup-rich-editor science-prose no-scrollbar min-h-[620px] w-full flex-1 bg-transparent text-[15px] leading-7 text-[#12141a] focus:outline-none [&>h1]:mt-5 [&>h1]:mb-2 [&>h1]:text-2xl [&>h1]:font-bold [&>h1]:tracking-tight [&>h2]:mt-6 [&>h2]:mb-2 [&>h2]:border-b [&>h2]:border-black/10 [&>h2]:pb-1 [&>h2]:text-lg [&>h2]:font-bold [&>h3]:mt-4 [&>h3]:mb-1.5 [&>h3]:text-base [&>h3]:font-semibold [&>p]:my-2.5 [&>blockquote]:my-3.5 [&>blockquote]:rounded-xl [&>blockquote]:border [&>blockquote]:border-black/10 [&>blockquote]:bg-[#f8f9fb] [&>blockquote]:px-4 [&>blockquote]:py-3 [&>ul]:my-2.5 [&>ul]:list-disc [&>ul]:pl-6 [&>ol]:my-2.5 [&>ol]:list-decimal [&>ol]:pl-6 [&_u]:underline [&_u]:decoration-2 [&_u]:underline-offset-2 [&_mark]:rounded [&_mark]:px-1 [&_mark]:py-0.5 [&_a]:text-sky-600 [&_a]:underline"
      />
    </div>
  );
});

export default RichMathSheetEditor;
