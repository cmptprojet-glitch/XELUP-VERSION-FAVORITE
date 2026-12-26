import { buildPdfBlob, sanitizeFileName } from "./documentExport";
import {
  formatMarkdownDocumentOffline,
  formatPlainTextOffline,
} from "./offlineDocFormatter";

export type ScannerExportFormat = "pdf" | "docx" | "md" | "txt" | "jpg" | "png";

export interface ScannedPage {
  id: string;
  dataUrl: string;
  mimeType: string;
  base64: string;
  name?: string;
  width?: number;
  height?: number;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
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

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function base64ToBytes(base64: string): Uint8Array {
  const clean = base64.includes(",") ? base64.split(",")[1] : base64;
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function dataUrlToBytes(dataUrl: string): {
  bytes: Uint8Array;
  mimeType: string;
} {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  const mimeType = match?.[1] || "image/jpeg";
  const b64 = match?.[2] || (dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl);
  return { bytes: base64ToBytes(b64), mimeType };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Impossible de charger l'image scannée."));
    img.src = src;
  });
}

/**
 * Enhances a scanned document image with optional high-contrast paper cleanup.
 */
export async function enhanceScanImage(
  dataUrl: string,
  mode: "original" | "document",
  outputMime: "image/jpeg" | "image/png" = "image/jpeg",
  quality = 0.88
): Promise<{ dataUrl: string; width: number; height: number; mimeType: string }> {
  const img = await loadImage(dataUrl);
  const maxDim = 1800;
  let w = img.naturalWidth || img.width || 1200;
  let h = img.naturalHeight || img.height || 1600;
  if (Math.max(w, h) > maxDim) {
    const scale = maxDim / Math.max(w, h);
    w = Math.round(w * scale);
    h = Math.round(h * scale);
  }

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return { dataUrl, width: w, height: h, mimeType: outputMime };
  }

  if (mode === "document") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.filter = "grayscale(1) contrast(1.38) brightness(1.08)";
  } else {
    ctx.filter = "none";
  }
  ctx.drawImage(img, 0, 0, w, h);
  ctx.filter = "none";

  const outUrl =
    outputMime === "image/png"
      ? canvas.toDataURL("image/png")
      : canvas.toDataURL("image/jpeg", quality);
  return { dataUrl: outUrl, width: w, height: h, mimeType: outputMime };
}

/**
 * Binary-capable STORE ZIP builder used for valid OpenXML .docx packages.
 */
export function buildBinaryZipBlob(
  entries: Array<{ name: string; data: Uint8Array }>,
  mimeType = "application/zip"
): Blob {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const dataBytes = entry.data;
    const crc = crc32(dataBytes);

    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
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
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  return new Blob([...localParts, ...centralParts, end] as BlobPart[], {
    type: mimeType,
  });
}

/**
 * Builds a valid multi-page PDF 1.4 embedding raw JPEG bytes via /DCTDecode.
 */
export async function buildImagePdfBlob(
  dataUrls: string[],
  enhanceMode: "original" | "document" = "original"
): Promise<Blob> {
  const encoder = new TextEncoder();
  const rendered: Array<{ jpeg: Uint8Array; w: number; h: number }> = [];

  for (const url of dataUrls) {
    const out = await enhanceScanImage(url, enhanceMode, "image/jpeg", 0.86);
    const { bytes } = dataUrlToBytes(out.dataUrl);
    rendered.push({ jpeg: bytes, w: out.width, h: out.height });
  }

  const parts: Uint8Array[] = [];
  const offsets: number[] = [0];
  let cursor = 0;

  const pushBytes = (bytes: Uint8Array) => {
    parts.push(bytes);
    cursor += bytes.length;
  };
  const pushStr = (s: string) => pushBytes(encoder.encode(s));

  pushStr("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");

  const startObj = (id: number) => {
    offsets[id] = cursor;
    pushStr(`${id} 0 obj\n`);
  };
  const endObj = () => pushStr("\nendobj\n");

  // 1 = Catalog, 2 = Pages, then for each page: imageObj, contentObj, pageObj
  const pageCount = rendered.length;
  const pageObjIds: number[] = [];
  let nextId = 3;
  const pageMeta = rendered.map((r) => {
    const imgId = nextId++;
    const contentId = nextId++;
    const pageId = nextId++;
    pageObjIds.push(pageId);
    return { ...r, imgId, contentId, pageId };
  });

  startObj(1);
  pushStr("<< /Type /Catalog /Pages 2 0 R >>");
  endObj();

  startObj(2);
  pushStr(
    `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageCount} >>`
  );
  endObj();

  // Fit inside A4 portrait (595.28 x 841.89 pt) with subtle margins
  const a4W = 595.28;
  const a4H = 841.89;
  const margin = 20;

  for (const p of pageMeta) {
    startObj(p.imgId);
    pushStr(
      `<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`
    );
    pushBytes(p.jpeg);
    pushStr("\nendstream");
    endObj();

    const maxW = a4W - margin * 2;
    const maxH = a4H - margin * 2;
    const ratio = Math.min(maxW / p.w, maxH / p.h);
    const drawW = +(p.w * ratio).toFixed(2);
    const drawH = +(p.h * ratio).toFixed(2);
    const drawX = +((a4W - drawW) / 2).toFixed(2);
    const drawY = +((a4H - drawH) / 2).toFixed(2);

    const stream = `q\n${drawW} 0 0 ${drawH} ${drawX} ${drawY} cm\n/Im0 Do\nQ\n`;
    const streamBytes = encoder.encode(stream);

    startObj(p.contentId);
    pushStr(`<< /Length ${streamBytes.length} >>\nstream\n`);
    pushBytes(streamBytes);
    pushStr("\nendstream");
    endObj();

    startObj(p.pageId);
    pushStr(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${a4W} ${a4H}] /Resources << /XObject << /Im0 ${p.imgId} 0 R >> >> /Contents ${p.contentId} 0 R >>`
    );
    endObj();
  }

  const xrefOffset = cursor;
  pushStr(`xref\n0 ${nextId}\n`);
  pushStr("0000000000 65535 f \n");
  for (let id = 1; id < nextId; id++) {
    pushStr(`${String(offsets[id] ?? 0).padStart(10, "0")} 00000 n \n`);
  }
  pushStr(
    `trailer\n<< /Size ${nextId} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`
  );

  return new Blob(parts as BlobPart[], { type: "application/pdf" });
}

function markdownToWordParagraphs(title: string, markdown: string): string {
  const parts: string[] = [
    `<w:p><w:pPr><w:jc w:val="left"/><w:spacing w:after="200"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="36"/><w:szCs w:val="36"/></w:rPr><w:t xml:space="preserve">${escapeXml(title)}</w:t></w:r></w:p>`,
  ];

  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (/^\f$/.test(line) || /^<!--\s*PAGE_BREAK\s*-->$/i.test(line.trim())) {
      parts.push(`<w:p><w:r><w:br w:type="page"/></w:r></w:p>`);
      continue;
    }
    if (!line.trim()) {
      parts.push(`<w:p><w:pPr><w:spacing w:after="80"/></w:pPr></w:p>`);
      continue;
    }

    const headingMatch = line.match(/^(#{1,3})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const sz = level === 1 ? 30 : level === 2 ? 26 : 23;
      const headingText = formatPlainTextOffline(headingMatch[2]);
      parts.push(
        `<w:p><w:pPr><w:spacing w:before="180" w:after="90"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr><w:t xml:space="preserve">${escapeXml(headingText)}</w:t></w:r></w:p>`
      );
      continue;
    }

    const isBullet = /^\s*[-*•]\s+/.test(line);
    const cleaned = formatPlainTextOffline(line.replace(/^\s*[-*•]\s+/, "• "));

    parts.push(
      `<w:p><w:pPr>${isBullet ? '<w:ind w:left="360"/>' : ""}<w:spacing w:after="100"/></w:pPr><w:r><w:rPr><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr><w:t xml:space="preserve">${escapeXml(cleaned)}</w:t></w:r></w:p>`
    );
  }
  return parts.join("");
}

/**
 * Builds a minimal valid OpenXML .docx archive supporting structured text OR embedded page images.
 */
export async function buildDocxBlob(opts: {
  title: string;
  markdown?: string;
  imageUrls?: string[];
  enhanceMode?: "original" | "document";
}): Promise<Blob> {
  const encoder = new TextEncoder();
  const entries: Array<{ name: string; data: Uint8Array }> = [];
  const addText = (name: string, content: string) =>
    entries.push({ name, data: encoder.encode(content) });

  const mediaRels: string[] = [];
  const bodyBlocks: string[] = [];
  let hasJpeg = false;

  if (opts.imageUrls && opts.imageUrls.length > 0 && !opts.markdown) {
    hasJpeg = true;
    for (let i = 0; i < opts.imageUrls.length; i++) {
      const idx = i + 1;
      const rId = `rIdImg${idx}`;
      const enhanced = await enhanceScanImage(
        opts.imageUrls[i],
        opts.enhanceMode ?? "original",
        "image/jpeg",
        0.86
      );
      const { bytes } = dataUrlToBytes(enhanced.dataUrl);
      entries.push({ name: `word/media/scan_${idx}.jpg`, data: bytes });
      mediaRels.push(
        `<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/scan_${idx}.jpg"/>`
      );

      // Fit to ~6.4 inches wide inside Word page (1 inch = 914400 EMU)
      const cx = Math.round(6.4 * 914400);
      const cy = Math.round(cx * (enhanced.height / Math.max(1, enhanced.width)));
      const clampedCy = Math.min(cy, Math.round(9.2 * 914400));

      bodyBlocks.push(
        `<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${clampedCy}"/><wp:docPr id="${idx}" name="Scan ${idx}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${idx}" name="scan_${idx}.jpg"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${clampedCy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`
      );
      if (i < opts.imageUrls.length - 1) {
        bodyBlocks.push(`<w:p><w:r><w:br w:type="page"/></w:r></w:p>`);
      }
    }
  } else {
    bodyBlocks.push(
      markdownToWordParagraphs(opts.title, opts.markdown ?? "")
    );
  }

  addText(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  ${hasJpeg ? '<Default Extension="jpg" ContentType="image/jpeg"/>' : ""}
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  );

  addText(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );

  addText(
    "word/_rels/document.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${mediaRels.join("\n  ")}
</Relationships>`
  );

  addText(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">
  <w:body>
    ${bodyBlocks.join("\n    ")}
    <w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="900" w:right="900" w:bottom="900" w:left="900"/></w:sectPr>
  </w:body>
</w:document>`
  );

  return buildBinaryZipBlob(
    entries,
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  );
}

export function triggerBlobDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function stripMarkdownToText(md: string): string {
  return formatPlainTextOffline(md);
}

export async function exportScannedBundle(opts: {
  title: string;
  mode: "digital" | "image";
  format: ScannerExportFormat;
  markdown?: string;
  pages: ScannedPage[];
  enhanceMode?: "original" | "document";
  download?: boolean;
}): Promise<{ blob: Blob; fileName: string; mimeType: string; ext: string }> {
  const baseName = sanitizeFileName(opts.title || "Document_scanne");
  const enhance = opts.enhanceMode ?? "original";
  let blob: Blob;
  let ext = opts.format;
  let mimeType = "application/octet-stream";

  if (opts.mode === "digital") {
    const md = formatMarkdownDocumentOffline(opts.markdown ?? "");
    if (opts.format === "md") {
      blob = new Blob([`# ${opts.title}\n\n${md}\n`], {
        type: "text/markdown;charset=utf-8",
      });
      mimeType = "text/markdown";
    } else if (opts.format === "txt") {
      blob = new Blob([`${opts.title}\n\n${stripMarkdownToText(md)}\n`], {
        type: "text/plain;charset=utf-8",
      });
      mimeType = "text/plain";
    } else if (opts.format === "docx") {
      blob = await buildDocxBlob({ title: opts.title, markdown: md });
      mimeType =
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    } else {
      ext = "pdf";
      blob = buildPdfBlob({
        title: opts.title,
        content: stripMarkdownToText(md),
        markdown: md,
      });
      mimeType = "application/pdf";
    }
  } else {
    const urls = opts.pages.map((p) => p.dataUrl);
    if (opts.format === "jpg" || opts.format === "png") {
      const targetMime = opts.format === "png" ? "image/png" : "image/jpeg";
      const enhanced = await enhanceScanImage(urls[0], enhance, targetMime, 0.9);
      const { bytes } = dataUrlToBytes(enhanced.dataUrl);
      blob = new Blob([bytes as BlobPart], { type: targetMime });
      mimeType = targetMime;
    } else if (opts.format === "docx") {
      blob = await buildDocxBlob({
        title: opts.title,
        imageUrls: urls,
        enhanceMode: enhance,
      });
      mimeType =
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    } else {
      ext = "pdf";
      blob = await buildImagePdfBlob(urls, enhance);
      mimeType = "application/pdf";
    }
  }

  const fileName = `${baseName}.${ext}`;
  if (opts.download !== false) {
    triggerBlobDownload(blob, fileName);
  }
  return { blob, fileName, mimeType, ext };
}
