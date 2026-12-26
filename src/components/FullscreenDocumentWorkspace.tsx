"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiFetch } from "../lib/requestGuard";
import { getPreferredActiveModelId } from "../lib/dynamicModelsStore";
import {
  ArrowUp,
  BookOpen,
  Camera,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  Eye,
  FilePlus2,
  FileText,
  Layers,
  Loader2,
  Mic,
  NotebookPen,
  PanelLeft,
  PanelRightClose,
  PenTool,
  Presentation,
  Search,
  Sparkles,
  Square,
  Volume2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { consumeChatStream } from "../lib/chatStream";
import {
  SIDEBAR_THEME_PRESETS,
  getThemeActionColors,
  type SidebarThemePalette,
} from "../types/sidebarTheme";
import { type ColorThemeMode } from "../types/themeMode";
import { ScientificMarkdown } from "./ScientificMarkdown";
import { StreamingText } from "./StreamingText";
import { DocSummaryActions } from "./DocSummaryActions";
import {
  DocumentViewerThumbnailSidebar,
  useElementWidth,
  useInlineThumbnailSidebar,
} from "./ui/document-viewer-sidebar";
import {
  PaperAnnotationLayer,
  PaperAnnotationToolbox,
  usePaperAnnotations,
} from "./PaperAnnotationOverlay";
import { type PdfFlashcardTriggerPayload } from "./FullscreenPdfWorkspace";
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
import { correctExerciseFile } from "../lib/exerciseCorrection";
import { ExerciseReaderTools } from "./ExerciseReaderTools";

export interface DocumentReaderPage {
  pageNumber: number;
  title?: string;
  content: string;
  sourceImageUrl?: string;
}

export interface DocumentReaderPayload {
  id: string;
  title: string;
  fileName?: string;
  fileExtension?: string;
  mimeType?: string;
  size?: string;
  subjectName?: string;
  chapterLabel?: string;
  accent?: string;
  content: string;
  dataUrl?: string;
  pages?: DocumentReaderPage[];
  pageByPageDefault?: boolean;
}

interface FullscreenDocumentWorkspaceProps {
  open: boolean;
  documentData: DocumentReaderPayload | null;
  themePalette?: SidebarThemePalette;
  themeMode?: ColorThemeMode;
  isUnsavedScan?: boolean;
  isExercise?: boolean;
  initialOpenSummarySidebar?: boolean;
  availableSubjects?: string[];
  onSaveScannedDocument?: (info: {
    title: string;
    subjectName: string;
    chapterLabel: string;
  }) => void;
  onClose: () => void;
  onDownload?: () => void;
  onGenerateFlashcards?: (payload: PdfFlashcardTriggerPayload) => void;
}

interface DocAiMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  error?: boolean;
}

const ZOOM_OPTIONS = [0.75, 0.9, 1, 1.15, 1.3, 1.5];

function decodeTextDataUrl(dataUrl?: string): string | null {
  if (!dataUrl || !dataUrl.startsWith("data:")) return null;
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx === -1) return null;
  const meta = dataUrl.slice(5, commaIdx).toLowerCase();
  if (
    !meta.includes("text/") &&
    !meta.includes("markdown") &&
    !meta.includes("json") &&
    !meta.includes("xml")
  ) {
    return null;
  }
  const payload = dataUrl.slice(commaIdx + 1);
  try {
    if (meta.includes(";base64")) {
      const bin = atob(payload);
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    }
    return decodeURIComponent(payload);
  } catch {
    return null;
  }
}

export const FullscreenDocumentWorkspace: React.FC<
  FullscreenDocumentWorkspaceProps
> = ({
  open,
  documentData,
  themePalette,
  themeMode = "dark",
  isUnsavedScan = false,
  isExercise,
  initialOpenSummarySidebar = false,
  availableSubjects,
  onSaveScannedDocument,
  onClose,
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
  const [saveTitleDraft, setSaveTitleDraft] = useState(
    () => documentData?.title || "Document structuré"
  );
  const [saveSubjectDraft, setSaveSubjectDraft] = useState(
    () => documentData?.subjectName || availableSubjects?.[0] || "Mathématiques"
  );
  const [saveChapterDraft, setSaveChapterDraft] = useState(
    () => documentData?.chapterLabel || "Documents scannés"
  );

  useEffect(() => {
    setScanSaved(false);
    setSavePopoverOpen(false);
    setSaveTitleDraft(documentData?.title || "Document structuré");
    setSaveSubjectDraft(
      documentData?.subjectName || availableSubjects?.[0] || "Mathématiques"
    );
    setSaveChapterDraft(documentData?.chapterLabel || "Documents scannés");
  }, [
    availableSubjects,
    documentData?.chapterLabel,
    documentData?.id,
    documentData?.subjectName,
    documentData?.title,
    isUnsavedScan,
  ]);

  const showSaveOnlyDock = Boolean(isUnsavedScan && !scanSaved);

  const [zoom, setZoom] = useState(1);
  const [outlineOpen, setOutlineOpen] = useState(true);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [aiSidebarOpen, setAiSidebarOpen] = useState(false);
  const [aiSidebarTab, setAiSidebarTab] = useState<"ai" | "notes">("ai");
  const [aiMessages, setAiMessages] = useState<DocAiMessage[]>([]);
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiStreaming, setAiStreaming] = useState(false);
  const [personalNotes, setPersonalNotes] = useState("");
  const [copiedNoteBanner, setCopiedNoteBanner] = useState(false);
  const [audioPanelOpen, setAudioPanelOpen] = useState(false);
  const [isDocRecording, setIsDocRecording] = useState(false);
  const [isDocTranscribing, setIsDocTranscribing] = useState(false);
  const docRecorderRef = useRef<ActiveVoiceRecording | null>(null);

  const academicPrefs = useAcademicPreferences();
  const [activeReadingMode, setActiveReadingMode] = useState(false);
  const [cornellCues, setCornellCues] = useState("");
  const [pageByPageMode, setPageByPageMode] = useState(false);
  const [activePageNumber, setActivePageNumber] = useState(1);
  const [noteConvertedMsg, setNoteConvertedMsg] = useState<string | null>(null);
  const [isCorrectingEx, setIsCorrectingEx] = useState(false);
  const docExerciseInputRef = useRef<HTMLInputElement>(null);

  useAutoSanctuary(
    Boolean(open && activeReadingMode && documentData),
    documentData
      ? {
          id: `doc-${documentData.id || documentData.title}`,
          source: "document",
          title: documentData.title,
          subject: documentData.subjectName || "Général",
          subtitle: "Lecture active de document",
        }
      : null
  );

  useEffect(() => {
    return () => {
      docRecorderRef.current?.cancel();
      docRecorderRef.current = null;
    };
  }, []);

  const paperRef = useRef<HTMLDivElement>(null);
  const scrollViewportRef = useRef<HTMLDivElement>(null);
  const aiMessagesEndRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const searchPopRef = useRef<HTMLDivElement>(null);
  const autoTriggeredRef = useRef(false);

  const [viewerShellRef, shellWidth] = useElementWidth<HTMLDivElement>();
  const outlineInline = useInlineThumbnailSidebar(shellWidth);

  const docAnnotKey = documentData?.id
    ? `doc:${documentData.id}:${documentData.fileName ?? documentData.title}`
    : "";

  const {
    annotOpen,
    setAnnotOpen,
    annotTool,
    setAnnotTool,
    annotColor,
    setAnnotColor,
    activeNoteId,
    setActiveNoteId,
    annotations,
    canUndo,
    canRedo,
    undo: handleUndoAnnot,
    redo: handleRedoAnnot,
    clearAll: handleClearAnnot,
    deleteAnnotation: handleDeleteAnnot,
    updateNoteText: handleUpdateNoteText,
    addMark: handleAddMark,
    addNote: handleAddNote,
    toggleAnnotMode,
    resetForDocument: resetAnnotForDocument,
    remodulatedToast,
  } = usePaperAnnotations(docAnnotKey, open);

  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;

  // 2-finger pinch-to-zoom and 2-finger pan inside document reader (works during annotation mode)
  useEffect(() => {
    const el = scrollViewportRef.current;
    if (!el || !open) return;

    let initialDist = 0;
    let initialZoom = 1;
    let lastMidX = 0;
    let lastMidY = 0;
    let pinching = false;

    const getMetrics = (touches: TouchList) => {
      const a = touches[0];
      const b = touches[1];
      return {
        dist: Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY),
        midX: (a.clientX + b.clientX) / 2,
        midY: (a.clientY + b.clientY) / 2,
      };
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        const m = getMetrics(e.touches);
        initialDist = Math.max(12, m.dist);
        initialZoom = zoomRef.current || 1;
        lastMidX = m.midX;
        lastMidY = m.midY;
        pinching = true;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!pinching || e.touches.length !== 2) return;
      e.preventDefault();
      const m = getMetrics(e.touches);
      el.scrollLeft -= m.midX - lastMidX;
      el.scrollTop -= m.midY - lastMidY;
      lastMidX = m.midX;
      lastMidY = m.midY;
      const nextZoom = Math.max(0.65, Math.min(2.2, initialZoom * (m.dist / initialDist)));
      setZoom(Number(nextZoom.toFixed(2)));
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) pinching = false;
    };

    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onTouchEnd, { passive: true });
    el.addEventListener("touchcancel", onTouchEnd, { passive: true });
    return () => {
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [open]);

  const runDocExerciseCorrection = useCallback(
    async (file: File) => {
      if (!documentData) return;
      setAiSidebarOpen(true);
      setAiSidebarTab("ai");
      setIsCorrectingEx(true);
      setAiMessages((prev) => [
        ...prev,
        {
          id: `doc-ex-u-${Date.now()}`,
          role: "user",
          text: `Corriger l'exercice : ${file.name}`,
          createdAt: Date.now(),
        },
      ]);
      try {
        const result = await correctExerciseFile(file, {
          subject: documentData.subjectName || "Général",
          contextTitle: documentData.title,
        });
        setAiMessages((prev) => [
          ...prev,
          {
            id: `doc-ex-a-${Date.now()}`,
            role: "assistant",
            text: result.correctionMarkdown,
            createdAt: Date.now(),
          },
        ]);
      } catch (err) {
        setAiMessages((prev) => [
          ...prev,
          {
            id: `doc-ex-err-${Date.now()}`,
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
    [documentData]
  );

  const handleCorrectDocExerciseUpload = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;
      await runDocExerciseCorrection(file);
    },
    [runDocExerciseCorrection]
  );

  const decodedText = useMemo(() => {
    if (!documentData) return "";
    const fromUrl = decodeTextDataUrl(documentData.dataUrl);
    if (fromUrl && fromUrl.trim().length > documentData.content.trim().length) {
      return fromUrl.trim();
    }
    return documentData.content || fromUrl || "";
  }, [documentData]);

  const resolvedPages = useMemo<DocumentReaderPage[]>(() => {
    if (!documentData) return [];
    if (documentData.pages && documentData.pages.length > 0) {
      return documentData.pages.map((p, idx) => ({
        pageNumber: p.pageNumber || idx + 1,
        title: p.title,
        content: p.content,
        sourceImageUrl: p.sourceImageUrl,
      }));
    }
    const cleanText = decodedText.trim();
    if (!cleanText) return [];
    const splitSections = cleanText
      .split(/\f|<!--\s*PAGE_BREAK\s*-->/i)
      .map((s) => s.trim())
      .filter(Boolean);
    if (splitSections.length > 1) {
      return splitSections.map((sec, idx) => ({
        pageNumber: idx + 1,
        content: sec,
      }));
    }
    return [{ pageNumber: 1, content: cleanText }];
  }, [decodedText, documentData]);

  useEffect(() => {
    if (!open || !documentData) return;
    setZoom(1);
    setSearchOpen(false);
    setSearchQuery("");
    setAiSidebarTab("ai");
    setAiPrompt("");
    let cachedMsgs: DocAiMessage[] = [];
    try {
      const rawCache = localStorage.getItem(
        `xelup_doc_summary_cache_v1:${documentData.id}`
      );
      if (rawCache) {
        const parsed = JSON.parse(rawCache);
        if (Array.isArray(parsed)) cachedMsgs = parsed as DocAiMessage[];
      }
    } catch {
      cachedMsgs = [];
    }
    setAiMessages(cachedMsgs);
    autoTriggeredRef.current = cachedMsgs.length > 0;
    setAiSidebarOpen(Boolean(initialOpenSummarySidebar));
    setAnnotOpen(false);
    setAnnotTool("cursor");
    setActivePageNumber(1);
    setPageByPageMode(
      Boolean(
        documentData.pageByPageDefault ||
          (documentData.pages && documentData.pages.length > 0) ||
          /\f|<!--\s*PAGE_BREAK\s*-->/i.test(documentData.content || "")
      )
    );
    resetAnnotForDocument(
      `doc:${documentData.id}:${documentData.fileName ?? documentData.title}`
    );
    try {
      setPersonalNotes(
        localStorage.getItem(`xelup_doc_notes_${documentData.id}`) ?? ""
      );
    } catch {
      setPersonalNotes("");
    }
  }, [
    documentData,
    open,
    resetAnnotForDocument,
    setAnnotOpen,
    setAnnotTool,
  ]);

  useEffect(() => {
    if (!open || !documentData?.id) return;
    try {
      localStorage.setItem(
        `xelup_doc_notes_${documentData.id}`,
        personalNotes
      );
    } catch {
      // ignore storage quota errors
    }
  }, [documentData?.id, open, personalNotes]);

  useEffect(() => {
    aiMessagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, [aiMessages, aiStreaming]);

  useEffect(() => {
    if (!searchOpen) return;
    const handleDown = (e: PointerEvent) => {
      if (!searchPopRef.current?.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    window.addEventListener("pointerdown", handleDown);
    return () => window.removeEventListener("pointerdown", handleDown);
  }, [searchOpen]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (searchOpen) {
          setSearchOpen(false);
          return;
        }
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, open, searchOpen]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const outlineHeadings = useMemo(() => {
    const lines = decodedText.split("\n");
    const items: Array<{ id: string; title: string; snippet: string }> = [];
    let currentTitle = documentData?.title || "Début du document";
    let currentLines: string[] = [];

    const flush = () => {
      const cleanSnippet = currentLines
        .join(" ")
        .replace(/[#>*$`]/g, "")
        .replace(/<[^>]+>/g, "")
        .trim()
        .slice(0, 88);
      items.push({
        id: `doc-outline-${items.length}`,
        title: currentTitle,
        snippet: cleanSnippet || "Section du document…",
      });
    };

    for (const line of lines) {
      const m = line.match(/^#{1,3}\s+(.+)$/);
      if (m) {
        flush();
        currentTitle = m[1].trim();
        currentLines = [];
      } else if (line.trim()) {
        currentLines.push(line.trim());
      }
    }
    flush();
    return items;
  }, [decodedText, documentData?.title]);

  const matchingSearchCount = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || !documentData) return 0;
    const hay = `${documentData.title}\n${decodedText}`.toLowerCase();
    let count = 0;
    let idx = 0;
    while ((idx = hay.indexOf(q, idx)) !== -1) {
      count += 1;
      idx += q.length;
    }
    return count;
  }, [decodedText, documentData, searchQuery]);

  const scrollToHeadingIndex = useCallback((index: number) => {
    const paper = paperRef.current;
    const scroller = scrollViewportRef.current;
    if (!paper || !scroller) return;
    if (index === 0) {
      scroller.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const headings = paper.querySelectorAll("h1, h2, h3");
    const target = headings[index - 1] as HTMLElement | undefined;
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  const scrollToPageNumber = useCallback((pageNum: number) => {
    setActivePageNumber(pageNum);
    const paper = paperRef.current;
    if (!paper) return;
    const el = paper.querySelector(
      `[data-doc-page="${pageNum}"]`
    ) as HTMLElement | null;
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  const sendDocumentAiPrompt = useCallback(
    async (rawPrompt: string, displayLabel?: string) => {
      const trimmed = rawPrompt.trim();
      if (!trimmed || aiStreaming || !documentData) return;

      const now = Date.now();
      const userId = `doc-u-${now}`;
      const assistantId = `doc-a-${now + 1}`;
      const visiblePrompt = displayLabel?.trim() || trimmed;

      const historyPayload = aiMessages
        .filter((m) => !m.error && m.text.trim().length > 0)
        .slice(-8)
        .map((m) => ({ role: m.role, text: m.text }));

      setAiMessages((prev) => [
        ...prev,
        { id: userId, role: "user", text: visiblePrompt },
        { id: assistantId, role: "assistant", text: "" },
      ]);
      setAiStreaming(true);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const isImage = Boolean(
          documentData.mimeType?.startsWith("image/") &&
            documentData.dataUrl?.includes(",")
        );
        const imageBase64 = isImage
          ? documentData.dataUrl!.split(",")[1]
          : undefined;

        const fullPrompt = [
          `Document consulté : « ${documentData.title} » (${
            documentData.fileExtension || "DOC"
          })`,
          documentData.subjectName
            ? `Matière : ${documentData.subjectName}`
            : "",
          documentData.chapterLabel
            ? `Chapitre : ${documentData.chapterLabel}`
            : "",
          decodedText.trim()
            ? `Contenu du document :\n${decodedText.slice(0, 8000)}`
            : "",
          "",
          `Demande de l'élève :\n${trimmed}`,
        ]
          .filter(Boolean)
          .join("\n");

        const response = await apiFetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            modelId: getPreferredActiveModelId(),
            thinkingLevel: "balanced",
            academicTier: academicPrefs.academicTier,
            prompt: fullPrompt,
            attachments: imageBase64
              ? [
                  {
                    name: documentData.fileName || documentData.title,
                    mimeType: documentData.mimeType || "image/png",
                    base64: imageBase64,
                  },
                ]
              : [],
            history: historyPayload,
          }),
        });

        let accumulated = "";
        await consumeChatStream(response, (ev) => {
          if (ev.type === "chunk" && !ev.isThought) {
            accumulated += ev.text;
            const snap = accumulated;
            setAiMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, text: snap } : m))
            );
          } else if (ev.type === "error") {
            setAiMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      text:
                        accumulated ||
                        ev.error ||
                        "Impossible d'analyser ce document pour le moment.",
                      error: !accumulated,
                    }
                  : m
              )
            );
          }
        });
      } catch (err) {
        if ((err as { name?: string })?.name !== "AbortError") {
          const msg =
            err instanceof Error
              ? err.message
              : "Impossible de contacter l'assistant IA.";
          setAiMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, text: msg, error: true } : m
            )
          );
        }
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setAiStreaming(false);
      }
    },
    [aiMessages, aiStreaming, decodedText, documentData]
  );

  useEffect(() => {
    if (!open || !documentData || aiStreaming || aiMessages.length === 0) return;
    try {
      localStorage.setItem(
        `xelup_doc_summary_cache_v1:${documentData.id}`,
        JSON.stringify(aiMessages.slice(-24))
      );
    } catch {
      // ignore quota errors
    }
  }, [open, documentData, aiStreaming, aiMessages]);

  const handleToggleSummarySidebar = useCallback(() => {
    setAiSidebarOpen((prev) => {
      const next = !prev;
      if (
        next &&
        !autoTriggeredRef.current &&
        aiMessages.length === 0 &&
        documentData
      ) {
        autoTriggeredRef.current = true;
        void sendDocumentAiPrompt(
          `Analyse et résume ce document (« ${documentData.title} ») de façon structurée et claire :\n1. Idée générale et objectif\n2. Notions et définitions essentielles\n3. Méthodes, formules ou étapes importantes\n4. Points clés à retenir.`,
          `Résume « ${documentData.title} »`
        );
      }
      return next;
    });
  }, [aiMessages.length, documentData, sendDocumentAiPrompt]);

  // Auto-generate summary once when launched directly with initialOpenSummarySidebar (and no cached summary exists)
  useEffect(() => {
    if (
      open &&
      initialOpenSummarySidebar &&
      documentData &&
      !autoTriggeredRef.current &&
      aiMessages.length === 0 &&
      !aiStreaming
    ) {
      autoTriggeredRef.current = true;
      void sendDocumentAiPrompt(
        `Analyse et résume ce document (« ${documentData.title} ») de façon structurée et claire :\n1. Idée générale et objectif\n2. Notions et définitions essentielles\n3. Méthodes, formules ou étapes importantes\n4. Points clés à retenir.`,
        `Résume « ${documentData.title} »`
      );
    }
  }, [open, initialOpenSummarySidebar, documentData, aiMessages.length, aiStreaming, sendDocumentAiPrompt]);

  const handleDirectDownload = useCallback(() => {
    if (onDownload) {
      onDownload();
      return;
    }
    if (!documentData) return;
    if (documentData.dataUrl) {
      const a = document.createElement("a");
      a.href = documentData.dataUrl;
      a.download = documentData.fileName || `${documentData.title}.md`;
      document.body.append(a);
      a.click();
      a.remove();
      return;
    }
    const blob = new Blob([decodedText], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = documentData.fileName || `${documentData.title}.md`;
    document.body.append(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [decodedText, documentData, onDownload]);

  const handleSaveAiTextToNotes = useCallback((aiText: string) => {
    if (!aiText.trim()) return;
    setPersonalNotes((prev) =>
      prev.trim() ? `${prev.trim()}\n\n---\n\n${aiText.trim()}` : aiText.trim()
    );
    setAiSidebarTab("notes");
    setCopiedNoteBanner(true);
    window.setTimeout(() => setCopiedNoteBanner(false), 2200);
  }, []);

  if (!open || !documentData) return null;

  const isImageDoc = Boolean(
    documentData.dataUrl && documentData.mimeType?.startsWith("image/")
  );
  const isAudioDoc = Boolean(
    documentData.dataUrl && documentData.mimeType?.startsWith("audio/")
  );

  const iconBtnCls =
    "inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--foreground-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)] disabled:pointer-events-none disabled:opacity-40";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Lecteur plein écran : ${documentData.title}`}
      data-edulia-subject={documentData.subjectName || "Général"}
      data-edulia-topic={documentData.title}
      className="fixed inset-0 z-50 flex h-screen w-screen overflow-hidden bg-[var(--background)] text-[var(--foreground)]"
    >
      {/* Left/Center Fullscreen White-Paper Document Stage */}
      <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex min-h-12 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              aria-label="Afficher / masquer le plan du document"
              title="Plan du document"
              onClick={() => setOutlineOpen((p) => !p)}
              className={`${iconBtnCls} ${
                outlineOpen
                  ? "bg-[var(--surface-elevated)] text-[var(--foreground)] ring-1 ring-[var(--border-strong)]"
                  : ""
              }`}
            >
              <PanelLeft className="size-4" />
            </button>

            <div className="flex min-w-0 items-center gap-2 text-xs">
              <span className="max-w-[220px] truncate font-semibold text-[var(--foreground)] sm:max-w-[340px]">
                {documentData.title}
              </span>
              {documentData.fileExtension && (
                <span className="rounded-md bg-[var(--surface-elevated)] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-[var(--foreground-muted)]">
                  {documentData.fileExtension}
                </span>
              )}
              {documentData.size && (
                <span className="hidden font-mono text-[11px] text-[var(--foreground-muted)] tabular-nums sm:inline">
                  · {documentData.size}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {(Boolean(isExercise) ||
              /exercice/i.test(documentData.chapterLabel || "") ||
              documentData.fileExtension?.toUpperCase() === "EXO") && (
              <ExerciseReaderTools
                variant="inline"
                exerciseKey={`doc:${documentData.id}:${documentData.title}`}
                exerciseTitle={documentData.title}
                accentHex={accentHex}
                isLight={isLight}
                isCorrecting={isCorrectingEx}
                disabled={aiStreaming}
                onUploadCopyForCorrection={(file) => {
                  void runDocExerciseCorrection(file);
                }}
                className="mr-1"
              />
            )}
            <div className="hidden items-center gap-1 sm:flex">
              <button
                type="button"
                aria-label="Zoom arrière"
                title="Zoom arrière"
                disabled={zoom <= ZOOM_OPTIONS[0]}
                onClick={() => {
                  const prev = [...ZOOM_OPTIONS]
                    .reverse()
                    .find((z) => z < zoom);
                  setZoom(prev ?? ZOOM_OPTIONS[0]);
                }}
                className={iconBtnCls}
              >
                <ZoomOut className="size-4" />
              </button>
              <div className="relative">
                <select
                  aria-label="Niveau de zoom"
                  value={String(zoom)}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="h-7 cursor-pointer appearance-none rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] pr-6 pl-2.5 font-mono text-xs text-[var(--foreground)] focus:outline-none"
                >
                  {ZOOM_OPTIONS.map((opt) => (
                    <option key={opt} value={String(opt)}>
                      {Math.round(opt * 100)}%
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute top-1/2 right-1.5 size-3.5 -translate-y-1/2 text-[var(--foreground-muted)]" />
              </div>
              <button
                type="button"
                aria-label="Zoom avant"
                title="Zoom avant"
                disabled={zoom >= ZOOM_OPTIONS[ZOOM_OPTIONS.length - 1]}
                onClick={() => {
                  const next = ZOOM_OPTIONS.find((z) => z > zoom);
                  setZoom(next ?? ZOOM_OPTIONS[ZOOM_OPTIONS.length - 1]);
                }}
                className={iconBtnCls}
              >
                <ZoomIn className="size-4" />
              </button>
            </div>

            <span
              aria-hidden="true"
              className="mx-0.5 hidden h-4 w-px bg-[var(--border-subtle)] sm:inline-block"
            />

            <div ref={searchPopRef} className="relative">
              <button
                type="button"
                aria-label="Rechercher dans le document"
                title="Rechercher dans le document"
                onClick={() => setSearchOpen((p) => !p)}
                className={iconBtnCls}
              >
                <Search className="size-4" />
              </button>
              {searchOpen && (
                <div className="absolute top-9 right-0 z-50 w-64 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] p-3 shadow-2xl">
                  <input
                    autoFocus
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Mot-clé dans le document…"
                    className="h-8 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 text-xs text-[var(--foreground)] focus:outline-none"
                  />
                  <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--foreground-muted)]">
                    <span className="font-mono tabular-nums">
                      {searchQuery.trim()
                        ? `${matchingSearchCount} occurrence${matchingSearchCount > 1 ? "s" : ""}`
                        : "Saisir un terme"}
                    </span>
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery("")}
                        className="cursor-pointer font-medium hover:text-[var(--foreground)]"
                      >
                        Effacer
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <div
          ref={viewerShellRef}
          className="relative flex min-h-0 flex-1 overflow-hidden bg-[#e9eaee] dark:bg-[#141418]"
        >
          <DocumentViewerThumbnailSidebar
            closedInlineClassName="-ml-48"
            inline={outlineInline}
            open={outlineOpen}
            widthClassName="w-48"
          >
            <div className="no-scrollbar flex h-full w-full flex-col gap-2.5 overflow-y-auto p-3">
              <div className="px-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--foreground-muted)]">
                {pageByPageMode && resolvedPages.length > 0
                  ? `Pages (${resolvedPages.length})`
                  : "Plan du document"}
              </div>
              {pageByPageMode && resolvedPages.length > 0
                ? resolvedPages.map((pg) => {
                    const snippet = pg.content
                      .replace(/[#>*$`]/g, "")
                      .replace(/<[^>]+>/g, "")
                      .trim()
                      .slice(0, 88);
                    const isActive = activePageNumber === pg.pageNumber;
                    return (
                      <button
                        key={`thumb-page-${pg.pageNumber}`}
                        type="button"
                        onClick={() => scrollToPageNumber(pg.pageNumber)}
                        style={
                          isActive
                            ? { borderColor: accentHex }
                            : undefined
                        }
                        className={`group flex w-full cursor-pointer flex-col items-start rounded-xl border bg-white p-2.5 text-left text-[#12141a] shadow-xs transition-all hover:-translate-y-0.5 ${
                          isActive
                            ? "ring-1 ring-black/15"
                            : "border-[var(--border-subtle)] hover:border-black/25"
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-1.5">
                          <span className="truncate text-[11px] font-bold">
                            {pg.title || `Page ${pg.pageNumber}`}
                          </span>
                          <span className="font-mono text-[10px] text-[#767d8c] tabular-nums">
                            {pg.pageNumber}/{resolvedPages.length}
                          </span>
                        </div>
                        <p className="mt-1 line-clamp-3 text-[10px] leading-snug text-[#525866]">
                          {snippet || "Contenu de la page…"}
                        </p>
                      </button>
                    );
                  })
                : outlineHeadings.map((item, idx) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => scrollToHeadingIndex(idx)}
                      className="group flex w-full cursor-pointer flex-col items-start rounded-xl border border-[var(--border-subtle)] bg-white p-2.5 text-left text-[#12141a] shadow-xs transition-all hover:-translate-y-0.5 hover:border-black/25"
                    >
                      <div className="flex w-full items-center justify-between gap-1.5">
                        <span className="truncate text-[11px] font-bold">
                          {item.title}
                        </span>
                        <span className="font-mono text-[10px] text-[#767d8c] tabular-nums">
                          {idx + 1}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-3 text-[10px] leading-snug text-[#525866]">
                        {item.snippet}
                      </p>
                    </button>
                  ))}
            </div>
          </DocumentViewerThumbnailSidebar>

          <div
            ref={scrollViewportRef}
            className="no-scrollbar relative flex-1 overflow-auto px-4 pt-6 pb-32 sm:px-8"
          >
            <AnimatePresence>
              {remodulatedToast && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  transition={{ duration: 0.16 }}
                  className="pointer-events-none fixed bottom-24 left-1/2 z-40 -translate-x-1/2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)]/95 px-3 py-1 text-[11px] font-medium text-[var(--foreground)] shadow-lg backdrop-blur-md"
                >
                  {remodulatedToast}
                </motion.div>
              )}
            </AnimatePresence>
            <div
              ref={paperRef}
              style={{
                maxWidth: `${Math.round(820 * zoom)}px`,
                fontSize: `${Math.round(15 * zoom)}px`,
              }}
              className={
                pageByPageMode && resolvedPages.length > 0
                  ? "mx-auto flex w-full flex-col gap-6 transition-[max-width] duration-150"
                  : "xelup-white-sheet mx-auto flex min-h-[960px] w-full flex-col rounded-xl border border-black/10 bg-white p-7 text-[#12141a] shadow-[0_14px_45px_rgba(0,0,0,0.16)] transition-[max-width] duration-150 sm:p-12"
              }
            >
              {searchQuery.trim() && (
                <div className="mb-4 flex items-center justify-between rounded-lg border border-amber-500/25 bg-amber-50 px-3 py-1.5 text-xs text-amber-900">
                  <span>
                    Recherche « <strong>{searchQuery}</strong> » :{" "}
                    {matchingSearchCount} résultat
                    {matchingSearchCount > 1 ? "s" : ""}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="cursor-pointer font-semibold underline"
                  >
                    Fermer
                  </button>
                </div>
              )}

              <PaperAnnotationLayer
                paperRef={paperRef}
                annotOpen={annotOpen}
                annotTool={annotTool}
                annotColor={annotColor}
                annotations={annotations}
                activeNoteId={activeNoteId}
                setActiveNoteId={setActiveNoteId}
                onAddMark={handleAddMark}
                onAddNote={handleAddNote}
                onDeleteAnnotation={handleDeleteAnnot}
                onUpdateNoteText={handleUpdateNoteText}
              >
                {pageByPageMode && resolvedPages.length > 0 ? (
                  <div className="flex flex-col gap-6">
                    {resolvedPages.map((pg, idx) => (
                      <article
                        key={`doc-sheet-${pg.pageNumber}`}
                        data-doc-page={pg.pageNumber}
                        onMouseEnter={() => setActivePageNumber(pg.pageNumber)}
                        className="xelup-white-sheet flex min-h-[920px] w-full flex-col justify-between rounded-xl border border-black/10 bg-white p-7 text-[#12141a] shadow-[0_14px_45px_rgba(0,0,0,0.16)] sm:p-12"
                      >
                        <div>
                          {idx === 0 && (
                            <div className="mb-6 border-b border-black/10 pb-5">
                              <div className="mb-2 flex flex-wrap items-center gap-2 text-xs font-semibold">
                                {documentData.subjectName && (
                                  <span
                                    style={{
                                      color: documentData.accent || accentHex,
                                    }}
                                  >
                                    {documentData.subjectName}
                                  </span>
                                )}
                                {documentData.chapterLabel && (
                                  <>
                                    {documentData.subjectName && (
                                      <span className="text-[#9ca3af]">·</span>
                                    )}
                                    <span className="text-[#525866]">
                                      {documentData.chapterLabel}
                                    </span>
                                  </>
                                )}
                                {documentData.fileName && (
                                  <>
                                    <span className="text-[#9ca3af]">·</span>
                                    <span className="font-mono text-[11px] font-medium text-[#6b7280]">
                                      {documentData.fileName}
                                    </span>
                                  </>
                                )}
                              </div>
                              <h1 className="text-2xl font-bold tracking-tight text-[#12141a] sm:text-3xl">
                                {documentData.title}
                              </h1>
                            </div>
                          )}

                          {pg.title && idx > 0 && (
                            <div className="mb-4 border-b border-black/8 pb-2.5 text-sm font-bold text-[#12141a]">
                              {pg.title}
                            </div>
                          )}

                          <div className="science-prose flex-1 text-[1em] leading-relaxed text-[#12141a]">
                            {pg.content.trim() ? (
                              <ScientificMarkdown content={pg.content} />
                            ) : (
                              <p className="text-sm italic text-[#9ca3af]">
                                Page sans texte extrait.
                              </p>
                            )}
                          </div>
                        </div>

                        <footer className="mt-8 flex items-center justify-between border-t border-black/8 pt-3 text-[11px] font-mono text-[#6b7280] tabular-nums">
                          <span className="truncate">{documentData.title}</span>
                          <span>{pg.pageNumber}</span>
                        </footer>
                      </article>
                    ))}
                  </div>
                ) : (
                  <>
                    <div className="mb-6 border-b border-black/10 pb-5">
                      <div className="mb-2 flex flex-wrap items-center gap-2 text-xs font-semibold">
                        {documentData.subjectName && (
                          <span
                            style={{
                              color: documentData.accent || accentHex,
                            }}
                          >
                            {documentData.subjectName}
                          </span>
                        )}
                        {documentData.chapterLabel && (
                          <>
                            {documentData.subjectName && (
                              <span className="text-[#9ca3af]">·</span>
                            )}
                            <span className="text-[#525866]">
                              {documentData.chapterLabel}
                            </span>
                          </>
                        )}
                        {documentData.fileName && (
                          <>
                            <span className="text-[#9ca3af]">·</span>
                            <span className="font-mono text-[11px] font-medium text-[#6b7280]">
                              {documentData.fileName}
                            </span>
                          </>
                        )}
                      </div>
                      <h1 className="text-2xl font-bold tracking-tight text-[#12141a] sm:text-3xl">
                        {documentData.title}
                      </h1>
                    </div>

                    {isImageDoc && documentData.dataUrl && (
                      <div className="mb-6 overflow-hidden rounded-xl border border-black/10 bg-[#f8f9fb] p-2">
                        <img
                          src={documentData.dataUrl}
                          alt={documentData.title}
                          className="mx-auto max-h-[540px] w-auto max-w-full rounded-lg object-contain"
                        />
                      </div>
                    )}

                    {isAudioDoc && documentData.dataUrl && (
                      <div className="mb-6 rounded-xl border border-black/10 bg-[#f8f9fb] p-4">
                        <div className="mb-2 text-xs font-semibold text-[#525866]">
                          Enregistrement audio
                        </div>
                        <audio
                          controls
                          src={documentData.dataUrl}
                          className="w-full"
                        />
                      </div>
                    )}

                    <div className="science-prose flex-1 text-[1em] leading-relaxed text-[#12141a]">
                      {decodedText.trim() ? (
                        <ScientificMarkdown content={decodedText} />
                      ) : (
                        <p className="text-sm italic text-[#9ca3af]">
                          Aucun contenu textuel extrait pour ce fichier. Utilisez
                          les outils d&apos;annotation ou « Noter &amp; résumer »
                          à droite.
                        </p>
                      )}
                    </div>
                  </>
                )}
              </PaperAnnotationLayer>
            </div>
          </div>
        </div>

        {/* Floating Top-Right Close Bubble */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer le document"
          title="Fermer (Échap)"
          className={`fixed top-14 z-30 flex size-10 cursor-pointer items-center justify-center rounded-full border backdrop-blur-xl transition-all hover:scale-105 focus-visible:outline-none focus-visible:ring-2 ${
            aiSidebarOpen
              ? "right-4 sm:right-[406px] lg:right-[446px]"
              : "right-4"
          } ${
            isLight
              ? "border-black/15 bg-white/90 text-[#12141a] shadow-[0_8px_24px_rgba(18,20,26,0.14)] hover:bg-white focus-visible:ring-black/25"
              : "border-white/15 bg-[#16161b]/90 text-white shadow-[0_10px_30px_rgba(0,0,0,0.65)] hover:bg-[#1f1f26] focus-visible:ring-white/30"
          }`}
        >
          <X className="size-4" />
        </button>

        {/* Discreet Bottom Page Badge */}
        {pageByPageMode && resolvedPages.length > 1 && (
          <div
            aria-label={`Page ${activePageNumber}`}
            className="pointer-events-none absolute bottom-5 left-4 z-20 rounded-full border border-[var(--border-subtle)] bg-[var(--surface)]/80 px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--foreground-muted)] shadow-sm backdrop-blur-md tabular-nums select-none"
          >
            {activePageNumber}
          </div>
        )}

        {/* Bottom Floating Dock + Annotation Toolbox */}
        <div className="pointer-events-none absolute right-4 bottom-5 left-4 z-30 flex flex-col items-center gap-2">
          <PaperAnnotationToolbox
            open={annotOpen}
            annotTool={annotTool}
            setAnnotTool={setAnnotTool}
            annotColor={annotColor}
            setAnnotColor={setAnnotColor}
            annotationsCount={annotations.length}
            canUndo={canUndo}
            canRedo={canRedo}
            onUndo={handleUndoAnnot}
            onRedo={handleRedoAnnot}
            onClearAll={handleClearAnnot}
            accentHex={accentHex}
            buttonText={actionColors.buttonText}
            isLight={isLight}
          />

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
                    decodedText.trim() ||
                    aiMessages
                      .filter((m) => m.role === "assistant")
                      .map((m) => m.text)
                      .join("\n\n") ||
                    documentData.title
                  }
                  title={documentData.title}
                  themeMode={themeMode}
                  accentHex={accentHex}
                  onClose={() => setAudioPanelOpen(false)}
                  onMicTranscript={(spoken) => {
                    setAiSidebarOpen(true);
                    setAiSidebarTab("ai");
                    void sendDocumentAiPrompt(spoken);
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
                        title: saveTitleDraft.trim() || documentData.title,
                        subjectName: saveSubjectDraft || "Général",
                        chapterLabel:
                          saveChapterDraft.trim() || "Documents scannés",
                      });
                      setScanSaved(true);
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
                onClick={() => {
                  const latestAi = [...aiMessages]
                    .reverse()
                    .find((m) => m.role === "assistant" && !m.error && m.text.trim())
                    ?.text;
                  onGenerateFlashcards({
                    fileName: documentData.fileName || documentData.title,
                    subjectName: documentData.subjectName,
                    chapterLabel: documentData.chapterLabel,
                    summaryText:
                      latestAi || `${documentData.title}\n\n${decodedText}`,
                    dataUrl: documentData.dataUrl,
                    mimeType: documentData.mimeType,
                  });
                  onClose();
                }}
                style={{
                  borderColor: `rgba(${edgeCss}, 0.35)`,
                  backgroundColor: `rgba(${edgeCss}, ${isLight ? "0.12" : "0.18"})`,
                }}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-semibold text-[var(--foreground)] transition-transform hover:scale-[1.02]"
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
              title="Écouter ce document avec une voix humaine fluide"
            >
              <Volume2
                className="size-3.5 shrink-0"
                style={{ color: accentHex }}
              />
              <span>Écouter</span>
            </button>

            <button
              type="button"
              disabled={isDocTranscribing}
              onClick={async () => {
                if (isDocRecording && docRecorderRef.current) {
                  setIsDocRecording(false);
                  setIsDocTranscribing(true);
                  try {
                    const spoken = await docRecorderRef.current.stop();
                    docRecorderRef.current = null;
                    if (spoken.trim()) {
                      setAiSidebarOpen(true);
                      setAiSidebarTab("ai");
                      void sendDocumentAiPrompt(spoken.trim());
                    }
                  } finally {
                    setIsDocTranscribing(false);
                  }
                  return;
                }
                try {
                  const rec = await startVoiceRecording();
                  docRecorderRef.current = rec;
                  setIsDocRecording(true);
                } catch {
                  setIsDocRecording(false);
                }
              }}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-semibold transition-all disabled:opacity-50 ${
                isDocRecording
                  ? "border-rose-500/60 bg-rose-500 text-white"
                  : isLight
                    ? "border-black/10 bg-[#f6f6f3] text-[#12141a] hover:bg-[#ecece6]"
                    : "border-white/10 bg-white/[0.06] text-white/90 hover:bg-white/[0.12]"
              }`}
              title={
                isDocRecording
                  ? "Arrêter et poser la question à l'IA"
                  : "Parler au micro pour poser une question sur ce document"
              }
            >
              {isDocTranscribing ? (
                <Loader2 className="size-3.5 shrink-0 animate-spin" />
              ) : isDocRecording ? (
                <Square className="size-3 shrink-0 fill-current" />
              ) : (
                <Mic
                  className="size-3.5 shrink-0"
                  style={{ color: accentHex }}
                />
              )}
              <span>
                {isDocTranscribing
                  ? "Transcription…"
                  : isDocRecording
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
              onClick={toggleAnnotMode}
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
                aiSidebarOpen
                  ? {
                      backgroundColor: accentHex,
                      color: actionColors.buttonText,
                      borderColor: accentHex,
                    }
                  : undefined
              }
              className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-semibold transition-all ${
                aiSidebarOpen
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

      {/* Right Sliding AI Notes & Summary Sidebar */}
      <AnimatePresence initial={false}>
        {aiSidebarOpen && (
          <motion.aside
            initial={{ x: "100%", opacity: 0.7 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: "100%", opacity: 0.7 }}
            transition={{ type: "spring", duration: 0.28, bounce: 0.05 }}
            aria-label="Barre latérale Noter et résumer"
            className="relative flex h-full w-full shrink-0 flex-col border-l border-[var(--border-subtle)] bg-[var(--surface)] sm:w-[390px] lg:w-[430px]"
          >
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <div
                  className="grid size-8 shrink-0 place-items-center rounded-xl border border-[var(--border-subtle)]"
                  style={{ backgroundColor: `rgba(${edgeCss}, 0.14)` }}
                >
                  <Sparkles className="size-4" style={{ color: accentHex }} />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-[var(--foreground)]">
                    Noter &amp; résumer
                  </div>
                  <div className="truncate text-[11px] text-[var(--foreground-muted)]">
                    {documentData.title}
                    {documentData.subjectName
                      ? ` · ${documentData.subjectName}`
                      : ""}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setAiSidebarOpen(false)}
                aria-label="Masquer le panneau"
                className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
              >
                <PanelRightClose className="size-4" />
              </button>
            </div>

            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-2">
              <div className="flex rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setAiSidebarTab("ai")}
                  className={`cursor-pointer rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                    aiSidebarTab === "ai"
                      ? "bg-[var(--foreground)] text-[var(--background)]"
                      : "text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                  }`}
                >
                  Assistant IA
                </button>
                <button
                  type="button"
                  onClick={() => setAiSidebarTab("notes")}
                  className={`cursor-pointer rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                    aiSidebarTab === "notes"
                      ? "bg-[var(--foreground)] text-[var(--background)]"
                      : "text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                  }`}
                >
                  Mes notes
                </button>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] text-[var(--foreground-muted)]">
                <FileText className="size-3" />
                <span>{documentData.fileExtension || "DOC"}</span>
              </span>
            </div>

            {aiSidebarTab === "ai" ? (
              <>
                <div className="no-scrollbar flex-1 space-y-3 overflow-y-auto p-4">
                  {aiMessages.length === 0 ? (
                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 text-xs leading-relaxed text-[var(--foreground-muted)]">
                      <div className="mb-1.5 flex items-center gap-2 font-semibold text-[var(--foreground)]">
                        <BookOpen
                          className="size-3.5"
                          style={{ color: accentHex }}
                        />
                        <span>Synthèse &amp; explication</span>
                      </div>
                      <p>
                        Demandez un résumé clair, une explication de notion ou
                        les points d&apos;examen de ce document.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          autoTriggeredRef.current = true;
                          void sendDocumentAiPrompt(
                            `Analyse et résume ce document (« ${documentData.title} ») de façon structurée : notions clés, formules et points à retenir.`,
                            `Résume « ${documentData.title} »`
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
                    aiMessages.map((msg, idx) => {
                      const isLastStreaming =
                        aiStreaming &&
                        msg.role === "assistant" &&
                        idx === aiMessages.length - 1;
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
                          ) : isLastStreaming && !msg.text ? (
                            <div className="flex items-center gap-2 py-1 text-[var(--foreground-muted)]">
                              <Loader2
                                className="size-3.5 animate-spin"
                                style={{ color: accentHex }}
                              />
                              <span>Analyse du document en cours…</span>
                            </div>
                          ) : (
                            <>
                              {isLastStreaming ? (
                                <StreamingText
                                  text={msg.text}
                                  className="science-prose-compact"
                                />
                              ) : (
                                <ScientificMarkdown content={msg.text} compact />
                              )}
                              {!isLastStreaming &&
                                !msg.error &&
                                msg.text.trim().length > 0 && (
                                  <DocSummaryActions
                                    actionKey={`doc:${documentData.id}:${msg.id}`}
                                    text={msg.text}
                                    accentHex={accentHex}
                                    onPasteToNotes={(txt) =>
                                      handleSaveAiTextToNotes(txt)
                                    }
                                    extra={
                                      <button
                                        type="button"
                                        onClick={() => {
                                          dispatchOpenInTableau({
                                            subject:
                                              documentData.subjectName || "Général",
                                            title: documentData.title,
                                            topic: documentData.title,
                                            prompt: `Explique pas à pas et schématise avec légendes complètes ce passage du document « ${documentData.title} » :\n\n${msg.text.slice(0, 1400)}`,
                                            responseText: "",
                                          });
                                          onClose();
                                        }}
                                        className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1 text-[10px] font-medium text-[var(--foreground)] hover:border-[var(--border-strong)]"
                                      >
                                        <Presentation
                                          className="size-3"
                                          style={{ color: accentHex }}
                                        />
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
                  <div ref={aiMessagesEndRef} />
                </div>

                <div className="shrink-0 space-y-2 border-t border-[var(--border-subtle)] p-3">
                  <input
                    ref={docExerciseInputRef}
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    onChange={handleCorrectDocExerciseUpload}
                  />
                  <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    <button
                      type="button"
                      disabled={isCorrectingEx || aiStreaming}
                      onClick={() => docExerciseInputRef.current?.click()}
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
                          "Rédige les réponses détaillées étape par étape pour chaque exercice ou question de ce document, avec justifications et vérifications.",
                      },
                      {
                        label: "Points clés",
                        prompt:
                          "Liste les points clés et définitions essentielles de ce document.",
                      },
                      {
                        label: "Expliquer simplement",
                        prompt:
                          "Explique ce document simplement étape par étape avec un exemple concret.",
                      },
                      {
                        label: "Quiz rapide",
                        prompt:
                          "Pose-moi 3 questions courtes de vérification sur ce document avec leurs réponses cachées ou en fin de message.",
                      },
                    ].map((chip) => (
                      <button
                        key={chip.label}
                        type="button"
                        disabled={aiStreaming}
                        onClick={() =>
                          void sendDocumentAiPrompt(chip.prompt, chip.label)
                        }
                        className="shrink-0 cursor-pointer rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--foreground-muted)] hover:border-[var(--border-strong)] hover:text-[var(--foreground)] disabled:opacity-40"
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!aiPrompt.trim() || aiStreaming) return;
                      const toSend = aiPrompt;
                      setAiPrompt("");
                      void sendDocumentAiPrompt(toSend);
                    }}
                    className="flex items-end gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-2 focus-within:border-[var(--border-strong)]"
                  >
                    <textarea
                      rows={2}
                      value={aiPrompt}
                      onChange={(e) => setAiPrompt(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          if (!aiPrompt.trim() || aiStreaming) return;
                          const toSend = aiPrompt;
                          setAiPrompt("");
                          void sendDocumentAiPrompt(toSend);
                        }
                      }}
                      placeholder="Poser une question sur ce document…"
                      className="no-scrollbar max-h-28 flex-1 resize-none bg-transparent px-1.5 py-1 text-xs text-[var(--foreground)] placeholder:text-[var(--foreground-faint)] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={isDocTranscribing}
                      onClick={async () => {
                        if (isDocRecording && docRecorderRef.current) {
                          setIsDocRecording(false);
                          setIsDocTranscribing(true);
                          try {
                            const spoken = await docRecorderRef.current.stop();
                            docRecorderRef.current = null;
                            if (spoken.trim()) {
                              void sendDocumentAiPrompt(spoken.trim());
                            }
                          } finally {
                            setIsDocTranscribing(false);
                          }
                          return;
                        }
                        try {
                          const rec = await startVoiceRecording();
                          docRecorderRef.current = rec;
                          setIsDocRecording(true);
                        } catch {
                          setIsDocRecording(false);
                        }
                      }}
                      aria-label={
                        isDocRecording
                          ? "Arrêter le micro"
                          : "Poser une question vocale"
                      }
                      title={
                        isDocRecording
                          ? "Arrêter et envoyer"
                          : "Parler au micro"
                      }
                      className={`flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors disabled:opacity-50 ${
                        isDocRecording
                          ? "bg-rose-500 text-white"
                          : "bg-[var(--surface)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                      }`}
                    >
                      {isDocTranscribing ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : isDocRecording ? (
                        <Square className="size-3 fill-current" />
                      ) : (
                        <Mic className="size-3.5" />
                      )}
                    </button>
                    {aiStreaming ? (
                      <button
                        type="button"
                        onClick={() => abortControllerRef.current?.abort()}
                        aria-label="Arrêter"
                        className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-rose-500/20 text-rose-500"
                      >
                        <Square className="size-3.5 fill-current" />
                      </button>
                    ) : (
                      <button
                        type="submit"
                        disabled={!aiPrompt.trim()}
                        aria-label="Envoyer"
                        style={
                          aiPrompt.trim()
                            ? {
                                backgroundColor: accentHex,
                                color: actionColors.buttonText,
                              }
                            : undefined
                        }
                        className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--surface)] text-[var(--foreground-muted)] disabled:opacity-40"
                      >
                        <ArrowUp className="size-3.5" />
                      </button>
                    )}
                  </form>
                </div>
              </>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--foreground-muted)]">
                    Notes Cornell sur ce document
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
                    placeholder="Questions de rappel ou concepts clés…"
                    className="no-scrollbar w-full resize-none rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-2.5 text-xs leading-relaxed text-[var(--foreground)] placeholder:text-[var(--foreground-faint)] focus:border-[var(--border-strong)] focus:outline-none"
                  />
                </div>

                <textarea
                  value={personalNotes}
                  onChange={(e) => setPersonalNotes(e.target.value)}
                  placeholder="Notez vos remarques ou points à revoir…"
                  className="no-scrollbar min-h-0 flex-1 w-full resize-none rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5 text-xs leading-relaxed text-[var(--foreground)] placeholder:text-[var(--foreground-faint)] focus:border-[var(--border-strong)] focus:outline-none"
                />

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={!personalNotes.trim() && !cornellCues.trim()}
                    onClick={() => {
                      const now = Date.now();
                      const cues = cornellCues
                        .split(/\n+/)
                        .map((l) => l.trim())
                        .filter(Boolean)
                        .slice(0, 5)
                        .map((question) => ({
                          question,
                          answer:
                            personalNotes.slice(0, 220) ||
                            "Voir notes de lecture.",
                        }));
                      const newSheet: RevisionSheet = {
                        id: `sheet-doc-${now}`,
                        title: `Notes · ${documentData.title}`,
                        subject: documentData.subjectName || "Général",
                        chapter: documentData.chapterLabel,
                        academicTier: academicPrefs.academicTier,
                        summary:
                          personalNotes.trim().slice(0, 240) ||
                          cornellCues.trim(),
                        keyFormulas: [],
                        sections: [
                          {
                            id: `sec-${now}-1`,
                            heading: "Synthèse de lecture",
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
                      window.dispatchEvent(new Event("xelup-learning-updated"));
                      setNoteConvertedMsg("Fiche créée dans Fiches");
                      window.setTimeout(() => setNoteConvertedMsg(null), 3000);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-1.5 text-[11px] font-semibold text-[var(--foreground)] hover:border-[var(--border-strong)] disabled:opacity-40"
                  >
                    <FilePlus2
                      className="size-3.5"
                      style={{ color: accentHex }}
                    />
                    <span>Convertir en Fiche</span>
                  </button>

                  {onGenerateFlashcards && (
                    <button
                      type="button"
                      disabled={!personalNotes.trim() && !cornellCues.trim()}
                      onClick={() => {
                        onGenerateFlashcards({
                          fileName: documentData.fileName || documentData.title,
                          subjectName: documentData.subjectName,
                          chapterLabel: documentData.chapterLabel,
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
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  );
};

export default FullscreenDocumentWorkspace;
