"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Camera,
  CheckCircle2,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import AgentScanCarousel, { type AgentScanPageItem } from "./ui/agent-scan-carousel";
import type { HandwritingResult } from "./HandwritingResultModal";
import type { DocumentReaderPayload } from "./FullscreenDocumentWorkspace";
import { exportScannedBundle } from "../lib/scannerExport";
import {
  formatMarkdownDocumentOffline,
  formatPlainTextOffline,
} from "../lib/offlineDocFormatter";
import { apiFetch } from "../lib/requestGuard";
import { renderPdfPagesToDataUrls } from "./ui/pdf-viewer";
import {
  SIDEBAR_THEME_PRESETS,
  getThemeActionColors,
  type SidebarThemePalette,
} from "../types/sidebarTheme";
import type { ColorThemeMode } from "../types/themeMode";

interface UploadedScanPage {
  id: string;
  name: string;
  mimeType: string;
  base64: string;
  dataUrl: string;
  isPdf: boolean;
  sizeLabel: string;
}

export interface ScanStructureWorkspaceProps {
  open: boolean;
  themePalette?: SidebarThemePalette;
  themeMode?: ColorThemeMode;
  accentHex?: string;
  initialSubjectName?: string;
  initialChapterTitle?: string;
  onClose: () => void;
  onOpenPdfReader: (payload: {
    src: string;
    fileName: string;
    dataUrl?: string;
    subjectName?: string;
    chapterLabel?: string;
    sourceSummary?: string;
    isUnsavedScan?: boolean;
  }) => void;
  onOpenDocumentReader?: (payload: DocumentReaderPayload) => void;
  onSavedToCourse?: (info: {
    subjectId: string;
    chapterId: string;
    title: string;
  }) => void;
}

function formatBytesLabel(size: number): string {
  if (size >= 1024 * 1024) {
    return `${(size / (1024 * 1024)).toFixed(1)} Mo`;
  }
  return `${Math.max(1, Math.round(size / 1024))} Ko`;
}

function splitMarkdownFallback(
  markdown: string,
  pageCount: number
): string[] {
  const clean = markdown.trim();
  if (!clean) return Array.from({ length: pageCount }, () => "");
  if (pageCount <= 1) return [clean];

  const explicit = clean
    .split(/\f|<!--\s*PAGE_BREAK\s*-->/i)
    .map((s) => s.trim())
    .filter(Boolean);
  if (explicit.length >= pageCount) {
    return explicit.slice(0, pageCount);
  }

  const paragraphs = clean.split(/\n{2,}/).filter((p) => p.trim().length > 0);
  if (paragraphs.length < pageCount) {
    return Array.from({ length: pageCount }, (_, i) => (i === 0 ? clean : ""));
  }

  const buckets: string[] = Array.from({ length: pageCount }, () => "");
  const perBucket = Math.ceil(paragraphs.length / pageCount);
  for (let i = 0; i < pageCount; i++) {
    const slice = paragraphs.slice(i * perBucket, (i + 1) * perBucket);
    buckets[i] = slice.join("\n\n");
  }
  return buckets;
}

function blobToDataUrl(blob: Blob): Promise<string | undefined> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve(typeof reader.result === "string" ? reader.result : undefined);
    reader.onerror = () => resolve(undefined);
    reader.readAsDataURL(blob);
  });
}

function extractBase64FromDataUrl(dataUrl: string): string {
  const commaIdx = dataUrl.indexOf(",");
  return (commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl).replace(
    /\s+/g,
    ""
  );
}

const LIVE_SCAN_PREVIEW_LINES = [
  "# Structuration et analyse en cours…",
  "## Détection de la mise en page",
  "- Segmentation des titres et sections",
  "- Lecture ligne par ligne des paragraphes",
  "- Reconnaissance des formules et schémas",
  "- Mise en page document structuré",
];

const PENDING_SCAN_STORAGE_KEY = "xelup_pending_scan_v1";

interface PendingScanSnapshot {
  title: string;
  subject: string;
  chapter: string;
  summary: string;
  pageMarkdowns: string[];
  savedAt: number;
}

function loadPendingScan(): PendingScanSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PENDING_SCAN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingScanSnapshot>;
    if (!parsed || !Array.isArray(parsed.pageMarkdowns) || parsed.pageMarkdowns.length === 0) {
      return null;
    }
    return {
      title: String(parsed.title || "Document structuré"),
      subject: String(parsed.subject || "Général"),
      chapter: String(parsed.chapter || "Documents scannés"),
      summary: String(parsed.summary || ""),
      pageMarkdowns: parsed.pageMarkdowns.map((s) => String(s || "")),
      savedAt: Number(parsed.savedAt) || Date.now(),
    };
  } catch {
    return null;
  }
}

function savePendingScan(snapshot: PendingScanSnapshot): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PENDING_SCAN_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore quota errors
  }
}

function clearPendingScan(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(PENDING_SCAN_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export const ScanStructureWorkspace: React.FC<ScanStructureWorkspaceProps> = ({
  open,
  themePalette,
  themeMode = "dark",
  accentHex,
  initialSubjectName,
  initialChapterTitle,
  onClose,
  onOpenPdfReader,
}) => {
  const isLight = themeMode === "light";
  const resolvedPalette = themePalette ?? SIDEBAR_THEME_PRESETS.orange;
  const actionColors = getThemeActionColors(resolvedPalette, themeMode);
  const effectiveAccent = accentHex || actionColors.accentHex;
  const buttonInk = actionColors.buttonText;
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [uploadedPages, setUploadedPages] = useState<UploadedScanPage[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const [phase, setPhase] = useState<"drop" | "scanning" | "ready" | "error">(
    "drop"
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<HandwritingResult | null>(null);

  const [docTitle, setDocTitle] = useState("");
  const [pageMarkdowns, setPageMarkdowns] = useState<string[]>([]);

  const [simProgress, setSimProgress] = useState(0);
  const [simLetters, setSimLetters] = useState(0);
  const [openingReader, setOpeningReader] = useState(false);
  const [pendingScanPrompt, setPendingScanPrompt] =
    useState<PendingScanSnapshot | null>(null);
  const [showCompletionBurst, setShowCompletionBurst] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const burstTimerRef = useRef<number | null>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleScanSaved = () => {
      clearPendingScan();
      setPendingScanPrompt(null);
    };
    window.addEventListener("xelup:scan-saved", handleScanSaved);
    return () => window.removeEventListener("xelup:scan-saved", handleScanSaved);
  }, []);

  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      if (burstTimerRef.current) window.clearTimeout(burstTimerRef.current);
      setUploadedPages([]);
      setScanResult(null);
      setPageMarkdowns([]);
      setErrorMsg(null);
      setShowCompletionBurst(false);
      setPhase("drop");
      return;
    }
    const existingPending = loadPendingScan();
    setPendingScanPrompt(existingPending);
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [onClose, open]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (phase !== "scanning") return;
    setSimProgress(6);
    setSimLetters(18);
    const start = performance.now();
    const estimatedTotalLetters = Math.max(920, uploadedPages.length * 1150);

    const timer = window.setInterval(() => {
      const elapsed = (performance.now() - start) / 1000;
      const pct = Math.min(94, Math.round(6 + 88 * (1 - Math.exp(-elapsed / 4.2))));
      const chars = Math.round((pct / 100) * estimatedTotalLetters);
      setSimProgress(pct);
      setSimLetters(chars);
    }, 90);

    return () => window.clearInterval(timer);
  }, [phase, uploadedPages.length]);

  const totalTranscribedLetters = useMemo(() => {
    return pageMarkdowns.join("").replace(/\s+/g, "").length;
  }, [pageMarkdowns]);

  const runAiScan = useCallback(async (pagesToScan: UploadedScanPage[]) => {
    if (pagesToScan.length === 0) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setPhase("scanning");
    setErrorMsg(null);
    setScanResult(null);

    try {
      const res = await apiFetch("/api/handwriting/process", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          pages: pagesToScan.map((p) => ({
            mimeType: p.mimeType,
            base64: p.base64,
            name: p.name,
          })),
          mode: "transcribe",
          source: "course",
          complexity: "diagrams",
          titleHint:
            pagesToScan[0]?.name.replace(/\.[^.]+$/, "") || "Document scanné",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data?.error || "Impossible de scanner et structurer ce document."
        );
      }

      const typed = data as HandwritingResult;
      const perPage =
        Array.isArray(typed.pageTranscriptions) &&
        typed.pageTranscriptions.length > 0
          ? typed.pageTranscriptions
          : splitMarkdownFallback(
              typed.markdownContent || typed.summary || "",
              pagesToScan.length
            );

      const normalizedPages = pagesToScan.map((_, idx) => {
        const direct = perPage[idx];
        const rawText =
          direct && direct.trim()
            ? direct.trim()
            : idx === 0
              ? (typed.markdownContent || typed.summary || "").trim()
              : "";
        return formatMarkdownDocumentOffline(rawText);
      });

      if (perPage.length > normalizedPages.length) {
        for (let j = normalizedPages.length; j < perPage.length; j++) {
          if (perPage[j]?.trim()) {
            normalizedPages.push(formatMarkdownDocumentOffline(perPage[j].trim()));
          }
        }
      }

      const finalTitle =
        typed.title ||
        pagesToScan[0]?.name
          .replace(/\s*\(Page\s+\d+\)$/i, "")
          .replace(/\.[^.]+$/, "") ||
        "Document structuré";
      setScanResult(typed);
      setDocTitle(finalTitle);
      setPageMarkdowns(normalizedPages);
      setSimProgress(100);
      setSimLetters(normalizedPages.join("").replace(/\s+/g, "").length);
      savePendingScan({
        title: finalTitle,
        subject: initialSubjectName || typed.subject || "Général",
        chapter: initialChapterTitle || typed.chapter || "Documents scannés",
        summary: typed.summary || "",
        pageMarkdowns: normalizedPages,
        savedAt: Date.now(),
      });
      setPendingScanPrompt(null);
      setShowCompletionBurst(true);
      if (burstTimerRef.current) window.clearTimeout(burstTimerRef.current);
      burstTimerRef.current = window.setTimeout(
        () => setShowCompletionBurst(false),
        1400
      );
      setPhase("ready");
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") return;
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Erreur lors de la retranscription du document."
      );
      setPhase("error");
    }
  }, []);

  const ingestFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList)
        .filter((f) => {
          const lower = f.name.toLowerCase();
          return (
            f.type.startsWith("image/") ||
            f.type.toLowerCase().includes("pdf") ||
            lower.endsWith(".pdf") ||
            lower.endsWith(".png") ||
            lower.endsWith(".jpg") ||
            lower.endsWith(".jpeg") ||
            lower.endsWith(".webp") ||
            lower.endsWith(".heic")
          );
        })
        .slice(0, 10);

      if (files.length === 0) return;

      const expandedPages: UploadedScanPage[] = [];

      for (let fileIdx = 0; fileIdx < files.length; fileIdx++) {
        const file = files[fileIdx];
        const lower = file.name.toLowerCase();
        const isPdf =
          file.type.toLowerCase().includes("pdf") || lower.endsWith(".pdf");

        if (isPdf) {
          try {
            const buffer = await file.arrayBuffer();
            const pageDataUrls = await renderPdfPagesToDataUrls(
              buffer,
              Math.max(1, 12 - expandedPages.length)
            );
            if (pageDataUrls.length > 0) {
              const baseName = file.name.replace(/\.pdf$/i, "");
              pageDataUrls.forEach((pgUrl, pgIdx) => {
                const b64 = extractBase64FromDataUrl(pgUrl);
                if (!b64) return;
                expandedPages.push({
                  id: `scan-pg-${Date.now()}-${fileIdx}-${pgIdx}-${Math.random()
                    .toString(36)
                    .slice(2, 6)}`,
                  name: `${baseName} · Page ${pgIdx + 1}`,
                  mimeType: "image/jpeg",
                  base64: b64,
                  dataUrl: pgUrl,
                  isPdf: false,
                  sizeLabel: formatBytesLabel(file.size),
                });
              });
              continue;
            }
          } catch {
            // Fall back to direct PDF payload below
          }
        }

        const parsedSingle = await new Promise<UploadedScanPage | null>(
          (resolve) => {
            const reader = new FileReader();
            reader.onload = () => {
              const dataUrl =
                typeof reader.result === "string" ? reader.result : "";
              const base64 = extractBase64FromDataUrl(dataUrl);
              if (!base64) return resolve(null);
              const detectedPdf = isPdf || base64.startsWith("JVBERi0");
              resolve({
                id: `scan-pg-${Date.now()}-${fileIdx}-${Math.random()
                  .toString(36)
                  .slice(2, 6)}`,
                name: file.name,
                mimeType: detectedPdf
                  ? "application/pdf"
                  : file.type.startsWith("image/")
                    ? file.type
                    : "image/jpeg",
                base64,
                dataUrl,
                isPdf: detectedPdf,
                sizeLabel: formatBytesLabel(file.size),
              });
            };
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(file);
          }
        );

        if (parsedSingle) expandedPages.push(parsedSingle);
      }

      const capped = expandedPages.slice(0, 12);
      if (capped.length === 0) return;
      setUploadedPages(capped);
      void runAiScan(capped);
    },
    [runAiScan]
  );

  const carouselPages = useMemo<AgentScanPageItem[]>(() => {
    const totalCount = Math.max(uploadedPages.length, pageMarkdowns.length);
    if (totalCount === 0) return [];

    return Array.from({ length: totalCount }, (_, i) => {
      const up = uploadedPages[i] ?? uploadedPages[uploadedPages.length - 1];
      const realText = pageMarkdowns[i] ?? "";

      let livePreviewText = realText;
      if (phase === "scanning") {
        const revealedChars = Math.max(
          32,
          Math.round((simProgress / 100) * 320)
        );
        const header = `${up?.name || `Page ${i + 1}`}\n\n`;
        const demoBody = formatPlainTextOffline(LIVE_SCAN_PREVIEW_LINES.join("\n"));
        livePreviewText = (header + demoBody).slice(0, revealedChars);
      } else {
        livePreviewText = formatPlainTextOffline(realText);
      }

      const lettersCount =
        phase === "scanning"
          ? Math.max(24, Math.round(simLetters / Math.max(1, totalCount)))
          : formatPlainTextOffline(realText).replace(/\s+/g, "").length;

      return {
        id: `${up?.id || "pg"}-${i}`,
        pageNumber: i + 1,
        totalPages: totalCount,
        label: `Page ${i + 1}`,
        fileName: up?.name || `Page ${i + 1}`,
        previewUrl: up?.dataUrl,
        isPdf: Boolean(up?.isPdf),
        sizeLabel: up?.sizeLabel,
        transcribedText: livePreviewText || "Analyse du contenu en cours…",
        letterCount: lettersCount,
        notes: [
          `Page ${i + 1} / ${totalCount}`,
          `${lettersCount.toLocaleString("fr-FR")} lettres`,
        ],
      };
    });
  }, [pageMarkdowns, phase, simLetters, simProgress, uploadedPages]);

  const combinedMarkdown = useMemo(() => {
    const cleaned = pageMarkdowns
      .map((p) => formatMarkdownDocumentOffline(p))
      .filter(Boolean);
    if (cleaned.length > 0) {
      return cleaned.join("\n\n");
    }
    return formatMarkdownDocumentOffline(
      scanResult?.markdownContent || scanResult?.summary || ""
    );
  }, [pageMarkdowns, scanResult]);

  const handleRestorePendingScan = () => {
    if (!pendingScanPrompt) return;
    setDocTitle(pendingScanPrompt.title);
    setPageMarkdowns(pendingScanPrompt.pageMarkdowns);
    setScanResult({
      title: pendingScanPrompt.title,
      subject: pendingScanPrompt.subject,
      chapter: pendingScanPrompt.chapter,
      summary: pendingScanPrompt.summary,
      plainTranscription: pendingScanPrompt.pageMarkdowns.join("\n\n"),
      markdownContent: pendingScanPrompt.pageMarkdowns.join("\n\n"),
      pageTranscriptions: pendingScanPrompt.pageMarkdowns,
      keyPoints: [],
      keyFormulas: [],
      traps: [],
      errorsAndTips: [],
      aiContextPrompt: "",
      layoutZones: [],
      detectedDiagrams: [],
    });
    setPendingScanPrompt(null);
    setSimProgress(100);
    setSimLetters(
      pendingScanPrompt.pageMarkdowns.join("").replace(/\s+/g, "").length
    );
    setPhase("ready");
  };

  const handleDiscardPendingScan = () => {
    clearPendingScan();
    setPendingScanPrompt(null);
  };

  const handleOpenDocument = async () => {
    if (!scanResult || openingReader) return;
    setOpeningReader(true);
    try {
      const cleanTitle =
        docTitle.trim() || scanResult.title || "Document structuré";
      const targetSubject =
        initialSubjectName || scanResult.subject || "Général";
      const targetChapter =
        initialChapterTitle || scanResult.chapter || "Documents scannés";

      const bundle = await exportScannedBundle({
        title: cleanTitle,
        mode: "digital",
        format: "pdf",
        markdown: combinedMarkdown,
        pages: [],
        enhanceMode: "original",
        download: false,
      });
      const srcUrl = URL.createObjectURL(bundle.blob);
      const dataUrl = await blobToDataUrl(bundle.blob);
      // Keep pending scan recoverable until user explicitly saves or deletes it
      onClose();
      onOpenPdfReader({
        src: srcUrl,
        fileName: bundle.fileName,
        dataUrl,
        subjectName: targetSubject,
        chapterLabel: targetChapter,
        sourceSummary: combinedMarkdown,
        isUnsavedScan: true,
      });
    } finally {
      setOpeningReader(false);
    }
  };

  if (!open) return null;

  const borderCls = isLight ? "border-black/10" : "border-white/12";
  const surfaceCls = isLight ? "bg-white" : "bg-[#15171e]";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Déposer le document à scanner"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragOver(false);
        if (e.dataTransfer?.files?.length) {
          void ingestFiles(e.dataTransfer.files);
        }
      }}
      className="fixed inset-0 z-50 flex h-screen w-screen flex-col overflow-hidden bg-[var(--background)] text-[var(--foreground)]"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,application/pdf,.pdf"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            void ingestFiles(e.target.files);
          }
          e.target.value = "";
        }}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            void ingestFiles(e.target.files);
          }
          e.target.value = "";
        }}
      />

      {/* Minimal Floating Close Button */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Fermer"
        className={`fixed top-5 right-5 z-30 flex size-10 cursor-pointer items-center justify-center rounded-full border backdrop-blur-xl transition-transform hover:scale-105 ${borderCls} ${
          isLight
            ? "bg-white/90 text-[#12141a] shadow-md"
            : "bg-[#16161b]/90 text-white shadow-lg"
        }`}
      >
        <X className="size-4" />
      </button>

      {/* Main Content Area */}
      <div className="no-scrollbar relative flex flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-8 sm:px-8">
        {phase === "drop" && pendingScanPrompt && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            className={`flex w-full max-w-lg flex-col items-center rounded-[26px] border p-7 text-center shadow-2xl ${borderCls} ${surfaceCls}`}
          >
            <div
              className="mb-4 flex size-14 items-center justify-center rounded-2xl"
              style={{
                backgroundColor: `${effectiveAccent}1f`,
                color: effectiveAccent,
              }}
            >
              <FileText className="size-7" />
            </div>
            <h2 className="text-lg font-bold tracking-tight">
              Document scanné précédent retrouvé
            </h2>
            <p className="mt-1.5 text-sm text-[var(--foreground-muted)]">
              Souhaitez-vous garder{" "}
              <strong className="font-semibold text-[var(--foreground)]">
                {pendingScanPrompt.title}
              </strong>{" "}
              ({pendingScanPrompt.pageMarkdowns.length} page
              {pendingScanPrompt.pageMarkdowns.length > 1 ? "s" : ""}) ou le
              supprimer avant d&apos;en scanner un nouveau ?
            </p>
            <div className="mt-6 flex w-full flex-col gap-2.5 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={handleRestorePendingScan}
                style={{ backgroundColor: effectiveAccent, color: buttonInk }}
                className="inline-flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full px-6 text-sm font-bold shadow-lg transition-transform hover:scale-[1.02] active:scale-[0.98]"
              >
                <CheckCircle2 className="size-4" />
                <span>Garder le document</span>
              </button>
              <button
                type="button"
                onClick={handleDiscardPendingScan}
                className={`inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full border px-5 text-sm font-medium transition-colors ${borderCls} text-[var(--foreground-muted)] hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-500`}
              >
                <Trash2 className="size-4" />
                <span>Supprimer</span>
              </button>
            </div>
          </motion.div>
        )}

        {phase === "drop" && !pendingScanPrompt && (
          <div
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            style={isDragOver ? { borderColor: effectiveAccent } : undefined}
            className={`group flex w-full max-w-2xl cursor-pointer flex-col items-center justify-center rounded-[28px] border-2 border-dashed px-6 py-16 text-center transition-all sm:px-12 sm:py-24 ${
              isDragOver
                ? "scale-[1.01] bg-[var(--surface-elevated)] shadow-2xl"
                : `${borderCls} ${surfaceCls} hover:border-[var(--border-strong)]`
            }`}
          >
            <div
              className="mb-5 flex size-16 items-center justify-center rounded-2xl transition-transform group-hover:scale-105"
              style={{
                backgroundColor: `${effectiveAccent}1f`,
                color: effectiveAccent,
              }}
            >
              <UploadCloud className="size-8" />
            </div>

            <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
              Déposer le document à scanner
            </h2>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <span
                style={{ backgroundColor: effectiveAccent, color: buttonInk }}
                className="inline-flex size-11 items-center justify-center rounded-full shadow-md transition-transform group-hover:scale-105"
              >
                <Plus className="size-5" />
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  cameraInputRef.current?.click();
                }}
                className={`inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-xs font-semibold transition-colors hover:bg-[var(--surface-elevated)] ${borderCls} ${surfaceCls}`}
              >
                <Camera className="size-4" />
                <span>Prendre en photo</span>
              </button>
            </div>
          </div>
        )}

        {phase !== "drop" && (
          <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-5">
            <div className="relative w-full overflow-hidden rounded-[22px] border border-[var(--border-subtle)] shadow-lg">
              <AgentScanCarousel
                pages={carouselPages}
                counterLabel={
                  phase === "ready"
                    ? "Analyse terminée"
                    : "Retranscription en direct"
                }
                isScanning={phase === "scanning"}
                paused={phase === "ready" || phase === "error"}
                liveLettersCount={
                  phase === "scanning" ? simLetters : totalTranscribedLetters
                }
                livePercent={phase === "scanning" ? simProgress : 100}
                accent="#d8fc3b"
                height="clamp(420px, 62vh, 600px)"
                isLight={isLight}
              />

              {phase === "scanning" && (
                <div className="pointer-events-none absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full border border-white/15 bg-black/75 px-3.5 py-1.5 text-[11px] font-medium text-white backdrop-blur-md">
                  <Loader2 className="size-3.5 animate-spin text-[#d8fc3b]" />
                  <span>
                    Analyse de {uploadedPages.length} page
                    {uploadedPages.length > 1 ? "s" : ""}…
                  </span>
                </div>
              )}
              <AnimatePresence>
                {showCompletionBurst && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.25 }}
                    className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/35 backdrop-blur-[2px]"
                  >
                    <motion.div
                      initial={{ scale: 0.55, opacity: 0 }}
                      animate={{ scale: [0.55, 1.08, 1], opacity: 1 }}
                      exit={{ scale: 1.12, opacity: 0 }}
                      transition={{ duration: 0.55, ease: "easeOut" }}
                      className="flex flex-col items-center gap-2 rounded-3xl border border-emerald-400/40 bg-[#101418]/90 px-7 py-5 text-white shadow-2xl"
                    >
                      <CheckCircle2 className="size-12 text-emerald-400" />
                      <span className="text-sm font-bold tracking-tight">
                        Analyse terminée
                      </span>
                    </motion.div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {phase === "error" && (
              <div className="flex w-full max-w-xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-500">
                <div className="flex items-center gap-2.5">
                  <AlertTriangle className="size-4 shrink-0" />
                  <span>{errorMsg || "Une erreur est survenue."}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void runAiScan(uploadedPages)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-600"
                >
                  <RefreshCw className="size-3.5" />
                  <span>Réessayer</span>
                </button>
              </div>
            )}

            {phase === "ready" && scanResult && (
              <div className="flex flex-col items-center gap-3">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-3.5 py-1 text-xs font-semibold text-emerald-500">
                  <CheckCircle2 className="size-3.5" />
                  <span>Analyse terminée</span>
                </div>

                <button
                  type="button"
                  disabled={openingReader}
                  onClick={() => void handleOpenDocument()}
                  style={{ backgroundColor: effectiveAccent, color: buttonInk }}
                  className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full px-7 text-sm font-bold shadow-lg transition-transform hover:scale-[1.02] active:scale-[0.99] disabled:opacity-60"
                >
                  {openingReader ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <ArrowUpRight className="size-4" />
                  )}
                  <span>Ouvrir le document</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {isDragOver && (
        <div className="pointer-events-none fixed inset-0 z-60 flex items-center justify-center bg-black/50 backdrop-blur-xs">
          <div className="rounded-3xl border-2 border-dashed border-[#d8fc3b] bg-[#14161c]/95 px-8 py-6 text-center text-white shadow-2xl">
            <UploadCloud className="mx-auto mb-2 size-8 text-[#d8fc3b]" />
            <div className="text-sm font-bold">Déposer le document à scanner</div>
          </div>
        </div>
      )}
    </div>
  );
};
