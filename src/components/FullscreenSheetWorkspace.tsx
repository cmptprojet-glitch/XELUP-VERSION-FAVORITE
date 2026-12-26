"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUp,
  BookOpen,
  Brain,
  Check,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Layers,
  Loader2,
  Mic,
  NotebookPen,
  PanelLeft,
  PanelRightClose,
  PenLine,
  PenTool,
  Presentation,
  Search,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  X,
  ZoomIn,
  ZoomOut,
  ChevronDown,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { consumeChatStream } from "../lib/chatStream";
import { apiFetch } from "../lib/requestGuard";
import { getPreferredActiveModelId } from "../lib/dynamicModelsStore";
import { dispatchOpenInTableau } from "../lib/pedagogicalEngine";
import { type RevisionSheet, type RevisionSheetSection } from "../types/learningSpace";
import { resolveSubjectAccentHex } from "../types/flashcards";
import { type SubjectFolder } from "./SubjectsManager";
import {
  SIDEBAR_THEME_PRESETS,
  getThemeActionColors,
  type SidebarThemePalette,
} from "../types/sidebarTheme";
import { type ColorThemeMode } from "../types/themeMode";
import { ScientificMarkdown } from "./ScientificMarkdown";
import { StreamingText } from "./StreamingText";
import { Toolbar, type ToolbarActionId } from "./ui/toolbar";
import { MathFormulaModal } from "./ui/MathFormulaModal";
import {
  RichMathSheetEditor,
  type ActiveEditorFormattingState,
  type RichMathSheetEditorHandle,
} from "./ui/RichMathSheetEditor";
import {
  DocumentViewerThumbnailSidebar,
  useElementWidth,
  useInlineThumbnailSidebar,
} from "./ui/document-viewer-sidebar";
import { DeleteFileConfirmModal } from "./ui/DeleteFileConfirmModal";
import {
  PaperAnnotationLayer,
  PaperAnnotationToolbox,
  usePaperAnnotations,
} from "./PaperAnnotationOverlay";
import { AudioTrackPanel } from "./AudioTrackPanel";
import {
  startVoiceRecording,
  type ActiveVoiceRecording,
} from "../lib/voiceInput";

interface FullscreenSheetWorkspaceProps {
  open: boolean;
  sheet: RevisionSheet | null;
  isNew?: boolean;
  initialMode?: "write" | "preview";
  subjectOptions: string[];
  storedSubjects: SubjectFolder[];
  themePalette?: SidebarThemePalette;
  themeMode?: ColorThemeMode;
  onClose: () => void;
  onSave: (updatedSheet: RevisionSheet, isNew: boolean) => void;
  onRequestDownload: (sheet: RevisionSheet, element: HTMLElement | null) => void;
  onDelete: (sheetId: string) => void;
}

interface SheetAiMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  error?: boolean;
}

const ZOOM_OPTIONS = [0.75, 0.9, 1, 1.15, 1.3, 1.5];

interface FeynmanEvaluationResult {
  masteryScore: number;
  understoodPoints: string[];
  missingConcepts: string[];
  precisionFix: string;
  followUpTip: string;
}

function splitMarkdownIntoStepChunks(markdown: string): string[] {
  const trimmed = markdown.trim();
  if (!trimmed) return [];
  const lines = trimmed.split("\n");
  const chunks: string[] = [];
  let current: string[] = [];
  for (const line of lines) {
    if (/^#{1,2}\s+/.test(line) && current.some((l) => l.trim().length > 0)) {
      chunks.push(current.join("\n").trim());
      current = [line];
    } else {
      current.push(line);
    }
  }
  if (current.some((l) => l.trim().length > 0)) {
    chunks.push(current.join("\n").trim());
  }
  return chunks;
}

export function sheetToEditableBody(sheet: RevisionSheet): string {
  const blocks: string[] = [];
  if (
    sheet.summary.trim() &&
    sheet.summary.trim() !== "Fiche de révision structurée."
  ) {
    blocks.push(sheet.summary.trim());
  }
  for (const sec of sheet.sections) {
    if (sec.heading.trim()) {
      blocks.push(`## ${sec.heading.trim()}`);
    }
    if (sec.content.trim()) {
      blocks.push(sec.content.trim());
    }
  }
  if (sheet.keyFormulas.length > 0) {
    blocks.push(
      "## Formules clés",
      ...sheet.keyFormulas.map((f) => (f.includes("$") ? f : `$$${f}$$`))
    );
  }
  if (sheet.traps.length > 0) {
    blocks.push(
      "## Pièges à éviter",
      ...sheet.traps.map((t) => `- ${t}`)
    );
  }
  return blocks.join("\n\n").trim();
}

export function parseUnifiedBodyToSheetFields(
  body: string,
  fallbackIdPrefix: number
): {
  summary: string;
  sections: RevisionSheetSection[];
  keyFormulas: string[];
  traps: string[];
} {
  const trimmed = body.trim();
  if (!trimmed) {
    return {
      summary: "Fiche de révision structurée.",
      sections: [
        {
          id: `sec-${fallbackIdPrefix}`,
          heading: "1. Notions essentielles",
          content: "",
        },
      ],
      keyFormulas: [],
      traps: [],
    };
  }

  const lines = trimmed.split("\n");
  const introLines: string[] = [];
  const rawSections: Array<{ heading: string; lines: string[] }> = [];
  let current: { heading: string; lines: string[] } | null = null;

  for (const line of lines) {
    const hMatch = line.match(/^#{1,2}\s+(.+)$/);
    if (hMatch) {
      if (current) rawSections.push(current);
      current = { heading: hMatch[1].trim(), lines: [] };
    } else if (current) {
      current.lines.push(line);
    } else {
      introLines.push(line);
    }
  }
  if (current) rawSections.push(current);

  const keyFormulas: string[] = [];
  const traps: string[] = [];
  const sections: RevisionSheetSection[] = [];

  for (let i = 0; i < rawSections.length; i++) {
    const sec = rawSections[i];
    const headingLower = sec.heading.toLowerCase();
    const content = sec.lines.join("\n").trim();

    if (
      headingLower === "formules clés" ||
      headingLower === "formules & repères essentiels"
    ) {
      const fLines = content
        .split(/\n+/)
        .map((l) => l.replace(/^[-*]\s*/, "").replace(/^\$\$|\$\$$/g, "").trim())
        .filter(Boolean);
      keyFormulas.push(...fLines);
      continue;
    }

    if (
      headingLower === "pièges à éviter" ||
      headingLower === "pièges d'examen à éviter"
    ) {
      const tLines = content
        .split(/\n+/)
        .map((l) => l.replace(/^[-*]\s*/, "").trim())
        .filter(Boolean);
      traps.push(...tLines);
      continue;
    }

    sections.push({
      id: `sec-${fallbackIdPrefix}-${i}`,
      heading: sec.heading,
      content,
    });
  }

  const introText = introLines.join("\n").trim();
  if (sections.length === 0 && introText) {
    sections.push({
      id: `sec-${fallbackIdPrefix}-0`,
      heading: "Synthèse du cours",
      content: introText,
    });
  }

  // Keep full introText when there are headings so re-editing preserves 100% of intro paragraphs
  const summary =
    (sections.length > 0 && introText
      ? introText
      : sections[0]?.content
          .split("\n")
          .find((l) => l.trim().length > 0)
          ?.replace(/^[#>*-\s]+/, "")
          .replace(/<[^>]+>/g, "")
          .slice(0, 180)
          .trim()) || "Fiche de révision structurée.";

  return { summary, sections, keyFormulas, traps };
}

export const FullscreenSheetWorkspace: React.FC<FullscreenSheetWorkspaceProps> = ({
  open,
  sheet,
  isNew = false,
  initialMode = "write",
  subjectOptions,
  storedSubjects,
  themePalette,
  themeMode = "dark",
  onClose,
  onSave,
  onRequestDownload,
  onDelete,
}) => {
  const isLight = themeMode === "light";
  const resolvedPalette = themePalette ?? SIDEBAR_THEME_PRESETS.orange;
  const actionColors = getThemeActionColors(resolvedPalette, themeMode);
  const accentHex = actionColors.accentHex;
  const edgeCss = actionColors.edgeCss;
  const isMono = resolvedPalette.id === "monochrome";

  const [draftSheet, setDraftSheet] = useState<RevisionSheet | null>(sheet);
  const [bodyMarkdown, setBodyMarkdown] = useState("");
  const [mode, setMode] = useState<"write" | "preview">(initialMode);
  const [zoom, setZoom] = useState(1);
  const [outlineOpen, setOutlineOpen] = useState(true);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [justSaved, setJustSaved] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  // Draggable white Math Bubble
  const [mathModalOpen, setMathModalOpen] = useState(false);
  const [editingMathTarget, setEditingMathTarget] = useState<{
    id: string;
    latex: string;
    displayMode: boolean;
  } | null>(null);
  const [editorFormatting, setEditorFormatting] =
    useState<ActiveEditorFormattingState>(() => ({
      activeFormats: new Set<string>(),
      align: "left",
    }));

  // Right Sliding AI & Personal Notes Sidebar (matching FullscreenPdfWorkspace)
  const [aiSidebarOpen, setAiSidebarOpen] = useState(false);
  const [aiSidebarTab, setAiSidebarTab] = useState<"ai" | "notes">("ai");
  const [aiMessages, setAiMessages] = useState<SheetAiMessage[]>([]);
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiStreaming, setAiStreaming] = useState(false);
  const [personalNotes, setPersonalNotes] = useState("");
  const [audioPanelOpen, setAudioPanelOpen] = useState(false);
  const [isSheetRecording, setIsSheetRecording] = useState(false);
  const [isSheetTranscribing, setIsSheetTranscribing] = useState(false);
  const sheetRecorderRef = useRef<ActiveVoiceRecording | null>(null);

  // Pedagogical Studio State (Step-by-step, Cornell Cues, Feynman Check)
  const [stepByStepMode, setStepByStepMode] = useState(false);
  const [revealedStepCount, setRevealedStepCount] = useState(1);
  const [hideRecallAnswers, setHideRecallAnswers] = useState(true);
  const [revealedCueIndices, setRevealedCueIndices] = useState<Set<number>>(
    () => new Set()
  );
  const [feynmanOpen, setFeynmanOpen] = useState(false);
  const [feynmanInput, setFeynmanInput] = useState("");
  const [feynmanLoading, setFeynmanLoading] = useState(false);
  const [feynmanResult, setFeynmanResult] =
    useState<FeynmanEvaluationResult | null>(null);
  const [feynmanError, setFeynmanError] = useState<string | null>(null);
  const [deepeningLoading, setDeepeningLoading] = useState(false);
  const [deepeningError, setDeepeningError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      sheetRecorderRef.current?.cancel();
      sheetRecorderRef.current = null;
    };
  }, []);

  const richEditorRef = useRef<RichMathSheetEditorHandle>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  const scrollViewportRef = useRef<HTMLDivElement>(null);
  const aiMessagesEndRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const searchPopRef = useRef<HTMLDivElement>(null);

  const [viewerShellRef, shellWidth] = useElementWidth<HTMLDivElement>();
  const outlineInline = useInlineThumbnailSidebar(shellWidth);

  const sheetAnnotKey = draftSheet?.id ? `sheet:${draftSheet.id}` : "";
  const {
    annotOpen,
    setAnnotOpen,
    annotTool,
    setAnnotTool,
    annotColor,
    setAnnotColor,
    activeNoteId,
    setActiveNoteId,
    annotations: sheetAnnotations,
    canUndo: canUndoAnnot,
    canRedo: canRedoAnnot,
    undo: handleUndoAnnot,
    redo: handleRedoAnnot,
    clearAll: handleClearAnnot,
    deleteAnnotation: handleDeleteAnnot,
    updateNoteText: handleUpdateAnnotNoteText,
    addMark: handleAddAnnotMark,
    addNote: handleAddAnnotNote,
    toggleAnnotMode,
    resetForDocument: resetAnnotForDocument,
  } = usePaperAnnotations(sheetAnnotKey, Boolean(open && mode === "preview"));

  // Sync draft state whenever workspace opens or target sheet changes
  useEffect(() => {
    if (!open || !sheet) return;
    setDraftSheet(sheet);
    setBodyMarkdown(isNew ? "" : sheetToEditableBody(sheet));
    setMode(initialMode);
    setZoom(1);
    setJustSaved(false);
    setHasUnsavedChanges(isNew);
    setMathModalOpen(false);
    setEditingMathTarget(null);
    setDeleteModalOpen(false);
    setSearchOpen(false);
    setSearchQuery("");
    setAiSidebarOpen(false);
    setAiMessages([]);
    setAnnotOpen(false);
    setAnnotTool("cursor");
    setStepByStepMode(false);
    setRevealedStepCount(1);
    setHideRecallAnswers(true);
    setRevealedCueIndices(new Set());
    setFeynmanOpen(false);
    setFeynmanInput("");
    setFeynmanResult(null);
    setFeynmanError(null);
    setDeepeningError(null);
    resetAnnotForDocument(`sheet:${sheet.id}`);
    try {
      setPersonalNotes(
        localStorage.getItem(`xelup_sheet_notes_${sheet.id}`) ?? ""
      );
    } catch {
      setPersonalNotes("");
    }
  }, [open, sheet, isNew, initialMode, resetAnnotForDocument, setAnnotOpen, setAnnotTool]);

  useEffect(() => {
    if (!open || !draftSheet?.id) return;
    try {
      localStorage.setItem(`xelup_sheet_notes_${draftSheet.id}`, personalNotes);
    } catch {
      // ignore storage quota errors
    }
  }, [draftSheet?.id, open, personalNotes]);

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
        if (deleteModalOpen) {
          setDeleteModalOpen(false);
          return;
        }
        if (mathModalOpen) {
          setMathModalOpen(false);
          setEditingMathTarget(null);
          return;
        }
        if (searchOpen) {
          setSearchOpen(false);
          return;
        }
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [deleteModalOpen, mathModalOpen, onClose, open, searchOpen]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const buildCurrentSavedSheet = useCallback((): RevisionSheet | null => {
    if (!draftSheet) return null;
    const now = Date.now();
    const parsed = parseUnifiedBodyToSheetFields(bodyMarkdown, now);
    return {
      ...draftSheet,
      title: draftSheet.title.trim() || "Fiche sans titre",
      summary: parsed.summary,
      sections: parsed.sections,
      keyFormulas: parsed.keyFormulas,
      traps: parsed.traps,
      updatedAt: now,
    };
  }, [bodyMarkdown, draftSheet]);

  const handleSaveCurrent = useCallback(() => {
    const cleaned = buildCurrentSavedSheet();
    if (!cleaned || !draftSheet?.title.trim()) return;
    onSave(cleaned, isNew);
    setDraftSheet(cleaned);
    setHasUnsavedChanges(false);
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 2200);
  }, [buildCurrentSavedSheet, draftSheet?.title, isNew, onSave]);

  const outlineHeadings = useMemo(() => {
    const lines = bodyMarkdown.split("\n");
    const items: Array<{ id: string; title: string; snippet: string }> = [];
    let currentTitle = "En-tête & synthèse";
    let currentLines: string[] = [];

    const flush = () => {
      const cleanSnippet = currentLines
        .join(" ")
        .replace(/[#>*$`]/g, "")
        .replace(/<[^>]+>/g, "")
        .trim()
        .slice(0, 88);
      items.push({
        id: `outline-${items.length}`,
        title: currentTitle,
        snippet: cleanSnippet || "Contenu de la section…",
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
  }, [bodyMarkdown]);

  const matchingSearchCount = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return 0;
    const hay = `${draftSheet?.title ?? ""}\n${bodyMarkdown}`.toLowerCase();
    let count = 0;
    let idx = 0;
    while ((idx = hay.indexOf(q, idx)) !== -1) {
      count += 1;
      idx += q.length;
    }
    return count;
  }, [bodyMarkdown, draftSheet?.title, searchQuery]);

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

  const sendSheetAiPrompt = useCallback(
    async (rawPrompt: string, displayLabel?: string) => {
      const trimmed = rawPrompt.trim();
      if (!trimmed || aiStreaming || !draftSheet) return;

      const now = Date.now();
      const userId = `sheet-u-${now}`;
      const assistantId = `sheet-a-${now + 1}`;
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
        const fullPrompt = [
          `Fiche de révision en cours : « ${draftSheet.title || "Nouvelle fiche"} »`,
          `Matière : ${draftSheet.subject}`,
          draftSheet.chapter ? `Chapitre : ${draftSheet.chapter}` : "",
          draftSheet.level ? `Niveau : ${draftSheet.level}` : "",
          bodyMarkdown.trim()
            ? `Contenu actuel de la fiche :\n${bodyMarkdown.slice(0, 8000)}`
            : "La fiche est actuellement vide.",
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
            prompt: fullPrompt,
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
                        "Impossible d'analyser la fiche pour le moment.",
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
    [aiMessages, aiStreaming, bodyMarkdown, draftSheet]
  );

  const handleInsertAiIntoSheet = useCallback(
    (text: string) => {
      if (!text.trim()) return;
      if (mode === "write" && richEditorRef.current) {
        richEditorRef.current.appendMarkdown(text.trim());
      } else {
        setBodyMarkdown((prev) =>
          prev.trim() ? `${prev.trim()}\n\n${text.trim()}` : text.trim()
        );
      }
      setHasUnsavedChanges(true);
    },
    [mode]
  );

  const previewStepChunks = useMemo(
    () => splitMarkdownIntoStepChunks(bodyMarkdown),
    [bodyMarkdown]
  );

  const handleEnrichSheet = useCallback(async () => {
    if (!draftSheet || deepeningLoading) return;
    setDeepeningLoading(true);
    setDeepeningError(null);
    try {
      const res = await apiFetch("/api/learning/fiche/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: draftSheet.subject,
          chapter: draftSheet.chapter || draftSheet.title,
          level: draftSheet.level || "",
          density: "Approfondie",
          sourceText:
            bodyMarkdown.trim() ||
            draftSheet.summary ||
            draftSheet.title ||
            draftSheet.subject,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Impossible d'enrichir la fiche.");
      }
      const now = Date.now();
      const rawSections = Array.isArray(data.sections) ? data.sections : [];
      const enrichedSheet: RevisionSheet = {
        ...draftSheet,
        title: String(data.title || draftSheet.title || "Fiche enrichie"),
        level: String(data.level || draftSheet.level || ""),
        summary: String(data.summary || draftSheet.summary),
        schemaNote:
          typeof data.schemaNote === "string" && data.schemaNote.trim()
            ? data.schemaNote.trim()
            : draftSheet.schemaNote,
        feynmanPrompt:
          typeof data.feynmanPrompt === "string" && data.feynmanPrompt.trim()
            ? data.feynmanPrompt.trim()
            : draftSheet.feynmanPrompt,
        recallCues: Array.isArray(data.recallCues)
          ? data.recallCues
              .map((rc: { question?: unknown; cue?: unknown; answer?: unknown }) => ({
                question: String(rc?.question ?? rc?.cue ?? "").trim(),
                answer: String(rc?.answer ?? "").trim(),
              }))
              .filter(
                (rc: { question: string; answer: string }) =>
                  rc.question && rc.answer
              )
          : draftSheet.recallCues,
        keyFormulas: Array.isArray(data.keyFormulas)
          ? data.keyFormulas.map(String).filter(Boolean)
          : draftSheet.keyFormulas,
        sections:
          rawSections.length > 0
            ? rawSections.map(
                (
                  sec: { heading?: string; content?: string },
                  idx: number
                ): RevisionSheetSection => ({
                  id: `sec-${now}-${idx}`,
                  heading: String(sec.heading || `Partie ${idx + 1}`),
                  content: String(sec.content || ""),
                })
              )
            : draftSheet.sections,
        traps: Array.isArray(data.traps)
          ? data.traps.map(String).filter(Boolean)
          : draftSheet.traps,
        updatedAt: now,
      };
      setDraftSheet(enrichedSheet);
      setBodyMarkdown(sheetToEditableBody(enrichedSheet));
      setHasUnsavedChanges(false);
      setRevealedStepCount(1);
      setRevealedCueIndices(new Set());
      if (!isNew) {
        onSave(enrichedSheet, false);
      }
    } catch (err) {
      setDeepeningError(
        err instanceof Error
          ? err.message
          : "Erreur lors de l'approfondissement."
      );
    } finally {
      setDeepeningLoading(false);
    }
  }, [bodyMarkdown, deepeningLoading, draftSheet, isNew, onSave]);

  const handleEvaluateFeynman = useCallback(async () => {
    if (!draftSheet || !feynmanInput.trim() || feynmanLoading) return;
    setFeynmanLoading(true);
    setFeynmanError(null);
    try {
      const res = await apiFetch("/api/learning/feynman-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: draftSheet.subject,
          topic: draftSheet.title || draftSheet.chapter || draftSheet.subject,
          referenceSummary: `${draftSheet.summary}\n\n${bodyMarkdown.slice(0, 3500)}`,
          studentExplanation: feynmanInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Évaluation impossible.");
      }
      setFeynmanResult({
        masteryScore:
          typeof data.masteryScore === "number" ? data.masteryScore : 60,
        understoodPoints: Array.isArray(data.understoodPoints)
          ? data.understoodPoints.map(String)
          : [],
        missingConcepts: Array.isArray(data.missingConcepts)
          ? data.missingConcepts.map(String)
          : [],
        precisionFix: String(data.precisionFix || ""),
        followUpTip: String(data.followUpTip || ""),
      });
    } catch (err) {
      setFeynmanError(
        err instanceof Error ? err.message : "Erreur d'évaluation Feynman."
      );
    } finally {
      setFeynmanLoading(false);
    }
  }, [bodyMarkdown, draftSheet, feynmanInput, feynmanLoading]);

  if (!open || !draftSheet) return null;

  const sheetAccent = isMono
    ? "#12141a"
    : resolveSubjectAccentHex(draftSheet.subject, true, storedSubjects);

  const iconBtnCls =
    "inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--foreground-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)] disabled:pointer-events-none disabled:opacity-40";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Espace fiche plein écran : ${draftSheet.title || "Nouvelle fiche"}`}
      className="fixed inset-0 z-50 flex h-screen w-screen overflow-hidden bg-[var(--background)] text-[var(--foreground)]"
    >
      {/* Left/Center Fullscreen PDF-Style Editable Document Stage */}
      <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Bar (Exact PDFViewer Header Architecture with Integrated Writing Tools + Zoom + Mode + Save) */}
        <header className="flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2">
          {/* Left: Outline Sidebar Toggle & Document Info */}
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              aria-label="Afficher / masquer les pages et sections"
              title="Plan de la fiche"
              onClick={() => setOutlineOpen((p) => !p)}
              className={`${iconBtnCls} ${
                outlineOpen
                  ? "bg-[var(--surface-elevated)] text-[var(--foreground)] ring-1 ring-[var(--border-strong)]"
                  : ""
              }`}
            >
              <PanelLeft className="size-4" />
            </button>

            <div className="hidden min-w-0 items-center gap-1.5 text-xs sm:flex">
              <span className="max-w-[180px] truncate font-semibold text-[var(--foreground)]">
                {draftSheet.title.trim() || "Nouvelle fiche"}
              </span>
              <span className="text-[var(--foreground-faint)]">·</span>
              <span className="font-mono text-[11px] text-[var(--foreground-muted)] tabular-nums">
                {outlineHeadings.length} section
                {outlineHeadings.length > 1 ? "s" : ""}
              </span>
            </div>
          </div>

          {/* Center: Integrated Writing Tools (in Write Mode) */}
          {mode === "write" && (
            <div className="order-3 flex w-full items-center justify-center border-t border-[var(--border-subtle)] pt-1.5 xl:order-2 xl:w-auto xl:border-t-0 xl:pt-0">
              <Toolbar
                embedded
                onAction={(action: ToolbarActionId) =>
                  richEditorRef.current?.applyFormat(action)
                }
                onInsertLink={(label, url) =>
                  richEditorRef.current?.insertLink(label, url)
                }
                onApplyColor={(hex) => richEditorRef.current?.applyColor(hex)}
                onApplyHighlight={(hex) =>
                  richEditorRef.current?.applyHighlight(hex)
                }
                onClearMarker={() => richEditorRef.current?.clearMarker()}
                onOpenMathModal={() => {
                  setEditingMathTarget(null);
                  setMathModalOpen((prev) => !prev);
                }}
                activeFormats={editorFormatting.activeFormats}
                activeAlign={editorFormatting.align}
                mathOpen={mathModalOpen}
                accentHex={accentHex}
              />
            </div>
          )}

          {/* Right: Zoom Controls + Search + Rédiger/Aperçu + Enregistrer */}
          <div className="order-2 flex min-w-0 flex-wrap items-center justify-end gap-1.5 xl:order-3">
            {/* Zoom Controls (PDFViewer Style) */}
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

            {/* Search in Sheet */}
            <div ref={searchPopRef} className="relative">
              <button
                type="button"
                aria-label="Rechercher dans la fiche"
                title="Rechercher dans la fiche"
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
                    placeholder="Mot-clé dans la fiche…"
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

            <span
              aria-hidden="true"
              className="mx-0.5 h-4 w-px bg-[var(--border-subtle)]"
            />

            {/* Mode Switch: Rédiger / Aperçu */}
            <div className="flex rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setAnnotOpen(false);
                  setAnnotTool("cursor");
                  setMode("write");
                }}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                  mode === "write"
                    ? "bg-[var(--foreground)] text-[var(--background)]"
                    : "text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                }`}
              >
                <PenLine className="size-3.5" />
                <span>Modifier</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMathModalOpen(false);
                  setMode("preview");
                }}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                  mode === "preview"
                    ? "bg-[var(--foreground)] text-[var(--background)]"
                    : "text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                }`}
              >
                <Eye className="size-3.5" />
                <span>Aperçu</span>
              </button>
            </div>

            {/* Save Button */}
            <button
              type="button"
              disabled={!draftSheet.title.trim()}
              onClick={handleSaveCurrent}
              style={
                justSaved
                  ? {
                      backgroundColor: "#059669",
                      color: "#ffffff",
                    }
                  : {
                      backgroundColor: accentHex,
                      color: actionColors.buttonText,
                    }
              }
              className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-xs font-semibold whitespace-nowrap transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              <Check className="size-3.5" />
              <span>
                {justSaved
                  ? "Enregistrée"
                  : hasUnsavedChanges
                    ? "Enregistrer"
                    : "Enregistrer la fiche"}
              </span>
            </button>
          </div>
        </header>

        {/* Main Viewer Shell: Left Collapsible Outline Sidebar + White Sheet Viewport */}
        <div
          ref={viewerShellRef}
          className="relative flex min-h-0 flex-1 overflow-hidden bg-[#e9eaee] dark:bg-[#141418]"
        >
          {/* Left Miniature Outline Sidebar (PDFViewer Style) */}
          <DocumentViewerThumbnailSidebar
            closedInlineClassName="-ml-48"
            inline={outlineInline}
            open={outlineOpen}
            widthClassName="w-48"
          >
            <div className="no-scrollbar flex h-full w-full flex-col gap-2.5 overflow-y-auto p-3">
              <div className="px-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--foreground-muted)]">
                Plan du document
              </div>
              {outlineHeadings.map((item, idx) => (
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

          {/* Center Scrollable White Paper Document Viewport */}
          <div
            ref={scrollViewportRef}
            className="no-scrollbar relative flex-1 overflow-y-auto px-4 pt-6 pb-28 sm:px-8"
          >
            <div
              ref={paperRef}
              style={{
                maxWidth: `${Math.round(820 * zoom)}px`,
                fontSize: `${Math.round(15 * zoom)}px`,
              }}
              className="xelup-white-sheet mx-auto flex min-h-[960px] w-full flex-col rounded-xl border border-black/10 bg-white p-7 text-[#12141a] shadow-[0_14px_45px_rgba(0,0,0,0.16)] transition-[max-width] duration-150 sm:p-12"
            >
              {/* Search match notice inside document if searching */}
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

              {/* White Paper Document Header */}
              <div className="mb-6 border-b border-black/10 pb-5">
                {mode === "write" ? (
                  <>
                    <div className="mb-3 flex flex-wrap items-center gap-2">
                      <select
                        value={draftSheet.subject}
                        onChange={(e) => {
                          setDraftSheet({
                            ...draftSheet,
                            subject: e.target.value,
                          });
                          setHasUnsavedChanges(true);
                        }}
                        aria-label="Matière de la fiche"
                        style={{ color: sheetAccent }}
                        className="h-8 rounded-lg border border-black/12 bg-[#f8f9fb] px-2.5 text-xs font-semibold focus:outline-none"
                      >
                        {subjectOptions.map((sub) => (
                          <option key={sub} value={sub}>
                            {sub}
                          </option>
                        ))}
                      </select>

                      <input
                        type="text"
                        value={draftSheet.chapter ?? ""}
                        onChange={(e) => {
                          setDraftSheet({
                            ...draftSheet,
                            chapter: e.target.value,
                          });
                          setHasUnsavedChanges(true);
                        }}
                        placeholder="Chapitre (optionnel)"
                        className="h-8 min-w-[160px] flex-1 rounded-lg border border-black/12 bg-[#f8f9fb] px-3 text-xs text-[#12141a] placeholder:text-[#9ca3af] focus:outline-none"
                      />

                      <input
                        type="text"
                        value={draftSheet.level ?? ""}
                        onChange={(e) => {
                          setDraftSheet({
                            ...draftSheet,
                            level: e.target.value,
                          });
                          setHasUnsavedChanges(true);
                        }}
                        placeholder="Niveau"
                        className="h-8 w-28 rounded-lg border border-black/12 bg-[#f8f9fb] px-3 text-xs text-[#12141a] placeholder:text-[#9ca3af] focus:outline-none"
                      />
                    </div>

                    <input
                      type="text"
                      value={draftSheet.title}
                      onChange={(e) => {
                        setDraftSheet({ ...draftSheet, title: e.target.value });
                        setHasUnsavedChanges(true);
                      }}
                      placeholder="Titre de la fiche de révision…"
                      className="w-full bg-transparent text-2xl font-bold tracking-tight text-[#12141a] placeholder:text-[#9ca3af] focus:outline-none sm:text-3xl"
                    />
                  </>
                ) : (
                  <>
                    <div className="mb-2 flex flex-wrap items-center gap-2 text-xs font-semibold">
                      <span style={{ color: sheetAccent }}>
                        {draftSheet.subject}
                      </span>
                      {draftSheet.chapter && (
                        <>
                          <span className="text-[#9ca3af]">·</span>
                          <span className="text-[#525866]">
                            {draftSheet.chapter}
                          </span>
                        </>
                      )}
                      {draftSheet.level && (
                        <>
                          <span className="text-[#9ca3af]">·</span>
                          <span className="text-[#6b7280]">
                            {draftSheet.level}
                          </span>
                        </>
                      )}
                    </div>
                    <h1 className="text-2xl font-bold tracking-tight text-[#12141a] sm:text-3xl">
                      {draftSheet.title || "Fiche sans titre"}
                    </h1>
                  </>
                )}
              </div>

              {/* White Paper Document Body */}
              {mode === "write" ? (
                <RichMathSheetEditor
                  ref={richEditorRef}
                  value={bodyMarkdown}
                  onChange={(nextMd) => {
                    setBodyMarkdown(nextMd);
                    setHasUnsavedChanges(true);
                  }}
                  onActiveFormattingChange={setEditorFormatting}
                  onEditMathNode={(nodeInfo) => {
                    setEditingMathTarget(nodeInfo);
                    setMathModalOpen(true);
                  }}
                  accentHex={accentHex}
                  placeholder="Rédigez librement votre fiche sur cette page blanche… Tapez « ## » pour un titre, « - » pour une liste, « $formule$ » pour convertir automatiquement en mathématiques ou cliquez sur « Formule math » en haut."
                  className="flex-1"
                />
              ) : (
                <PaperAnnotationLayer
                  paperRef={paperRef}
                  annotOpen={annotOpen}
                  annotTool={annotTool}
                  annotColor={annotColor}
                  annotations={sheetAnnotations}
                  activeNoteId={activeNoteId}
                  setActiveNoteId={setActiveNoteId}
                  onAddMark={handleAddAnnotMark}
                  onAddNote={handleAddAnnotNote}
                  onDeleteAnnotation={handleDeleteAnnot}
                  onUpdateNoteText={handleUpdateAnnotNoteText}
                >
                  {/* Calm Pedagogical Method Strip inside Aperçu */}
                  <div className="mb-6 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-black/10 bg-[#f8f9fb] px-3.5 py-2.5 text-xs text-[#12141a]">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setStepByStepMode((prev) => !prev);
                          setRevealedStepCount(1);
                        }}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          stepByStepMode
                            ? "border-black/30 bg-[#12141a] text-white"
                            : "border-black/12 bg-white text-[#12141a] hover:bg-black/[0.04]"
                        }`}
                      >
                        <Layers className="size-3.5" />
                        <span>
                          Mode pas à pas :{" "}
                          {stepByStepMode ? "Activé" : "Désactivé"}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={deepeningLoading}
                        onClick={() => void handleEnrichSheet()}
                        title="Enrichir cette fiche avec rappels Cornell, schémas et points clés"
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-black/12 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#12141a] transition-colors hover:bg-black/[0.04] disabled:opacity-50"
                      >
                        {deepeningLoading ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <Sparkles
                            className="size-3.5"
                            style={{ color: sheetAccent }}
                          />
                        )}
                        <span>
                          {deepeningLoading
                            ? "Enrichissement Cornell & Schéma…"
                            : "Enrichir (Cornell & Schéma)"}
                        </span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const title =
                          draftSheet.title ||
                          draftSheet.chapter ||
                          draftSheet.subject;
                        dispatchOpenInTableau({
                          subject: draftSheet.subject,
                          title,
                          topic: title,
                          prompt: `Explique pas à pas et schématise avec légendes complètes : ${title} (${draftSheet.subject}).\n\nPoints clés :\n${draftSheet.summary}`,
                          responseText: "",
                        });
                        onClose();
                      }}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-black/12 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#12141a] transition-colors hover:bg-black/[0.04]"
                    >
                      <Presentation
                        className="size-3.5"
                        style={{ color: sheetAccent }}
                      />
                      <span>Ouvrir sur le Tableau</span>
                    </button>
                  </div>

                  {deepeningError && (
                    <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                      {deepeningError}
                    </div>
                  )}

                  {/* Cornell Recall Cues (Active Recall Strip before notes) */}
                  {draftSheet.recallCues && draftSheet.recallCues.length > 0 && (
                    <section className="mb-6 rounded-xl border border-black/12 bg-[#f8f9fb] p-4">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-[#12141a]">
                            Rappel actif Cornell ({draftSheet.recallCues.length}{" "}
                            questions clés)
                          </div>
                          <div className="text-[11px] text-[#525866]">
                            Testez votre mémoire avant de relire le cours
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const nextHide = !hideRecallAnswers;
                            setHideRecallAnswers(nextHide);
                            setRevealedCueIndices(
                              nextHide
                                ? new Set()
                                : new Set(
                                    draftSheet.recallCues!.map((_, idx) => idx)
                                  )
                            );
                          }}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-black/12 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#12141a] hover:bg-black/[0.04]"
                        >
                          {hideRecallAnswers ? (
                            <Eye className="size-3.5" />
                          ) : (
                            <EyeOff className="size-3.5" />
                          )}
                          <span>
                            {hideRecallAnswers
                              ? "Révéler les réponses"
                              : "Masquer les réponses"}
                          </span>
                        </button>
                      </div>

                      <div className="space-y-2">
                        {draftSheet.recallCues.map((cue, idx) => {
                          const isShown =
                            !hideRecallAnswers || revealedCueIndices.has(idx);
                          return (
                            <div
                              key={idx}
                              className="rounded-lg border border-black/8 bg-white px-3 py-2.5 text-xs"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setRevealedCueIndices((prev) => {
                                    const next = new Set(prev);
                                    if (next.has(idx)) next.delete(idx);
                                    else next.add(idx);
                                    return next;
                                  });
                                }}
                                className="flex w-full cursor-pointer items-start justify-between gap-2 text-left font-semibold text-[#12141a]"
                              >
                                <span>
                                  {idx + 1}. {cue.question}
                                </span>
                                <span className="shrink-0 text-[11px] font-medium text-[#525866]">
                                  {isShown ? "Masquer" : "Vérifier"}
                                </span>
                              </button>
                              {isShown && (
                                <div className="mt-1.5 border-t border-black/8 pt-1.5 text-[12px] leading-relaxed text-[#374151]">
                                  <ScientificMarkdown content={cue.answer} compact />
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {/* Main Body (Full or Progressive Step-by-Step) */}
                  <div className="science-prose flex-1 text-[1em] leading-relaxed text-[#12141a]">
                    {bodyMarkdown.trim() ? (
                      stepByStepMode && previewStepChunks.length > 1 ? (
                        <div className="space-y-4">
                          <ScientificMarkdown
                            content={previewStepChunks
                              .slice(0, revealedStepCount)
                              .join("\n\n")}
                          />
                          {revealedStepCount < previewStepChunks.length ? (
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-black/12 bg-[#f8f9fb] px-4 py-3 text-xs">
                              <span className="font-medium text-[#525866] tabular-nums">
                                Étape {revealedStepCount} sur{" "}
                                {previewStepChunks.length} affichée
                              </span>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRevealedStepCount((c) =>
                                      Math.min(previewStepChunks.length, c + 1)
                                    )
                                  }
                                  style={{
                                    backgroundColor: sheetAccent,
                                    color: "#ffffff",
                                  }}
                                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-1.5 text-[11px] font-semibold"
                                >
                                  <span>Étape suivante</span>
                                  <ChevronRight className="size-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRevealedStepCount(
                                      previewStepChunks.length
                                    )
                                  }
                                  className="cursor-pointer rounded-lg border border-black/12 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#12141a]"
                                >
                                  Tout révéler
                                </button>
                              </div>
                            </div>
                          ) : null}
                        </div>
                      ) : (
                        <ScientificMarkdown content={bodyMarkdown} />
                      )
                    ) : (
                      <p className="text-sm italic text-[#9ca3af]">
                        Cette fiche est vide. Cliquez sur « Modifier » en haut pour
                        commencer la rédaction.
                      </p>
                    )}
                  </div>

                  {/* Annotated Schema & Legend Frame */}
                  {draftSheet.schemaNote && (
                    <section className="mt-7 rounded-xl border border-black/12 bg-[#f8f9fb] p-4">
                      <div className="mb-2 text-xs font-bold uppercase tracking-wider text-[#525866]">
                        Schéma synthétique &amp; légende
                      </div>
                      <div className="science-prose text-xs leading-relaxed text-[#12141a]">
                        <ScientificMarkdown content={draftSheet.schemaNote} />
                      </div>
                    </section>
                  )}

                  {/* Interactive Feynman Self-Test */}
                  <section className="mt-7 rounded-xl border border-black/12 bg-[#f8f9fb] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Brain
                          className="size-4 shrink-0"
                          style={{ color: sheetAccent }}
                        />
                        <div>
                          <div className="text-xs font-bold text-[#12141a]">
                            Test de compréhension · Méthode Feynman
                          </div>
                          <div className="text-[11px] text-[#525866]">
                            {draftSheet.feynmanPrompt ||
                              "Reformulez l'essentiel de cette fiche avec vos propres mots, sans regarder vos notes."}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setFeynmanOpen((v) => !v)}
                        className="cursor-pointer rounded-lg border border-black/12 bg-white px-3 py-1.5 text-[11px] font-semibold text-[#12141a] hover:bg-black/[0.04]"
                      >
                        {feynmanOpen ? "Réduire" : "Tester ma compréhension"}
                      </button>
                    </div>

                    {feynmanOpen && (
                      <div className="mt-3 space-y-3 border-t border-black/10 pt-3">
                        <textarea
                          rows={4}
                          value={feynmanInput}
                          onChange={(e) => setFeynmanInput(e.target.value)}
                          placeholder="Expliquez le mécanisme, les hypothèses et l'intérêt du concept comme si vous l'enseigniez à voix haute…"
                          className="w-full resize-y rounded-xl border border-black/12 bg-white p-3 text-xs leading-relaxed text-[#12141a] placeholder:text-[#9ca3af] focus:border-black/30 focus:outline-none"
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] text-[#525866]">
                            L&apos;IA détectera vos angles morts et les imprécisions de vocabulaire.
                          </span>
                          <button
                            type="button"
                            disabled={feynmanLoading || !feynmanInput.trim()}
                            onClick={() => void handleEvaluateFeynman()}
                            style={{
                              backgroundColor: sheetAccent,
                              color: "#ffffff",
                            }}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold disabled:opacity-45"
                          >
                            {feynmanLoading ? (
                              <>
                                <Loader2 className="size-3.5 animate-spin" />
                                <span>Analyse en cours…</span>
                              </>
                            ) : (
                              <>
                                <Sparkles className="size-3.5" />
                                <span>Évaluer mon explication</span>
                              </>
                            )}
                          </button>
                        </div>

                        {feynmanError && (
                          <div className="rounded-lg border border-rose-500/30 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                            {feynmanError}
                          </div>
                        )}

                        {feynmanResult && (
                          <div className="space-y-2.5 rounded-xl border border-black/10 bg-white p-3.5 text-xs text-[#12141a]">
                            <div className="flex items-center justify-between gap-2 border-b border-black/8 pb-2">
                              <span className="font-bold">
                                Diagnostic Feynman
                              </span>
                              <span className="font-mono font-bold tabular-nums">
                                {feynmanResult.masteryScore}/100
                              </span>
                            </div>

                            {feynmanResult.understoodPoints.length > 0 && (
                              <div>
                                <div className="font-semibold text-emerald-700">
                                  Points acquis
                                </div>
                                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[#374151]">
                                  {feynmanResult.understoodPoints.map((pt, i) => (
                                    <li key={i}>{pt}</li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            {feynmanResult.missingConcepts.length > 0 && (
                              <div>
                                <div className="font-semibold text-rose-700">
                                  Concepts manquants ou flous
                                </div>
                                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[#374151]">
                                  {feynmanResult.missingConcepts.map((pt, i) => (
                                    <li key={i}>{pt}</li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            {feynmanResult.precisionFix && (
                              <div className="rounded-lg bg-[#f8f9fb] p-2.5 text-[#12141a]">
                                <strong>Précision attendue :</strong>{" "}
                                {feynmanResult.precisionFix}
                              </div>
                            )}
                            {feynmanResult.followUpTip && (
                              <div className="text-[11px] text-[#525866]">
                                Conseil suivant : {feynmanResult.followUpTip}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </section>
                </PaperAnnotationLayer>
              )}
            </div>
          </div>
        </div>

        {/* Floating Top-Right Close Bubble (Exact PDFViewer Placement) */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer l'espace de fiche"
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

        {/* Bottom Floating Action Bubbles Dock + Annoter Toolbox (strictly in Aperçu mode) */}
        <div className="pointer-events-none absolute right-4 bottom-5 left-4 z-30 flex flex-col items-center gap-2">
          {mode === "preview" && (
            <PaperAnnotationToolbox
              open={annotOpen}
              annotTool={annotTool}
              setAnnotTool={setAnnotTool}
              annotColor={annotColor}
              setAnnotColor={setAnnotColor}
              annotationsCount={sheetAnnotations.length}
              canUndo={canUndoAnnot}
              canRedo={canRedoAnnot}
              onUndo={handleUndoAnnot}
              onRedo={handleRedoAnnot}
              onClearAll={handleClearAnnot}
              accentHex={accentHex}
              buttonText={actionColors.buttonText}
              isLight={isLight}
            />
          )}

          <AnimatePresence>
            {audioPanelOpen && draftSheet && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.97 }}
                transition={{ duration: 0.18 }}
                className="pointer-events-auto w-full max-w-xl"
              >
                <AudioTrackPanel
                  text={
                    bodyMarkdown.trim() ||
                    draftSheet.summary.trim() ||
                    draftSheet.title
                  }
                  title={draftSheet.title || "Fiche de révision"}
                  themeMode={themeMode}
                  accentHex={accentHex}
                  onClose={() => setAudioPanelOpen(false)}
                  onMicTranscript={(spoken) => {
                    setAiSidebarOpen(true);
                    setAiSidebarTab("ai");
                    void sendSheetAiPrompt(spoken);
                  }}
                />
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
            <button
              type="button"
              onClick={() =>
                setMode((prev) => {
                  const next = prev === "write" ? "preview" : "write";
                  if (next === "write") {
                    setAnnotOpen(false);
                    setAnnotTool("cursor");
                  }
                  return next;
                })
              }
              style={{
                borderColor: `rgba(${edgeCss}, 0.35)`,
                backgroundColor: `rgba(${edgeCss}, ${isLight ? "0.12" : "0.18"})`,
              }}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-semibold text-[var(--foreground)] transition-transform hover:scale-[1.02]"
            >
              {mode === "write" ? (
                <>
                  <Eye className="size-3.5 shrink-0" style={{ color: accentHex }} />
                  <span>Aperçu</span>
                </>
              ) : (
                <>
                  <Edit3 className="size-3.5 shrink-0" style={{ color: accentHex }} />
                  <span>Modifier</span>
                </>
              )}
            </button>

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
              title="Écouter cette fiche avec une voix humaine fluide"
            >
              <Volume2
                className="size-3.5 shrink-0"
                style={{ color: accentHex }}
              />
              <span>Écouter</span>
            </button>

            <button
              type="button"
              disabled={isSheetTranscribing}
              onClick={async () => {
                if (isSheetRecording && sheetRecorderRef.current) {
                  setIsSheetRecording(false);
                  setIsSheetTranscribing(true);
                  try {
                    const spoken = await sheetRecorderRef.current.stop();
                    sheetRecorderRef.current = null;
                    if (spoken.trim()) {
                      setAiSidebarOpen(true);
                      setAiSidebarTab("ai");
                      void sendSheetAiPrompt(spoken.trim());
                    }
                  } finally {
                    setIsSheetTranscribing(false);
                  }
                  return;
                }
                try {
                  const rec = await startVoiceRecording();
                  sheetRecorderRef.current = rec;
                  setIsSheetRecording(true);
                } catch {
                  setIsSheetRecording(false);
                }
              }}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-semibold transition-all disabled:opacity-50 ${
                isSheetRecording
                  ? "border-rose-500/60 bg-rose-500 text-white"
                  : isLight
                    ? "border-black/10 bg-[#f6f6f3] text-[#12141a] hover:bg-[#ecece6]"
                    : "border-white/10 bg-white/[0.06] text-white/90 hover:bg-white/[0.12]"
              }`}
              title={
                isSheetRecording
                  ? "Arrêter et poser la question à l'IA"
                  : "Parler au micro pour poser une question sur cette fiche"
              }
            >
              {isSheetTranscribing ? (
                <Loader2 className="size-3.5 shrink-0 animate-spin" />
              ) : isSheetRecording ? (
                <Square className="size-3 shrink-0 fill-current" />
              ) : (
                <Mic
                  className="size-3.5 shrink-0"
                  style={{ color: accentHex }}
                />
              )}
              <span>
                {isSheetTranscribing
                  ? "Transcription…"
                  : isSheetRecording
                    ? "Stop"
                    : "Parler"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                const current = buildCurrentSavedSheet() ?? draftSheet;
                onRequestDownload(current, paperRef.current);
              }}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors ${
                isLight
                  ? "border-black/10 bg-[#f6f6f3] text-[#12141a] hover:bg-[#ecece6]"
                  : "border-white/10 bg-white/[0.06] text-white/90 hover:bg-white/[0.12]"
              }`}
            >
              <Download className="size-3.5 shrink-0" />
              <span>Télécharger</span>
            </button>

            {mode === "preview" && (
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
                {sheetAnnotations.length > 0 && (
                  <span className="rounded-full bg-black/15 px-1.5 py-0.5 font-mono text-[10px] leading-none tabular-nums">
                    {sheetAnnotations.length}
                  </span>
                )}
              </button>
            )}

            {!isNew && (
              <button
                type="button"
                onClick={() => setDeleteModalOpen(true)}
                aria-label="Supprimer la fiche"
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-500 transition-colors hover:bg-rose-500/20"
              >
                <Trash2 className="size-3.5 shrink-0" />
                <span className="hidden sm:inline">Supprimer</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setAiSidebarOpen((p) => !p)}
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
          </div>
        </div>
      </div>

      {/* Right Sliding AI Assistant & Notes Sidebar (Matching FullscreenPdfWorkspace) */}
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
                    {draftSheet.title || "Nouvelle fiche"} · {draftSheet.subject}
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
                <span>Fiche modifiable</span>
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
                        <span>Enrichir ou synthétiser la fiche</span>
                      </div>
                      <p>
                        Demandez à l&apos;IA de compléter cette fiche, ajouter des
                        exemples corrigés ou vérifier les formules, puis insérez le
                        résultat en un clic.
                      </p>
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
                              <span>Analyse de la fiche en cours…</span>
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
                                  <div className="mt-2 flex flex-wrap items-center justify-end gap-1.5 border-t border-[var(--border-subtle)] pt-2">
                                    <button
                                      type="button"
                                      onClick={() => handleInsertAiIntoSheet(msg.text)}
                                      className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1 text-[10px] font-semibold text-[var(--foreground)] hover:border-[var(--border-strong)]"
                                    >
                                      <Copy className="size-3" />
                                      <span>Insérer dans la fiche</span>
                                    </button>
                                  </div>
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
                  <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    {[
                      {
                        label: "Résumer",
                        prompt:
                          "Fais un résumé ultra-clair des idées essentielles de cette fiche.",
                      },
                      {
                        label: "Ajouter un exemple",
                        prompt:
                          "Propose un exemple d'application corrigé étape par étape adapté à cette fiche.",
                      },
                      {
                        label: "Pièges clés",
                        prompt:
                          "Quels sont les pièges d'examen et erreurs fréquentes à ajouter à cette fiche ?",
                      },
                    ].map((chip) => (
                      <button
                        key={chip.label}
                        type="button"
                        disabled={aiStreaming}
                        onClick={() => void sendSheetAiPrompt(chip.prompt, chip.label)}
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
                      void sendSheetAiPrompt(toSend);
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
                          void sendSheetAiPrompt(toSend);
                        }
                      }}
                      placeholder="Poser une question ou améliorer la fiche…"
                      className="no-scrollbar max-h-28 flex-1 resize-none bg-transparent px-1.5 py-1 text-xs text-[var(--foreground)] placeholder:text-[var(--foreground-faint)] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={isSheetTranscribing}
                      onClick={async () => {
                        if (isSheetRecording && sheetRecorderRef.current) {
                          setIsSheetRecording(false);
                          setIsSheetTranscribing(true);
                          try {
                            const spoken = await sheetRecorderRef.current.stop();
                            sheetRecorderRef.current = null;
                            if (spoken.trim()) {
                              void sendSheetAiPrompt(spoken.trim());
                            }
                          } finally {
                            setIsSheetTranscribing(false);
                          }
                          return;
                        }
                        try {
                          const rec = await startVoiceRecording();
                          sheetRecorderRef.current = rec;
                          setIsSheetRecording(true);
                        } catch {
                          setIsSheetRecording(false);
                        }
                      }}
                      aria-label={
                        isSheetRecording
                          ? "Arrêter le micro"
                          : "Poser une question vocale"
                      }
                      title={
                        isSheetRecording
                          ? "Arrêter et envoyer"
                          : "Parler au micro"
                      }
                      className={`flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors disabled:opacity-50 ${
                        isSheetRecording
                          ? "bg-rose-500 text-white"
                          : "bg-[var(--surface)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                      }`}
                    >
                      {isSheetTranscribing ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : isSheetRecording ? (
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
              <div className="flex min-h-0 flex-1 flex-col p-4">
                <span className="mb-2 text-xs font-medium text-[var(--foreground-muted)]">
                  Notes personnelles sur cette fiche
                </span>
                <textarea
                  value={personalNotes}
                  onChange={(e) => setPersonalNotes(e.target.value)}
                  placeholder="Notez vos remarques ou points à revoir…"
                  className="no-scrollbar min-h-0 flex-1 w-full resize-none rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5 text-xs leading-relaxed text-[var(--foreground)] placeholder:text-[var(--foreground-faint)] focus:border-[var(--border-strong)] focus:outline-none"
                />
              </div>
            )}
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Non-blocking, freely draggable white Math Formula Bubble */}
      <MathFormulaModal
        open={mathModalOpen}
        initialLatex={editingMathTarget?.latex ?? ""}
        initialDisplayMode={editingMathTarget?.displayMode ?? false}
        editingLabel={editingMathTarget ? "Modifier la formule" : null}
        accentHex={accentHex}
        onClose={() => {
          setMathModalOpen(false);
          setEditingMathTarget(null);
        }}
        onInsert={(latex, displayMode) => {
          richEditorRef.current?.insertOrUpdateMath(
            latex,
            displayMode,
            editingMathTarget?.id ?? null
          );
          if (editingMathTarget) {
            setEditingMathTarget(null);
          }
        }}
      />

      {/* Delete Confirmation Dialog */}
      <DeleteFileConfirmModal
        open={deleteModalOpen}
        fileName={draftSheet.title}
        onCancel={() => setDeleteModalOpen(false)}
        onConfirm={() => {
          setDeleteModalOpen(false);
          onDelete(draftSheet.id);
        }}
      />
    </div>
  );
};

export default FullscreenSheetWorkspace;
