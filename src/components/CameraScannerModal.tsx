"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  Crop,
  Download,
  ExternalLink,
  FileText,
  FileType,
  FolderOpen,
  Image as ImageIcon,
  ImagePlus,
  Layers,
  Loader2,
  PenLine,
  Plus,
  RotateCcw,
  ScanLine,
  Send,
  Sparkles,
  SwitchCamera,
  Volume2,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { ThinkingOrb } from "thinking-orbs";
import { type AttachedFile } from "../types/chat";
import { AudioTrackPanel } from "./AudioTrackPanel";
import { FullscreenPdfWorkspace } from "./FullscreenPdfWorkspace";
import {
  addCourseDocumentToSubject,
  loadSubjects,
  type SubjectFolder,
} from "./SubjectsManager";
import {
  loadRevisionSheets,
  saveRevisionSheets,
  type RevisionSheet,
  type RevisionSheetSection,
} from "../types/learningSpace";
import {
  enhanceScanImage,
  exportScannedBundle,
  type ScannedPage,
  type ScannerExportFormat,
} from "../lib/scannerExport";
import { queryPermissionStatus, requestCameraPermission } from "../lib/permissions";
import { scanDocument } from "../lib/scanDocument";

interface CameraScannerModalProps {
  open: boolean;
  accentRgb: string;
  accentHex?: string;
  themeMode?: "light" | "dark";
  onClose: () => void;
  onAttach: (file: AttachedFile) => void;
  onScanAndSend: (file: AttachedFile) => void;
  onOpenSubjects?: () => void;
  onOpenLearningFiches?: () => void;
}

type ScanIntent = "exercise" | "course";
type ScannerStep = "intent" | "capture" | "process" | "destination" | "place" | "done";
type ProcessMode = "digital" | "image";
type DestinationKind = "subjects" | "fiches";
type ScanEngineMode = "transcribe" | "analyze";

interface TranscribedResult {
  title: string;
  subject: string;
  chapter: string;
  summary: string;
  markdownContent: string;
  keyPoints: string[];
  keyFormulas: string[];
  traps: string[];
  errorsAndTips?: string[];
  layoutZones?: Array<{ kind: string; label: string; content: string }>;
  detectedDiagrams?: Array<{ title: string; type: string; description: string }>;
}

interface ScanDownloadHistoryItem {
  id: string;
  title: string;
  format: ScannerExportFormat;
  intent: ScanIntent;
  pageCount: number;
  createdAt: number;
}

interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const SCAN_HISTORY_STORAGE_KEY = "xelup_scan_download_history_v1";

function recordScanDownloadHistory(item: Omit<ScanDownloadHistoryItem, "id" | "createdAt">): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(SCAN_HISTORY_STORAGE_KEY);
    const prev = raw ? (JSON.parse(raw) as ScanDownloadHistoryItem[]) : [];
    const next: ScanDownloadHistoryItem[] = [
      {
        ...item,
        id: `scan-dl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: Date.now(),
      },
      ...(Array.isArray(prev) ? prev : []),
    ].slice(0, 40);
    window.localStorage.setItem(SCAN_HISTORY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage limits
  }
}

const DOWNLOAD_FORMATS: Array<{
  id: ScannerExportFormat;
  label: string;
  icon: typeof FileText;
  colorCls: string;
}> = [
  { id: "pdf", label: "PDF", icon: FileText, colorCls: "text-rose-500" },
  { id: "docx", label: "DOC", icon: FileType, colorCls: "text-sky-500" },
  { id: "jpg", label: "JPG", icon: ImageIcon, colorCls: "text-amber-500" },
  { id: "png", label: "PNG", icon: ImageIcon, colorCls: "text-emerald-500" },
];

function getContrastingInk(hex: string): string {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  if (full.length !== 6) return "#ffffff";
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  return luma > 180 ? "#0c0d10" : "#ffffff";
}

function createPageFromDataUrl(
  rawDataUrl: string,
  fileName?: string,
  explicitMimeType?: string
): ScannedPage {
  const base64 = (
    rawDataUrl.includes(",") ? rawDataUrl.split(",")[1] || "" : rawDataUrl
  ).replace(/\s+/g, "");
  const mimeMatch = rawDataUrl.match(/^data:([^;]+);/i);
  const candidateMime = (explicitMimeType || mimeMatch?.[1] || "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  const isPdf =
    candidateMime.includes("pdf") ||
    Boolean(fileName && fileName.toLowerCase().endsWith(".pdf")) ||
    base64.startsWith("JVBERi0");
  const mimeType = isPdf
    ? "application/pdf"
    : candidateMime.startsWith("image/")
      ? candidateMime
      : "image/jpeg";
  const normalizedDataUrl = `data:${mimeType};base64,${base64}`;
  return {
    id: `pg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    dataUrl: normalizedDataUrl,
    mimeType,
    base64,
    name: fileName,
  };
}

function pageToAttachedFile(page: ScannedPage, index = 0): AttachedFile {
  const now = new Date();
  const stamp = `${now.getHours().toString().padStart(2, "0")}h${now
    .getMinutes()
    .toString()
    .padStart(2, "0")}`;
  const isPdf = page.mimeType === "application/pdf";
  const fallbackName = isPdf
    ? index === 0
      ? `Document-${stamp}.pdf`
      : `Document-${stamp}-p${index + 1}.pdf`
    : index === 0
      ? `Scan-${stamp}.jpg`
      : `Scan-${stamp}-p${index + 1}.jpg`;
  return {
    id: `scan-${Date.now()}-${index}`,
    name: page.name || fallbackName,
    mimeType: page.mimeType,
    dataUrl: page.dataUrl,
    base64: page.base64,
  };
}

function parseMarkdownToSections(markdown: string): RevisionSheetSection[] {
  const trimmed = markdown.trim();
  if (!trimmed) return [];
  const blocks = trimmed.split(/(?=^#{1,3}\s+)/m).filter((b) => b.trim());
  if (blocks.length <= 1) {
    return [
      {
        id: "sec-scan-0",
        heading: "Contenu numérisé",
        content: trimmed,
      },
    ];
  }
  return blocks.slice(0, 12).map((block, idx) => {
    const match = block.match(/^#{1,3}\s+(.+)\n?([\s\S]*)$/);
    return {
      id: `sec-scan-${idx}`,
      heading: match?.[1]?.trim() || `Partie ${idx + 1}`,
      content: (match?.[2] ?? block).trim(),
    };
  });
}

function defaultScanTitle(intent: ScanIntent = "course"): string {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${intent === "exercise" ? "Exercice" : "Cours"} du ${dd}/${mm} (${hh}h${min})`;
}

/**
 * Interactive pointer-driven crop & resize tool supporting mouse, touch, and stylus.
 */
function InlinePhotoCropper({
  page,
  accentHex,
  buttonInk,
  onApply,
  onCancel,
}: {
  page: ScannedPage;
  accentHex: string;
  buttonInk: string;
  onApply: (nextDataUrl: string) => void;
  onCancel: () => void;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const [crop, setCrop] = useState<CropRect>({ x: 0.06, y: 0.06, w: 0.88, h: 0.88 });
  const dragRef = useRef<{
    mode: "move" | "nw" | "ne" | "sw" | "se";
    startX: number;
    startY: number;
    origin: CropRect;
  } | null>(null);
  const [applying, setApplying] = useState(false);

  const startDrag = (
    e: React.PointerEvent,
    mode: "move" | "nw" | "ne" | "sw" | "se"
  ) => {
    e.stopPropagation();
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    dragRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      origin: { ...crop },
    };
  };

  const handleMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    const rect = stageRef.current?.getBoundingClientRect();
    if (!drag || !rect || rect.width < 1 || rect.height < 1) return;
    const dx = (e.clientX - drag.startX) / rect.width;
    const dy = (e.clientY - drag.startY) / rect.height;
    const o = drag.origin;
    const minSize = 0.14;

    if (drag.mode === "move") {
      setCrop({
        x: Math.max(0, Math.min(1 - o.w, o.x + dx)),
        y: Math.max(0, Math.min(1 - o.h, o.y + dy)),
        w: o.w,
        h: o.h,
      });
      return;
    }

    let left = o.x;
    let top = o.y;
    let right = o.x + o.w;
    let bottom = o.y + o.h;

    if (drag.mode === "nw" || drag.mode === "sw") {
      left = Math.max(0, Math.min(right - minSize, o.x + dx));
    }
    if (drag.mode === "ne" || drag.mode === "se") {
      right = Math.min(1, Math.max(left + minSize, o.x + o.w + dx));
    }
    if (drag.mode === "nw" || drag.mode === "ne") {
      top = Math.max(0, Math.min(bottom - minSize, o.y + dy));
    }
    if (drag.mode === "sw" || drag.mode === "se") {
      bottom = Math.min(1, Math.max(top + minSize, o.y + o.h + dy));
    }

    setCrop({ x: left, y: top, w: right - left, h: bottom - top });
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  const handleApplyCrop = () => {
    const img = imgRef.current;
    if (!img || !img.naturalWidth || !img.naturalHeight) return;
    setApplying(true);
    try {
      const sx = Math.round(crop.x * img.naturalWidth);
      const sy = Math.round(crop.y * img.naturalHeight);
      const sw = Math.max(16, Math.round(crop.w * img.naturalWidth));
      const sh = Math.max(16, Math.round(crop.h * img.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = sw;
      canvas.height = sh;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      const outUrl = canvas.toDataURL("image/jpeg", 0.92);
      onApply(outUrl);
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="flex h-full flex-col gap-3 p-4">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-[var(--foreground)]">
          Redimensionner la photo
        </span>
        <button
          type="button"
          onClick={() => setCrop({ x: 0, y: 0, w: 1, h: 1 })}
          className="cursor-pointer text-xs font-medium text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
        >
          Réinitialiser
        </button>
      </div>

      <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-2xl bg-black/90 p-3">
        <div
          ref={stageRef}
          onPointerMove={handleMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          className="relative max-h-full max-w-full touch-none select-none overflow-hidden"
        >
          <img
            ref={imgRef}
            src={page.dataUrl}
            alt="Recadrage"
            draggable={false}
            className="block max-h-[52vh] w-auto max-w-full object-contain opacity-45"
          />

          {/* Bright cropped viewport */}
          <div
            onPointerDown={(e) => startDrag(e, "move")}
            style={{
              left: `${crop.x * 100}%`,
              top: `${crop.y * 100}%`,
              width: `${crop.w * 100}%`,
              height: `${crop.h * 100}%`,
              borderColor: accentHex,
              boxShadow: "0 0 0 9999px rgba(0,0,0,0.45)",
            }}
            className="absolute cursor-move border-2"
          >
            {/* Subtle rule-of-thirds guides */}
            <div className="pointer-events-none absolute inset-x-0 top-1/3 h-px bg-white/25" />
            <div className="pointer-events-none absolute inset-x-0 top-2/3 h-px bg-white/25" />
            <div className="pointer-events-none absolute inset-y-0 left-1/3 w-px bg-white/25" />
            <div className="pointer-events-none absolute inset-y-0 left-2/3 w-px bg-white/25" />

            {(["nw", "ne", "sw", "se"] as const).map((corner) => (
              <div
                key={corner}
                onPointerDown={(e) => startDrag(e, corner)}
                style={{ backgroundColor: accentHex }}
                className={`absolute size-4 rounded-full border-2 border-white shadow-md ${
                  corner === "nw"
                    ? "-left-2 -top-2 cursor-nwse-resize"
                    : corner === "ne"
                      ? "-right-2 -top-2 cursor-nesw-resize"
                      : corner === "sw"
                        ? "-bottom-2 -left-2 cursor-nesw-resize"
                        : "-bottom-2 -right-2 cursor-nwse-resize"
                }`}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-4 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-subtle)]"
        >
          Annuler
        </button>
        <button
          type="button"
          disabled={applying}
          onClick={handleApplyCrop}
          style={{ backgroundColor: accentHex, color: buttonInk }}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-5 text-xs font-semibold shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          <Check className="size-3.5" />
          Appliquer
        </button>
      </div>
    </div>
  );
}

export function CameraScannerModal({
  open,
  accentRgb,
  accentHex = "#38bdf8",
  themeMode = "dark",
  onClose,
  onAttach,
  onScanAndSend: _onScanAndSend,
  onOpenSubjects,
  onOpenLearningFiches,
}: CameraScannerModalProps) {
  const buttonInk = useMemo(() => getContrastingInk(accentHex), [accentHex]);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const ocrTimerRef = useRef<number | null>(null);
  const downloadMenuRef = useRef<HTMLDivElement>(null);

  const [scanIntent, setScanIntent] = useState<ScanIntent>("course");
  const [step, setStep] = useState<ScannerStep>("intent");
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [isStarting, setIsStarting] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [captureFlash, setCaptureFlash] = useState(false);

  const [pages, setPages] = useState<ScannedPage[]>([]);
  const [croppingPageId, setCroppingPageId] = useState<string | null>(null);
  const [processMode, setProcessMode] = useState<ProcessMode>("digital");
  const [scanEngineMode, setScanEngineMode] = useState<ScanEngineMode>("transcribe");
  const [showEditText, setShowEditText] = useState(false);
  const [scannerAudioOpen, setScannerAudioOpen] = useState(false);
  const [scannerPdfReader, setScannerPdfReader] = useState<{
    src: string;
    fileName: string;
  } | null>(null);
  const [openingScannerPdf, setOpeningScannerPdf] = useState(false);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [enhanceMode, setEnhanceMode] = useState<"original" | "document">("document");

  const [isTranscribing, setIsTranscribing] = useState(false);
  const [ocrPercent, setOcrPercent] = useState(0);
  const [scanNotice, setScanNotice] = useState<string | null>(null);
  const [transcribeCompleting, setTranscribeCompleting] = useState(false);
  const [transcribeError, setTranscribeError] = useState<string | null>(null);
  const [transcription, setTranscription] = useState<TranscribedResult | null>(null);
  const [docTitle, setDocTitle] = useState("");
  const [editedMarkdown, setEditedMarkdown] = useState("");

  const [destination, setDestination] = useState<DestinationKind>("subjects");
  const [subjects, setSubjects] = useState<SubjectFolder[]>([]);
  const [selectedSubjectName, setSelectedSubjectName] = useState("");
  const [selectedChapter, setSelectedChapter] = useState("");
  const [newChapterMode, setNewChapterMode] = useState(false);
  const [newChapterTitle, setNewChapterTitle] = useState("");
  const [docKind, setDocKind] = useState<"course" | "exercise">("course");

  const [isDownloading, setIsDownloading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [savedSummaryLabel, setSavedSummaryLabel] = useState("");

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
  }, []);

  const resetAll = useCallback(() => {
    if (ocrTimerRef.current) {
      window.clearTimeout(ocrTimerRef.current);
      ocrTimerRef.current = null;
    }
    setScanIntent("course");
    setStep("intent");
    setPages([]);
    setCroppingPageId(null);
    setProcessMode("digital");
    setScanEngineMode("transcribe");
    setShowEditText(false);
    setScannerAudioOpen(false);
    setDownloadMenuOpen(false);
    setScannerPdfReader((prev) => {
      if (prev?.src) URL.revokeObjectURL(prev.src);
      return null;
    });
    setEnhanceMode("document");
    setIsTranscribing(false);
    setTranscribeCompleting(false);
    setTranscribeError(null);
    setTranscription(null);
    setDocTitle("");
    setEditedMarkdown("");
    setDestination("subjects");
    setNewChapterMode(false);
    setNewChapterTitle("");
    setDocKind("course");
    setSavedSummaryLabel("");
    setCameraError(null);
  }, []);

  useEffect(() => {
    if (!open) {
      stopStream();
      if (ocrTimerRef.current) {
        window.clearTimeout(ocrTimerRef.current);
        ocrTimerRef.current = null;
      }
      return;
    }
    const loaded = loadSubjects();
    setSubjects(loaded);
    if (loaded.length > 0 && !selectedSubjectName) {
      setSelectedSubjectName(loaded[0].name);
      setSelectedChapter(loaded[0].chapters[0]?.title ?? "");
    }
    resetAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!downloadMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        downloadMenuRef.current &&
        !downloadMenuRef.current.contains(e.target as Node)
      ) {
        setDownloadMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [downloadMenuOpen]);

  const startCamera = useCallback(
    async (mode: "environment" | "user") => {
      stopStream();
      setIsStarting(true);
      setCameraError(null);
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setCameraError(
          "Caméra indisponible sur cet appareil. Importez vos photos depuis la galerie."
        );
        setIsStarting(false);
        return;
      }
      const status = await queryPermissionStatus("camera");
      if (status === "unsupported") {
        setCameraError(
          "Aucune caméra détectée sur cet appareil. Importez vos photos depuis la galerie."
        );
        setIsStarting(false);
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setCameraReady(true);
      } catch (err) {
        const name = err instanceof DOMException ? err.name : "";
        const denied =
          name === "NotAllowedError" ||
          name === "PermissionDeniedError" ||
          name === "SecurityError";
        setCameraError(
          denied
            ? "Accès à la caméra refusé. Autorisez la caméra dans les réglages du navigateur, puis appuyez sur Réessayer."
            : "Impossible d'activer la caméra. Importez vos pages depuis la galerie."
        );
      } finally {
        setIsStarting(false);
      }
    },
    [stopStream]
  );

  useEffect(() => {
    if (open && step === "capture" && !croppingPageId) {
      void startCamera(facingMode);
    } else {
      stopStream();
    }
  }, [open, step, facingMode, croppingPageId, startCamera, stopStream]);

  const activeSubjectObj = useMemo(
    () =>
      subjects.find((s) => s.name === selectedSubjectName) ??
      subjects[0] ??
      null,
    [subjects, selectedSubjectName]
  );

  useEffect(() => {
    if (!activeSubjectObj) return;
    if (
      !selectedChapter ||
      !activeSubjectObj.chapters.some((c) => c.title === selectedChapter)
    ) {
      setSelectedChapter(activeSubjectObj.chapters[0]?.title ?? "");
    }
  }, [activeSubjectObj, selectedChapter]);

  const handleSelectIntent = (intent: ScanIntent) => {
    setScanIntent(intent);
    setDocKind(intent);
    setDocTitle(defaultScanTitle(intent));
    if (intent === "exercise") {
      setProcessMode("image");
    }
    setStep("capture");
  };

  const handleCapturePage = () => {
    const video = videoRef.current;
    if (!video || !cameraReady) return;
    const w = video.videoWidth || 1280;
    const h = video.videoHeight || 960;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, w, h);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
    setPages((prev) => [...prev, createPageFromDataUrl(dataUrl)].slice(0, 12));
    setCaptureFlash(true);
    window.setTimeout(() => setCaptureFlash(false), 180);
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;

    files.slice(0, 12 - pages.length).forEach((file) => {
      const lowerName = file.name.toLowerCase();
      const isPdf =
        file.type.toLowerCase().includes("pdf") || lowerName.endsWith(".pdf");
      const isImage =
        file.type.startsWith("image/") ||
        /\.(png|jpe?g|webp|gif|heic)$/i.test(lowerName);
      if (!isImage && !isPdf) return;
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === "string" ? reader.result : "";
        if (result) {
          const nextPage = createPageFromDataUrl(
            result,
            file.name,
            isPdf ? "application/pdf" : file.type
          );
          setCameraError(null);
          setPages((prev) => [...prev, nextPage].slice(0, 12));
          if (isPdf && !docTitle.trim()) {
            setDocTitle(file.name.replace(/\.pdf$/i, ""));
          }
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const handleRemovePage = (id: string) => {
    setPages((prev) => prev.filter((p) => p.id !== id));
    if (croppingPageId === id) setCroppingPageId(null);
  };

  const handleApplyCrop = (pageId: string, nextDataUrl: string) => {
    const base64 = (
      nextDataUrl.includes(",") ? nextDataUrl.split(",")[1] || "" : nextDataUrl
    ).replace(/\s+/g, "");
    setPages((prev) =>
      prev.map((p) =>
        p.id === pageId
          ? { ...p, dataUrl: nextDataUrl, mimeType: "image/jpeg", base64 }
          : p
      )
    );
    setCroppingPageId(null);
  };

  const runOcrTranscription = async () => {
    if (pages.length === 0 || isTranscribing) return;
    setTranscribeError(null);
    setScanNotice(null);
    setOcrPercent(0);
    setIsTranscribing(true);
    setTranscribeCompleting(false);
    try {
      const data = await scanDocument(pages, {
        route: "/api/scanner/transcribe",
        onProgress: (share) => setOcrPercent(Math.round(share * 100)),
        body: {
          mode: scanEngineMode,
          complexity: "complex",
          subjectDomain: "all",
          documentType:
            scanIntent === "exercise" ? "exercises" : "full_course",
          titleHint: docTitle.trim(),
        },
      });
      setScanNotice(data.notice ?? null);

      const result: TranscribedResult = {
        title: String(data.title || docTitle || defaultScanTitle(scanIntent)),
        subject: String(data.subject || ""),
        chapter: String(data.chapter || ""),
        summary: String(data.summary || ""),
        markdownContent: String(data.markdownContent || ""),
        keyPoints: Array.isArray(data.keyPoints)
          ? data.keyPoints.map(String)
          : [],
        keyFormulas: Array.isArray(data.keyFormulas)
          ? data.keyFormulas.map(String)
          : [],
        traps: Array.isArray(data.traps) ? data.traps.map(String) : [],
        errorsAndTips: Array.isArray(data.errorsAndTips)
          ? data.errorsAndTips.map(String)
          : [],
        layoutZones: Array.isArray(data.layoutZones) ? data.layoutZones : [],
        detectedDiagrams: Array.isArray(data.detectedDiagrams)
          ? data.detectedDiagrams
          : [],
      };

      setTranscribeCompleting(true);
      ocrTimerRef.current = window.setTimeout(() => {
        setTranscription(result);
        if (!docTitle.trim() || docTitle.startsWith("Cours du ") || docTitle.startsWith("Exercice du ")) {
          setDocTitle(result.title);
        }
        setEditedMarkdown(result.markdownContent);
        if (result.subject) {
          const match = subjects.find((s) =>
            s.name
              .toLowerCase()
              .includes(result.subject.toLowerCase().split(" ")[0] || "")
          );
          if (match) setSelectedSubjectName(match.name);
        }
        if (result.chapter) {
          setNewChapterTitle(result.chapter);
        }
        setTranscribeCompleting(false);
        setIsTranscribing(false);
      }, 900);
    } catch (err) {
      setTranscribeCompleting(false);
      setIsTranscribing(false);
      setTranscribeError(
        err instanceof Error
          ? err.message
          : "Erreur pendant la transcription du scan."
      );
    }
  };

  const handleDownloadFormat = async (format: ScannerExportFormat) => {
    if (pages.length === 0 || isDownloading) return;
    setDownloadMenuOpen(false);
    setIsDownloading(true);
    try {
      const isImageFmt = format === "jpg" || format === "png";
      const effectiveMode: ProcessMode =
        isImageFmt || !editedMarkdown.trim() ? "image" : processMode;
      const cleanTitle = docTitle.trim() || defaultScanTitle(scanIntent);
      await exportScannedBundle({
        title: cleanTitle,
        mode: effectiveMode,
        format,
        markdown: effectiveMode === "digital" ? editedMarkdown : undefined,
        pages,
        enhanceMode,
        download: true,
      });
      recordScanDownloadHistory({
        title: cleanTitle,
        format,
        intent: scanIntent,
        pageCount: pages.length,
      });
    } finally {
      setIsDownloading(false);
    }
  };

  const handleSendExerciseToChat = () => {
    if (pages.length === 0) return;
    const cleanTitle = docTitle.trim() || defaultScanTitle("exercise");
    const first = pages[0];
    recordScanDownloadHistory({
      title: cleanTitle,
      format: first.mimeType === "application/pdf" ? "pdf" : "jpg",
      intent: "exercise",
      pageCount: pages.length,
    });
    onAttach({
      ...pageToAttachedFile(first, 0),
      name:
        first.mimeType === "application/pdf"
          ? `${cleanTitle}.pdf`
          : `${cleanTitle}.jpg`,
    });
    onClose();
  };

  const handleSaveToWorkspace = async () => {
    if (pages.length === 0 || isSaving) return;
    setIsSaving(true);
    try {
      const cleanTitle = docTitle.trim() || defaultScanTitle(scanIntent);
      const targetSubject =
        selectedSubjectName || subjects[0]?.name || "Général";
      const targetChapter = newChapterMode
        ? newChapterTitle.trim() || "Documents scannés"
        : selectedChapter.trim() || "Documents scannés";

      if (destination === "subjects") {
        let previewDataUrl: string | undefined;
        let savedMime: string | undefined;
        let savedExt = "PDF";
        let summaryText = "";

        if (processMode === "digital" && editedMarkdown.trim()) {
          summaryText = editedMarkdown.trim();
          try {
            const generated = await exportScannedBundle({
              title: cleanTitle,
              mode: "digital",
              format: "pdf",
              markdown: summaryText,
              pages,
              enhanceMode,
              download: false,
            });
            savedMime = generated.mimeType;
            previewDataUrl = await new Promise<string | undefined>((resolve) => {
              const reader = new FileReader();
              reader.onload = () =>
                resolve(
                  typeof reader.result === "string" ? reader.result : undefined
                );
              reader.onerror = () => resolve(undefined);
              reader.readAsDataURL(generated.blob);
            });
          } catch {
            savedMime = "application/pdf";
          }
        } else {
          const out = await enhanceScanImage(
            pages[0].dataUrl,
            enhanceMode,
            "image/jpeg",
            0.82
          );
          previewDataUrl = out.dataUrl;
          savedMime = out.mimeType;
          savedExt = "JPG";
          summaryText = `Document scanné (${pages.length} page${
            pages.length > 1 ? "s" : ""
          }).`;
        }

        addCourseDocumentToSubject(targetSubject, {
          name: cleanTitle,
          fileName: `${cleanTitle}.${savedExt.toLowerCase()}`,
          fileExtension: savedExt,
          mimeType: savedMime,
          dataUrl: previewDataUrl,
          summary: summaryText,
          chapterTitle: targetChapter,
          kind: docKind,
        });
        window.dispatchEvent(new CustomEvent("xelup-subjects-updated"));
        setSavedSummaryLabel(`${targetSubject} · ${targetChapter}`);
      } else {
        const now = Date.now();
        const sections =
          processMode === "digital" && editedMarkdown.trim()
            ? parseMarkdownToSections(editedMarkdown)
            : pages.map((_p, idx) => ({
                id: `sec-img-${now}-${idx}`,
                heading: `Page ${idx + 1}`,
                content: "Page scannée conservée en photo.",
              }));

        const sheet: RevisionSheet = {
          id: `sheet-scan-${now}`,
          title: cleanTitle,
          subject: targetSubject,
          chapter: targetChapter,
          level: "Général",
          summary:
            transcription?.summary ||
            (processMode === "digital"
              ? editedMarkdown.slice(0, 220)
              : `Fiche créée depuis un scan (${pages.length} page${pages.length > 1 ? "s" : ""}).`),
          keyFormulas: transcription?.keyFormulas ?? [],
          sections,
          traps: transcription?.traps ?? [],
          createdAt: now,
          updatedAt: now,
          isAiGenerated: processMode === "digital",
        };
        const existing = loadRevisionSheets();
        saveRevisionSheets([sheet, ...existing]);
        window.dispatchEvent(new CustomEvent("xelup-learning-updated"));
        setSavedSummaryLabel(`Fiches · ${targetSubject}`);
      }

      recordScanDownloadHistory({
        title: cleanTitle,
        format: processMode === "digital" ? "pdf" : "jpg",
        intent: scanIntent,
        pageCount: pages.length,
      });
      setStep("done");
    } finally {
      setIsSaving(false);
    }
  };

  if (!open) return null;

  const croppingPage = croppingPageId
    ? pages.find((p) => p.id === croppingPageId && p.mimeType !== "application/pdf") ?? null
    : null;
  const firstCroppablePage = pages.find((p) => p.mimeType !== "application/pdf") ?? null;

  const visibleSteps: Array<Exclude<ScannerStep, "done" | "intent">> =
    scanIntent === "exercise"
      ? ["capture", "process"]
      : ["capture", "process", "destination", "place"];
  const stepLabels: Record<Exclude<ScannerStep, "done" | "intent">, string> = {
    capture: "Scan",
    process: "Format",
    destination: "Espace",
    place: "Classement",
  };
  const currentStepIdx =
    step === "done"
      ? visibleSteps.length
      : step === "intent"
        ? -1
        : visibleSteps.indexOf(step);

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[120] flex items-center justify-center bg-black/55 p-2.5 backdrop-blur-md sm:p-5"
        role="dialog"
        aria-modal="true"
        aria-label="Scanner un document"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.97, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97, y: 10 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="relative flex max-h-[90vh] w-full max-w-[720px] flex-col overflow-hidden rounded-[26px] border border-[var(--border-subtle)] bg-[var(--background)] text-[var(--foreground)] shadow-2xl"
        >
          {/* Minimal Ergonomic Header */}
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <div
                className="flex size-8 shrink-0 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: `rgba(${accentRgb}, 0.14)`,
                  color: accentHex,
                }}
              >
                <ScanLine className="size-4" />
              </div>
              <div className="flex min-w-0 items-center gap-2.5">
                <h2 className="truncate text-sm font-semibold">
                  {step === "intent"
                    ? "Nouveau scan"
                    : scanIntent === "exercise"
                      ? "Scanner un exercice"
                      : "Scanner un cours"}
                </h2>
                {step !== "intent" && step !== "done" && (
                  <div className="hidden items-center gap-1.5 sm:flex">
                    {visibleSteps.map((s, idx) => {
                      const active = idx === currentStepIdx;
                      return (
                        <React.Fragment key={s}>
                          <span
                            className={`text-[11px] font-medium ${
                              active
                                ? "font-semibold"
                                : "text-[var(--foreground-muted)]/60"
                            }`}
                            style={active ? { color: accentHex } : undefined}
                          >
                            {stepLabels[s]}
                          </span>
                          {idx < visibleSteps.length - 1 && (
                            <span className="text-[var(--foreground-muted)]/35">
                              ·
                            </span>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--foreground-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
              aria-label="Fermer"
            >
              <X className="size-4" />
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,application/pdf,.pdf"
            multiple
            className="hidden"
            onChange={handleFileImport}
          />

          {/* Content area — airy, balanced, no unnecessary scrolling */}
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {/* STEP 0 : INTENT (Exercice vs Cours) */}
            {step === "intent" && (
              <div className="flex flex-col gap-5 p-6 sm:p-8">
                <div className="text-center">
                  <h3 className="text-lg font-semibold tracking-tight">
                    Quel est le but de ce scan ?
                  </h3>
                </div>

                <div className="mx-auto grid w-full max-w-lg grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => handleSelectIntent("exercise")}
                    className="group flex cursor-pointer flex-col items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-5 py-7 text-center transition-all hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]"
                  >
                    <div
                      className="flex size-12 items-center justify-center rounded-2xl transition-transform group-hover:scale-105"
                      style={{
                        backgroundColor: `rgba(${accentRgb}, 0.14)`,
                        color: accentHex,
                      }}
                    >
                      <PenLine className="size-5" />
                    </div>
                    <span className="text-sm font-semibold">Exercice</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectIntent("course")}
                    className="group flex cursor-pointer flex-col items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-5 py-7 text-center transition-all hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]"
                  >
                    <div
                      className="flex size-12 items-center justify-center rounded-2xl transition-transform group-hover:scale-105"
                      style={{
                        backgroundColor: `rgba(${accentRgb}, 0.14)`,
                        color: accentHex,
                      }}
                    >
                      <BookOpen className="size-5" />
                    </div>
                    <span className="text-sm font-semibold">Cours</span>
                  </button>
                </div>
              </div>
            )}

            {/* STEP 1 : CAPTURE + INLINE CROP/RESIZE */}
            {step === "capture" && croppingPage && (
              <InlinePhotoCropper
                page={croppingPage}
                accentHex={accentHex}
                buttonInk={buttonInk}
                onApply={(url) => handleApplyCrop(croppingPage.id, url)}
                onCancel={() => setCroppingPageId(null)}
              />
            )}

            {step === "capture" && !croppingPage && (
              <div className="flex flex-1 flex-col gap-3 p-3.5 sm:p-4">
                <div className="relative flex min-h-[260px] flex-1 items-center justify-center overflow-hidden rounded-2xl bg-black">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    autoPlay
                    className={`size-full object-cover transition-opacity duration-300 ${
                      cameraReady ? "opacity-100" : "opacity-0"
                    }`}
                  />

                  {cameraReady && (
                    <div className="pointer-events-none absolute inset-6 sm:inset-8">
                      <div
                        className="absolute left-0 top-0 size-7 rounded-tl-xl border-l-2 border-t-2"
                        style={{ borderColor: accentHex }}
                      />
                      <div
                        className="absolute right-0 top-0 size-7 rounded-tr-xl border-r-2 border-t-2"
                        style={{ borderColor: accentHex }}
                      />
                      <div
                        className="absolute bottom-0 left-0 size-7 rounded-bl-xl border-b-2 border-l-2"
                        style={{ borderColor: accentHex }}
                      />
                      <div
                        className="absolute bottom-0 right-0 size-7 rounded-br-xl border-b-2 border-r-2"
                        style={{ borderColor: accentHex }}
                      />
                    </div>
                  )}

                  {captureFlash && (
                    <div className="pointer-events-none absolute inset-0 bg-white/75" />
                  )}

                  {!cameraReady && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-white/85">
                      {isStarting ? (
                        <>
                          <Loader2
                            className="size-6 animate-spin"
                            style={{ color: accentHex }}
                          />
                          <p className="text-xs">Activation de la caméra…</p>
                        </>
                      ) : (
                        <>
                          <Camera className="size-8 opacity-45" />
                          <p className="max-w-sm text-xs leading-relaxed text-white/70">
                            {cameraError ||
                              "Prenez une photo ou importez un fichier."}
                          </p>
                          <div className="flex flex-wrap items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                await requestCameraPermission();
                                void startCamera(facingMode);
                              }}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/15"
                            >
                              <RotateCcw className="size-3.5" />
                              Réessayer
                            </button>
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              style={{ backgroundColor: accentHex, color: buttonInk }}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold hover:opacity-90"
                            >
                              <ImagePlus className="size-3.5" />
                              Importer
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {cameraReady && (
                    <button
                      type="button"
                      onClick={() =>
                        setFacingMode((m) =>
                          m === "environment" ? "user" : "environment"
                        )
                      }
                      className="absolute right-3 top-3 flex size-9 cursor-pointer items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md hover:bg-black/70"
                      title="Changer de caméra"
                    >
                      <SwitchCamera className="size-4" />
                    </button>
                  )}
                </div>

                {/* Strip with thumbnails (click to resize), Crop button, and Add button */}
                {pages.length > 0 && (
                  <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                    {pages.map((p, idx) => (
                      <div
                        key={p.id}
                        className="group relative h-14 w-11 shrink-0 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)]"
                      >
                        {p.mimeType === "application/pdf" ? (
                          <div className="flex size-full flex-col items-center justify-center bg-rose-500/12 text-rose-500">
                            <FileText className="size-4" />
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setCroppingPageId(p.id)}
                            className="size-full cursor-pointer"
                            title="Cliquer pour redimensionner"
                          >
                            <img
                              src={p.dataUrl}
                              alt={`Scan ${idx + 1}`}
                              className="size-full object-cover transition-transform group-hover:scale-105"
                            />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemovePage(p.id)}
                          className="absolute right-0.5 top-0.5 flex size-4 cursor-pointer items-center justify-center rounded-full bg-black/75 text-white hover:bg-rose-500"
                          aria-label={`Supprimer scan ${idx + 1}`}
                        >
                          <X className="size-2.5" />
                        </button>
                      </div>
                    ))}

                    {firstCroppablePage && (
                      <button
                        type="button"
                        onClick={() => setCroppingPageId(firstCroppablePage.id)}
                        className="flex h-14 shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 text-[10px] font-medium text-[var(--foreground-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
                        title="Redimensionner la photo"
                      >
                        <Crop className="size-3.5" />
                        <span>Recadrer</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex h-14 w-12 shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl border border-dashed border-[var(--border-subtle)] text-[10px] font-medium text-[var(--foreground-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
                    >
                      <Plus className="size-3.5" />
                      <span>Ajout</span>
                    </button>
                  </div>
                )}

                {/* Controls */}
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setStep("intent")}
                      className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-subtle)]"
                    >
                      <ArrowLeft className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-subtle)]"
                    >
                      <ImagePlus className="size-3.5" />
                      <span className="hidden sm:inline">Galerie</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={!cameraReady}
                    onClick={handleCapturePage}
                    className="flex size-12 cursor-pointer items-center justify-center rounded-full border-[3px] bg-[var(--foreground)] text-[var(--background)] transition-transform active:scale-95 disabled:cursor-not-allowed disabled:opacity-35"
                    style={{ borderColor: accentHex }}
                    aria-label="Capturer"
                  >
                    <Camera className="size-4.5" />
                  </button>

                  {scanIntent === "exercise" ? (
                    <button
                      type="button"
                      disabled={pages.length === 0}
                      onClick={handleSendExerciseToChat}
                      style={{
                        backgroundColor: pages.length > 0 ? accentHex : undefined,
                        color: pages.length > 0 ? buttonInk : undefined,
                      }}
                      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-semibold transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:bg-[var(--surface-subtle)] disabled:text-[var(--foreground-muted)] disabled:opacity-50"
                    >
                      <Send className="size-3.5" />
                      <span>Envoyer</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={pages.length === 0}
                      onClick={() => setStep("process")}
                      style={{
                        backgroundColor: pages.length > 0 ? accentHex : undefined,
                        color: pages.length > 0 ? buttonInk : undefined,
                      }}
                      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-semibold transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:bg-[var(--surface-subtle)] disabled:text-[var(--foreground-muted)] disabled:opacity-50"
                    >
                      <span>Suivant</span>
                      <ArrowRight className="size-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* STEP 2 : COMPACT, ZERO-SCROLL FORMAT */}
            {step === "process" && (
              <div className="flex flex-1 flex-col gap-3 p-4 sm:p-5">
                {/* Two compact mode boxes without descriptions */}
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setProcessMode("digital")}
                    style={
                      processMode === "digital"
                        ? {
                            borderColor: accentHex,
                            backgroundColor: `rgba(${accentRgb}, 0.1)`,
                            color: "var(--foreground)",
                          }
                        : undefined
                    }
                    className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-xs font-semibold transition-all hover:bg-[var(--surface-subtle)]"
                  >
                    <Sparkles
                      className="size-4 shrink-0"
                      style={
                        processMode === "digital" ? { color: accentHex } : undefined
                      }
                    />
                    <span className="truncate">Convertir en numérique</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setProcessMode("image")}
                    style={
                      processMode === "image"
                        ? {
                            borderColor: accentHex,
                            backgroundColor: `rgba(${accentRgb}, 0.1)`,
                            color: "var(--foreground)",
                          }
                        : undefined
                    }
                    className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-xs font-semibold transition-all hover:bg-[var(--surface-subtle)]"
                  >
                    <Layers
                      className="size-4 shrink-0"
                      style={
                        processMode === "image" ? { color: accentHex } : undefined
                      }
                    />
                    <span className="truncate">Conserver tel quel</span>
                  </button>
                </div>

                {/* Main Compact Preview Card — no "Aperçu" bubble, no "Page 1" badge; document name lives right inside */}
                <div className="flex min-h-0 flex-1 flex-col justify-between gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3.5">
                  {processMode === "digital" ? (
                    isTranscribing ? (
                      <div className="flex flex-1 flex-col items-center justify-center gap-2.5 py-6 text-center">
                        <ThinkingOrb
                          state="connecting"
                          size={64}
                          theme={themeMode}
                          color={accentHex}
                        />
                        <p className="text-xs font-medium text-[var(--foreground)]">
                          {transcribeCompleting
                            ? "Finalisation…"
                            : ocrPercent > 0
                              ? `Lecture sur ton appareil… ${ocrPercent} %`
                              : "Préparation de la lecture…"}
                        </p>
                      </div>
                    ) : transcription ? (
                      <div className="flex flex-1 flex-col gap-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <input
                            type="text"
                            value={docTitle}
                            onChange={(e) => setDocTitle(e.target.value)}
                            placeholder="Nom du document"
                            className="min-w-[180px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--background)] px-3 py-1.5 text-xs font-semibold text-[var(--foreground)] outline-none focus:border-[var(--border-strong)]"
                          />
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={openingScannerPdf}
                              onClick={async () => {
                                setOpeningScannerPdf(true);
                                try {
                                  const bundle = await exportScannedBundle({
                                    title: docTitle.trim() || transcription.title,
                                    mode: "digital",
                                    format: "pdf",
                                    markdown:
                                      editedMarkdown ||
                                      transcription.markdownContent,
                                    pages,
                                    enhanceMode,
                                    download: false,
                                  });
                                  const url = URL.createObjectURL(bundle.blob);
                                  setScannerPdfReader({
                                    src: url,
                                    fileName: bundle.fileName,
                                  });
                                } finally {
                                  setOpeningScannerPdf(false);
                                }
                              }}
                              style={{
                                backgroundColor: accentHex,
                                color: buttonInk,
                              }}
                              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-[11px] font-semibold hover:opacity-90 disabled:opacity-50"
                            >
                              {openingScannerPdf ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <ExternalLink className="size-3.5" />
                              )}
                              Ouvrir
                            </button>
                            <button
                              type="button"
                              onClick={() => setScannerAudioOpen((p) => !p)}
                              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--background)] px-2.5 text-[11px] font-medium text-[var(--foreground)] hover:bg-[var(--surface-subtle)]"
                              title="Écouter"
                            >
                              <Volume2 className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setShowEditText((p) => !p)}
                              className="inline-flex h-8 cursor-pointer items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--background)] px-2.5 text-[11px] font-medium text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                            >
                              {showEditText ? "Masquer" : "Modifier"}
                            </button>
                          </div>
                        </div>

                        {scanNotice && (
                          <p role="status" className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs leading-relaxed text-[var(--foreground-muted)]">
                            {scanNotice}
                          </p>
                        )}

                        {scannerAudioOpen && (
                          <AudioTrackPanel
                            text={editedMarkdown || transcription.markdownContent}
                            title={docTitle.trim() || transcription.title}
                            themeMode={themeMode}
                            accentHex={accentHex}
                            onClose={() => setScannerAudioOpen(false)}
                          />
                        )}

                        {showEditText ? (
                          <textarea
                            value={editedMarkdown}
                            onChange={(e) => setEditedMarkdown(e.target.value)}
                            rows={6}
                            className="w-full flex-1 resize-none rounded-xl border border-[var(--border-subtle)] bg-[var(--background)] p-3 font-mono text-[11.5px] leading-relaxed text-[var(--foreground)] outline-none"
                          />
                        ) : (
                          <div className="line-clamp-6 flex-1 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--background)] p-3 text-xs leading-relaxed text-[var(--foreground-muted)]">
                            {editedMarkdown.trim()}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-1 flex-col items-center justify-center gap-3 py-4 text-center">
                        <div className="w-full max-w-sm">
                          <input
                            type="text"
                            value={docTitle}
                            onChange={(e) => setDocTitle(e.target.value)}
                            placeholder="Nom du document"
                            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--background)] px-3 py-2 text-center text-xs font-semibold text-[var(--foreground)] outline-none focus:border-[var(--border-strong)]"
                          />
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setScanEngineMode("transcribe")}
                            style={
                              scanEngineMode === "transcribe"
                                ? { backgroundColor: accentHex, color: buttonInk }
                                : undefined
                            }
                            className={`h-8 cursor-pointer rounded-xl border px-3 text-[11px] font-semibold transition-colors ${
                              scanEngineMode === "transcribe"
                                ? "border-transparent"
                                : "border-[var(--border-subtle)] bg-[var(--background)] text-[var(--foreground-muted)]"
                            }`}
                          >
                            Retranscrire
                          </button>
                          <button
                            type="button"
                            onClick={() => setScanEngineMode("analyze")}
                            style={
                              scanEngineMode === "analyze"
                                ? { backgroundColor: accentHex, color: buttonInk }
                                : undefined
                            }
                            className={`h-8 cursor-pointer rounded-xl border px-3 text-[11px] font-semibold transition-colors ${
                              scanEngineMode === "analyze"
                                ? "border-transparent"
                                : "border-[var(--border-subtle)] bg-[var(--background)] text-[var(--foreground-muted)]"
                            }`}
                          >
                            Analyser
                          </button>
                        </div>

                        <p className="max-w-sm text-xs leading-relaxed text-[var(--foreground-muted)]">
                          {scanEngineMode === "transcribe"
                            ? "Le texte imprimé est lu sur ton appareil, même sans IA. Une page manuscrite demande souvent l'aide de l'assistant."
                            : "L'assistant relit le texte et prépare les points clés, les formules et les pièges."}
                        </p>

                        {transcribeError && (
                          <p className="text-xs text-rose-500">
                            {transcribeError}
                          </p>
                        )}

                        <button
                          type="button"
                          onClick={() => void runOcrTranscription()}
                          style={{ backgroundColor: accentHex, color: buttonInk }}
                          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-5 text-xs font-semibold shadow-sm hover:opacity-90"
                        >
                          <Sparkles className="size-3.5" />
                          <span>Lancer la retranscription</span>
                        </button>
                      </div>
                    )
                  ) : (
                    /* IMAGE PREVIEW: Clean image(s) + document name directly in place of "Page 1" */
                    <div className="flex flex-1 flex-col gap-2.5">
                      <div className="flex flex-1 items-center gap-3 overflow-x-auto pb-0.5">
                        {pages.map((p, idx) => (
                          <div
                            key={p.id}
                            className="group relative flex h-44 w-36 shrink-0 flex-col overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-black/90 sm:h-48 sm:w-40"
                          >
                            {p.mimeType === "application/pdf" ? (
                              <div className="flex flex-1 flex-col items-center justify-center bg-rose-500/12 text-rose-400">
                                <FileText className="size-7" />
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setCroppingPageId(p.id)}
                                className="flex-1 cursor-pointer overflow-hidden"
                                title="Cliquer pour redimensionner"
                              >
                                <img
                                  src={p.dataUrl}
                                  alt={docTitle || `Scan ${idx + 1}`}
                                  className="size-full object-cover"
                                  style={{
                                    filter:
                                      enhanceMode === "document"
                                        ? "grayscale(1) contrast(1.32) brightness(1.06)"
                                        : "none",
                                  }}
                                />
                              </button>
                            )}
                            {/* Document name directly where "Page 1" used to be */}
                            <div className="bg-black/75 px-2 py-1 text-[10.5px] font-medium text-white backdrop-blur-sm">
                              {idx === 0 ? (
                                <input
                                  type="text"
                                  value={docTitle}
                                  onChange={(e) => setDocTitle(e.target.value)}
                                  placeholder="Nom du document"
                                  className="w-full truncate bg-transparent text-white placeholder-white/60 outline-none"
                                />
                              ) : (
                                <span className="block truncate opacity-85">
                                  {docTitle || "Document"} ({idx + 1})
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setEnhanceMode((m) =>
                              m === "document" ? "original" : "document"
                            )
                          }
                          style={
                            enhanceMode === "document"
                              ? {
                                  borderColor: accentHex,
                                  color: accentHex,
                                  backgroundColor: `rgba(${accentRgb}, 0.1)`,
                                }
                              : undefined
                          }
                          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--background)] px-3 text-[11px] font-medium text-[var(--foreground-muted)] transition-colors"
                        >
                          {enhanceMode === "document" && (
                            <Check className="size-3" />
                          )}
                          Contraste document
                        </button>

                        {firstCroppablePage && (
                          <button
                            type="button"
                            onClick={() => {
                              setCroppingPageId(firstCroppablePage.id);
                              setStep("capture");
                            }}
                            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--background)] px-3 text-[11px] font-medium text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                          >
                            <Crop className="size-3.5" />
                            <span>Redimensionner</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Footer Nav: single Télécharger dropdown + next action */}
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setStep("capture")}
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-subtle)]"
                  >
                    <ArrowLeft className="size-3.5" />
                    <span>Scanner</span>
                  </button>

                  <div className="flex items-center gap-2">
                    {/* Single Télécharger button with format dropdown (PDF, DOC, JPG, PNG) */}
                    <div ref={downloadMenuRef} className="relative">
                      <button
                        type="button"
                        disabled={isDownloading}
                        onClick={() => setDownloadMenuOpen((v) => !v)}
                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-subtle)] disabled:opacity-50"
                      >
                        {isDownloading ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <Download className="size-3.5" />
                        )}
                        <span>Télécharger</span>
                        <ChevronDown className="size-3 opacity-65" />
                      </button>

                      <AnimatePresence>
                        {downloadMenuOpen && (
                          <motion.div
                            initial={{ opacity: 0, y: 6, scale: 0.96 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 6, scale: 0.96 }}
                            transition={{ duration: 0.14 }}
                            className="absolute bottom-full right-0 z-30 mb-2 w-40 overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-1.5 shadow-xl"
                          >
                            {DOWNLOAD_FORMATS.map(({ id, label, icon: Icon, colorCls }) => (
                              <button
                                key={id}
                                type="button"
                                onClick={() => void handleDownloadFormat(id)}
                                className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-subtle)]"
                              >
                                <Icon className={`size-4 shrink-0 ${colorCls}`} />
                                <span>{label}</span>
                              </button>
                            ))}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                    {scanIntent === "exercise" ? (
                      <button
                        type="button"
                        onClick={handleSendExerciseToChat}
                        style={{ backgroundColor: accentHex, color: buttonInk }}
                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-semibold hover:opacity-90"
                      >
                        <Send className="size-3.5" />
                        <span>Envoyer au chat</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={
                          isTranscribing ||
                          (processMode === "digital" && !editedMarkdown.trim())
                        }
                        onClick={() => setStep("destination")}
                        style={{ backgroundColor: accentHex, color: buttonInk }}
                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-semibold hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <span>Enregistrer</span>
                        <ArrowRight className="size-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 3 : DESTINATION (Courses only) */}
            {step === "destination" && (
              <div className="flex flex-col gap-4 p-5 sm:p-6">
                <h3 className="text-base font-semibold">
                  Où souhaitez-vous enregistrer ce document ?
                </h3>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDestination("subjects");
                      setStep("place");
                    }}
                    className="group flex cursor-pointer items-center gap-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 text-left transition-all hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]"
                  >
                    <div
                      className="flex size-10 shrink-0 items-center justify-center rounded-xl"
                      style={{
                        backgroundColor: `rgba(${accentRgb}, 0.14)`,
                        color: accentHex,
                      }}
                    >
                      <FolderOpen className="size-5" />
                    </div>
                    <span className="text-sm font-semibold">
                      Matières et cours
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setDestination("fiches");
                      setStep("place");
                    }}
                    className="group flex cursor-pointer items-center gap-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 text-left transition-all hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]"
                  >
                    <div
                      className="flex size-10 shrink-0 items-center justify-center rounded-xl"
                      style={{
                        backgroundColor: `rgba(${accentRgb}, 0.14)`,
                        color: accentHex,
                      }}
                    >
                      <BookOpen className="size-5" />
                    </div>
                    <span className="text-sm font-semibold">Fiches</span>
                  </button>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => setStep("process")}
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-subtle)]"
                  >
                    <ArrowLeft className="size-3.5" />
                    <span>Retour</span>
                  </button>
                </div>
              </div>
            )}

            {/* STEP 4 : PLACE (Courses only) */}
            {step === "place" && (
              <div className="flex flex-col gap-4 p-5 sm:p-6">
                <h3 className="text-base font-semibold">
                  {destination === "subjects"
                    ? "Classer dans Matières et cours"
                    : "Enregistrer comme fiche"}
                </h3>

                <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4">
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-medium text-[var(--foreground-muted)]">
                      Nom du document
                    </span>
                    <input
                      type="text"
                      value={docTitle}
                      onChange={(e) => setDocTitle(e.target.value)}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--background)] px-3 py-2 text-xs text-[var(--foreground)] outline-none focus:border-[var(--border-strong)]"
                    />
                  </label>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-[var(--foreground-muted)]">
                        Matière
                      </span>
                      <select
                        value={selectedSubjectName}
                        onChange={(e) => {
                          setSelectedSubjectName(e.target.value);
                          setNewChapterMode(false);
                        }}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--background)] px-3 py-2 text-xs text-[var(--foreground)] outline-none"
                      >
                        {subjects.map((sub) => (
                          <option key={sub.id} value={sub.name}>
                            {sub.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <div className="flex flex-col gap-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium text-[var(--foreground-muted)]">
                          Chapitre
                        </span>
                        <button
                          type="button"
                          onClick={() => setNewChapterMode((v) => !v)}
                          className="cursor-pointer text-[11px] font-medium"
                          style={{ color: accentHex }}
                        >
                          {newChapterMode ? "Existant" : "+ Nouveau"}
                        </button>
                      </div>
                      {newChapterMode ? (
                        <input
                          type="text"
                          value={newChapterTitle}
                          onChange={(e) => setNewChapterTitle(e.target.value)}
                          placeholder="Nom du chapitre"
                          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--background)] px-3 py-2 text-xs text-[var(--foreground)] outline-none"
                        />
                      ) : (
                        <select
                          value={selectedChapter}
                          onChange={(e) => setSelectedChapter(e.target.value)}
                          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--background)] px-3 py-2 text-xs text-[var(--foreground)] outline-none"
                        >
                          {(activeSubjectObj?.chapters ?? []).length === 0 ? (
                            <option value="Documents scannés">
                              Documents scannés
                            </option>
                          ) : (
                            activeSubjectObj?.chapters.map((ch) => (
                              <option key={ch.id} value={ch.title}>
                                {ch.title}
                              </option>
                            ))
                          )}
                        </select>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setStep("destination")}
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-subtle)]"
                  >
                    <ArrowLeft className="size-3.5" />
                    <span>Retour</span>
                  </button>

                  <button
                    type="button"
                    disabled={isSaving || !docTitle.trim()}
                    onClick={() => void handleSaveToWorkspace()}
                    style={{ backgroundColor: accentHex, color: buttonInk }}
                    className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl px-5 text-xs font-semibold hover:opacity-90 disabled:opacity-45"
                  >
                    {isSaving ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Check className="size-3.5" />
                    )}
                    <span>Enregistrer</span>
                  </button>
                </div>
              </div>
            )}

            {/* STEP 5 : DONE */}
            {step === "done" && (
              <div className="flex flex-col items-center justify-center gap-4 p-8 text-center">
                <div
                  className="flex size-12 items-center justify-center rounded-2xl"
                  style={{
                    backgroundColor: `rgba(${accentRgb}, 0.14)`,
                    color: accentHex,
                  }}
                >
                  <CheckCircle2 className="size-6" />
                </div>
                <div>
                  <h3 className="text-base font-semibold">
                    Document enregistré
                  </h3>
                  <p className="mt-1 text-xs text-[var(--foreground-muted)]">
                    {docTitle} · {savedSummaryLabel}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2">
                  <div ref={downloadMenuRef} className="relative">
                    <button
                      type="button"
                      disabled={isDownloading}
                      onClick={() => setDownloadMenuOpen((v) => !v)}
                      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-4 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-subtle)]"
                    >
                      <Download className="size-3.5" />
                      <span>Télécharger</span>
                      <ChevronDown className="size-3 opacity-65" />
                    </button>
                    <AnimatePresence>
                      {downloadMenuOpen && (
                        <motion.div
                          initial={{ opacity: 0, y: 6, scale: 0.96 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 6, scale: 0.96 }}
                          transition={{ duration: 0.14 }}
                          className="absolute bottom-full left-1/2 z-30 mb-2 w-40 -translate-x-1/2 overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-1.5 shadow-xl"
                        >
                          {DOWNLOAD_FORMATS.map(({ id, label, icon: Icon, colorCls }) => (
                            <button
                              key={id}
                              type="button"
                              onClick={() => void handleDownloadFormat(id)}
                              className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-subtle)]"
                            >
                              <Icon className={`size-4 shrink-0 ${colorCls}`} />
                              <span>{label}</span>
                            </button>
                          ))}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {destination === "subjects" && onOpenSubjects && (
                    <button
                      type="button"
                      onClick={onOpenSubjects}
                      style={{ backgroundColor: accentHex, color: buttonInk }}
                      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-semibold hover:opacity-90"
                    >
                      <FolderOpen className="size-3.5" />
                      <span>Ouvrir Matières</span>
                    </button>
                  )}

                  {destination === "fiches" && onOpenLearningFiches && (
                    <button
                      type="button"
                      onClick={onOpenLearningFiches}
                      style={{ backgroundColor: accentHex, color: buttonInk }}
                      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-semibold hover:opacity-90"
                    >
                      <BookOpen className="size-3.5" />
                      <span>Ouvrir les fiches</span>
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={resetAll}
                  className="cursor-pointer text-xs font-medium text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                >
                  Nouveau scan
                </button>
              </div>
            )}
          </div>
        </motion.div>
      </motion.div>

      {scannerPdfReader && (
        <div className="fixed inset-0 z-[140]">
          <FullscreenPdfWorkspace
            open
            src={scannerPdfReader.src}
            fileName={scannerPdfReader.fileName}
            sourceSummary={editedMarkdown || transcription?.markdownContent}
            subjectName={selectedSubjectName || transcription?.subject}
            chapterLabel={selectedChapter || transcription?.chapter}
            themeMode={themeMode}
            onClose={() => {
              URL.revokeObjectURL(scannerPdfReader.src);
              setScannerPdfReader(null);
            }}
            onDownload={() => void handleDownloadFormat("pdf")}
          />
        </div>
      )}
    </AnimatePresence>
  );
}
