"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiFetch } from "../lib/requestGuard";
import { getPreferredActiveModelId } from "../lib/dynamicModelsStore";
import {
  ArrowUp,
  BookOpen,
  Camera,
  CheckCircle2,
  Circle,
  Copy,
  Download,
  Eye,
  FilePlus2,
  FileText,
  Highlighter,
  History,
  Layers,
  Loader2,
  MessageSquarePlus,
  Mic,
  MousePointer,
  NotebookPen,
  PanelRightClose,
  PenTool,
  Plus,
  Presentation,
  Redo2,
  Sparkles,
  Square,
  Strikethrough,
  Trash2,
  Underline,
  Undo2,
  Volume2,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { consumeChatStream } from "../lib/chatStream";
import {
  buildHandDrawnPdfStrokePath,
  loadPdfAnnotations,
  savePdfAnnotations,
  upsertOrRemodulateMark,
  type PdfAnnotation,
  type PdfNormalizedRect,
} from "../lib/pdfAnnotations";
import { correctExerciseFile } from "../lib/exerciseCorrection";
import { ExerciseReaderTools } from "./ExerciseReaderTools";
import { DocSummaryActions } from "./DocSummaryActions";
import {
  PDF_DISCUSSIONS_UPDATED_EVENT,
  PDF_HISTORY_MIN_REQUESTS,
  buildPdfDocumentKey,
  deletePdfDiscussion,
  loadPdfDiscussions,
  loadPdfPersonalNote,
  savePdfPersonalNote,
  upsertPdfDiscussion,
  type PdfDiscussionMessage,
  type PdfDiscussionThread,
} from "../types/pdfChatHistory";
import {
  SIDEBAR_THEME_PRESETS,
  getThemeActionColors,
  type SidebarThemePalette,
} from "../types/sidebarTheme";
import { type ColorThemeMode } from "../types/themeMode";
import { ScientificMarkdown } from "./ScientificMarkdown";
import { StreamingText } from "./StreamingText";
import { type MarkType } from "./ui/kokonut-marker-text";
import { PDFViewer, type PDFViewerPageOverlayProps } from "./ui/pdf-viewer";
import { AudioTrackPanel } from "./AudioTrackPanel";
import {
  startVoiceRecording,
  type ActiveVoiceRecording,
} from "../lib/voiceInput";
import {
  dispatchOpenInTableau,
  useAcademicPreferences,
  useAutoSanctuary,
} from "../lib/pedagogicalEngine";
import {
  loadRevisionSheets,
  saveRevisionSheets,
  type RevisionSheet,
} from "../types/learningSpace";

export interface PdfFlashcardTriggerPayload {
  fileName: string;
  subjectName?: string;
  chapterLabel?: string;
  summaryText?: string;
  dataUrl?: string;
  base64?: string;
  mimeType?: string;
}

interface FullscreenPdfWorkspaceProps {
  open: boolean;
  src: string;
  fileName: string;
  subjectName?: string;
  chapterLabel?: string;
  sourceSummary?: string;
  pdfDataUrl?: string;
  pdfBase64?: string;
  showUpload?: boolean;
  themePalette?: SidebarThemePalette;
  themeMode?: ColorThemeMode;
  initialOpenSummarySidebar?: boolean;
  initialThread?: PdfDiscussionThread | null;
  isUnsavedScan?: boolean;
  isExercise?: boolean;
  availableSubjects?: string[];
  onSaveScannedDocument?: (info: {
    title: string;
    subjectName: string;
    chapterLabel: string;
  }) => void;
  onClose: () => void;
  onPdfUpload?: (file: File) => void;
  onDownload?: () => void;
  onGenerateFlashcards?: (payload: PdfFlashcardTriggerPayload) => void;
}

const MAX_INLINE_PDF_BYTES = 10 * 1024 * 1024; // 10 MB safe cap for base64 payload

async function blobUrlToBase64Pdf(src: string): Promise<string | null> {
  if (!src) return null;
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    const blob = await res.blob();
    if (blob.size > MAX_INLINE_PDF_BYTES) return null;
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result !== "string") {
          resolve(null);
          return;
        }
        const commaIdx = reader.result.indexOf(",");
        resolve(commaIdx >= 0 ? reader.result.slice(commaIdx + 1) : reader.result);
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export const FullscreenPdfWorkspace: React.FC<FullscreenPdfWorkspaceProps> = ({
  open,
  src,
  fileName,
  subjectName,
  chapterLabel,
  sourceSummary,
  pdfDataUrl,
  pdfBase64,
  showUpload = false,
  themePalette,
  themeMode = "dark",
  initialOpenSummarySidebar = false,
  initialThread = null,
  isUnsavedScan = false,
  isExercise,
  availableSubjects,
  onSaveScannedDocument,
  onClose,
  onPdfUpload,
  onDownload,
  onGenerateFlashcards,
}) => {
  const isLight = themeMode === "light";
  const resolvedPalette = themePalette ?? SIDEBAR_THEME_PRESETS.orange;
  const actionColors = getThemeActionColors(resolvedPalette, themeMode);
  const accentHex = actionColors.accentHex;
  const edgeCss = actionColors.edgeCss;

  const [scanSaved, setScanSaved] = useState(false);
  const [savePopoverOpen, setSavePopoverOpen] = useState(false);
  const [saveTitleDraft, setSaveTitleDraft] = useState(() =>
    fileName.replace(/\.pdf$/i, "")
  );
  const [saveSubjectDraft, setSaveSubjectDraft] = useState(
    () => subjectName || availableSubjects?.[0] || "Mathématiques"
  );
  const [saveChapterDraft, setSaveChapterDraft] = useState(
    () => chapterLabel || "Documents scannés"
  );

  useEffect(() => {
    setScanSaved(false);
    setSavePopoverOpen(false);
    setSaveTitleDraft(fileName.replace(/\.pdf$/i, ""));
    setSaveSubjectDraft(
      subjectName || availableSubjects?.[0] || "Mathématiques"
    );
    setSaveChapterDraft(chapterLabel || "Documents scannés");
  }, [availableSubjects, chapterLabel, fileName, isUnsavedScan, src, subjectName]);

  const showSaveOnlyDock = Boolean(isUnsavedScan && !scanSaved);

  const documentKey = useMemo(
    () =>
      initialThread?.documentKey ||
      buildPdfDocumentKey(fileName, subjectName, chapterLabel),
    [chapterLabel, fileName, initialThread?.documentKey, subjectName]
  );

  const [sidebarOpen, setSidebarOpen] = useState(
    Boolean(initialOpenSummarySidebar || initialThread)
  );
  const [sidebarTab, setSidebarTab] = useState<"ai" | "notes">("ai");
  const [historyDrawerOpen, setHistoryDrawerOpen] = useState(false);

  const [threadId, setThreadId] = useState<string>(
    () =>
      initialThread?.id ||
      `pdf-chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
  );
  const [threadCreatedAt, setThreadCreatedAt] = useState<number>(
    () => initialThread?.createdAt || Date.now()
  );
  const [messages, setMessages] = useState<PdfDiscussionMessage[]>(
    () => initialThread?.messages ?? []
  );
  const [requestCount, setRequestCount] = useState<number>(
    () => initialThread?.requestCount ?? 0
  );
  const [personalNotes, setPersonalNotes] = useState<string>(() =>
    initialThread?.personalNotes ?? loadPdfPersonalNote(documentKey)
  );

  const [savedThreads, setSavedThreads] = useState<PdfDiscussionThread[]>(() =>
    loadPdfDiscussions()
  );
  const [promptInput, setPromptInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [copiedNoteBanner, setCopiedNoteBanner] = useState(false);
  const [audioPanelOpen, setAudioPanelOpen] = useState(false);
  const [isPdfRecording, setIsPdfRecording] = useState(false);
  const [isPdfTranscribing, setIsPdfTranscribing] = useState(false);
  const pdfRecorderRef = useRef<ActiveVoiceRecording | null>(null);

  // Active Reading Mode (Sanctuary) + Cornell Notes Conversion
  const academicPrefs = useAcademicPreferences();
  const [activeReadingMode, setActiveReadingMode] = useState(false);
  const [cornellCues, setCornellCues] = useState("");
  const [noteConvertedMsg, setNoteConvertedMsg] = useState<string | null>(null);
  const [remodulatedToast, setRemodulatedToast] = useState<string | null>(null);
  const [isCorrectingEx, setIsCorrectingEx] = useState(false);
  const exerciseFileInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showRemodulatedFeedback = useCallback(() => {
    setRemodulatedToast("Zone déjà annotée · ajustée");
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(
      () => setRemodulatedToast(null),
      1900
    );
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const runExerciseCorrection = useCallback(
    async (file: File) => {
      setSidebarOpen(true);
      setSidebarTab("ai");
      setIsCorrectingEx(true);
      const userMsgId = `pdf-ex-u-${Date.now()}`;
      setMessages((prev) => [
        ...prev,
        {
          id: userMsgId,
          role: "user",
          text: `Corriger l'exercice : ${file.name}`,
          createdAt: Date.now(),
        },
      ]);
      try {
        const result = await correctExerciseFile(file, {
          subject: subjectName || "Général",
          contextTitle: fileName,
        });
        setMessages((prev) => [
          ...prev,
          {
            id: `pdf-ex-a-${Date.now()}`,
            role: "assistant",
            text: result.correctionMarkdown,
            createdAt: Date.now(),
          },
        ]);
      } catch (err) {
        setMessages((prev) => [
          ...prev,
          {
            id: `pdf-ex-err-${Date.now()}`,
            role: "assistant",
            text:
              err instanceof Error
                ? err.message
                : "Impossible de corriger cet exercice.",
            createdAt: Date.now(),
          },
        ]);
      } finally {
        setIsCorrectingEx(false);
      }
    },
    [fileName, subjectName]
  );

  const handleCorrectExerciseUpload = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;
      await runExerciseCorrection(file);
    },
    [runExerciseCorrection]
  );

  useAutoSanctuary(
    Boolean(open && activeReadingMode),
    {
      id: `pdf-${documentKey}`,
      source: "pdf",
      title: fileName,
      subject: subjectName || "Général",
      subtitle: "Lecture active PDF",
    }
  );

  useEffect(() => {
    return () => {
      pdfRecorderRef.current?.cancel();
      pdfRecorderRef.current = null;
    };
  }, []);

  // Direct On-PDF Annotation State with Undo/Redo History (Ctrl+Z / Ctrl+Y)
  const [annotOpen, setAnnotOpen] = useState(false);
  const [annotTool, setAnnotTool] = useState<"cursor" | MarkType | "note">("cursor");
  const [annotColor, setAnnotColor] = useState("#facc15");
  const [annotHistory, setAnnotHistory] = useState<{
    past: PdfAnnotation[][];
    present: PdfAnnotation[];
    future: PdfAnnotation[][];
  }>(() => ({
    past: [],
    present: loadPdfAnnotations(documentKey),
    future: [],
  }));
  const annotations = annotHistory.present;
  const canUndoAnnotations = annotHistory.past.length > 0;
  const canRedoAnnotations = annotHistory.future.length > 0;
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [dragDraft, setDragDraft] = useState<{
    pageNumber: number;
    startXPct: number;
    startYPct: number;
    currXPct: number;
    currYPct: number;
  } | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const cachedPdfBase64Ref = useRef<string | null>(pdfBase64 ?? null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const autoTriggeredRef = useRef(false);
  const capturedTextJustNowRef = useRef<number>(0);
  const dragDraftRef = useRef<typeof dragDraft>(null);
  dragDraftRef.current = dragDraft;

  // Sync saved PDF discussions live across components
  useEffect(() => {
    const sync = () => setSavedThreads(loadPdfDiscussions());
    window.addEventListener(PDF_DISCUSSIONS_UPDATED_EVENT, sync);
    return () => window.removeEventListener(PDF_DISCUSSIONS_UPDATED_EVENT, sync);
  }, []);

  // Reset conversation state when opening a different PDF or thread
  useEffect(() => {
    if (!open) return;
    cachedPdfBase64Ref.current =
      pdfBase64 ??
      (pdfDataUrl && pdfDataUrl.includes(",")
        ? pdfDataUrl.split(",")[1]
        : null);

    if (initialThread) {
      setThreadId(initialThread.id);
      setThreadCreatedAt(initialThread.createdAt);
      setMessages(initialThread.messages);
      setRequestCount(initialThread.requestCount);
      setPersonalNotes(
        initialThread.personalNotes ??
          loadPdfPersonalNote(initialThread.documentKey)
      );
      setSidebarOpen(true);
      autoTriggeredRef.current = true;
    } else {
      setThreadId(
        `pdf-chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      );
      setThreadCreatedAt(Date.now());
      let cachedMsgs: PdfDiscussionMessage[] = [];
      try {
        const rawCache = localStorage.getItem(
          `xelup_pdf_summary_cache_v1:${documentKey}`
        );
        if (rawCache) {
          const parsed = JSON.parse(rawCache);
          if (Array.isArray(parsed)) cachedMsgs = parsed as PdfDiscussionMessage[];
        }
      } catch {
        cachedMsgs = [];
      }
      setMessages(cachedMsgs);
      setRequestCount(cachedMsgs.filter((m) => m.role === "user").length);
      setPersonalNotes(loadPdfPersonalNote(documentKey));
      setSidebarOpen(Boolean(initialOpenSummarySidebar));
      autoTriggeredRef.current = cachedMsgs.length > 0;
    }
    setHistoryDrawerOpen(false);
    setSidebarTab("ai");
    setAnnotHistory({
      past: [],
      present: loadPdfAnnotations(documentKey),
      future: [],
    });
    setActiveNoteId(null);
    setDragDraft(null);
  }, [
    documentKey,
    initialOpenSummarySidebar,
    initialThread,
    open,
    pdfBase64,
    pdfDataUrl,
  ]);

  // Persist personal notes per PDF
  useEffect(() => {
    if (!open || !documentKey) return;
    savePdfPersonalNote(documentKey, personalNotes);
  }, [documentKey, open, personalNotes]);

  // Persist direct PDF annotations per documentKey
  useEffect(() => {
    if (!open || !documentKey) return;
    savePdfAnnotations(documentKey, annotations);
  }, [annotations, documentKey, open]);

  // Auto-promote / persist PDF conversation as soon as requestCount >= 3
  useEffect(() => {
    if (!open || requestCount < PDF_HISTORY_MIN_REQUESTS || messages.length === 0) {
      return;
    }
    const thread: PdfDiscussionThread = {
      id: threadId,
      documentKey,
      fileName,
      subjectName,
      chapterLabel,
      messages,
      requestCount,
      personalNotes,
      createdAt: threadCreatedAt,
      updatedAt: Date.now(),
    };
    const next = upsertPdfDiscussion(thread);
    setSavedThreads(next);
  }, [
    chapterLabel,
    documentKey,
    fileName,
    messages,
    open,
    personalNotes,
    requestCount,
    subjectName,
    threadCreatedAt,
    threadId,
  ]);

  // Scroll to bottom inside right AI panel when streaming
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, isStreaming]);

  // Escape closes reader; Ctrl+Z / Ctrl+Y undo/redo annotations
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (historyDrawerOpen) {
          setHistoryDrawerOpen(false);
          return;
        }
        onClose();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const target = e.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT" ||
            target.isContentEditable)
        ) {
          return;
        }
        const key = e.key.toLowerCase();
        if (key === "z" && !e.shiftKey) {
          if (annotHistory.past.length > 0) {
            e.preventDefault();
            setAnnotHistory((prev) => {
              if (prev.past.length === 0) return prev;
              const previous = prev.past[prev.past.length - 1];
              return {
                past: prev.past.slice(0, -1),
                present: previous,
                future: [prev.present, ...prev.future.slice(0, 60)],
              };
            });
          }
        } else if (key === "y" || (key === "z" && e.shiftKey)) {
          if (annotHistory.future.length > 0) {
            e.preventDefault();
            setAnnotHistory((prev) => {
              if (prev.future.length === 0) return prev;
              const next = prev.future[0];
              return {
                past: [...prev.past.slice(-60), prev.present],
                present: next,
                future: prev.future.slice(1),
              };
            });
          }
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [annotHistory.future.length, annotHistory.past.length, historyDrawerOpen, onClose, open]);

  // Abort active AI stream on close/unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const resolvePdfAttachmentBase64 = useCallback(async () => {
    if (cachedPdfBase64Ref.current) return cachedPdfBase64Ref.current;
    if (pdfDataUrl && pdfDataUrl.includes(",")) {
      const extracted = pdfDataUrl.split(",")[1];
      cachedPdfBase64Ref.current = extracted;
      return extracted;
    }
    if (src) {
      const converted = await blobUrlToBase64Pdf(src);
      if (converted) {
        cachedPdfBase64Ref.current = converted;
      }
      return converted;
    }
    return null;
  }, [pdfDataUrl, src]);

  const sendPdfAiPrompt = useCallback(
    async (rawPrompt: string, displayLabel?: string) => {
      const trimmed = rawPrompt.trim();
      if (!trimmed || isStreaming) return;

      const now = Date.now();
      const userMsgId = `pdf-u-${now}`;
      const assistantMsgId = `pdf-a-${now + 1}`;
      const visiblePrompt = displayLabel?.trim() || trimmed;

      const nextHistoryPayload = messages
        .filter((m) => !m.error && m.text.trim().length > 0)
        .slice(-10)
        .map((m) => ({
          role: m.role,
          text: m.text,
        }));

      const userMsg: PdfDiscussionMessage = {
        id: userMsgId,
        role: "user",
        text: visiblePrompt,
        createdAt: now,
      };
      const assistantPlaceholder: PdfDiscussionMessage = {
        id: assistantMsgId,
        role: "assistant",
        text: "",
        createdAt: now + 1,
      };

      setMessages((prev) => [...prev, userMsg, assistantPlaceholder]);
      setRequestCount((prev) => prev + 1);
      setIsStreaming(true);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const inlineBase64 = await resolvePdfAttachmentBase64();
        const contextHeader = [
          `Document PDF consulté : « ${fileName} »`,
          subjectName ? `Matière : ${subjectName}` : "",
          chapterLabel ? `Chapitre : ${chapterLabel}` : "",
          !inlineBase64 && sourceSummary
            ? `Contenu textuel disponible :\n${sourceSummary.slice(0, 6000)}`
            : sourceSummary
              ? `Résumé complémentaire enregistré :\n${sourceSummary.slice(0, 2000)}`
              : "",
        ]
          .filter(Boolean)
          .join("\n");

        const fullPrompt = `${contextHeader}\n\nDemande de l'élève :\n${trimmed}`;

        const response = await apiFetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            modelId: getPreferredActiveModelId(),
            thinkingLevel: "balanced",
            academicTier: academicPrefs.academicTier,
            prompt: fullPrompt,
            attachments: inlineBase64
              ? [
                  {
                    name: fileName || "document.pdf",
                    mimeType: "application/pdf",
                    base64: inlineBase64,
                  },
                ]
              : [],
            history: nextHistoryPayload,
          }),
        });

        let accumulated = "";
        await consumeChatStream(response, (ev) => {
          if (ev.type === "chunk" && !ev.isThought) {
            accumulated += ev.text;
            const snapshot = accumulated;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId ? { ...m, text: snapshot } : m
              )
            );
          } else if (ev.type === "done") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId ? { ...m, elapsed: ev.elapsed } : m
              )
            );
          } else if (ev.type === "error") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId
                  ? {
                      ...m,
                      text:
                        accumulated ||
                        ev.error ||
                        "Impossible d'analyser ce PDF pour le moment.",
                      error: !accumulated,
                    }
                  : m
              )
            );
          }
        });
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId && !m.text.trim()
                ? { ...m, text: "Génération interrompue." }
                : m
            )
          );
        } else {
          const message =
            err instanceof Error
              ? err.message
              : "Impossible de contacter l'assistant PDF.";
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId ? { ...m, text: message, error: true } : m
            )
          );
        }
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setIsStreaming(false);
      }
    },
    [
      chapterLabel,
      fileName,
      isStreaming,
      messages,
      resolvePdfAttachmentBase64,
      sourceSummary,
      subjectName,
    ]
  );

  // Persist PDF summary/chat cache so reopening Notes & Résumés doesn't regenerate
  useEffect(() => {
    if (!open || isStreaming || messages.length === 0) return;
    try {
      localStorage.setItem(
        `xelup_pdf_summary_cache_v1:${documentKey}`,
        JSON.stringify(messages.slice(-24))
      );
    } catch {
      // ignore quota errors
    }
  }, [open, documentKey, isStreaming, messages]);

  // Trigger initial automatic AI summary when clicking "Noter & résumer"
  const handleToggleSummarySidebar = useCallback(() => {
    setSidebarOpen((prev) => {
      const next = !prev;
      if (next && !autoTriggeredRef.current && messages.length === 0) {
        autoTriggeredRef.current = true;
        void sendPdfAiPrompt(
          `Analyse et résume ce document PDF (« ${fileName} ») de façon claire et pédagogique :\n1. Idée générale et objectif du document\n2. Points clés, notions et définitions essentielles\n3. Formules, méthodes ou mécanismes importants (avec notation LaTeX/chimique propre)\n4. Conseils rapides pour retenir l'essentiel.`,
          `Résume et explique « ${fileName} »`
        );
      }
      return next;
    });
  }, [fileName, messages.length, sendPdfAiPrompt]);

  useEffect(() => {
    if (
      open &&
      initialOpenSummarySidebar &&
      !autoTriggeredRef.current &&
      messages.length === 0 &&
      !isStreaming
    ) {
      autoTriggeredRef.current = true;
      void sendPdfAiPrompt(
        `Analyse et résume ce document PDF (« ${fileName} ») de façon claire et pédagogique :\n1. Idée générale et objectif du document\n2. Points clés, notions et définitions essentielles\n3. Formules, méthodes ou mécanismes importants (avec notation LaTeX/chimique propre)\n4. Conseils rapides pour retenir l'essentiel.`,
        `Résume et explique « ${fileName} »`
      );
    }
  }, [open, initialOpenSummarySidebar, fileName, messages.length, isStreaming, sendPdfAiPrompt]);

  const handleSubmitFollowUp = useCallback(
    (e?: React.FormEvent) => {
      e?.preventDefault();
      if (!promptInput.trim() || isStreaming) return;
      const toSend = promptInput;
      setPromptInput("");
      void sendPdfAiPrompt(toSend);
    },
    [isStreaming, promptInput, sendPdfAiPrompt]
  );

  const handleDirectDownload = useCallback(() => {
    if (onDownload) {
      onDownload();
      return;
    }
    if (!src) return;
    const anchor = document.createElement("a");
    anchor.href = src;
    anchor.download = fileName.toLowerCase().endsWith(".pdf")
      ? fileName
      : `${fileName}.pdf`;
    anchor.rel = "noopener";
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
  }, [fileName, onDownload, src]);

  const handleTriggerFlashcards = useCallback(async () => {
    const latestAiExplanation = [...messages]
      .reverse()
      .find((m) => m.role === "assistant" && !m.error && m.text.trim().length > 0)
      ?.text;
    const inlineBase64 = await resolvePdfAttachmentBase64();
    const resolvedDataUrl =
      pdfDataUrl ||
      (inlineBase64 ? `data:application/pdf;base64,${inlineBase64}` : undefined);

    onGenerateFlashcards?.({
      fileName,
      subjectName,
      chapterLabel,
      summaryText: latestAiExplanation || sourceSummary,
      dataUrl: resolvedDataUrl,
      base64: inlineBase64 ?? undefined,
      mimeType: "application/pdf",
    });
    onClose();
  }, [
    chapterLabel,
    fileName,
    messages,
    onClose,
    onGenerateFlashcards,
    pdfDataUrl,
    resolvePdfAttachmentBase64,
    sourceSummary,
    subjectName,
  ]);

  const handleSaveAiTextToNotes = useCallback((aiText: string) => {
    if (!aiText.trim()) return;
    setPersonalNotes((prev) =>
      prev.trim() ? `${prev.trim()}\n\n---\n\n${aiText.trim()}` : aiText.trim()
    );
    setSidebarTab("notes");
    setCopiedNoteBanner(true);
    window.setTimeout(() => setCopiedNoteBanner(false), 2200);
  }, []);

  const handleLoadSavedThread = useCallback((thread: PdfDiscussionThread) => {
    abortControllerRef.current?.abort();
    setThreadId(thread.id);
    setThreadCreatedAt(thread.createdAt);
    setMessages(thread.messages);
    setRequestCount(thread.requestCount);
    if (typeof thread.personalNotes === "string") {
      setPersonalNotes(thread.personalNotes);
    }
    autoTriggeredRef.current = true;
    setHistoryDrawerOpen(false);
    setSidebarTab("ai");
  }, []);

  const handleStartNewPdfThread = useCallback(() => {
    abortControllerRef.current?.abort();
    setThreadId(`pdf-chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
    setThreadCreatedAt(Date.now());
    setMessages([]);
    setRequestCount(0);
    autoTriggeredRef.current = false;
    setHistoryDrawerOpen(false);
    setSidebarTab("ai");
  }, []);

  const handleToggleAnnotMode = useCallback(() => {
    setAnnotOpen((prev) => {
      const next = !prev;
      setAnnotTool(next ? "highlight" : "cursor");
      setDragDraft(null);
      return next;
    });
  }, []);

  const commitAnnotations = useCallback(
    (updater: (current: PdfAnnotation[]) => PdfAnnotation[]) => {
      setAnnotHistory((prev) => {
        const nextPresent = updater(prev.present);
        if (nextPresent === prev.present) return prev;
        return {
          past: [...prev.past.slice(-60), prev.present],
          present: nextPresent,
          future: [],
        };
      });
    },
    []
  );

  const handleTextSelectionCaptured = useCallback(
    ({
      pageNumber,
      rects,
    }: {
      pageNumber: number;
      rects: PdfNormalizedRect[];
    }) => {
      if (annotTool === "cursor" || annotTool === "note" || rects.length === 0) {
        return;
      }
      capturedTextJustNowRef.current = Date.now();
      setDragDraft(null);
      let wasRemodulated = false;
      commitAnnotations((prev) => {
        const result = upsertOrRemodulateMark(prev, {
          idPrefix: "pdf-mark",
          pageNumber,
          markType: annotTool,
          color: annotColor,
          rects,
        });
        wasRemodulated = result.remodulated;
        return result.nextAnnotations;
      });
      if (wasRemodulated) showRemodulatedFeedback();
    },
    [annotColor, annotTool, commitAnnotations, showRemodulatedFeedback]
  );

  const clientPointToLocalPagePercent = useCallback(
    (clientX: number, clientY: number, el: HTMLElement) => {
      const localW = el.clientWidth || el.offsetWidth;
      const localH = el.clientHeight || el.offsetHeight;
      if (localW <= 0 || localH <= 0) return null;

      // Invert any CSS rotation transform on parent <Rotate> wrapper so rotated pages map accurately
      const rotatedParent = el.parentElement;
      const parentTransform = rotatedParent
        ? window.getComputedStyle(rotatedParent).transform
        : "none";

      if (parentTransform && parentTransform !== "none" && rotatedParent) {
        try {
          const parentRect = rotatedParent.getBoundingClientRect();
          const m = new DOMMatrixReadOnly(parentTransform);
          const inv = m.inverse();
          const corners = [
            new DOMPoint(0, 0).matrixTransform(m),
            new DOMPoint(localW, 0).matrixTransform(m),
            new DOMPoint(0, localH).matrixTransform(m),
            new DOMPoint(localW, localH).matrixTransform(m),
          ];
          const minX = Math.min(...corners.map((c) => c.x));
          const minY = Math.min(...corners.map((c) => c.y));
          const ptInTransformedSpace = new DOMPoint(
            clientX - parentRect.left + minX,
            clientY - parentRect.top + minY
          ).matrixTransform(inv);

          return {
            xPct: Math.max(0, Math.min(100, (ptInTransformedSpace.x / localW) * 100)),
            yPct: Math.max(0, Math.min(100, (ptInTransformedSpace.y / localH) * 100)),
          };
        } catch {
          // fall through to standard rect math
        }
      }

      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      return {
        xPct: Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100)),
        yPct: Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100)),
      };
    },
    []
  );

  const dragPointerTypeRef = useRef<string>("mouse");

  const handlePagePointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>, pageNumber: number) => {
      if (
        annotTool === "cursor" ||
        !event.isPrimary ||
        (event.pointerType === "mouse" && event.button !== 0)
      ) {
        return;
      }
      const targetEl = event.target as HTMLElement | null;
      if (targetEl?.closest("[data-pdf-annot-ui='true']")) return;
      const pt = clientPointToLocalPagePercent(
        event.clientX,
        event.clientY,
        event.currentTarget
      );
      if (!pt) return;
      dragPointerTypeRef.current = event.pointerType || "mouse";
      if (event.pointerType !== "mouse") {
        event.preventDefault();
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // ignore unsupported pointer capture
        }
      }
      setDragDraft({
        pageNumber,
        startXPct: pt.xPct,
        startYPct: pt.yPct,
        currXPct: pt.xPct,
        currYPct: pt.yPct,
      });
    },
    [annotTool, clientPointToLocalPagePercent]
  );

  const handlePagePointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>, pageNumber: number) => {
      if (
        !event.isPrimary ||
        !dragDraftRef.current ||
        dragDraftRef.current.pageNumber !== pageNumber
      ) {
        return;
      }
      if (event.pointerType !== "mouse") {
        event.preventDefault();
      }
      const pt = clientPointToLocalPagePercent(
        event.clientX,
        event.clientY,
        event.currentTarget
      );
      if (!pt) return;
      setDragDraft((prev) =>
        prev && prev.pageNumber === pageNumber
          ? { ...prev, currXPct: pt.xPct, currYPct: pt.yPct }
          : prev
      );
    },
    [clientPointToLocalPagePercent]
  );

  const handlePagePointerUp = useCallback(
    (event: React.PointerEvent<HTMLDivElement>, pageNumber: number) => {
      if (event.pointerType !== "mouse") {
        try {
          if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
          }
        } catch {
          // ignore
        }
      }
      const draft = dragDraftRef.current;
      setDragDraft(null);
      if (!draft || draft.pageNumber !== pageNumber) return;

      if (annotTool === "note") {
        const moved =
          Math.abs(draft.currXPct - draft.startXPct) +
          Math.abs(draft.currYPct - draft.startYPct);
        if (moved < 4.5) {
          const id = `pdf-note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          commitAnnotations((prev) => [
            ...prev,
            {
              id,
              kind: "note",
              pageNumber,
              xPct: Math.min(94, Math.max(4, draft.currXPct)),
              yPct: Math.min(94, Math.max(4, draft.currYPct)),
              color: annotColor,
              text: "",
              createdAt: Date.now(),
            },
          ]);
          setActiveNoteId(id);
        }
        return;
      }

      if (annotTool === "cursor") return;

      const xPct = Math.min(draft.startXPct, draft.currXPct);
      const rawYPct = Math.min(draft.startYPct, draft.currYPct);
      const wPct = Math.abs(draft.currXPct - draft.startXPct);
      const rawHPct = Math.abs(draft.currYPct - draft.startYPct);
      const isTouchOrPen = dragPointerTypeRef.current !== "mouse";
      const isLinearTool =
        annotTool === "highlight" ||
        annotTool === "underline" ||
        annotTool === "strike";

      if (isTouchOrPen) {
        if (wPct < 1.0 && rawHPct < 0.8) return;
        const hPct = isLinearTool ? Math.max(1.8, rawHPct) : Math.max(1.4, rawHPct);
        const yPct =
          isLinearTool && rawHPct < 1.8
            ? Math.max(0, rawYPct - (1.8 - rawHPct) / 2)
            : rawYPct;
        let wasRemodulated = false;
        commitAnnotations((prev) => {
          const result = upsertOrRemodulateMark(prev, {
            idPrefix: "pdf-mark",
            pageNumber,
            markType: annotTool,
            color: annotColor,
            rects: [{ xPct, yPct, wPct: Math.max(1.6, wPct), hPct }],
          });
          wasRemodulated = result.remodulated;
          return result.nextAnnotations;
        });
        if (wasRemodulated) showRemodulatedFeedback();
        return;
      }

      if (wPct < 1.2 || rawHPct < 0.8) return;

      const capturedSnapshot = capturedTextJustNowRef.current;
      const toolSnapshot = annotTool;
      const colorSnapshot = annotColor;

      // Wait briefly so native PDF text-selection capture runs first if text exists
      window.setTimeout(() => {
        if (
          capturedTextJustNowRef.current !== capturedSnapshot ||
          Date.now() - capturedTextJustNowRef.current < 160
        ) {
          return;
        }
        let wasRemodulated = false;
        commitAnnotations((prev) => {
          const result = upsertOrRemodulateMark(prev, {
            idPrefix: "pdf-mark",
            pageNumber,
            markType: toolSnapshot,
            color: colorSnapshot,
            rects: [{ xPct, yPct: rawYPct, wPct, hPct: rawHPct }],
          });
          wasRemodulated = result.remodulated;
          return result.nextAnnotations;
        });
        if (wasRemodulated) showRemodulatedFeedback();
      }, 95);
    },
    [annotColor, annotTool, commitAnnotations, showRemodulatedFeedback]
  );

  const handleDeleteAnnotation = useCallback(
    (id: string) => {
      commitAnnotations((prev) => prev.filter((item) => item.id !== id));
      setActiveNoteId((prev) => (prev === id ? null : prev));
    },
    [commitAnnotations]
  );

  const handleUpdateNoteText = useCallback((id: string, nextText: string) => {
    setAnnotHistory((prev) => ({
      ...prev,
      present: prev.present.map((item) =>
        item.id === id && item.kind === "note" ? { ...item, text: nextText } : item
      ),
    }));
  }, []);

  const handleUndoAnnotation = useCallback(() => {
    setAnnotHistory((prev) => {
      if (prev.past.length === 0) return prev;
      const previous = prev.past[prev.past.length - 1];
      return {
        past: prev.past.slice(0, -1),
        present: previous,
        future: [prev.present, ...prev.future.slice(0, 60)],
      };
    });
  }, []);

  const handleRedoAnnotation = useCallback(() => {
    setAnnotHistory((prev) => {
      if (prev.future.length === 0) return prev;
      const next = prev.future[0];
      return {
        past: [...prev.past.slice(-60), prev.present],
        present: next,
        future: prev.future.slice(1),
      };
    });
  }, []);

  const handleClearAnnotations = useCallback(() => {
    commitAnnotations((prev) => (prev.length === 0 ? prev : []));
    setActiveNoteId(null);
  }, [commitAnnotations]);

  const renderPageOverlay = useCallback(
    ({ pageNumber }: PDFViewerPageOverlayProps) => {
      const pageItems = annotations.filter((a) => a.pageNumber === pageNumber);
      const pageDraft =
        dragDraft && dragDraft.pageNumber === pageNumber ? dragDraft : null;
      const noteItems = pageItems.filter(
        (a): a is Extract<PdfAnnotation, { kind: "note" }> => a.kind === "note"
      );

      if (pageItems.length === 0 && !pageDraft) return null;

      const draftLeft = pageDraft
        ? Math.min(pageDraft.startXPct, pageDraft.currXPct)
        : 0;
      const draftTop = pageDraft
        ? Math.min(pageDraft.startYPct, pageDraft.currYPct)
        : 0;
      const draftWidth = pageDraft
        ? Math.abs(pageDraft.currXPct - pageDraft.startXPct)
        : 0;
      const draftHeight = pageDraft
        ? Math.abs(pageDraft.currYPct - pageDraft.startYPct)
        : 0;

      return (
        <div className="pointer-events-none absolute inset-0 z-10 overflow-visible">
          {pageItems.map((ann) => {
            if (ann.kind !== "mark") return null;
            return (
              <div key={ann.id} className="group/annot pointer-events-none">
                {ann.rects.map((rect, idx) => {
                  const pathD = buildHandDrawnPdfStrokePath(
                    ann.markType,
                    `${ann.id}-${idx}`
                  );
                  const isFill = ann.markType === "highlight";
                  const padX =
                    ann.markType === "circle" || ann.markType === "box"
                      ? 0.14
                      : 0.08;
                  const padY =
                    ann.markType === "circle" || ann.markType === "box"
                      ? 0.1
                      : 0.04;
                  return (
                    <div
                      key={`${ann.id}-${idx}`}
                      className="pointer-events-none absolute"
                      style={{
                        left: `${Math.max(0, rect.xPct - padX)}%`,
                        top: `${Math.max(0, rect.yPct - padY)}%`,
                        width: `${Math.min(100, rect.wPct + padX * 2)}%`,
                        height: `${Math.min(100, rect.hPct + padY * 2)}%`,
                      }}
                    >
                      <motion.svg
                        viewBox="0 0 100 100"
                        preserveAspectRatio="none"
                        initial={{ opacity: 0.3, scaleX: isFill ? 0.88 : 1 }}
                        animate={{ opacity: 1, scaleX: 1 }}
                        transition={{ duration: 0.22, ease: "easeOut" }}
                        style={{
                          transformOrigin: "left center",
                          mixBlendMode: isFill ? "multiply" : "normal",
                        }}
                        className="h-full w-full overflow-visible"
                      >
                        {isFill ? (
                          <path
                            d={pathD}
                            fill={ann.color}
                            fillOpacity={0.38}
                          />
                        ) : (
                          <motion.path
                            d={pathD}
                            fill="none"
                            stroke={ann.color}
                            strokeWidth={2.4}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            vectorEffect="non-scaling-stroke"
                            initial={{ pathLength: 0 }}
                            animate={{ pathLength: 1 }}
                            transition={{ duration: 0.32, ease: "easeOut" }}
                          />
                        )}
                      </motion.svg>

                      {idx === 0 && annotOpen && (
                        <button
                          type="button"
                          data-pdf-annot-ui="true"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteAnnotation(ann.id);
                          }}
                          title="Supprimer cette annotation"
                          aria-label="Supprimer cette annotation"
                          className="pointer-events-auto absolute -top-2.5 -right-2.5 z-20 flex size-5 cursor-pointer items-center justify-center rounded-full border border-black/15 bg-white text-[#12141a] shadow-md sm:hidden sm:group-hover/annot:flex hover:bg-rose-500 hover:text-white"
                        >
                          <X className="size-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}

          {pageDraft &&
            annotTool !== "cursor" &&
            annotTool !== "note" &&
            (draftWidth > 0.8 || draftHeight > 0.6) && (
              <div
                className="pointer-events-none absolute rounded-sm border-2 border-dashed"
                style={{
                  left: `${draftLeft}%`,
                  top: `${draftTop}%`,
                  width: `${draftWidth}%`,
                  height: `${draftHeight}%`,
                  borderColor: annotColor,
                  backgroundColor: `${annotColor}1f`,
                }}
              />
            )}

          {noteItems.map((note, idx) => {
            const isExpanded = activeNoteId === note.id;
            const openOnLeft = note.xPct > 65;
            return (
              <div
                key={note.id}
                data-pdf-annot-ui="true"
                className="pointer-events-auto absolute z-30"
                style={{
                  left: `${note.xPct}%`,
                  top: `${note.yPct}%`,
                  transform: "translate(-50%, -50%)",
                }}
              >
                <button
                  type="button"
                  data-pdf-annot-ui="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveNoteId((prev) => (prev === note.id ? null : note.id));
                  }}
                  style={{ backgroundColor: note.color }}
                  title={note.text || "Note sur le document"}
                  aria-label={`Note ${idx + 1}`}
                  className="flex size-7 cursor-pointer items-center justify-center rounded-full border-2 border-white text-[11px] font-bold text-[#12141a] shadow-[0_6px_16px_rgba(0,0,0,0.3)] transition-transform hover:scale-110"
                >
                  {idx + 1}
                </button>

                {isExpanded && (
                  <div
                    data-pdf-annot-ui="true"
                    onClick={(e) => e.stopPropagation()}
                    className={`absolute top-8 z-40 w-64 rounded-2xl border border-black/15 bg-white p-3 text-[#12141a] shadow-[0_18px_42px_rgba(0,0,0,0.28)] ${
                      openOnLeft ? "right-0" : "left-0"
                    }`}
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold">
                        <span
                          className="inline-block size-2.5 rounded-full"
                          style={{ backgroundColor: note.color }}
                        />
                        <span>Note #{idx + 1}</span>
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDeleteAnnotation(note.id)}
                          title="Supprimer la note"
                          className="cursor-pointer rounded-md p-1 text-neutral-500 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveNoteId(null)}
                          title="Fermer"
                          className="cursor-pointer rounded-md p-1 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
                        >
                          <X className="size-3.5" />
                        </button>
                      </div>
                    </div>
                    <textarea
                      autoFocus
                      rows={3}
                      value={note.text}
                      onChange={(e) =>
                        handleUpdateNoteText(note.id, e.target.value)
                      }
                      placeholder="Écrire une remarque sur ce passage…"
                      className="w-full resize-none rounded-xl border border-neutral-200 bg-neutral-50 p-2 text-xs leading-relaxed text-[#12141a] placeholder:text-neutral-400 focus:border-neutral-400 focus:outline-none"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      );
    },
    [
      activeNoteId,
      annotColor,
      annotOpen,
      annotTool,
      annotations,
      dragDraft,
      handleDeleteAnnotation,
      handleUpdateNoteText,
    ]
  );

  if (!open) return null;

  const isSavedInPdfHistory = requestCount >= PDF_HISTORY_MIN_REQUESTS;
  const isMarkerToolActive =
    annotTool !== "cursor" && annotTool !== "note";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Lecteur PDF plein écran : ${fileName}`}
      data-edulia-subject={subjectName || "Général"}
      data-edulia-topic={fileName.replace(/\.pdf$/i, "")}
      className="fixed inset-0 z-50 flex h-screen w-screen overflow-hidden bg-[var(--background)] text-[var(--foreground)]"
    >
      {/* Left/Center Fullscreen PDF Viewer Stage */}
      <div
        className={`relative flex min-w-0 flex-1 flex-col overflow-hidden transition-all ${
          activeReadingMode ? "ring-1 ring-inset ring-black/10 dark:ring-white/10" : ""
        }`}
      >
        <PDFViewer
          src={src}
          fileName={fileName}
          showDownload
          showUpload={showUpload}
          onPdfUpload={onPdfUpload}
          pageClassName={() =>
            annotTool === "note"
              ? "touch-none select-none cursor-crosshair"
              : isMarkerToolActive
                ? "touch-none cursor-text"
                : undefined
          }
          selectionHighlightColor={
            isMarkerToolActive ? `${annotColor}4a` : undefined
          }
          onTextSelectionCaptured={
            isMarkerToolActive ? handleTextSelectionCaptured : undefined
          }
          onPagePointerDown={handlePagePointerDown}
          onPagePointerMove={handlePagePointerMove}
          onPagePointerUp={handlePagePointerUp}
          renderPageOverlay={renderPageOverlay}
          className="h-full w-full flex-1"
        />

        {/* Exercise Reader Tools (timer + scan-to-correct + upload) strictly inside exercise PDF reader */}
        {(Boolean(isExercise) || /exercice/i.test(chapterLabel || "")) && (
          <div className="pointer-events-none fixed top-14 left-4 z-30">
            <ExerciseReaderTools
              variant="floating"
              exerciseKey={`pdf:${subjectName || "g"}:${chapterLabel || "c"}:${fileName}`}
              exerciseTitle={fileName.replace(/\.pdf$/i, "")}
              accentHex={accentHex}
              isLight={isLight}
              isCorrecting={isCorrectingEx}
              disabled={isStreaming}
              onUploadCopyForCorrection={(file) => {
                void runExerciseCorrection(file);
              }}
            />
          </div>
        )}

        {/* Floating Top-Right Close Bubble (below viewer toolbar so toolbar stays 100% accessible) */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer le lecteur PDF"
          title="Fermer (Échap)"
          className={`fixed top-14 z-30 flex size-10 cursor-pointer items-center justify-center rounded-full border backdrop-blur-xl transition-all hover:scale-105 focus-visible:outline-none focus-visible:ring-2 ${
            sidebarOpen ? "right-4 sm:right-[406px] lg:right-[446px]" : "right-4"
          } ${
            isLight
              ? "border-black/15 bg-white/90 text-[#12141a] shadow-[0_8px_24px_rgba(18,20,26,0.14)] hover:bg-white focus-visible:ring-black/25"
              : "border-white/15 bg-[#16161b]/90 text-white shadow-[0_10px_30px_rgba(0,0,0,0.65)] hover:bg-[#1f1f26] focus-visible:ring-white/30"
          }`}
        >
          <X className="size-4" />
        </button>

        {/* Floating Action Bubbles Dock + Direct Annotation Toolbox */}
        <div className="pointer-events-none absolute right-4 bottom-5 left-4 z-30 flex flex-col items-center gap-2">
          <AnimatePresence>
            {remodulatedToast && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                transition={{ duration: 0.16 }}
                className="pointer-events-none rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)]/95 px-3 py-1 text-[11px] font-medium text-[var(--foreground)] shadow-lg backdrop-blur-md"
              >
                {remodulatedToast}
              </motion.div>
            )}
          </AnimatePresence>
          <AnimatePresence>
            {annotOpen && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.97 }}
                transition={{ duration: 0.18 }}
                className={`pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-2xl border px-2.5 py-2 backdrop-blur-xl ${
                  isLight
                    ? "border-black/12 bg-white/95 text-[#12141a] shadow-[0_14px_36px_rgba(18,20,26,0.18)]"
                    : "border-white/14 bg-[#141418]/95 text-white shadow-[0_16px_44px_rgba(0,0,0,0.8)]"
                }`}
              >
                {[
                  { id: "cursor" as const, label: "Curseur", icon: MousePointer },
                  { id: "highlight" as const, label: "Surligner", icon: Highlighter },
                  { id: "underline" as const, label: "Souligner", icon: Underline },
                  { id: "circle" as const, label: "Entourer", icon: Circle },
                  { id: "box" as const, label: "Encadrer", icon: Square },
                  { id: "strike" as const, label: "Barrer", icon: Strikethrough },
                  { id: "note" as const, label: "Note", icon: MessageSquarePlus },
                ].map((tool) => {
                  const Icon = tool.icon;
                  const active = annotTool === tool.id;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => setAnnotTool(tool.id)}
                      style={
                        active
                          ? {
                              backgroundColor: accentHex,
                              color: actionColors.buttonText,
                            }
                          : undefined
                      }
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                        active
                          ? "shadow-sm"
                          : isLight
                            ? "text-[#4b5563] hover:bg-black/[0.06] hover:text-[#12141a]"
                            : "text-white/75 hover:bg-white/[0.08] hover:text-white"
                      }`}
                    >
                      <Icon className="size-3.5" />
                      <span>{tool.label}</span>
                    </button>
                  );
                })}

                <span
                  aria-hidden="true"
                  className={`mx-1 h-5 w-px ${
                    isLight ? "bg-black/10" : "bg-white/15"
                  }`}
                />

                <div className="flex items-center gap-1.5 px-1">
                  {[
                    { label: "Jaune", hex: "#facc15" },
                    { label: "Azur", hex: "#38bdf8" },
                    { label: "Émeraude", hex: "#34d399" },
                    { label: "Corail", hex: "#fb7185" },
                    { label: "Orange", hex: "#f97316" },
                    { label: "Violet", hex: "#a78bfa" },
                  ].map((sw) => {
                    const selected = annotColor === sw.hex;
                    return (
                      <button
                        key={sw.hex}
                        type="button"
                        title={sw.label}
                        aria-label={`Couleur ${sw.label}`}
                        onClick={() => setAnnotColor(sw.hex)}
                        style={{ backgroundColor: sw.hex }}
                        className={`size-5 cursor-pointer rounded-full border transition-transform hover:scale-110 ${
                          selected
                            ? "scale-110 ring-2 ring-[var(--foreground)] ring-offset-1 ring-offset-[var(--surface)] border-transparent"
                            : "border-black/20"
                        }`}
                      />
                    );
                  })}
                </div>

                {(canUndoAnnotations ||
                  canRedoAnnotations ||
                  annotations.length > 0) && (
                  <>
                    <span
                      aria-hidden="true"
                      className={`mx-1 h-5 w-px ${
                        isLight ? "bg-black/10" : "bg-white/15"
                      }`}
                    />
                    <button
                      type="button"
                      disabled={!canUndoAnnotations}
                      onClick={handleUndoAnnotation}
                      title="Annuler (Ctrl + Z)"
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-medium transition-colors disabled:pointer-events-none disabled:opacity-35 ${
                        isLight
                          ? "text-[#4b5563] hover:bg-black/[0.06]"
                          : "text-white/75 hover:bg-white/[0.08]"
                      }`}
                    >
                      <Undo2 className="size-3.5" />
                      <span className="hidden sm:inline">Annuler</span>
                    </button>
                    <button
                      type="button"
                      disabled={!canRedoAnnotations}
                      onClick={handleRedoAnnotation}
                      title="Rétablir (Ctrl + Y)"
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-medium transition-colors disabled:pointer-events-none disabled:opacity-35 ${
                        isLight
                          ? "text-[#4b5563] hover:bg-black/[0.06]"
                          : "text-white/75 hover:bg-white/[0.08]"
                      }`}
                    >
                      <Redo2 className="size-3.5" />
                      <span className="hidden sm:inline">Rétablir</span>
                    </button>
                    {annotations.length > 0 && (
                      <button
                        type="button"
                        onClick={handleClearAnnotations}
                        title="Effacer toutes les annotations de ce PDF"
                        className="inline-flex cursor-pointer items-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-medium text-rose-500 transition-colors hover:bg-rose-500/12"
                      >
                        <Trash2 className="size-3.5" />
                        <span className="hidden sm:inline">Tout effacer</span>
                      </button>
                    )}
                  </>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {audioPanelOpen && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.97 }}
                transition={{ duration: 0.18 }}
                className="pointer-events-auto w-full max-w-xl"
              >
                <AudioTrackPanel
                  text={
                    sourceSummary?.trim() ||
                    personalNotes.trim() ||
                    messages
                      .filter((m) => m.role === "assistant")
                      .map((m) => m.text)
                      .join("\n\n") ||
                    fileName
                  }
                  title={fileName.replace(/\.pdf$/i, "")}
                  themeMode={themeMode}
                  accentHex={accentHex}
                  onClose={() => setAudioPanelOpen(false)}
                  onMicTranscript={(spoken) => {
                    setSidebarOpen(true);
                    setSidebarTab("ai");
                    void sendPdfAiPrompt(spoken);
                  }}
                />
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {showSaveOnlyDock && savePopoverOpen && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.97 }}
                transition={{ duration: 0.18 }}
                className={`pointer-events-auto flex w-full max-w-lg flex-col gap-2.5 rounded-2xl border p-4 backdrop-blur-xl ${
                  isLight
                    ? "border-black/12 bg-white/95 text-[#12141a] shadow-[0_14px_36px_rgba(18,20,26,0.18)]"
                    : "border-white/14 bg-[#141418]/95 text-white shadow-[0_16px_44px_rgba(0,0,0,0.8)]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold">
                    Enregistrer dans mes cours
                  </span>
                  <button
                    type="button"
                    onClick={() => setSavePopoverOpen(false)}
                    className="cursor-pointer rounded-lg p-1 text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
                <div className="grid gap-2 sm:grid-cols-3">
                  <input
                    value={saveTitleDraft}
                    onChange={(e) => setSaveTitleDraft(e.target.value)}
                    placeholder="Titre du document"
                    className="h-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-xs text-[var(--foreground)] focus:outline-none sm:col-span-3"
                  />
                  <select
                    value={saveSubjectDraft}
                    onChange={(e) => setSaveSubjectDraft(e.target.value)}
                    className="h-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 text-xs text-[var(--foreground)] focus:outline-none sm:col-span-1"
                  >
                    {(availableSubjects && availableSubjects.length > 0
                      ? availableSubjects
                      : [
                          "Mathématiques",
                          "Physique-Chimie",
                          "Histoire-Géographie",
                          "Philosophie",
                          "Général",
                        ]
                    ).map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  <input
                    value={saveChapterDraft}
                    onChange={(e) => setSaveChapterDraft(e.target.value)}
                    placeholder="Chapitre"
                    className="h-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-xs text-[var(--foreground)] focus:outline-none sm:col-span-2"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      onSaveScannedDocument?.({
                        title:
                          saveTitleDraft.trim() ||
                          fileName.replace(/\.pdf$/i, ""),
                        subjectName: saveSubjectDraft || "Général",
                        chapterLabel:
                          saveChapterDraft.trim() || "Documents scannés",
                      });
                      setScanSaved(true);
                      if (typeof window !== "undefined") {
                        window.localStorage.removeItem("xelup_pending_scan_v1");
                        window.dispatchEvent(new CustomEvent("xelup:scan-saved"));
                      }
                      setSavePopoverOpen(false);
                    }}
                    style={{
                      backgroundColor: accentHex,
                      color: actionColors.buttonText,
                    }}
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-4 text-xs font-bold shadow-sm transition-transform hover:scale-[1.02]"
                  >
                    <CheckCircle2 className="size-3.5" />
                    <span>Valider</span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div
            className={`pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-full border p-1.5 backdrop-blur-xl ${
              isLight
                ? "border-black/12 bg-white/90 shadow-[0_14px_36px_rgba(18,20,26,0.15)]"
                : "border-white/14 bg-[#141418]/90 shadow-[0_16px_44px_rgba(0,0,0,0.75)]"
            }`}
          >
            {showSaveOnlyDock ? (
              <button
                type="button"
                onClick={() => setSavePopoverOpen((prev) => !prev)}
                style={{
                  backgroundColor: accentHex,
                  color: actionColors.buttonText,
                }}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full px-5 py-2 text-xs font-bold shadow-sm transition-transform hover:scale-[1.02] active:scale-[0.99]"
              >
                <CheckCircle2 className="size-3.5 shrink-0" />
                <span>Enregistrer</span>
              </button>
            ) : (
              <>
            {onGenerateFlashcards && (
              <button
                type="button"
                onClick={() => void handleTriggerFlashcards()}
                style={{
                  borderColor: `rgba(${edgeCss}, 0.35)`,
                  backgroundColor: `rgba(${edgeCss}, ${isLight ? "0.12" : "0.18"})`,
                }}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-semibold text-[var(--foreground)] transition-transform hover:scale-[1.02] active:scale-[0.99]"
              >
                <Layers className="size-3.5 shrink-0" style={{ color: accentHex }} />
                <span>Générer flashcards</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setAudioPanelOpen((prev) => !prev)}
              style={
                audioPanelOpen
                  ? {
                      borderColor: `rgba(${edgeCss}, 0.45)`,
                      backgroundColor: `rgba(${edgeCss}, ${isLight ? "0.14" : "0.22"})`,
                    }
                  : undefined
              }
              className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-semibold transition-all ${
                audioPanelOpen
                  ? "text-[var(--foreground)]"
                  : isLight
                    ? "border-black/10 bg-[#f6f6f3] text-[#12141a] hover:bg-[#ecece6]"
                    : "border-white/10 bg-white/[0.06] text-white/90 hover:bg-white/[0.12]"
              }`}
              title="Écouter ce cours avec une voix humaine fluide"
            >
              <Volume2
                className="size-3.5 shrink-0"
                style={{ color: accentHex }}
              />
              <span>Écouter</span>
            </button>

            <button
              type="button"
              disabled={isPdfTranscribing}
              onClick={async () => {
                if (isPdfRecording && pdfRecorderRef.current) {
                  setIsPdfRecording(false);
                  setIsPdfTranscribing(true);
                  try {
                    const spoken = await pdfRecorderRef.current.stop();
                    pdfRecorderRef.current = null;
                    if (spoken.trim()) {
                      setSidebarOpen(true);
                      setSidebarTab("ai");
                      void sendPdfAiPrompt(spoken.trim());
                    }
                  } finally {
                    setIsPdfTranscribing(false);
                  }
                  return;
                }
                try {
                  const rec = await startVoiceRecording();
                  pdfRecorderRef.current = rec;
                  setIsPdfRecording(true);
                } catch {
                  setIsPdfRecording(false);
                }
              }}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-semibold transition-all disabled:opacity-50 ${
                isPdfRecording
                  ? "border-rose-500/60 bg-rose-500 text-white"
                  : isLight
                    ? "border-black/10 bg-[#f6f6f3] text-[#12141a] hover:bg-[#ecece6]"
                    : "border-white/10 bg-white/[0.06] text-white/90 hover:bg-white/[0.12]"
              }`}
              title={
                isPdfRecording
                  ? "Arrêter et poser la question à l'IA"
                  : "Parler au micro pour poser une question sur ce PDF"
              }
            >
              {isPdfTranscribing ? (
                <Loader2 className="size-3.5 shrink-0 animate-spin" />
              ) : isPdfRecording ? (
                <Square className="size-3 shrink-0 fill-current" />
              ) : (
                <Mic
                  className="size-3.5 shrink-0"
                  style={{ color: accentHex }}
                />
              )}
              <span>
                {isPdfTranscribing
                  ? "Transcription…"
                  : isPdfRecording
                    ? "Stop"
                    : "Parler"}
              </span>
            </button>

            <button
              type="button"
              onClick={handleDirectDownload}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors ${
                isLight
                  ? "border-black/10 bg-[#f6f6f3] text-[#12141a] hover:bg-[#ecece6]"
                  : "border-white/10 bg-white/[0.06] text-white/90 hover:bg-white/[0.12]"
              }`}
            >
              <Download className="size-3.5 shrink-0" />
              <span>Télécharger</span>
            </button>

            <button
              type="button"
              onClick={handleToggleAnnotMode}
              style={
                annotOpen
                  ? {
                      borderColor: `rgba(${edgeCss}, 0.45)`,
                      backgroundColor: `rgba(${edgeCss}, ${isLight ? "0.14" : "0.22"})`,
                    }
                  : undefined
              }
              className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-semibold transition-all ${
                annotOpen
                  ? "text-[var(--foreground)]"
                  : isLight
                    ? "border-black/10 bg-[#f6f6f3] text-[#12141a] hover:bg-[#ecece6]"
                    : "border-white/10 bg-white/[0.06] text-white/90 hover:bg-white/[0.12]"
              }`}
            >
              <PenTool
                className="size-3.5 shrink-0"
                style={annotOpen ? { color: accentHex } : undefined}
              />
              <span>Annoter</span>
              {annotations.length > 0 && (
                <span className="rounded-full bg-black/15 px-1.5 py-0.5 font-mono text-[10px] leading-none tabular-nums">
                  {annotations.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveReadingMode((p) => !p)}
              style={
                activeReadingMode
                  ? {
                      borderColor: `rgba(${edgeCss}, 0.45)`,
                      backgroundColor: `rgba(${edgeCss}, ${isLight ? "0.14" : "0.22"})`,
                    }
                  : undefined
              }
              className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-semibold transition-all ${
                activeReadingMode
                  ? "text-[var(--foreground)]"
                  : isLight
                    ? "border-black/10 bg-[#f6f6f3] text-[#12141a] hover:bg-[#ecece6]"
                    : "border-white/10 bg-white/[0.06] text-white/90 hover:bg-white/[0.12]"
              }`}
              title="Active le mode lecture sans distraction"
            >
              <Eye className="size-3.5 shrink-0" style={{ color: accentHex }} />
              <span>Lecture active</span>
            </button>

            <button
              type="button"
              onClick={handleToggleSummarySidebar}
              style={
                sidebarOpen
                  ? {
                      backgroundColor: accentHex,
                      color: actionColors.buttonText,
                      borderColor: accentHex,
                    }
                  : undefined
              }
              className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-semibold transition-all ${
                sidebarOpen
                  ? "shadow-sm"
                  : isLight
                    ? "border-black/10 bg-[#12141a] text-white hover:opacity-90"
                    : "border-white/15 bg-white text-black hover:bg-white/90"
              }`}
            >
              <NotebookPen className="size-3.5 shrink-0" />
              <span>Noter &amp; résumer</span>
            </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Right Sliding AI Notes, Summary & Separate PDF History Sidebar */}
      <AnimatePresence initial={false}>
        {sidebarOpen && (
          <motion.aside
            initial={{ x: "100%", opacity: 0.7 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: "100%", opacity: 0.7 }}
            transition={{ type: "spring", duration: 0.28, bounce: 0.05 }}
            aria-label="Barre latérale Noter et résumer"
            className="relative flex h-full w-full shrink-0 flex-col border-l border-[var(--border-subtle)] bg-[var(--surface)] sm:w-[390px] lg:w-[430px]"
          >
            {/* Sidebar Header */}
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <div
                  className="grid size-8 shrink-0 place-items-center rounded-xl border border-[var(--border-subtle)]"
                  style={{
                    backgroundColor: `rgba(${edgeCss}, 0.14)`,
                  }}
                >
                  <Sparkles className="size-4" style={{ color: accentHex }} />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-[var(--foreground)]">
                    Noter &amp; résumer
                  </div>
                  <div className="truncate text-[11px] text-[var(--foreground-muted)]">
                    {fileName}
                    {subjectName ? ` · ${subjectName}` : ""}
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {/* Separate PDF Discussions History Bubble */}
                <button
                  type="button"
                  onClick={() => setHistoryDrawerOpen((prev) => !prev)}
                  title="Historique des discussions PDF (séparé du chat IA)"
                  aria-expanded={historyDrawerOpen}
                  style={
                    historyDrawerOpen
                      ? {
                          borderColor: `rgba(${edgeCss}, 0.5)`,
                          backgroundColor: `rgba(${edgeCss}, 0.16)`,
                        }
                      : undefined
                  }
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2.5 text-[11px] font-medium text-[var(--foreground)] transition-colors hover:border-[var(--border-strong)]"
                >
                  <History className="size-3.5" style={{ color: accentHex }} />
                  <span>Historique PDF</span>
                  <span className="font-mono text-[10px] opacity-65 tabular-nums">
                    {savedThreads.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  aria-label="Masquer le panneau Noter et résumer"
                  className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full text-[var(--foreground-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
                >
                  <PanelRightClose className="size-4" />
                </button>
              </div>
            </div>

            {/* Dedicated Separate PDF History Drawer (Overlay inside Sidebar) */}
            {historyDrawerOpen ? (
              <div className="flex min-h-0 flex-1 flex-col bg-[var(--surface)]">
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2.5">
                  <div>
                    <div className="text-xs font-semibold text-[var(--foreground)]">
                      Discussions PDF enregistrées
                    </div>
                    <div className="text-[11px] text-[var(--foreground-muted)]">
                      Système indépendant du chat IA · sauvegardé dès {PDF_HISTORY_MIN_REQUESTS} requêtes
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleStartNewPdfThread}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--foreground)] hover:border-[var(--border-strong)]"
                  >
                    <Plus className="size-3" />
                    <span>Nouvelle</span>
                  </button>
                </div>

                <div className="no-scrollbar flex-1 space-y-2 overflow-y-auto p-3">
                  {savedThreads.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--foreground-muted)]">
                      Aucune conversation PDF enregistrée pour le moment.
                      <div className="mt-1.5 text-[11px] opacity-75">
                        Posez au moins {PDF_HISTORY_MIN_REQUESTS} requêtes dans
                        ce panneau pour sauvegarder automatiquement l&apos;échange ici.
                      </div>
                    </div>
                  ) : (
                    savedThreads.map((t) => {
                      const isActive = t.id === threadId;
                      const previewText =
                        t.messages.find((m) => m.role === "assistant")?.text ||
                        t.messages[0]?.text ||
                        "";
                      return (
                        <div
                          key={t.id}
                          onClick={() => handleLoadSavedThread(t)}
                          className={`group cursor-pointer rounded-xl border p-3 transition-colors ${
                            isActive
                              ? "border-[var(--border-strong)] bg-[var(--surface-elevated)]"
                              : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] hover:border-[var(--border-strong)]"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <FileText
                                  className="size-3.5 shrink-0"
                                  style={{ color: accentHex }}
                                />
                                <span className="truncate text-xs font-semibold text-[var(--foreground)]">
                                  {t.fileName}
                                </span>
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--foreground-muted)]">
                                {t.subjectName && <span>{t.subjectName}</span>}
                                {t.subjectName && <span aria-hidden="true">·</span>}
                                <span className="tabular-nums">
                                  {t.requestCount} requêtes
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">
                                  {new Date(t.updatedAt).toLocaleDateString("fr-FR", {
                                    day: "2-digit",
                                    month: "short",
                                  })}
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSavedThreads(deletePdfDiscussion(t.id));
                              }}
                              aria-label="Supprimer cette discussion PDF"
                              className="cursor-pointer rounded-lg p-1 text-[var(--foreground-muted)] opacity-60 transition-opacity hover:bg-rose-500/15 hover:text-rose-500 group-hover:opacity-100"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>
                          {previewText && (
                            <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-[var(--foreground-muted)]">
                              {previewText.replace(/[#*$]/g, "")}
                            </p>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            ) : (
              <>
                {/* Mode Tabs & 3-Request Promotion Indicator */}
                <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-2">
                  <div className="flex rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setSidebarTab("ai")}
                      className={`cursor-pointer rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                        sidebarTab === "ai"
                          ? "bg-[var(--foreground)] text-[var(--background)]"
                          : "text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                      }`}
                    >
                      Assistant IA
                    </button>
                    <button
                      type="button"
                      onClick={() => setSidebarTab("notes")}
                      className={`cursor-pointer rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                        sidebarTab === "notes"
                          ? "bg-[var(--foreground)] text-[var(--background)]"
                          : "text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                      }`}
                    >
                      Mes notes
                    </button>
                  </div>

                  {isSavedInPdfHistory ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-500">
                      <CheckCircle2 className="size-3" />
                      <span>Sauvegardée (PDF)</span>
                    </span>
                  ) : (
                    <span className="text-[10px] tabular-nums text-[var(--foreground-muted)]">
                      {requestCount}/{PDF_HISTORY_MIN_REQUESTS} avant historique PDF
                    </span>
                  )}
                </div>

                {sidebarTab === "ai" ? (
                  <>
                    {/* Messages Stream */}
                    <div className="no-scrollbar flex-1 space-y-3 overflow-y-auto p-4">
                      {messages.length === 0 ? (
                        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 text-xs leading-relaxed text-[var(--foreground-muted)]">
                          <div className="mb-1.5 flex items-center gap-2 font-semibold text-[var(--foreground)]">
                            <BookOpen
                              className="size-3.5"
                              style={{ color: accentHex }}
                            />
                            <span>Analyse &amp; résumé du PDF</span>
                          </div>
                          <p>
                            Demandez un résumé structuré, une explication d&apos;un
                            passage ou les formules clés de ce document.
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              autoTriggeredRef.current = true;
                              void sendPdfAiPrompt(
                                `Analyse et résume ce document PDF (« ${fileName} ») : idée générale, notions clés, formules importantes et plan de révision.`,
                                `Résume et explique « ${fileName} »`
                              );
                            }}
                            style={{
                              backgroundColor: accentHex,
                              color: actionColors.buttonText,
                            }}
                            className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-opacity hover:opacity-90"
                          >
                            <Sparkles className="size-3.5" />
                            <span>Résumer maintenant</span>
                          </button>
                        </div>
                      ) : (
                        messages.map((msg, idx) => {
                          const isLastStreamingAssistant =
                            isStreaming &&
                            msg.role === "assistant" &&
                            idx === messages.length - 1;
                          return (
                            <div
                              key={msg.id}
                              className={`rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                                msg.role === "user"
                                  ? "ml-6 border border-[var(--border-strong)] bg-[var(--surface-elevated)] text-[var(--foreground)]"
                                  : msg.error
                                    ? "border border-rose-500/35 bg-rose-500/10 text-rose-500"
                                    : "border border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--foreground)]"
                              }`}
                            >
                              {msg.role === "user" ? (
                                <p className="whitespace-pre-wrap">{msg.text}</p>
                              ) : isLastStreamingAssistant && !msg.text ? (
                                <div className="flex items-center gap-2 py-1 text-[var(--foreground-muted)]">
                                  <Loader2
                                    className="size-3.5 animate-spin"
                                    style={{ color: accentHex }}
                                  />
                                  <span>Lecture et synthèse du document PDF…</span>
                                </div>
                              ) : (
                                <>
                                  {isLastStreamingAssistant ? (
                                    <StreamingText
                                      text={msg.text}
                                      className="science-prose-compact"
                                    />
                                  ) : (
                                    <ScientificMarkdown
                                      content={msg.text}
                                      compact
                                    />
                                  )}
                                  {!isLastStreamingAssistant &&
                                    !msg.error &&
                                    msg.text.trim().length > 0 && (
                                      <DocSummaryActions
                                        actionKey={`pdf:${documentKey}:${msg.id}`}
                                        text={msg.text}
                                        accentHex={accentHex}
                                        onPasteToNotes={(txt) =>
                                          handleSaveAiTextToNotes(txt)
                                        }
                                        extra={
                                          <button
                                            type="button"
                                            onClick={() => {
                                              const cleanName = fileName.replace(/\.pdf$/i, "");
                                              dispatchOpenInTableau({
                                                subject: subjectName || "Général",
                                                title: cleanName,
                                                topic: cleanName,
                                                prompt: `Explique pas à pas et schématise avec légendes complètes ce passage du document « ${cleanName} » :\n\n${msg.text.slice(0, 1400)}`,
                                                responseText: "",
                                              });
                                              onClose();
                                            }}
                                            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1 text-[10px] font-medium text-[var(--foreground)] hover:border-[var(--border-strong)]"
                                          >
                                            <Presentation className="size-3" style={{ color: accentHex }} />
                                            <span>Tableau</span>
                                          </button>
                                        }
                                      />
                                    )}
                                </>
                              )}
                            </div>
                          );
                        })
                      )}
                      <div ref={messagesEndRef} />
                    </div>

                    {/* Quick Follow-Up Prompts + Composer */}
                    <div className="shrink-0 border-t border-[var(--border-subtle)] p-3 space-y-2">
                      <input
                        ref={exerciseFileInputRef}
                        type="file"
                        accept="image/*,application/pdf"
                        className="hidden"
                        onChange={handleCorrectExerciseUpload}
                      />
                      <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
                        <button
                          type="button"
                          disabled={isCorrectingEx || isStreaming}
                          onClick={() => exerciseFileInputRef.current?.click()}
                          style={{
                            borderColor: `rgba(${edgeCss}, 0.45)`,
                            color: accentHex,
                          }}
                          className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border bg-[var(--surface-subtle)] px-2.5 py-1 text-[11px] font-semibold transition-colors hover:bg-[var(--surface-elevated)] disabled:opacity-40"
                        >
                          {isCorrectingEx ? (
                            <Loader2 className="size-3 animate-spin" />
                          ) : (
                            <Camera className="size-3" />
                          )}
                          <span>Corriger l&apos;exercice</span>
                        </button>
                        {[
                          {
                            label: "Réponses détaillées",
                            prompt:
                              "Rédige les réponses détaillées et complètes étape par étape pour chaque question ou exercice de ce PDF, avec justification des formules et vérifications.",
                          },
                          {
                            label: "Points clés",
                            prompt:
                              "Liste uniquement les points clés et définitions indispensables à retenir de ce PDF.",
                          },
                          {
                            label: "Expliquer simplement",
                            prompt:
                              "Réexplique ce document très simplement, étape par étape, avec une analogie claire.",
                          },
                          {
                            label: "Formules & pièges",
                            prompt:
                              "Quelles sont les formules importantes et les pièges d'examen liés à ce document ?",
                          },
                        ].map((chip) => (
                          <button
                            key={chip.label}
                            type="button"
                            disabled={isStreaming}
                            onClick={() =>
                              void sendPdfAiPrompt(chip.prompt, chip.label)
                            }
                            className="shrink-0 cursor-pointer rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--foreground-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--foreground)] disabled:opacity-40"
                          >
                            {chip.label}
                          </button>
                        ))}
                      </div>

                      <form
                        onSubmit={handleSubmitFollowUp}
                        className="flex items-end gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-2 focus-within:border-[var(--border-strong)]"
                      >
                        <textarea
                          rows={2}
                          value={promptInput}
                          onChange={(e) => setPromptInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                              e.preventDefault();
                              handleSubmitFollowUp();
                            }
                          }}
                          placeholder="Poser une question sur ce PDF…"
                          aria-label="Question sur le document PDF"
                          className="no-scrollbar max-h-28 flex-1 resize-none bg-transparent px-1.5 py-1 text-xs text-[var(--foreground)] placeholder:text-[var(--foreground-faint)] focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={isPdfTranscribing}
                          onClick={async () => {
                            if (isPdfRecording && pdfRecorderRef.current) {
                              setIsPdfRecording(false);
                              setIsPdfTranscribing(true);
                              try {
                                const spoken =
                                  await pdfRecorderRef.current.stop();
                                pdfRecorderRef.current = null;
                                if (spoken.trim()) {
                                  void sendPdfAiPrompt(spoken.trim());
                                }
                              } finally {
                                setIsPdfTranscribing(false);
                              }
                              return;
                            }
                            try {
                              const rec = await startVoiceRecording();
                              pdfRecorderRef.current = rec;
                              setIsPdfRecording(true);
                            } catch {
                              setIsPdfRecording(false);
                            }
                          }}
                          aria-label={
                            isPdfRecording
                              ? "Arrêter le micro"
                              : "Poser une question vocale"
                          }
                          title={
                            isPdfRecording
                              ? "Arrêter et envoyer"
                              : "Parler au micro"
                          }
                          className={`flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors disabled:opacity-50 ${
                            isPdfRecording
                              ? "bg-rose-500 text-white"
                              : "bg-[var(--surface)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                          }`}
                        >
                          {isPdfTranscribing ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : isPdfRecording ? (
                            <Square className="size-3 fill-current" />
                          ) : (
                            <Mic className="size-3.5" />
                          )}
                        </button>
                        {isStreaming ? (
                          <button
                            type="button"
                            onClick={() => abortControllerRef.current?.abort()}
                            aria-label="Arrêter"
                            className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-rose-500/20 text-rose-500 hover:bg-rose-500/30"
                          >
                            <Square className="size-3.5 fill-current" />
                          </button>
                        ) : (
                          <button
                            type="submit"
                            disabled={!promptInput.trim()}
                            aria-label="Envoyer"
                            style={
                              promptInput.trim()
                                ? {
                                    backgroundColor: accentHex,
                                    color: actionColors.buttonText,
                                  }
                                : undefined
                            }
                            className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--surface)] text-[var(--foreground-muted)] transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <ArrowUp className="size-3.5" />
                          </button>
                        )}
                      </form>
                    </div>
                  </>
                ) : (
                  /* Cornell Notes Tab with 1-Click Sheet / Flashcards Conversion */
                  <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[var(--foreground-muted)]">
                        Notes Cornell sur ce PDF
                      </span>
                      {(copiedNoteBanner || noteConvertedMsg) && (
                        <span className="text-[11px] font-medium text-emerald-500">
                          {noteConvertedMsg || "Ajouté aux notes"}
                        </span>
                      )}
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[var(--foreground-muted)]">
                        Colonne Rappel · Questions &amp; mots-clés
                      </label>
                      <textarea
                        rows={3}
                        value={cornellCues}
                        onChange={(e) => setCornellCues(e.target.value)}
                        placeholder="Ex. Pourquoi l'hypothèse H0 est-elle nécessaire ? / Définir la formule clé…"
                        className="no-scrollbar w-full resize-none rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-2.5 text-xs leading-relaxed text-[var(--foreground)] placeholder:text-[var(--foreground-faint)] focus:border-[var(--border-strong)] focus:outline-none"
                      />
                    </div>

                    <textarea
                      value={personalNotes}
                      onChange={(e) => setPersonalNotes(e.target.value)}
                      placeholder="Prenez vos notes structurées pendant la lecture (enregistrement automatique)…"
                      aria-label="Notes personnelles sur le PDF"
                      className="no-scrollbar min-h-0 flex-1 w-full resize-none rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5 text-xs leading-relaxed text-[var(--foreground)] placeholder:text-[var(--foreground-faint)] focus:border-[var(--border-strong)] focus:outline-none"
                    />

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={!personalNotes.trim() && !cornellCues.trim()}
                        onClick={() => {
                          const now = Date.now();
                          const titleClean = fileName.replace(/\.pdf$/i, "");
                          const cues = cornellCues
                            .split(/\n+/)
                            .map((l) => l.trim())
                            .filter(Boolean)
                            .slice(0, 5)
                            .map((question) => ({
                              question,
                              answer: personalNotes.slice(0, 220) || "Voir notes de lecture.",
                            }));
                          const newSheet: RevisionSheet = {
                            id: `sheet-pdf-${now}`,
                            title: `Notes · ${titleClean}`,
                            subject: subjectName || "Général",
                            chapter: chapterLabel,
                            academicTier: academicPrefs.academicTier,
                            summary:
                              personalNotes.trim().slice(0, 240) ||
                              cornellCues.trim(),
                            keyFormulas: [],
                            sections: [
                              {
                                id: `sec-${now}-1`,
                                heading: "Synthèse de lecture PDF",
                                content:
                                  personalNotes.trim() || cornellCues.trim(),
                              },
                            ],
                            recallCues: cues.length > 0 ? cues : undefined,
                            traps: [],
                            createdAt: now,
                            updatedAt: now,
                          };
                          const existing = loadRevisionSheets();
                          saveRevisionSheets([newSheet, ...existing]);
                          window.dispatchEvent(
                            new Event("xelup-learning-updated")
                          );
                          setNoteConvertedMsg("Fiche créée dans Fiches");
                          window.setTimeout(
                            () => setNoteConvertedMsg(null),
                            3000
                          );
                        }}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-1.5 text-[11px] font-semibold text-[var(--foreground)] hover:border-[var(--border-strong)] disabled:opacity-40"
                      >
                        <FilePlus2 className="size-3.5" style={{ color: accentHex }} />
                        <span>Convertir en Fiche</span>
                      </button>

                      {onGenerateFlashcards && (
                        <button
                          type="button"
                          disabled={!personalNotes.trim() && !cornellCues.trim()}
                          onClick={() => {
                            onGenerateFlashcards({
                              fileName,
                              subjectName,
                              chapterLabel,
                              summaryText: `${cornellCues ? `Questions clés :\n${cornellCues}\n\n` : ""}${personalNotes}`,
                            });
                            onClose();
                          }}
                          style={{
                            backgroundColor: accentHex,
                            color: actionColors.buttonText,
                          }}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-semibold transition-opacity hover:opacity-90 disabled:opacity-40"
                        >
                          <Layers className="size-3.5" />
                          <span>En Flashcards</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  );
};
