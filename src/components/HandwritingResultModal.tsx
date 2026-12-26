"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  BookOpen,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  FolderPlus,
  Layers,
  Loader2,
  Pencil,
  Send,
  Sparkles,
  Type,
  Volume2,
  X,
} from "lucide-react";
import { ThinkingOrb } from "thinking-orbs";
import { ScientificMarkdown } from "./ScientificMarkdown";
import { AudioTrackPanel } from "./AudioTrackPanel";
import { FullscreenPdfWorkspace } from "./FullscreenPdfWorkspace";
import {
  exportScannedBundle,
  type ScannedPage,
  type ScannerExportFormat,
} from "../lib/scannerExport";
import {
  addCourseDocumentToSubject,
  loadSubjects,
  type SubjectFolder,
} from "./SubjectsManager";
import type { ColorThemeMode } from "../types/themeMode";

export interface HandwritingLayoutZone {
  kind: string;
  label: string;
  content: string;
}

export interface HandwritingDiagram {
  title: string;
  type: string;
  description: string;
}

export interface HandwritingResult {
  title: string;
  subject: string;
  chapter: string;
  summary: string;
  plainTranscription?: string;
  markdownContent: string;
  keyPoints: string[];
  keyFormulas: string[];
  traps: string[];
  errorsAndTips?: string[];
  aiContextPrompt?: string;
  layoutZones?: HandwritingLayoutZone[];
  detectedDiagrams?: HandwritingDiagram[];
  mode?: "transcribe" | "analyze";
  source?: "whiteboard" | "scanner" | "course";
  complexity?: "simple" | "complex" | "diagrams";
  scannedUserOnly?: boolean;
  pageCount?: number;
  pageTranscriptions?: string[];
}

export interface HandwritingResultModalProps {
  open: boolean;
  isLoading: boolean;
  error: string | null;
  result: HandwritingResult | null;
  initialTab?: "transcribe" | "analyze";
  sourceLabel?: string;
  previewImageUrl?: string | null;
  themeMode?: ColorThemeMode;
  accentHex?: string;
  onClose: () => void;
  onRetry?: () => void;
  onSendToChat?: (prompt: string) => void;
  onReplaceOnBoard?: (cleanText: string) => void;
  onSavedToCourse?: (info: { subjectId: string; chapterId: string; title: string }) => void;
}

const ZONE_STYLES: Record<
  string,
  { label: string; light: string; dark: string }
> = {
  title: {
    label: "Titre",
    light: "border-indigo-200 bg-indigo-50/70 text-indigo-800",
    dark: "border-indigo-500/30 bg-indigo-500/12 text-indigo-200",
  },
  formula: {
    label: "Formule",
    light: "border-sky-200 bg-sky-50/70 text-sky-800",
    dark: "border-sky-500/30 bg-sky-500/12 text-sky-200",
  },
  diagram: {
    label: "Schéma",
    light: "border-emerald-200 bg-emerald-50/70 text-emerald-800",
    dark: "border-emerald-500/30 bg-emerald-500/12 text-emerald-200",
  },
  table: {
    label: "Tableau",
    light: "border-violet-200 bg-violet-50/70 text-violet-800",
    dark: "border-violet-500/30 bg-violet-500/12 text-violet-200",
  },
  annotation: {
    label: "Annotation",
    light: "border-amber-200 bg-amber-50/70 text-amber-800",
    dark: "border-amber-500/30 bg-amber-500/12 text-amber-200",
  },
  error: {
    label: "À vérifier",
    light: "border-rose-200 bg-rose-50/70 text-rose-800",
    dark: "border-rose-500/30 bg-rose-500/12 text-rose-200",
  },
  text: {
    label: "Texte",
    light: "border-slate-200 bg-slate-50/80 text-slate-700",
    dark: "border-white/12 bg-white/[0.04] text-white/80",
  },
};

export const HandwritingResultModal: React.FC<HandwritingResultModalProps> = ({
  open,
  isLoading,
  error,
  result,
  initialTab = "transcribe",
  sourceLabel = "Analyse d'écriture",
  previewImageUrl,
  themeMode = "dark",
  accentHex = "#38bdf8",
  onClose,
  onRetry,
  onSendToChat,
  onReplaceOnBoard,
  onSavedToCourse,
}) => {
  const isLight = themeMode === "light";
  const [activeTab, setActiveTab] = useState<"transcribe" | "analyze">(initialTab);
  const [docTitle, setDocTitle] = useState("");
  const [editedMarkdown, setEditedMarkdown] = useState("");
  const [viewMode, setViewMode] = useState<"preview" | "edit">("preview");
  const [copied, setCopied] = useState(false);
  const [exportingFmt, setExportingFmt] = useState<ScannerExportFormat | null>(null);

  const [saveOpen, setSaveOpen] = useState(false);
  const [subjects, setSubjects] = useState<SubjectFolder[]>([]);
  const [selectedSubject, setSelectedSubject] = useState("");
  const [chapterDraft, setChapterDraft] = useState("");
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [audioOpen, setAudioOpen] = useState(false);
  const [pdfReaderState, setPdfReaderState] = useState<{
    src: string;
    fileName: string;
    dataUrl?: string;
  } | null>(null);
  const [openingPdf, setOpeningPdf] = useState(false);

  useEffect(() => {
    return () => {
      if (pdfReaderState?.src) {
        URL.revokeObjectURL(pdfReaderState.src);
      }
    };
  }, [pdfReaderState?.src]);

  const handleOpenInPdfReader = async () => {
    if (!result || openingPdf) return;
    setOpeningPdf(true);
    try {
      const cleanTitle = docTitle.trim() || result.title || "Document retranscrit";
      const content = editedMarkdown || result.markdownContent || result.summary;
      const bundle = await exportScannedBundle({
        title: cleanTitle,
        mode: "digital",
        format: "pdf",
        markdown: content,
        pages: [],
        enhanceMode: "original",
        download: false,
      });
      if (pdfReaderState?.src) URL.revokeObjectURL(pdfReaderState.src);
      const url = URL.createObjectURL(bundle.blob);
      const dataUrl = await new Promise<string | undefined>((resolve) => {
        const reader = new FileReader();
        reader.onload = () =>
          resolve(typeof reader.result === "string" ? reader.result : undefined);
        reader.onerror = () => resolve(undefined);
        reader.readAsDataURL(bundle.blob);
      });
      setPdfReaderState({ src: url, fileName: bundle.fileName, dataUrl });
    } finally {
      setOpeningPdf(false);
    }
  };

  useEffect(() => {
    if (open) {
      setActiveTab(result?.mode || initialTab);
      const loaded = loadSubjects();
      setSubjects(loaded);
      if (loaded.length > 0 && !selectedSubject) {
        setSelectedSubject(loaded[0].name);
      }
      setSaveOpen(false);
      setSaveSuccess(null);
    }
  }, [open, initialTab, result?.mode, selectedSubject]);

  useEffect(() => {
    if (result) {
      setDocTitle(result.title || "Document numérisé");
      setEditedMarkdown(result.markdownContent || "");
      if (result.chapter) setChapterDraft(result.chapter);
      if (result.subject) {
        const loaded = loadSubjects();
        const firstToken = result.subject.toLowerCase().split(/[\s·-]+/)[0] || "";
        const match = loaded.find((s) =>
          firstToken.length >= 3 ? s.name.toLowerCase().includes(firstToken) : false
        );
        if (match) setSelectedSubject(match.name);
      }
    }
  }, [result]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(editedMarkdown || result?.summary || "");
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleExport = async (format: ScannerExportFormat) => {
    if (!result || exportingFmt) return;
    setExportingFmt(format);
    try {
      const dummyPages: ScannedPage[] = [];
      await exportScannedBundle({
        title: docTitle.trim() || result.title || "Document",
        mode: "digital",
        format,
        markdown: editedMarkdown || result.markdownContent || result.summary,
        pages: dummyPages,
        enhanceMode: "original",
        download: true,
      });
    } finally {
      setExportingFmt(null);
    }
  };

  const handleSendToChat = () => {
    if (!result || !onSendToChat) return;
    const promptParts = [
      result.aiContextPrompt?.trim()
        ? result.aiContextPrompt.trim()
        : `Voici le contenu analysé depuis ${sourceLabel.toLowerCase()} (« ${docTitle || result.title} »). Aide-moi à l'exploiter, le vérifier et l'approfondir :`,
      "",
      editedMarkdown || result.markdownContent || result.summary,
    ];
    if (result.detectedDiagrams && result.detectedDiagrams.length > 0) {
      promptParts.push(
        "",
        "Schémas détectés :",
        ...result.detectedDiagrams.map((d) => `- **${d.title}** (${d.type}) : ${d.description}`)
      );
    }
    onSendToChat(promptParts.join("\n").slice(0, 14000));
    onClose();
  };

  const handleSaveToCourse = async () => {
    if (!result) return;
    const cleanTitle = docTitle.trim() || result.title || "Cours numérisé";
    const subjectName = selectedSubject || subjects[0]?.name || "Général";
    const chapterTitle = chapterDraft.trim() || result.chapter || "Documents numérisés";

    let dataUrl: string | undefined;
    try {
      const blobRes = await exportScannedBundle({
        title: cleanTitle,
        mode: "digital",
        format: "pdf",
        markdown: editedMarkdown || result.markdownContent || result.summary,
        pages: [],
        enhanceMode: "original",
        download: false,
      });
      if (blobRes?.blob) {
        dataUrl = await new Promise<string | undefined>((resolve) => {
          const reader = new FileReader();
          reader.onload = () =>
            resolve(typeof reader.result === "string" ? reader.result : undefined);
          reader.onerror = () => resolve(undefined);
          reader.readAsDataURL(blobRes.blob);
        });
      }
    } catch {
      // Save markdown summary even if PDF serialization fails
    }

    const saved = addCourseDocumentToSubject(subjectName, {
      name: cleanTitle,
      summary: editedMarkdown || result.summary,
      fileName: `${cleanTitle.replace(/[^a-z0-9-_]+/gi, "-").slice(0, 48) || "cours"}.pdf`,
      fileExtension: "PDF",
      mimeType: "application/pdf",
      dataUrl,
      chapterTitle,
      kind: "course",
    });
    setSaveSuccess(`Enregistré dans ${subjectName} · ${chapterTitle}`);
    setSaveOpen(false);
    onSavedToCourse?.({ ...saved, title: cleanTitle });
  };

  const surfaceCls = isLight
    ? "border-black/10 bg-white text-[#12141a]"
    : "border-white/12 bg-[#14161c] text-white";
  const mutedCls = isLight ? "text-slate-500" : "text-white/55";
  const cardCls = isLight
    ? "border-black/10 bg-slate-50/80"
    : "border-white/10 bg-white/[0.04]";

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm sm:p-5"
        >
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className={`flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-[24px] border shadow-2xl ${surfaceCls}`}
          >
            {/* Header */}
            <div
              className={`flex shrink-0 items-center justify-between gap-3 border-b px-4 py-3.5 sm:px-5 ${
                isLight ? "border-black/8" : "border-white/10"
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <div
                  className="flex size-9 shrink-0 items-center justify-center rounded-xl"
                  style={{ backgroundColor: `${accentHex}22`, color: accentHex }}
                >
                  {activeTab === "analyze" ? (
                    <Sparkles className="size-4" />
                  ) : (
                    <FileText className="size-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-[14.5px] font-bold tracking-tight">
                    {isLoading
                      ? `${sourceLabel} en cours…`
                      : docTitle || result?.title || sourceLabel}
                  </h2>
                  <p className={`truncate text-[11px] ${mutedCls}`}>
                    {sourceLabel}
                    {result?.pageCount
                      ? ` · ${result.pageCount} page${result.pageCount > 1 ? "s" : ""}`
                      : ""}
                    {result?.subject ? ` · ${result.subject}` : ""}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer"
                className={`flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors ${
                  isLight ? "hover:bg-black/6" : "hover:bg-white/10"
                }`}
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              {isLoading ? (
                <div className="flex min-h-[260px] flex-col items-center justify-center gap-4 text-center">
                  <ThinkingOrb
                    state="connecting"
                    size={64}
                    theme={themeMode}
                    color={accentHex}
                  />
                  <div>
                    <p className="text-sm font-semibold">
                      Retranscription de votre écriture en cours…
                    </p>
                    <p className={`mt-1 text-xs ${mutedCls}`}>
                      Lecture fidèle du texte manuscrit, des formules et des schémas ajoutés.
                    </p>
                  </div>
                </div>
              ) : error ? (
                <div className="flex min-h-[220px] flex-col items-center justify-center gap-3 text-center">
                  <AlertTriangle className="size-8 text-rose-500" />
                  <p className="max-w-md text-sm font-medium text-rose-500">{error}</p>
                  {onRetry && (
                    <button
                      type="button"
                      onClick={onRetry}
                      style={{ backgroundColor: accentHex }}
                      className="cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
                    >
                      Réessayer
                    </button>
                  )}
                </div>
              ) : result ? (
                <div className="flex flex-col gap-4">
                  {/* Dual Mode Tabs + Title input */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div
                      className={`inline-flex rounded-xl border p-1 ${cardCls}`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveTab("transcribe")}
                        style={
                          activeTab === "transcribe"
                            ? { backgroundColor: accentHex, color: "#fff" }
                            : undefined
                        }
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                          activeTab === "transcribe" ? "" : mutedCls
                        }`}
                      >
                        <FileText className="size-3.5" />
                        Retranscrire (PDF / DOC)
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab("analyze")}
                        style={
                          activeTab === "analyze"
                            ? { backgroundColor: accentHex, color: "#fff" }
                            : undefined
                        }
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                          activeTab === "analyze" ? "" : mutedCls
                        }`}
                      >
                        <Layers className="size-3.5" />
                        Analyser IA
                      </button>
                    </div>

                    <input
                      type="text"
                      value={docTitle}
                      onChange={(e) => setDocTitle(e.target.value)}
                      placeholder="Titre du document"
                      className={`min-w-[200px] flex-1 rounded-xl border px-3 py-1.5 text-xs font-medium outline-none sm:max-w-[280px] ${cardCls}`}
                    />
                  </div>

                  {saveSuccess && (
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-600 dark:text-emerald-300">
                      <Check className="size-4 shrink-0" />
                      <span>{saveSuccess}</span>
                    </div>
                  )}

                  {/* Preview strip if source snapshot provided */}
                  {previewImageUrl && activeTab === "analyze" && (
                    <div className={`overflow-hidden rounded-2xl border p-2 ${cardCls}`}>
                      <img
                        src={previewImageUrl}
                        alt="Aperçu analysé"
                        className="max-h-48 w-full rounded-xl object-contain"
                      />
                    </div>
                  )}

                  {activeTab === "transcribe" ? (
                    <div className="flex flex-col gap-3">
                      {/* Real PDF File Row (matches Matières & Cours file style) */}
                      <div
                        className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 ${cardCls}`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div
                            className="flex size-10 shrink-0 items-center justify-center rounded-xl"
                            style={{
                              backgroundColor: `${accentHex}1f`,
                              color: accentHex,
                            }}
                          >
                            <FileText className="size-5" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-[13px] font-bold">
                                {docTitle.trim() || result.title || "Document retranscrit"}
                              </span>
                              <span className="shrink-0 rounded-md bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-500">
                                PDF
                              </span>
                            </div>
                            <p className={`text-[11px] ${mutedCls}`}>
                              Retranscription intégrale prête à ouvrir dans le lecteur PDF
                              {editedMarkdown
                                ? ` · ${editedMarkdown.trim().split(/\s+/).length} mots`
                                : ""}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={openingPdf}
                            onClick={() => void handleOpenInPdfReader()}
                            style={{ backgroundColor: accentHex }}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11.5px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                          >
                            {openingPdf ? (
                              <Loader2 className="size-3.5 animate-spin" />
                            ) : (
                              <ExternalLink className="size-3.5" />
                            )}
                            Ouvrir le PDF
                          </button>

                          <button
                            type="button"
                            onClick={() => setAudioOpen((prev) => !prev)}
                            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11.5px] font-semibold transition-colors ${
                              isLight
                                ? "border-black/12 bg-white text-slate-900 hover:bg-black/5"
                                : "border-white/12 bg-white/8 text-white hover:bg-white/14"
                            }`}
                          >
                            <Volume2
                              className="size-3.5"
                              style={{ color: accentHex }}
                            />
                            Audio (TTS)
                          </button>

                          {onReplaceOnBoard && result.plainTranscription?.trim() && (
                            <button
                              type="button"
                              onClick={() => {
                                const text = (
                                  result.plainTranscription ||
                                  editedMarkdown ||
                                  result.summary
                                ).trim();
                                if (!text) return;
                                onReplaceOnBoard(text);
                                onClose();
                              }}
                              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11.5px] font-semibold transition-colors ${
                                isLight
                                  ? "border-emerald-500/40 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                                  : "border-emerald-400/35 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
                              }`}
                            >
                              <Type className="size-3.5" />
                              Remplacer sur le tableau
                            </button>
                          )}
                        </div>
                      </div>

                      {audioOpen && (
                        <AudioTrackPanel
                          text={editedMarkdown || result.markdownContent || result.summary}
                          title={docTitle.trim() || result.title}
                          themeMode={themeMode}
                          accentHex={accentHex}
                          onClose={() => setAudioOpen(false)}
                        />
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className={`inline-flex rounded-lg border p-0.5 ${cardCls}`}>
                          <button
                            type="button"
                            onClick={() => setViewMode("preview")}
                            className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                              viewMode === "preview"
                                ? isLight
                                  ? "bg-white text-slate-900 shadow-xs"
                                  : "bg-white/12 text-white"
                                : mutedCls
                            }`}
                          >
                            <Eye className="size-3" />
                            Aperçu du document
                          </button>
                          <button
                            type="button"
                            onClick={() => setViewMode("edit")}
                            className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                              viewMode === "edit"
                                ? isLight
                                  ? "bg-white text-slate-900 shadow-xs"
                                  : "bg-white/12 text-white"
                                : mutedCls
                            }`}
                          >
                            <Pencil className="size-3" />
                            Modifier le texte
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={handleCopy}
                          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${cardCls}`}
                        >
                          {copied ? (
                            <>
                              <Check className="size-3.5 text-emerald-500" />
                              Copié
                            </>
                          ) : (
                            <>
                              <Copy className="size-3.5" />
                              Copier
                            </>
                          )}
                        </button>
                      </div>

                      {viewMode === "preview" ? (
                        <div
                          className={`max-h-[42vh] overflow-y-auto rounded-2xl border p-5 text-[13.5px] leading-relaxed ${
                            isLight
                              ? "border-black/10 bg-white text-slate-900 shadow-xs"
                              : "border-white/12 bg-[#0f1117] text-white/90"
                          }`}
                        >
                          <ScientificMarkdown content={editedMarkdown || result.summary} />
                        </div>
                      ) : (
                        <textarea
                          value={editedMarkdown}
                          onChange={(e) => setEditedMarkdown(e.target.value)}
                          rows={12}
                          className={`w-full resize-y rounded-2xl border p-3.5 font-mono text-xs leading-relaxed outline-none ${cardCls}`}
                        />
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-4">
                      {result.summary && (
                        <div className={`rounded-2xl border p-3.5 ${cardCls}`}>
                          <p className="mb-1 text-[11px] font-bold tracking-wide uppercase opacity-65">
                            Synthèse
                          </p>
                          <p className="text-[13px] leading-relaxed">{result.summary}</p>
                        </div>
                      )}

                      {result.layoutZones && result.layoutZones.length > 0 && (
                        <div className="flex flex-col gap-2">
                          <p className="text-[11px] font-bold tracking-wide uppercase opacity-65">
                            Zones détectées ({result.layoutZones.length})
                          </p>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {result.layoutZones.map((zone, idx) => {
                              const style =
                                ZONE_STYLES[zone.kind] || ZONE_STYLES.text;
                              return (
                                <div
                                  key={`${zone.kind}-${idx}`}
                                  className={`rounded-xl border p-3 ${
                                    isLight ? style.light : style.dark
                                  }`}
                                >
                                  <div className="mb-1 flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-bold">
                                      {zone.label}
                                    </span>
                                    <span className="text-[10px] font-semibold uppercase opacity-75">
                                      {style.label}
                                    </span>
                                  </div>
                                  <p className="text-[12px] leading-snug opacity-90">
                                    {zone.content}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {result.detectedDiagrams && result.detectedDiagrams.length > 0 && (
                        <div className="flex flex-col gap-2">
                          <p className="text-[11px] font-bold tracking-wide uppercase opacity-65">
                            Schémas & dessins identifiés
                          </p>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {result.detectedDiagrams.map((diag, idx) => (
                              <div
                                key={`${diag.title}-${idx}`}
                                className={`rounded-xl border p-3 ${cardCls}`}
                              >
                                <div className="mb-1 flex items-center justify-between gap-2">
                                  <span className="text-xs font-bold">{diag.title}</span>
                                  <span
                                    className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
                                    style={{
                                      backgroundColor: `${accentHex}20`,
                                      color: accentHex,
                                    }}
                                  >
                                    {diag.type}
                                  </span>
                                </div>
                                <p className={`text-[12px] leading-snug ${mutedCls}`}>
                                  {diag.description}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {result.errorsAndTips && result.errorsAndTips.length > 0 && (
                        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5">
                          <p className="mb-1.5 text-[11px] font-bold tracking-wide text-amber-600 uppercase dark:text-amber-300">
                            Points d'attention & conseils
                          </p>
                          <ul className="space-y-1 text-[12.5px]">
                            {result.errorsAndTips.map((tip, i) => (
                              <li key={i} className="flex gap-2">
                                <span>•</span>
                                <span>{tip}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {(result.keyPoints.length > 0 ||
                        result.keyFormulas.length > 0) && (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          {result.keyPoints.length > 0 && (
                            <div className={`rounded-2xl border p-3.5 ${cardCls}`}>
                              <p className="mb-1.5 text-[11px] font-bold tracking-wide uppercase opacity-65">
                                Points clés
                              </p>
                              <ul className="space-y-1 text-[12.5px]">
                                {result.keyPoints.map((pt, i) => (
                                  <li key={i} className="flex gap-2">
                                    <span style={{ color: accentHex }}>•</span>
                                    <span>{pt}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {result.keyFormulas.length > 0 && (
                            <div className={`rounded-2xl border p-3.5 ${cardCls}`}>
                              <p className="mb-1.5 text-[11px] font-bold tracking-wide uppercase opacity-65">
                                Formules détectées
                              </p>
                              <div className="space-y-1.5 text-[12.5px]">
                                {result.keyFormulas.map((f, i) => (
                                  <ScientificMarkdown key={i} content={f} />
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Save to Course inline drawer */}
                  {saveOpen && (
                    <div
                      className={`flex flex-col gap-3 rounded-2xl border p-3.5 ${cardCls}`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                          <BookOpen className="size-3.5" style={{ color: accentHex }} />
                          Enregistrer dans Matières & Cours (PDF)
                        </span>
                        <button
                          type="button"
                          onClick={() => setSaveOpen(false)}
                          className={`cursor-pointer text-xs ${mutedCls}`}
                        >
                          Annuler
                        </button>
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <select
                          value={selectedSubject}
                          onChange={(e) => setSelectedSubject(e.target.value)}
                          className={`rounded-xl border px-3 py-2 text-xs outline-none ${surfaceCls}`}
                        >
                          {subjects.map((s) => (
                            <option key={s.id} value={s.name}>
                              {s.name}
                            </option>
                          ))}
                          {subjects.length === 0 && (
                            <option value="Général">Général</option>
                          )}
                        </select>
                        <input
                          type="text"
                          value={chapterDraft}
                          onChange={(e) => setChapterDraft(e.target.value)}
                          placeholder="Chapitre (ex. Documents numérisés)"
                          className={`rounded-xl border px-3 py-2 text-xs outline-none ${surfaceCls}`}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleSaveToCourse()}
                        style={{ backgroundColor: accentHex }}
                        className="inline-flex cursor-pointer items-center justify-center gap-1.5 self-end rounded-xl px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
                      >
                        <Check className="size-3.5" />
                        Confirmer l'enregistrement
                      </button>
                    </div>
                  )}
                </div>
              ) : null}
            </div>

            {/* Footer actions */}
            {!isLoading && result && (
              <div
                className={`flex shrink-0 flex-wrap items-center justify-between gap-2 border-t px-4 py-3 sm:px-5 ${
                  isLight ? "border-black/8 bg-slate-50/70" : "border-white/10 bg-white/[0.02]"
                }`}
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`mr-1 text-[11px] font-medium ${mutedCls}`}>
                    Exporter :
                  </span>
                  {(["pdf", "docx", "md", "txt"] as ScannerExportFormat[]).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      disabled={Boolean(exportingFmt)}
                      onClick={() => void handleExport(fmt)}
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold uppercase transition-colors disabled:opacity-50 ${cardCls} ${
                        isLight ? "hover:bg-black/5" : "hover:bg-white/10"
                      }`}
                    >
                      {exportingFmt === fmt ? (
                        <Loader2 className="size-3 animate-spin" />
                      ) : (
                        <Download className="size-3" />
                      )}
                      {fmt}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSaveOpen((prev) => !prev)}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${cardCls} ${
                      isLight ? "hover:bg-black/5" : "hover:bg-white/10"
                    }`}
                  >
                    <FolderPlus className="size-3.5" style={{ color: accentHex }} />
                    Ajouter au cours
                  </button>

                  {onReplaceOnBoard && result.plainTranscription?.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        const text = (
                          result.plainTranscription ||
                          editedMarkdown ||
                          result.summary
                        ).trim();
                        if (!text) return;
                        onReplaceOnBoard(text);
                        onClose();
                      }}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                        isLight
                          ? "border-emerald-500/40 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                          : "border-emerald-400/35 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
                      }`}
                    >
                      <Type className="size-3.5" />
                      Remplacer sur le tableau
                    </button>
                  )}

                  {onSendToChat && (
                    <button
                      type="button"
                      onClick={handleSendToChat}
                      style={{ backgroundColor: accentHex }}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90"
                    >
                      <Send className="size-3.5" />
                      Envoyer au Chat IA
                    </button>
                  )}
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}

      {pdfReaderState && (
        <div className="fixed inset-0 z-[140]">
          <FullscreenPdfWorkspace
            open
            src={pdfReaderState.src}
            fileName={pdfReaderState.fileName}
            sourceSummary={editedMarkdown || result?.markdownContent || result?.summary}
            pdfDataUrl={pdfReaderState.dataUrl}
            subjectName={result?.subject}
            chapterLabel={result?.chapter}
            themeMode={themeMode}
            onClose={() => setPdfReaderState(null)}
            onDownload={() => void handleExport("pdf")}
          />
        </div>
      )}
    </AnimatePresence>
  );
};
