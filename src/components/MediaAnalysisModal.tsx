"use client";

import React, { useEffect, useRef, useState } from "react";
import { apiFetch } from "../lib/requestGuard";
import { clock, transcribeMedia } from "../lib/mediaTranscript.ts";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  BookOpen,
  Check,
  Clock,
  Copy,
  Download,
  FileAudio,
  FileVideo,
  Headphones,
  Loader2,
  Send,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { ScientificMarkdown } from "./ScientificMarkdown";
import {
  exportScannedBundle,
  type ScannerExportFormat,
} from "../lib/scannerExport";
import type { ColorThemeMode } from "../types/themeMode";

type MediaAnalysisMode = "transcript" | "summary" | "detailed";

interface MediaSegment {
  timestamp: string;
  label: string;
  content: string;
}

interface MediaAnalysisResult {
  title: string;
  mediaKind: "audio" | "video";
  mode: MediaAnalysisMode;
  sourceFileName: string;
  durationEstimate: string;
  summary: string;
  transcript: string;
  segments: MediaSegment[];
  keyPoints: string[];
  keyFormulas: string[];
  revisionQuestions: string[];
  markdownContent: string;
}

export interface MediaAnalysisModalProps {
  open: boolean;
  themeMode?: ColorThemeMode;
  accentHex?: string;
  onClose: () => void;
  onSendToChat: (prompt: string) => void;
}

const MAX_MEDIA_BYTES = 200 * 1024 * 1024;

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

export const MediaAnalysisModal: React.FC<MediaAnalysisModalProps> = ({
  open,
  themeMode = "dark",
  accentHex = "#38bdf8",
  onClose,
  onSendToChat,
}) => {
  const isLight = themeMode === "light";
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    size: number;
    kind: "audio" | "video";
    previewUrl: string;
    file: File;
  } | null>(null);
  const [mode, setMode] = useState<MediaAnalysisMode>("detailed");
  const [instructions, setInstructions] = useState("");
  const [isDragging, setIsDragging] = useState(false);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [step, setStep] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MediaAnalysisResult | null>(null);
  const [resultView, setResultView] = useState<"study" | "transcript" | "markdown">(
    "study"
  );
  const [copied, setCopied] = useState(false);
  const [exportingFmt, setExportingFmt] = useState<ScannerExportFormat | null>(null);

  useEffect(() => {
    return () => {
      if (selectedFile?.previewUrl) {
        URL.revokeObjectURL(selectedFile.previewUrl);
      }
    };
  }, [selectedFile?.previewUrl]);

  const loadMediaFile = (file: File) => {
    setError(null);
    setResult(null);
    const mime = file.type.split(";")[0].trim().toLowerCase();
    const isAudio = mime.startsWith("audio/");
    const isVideo = mime.startsWith("video/");
    if (!isAudio && !isVideo) {
      setError(
        "Format non pris en charge. Choisis un fichier audio (MP3, WAV, M4A, OGG, WEBM, FLAC) ou vidéo (MP4, WEBM, MOV)."
      );
      return;
    }
    if (file.size > MAX_MEDIA_BYTES) {
      setError(
        `Fichier trop volumineux (${formatBytes(file.size)}). La limite est de 200 Mo.`
      );
      return;
    }

    setSelectedFile({
      name: file.name,
      size: file.size,
      kind: isVideo ? "video" : "audio",
      previewUrl: URL.createObjectURL(file),
      file,
    });
  };

  const handleAnalyze = async () => {
    if (!selectedFile || isAnalyzing) return;
    setError(null);
    setIsAnalyzing(true);
    try {
      const { seconds, segments } = await transcribeMedia(selectedFile.file, (done, total) =>
        setStep(`Retranscription ${done + 1}/${total}`)
      );
      const transcript = segments.map((s) => `[${s.at}] ${s.text}`).join("\n\n");
      const title = selectedFile.name.replace(/\.[^.]+$/, "");
      const base: MediaAnalysisResult = {
        title,
        mediaKind: selectedFile.kind,
        mode,
        sourceFileName: selectedFile.name,
        durationEstimate: clock(seconds),
        summary: "",
        transcript,
        segments: segments.map((s, i) => ({ timestamp: s.at, label: `Partie ${i + 1}`, content: s.text })),
        keyPoints: [],
        keyFormulas: [],
        revisionQuestions: [],
        markdownContent: `# ${title}\n\n${transcript}`,
      };
      // Le texte est gardé même si l'assistant n'est pas disponible ensuite.
      setResult(base);
      if (mode !== "transcript") {
        setStep("Rédaction de la fiche");
        const res = await apiFetch("/api/learning/fiche/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title,
            sourceText: transcript,
            instructions: [
              mode === "summary" ? "Résumé très court, 3 parties au plus." : "Fiche détaillée, fidèle à l'enregistrement.",
              instructions.trim(),
            ].join(" "),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(`${data?.error || "La fiche n'a pas pu être rédigée."} Le texte reste disponible.`);
        const sections: { heading: string; content: string }[] = data.sections ?? [];
        setResult({
          ...base,
          title: data.title || title,
          summary: data.summary || "",
          keyPoints: sections.map((s) => s.heading),
          keyFormulas: data.keyFormulas ?? [],
          revisionQuestions: (data.recallCues ?? []).map((c: { question: string }) => c.question),
          markdownContent: [
            `# ${data.title || title}`,
            data.summary,
            ...sections.map((s) => `## ${s.heading}\n\n${s.content}`),
          ].join("\n\n"),
        });
      }
      setResultView(mode === "transcript" ? "transcript" : "study");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erreur pendant l'analyse audiovisuelle."
      );
    } finally {
      setIsAnalyzing(false);
      setStep("");
    }
  };

  const handleCopy = async () => {
    if (!result) return;
    const text =
      resultView === "transcript"
        ? result.transcript
        : result.markdownContent || result.summary;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleExport = async (format: ScannerExportFormat) => {
    if (!result || exportingFmt) return;
    setExportingFmt(format);
    try {
      await exportScannedBundle({
        title: result.title || result.sourceFileName || "Analyse média",
        mode: "digital",
        format,
        markdown:
          result.markdownContent ||
          `# ${result.title}\n\n${result.summary}\n\n## Retranscription\n\n${result.transcript}`,
        pages: [],
        enhanceMode: "original",
        download: true,
      });
    } finally {
      setExportingFmt(null);
    }
  };

  const handleSend = () => {
    if (!result) return;
    const label = result.mediaKind === "video" ? "vidéo" : "audio";
    const payload = [
      `Voici l'analyse de mon fichier ${label} « ${result.title} » (${result.sourceFileName}) :`,
      "",
      result.summary ? `### Résumé\n${result.summary}` : "",
      result.markdownContent || result.transcript,
      "",
      "Utilise ces éléments pour répondre à mes questions ou approfondir le cours.",
    ]
      .filter(Boolean)
      .join("\n");
    onSendToChat(payload.slice(0, 14000));
    onClose();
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
                  <Headphones className="size-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-[14.5px] font-bold tracking-tight">
                    Écouter un cours enregistré
                  </h2>
                  <p className={`truncate text-[11px] ${mutedCls}`}>
                    Retranscription horodatée, résumé et étude détaillée de tes cours enregistrés.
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

            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*,video/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) loadMediaFile(file);
                e.target.value = "";
              }}
            />

            {/* Body */}
            <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4 sm:p-5">
              {/* Dropzone / Selected file preview */}
              {!selectedFile ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) loadMediaFile(file);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  style={isDragging ? { borderColor: accentHex } : undefined}
                  className={`flex min-h-[190px] cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${cardCls}`}
                >
                  <div
                    className="flex size-12 items-center justify-center rounded-2xl"
                    style={{ backgroundColor: `${accentHex}1f`, color: accentHex }}
                  >
                    <Upload className="size-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">
                      Dépose un fichier audio ou vidéo
                    </p>
                    <p className={`mt-1 text-xs ${mutedCls}`}>
                      MP3, WAV, M4A, OGG, FLAC, MP4, WEBM, MOV · 5 minutes au plus
                    </p>
                  </div>
                </div>
              ) : (
                <div className={`flex flex-col gap-3 rounded-2xl border p-3.5 ${cardCls}`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      {selectedFile.kind === "video" ? (
                        <FileVideo className="size-5 shrink-0" style={{ color: accentHex }} />
                      ) : (
                        <FileAudio className="size-5 shrink-0" style={{ color: accentHex }} />
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold">{selectedFile.name}</p>
                        <p className={`text-[11px] ${mutedCls}`}>
                          {selectedFile.kind === "video" ? "Vidéo" : "Audio"} ·{" "}
                          {formatBytes(selectedFile.size)}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFile(null);
                        setResult(null);
                        setError(null);
                      }}
                      className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-medium ${mutedCls} ${
                        isLight ? "hover:bg-black/6" : "hover:bg-white/10"
                      }`}
                    >
                      Changer
                    </button>
                  </div>

                  {selectedFile.kind === "video" ? (
                    <video
                      src={selectedFile.previewUrl}
                      controls
                      className="max-h-56 w-full rounded-xl bg-black"
                    />
                  ) : (
                    <audio src={selectedFile.previewUrl} controls className="w-full" />
                  )}

                  {/* Mode selector + instructions */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {(
                      [
                        { id: "transcript", label: "Retranscription" },
                        { id: "summary", label: "Résumé rapide" },
                        { id: "detailed", label: "Analyse détaillée" },
                      ] as Array<{ id: MediaAnalysisMode; label: string }>
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setMode(m.id)}
                        style={
                          mode === m.id
                            ? { backgroundColor: accentHex, color: "#fff" }
                            : undefined
                        }
                        className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          mode === m.id ? "border-transparent" : `${cardCls} ${mutedCls}`
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      value={instructions}
                      onChange={(e) => setInstructions(e.target.value)}
                      placeholder="Consigne optionnelle (ex. extrais les définitions et dates clés)"
                      className={`flex-1 rounded-xl border px-3 py-2 text-xs outline-none ${surfaceCls}`}
                    />
                    <button
                      type="button"
                      disabled={isAnalyzing}
                      onClick={() => void handleAnalyze()}
                      style={{ backgroundColor: accentHex }}
                      className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                    >
                      {isAnalyzing ? (
                        <>
                          <Loader2 className="size-3.5 animate-spin" />
                          {step || "Préparation du son"}…
                        </>
                      ) : (
                        <>
                          <Sparkles className="size-3.5" />
                          Analyser
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {error && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-500">
                  <AlertTriangle className="size-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* Results */}
              {result && !isAnalyzing && (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className={`inline-flex rounded-xl border p-1 ${cardCls}`}>
                      {(
                        [
                          { id: "study", label: "Étude & chapitres" },
                          { id: "transcript", label: "Retranscription" },
                          { id: "markdown", label: "Fiche complète" },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setResultView(tab.id)}
                          style={
                            resultView === tab.id
                              ? { backgroundColor: accentHex, color: "#fff" }
                              : undefined
                          }
                          className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                            resultView === tab.id ? "" : mutedCls
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-2">
                      {result.durationEstimate && (
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-medium tabular-nums ${mutedCls}`}
                        >
                          <Clock className="size-3" />
                          {result.durationEstimate}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={handleCopy}
                        className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${cardCls}`}
                      >
                        {copied ? (
                          <Check className="size-3 text-emerald-500" />
                        ) : (
                          <Copy className="size-3" />
                        )}
                        {copied ? "Copié" : "Copier"}
                      </button>
                    </div>
                  </div>

                  {resultView === "study" && (
                    <div className="flex flex-col gap-3">
                      <div className={`rounded-2xl border p-3.5 ${cardCls}`}>
                        <p className="mb-1 text-[11px] font-bold tracking-wide uppercase opacity-65">
                          Résumé
                        </p>
                        <p className="text-[13px] leading-relaxed">
                          {result.summary || "Lis le texte ci-dessous, ou choisis « Analyse détaillée » pour obtenir une fiche."}
                        </p>
                      </div>

                      {result.segments.length > 0 && (
                        <div className="flex flex-col gap-2">
                          <p className="text-[11px] font-bold tracking-wide uppercase opacity-65">
                            Découpage horodaté
                          </p>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {result.segments.map((seg, i) => (
                              <div key={i} className={`rounded-xl border p-3 ${cardCls}`}>
                                <div className="mb-1 flex items-center gap-2">
                                  <span
                                    className="rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums"
                                    style={{
                                      backgroundColor: `${accentHex}20`,
                                      color: accentHex,
                                    }}
                                  >
                                    {seg.timestamp}
                                  </span>
                                  <span className="truncate text-xs font-bold">
                                    {seg.label}
                                  </span>
                                </div>
                                <p className={`text-[12px] leading-snug ${mutedCls}`}>
                                  {seg.content}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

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
                        {result.revisionQuestions.length > 0 && (
                          <div className={`rounded-2xl border p-3.5 ${cardCls}`}>
                            <p className="mb-1.5 inline-flex items-center gap-1 text-[11px] font-bold tracking-wide uppercase opacity-65">
                              <BookOpen className="size-3" />
                              Questions de révision
                            </p>
                            <ul className="space-y-1 text-[12.5px]">
                              {result.revisionQuestions.map((q, i) => (
                                <li key={i} className="flex gap-2">
                                  <span className="font-mono text-[11px] opacity-60">
                                    {i + 1}.
                                  </span>
                                  <span>{q}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {resultView === "transcript" && (
                    <div
                      className={`max-h-[38vh] overflow-y-auto rounded-2xl border p-4 text-[13px] leading-relaxed whitespace-pre-wrap ${cardCls}`}
                    >
                      {result.transcript || "Aucune retranscription retournée."}
                    </div>
                  )}

                  {resultView === "markdown" && (
                    <div
                      className={`max-h-[38vh] overflow-y-auto rounded-2xl border p-4 text-[13.5px] leading-relaxed ${cardCls}`}
                    >
                      <ScientificMarkdown content={result.markdownContent} />
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            {result && !isAnalyzing && (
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
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold uppercase ${cardCls}`}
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

                <button
                  type="button"
                  onClick={handleSend}
                  style={{ backgroundColor: accentHex }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
                >
                  <Send className="size-3.5" />
                  Envoyer au Chat IA
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
