import { toJpeg, toPng } from "html-to-image";
import { type FormatFileProps } from "../components/ui/file-card-collections";
import { stripMarkupTagsOffline } from "./offlineDocFormatter";

export interface ExportBundleFile {
  name: string;
  content: string;
}

export interface ExportableDocument {
  title: string;
  subtitle?: string;
  category?: string;
  content: string;
  markdown?: string;
  rows?: Array<Record<string, string | number | boolean | null | undefined>>;
  jsonPayload?: unknown;
  codeBlocks?: Array<{ language: string; code: string }>;
  imageDataUrl?: string;
  videoDataUrl?: string;
  captureElement?: HTMLElement | null;
  bundleFiles?: ExportBundleFile[];
  originalExtension?: string;
  originalDataUrl?: string;
  slides?: Array<{ title: string; points: string[] }>;
}

export const FORMAT_META: Record<
  FormatFileProps,
  { label: string; hint: string; ext: string }
> = {
  pdf: { label: "PDF", hint: "Document mis en page", ext: "pdf" },
  doc: { label: "Word", hint: "Document éditable", ext: "doc" },
  md: { label: "Markdown", hint: "Texte structuré", ext: "md" },
  mdx: { label: "MDX", hint: "Markdown enrichi", ext: "mdx" },
  txt: { label: "Texte brut", hint: "Note universelle", ext: "txt" },
  csv: { label: "CSV", hint: "Tableur universel", ext: "csv" },
  xls: { label: "Excel (.xls)", hint: "Classeur compatible", ext: "xls" },
  xlsx: { label: "Excel (.xlsx)", hint: "Feuille de calcul", ext: "xlsx" },
  ppt: { label: "Diaporama (.ppt)", hint: "Présentation", ext: "ppt" },
  pptx: { label: "Diaporama (.pptx)", hint: "Fiches en diapositives", ext: "pptx" },
  zip: { label: "Archive ZIP", hint: "Pack multi-fichiers", ext: "zip" },
  rar: { label: "Archive RAR", hint: "Conteneur compressé", ext: "rar" },
  tar: { label: "Archive TAR", hint: "Archive Unix", ext: "tar" },
  gz: { label: "Archive GZ", hint: "Compressé GZip", ext: "gz" },
  code: { label: "Code source", hint: "Fichier programme", ext: "txt" },
  html: { label: "Page HTML", hint: "Document web autonome", ext: "html" },
  js: { label: "JavaScript", hint: "Script JS", ext: "js" },
  jsx: { label: "React JSX", hint: "Composant JSX", ext: "jsx" },
  tsx: { label: "React TSX", hint: "Composant TypeScript", ext: "tsx" },
  css: { label: "Feuille CSS", hint: "Styles CSS", ext: "css" },
  json: { label: "JSON", hint: "Données structurées", ext: "json" },
  img: { label: "Image", hint: "Visuel HD", ext: "png" },
  png: { label: "Image PNG", hint: "Rendu net sans perte", ext: "png" },
  jpg: { label: "Image JPG", hint: "Visuel léger", ext: "jpg" },
  jpeg: { label: "Image JPEG", hint: "Visuel standard", ext: "jpeg" },
  video: { label: "Vidéo", hint: "Séquence média", ext: "webm" },
};

export function sanitizeFileName(raw: string): string {
  const cleaned = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned.slice(0, 72) || "document";
}

export function extractCodeBlocksFromMarkdown(
  text: string
): Array<{ language: string; code: string }> {
  const blocks: Array<{ language: string; code: string }> = [];
  const regex = /```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const lang = (match[1] || "").trim().toLowerCase();
    const code = match[2].trim();
    if (code) {
      blocks.push({ language: lang || "code", code });
    }
  }
  return blocks;
}

export function hasMarkdownTable(text: string): boolean {
  return /\|[^\n]+\|\n\|\s*:?-{2,}/.test(text);
}

export function parseMarkdownTableRows(
  text: string
): Array<Record<string, string>> {
  const lines = text.split("\n");
  for (let i = 0; i < lines.length - 2; i++) {
    if (
      lines[i].includes("|") &&
      /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])
    ) {
      const splitCells = (row: string) =>
        row
          .trim()
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim());
      const headers = splitCells(lines[i]);
      const rows: Array<Record<string, string>> = [];
      for (let j = i + 2; j < lines.length; j++) {
        if (!lines[j].includes("|")) break;
        const cells = splitCells(lines[j]);
        const entry: Record<string, string> = {};
        headers.forEach((h, idx) => {
          entry[h || `Col_${idx + 1}`] = cells[idx] ?? "";
        });
        rows.push(entry);
      }
      if (rows.length > 0) return rows;
    }
  }
  return [];
}

function mapExtensionToFormat(ext?: string): FormatFileProps | null {
  if (!ext) return null;
  const clean = ext.toLowerCase().replace(/^\./, "");
  const known: FormatFileProps[] = [
    "doc",
    "pdf",
    "md",
    "mdx",
    "csv",
    "xls",
    "xlsx",
    "txt",
    "ppt",
    "pptx",
    "zip",
    "rar",
    "tar",
    "gz",
    "code",
    "html",
    "js",
    "jsx",
    "tsx",
    "css",
    "json",
    "img",
    "png",
    "jpg",
    "jpeg",
    "video",
  ];
  if ((known as string[]).includes(clean)) return clean as FormatFileProps;
  if (clean === "docx") return "doc";
  if (clean === "typescript" || clean === "ts" || clean === "py" || clean === "python" || clean === "sql") {
    return "code";
  }
  if (clean === "mp4" || clean === "webm" || clean === "mov") return "video";
  return null;
}

export function inferFormatFileFromName(
  fileName?: string,
  mimeType?: string
): FormatFileProps {
  const cleanName = (fileName || "").trim().toLowerCase();
  const extMatch = cleanName.match(/\.([a-z0-9]+)$/i);
  if (extMatch) {
    const mapped = mapExtensionToFormat(extMatch[1]);
    if (mapped) return mapped;
  }

  const mime = (mimeType || "").toLowerCase();
  if (mime.includes("pdf")) return "pdf";
  if (mime.includes("wordprocessingml") || mime.includes("msword")) return "doc";
  if (mime.includes("markdown")) return "md";
  if (mime.includes("csv")) return "csv";
  if (mime.includes("spreadsheetml") || mime.includes("excel")) return "xlsx";
  if (mime.includes("presentationml") || mime.includes("powerpoint")) return "pptx";
  if (mime.includes("html")) return "html";
  if (mime.includes("json")) return "json";
  if (mime.startsWith("image/png")) return "png";
  if (mime.startsWith("image/jpeg") || mime.startsWith("image/jpg")) return "jpg";
  if (mime.startsWith("image/")) return "img";
  if (mime.startsWith("video/")) return "video";
  if (mime.includes("zip")) return "zip";

  return "txt";
}

/**
 * Selects logically appropriate FileCard formats based on the actual content & context.
 * Written prose will never receive code formats; code snippets automatically expose code/JSON/CSS/TSX/etc.
 */
export function inferSmartFormatsForDocument(
  doc: ExportableDocument,
  preset?: "prose" | "study-sheet" | "flashcards" | "quiz" | "tasks" | "schedule" | "analytics" | "bundle" | "chat-message" | "subject-file"
): FormatFileProps[] {
  const result: FormatFileProps[] = [];
  const push = (fmt: FormatFileProps) => {
    if (!result.includes(fmt)) result.push(fmt);
  };

  const extFmt = mapExtensionToFormat(doc.originalExtension);
  const codeBlocks = doc.codeBlocks ?? extractCodeBlocksFromMarkdown(doc.markdown ?? doc.content);
  const hasTable = (doc.rows && doc.rows.length > 0) || hasMarkdownTable(doc.markdown ?? doc.content);
  const hasImage = Boolean(doc.imageDataUrl || doc.captureElement || (extFmt && ["img", "png", "jpg", "jpeg"].includes(extFmt)));
  const hasVideo = Boolean(doc.videoDataUrl || extFmt === "video");

  if (preset === "bundle" || (doc.bundleFiles && doc.bundleFiles.length > 1 && preset !== "flashcards" && preset !== "tasks" && preset !== "schedule" && preset !== "analytics")) {
    push("zip");
    push("tar");
    push("gz");
    push("pdf");
    push("md");
    return result;
  }

  if (preset === "flashcards") {
    push("pdf");
    push("csv");
    push("xls");
    push("xlsx");
    push("json");
    push("md");
    push("txt");
    if (doc.bundleFiles && doc.bundleFiles.length > 1) push("zip");
    return result;
  }

  if (preset === "study-sheet") {
    push("pdf");
    push("doc");
    push("md");
    push("mdx");
    push("ppt");
    push("pptx");
    push("txt");
    push("html");
    push("png");
    return result;
  }

  if (preset === "quiz") {
    push("pdf");
    push("doc");
    push("csv");
    push("json");
    push("md");
    push("txt");
    return result;
  }

  if (preset === "tasks") {
    push("csv");
    push("xls");
    push("xlsx");
    push("pdf");
    push("json");
    push("md");
    push("txt");
    push("zip");
    return result;
  }

  if (preset === "schedule") {
    push("pdf");
    push("csv");
    push("xls");
    push("xlsx");
    push("md");
    push("txt");
    push("json");
    push("png");
    return result;
  }

  if (preset === "analytics") {
    push("csv");
    push("xls");
    push("xlsx");
    push("pdf");
    push("json");
    push("png");
    push("jpg");
    push("md");
    return result;
  }

  if (preset === "subject-file") {
    if (hasVideo) {
      push("video");
      push("zip");
      push("md");
      push("txt");
      return result;
    }
    if (hasImage && !doc.content.trim()) {
      if (extFmt) push(extFmt);
      push("png");
      push("jpg");
      push("jpeg");
      push("img");
      push("pdf");
      return result;
    }
    if (extFmt && ["code", "js", "jsx", "tsx", "css", "html", "json"].includes(extFmt)) {
      push(extFmt);
      push("json");
      push("code");
      push("md");
      push("txt");
      push("pdf");
      return result;
    }
    if (extFmt && ["csv", "xls", "xlsx"].includes(extFmt)) {
      push(extFmt);
      push("csv");
      push("xlsx");
      push("json");
      push("pdf");
      return result;
    }
    if (extFmt && ["ppt", "pptx"].includes(extFmt)) {
      push(extFmt);
      push("pdf");
      push("doc");
      push("md");
      return result;
    }
    if (extFmt && ["zip", "rar", "tar", "gz"].includes(extFmt)) {
      push(extFmt);
      push("zip");
      push("tar");
      push("gz");
      return result;
    }
    if (extFmt) push(extFmt);
    push("pdf");
    push("doc");
    push("md");
    push("mdx");
    push("txt");
    push("html");
    if (hasImage) {
      push("png");
      push("jpg");
    }
    return result;
  }

  // chat-message or prose
  if (hasVideo) {
    push("video");
    push("zip");
  }
  if (hasImage) {
    push("png");
    push("jpg");
    push("jpeg");
    push("img");
  }
  if (codeBlocks.length > 0) {
    for (const blk of codeBlocks) {
      const lang = blk.language.toLowerCase();
      if (lang === "css") push("css");
      else if (lang === "html") push("html");
      else if (lang === "json") push("json");
      else if (lang === "jsx") push("jsx");
      else if (lang === "tsx") push("tsx");
      else if (lang === "js" || lang === "javascript") push("js");
      else push("code");
    }
    push("json");
    push("md");
    push("txt");
    push("pdf");
    push("zip");
    return result;
  }

  if (hasTable) {
    push("csv");
    push("xls");
    push("xlsx");
    push("json");
  }

  push("pdf");
  push("doc");
  push("md");
  push("mdx");
  push("txt");
  push("html");
  if (!hasImage && doc.content.length > 20) {
    push("png");
  }

  return result;
}

/* -------------------------------------------------------------------------- */
/* Real Binary PDF 1.4 Generator (Multi-Page Text with WinAnsi Accents)       */
/* -------------------------------------------------------------------------- */

function toWinAnsiBytes(str: string): string {
  // Replace unsupported Unicode characters safely for PDF standard Type1 Helvetica
  const map: Record<string, string> = {
    "€": "\x80",
    "’": "'",
    "‘": "'",
    "“": '"',
    "”": '"',
    "—": "-",
    "–": "-",
    "•": "-",
    "·": "-",
    "…": "...",
    "→": "->",
    "←": "<-",
    "≥": ">=",
    "≤": "<=",
    "≠": "!=",
    "×": "x",
    "÷": "/",
    "∞": "infini",
    "√": "sqrt",
    "∑": "Sum",
    "∫": "Int",
    "π": "pi",
    "α": "alpha",
    "β": "beta",
    "Δ": "Delta",
    "θ": "theta",
    "λ": "lambda",
    "µ": "u",
    "œ": "oe",
    "Œ": "OE",
  };
  let out = "";
  for (const ch of str) {
    if (map[ch]) {
      out += map[ch];
      continue;
    }
    const code = ch.charCodeAt(0);
    if (code >= 32 && code <= 255) {
      out += ch;
    } else {
      out += " ";
    }
  }
  return out
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function formatMarkdownLineForPdf(rawLine: string): string[] {
  const line = rawLine.trimEnd();
  if (!line.trim()) return [""];
  if (/^<!--\s*PAGE_BREAK\s*-->$/i.test(line.trim())) return [""];
  if (/^---+$/.test(line.trim())) {
    return ["------------------------------------------------------------"];
  }

  const cleanInline = (txt: string) =>
    stripMarkupTagsOffline(txt)
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/__([^_]+)__/g, "$1")
      .replace(/(^|\s)\*([^*]+)\*(?=\s|$|[.,;:!?])/g, "$1$2")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/\*\*/g, "");

  const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
  if (headingMatch) {
    const level = headingMatch[1].length;
    const title = cleanInline(headingMatch[2].trim());
    if (level === 1) {
      return ["", title.toUpperCase(), "------------------------------------------------------------"];
    }
    if (level === 2) {
      return ["", title];
    }
    return [title];
  }

  const bulletMatch = line.match(/^(\s*)[-*+]\s+(.+)$/);
  if (bulletMatch) {
    const indent = bulletMatch[1].length >= 2 ? "  - " : "- ";
    return [`${indent}${cleanInline(bulletMatch[2].trim())}`];
  }

  const quoteMatch = line.match(/^>\s*(.+)$/);
  if (quoteMatch) {
    return [`  ${cleanInline(quoteMatch[1].trim())}`];
  }

  return [cleanInline(line)];
}

function wrapTextLines(text: string, maxChars = 84): string[] {
  const clean = stripMarkupTagsOffline(text)
    .replace(/\r\n/g, "\n")
    .replace(/<!--\s*PAGE_BREAK\s*-->/gi, "\n")
    .replace(/```[\s\S]*?```/g, (m) => m.replace(/```[^\n]*\n?/g, ""))
    .replace(/\$\$([\s\S]*?)\$\$/g, "$1")
    .replace(/\$([^$]+)\$/g, "$1");

  const result: string[] = [];
  for (const rawLine of clean.split("\n")) {
    const normalizedLines = formatMarkdownLineForPdf(rawLine);
    for (const norm of normalizedLines) {
      const trimmed = norm.trimEnd();
      if (!trimmed) {
        if (result[result.length - 1] !== "") {
          result.push("");
        }
        continue;
      }
      const words = trimmed.split(/\s+/);
      let current = "";
      for (const w of words) {
        if (!current) {
          current = w;
        } else if (current.length + 1 + w.length <= maxChars) {
          current += " " + w;
        } else {
          result.push(current);
          current = w;
        }
      }
      if (current) result.push(current);
    }
  }
  return result;
}

export function buildPdfBlob(doc: ExportableDocument): Blob {
  const headerLines = [
    doc.title,
    doc.subtitle ? doc.subtitle : "",
    doc.category ? `Rubrique : ${doc.category}` : "",
    "------------------------------------------------------------",
    "",
  ].filter((l, i) => i === 0 || i >= 3 || l !== "");

  const rawSource = (doc.markdown ?? doc.content) || "";
  const explicitSections = rawSource
    .split(/\f|<!--\s*PAGE_BREAK\s*-->/i)
    .map((s) => s.trim())
    .filter((s, idx) => idx === 0 || s.length > 0);

  // Pack all sections sequentially onto dense A4 pages so short pages never leave sparse sheets
  const linesPerPage = 46;
  const pages: string[][] = [];
  let currentPage: string[] = [...headerLines];

  const flushPage = () => {
    while (currentPage.length > 0 && currentPage[currentPage.length - 1] === "") {
      currentPage.pop();
    }
    if (currentPage.length > 0) {
      pages.push(currentPage);
      currentPage = [];
    }
  };

  explicitSections.forEach((sectionText, secIdx) => {
    const wrapped = wrapTextLines(sectionText, 86);
    if (wrapped.length === 0) return;

    if (secIdx > 0 && currentPage.length > 0) {
      const remaining = linesPerPage - currentPage.length;
      if (remaining <= 4) {
        flushPage();
      } else if (currentPage[currentPage.length - 1] !== "") {
        currentPage.push("");
      }
    }

    for (const line of wrapped) {
      if (currentPage.length === 0 && line === "") continue;
      if (currentPage.length >= linesPerPage) {
        flushPage();
        if (line === "") continue;
      }
      currentPage.push(line);
    }
  });

  flushPage();
  if (pages.length === 0) pages.push([doc.title]);

  // Build PDF objects: 1 Catalog, 2 Pages, 3 Font, then [pageObj, contentObj] per page
  const objects: string[] = [];
  const pageIds: number[] = [];

  for (let p = 0; p < pages.length; p++) {
    const pageObjId = 4 + p * 2;
    const contentObjId = 5 + p * 2;
    pageIds.push(pageObjId);

    const commands: string[] = ["BT", "/F1 10 Tf", "50 785 Td", "14 TL"];
    pages[p].forEach((line, idx) => {
      if (p === 0 && idx === 0) {
        commands.push("/F1 14 Tf");
        commands.push(`(${toWinAnsiBytes(line)}) Tj`);
        commands.push("/F1 10 Tf");
      } else {
        commands.push(`T* (${toWinAnsiBytes(line)}) Tj`);
      }
    });
    commands.push("ET");
    const stream = commands.join("\n");

    objects[pageObjId] =
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`;
    objects[contentObjId] =
      `${contentObjId} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`;
  }

  objects[1] = "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n";
  objects[2] = `2 0 obj\n<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>\nendobj\n`;
  objects[3] =
    "3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n";

  // Serialize using latin1 byte values for WinAnsi
  const parts: string[] = ["%PDF-1.4\n"];
  const offsets: number[] = [0];
  let byteLen = parts[0].length;

  for (let i = 1; i < objects.length; i++) {
    const obj = objects[i];
    if (!obj) continue;
    offsets[i] = byteLen;
    parts.push(obj);
    byteLen += obj.length;
  }

  const xrefOffset = byteLen;
  let xref = `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let i = 1; i < objects.length; i++) {
    xref += `${String(offsets[i] ?? 0).padStart(10, "0")} 00000 n \n`;
  }
  const trailer = `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  const fullText = parts.join("") + xref + trailer;
  const bytes = new Uint8Array(fullText.length);
  for (let i = 0; i < fullText.length; i++) {
    bytes[i] = fullText.charCodeAt(i) & 0xff;
  }
  return new Blob([bytes], { type: "application/pdf" });
}

/* -------------------------------------------------------------------------- */
/* Real Binary ZIP (STORE) & POSIX TAR Archive Builders                       */
/* -------------------------------------------------------------------------- */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function buildZipBlob(files: ExportBundleFile[]): Blob {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const dataBytes = encoder.encode(file.content);
    const crc = crc32(dataBytes);

    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, 0, true); // STORE
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);

    localParts.push(local, dataBytes);
    centralParts.push(central);
    offset += local.length + dataBytes.length;
  }

  let centralSize = 0;
  for (const c of centralParts) centralSize += c.length;

  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  return new Blob([...localParts, ...centralParts, end] as BlobPart[], {
    type: "application/zip",
  });
}

export function buildTarBytes(files: ExportBundleFile[]): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];

  for (const file of files) {
    const contentBytes = encoder.encode(file.content);
    const header = new Uint8Array(512);
    const nameBytes = encoder.encode(file.name.slice(0, 99));
    header.set(nameBytes, 0);
    header.set(encoder.encode("0000644\0"), 100);
    header.set(encoder.encode("0000000\0"), 108);
    header.set(encoder.encode("0000000\0"), 116);
    header.set(
      encoder.encode(contentBytes.length.toString(8).padStart(11, "0") + "\0"),
      124
    );
    header.set(
      encoder.encode(
        Math.floor(Date.now() / 1000)
          .toString(8)
          .padStart(11, "0") + "\0"
      ),
      136
    );
    for (let i = 148; i < 156; i++) header[i] = 32;
    header[156] = 48; // '0' regular file
    header.set(encoder.encode("ustar\0"), 257);
    header.set(encoder.encode("00"), 263);

    let sum = 0;
    for (let i = 0; i < 512; i++) sum += header[i];
    header.set(
      encoder.encode(sum.toString(8).padStart(6, "0") + "\0 "),
      148
    );

    chunks.push(header, contentBytes);
    const rem = contentBytes.length % 512;
    if (rem !== 0) {
      chunks.push(new Uint8Array(512 - rem));
    }
  }

  chunks.push(new Uint8Array(1024));
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

/* -------------------------------------------------------------------------- */
/* Tabular, HTML, Slide, Code & Canvas Image Exporters                        */
/* -------------------------------------------------------------------------- */

function csvEscape(val: unknown): string {
  const str = String(val ?? "");
  if (/[;"\n\r,]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildRowsFromDoc(
  doc: ExportableDocument
): Array<Record<string, string | number | boolean | null | undefined>> {
  if (doc.rows && doc.rows.length > 0) return doc.rows;
  const mdRows = parseMarkdownTableRows(doc.markdown ?? doc.content);
  if (mdRows.length > 0) return mdRows;
  return (doc.content || "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line, idx) => ({
      Ligne: idx + 1,
      Document: doc.title,
      Contenu: line,
    }));
}

function buildCsvString(doc: ExportableDocument): string {
  const rows = buildRowsFromDoc(doc);
  const headers = Array.from(
    new Set(rows.flatMap((r) => Object.keys(r)))
  );
  const lines = [
    headers.map(csvEscape).join(";"),
    ...rows.map((r) => headers.map((h) => csvEscape(r[h])).join(";")),
  ];
  return "\uFEFF" + lines.join("\r\n");
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildSpreadsheetHtml(doc: ExportableDocument): string {
  const rows = buildRowsFromDoc(doc);
  const headers = Array.from(
    new Set(rows.flatMap((r) => Object.keys(r)))
  );
  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" lang="fr">
<head><meta charset="utf-8" /><title>${escapeHtml(doc.title)}</title></head>
<body>
  <table border="1" cellspacing="0" cellpadding="6" style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:12px;">
    <thead>
      <tr style="background:#f1f5f9;font-weight:bold;">${headers.map((h) => `<th>${escapeHtml(h)}</th>`).join("")}</tr>
    </thead>
    <tbody>
      ${rows.map((r) => `<tr>${headers.map((h) => `<td>${escapeHtml(String(r[h] ?? ""))}</td>`).join("")}</tr>`).join("\n")}
    </tbody>
  </table>
</body>
</html>`;
}

function buildWordDocHtml(doc: ExportableDocument): string {
  const paragraphs = (doc.markdown ?? doc.content)
    .split("\n\n")
    .map((p) => `<p style="margin:0 0 10px 0;line-height:1.55;">${escapeHtml(p).replace(/\n/g, "<br/>")}</p>`)
    .join("\n");
  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" lang="fr">
<head><meta charset="utf-8" /><title>${escapeHtml(doc.title)}</title></head>
<body style="font-family:Calibri,Arial,sans-serif;color:#111827;margin:28px;">
  <h1 style="margin:0 0 4px 0;font-size:20px;">${escapeHtml(doc.title)}</h1>
  ${doc.subtitle ? `<p style="color:#4b5563;font-size:12px;margin:0 0 18px 0;">${escapeHtml(doc.subtitle)}</p>` : ""}
  <hr style="border:none;border-top:1px solid #d1d5db;margin:14px 0 18px 0;" />
  ${paragraphs}
</body>
</html>`;
}

function buildStandaloneHtml(doc: ExportableDocument): string {
  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(doc.title)}</title>
  <style>
    body{font-family:system-ui,-apple-system,sans-serif;max-width:820px;margin:40px auto;padding:0 20px;color:#111827;background:#fafaf9;line-height:1.65;}
    header{border-bottom:1px solid #e5e7eb;padding-bottom:16px;margin-bottom:24px;}
    h1{margin:0;font-size:24px;}
    .sub{color:#6b7280;font-size:13px;margin-top:6px;}
    pre{background:#111827;color:#f9fafb;padding:16px;border-radius:12px;overflow:auto;font-size:13px;}
    .body{white-space:pre-wrap;font-size:15px;}
  </style>
</head>
<body>
  <header>
    <h1>${escapeHtml(doc.title)}</h1>
    ${doc.subtitle ? `<div class="sub">${escapeHtml(doc.subtitle)}</div>` : ""}
  </header>
  <div class="body">${escapeHtml(doc.markdown ?? doc.content)}</div>
</body>
</html>`;
}

function buildSlidesHtml(doc: ExportableDocument): string {
  const slides =
    doc.slides && doc.slides.length > 0
      ? doc.slides
      : (doc.markdown ?? doc.content)
          .split(/\n#{1,3}\s+/)
          .filter(Boolean)
          .map((block, i) => {
            const lines = block.split("\n").filter((l) => l.trim());
            return {
              title: lines[0] || `Diapositive ${i + 1}`,
              points: lines.slice(1, 7),
            };
          });

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(doc.title)} · Présentation</title>
  <style>
    body{font-family:system-ui,sans-serif;background:#0f172a;color:#f8fafc;margin:0;padding:32px;}
    .slide{max-width:880px;margin:0 auto 28px auto;background:#1e293b;border:1px solid rgba(255,255,255,0.12);border-radius:20px;padding:36px;page-break-after:always;}
    h2{margin:0 0 16px 0;font-size:22px;color:#fb923c;}
    li{margin:8px 0;font-size:15px;line-height:1.5;}
  </style>
</head>
<body>
  <div class="slide"><h2>${escapeHtml(doc.title)}</h2><p>${escapeHtml(doc.subtitle || doc.category || "Support de révision")}</p></div>
  ${slides
    .map(
      (s) =>
        `<div class="slide"><h2>${escapeHtml(s.title)}</h2><ul>${s.points
          .map((pt) => `<li>${escapeHtml(pt.replace(/^[-*•]\s*/, ""))}</li>`)
          .join("")}</ul></div>`
    )
    .join("\n")}
</body>
</html>`;
}

function buildCodeOutput(doc: ExportableDocument, format: FormatFileProps): string {
  const blocks = doc.codeBlocks ?? extractCodeBlocksFromMarkdown(doc.markdown ?? doc.content);
  if (blocks.length > 0) {
    const exact = blocks.find((b) => {
      const l = b.language.toLowerCase();
      if (format === "js") return l === "js" || l === "javascript";
      return l === format;
    });
    if (exact) return exact.code;
    return blocks.map((b) => `// --- ${b.language} ---\n${b.code}`).join("\n\n");
  }
  return doc.content;
}

async function renderDocumentCardImageBlob(
  doc: ExportableDocument,
  mime: "image/png" | "image/jpeg"
): Promise<Blob> {
  if (doc.captureElement) {
    try {
      const fn = mime === "image/png" ? toPng : toJpeg;
      const dataUrl = await fn(doc.captureElement, {
        pixelRatio: 2,
        cacheBust: true,
        backgroundColor: "#0e0e11",
      });
      const res = await fetch(dataUrl);
      return await res.blob();
    } catch {
      // fall through to canvas card renderer
    }
  }

  if (doc.imageDataUrl) {
    try {
      const img = new Image();
      img.crossOrigin = "anonymous";
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("image load failed"));
        img.src = doc.imageDataUrl!;
      });
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth || 1200;
      canvas.height = img.naturalHeight || 800;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        if (mime === "image/jpeg") {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        ctx.drawImage(img, 0, 0);
        const blob = await new Promise<Blob | null>((res) =>
          canvas.toBlob((b) => res(b), mime, 0.94)
        );
        if (blob) return blob;
      }
    } catch {
      // fall through
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 840;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#0e0e12";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = "rgba(255, 138, 76, 0.45)";
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 36, canvas.width - 72, canvas.height - 72);

  ctx.fillStyle = "#ff8a4c";
  ctx.font = "600 18px system-ui, sans-serif";
  ctx.fillText((doc.category || "Document d'étude").toUpperCase(), 72, 92);

  ctx.fillStyle = "#ffffff";
  ctx.font = "700 34px system-ui, sans-serif";
  ctx.fillText(doc.title.slice(0, 56), 72, 142);

  if (doc.subtitle) {
    ctx.fillStyle = "rgba(255,255,255,0.65)";
    ctx.font = "400 20px system-ui, sans-serif";
    ctx.fillText(doc.subtitle.slice(0, 82), 72, 180);
  }

  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.beginPath();
  ctx.moveTo(72, 206);
  ctx.lineTo(canvas.width - 72, 206);
  ctx.stroke();

  const lines = wrapTextLines(doc.content, 76).slice(0, 18);
  ctx.fillStyle = "rgba(244,244,248,0.9)";
  ctx.font = "400 21px system-ui, sans-serif";
  lines.forEach((l, idx) => {
    ctx.fillText(l, 72, 254 + idx * 31);
  });

  return await new Promise<Blob>((resolve) => {
    canvas.toBlob(
      (b) => resolve(b ?? new Blob()),
      mime,
      0.93
    );
  });
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function exportDocumentAsFormat(
  doc: ExportableDocument,
  format: FormatFileProps
): Promise<string> {
  const baseName = sanitizeFileName(doc.title);
  const ext = FORMAT_META[format].ext;
  const filename = `${baseName}.${ext}`;

  // If original uploaded binary matches target format directly
  if (
    doc.originalDataUrl &&
    doc.originalExtension &&
    mapExtensionToFormat(doc.originalExtension) === format
  ) {
    const res = await fetch(doc.originalDataUrl);
    const blob = await res.blob();
    triggerBlobDownload(blob, filename);
    return filename;
  }

  if (format === "video") {
    if (doc.videoDataUrl) {
      const res = await fetch(doc.videoDataUrl);
      const blob = await res.blob();
      triggerBlobDownload(blob, filename);
      return filename;
    }
    const imgBlob = await renderDocumentCardImageBlob(doc, "image/png");
    triggerBlobDownload(imgBlob, `${baseName}.png`);
    return `${baseName}.png`;
  }

  if (format === "png" || format === "img") {
    const blob = await renderDocumentCardImageBlob(doc, "image/png");
    triggerBlobDownload(blob, filename);
    return filename;
  }

  if (format === "jpg" || format === "jpeg") {
    const blob = await renderDocumentCardImageBlob(doc, "image/jpeg");
    triggerBlobDownload(blob, filename);
    return filename;
  }

  if (format === "pdf") {
    const blob = buildPdfBlob(doc);
    triggerBlobDownload(blob, filename);
    return filename;
  }

  if (format === "doc") {
    const html = buildWordDocHtml(doc);
    triggerBlobDownload(
      new Blob([html], { type: "application/msword;charset=utf-8" }),
      filename
    );
    return filename;
  }

  if (format === "md" || format === "mdx") {
    const frontmatter =
      format === "mdx"
        ? `---\ntitle: "${doc.title.replace(/"/g, '\\"')}"\ncategory: "${(doc.category || "Étude").replace(/"/g, '\\"')}"\n---\n\n`
        : "";
    const text = `${frontmatter}# ${doc.title}\n${doc.subtitle ? `_${doc.subtitle}_\n\n` : "\n"}${doc.markdown ?? doc.content}\n`;
    triggerBlobDownload(
      new Blob([text], { type: "text/markdown;charset=utf-8" }),
      filename
    );
    return filename;
  }

  if (format === "txt") {
    const text = `${doc.title}\n${doc.subtitle ? `${doc.subtitle}\n` : ""}${"=".repeat(40)}\n\n${doc.content}\n`;
    triggerBlobDownload(
      new Blob([text], { type: "text/plain;charset=utf-8" }),
      filename
    );
    return filename;
  }

  if (format === "csv") {
    const csv = buildCsvString(doc);
    triggerBlobDownload(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
      filename
    );
    return filename;
  }

  if (format === "xls" || format === "xlsx") {
    const xlsHtml = buildSpreadsheetHtml(doc);
    triggerBlobDownload(
      new Blob([xlsHtml], { type: "application/vnd.ms-excel;charset=utf-8" }),
      filename
    );
    return filename;
  }

  if (format === "ppt" || format === "pptx") {
    const slidesHtml = buildSlidesHtml(doc);
    triggerBlobDownload(
      new Blob([slidesHtml], { type: "application/vnd.ms-powerpoint;charset=utf-8" }),
      filename
    );
    return filename;
  }

  if (format === "html") {
    const html = buildStandaloneHtml(doc);
    triggerBlobDownload(
      new Blob([html], { type: "text/html;charset=utf-8" }),
      filename
    );
    return filename;
  }

  if (format === "json") {
    const payload =
      doc.jsonPayload ?? {
        title: doc.title,
        subtitle: doc.subtitle,
        category: doc.category,
        exportedAt: new Date().toISOString(),
        content: doc.content,
        rows: doc.rows,
      };
    triggerBlobDownload(
      new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json;charset=utf-8",
      }),
      filename
    );
    return filename;
  }

  if (
    format === "code" ||
    format === "js" ||
    format === "jsx" ||
    format === "tsx" ||
    format === "css"
  ) {
    const code = buildCodeOutput(doc, format);
    triggerBlobDownload(
      new Blob([code], { type: "text/plain;charset=utf-8" }),
      filename
    );
    return filename;
  }

  // Archives: zip, tar, gz, rar
  const bundleFiles: ExportBundleFile[] =
    doc.bundleFiles && doc.bundleFiles.length > 0
      ? doc.bundleFiles
      : [
          {
            name: `${baseName}.md`,
            content: `# ${doc.title}\n\n${doc.markdown ?? doc.content}\n`,
          },
          {
            name: `${baseName}.json`,
            content: JSON.stringify(
              doc.jsonPayload ?? {
                title: doc.title,
                subtitle: doc.subtitle,
                content: doc.content,
              },
              null,
              2
            ),
          },
        ];

  if (format === "tar") {
    const tarBytes = buildTarBytes(bundleFiles);
    triggerBlobDownload(
      new Blob([tarBytes as BlobPart], { type: "application/x-tar" }),
      filename
    );
    return filename;
  }

  if (format === "gz") {
    const tarBytes = buildTarBytes(bundleFiles);
    if (typeof CompressionStream !== "undefined") {
      const stream = new Blob([tarBytes as BlobPart])
        .stream()
        .pipeThrough(new CompressionStream("gzip"));
      const gzBlob = await new Response(stream).blob();
      triggerBlobDownload(gzBlob, `${baseName}.tar.gz`);
      return `${baseName}.tar.gz`;
    }
    triggerBlobDownload(buildZipBlob(bundleFiles), `${baseName}.zip`);
    return `${baseName}.zip`;
  }

  // zip & rar fallback container
  const zipBlob = buildZipBlob(bundleFiles);
  triggerBlobDownload(zipBlob, format === "rar" ? `${baseName}.zip` : filename);
  return format === "rar" ? `${baseName}.zip` : filename;
}
