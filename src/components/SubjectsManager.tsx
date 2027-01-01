"use client";

import {
  type CourseFile,
  type SubjectChapter,
  type SubjectFolder,
  type SubjectsTrashItem,
  PRIMARY_SUBJECT_DOMAINS,
  EXTENDED_SUBJECT_DOMAINS,
  buildFolderPaletteFromHex,
  formatFileSize,
  extractExtension,
  stripExtension,
  loadSubjects,
  persistSubjectsSafe,
  loadSubjectsTrash,
  persistSubjectsTrash,
  addCourseDocumentToSubject,
} from "../lib/subjectsStore.ts";
import { SubjectStarter } from "./SubjectStarter.tsx";
import { CloudFilePicker } from "../cloud/CloudFilePicker.tsx";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { SHOW_EXAMPLES } from "../lib/examples.ts";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileText,
  FolderPlus,
  Grid,
  Layers,
  List,
  Pencil,
  Pin,
  Plus,
  ScanText,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { ScanStructureWorkspace } from "./ScanStructureWorkspace";
import {
  ShelfFolderIcon,
  type FolderColorPalette,
} from "./shelf/ShelfFolderIcon";
import { type SidebarThemePalette } from "../types/sidebarTheme";
import { type ColorThemeMode } from "../types/themeMode";
import { ExpandingSearch, type ExpandingSearchItem } from "./ui/expanding-search";
import { ExpandOnHoverButton } from "./ui/ExpandOnHoverButton";
import { DocumentDownloadModal } from "./DocumentDownloadModal";
import { FileCard, type FormatFileProps } from "./ui/file-card-collections";
import {
  buildPdfBlob,
  inferFormatFileFromName,
  inferSmartFormatsForDocument,
  sanitizeFileName,
  type ExportableDocument,
} from "../lib/documentExport";
import { CollapsibleRailToc, type RailTocItem } from "./RailToc";
import { MarqueeText } from "./ui/marquee-text";
import { autoAnnotatePedagogicalContent } from "../lib/autoAnnotate";
import {
  FullscreenPdfWorkspace,
  type PdfFlashcardTriggerPayload,
} from "./FullscreenPdfWorkspace";
import { warmSharedPdfEngine } from "./ui/pdf-viewer";
import {
  dataUrlToBlobUrl,
  deleteCourseBinary,
  loadCourseBinary,
  saveCourseBinary,
} from "../lib/pdfBlobStore";
import { DeleteFileConfirmModal } from "./ui/DeleteFileConfirmModal";
import {
  FullscreenDocumentWorkspace,
  type DocumentReaderPayload,
} from "./FullscreenDocumentWorkspace";
import { TrashVortexWorkspace } from "./TrashVortexWorkspace";

function slugSubjectAnchor(prefix: string, label: string): string {
  return `${prefix}-${label
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")}`;
}

export interface SubjectsManagerProps {
  themePalette?: SidebarThemePalette;
  themeMode?: ColorThemeMode;
  initialTarget?: {
    id: number;
    subjectName: string;
    chapterTitle?: string;
    courseTitle?: string;
    returnToOrigin?: "flashcards";
  } | null;
  onConsumeInitialTarget?: () => void;
  onReturnFromCourse?: () => void;
  onSubjectsCountChange?: (count: number) => void;
  onGenerateFlashcardsFromChapter?: (payload: {
    subjectName: string;
    chapterTitle: string;
    sourceText: string;
  }) => void;
  onPrepareFlashcardsFromPdf?: (payload: PdfFlashcardTriggerPayload) => void;
}

type NavLocation = {
  subjectId: string | null;
  chapterId: string | null;
  insideExercises?: boolean;
};

function readDroppedFileIntoCourse(
  file: globalThis.File,
  onReady: (course: CourseFile) => void
) {
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result !== "string") return;
    const ext = extractExtension(file.name);
    const sizeStr = formatFileSize(file.size);
    const baseName = stripExtension(file.name) || file.name;
    const dataUrl = reader.result;

    const finalize = (summaryText: string) => {
      onReady({
        id: `course-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: baseName,
        fileName: file.name,
        fileExtension: ext,
        mimeType: file.type || "application/octet-stream",
        size: sizeStr,
        updated: "À l'instant",
        summary: summaryText,
        dataUrl,
        isCustom: true,
      });
    };

    if (
      file.type.startsWith("text/") ||
      /\.(txt|md|csv|json|py|js|ts|html|css)$/i.test(file.name)
    ) {
      const textReader = new FileReader();
      textReader.onload = () => {
        const textContent = textReader.result;
        finalize(
          typeof textContent === "string" && textContent.trim()
            ? textContent.slice(0, 6000)
            : `Fichier importé (${file.name}) · ${sizeStr}`
        );
      };
      textReader.onerror = () =>
        finalize(`Fichier importé (${file.name}) · ${sizeStr}`);
      textReader.readAsText(file);
    } else {
      finalize(`Document importé par glisser-déposer (${file.name}) · ${sizeStr}`);
    }
  };
  reader.readAsDataURL(file);
}

export function SubjectsManager({
  themePalette,
  themeMode = "dark",
  initialTarget,
  onConsumeInitialTarget,
  onReturnFromCourse,
  onSubjectsCountChange,
  onGenerateFlashcardsFromChapter,
  onPrepareFlashcardsFromPdf,
}: SubjectsManagerProps) {
  const isLight = themeMode === "light";
  const themeEdgeCss = themePalette
    ? themePalette.edgeRgb.replace(/ /g, ",")
    : "255,138,76";
  const themeHotCss = themePalette
    ? themePalette.hotRgb.replace(/ /g, ",")
    : "255,214,150";
  const themeHex = themePalette?.hex ?? "#ff8a4c";

  const [subjects, setSubjects] = useState<SubjectFolder[]>(() =>
    loadSubjects()
  );
  const [trashItems, setTrashItems] = useState<SubjectsTrashItem[]>(() =>
    loadSubjectsTrash()
  );
  const [trashOpen, setTrashOpen] = useState(false);
  const [dragOverChapterId, setDragOverChapterId] = useState<string | null>(
    null
  );
  const [isChapterCanvasDragOver, setIsChapterCanvasDragOver] = useState(false);
  const [dropNotice, setDropNotice] = useState<string | null>(null);
  const [renamingChapterId, setRenamingChapterId] = useState<string | null>(
    null
  );
  const [renameChapterValue, setRenameChapterValue] = useState("");

  const [chapterDropKind, setChapterDropKind] = useState<"course" | "exercise">(
    "course"
  );
  const [isExercisesDragOver, setIsExercisesDragOver] = useState(false);

  const [history, setHistory] = useState<NavLocation[]>([
    { subjectId: null, chapterId: null, insideExercises: false },
  ]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const [hasNavigated, setHasNavigated] = useState(false);
  const [postCreatePrompt, setPostCreatePrompt] = useState<{
    kind: "subject" | "chapter";
    name: string;
  } | null>(null);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [searchQuery, setSearchQuery] = useState("");

  const [chapterSortMode, setChapterSortMode] = useState<"asc" | "desc" | "date">("asc");
  const [draggingDocId, setDraggingDocId] = useState<string | null>(null);
  const [courseContextMenu, setCourseContextMenu] = useState<{
    x: number;
    y: number;
    file: CourseFile;
    docKind: "course" | "exercise";
    subjectId: string;
    subjectName: string;
    chapterLabel: string;
    accent: string;
  } | null>(null);

  const [previewCourse, setPreviewCourse] = useState<{
    file: CourseFile;
    subjectName: string;
    chapterLabel: string;
    accent: string;
    isExercise?: boolean;
    returnOnClose?: boolean;
    initialOpenSummarySidebar?: boolean;
  } | null>(null);

  useEffect(() => {
    if (!courseContextMenu) return;
    const close = () => setCourseContextMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [courseContextMenu]);

  const handleClosePreviewCourse = () => {
    const shouldReturn = Boolean(previewCourse?.returnOnClose && onReturnFromCourse);
    setPreviewCourse(null);
    if (shouldReturn) {
      onReturnFromCourse?.();
    }
  };
  const [previewPdfUrl, setPreviewPdfUrl] = useState<string | null>(null);
  const [previewPdfDataUrl, setPreviewPdfDataUrl] = useState<string | null>(null);
  const [previewPdfLoading, setPreviewPdfLoading] = useState(false);
  const [standalonePdf, setStandalonePdf] = useState<{
    name: string;
    src: string;
    dataUrl?: string;
    subjectName?: string;
    chapterLabel?: string;
    sourceSummary?: string;
    isUnsavedScan?: boolean;
  } | null>(null);
  const [standaloneDocument, setStandaloneDocument] =
    useState<DocumentReaderPayload | null>(null);
  const standalonePdfInputRef = useRef<HTMLInputElement>(null);
  const [scanWorkspaceOpen, setScanWorkspaceOpen] = useState(false);
  const [exportTarget, setExportTarget] = useState<{
    doc: ExportableDocument;
    formats: FormatFileProps[];
  } | null>(null);
  const [pendingFileDelete, setPendingFileDelete] = useState<{
    fileName: string;
    onConfirm: () => void;
  } | null>(null);

  // Add Subject Modal State (2-step wizard)
  const [addSubjectOpen, setAddSubjectOpen] = useState(false);
  const [addSubjectStep, setAddSubjectStep] = useState<1 | 2>(1);
  const [formNewSubjectName, setFormNewSubjectName] = useState("");
  const [formNewSubjectGroup, setFormNewSubjectGroup] = useState<string>("Sciences");
  const [showMoreDomains, setShowMoreDomains] = useState(false);
  const [customDomainDraft, setCustomDomainDraft] = useState("");
  const [formNewSubjectColorHex, setFormNewSubjectColorHex] = useState("#38bdf8");

  // Add Course / Exercise Modal State
  const [addCourseOpen, setAddCourseOpen] = useState(false);
  const [formTargetKind, setFormTargetKind] = useState<"course" | "exercise">(
    "course"
  );
  const [formSubjectId, setFormSubjectId] = useState("maths");
  const [formChapterId, setFormChapterId] = useState("maths-ch1");
  const [creatingNewChapterInForm, setCreatingNewChapterInForm] =
    useState(false);
  const [formNewChapterTitle, setFormNewChapterTitle] = useState("");
  const [formCourseName, setFormCourseName] = useState("");
  const [formNotes, setFormNotes] = useState("");
  const [uploadedFile, setUploadedFile] = useState<{
    fileName: string;
    extension: string;
    mimeType: string;
    size: string;
    dataUrl: string;
  } | null>(null);
  const [isDraggingUpload, setIsDraggingUpload] = useState(false);

  // Add Standalone Chapter Modal State
  const [addChapterOpen, setAddChapterOpen] = useState(false);
  const [chapterModalTitle, setChapterModalTitle] = useState("");

  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchWrapperRef = useRef<HTMLDivElement>(null);
  const filePickerRef = useRef<HTMLInputElement>(null);
  const chapterDirectDropPickerRef = useRef<HTMLInputElement>(null);
  const subjectsScrollRef = useRef<HTMLDivElement>(null);

  const currentLoc = history[historyIndex] ?? {
    subjectId: null,
    chapterId: null,
    insideExercises: false,
  };
  const activeSubject = useMemo(
    () => subjects.find((s) => s.id === currentLoc.subjectId) ?? null,
    [subjects, currentLoc.subjectId]
  );
  const activeChapter = useMemo(
    () =>
      activeSubject?.chapters.find((c) => c.id === currentLoc.chapterId) ??
      null,
    [activeSubject, currentLoc.chapterId]
  );
  const insideExercises = Boolean(activeChapter && currentLoc.insideExercises);

  const onSubjectsCountChangeRef = useRef(onSubjectsCountChange);
  onSubjectsCountChangeRef.current = onSubjectsCountChange;
  const lastSubjectsCountRef = useRef<number | null>(null);

  useEffect(() => {
    persistSubjectsSafe(subjects);
    if (lastSubjectsCountRef.current !== subjects.length) {
      lastSubjectsCountRef.current = subjects.length;
      onSubjectsCountChangeRef.current?.(subjects.length);
    }
  }, [subjects]);

  useEffect(() => {
    persistSubjectsTrash(trashItems);
  }, [trashItems]);

  useEffect(() => {
    const syncFromExternal = () => setSubjects(loadSubjects());
    window.addEventListener("xelup-subjects-updated", syncFromExternal);
    return () =>
      window.removeEventListener("xelup-subjects-updated", syncFromExternal);
  }, []);

  useEffect(() => {
    if (!dropNotice) return;
    const t = window.setTimeout(() => setDropNotice(null), 3500);
    return () => window.clearTimeout(t);
  }, [dropNotice]);

  // Pre-warm PDFium engine once when SubjectsManager mounts so PDF previews open instantaneously
  useEffect(() => {
    const timer = window.setTimeout(() => {
      warmSharedPdfEngine();
    }, 350);
    return () => window.clearTimeout(timer);
  }, []);

  // Hydrate or synthesize a Blob URL whenever previewCourse is a PDF document,
  // or hydrate binary dataUrl for non-PDF documents
  useEffect(() => {
    if (!previewCourse) {
      setPreviewPdfUrl(null);
      setPreviewPdfDataUrl(null);
      setPreviewPdfLoading(false);
      return;
    }

    const file = previewCourse.file;
    const isPdf =
      file.mimeType === "application/pdf" ||
      file.fileExtension?.toUpperCase() === "PDF" ||
      Boolean(file.fileName?.toLowerCase().endsWith(".pdf"));

    if (!isPdf) {
      setPreviewPdfUrl(null);
      setPreviewPdfLoading(false);
      let cancelled = false;
      if (file.dataUrl) {
        setPreviewPdfDataUrl(file.dataUrl);
      } else {
        setPreviewPdfDataUrl(null);
        void loadCourseBinary(file.id).then((loaded) => {
          if (!cancelled && loaded) {
            setPreviewPdfDataUrl(loaded);
          }
        });
      }
      return () => {
        cancelled = true;
      };
    }

    let revoked = false;
    let objectUrl: string | null = null;
    setPreviewPdfLoading(true);

    void (async () => {
      try {
        let dataUrl = file.dataUrl;
        if (!dataUrl) {
          dataUrl = (await loadCourseBinary(file.id)) ?? undefined;
        }
        if (revoked) return;

        if (dataUrl) {
          objectUrl = dataUrlToBlobUrl(dataUrl);
          setPreviewPdfDataUrl(dataUrl);
        } else {
          const fallbackDoc: ExportableDocument = {
            title: file.name,
            subtitle: `${previewCourse.subjectName} · ${previewCourse.chapterLabel}`,
            category: "Support de cours",
            content: file.summary,
            markdown: file.summary,
          };
          const blob = buildPdfBlob(fallbackDoc);
          objectUrl = URL.createObjectURL(blob);
          setPreviewPdfDataUrl(null);
        }

        if (revoked) {
          if (objectUrl) URL.revokeObjectURL(objectUrl);
          return;
        }
        setPreviewPdfUrl(objectUrl);
      } finally {
        if (!revoked) {
          setPreviewPdfLoading(false);
        }
      }
    })();

    return () => {
      revoked = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [previewCourse]);

  // Clean up standalone PDF object URL on unmount/change
  useEffect(() => {
    return () => {
      if (standalonePdf?.src && standalonePdf.src.startsWith("blob:")) {
        URL.revokeObjectURL(standalonePdf.src);
      }
    };
  }, [standalonePdf]);

  // ⌘K / Ctrl+K shortcut for Shelf search input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (searchInputRef.current) {
          searchInputRef.current.focus();
        } else {
          const btn = searchWrapperRef.current?.querySelector<HTMLButtonElement>(
            '[data-expanding-search-trigger="true"]'
          );
          btn?.click();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Deep-link from Flashcards / external sections to a subject, chapter, or course preview
  useEffect(() => {
    if (!initialTarget) return;
    const subQuery = initialTarget.subjectName.trim().toLowerCase();
    const matchedSubject =
      subjects.find((s) => s.name.toLowerCase() === subQuery) ??
      subjects.find(
        (s) =>
          s.name.toLowerCase().includes(subQuery) ||
          subQuery.includes(s.name.toLowerCase())
      ) ??
      null;
    if (matchedSubject) {
      const chapQuery = (initialTarget.chapterTitle ?? "").trim().toLowerCase();
      const matchedChapter = chapQuery
        ? matchedSubject.chapters.find(
            (c) =>
              c.title.toLowerCase() === chapQuery ||
              c.title.toLowerCase().includes(chapQuery) ||
              chapQuery.includes(c.title.toLowerCase())
          ) ?? null
        : null;
      setHistory([
        {
          subjectId: matchedSubject.id,
          chapterId: matchedChapter?.id ?? null,
          insideExercises: false,
        },
      ]);
      setHistoryIndex(0);
      setTrashOpen(false);
      setSearchQuery("");

      const courseQuery = (initialTarget.courseTitle ?? "").trim().toLowerCase();
      if (matchedChapter) {
        const matchedFile =
          (courseQuery
            ? matchedChapter.files.find((f) =>
                f.name.toLowerCase().includes(courseQuery)
              )
            : null) ??
          (initialTarget.returnToOrigin ? matchedChapter.files[0] ?? null : null);
        if (matchedFile) {
          setPreviewCourse({
            file: matchedFile,
            subjectName: matchedSubject.name,
            chapterLabel: `Chapitre ${matchedChapter.number} · ${matchedChapter.title}`,
            accent: matchedSubject.palette.accent,
            returnOnClose: Boolean(initialTarget.returnToOrigin),
          });
        }
      }
    }
    onConsumeInitialTarget?.();
  }, [initialTarget, subjects, onConsumeInitialTarget]);

  const navigateTo = (
    subjectId: string | null,
    chapterId: string | null,
    nextInsideExercises = false
  ) => {
    setTrashOpen(false);
    const resolvedExercises = Boolean(chapterId && nextInsideExercises);
    const cur = history[historyIndex];
    if (
      cur &&
      cur.subjectId === subjectId &&
      cur.chapterId === chapterId &&
      Boolean(cur.insideExercises) === resolvedExercises
    ) {
      return;
    }
    const nextHistory = history.slice(0, historyIndex + 1);
    nextHistory.push({
      subjectId,
      chapterId,
      insideExercises: resolvedExercises,
    });
    setHistory(nextHistory);
    setHistoryIndex(nextHistory.length - 1);
    if (subjectId !== null || chapterId !== null) {
      setHasNavigated(true);
    }
    setSearchQuery("");
  };

  const canGoBack = historyIndex > 0;
  const canGoForward = historyIndex < history.length - 1;

  const goBack = () => {
    if (canGoBack) {
      setHistoryIndex((i) => i - 1);
      setSearchQuery("");
    }
  };

  const goForward = () => {
    if (canGoForward) {
      setHistoryIndex((i) => i + 1);
      setSearchQuery("");
    }
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const searchResults = useMemo(() => {
    if (!normalizedQuery) return null;
    const matchedChapters: Array<{
      subject: SubjectFolder;
      chapter: SubjectChapter;
    }> = [];
    const matchedFiles: Array<{
      subject: SubjectFolder;
      chapter: SubjectChapter;
      file: CourseFile;
      kind: "course" | "exercise";
    }> = [];

    for (const sub of subjects) {
      for (const ch of sub.chapters) {
        if (
          ch.title.toLowerCase().includes(normalizedQuery) ||
          sub.name.toLowerCase().includes(normalizedQuery)
        ) {
          matchedChapters.push({ subject: sub, chapter: ch });
        }
        for (const f of ch.files) {
          if (
            f.name.toLowerCase().includes(normalizedQuery) ||
            (f.fileName ?? "").toLowerCase().includes(normalizedQuery) ||
            f.summary.toLowerCase().includes(normalizedQuery) ||
            ch.title.toLowerCase().includes(normalizedQuery) ||
            sub.name.toLowerCase().includes(normalizedQuery)
          ) {
            matchedFiles.push({
              subject: sub,
              chapter: ch,
              file: f,
              kind: "course",
            });
          }
        }
        for (const ex of ch.exercises ?? []) {
          if (
            ex.name.toLowerCase().includes(normalizedQuery) ||
            (ex.fileName ?? "").toLowerCase().includes(normalizedQuery) ||
            ex.summary.toLowerCase().includes(normalizedQuery) ||
            ch.title.toLowerCase().includes(normalizedQuery) ||
            sub.name.toLowerCase().includes(normalizedQuery)
          ) {
            matchedFiles.push({
              subject: sub,
              chapter: ch,
              file: ex,
              kind: "exercise",
            });
          }
        }
      }
    }
    return { matchedChapters, matchedFiles };
  }, [subjects, normalizedQuery]);

  const shelfSearchItems = useMemo<ExpandingSearchItem[]>(() => {
    const list: ExpandingSearchItem[] = [];
    for (const sub of subjects) {
      list.push({
        id: `sub::${sub.id}`,
        label: sub.name,
        description: `${sub.chapters.length} chapitre${sub.chapters.length > 1 ? "s" : ""}`,
        group: "Matières",
        badge: sub.group,
      });
      for (const ch of sub.chapters) {
        list.push({
          id: `ch::${sub.id}::${ch.id}`,
          label: ch.title,
          description: `${sub.name} · Chapitre ${ch.number}`,
          group: "Chapitres",
          badge: `${ch.files.length} cours`,
          keywords: [sub.name],
        });
        for (const f of ch.files) {
          list.push({
            id: `course::${sub.id}::${ch.id}::${f.id}`,
            label: f.name,
            description: `${sub.name} · Ch. ${ch.number} ${ch.title}`,
            group: "Cours",
            badge: f.size,
            keywords: [f.summary, ch.title, sub.name],
          });
        }
        for (const ex of ch.exercises ?? []) {
          list.push({
            id: `ex::${sub.id}::${ch.id}::${ex.id}`,
            label: ex.name,
            description: `${sub.name} · Exercices Ch. ${ch.number}`,
            group: "Exercices",
            badge: ex.size,
            keywords: [ex.summary, ch.title, sub.name],
          });
        }
      }
    }
    return list;
  }, [subjects]);

  const handleOpenAddCourseModal = (
    targetKind: "course" | "exercise" = insideExercises ? "exercise" : "course"
  ) => {
    const targetSub = activeSubject ?? subjects[0];
    if (!targetSub) {
      // Un cours se range toujours dans une matière.
      setAddSubjectOpen(true);
      return;
    }
    setFormSubjectId(targetSub.id);
    const targetChap = activeChapter ?? targetSub.chapters[0] ?? null;
    setFormChapterId(targetChap ? targetChap.id : "");
    setCreatingNewChapterInForm(!targetChap);
    setFormTargetKind(targetKind);
    setFormNewChapterTitle("");
    setFormCourseName("");
    setFormNotes("");
    setUploadedFile(null);
    setAddCourseOpen(true);
  };

  const handleSubjectInFormChange = (nextSubId: string) => {
    setFormSubjectId(nextSubId);
    const sub = subjects.find((s) => s.id === nextSubId);
    const firstCh = sub?.chapters[0];
    if (firstCh) {
      setFormChapterId(firstCh.id);
      setCreatingNewChapterInForm(false);
    } else {
      setFormChapterId("");
      setCreatingNewChapterInForm(true);
    }
  };

  const processLocalFile = (file: globalThis.File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") return;
      const ext = extractExtension(file.name);
      const sizeStr = formatFileSize(file.size);
      setUploadedFile({
        fileName: file.name,
        extension: ext,
        mimeType: file.type || "application/octet-stream",
        size: sizeStr,
        dataUrl: reader.result,
      });

      setFormCourseName((prev) =>
        prev.trim() ? prev : stripExtension(file.name)
      );

      // If it's a readable text/markdown/csv file, prefill notes when empty
      if (
        file.type.startsWith("text/") ||
        /\.(txt|md|csv|json|py|js|ts|html|css)$/i.test(file.name)
      ) {
        const textReader = new FileReader();
        textReader.onload = () => {
          const textContent = textReader.result;
          if (typeof textContent === "string") {
            setFormNotes((prev) =>
              prev.trim() ? prev : textContent.slice(0, 6000)
            );
          }
        };
        textReader.readAsText(file);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitNewCourse = (e: React.FormEvent) => {
    e.preventDefault();
    const courseTitle =
      formCourseName.trim() ||
      (uploadedFile ? stripExtension(uploadedFile.fileName) : "");
    if (!courseTitle) return;

    const targetSubject = subjects.find((s) => s.id === formSubjectId);
    if (!targetSubject) return;

    const isExercise = formTargetKind === "exercise";
    const newCourse: CourseFile = {
      id: `course-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: courseTitle,
      fileName: uploadedFile?.fileName,
      fileExtension: uploadedFile?.extension ?? (isExercise ? "EXO" : "NOTE"),
      mimeType: uploadedFile?.mimeType,
      size:
        uploadedFile?.size ??
        `${Math.max(1, Math.round((formNotes.trim().length || 80) / 80))} Ko`,
      updated: "À l'instant",
      summary:
        formNotes.trim() ||
        (uploadedFile
          ? `Fichier importé (${uploadedFile.fileName}) · ${uploadedFile.size}`
          : isExercise
            ? "Fiche d'exercice ajoutée manuellement."
            : "Fiche de cours ajoutée manuellement."),
      dataUrl: uploadedFile?.dataUrl,
      isCustom: true,
    };

    if (uploadedFile?.dataUrl) {
      void saveCourseBinary(newCourse.id, uploadedFile.dataUrl);
    }

    let destChapterId = formChapterId;

    if (creatingNewChapterInForm || !destChapterId) {
      const chTitle =
        formNewChapterTitle.trim() ||
        `Chapitre ${targetSubject.chapters.length + 1}`;
      const newChapId = `ch-${Date.now()}`;
      destChapterId = newChapId;
      const newChap: SubjectChapter = {
        id: newChapId,
        number: targetSubject.chapters.length + 1,
        title: chTitle,
        updated: "À l'instant",
        files: isExercise ? [] : [newCourse],
        exercises: isExercise ? [newCourse] : [],
      };

      setSubjects((prev) =>
        prev.map((sub) =>
          sub.id === targetSubject.id
            ? { ...sub, chapters: [...sub.chapters, newChap] }
            : sub
        )
      );
    } else {
      setSubjects((prev) =>
        prev.map((sub) =>
          sub.id === targetSubject.id
            ? {
                ...sub,
                chapters: sub.chapters.map((ch) =>
                  ch.id === destChapterId
                    ? {
                        ...ch,
                        updated: "À l'instant",
                        files: isExercise ? ch.files : [newCourse, ...ch.files],
                        exercises: isExercise
                          ? [newCourse, ...(ch.exercises ?? [])]
                          : ch.exercises ?? [],
                      }
                    : ch
                ),
              }
            : sub
        )
      );
    }

    setAddCourseOpen(false);
    navigateTo(targetSubject.id, destChapterId, isExercise);
  };

  const handleSubmitNewChapter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSubject) return;
    const cleanTitle = chapterModalTitle.trim();
    if (!cleanTitle) return;

    const newChap: SubjectChapter = {
      id: `ch-${Date.now()}`,
      number: activeSubject.chapters.length + 1,
      title: cleanTitle,
      updated: "À l'instant",
      files: [],
      exercises: [],
    };

    setSubjects((prev) =>
      prev.map((sub) =>
        sub.id === activeSubject.id
          ? { ...sub, chapters: [...sub.chapters, newChap] }
          : sub
      )
    );
    setChapterModalTitle("");
    setAddChapterOpen(false);
    navigateTo(activeSubject.id, newChap.id);
    setPostCreatePrompt({ kind: "chapter", name: cleanTitle });
  };

  const handleDownloadCourse = (
    file: CourseFile,
    subjectName: string,
    chapterLabel: string
  ) => {
    const ext =
      file.fileExtension?.toLowerCase() ||
      (file.fileName ? extractExtension(file.fileName).toLowerCase() : undefined);
    const isImage = Boolean(
      file.dataUrl && file.mimeType?.startsWith("image/")
    );
    const isVideo = Boolean(
      file.dataUrl && file.mimeType?.startsWith("video/")
    );
    const markdown = [
      `# ${file.name}`,
      `**Matière :** ${subjectName} · **Chapitre :** ${chapterLabel} · **Mis à jour :** ${file.updated}`,
      "",
      file.summary,
    ].join("\n\n");

    const doc: ExportableDocument = {
      title: file.name,
      subtitle: `${subjectName} · ${chapterLabel}`,
      category: "Document de cours",
      content: markdown,
      markdown,
      originalExtension: ext,
      originalDataUrl: file.dataUrl,
      imageDataUrl: isImage ? file.dataUrl : undefined,
      videoDataUrl: isVideo ? file.dataUrl : undefined,
    };
    setExportTarget({
      doc,
      formats: inferSmartFormatsForDocument(doc, "subject-file"),
    });
  };

  const handleExportFolderBundle = () => {
    if (activeChapter && activeSubject) {
      const allDocs = [
        ...activeChapter.files.map((f) => ({ kind: "Cours", file: f })),
        ...(activeChapter.exercises ?? []).map((f) => ({
          kind: "Exercice",
          file: f,
        })),
      ];
      if (allDocs.length === 0) return;
      const bundleFiles = allDocs.map((entry, idx) => ({
        name: `${String(idx + 1).padStart(2, "0")}_${sanitizeFileName(entry.file.name)}.md`,
        content: `# ${entry.file.name}\n\n${entry.kind} · ${activeSubject.name} · Chapitre ${activeChapter.number} (${activeChapter.title})\n\n${entry.file.summary}`,
      }));
      const combinedMd = allDocs
        .map(
          (e) =>
            `# ${e.file.name} (${e.kind})\n\n${e.file.summary}`
        )
        .join("\n\n---\n\n");
      const doc: ExportableDocument = {
        title: `Chapitre ${activeChapter.number} - ${activeChapter.title}`,
        subtitle: `${activeSubject.name} · ${allDocs.length} document(s)`,
        category: "Pack de chapitre",
        content: combinedMd,
        markdown: combinedMd,
        bundleFiles,
      };
      setExportTarget({
        doc,
        formats: inferSmartFormatsForDocument(doc, "bundle"),
      });
      return;
    }

    if (activeSubject) {
      const docs = activeSubject.chapters.flatMap((ch) => [
        ...ch.files.map((f) => ({ ch, kind: "Cours", file: f })),
        ...(ch.exercises ?? []).map((f) => ({
          ch,
          kind: "Exercice",
          file: f,
        })),
      ]);
      if (docs.length === 0) return;
      const bundleFiles = docs.map((e, i) => ({
        name: `${String(i + 1).padStart(2, "0")}_Ch${e.ch.number}_${sanitizeFileName(e.file.name)}.md`,
        content: `# ${e.file.name}\n\nChapitre ${e.ch.number} · ${e.ch.title} (${e.kind})\n\n${e.file.summary}`,
      }));
      const combinedMd = docs
        .map(
          (e) =>
            `# ${e.file.name} (Ch. ${e.ch.number} · ${e.kind})\n\n${e.file.summary}`
        )
        .join("\n\n---\n\n");
      const doc: ExportableDocument = {
        title: `Matière - ${activeSubject.name}`,
        subtitle: `${activeSubject.chapters.length} chapitre(s) · ${docs.length} document(s)`,
        category: "Archive de matière",
        content: combinedMd,
        markdown: combinedMd,
        bundleFiles,
      };
      setExportTarget({
        doc,
        formats: inferSmartFormatsForDocument(doc, "bundle"),
      });
    }
  };

  const handleDirectDropFilesToChapter = (
    subjectId: string,
    chapterId: string,
    filesList: FileList | globalThis.File[],
    targetKind: "course" | "exercise" = "course"
  ) => {
    const files = Array.from(filesList);
    if (files.length === 0) return;
    const subName = subjects.find((s) => s.id === subjectId)?.name ?? "Matière";
    const chapTitle =
      subjects
        .find((s) => s.id === subjectId)
        ?.chapters.find((c) => c.id === chapterId)?.title ?? "Chapitre";
    const isExercise = targetKind === "exercise";

    files.forEach((rawFile) => {
      readDroppedFileIntoCourse(rawFile, (newCourse) => {
        if (newCourse.dataUrl) {
          void saveCourseBinary(newCourse.id, newCourse.dataUrl);
        }
        setSubjects((prev) =>
          prev.map((sub) =>
            sub.id === subjectId
              ? {
                  ...sub,
                  chapters: sub.chapters.map((ch) =>
                    ch.id === chapterId
                      ? {
                          ...ch,
                          updated: "À l'instant",
                          files: isExercise ? ch.files : [newCourse, ...ch.files],
                          exercises: isExercise
                            ? [newCourse, ...(ch.exercises ?? [])]
                            : ch.exercises ?? [],
                        }
                      : ch
                  ),
                }
              : sub
          )
        );
      });
    });

    setDropNotice(
      `${files.length} ${isExercise ? "exercice" : "fichier"}${
        files.length > 1 ? "s" : ""
      } indexé${files.length > 1 ? "s" : ""} dans ${subName} · ${chapTitle}${
        isExercise ? " → Exercices" : ""
      }`
    );
  };

  const handleRenameChapter = (
    subjectId: string,
    chapterId: string,
    newTitle: string
  ) => {
    const clean = newTitle.trim();
    setRenamingChapterId(null);
    if (!clean) return;
    setSubjects((prev) =>
      prev.map((sub) =>
        sub.id === subjectId
          ? {
              ...sub,
              chapters: sub.chapters.map((ch) =>
                ch.id === chapterId
                  ? { ...ch, title: clean, updated: "À l'instant" }
                  : ch
              ),
            }
          : sub
      )
    );
  };

  const handleTogglePinChapter = (subjectId: string, chapterId: string) => {
    setSubjects((prev) =>
      prev.map((sub) =>
        sub.id === subjectId
          ? {
              ...sub,
              chapters: sub.chapters.map((ch) =>
                ch.id === chapterId ? { ...ch, pinned: !ch.pinned } : ch
              ),
            }
          : sub
      )
    );
  };

  const handleSwapDocsInChapter = (
    subjectId: string,
    chapterId: string,
    docKind: "course" | "exercise",
    fromId: string,
    toId: string
  ) => {
    if (fromId === toId) return;
    setSubjects((prev) =>
      prev.map((sub) => {
        if (sub.id !== subjectId) return sub;
        return {
          ...sub,
          chapters: sub.chapters.map((ch) => {
            if (ch.id !== chapterId) return ch;
            const arr =
              docKind === "exercise"
                ? [...(ch.exercises ?? [])]
                : [...ch.files];
            const aIdx = arr.findIndex((d) => d.id === fromId);
            const bIdx = arr.findIndex((d) => d.id === toId);
            if (aIdx === -1 || bIdx === -1) return ch;
            const temp = arr[aIdx];
            arr[aIdx] = arr[bIdx];
            arr[bIdx] = temp;
            return docKind === "exercise"
              ? { ...ch, exercises: arr }
              : { ...ch, files: arr };
          }),
        };
      })
    );
  };

  const handleMoveChapterToTrash = (subjectId: string, chapterId: string) => {
    const sub = subjects.find((s) => s.id === subjectId);
    const chap = sub?.chapters.find((c) => c.id === chapterId);
    if (!sub || !chap) return;

    setTrashItems((prev) => [
      {
        id: `trash-ch-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        kind: "chapter",
        subjectId: sub.id,
        subjectName: sub.name,
        chapterId: chap.id,
        chapterTitle: chap.title,
        deletedAt: Date.now(),
        data: chap,
      },
      ...prev,
    ]);

    setSubjects((prev) =>
      prev.map((s) =>
        s.id === subjectId
          ? { ...s, chapters: s.chapters.filter((c) => c.id !== chapterId) }
          : s
      )
    );
    if (activeChapter?.id === chapterId) {
      navigateTo(subjectId, null);
    }
    setDropNotice(`Chapitre « ${chap.title} » déplacé dans la corbeille (30 j).`);
  };

  const handleDeleteCourse = (
    subjectId: string,
    chapterId: string,
    fileId: string,
    targetKind: "course" | "exercise" = "course"
  ) => {
    const sub = subjects.find((s) => s.id === subjectId);
    const chap = sub?.chapters.find((c) => c.id === chapterId);
    const list =
      targetKind === "exercise" ? chap?.exercises ?? [] : chap?.files ?? [];
    const file = list.find((f) => f.id === fileId);
    if (sub && chap && file) {
      setTrashItems((prev) => [
        {
          id: `trash-file-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          kind: "file",
          targetKind,
          subjectId: sub.id,
          subjectName: sub.name,
          chapterId: chap.id,
          chapterTitle: chap.title,
          deletedAt: Date.now(),
          data: file,
        },
        ...prev,
      ]);
      setDropNotice(`« ${file.name} » déplacé dans la corbeille (30 j).`);
    }

    setSubjects((prev) =>
      prev.map((s) =>
        s.id === subjectId
          ? {
              ...s,
              chapters: s.chapters.map((ch) =>
                ch.id === chapterId
                  ? targetKind === "exercise"
                    ? {
                        ...ch,
                        exercises: (ch.exercises ?? []).filter(
                          (f) => f.id !== fileId
                        ),
                      }
                    : { ...ch, files: ch.files.filter((f) => f.id !== fileId) }
                  : ch
              ),
            }
          : s
      )
    );
  };

  const handleRestoreTrashItem = (item: SubjectsTrashItem) => {
    if (item.kind === "subject") {
      const subData = item.data as SubjectFolder;
      setSubjects((prev) => {
        if (prev.some((s) => s.id === subData.id)) return prev;
        return [...prev, subData];
      });
      setTrashItems((prev) => prev.filter((t) => t.id !== item.id));
      setDropNotice(`Matière « ${subData.name} » restaurée.`);
      return;
    }
    setSubjects((prev) => {
      const hasSub = prev.some((s) => s.id === item.subjectId);
      if (!hasSub) return prev;
      return prev.map((sub) => {
        if (sub.id !== item.subjectId) return sub;
        if (item.kind === "chapter") {
          const chapData = item.data as SubjectChapter;
          if (sub.chapters.some((c) => c.id === chapData.id)) {
            return sub;
          }
          return {
            ...sub,
            chapters: [
              ...sub.chapters,
              {
                ...chapData,
                exercises: chapData.exercises ?? [],
                updated: "Restauré",
              },
            ],
          };
        } else {
          const fileData = item.data as CourseFile;
          const isExercise = item.targetKind === "exercise";
          const targetChapId = item.chapterId;
          const hasChap = targetChapId
            ? sub.chapters.some((c) => c.id === targetChapId)
            : false;
          if (hasChap && targetChapId) {
            return {
              ...sub,
              chapters: sub.chapters.map((ch) =>
                ch.id === targetChapId
                  ? {
                      ...ch,
                      updated: "Restauré",
                      files: isExercise
                        ? ch.files
                        : [
                            fileData,
                            ...ch.files.filter((f) => f.id !== fileData.id),
                          ],
                      exercises: isExercise
                        ? [
                            fileData,
                            ...(ch.exercises ?? []).filter(
                              (f) => f.id !== fileData.id
                            ),
                          ]
                        : ch.exercises ?? [],
                    }
                  : ch
              ),
            };
          }
          const restoredChap: SubjectChapter = {
            id: targetChapId || `ch-restored-${Date.now()}`,
            number: sub.chapters.length + 1,
            title: item.chapterTitle || "Chapitre restauré",
            updated: "Restauré",
            files: isExercise ? [] : [fileData],
            exercises: isExercise ? [fileData] : [],
          };
          return { ...sub, chapters: [...sub.chapters, restoredChap] };
        }
      });
    });
    setTrashItems((prev) => prev.filter((t) => t.id !== item.id));
  };

  const handleRestoreManyTrashItems = (ids: string[]) => {
    const idSet = new Set(ids);
    const itemsToRestore = trashItems.filter((t) => idSet.has(t.id));
    if (itemsToRestore.length === 0) return;
    itemsToRestore.forEach((item) => handleRestoreTrashItem(item));
  };

  const handlePermanentDeleteManyTrashItems = (ids: string[]) => {
    const idSet = new Set(ids);
    for (const target of trashItems) {
      if (!idSet.has(target.id)) continue;
      if (target.kind === "file") {
        void deleteCourseBinary((target.data as CourseFile).id);
      } else if (target.kind === "subject") {
        const sub = target.data as SubjectFolder;
        for (const chap of sub.chapters ?? []) {
          for (const f of [...chap.files, ...(chap.exercises ?? [])]) {
            void deleteCourseBinary(f.id);
          }
        }
      } else {
        const chap = target.data as SubjectChapter;
        for (const f of [...chap.files, ...(chap.exercises ?? [])]) {
          void deleteCourseBinary(f.id);
        }
      }
    }
    setTrashItems((prev) => prev.filter((t) => !idSet.has(t.id)));
  };

  const handleSubmitNewSubject = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = formNewSubjectName.trim();
    if (!cleanName) return;

    if (addSubjectStep === 1) {
      setAddSubjectStep(2);
      return;
    }

    const resolvedGroup =
      customDomainDraft.trim() || formNewSubjectGroup || "Sciences";
    const chosenPalette = buildFolderPaletteFromHex(formNewSubjectColorHex);

    const newSubject: SubjectFolder = {
      id: `sub-${Date.now()}`,
      name: cleanName,
      group: resolvedGroup,
      description: "",
      palette: chosenPalette,
      isCustom: true,
      chapters: [
        {
          id: `ch-${Date.now()}-1`,
          number: 1,
          title: "Introduction et notions clés",
          updated: "À l'instant",
          files: [],
          exercises: [],
        },
      ],
    };

    setSubjects((prev) => [...prev, newSubject]);
    setFormNewSubjectName("");
    setCustomDomainDraft("");
    setShowMoreDomains(false);
    setAddSubjectStep(1);
    setAddSubjectOpen(false);
    navigateTo(newSubject.id, null);
    setPostCreatePrompt({ kind: "subject", name: cleanName });
  };

  const handleDeleteSubject = (subjectId: string) => {
    const sub = subjects.find((s) => s.id === subjectId);
    if (!sub) return;
    setTrashItems((prev) => [
      {
        id: `trash-sub-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        kind: "subject",
        subjectId: sub.id,
        subjectName: sub.name,
        deletedAt: Date.now(),
        data: sub,
      },
      ...prev,
    ]);
    setSubjects((prev) => prev.filter((s) => s.id !== subjectId));
    if (activeSubject?.id === subjectId) {
      navigateTo(null, null);
    }
    setDropNotice(`Matière « ${sub.name} » déplacée dans la corbeille (30 j).`);
  };

  const activeGlowColor = activeSubject?.palette.glow ?? themeHex;
  const formSelectedSubject =
    subjects.find((s) => s.id === formSubjectId) ?? subjects[0];

  const groupedSubjectSections = useMemo(() => {
    const map = new Map<string, SubjectFolder[]>();
    for (const sub of subjects) {
      const g = sub.group || "Autres";
      const existing = map.get(g);
      if (existing) existing.push(sub);
      else map.set(g, [sub]);
    }
    const preferredOrder = [
      "Sciences",
      "Lettres & Humanités",
      ...PRIMARY_SUBJECT_DOMAINS,
      ...EXTENDED_SUBJECT_DOMAINS,
    ];
    return Array.from(map.entries())
      .sort(([a], [b]) => {
        const ia = preferredOrder.indexOf(a);
        const ib = preferredOrder.indexOf(b);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return a.localeCompare(b, "fr");
      })
      .map(([title, items]) => ({ title, items }));
  }, [subjects]);

  const subjectRailTocItems = useMemo<RailTocItem[]>(() => {
    const items: RailTocItem[] = [];
    for (const section of groupedSubjectSections) {
      items.push({
        id: slugSubjectAnchor("sub-dom", section.title),
        label: section.title,
        depth: 0,
        color: themeHex,
        defaultExpanded: true,
      });
      for (const sub of section.items) {
        const subColor = isLight ? sub.palette.b2 : sub.palette.accent;
        items.push({
          id: slugSubjectAnchor("sub-card", sub.id),
          label: sub.name,
          depth: 1,
          color: subColor,
          defaultExpanded: false,
        });
        for (const ch of sub.chapters) {
          items.push({
            id: slugSubjectAnchor("sub-ch", `${sub.id}-${ch.id}`),
            label: `Ch. ${ch.number} · ${ch.title}`,
            depth: 2,
            color: subColor,
            onSelect: () => navigateTo(sub.id, ch.id),
          });
        }
      }
    }
    return items;
  }, [groupedSubjectSections, isLight, themeHex]);

  const showSubjectsRailToc =
    !trashOpen &&
    !searchResults &&
    !activeSubject &&
    viewMode === "grid" &&
    subjectRailTocItems.length > 0;

  // Determine Shelf toolbar title & path
  const toolbarTitle = trashOpen
    ? "Corbeille (30 jours)"
    : activeChapter
      ? `Chapitre ${activeChapter.number} · ${activeChapter.title}`
      : activeSubject
        ? activeSubject.name
        : "Matières et cours";

  // Animation key combining navigation level and display mode
  const contentAnimKey = trashOpen
    ? "trash-view"
    : searchResults
      ? `search-${viewMode}`
      : activeChapter
        ? `ch-${activeChapter.id}-${viewMode}`
        : activeSubject
          ? `sub-${activeSubject.id}-${viewMode}`
          : `root-${viewMode}`;

  const mutedTextCls = "text-[var(--foreground-muted)]";
  const faintTextCls = "text-[var(--foreground-faint)]";
  const glassControlStyle: React.CSSProperties = isLight
    ? {
        background: "var(--surface)",
        boxShadow:
          "inset 0 0 0 1px var(--border-subtle), 0 1px 2px rgba(18,20,26,0.04)",
      }
    : {
        background:
          "linear-gradient(180deg, rgba(255, 255, 255, 0.06), rgba(255, 255, 255, 0.02))",
        boxShadow:
          "inset 0 1px 0 rgba(255, 255, 255, 0.08), inset 0 0 0 1px rgba(255, 255, 255, 0.05)",
      };

  const primaryCtaCls = isLight
    ? "inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-[11px] bg-[#12141a] px-3.5 text-xs font-semibold text-white whitespace-nowrap transition-opacity hover:opacity-90"
    : "inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-[11px] bg-white px-3.5 text-xs font-semibold text-black whitespace-nowrap transition-colors hover:bg-white/90";

  return (
    <div className="relative flex h-full w-full flex-1 overflow-hidden bg-[var(--background)] text-[var(--foreground)]">
      {/* Theme-Harmonized Shelf Ambient Background Lighting (light mode only; dark mode stays pure black) */}
      {isLight && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <div
            className="absolute -top-64 -left-64 h-[520px] w-[760px] rounded-full transition-colors duration-500"
            style={{
              background: `radial-gradient(closest-side, rgba(${themeEdgeCss}, 0.1), transparent)`,
            }}
          />
          <div
            className="absolute -bottom-56 -left-48 h-[480px] w-[600px] rounded-full transition-colors duration-500"
            style={{
              background: `radial-gradient(closest-side, ${activeGlowColor}14, transparent)`,
            }}
          />
          <div
            className="absolute -top-44 -right-24 h-[360px] w-[620px] rounded-full transition-colors duration-500"
            style={{
              background: `radial-gradient(closest-side, rgba(${themeHotCss}, 0.08), transparent)`,
            }}
          />
        </div>
      )}

      {/* Shelf Main Panel */}
      <div
        className="relative z-10 flex min-w-0 flex-1 flex-col overflow-hidden"
        style={{
          background: isLight
            ? "linear-gradient(180deg, rgba(245, 245, 242, 0.92), rgba(245, 245, 242, 0.98) 40%)"
            : "#000000",
        }}
      >
        {/* Shelf Toolbar */}
        <header className="relative flex shrink-0 items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-3 sm:px-7">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-0 -bottom-px left-0 h-px"
            style={{
              background: `linear-gradient(90deg, transparent, rgba(${themeEdgeCss}, 0.35) 70%, transparent)`,
            }}
          />

          {/* Left: Back / Forward + Compact Single-Line Title & Path */}
          <div className="flex min-w-0 flex-1 items-center gap-3">
            {(hasNavigated || trashOpen || history.length > 1) && (
              <div
                className="flex h-9 shrink-0 overflow-hidden rounded-[11px]"
                style={glassControlStyle}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (trashOpen) {
                      setTrashOpen(false);
                    } else {
                      goBack();
                    }
                  }}
                  disabled={!trashOpen && !canGoBack}
                  aria-label="Précédent"
                  className="grid w-9 cursor-pointer place-items-center text-[var(--foreground)] transition-opacity hover:bg-[var(--surface-subtle)] disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={goForward}
                  disabled={trashOpen || !canGoForward}
                  aria-label="Suivant"
                  className="grid w-9 cursor-pointer place-items-center text-[var(--foreground)] transition-opacity hover:bg-[var(--surface-subtle)] disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>
            )}

            <div className="min-w-0 flex-1">
              <h1 className="truncate text-[16px] leading-tight font-semibold tracking-tight text-[var(--foreground)] sm:text-[17px]">
                {toolbarTitle}
              </h1>
              <nav
                aria-label="Fil d'Ariane"
                className={`mt-0.5 flex min-w-0 items-center gap-1 overflow-hidden whitespace-nowrap text-[11.5px] ${faintTextCls}`}
              >
                <button
                  type="button"
                  onClick={() => navigateTo(null, null)}
                  className="shrink-0 cursor-pointer transition-colors hover:text-[var(--foreground)]"
                >
                  Matières
                </button>
                {trashOpen ? (
                  <>
                    <span aria-hidden="true" className="shrink-0">
                      ›
                    </span>
                    <span className="truncate font-medium text-[var(--foreground)]">
                      Corbeille
                    </span>
                  </>
                ) : (
                  <>
                    {activeSubject && (
                      <>
                        <span aria-hidden="true" className="shrink-0">
                          ›
                        </span>
                        <button
                          type="button"
                          onClick={() => navigateTo(activeSubject.id, null)}
                          className={`max-w-[160px] shrink-0 truncate cursor-pointer transition-colors hover:text-[var(--foreground)] ${
                            !activeChapter
                              ? "font-medium text-[var(--foreground)]"
                              : ""
                          }`}
                        >
                          {activeSubject.name}
                        </button>
                      </>
                    )}
                    {activeChapter && (
                      <>
                        <span aria-hidden="true" className="shrink-0">
                          ›
                        </span>
                        <span className="truncate font-medium text-[var(--foreground)]">
                          Ch. {activeChapter.number}
                        </span>
                      </>
                    )}
                  </>
                )}
              </nav>
            </div>
          </div>

          {/* Right Toolbar Controls */}
          <div className="flex shrink-0 items-center gap-2">
            <input
              ref={standalonePdfInputRef}
              type="file"
              accept="image/*,application/pdf,.pdf,.md,.mdx,.txt,.csv,.json,.html,.doc,.docx,.xml"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  const isPdf =
                    file.type.toLowerCase().includes("pdf") ||
                    file.name.toLowerCase().endsWith(".pdf");
                  if (isPdf) {
                    const url = URL.createObjectURL(file);
                    setStandalonePdf({ name: file.name, src: url });
                  } else {
                    const ext = extractExtension(file.name);
                    const reader = new FileReader();
                    reader.onload = () => {
                      const dataUrl =
                        typeof reader.result === "string" ? reader.result : undefined;
                      setStandaloneDocument({
                        id: `file-read-${Date.now()}`,
                        title: file.name.replace(/\.[^.]+$/, "") || file.name,
                        fileName: file.name,
                        fileExtension: ext,
                        mimeType: file.type || "text/plain",
                        size: `${Math.max(1, Math.round(file.size / 1024))} Ko`,
                        content: "",
                        dataUrl,
                      });
                    };
                    reader.readAsDataURL(file);
                  }
                }
                e.target.value = "";
              }}
            />

            {!trashOpen && (
              <>
                <button
                  type="button"
                  onClick={() => setScanWorkspaceOpen(true)}
                  style={glassControlStyle}
                  className={`inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-[11px] px-3 text-xs font-medium transition-colors ${mutedTextCls} hover:text-[var(--foreground)]`}
                  title="Ouvrir Scanner & structurer un document"
                >
                  <ScanText className="size-3.5" style={{ color: themeHex }} />
                  <span className="hidden md:inline">Scanner & structurer</span>
                </button>

                <button
                  type="button"
                  onClick={() => standalonePdfInputRef.current?.click()}
                  style={glassControlStyle}
                  className={`group/exp inline-flex h-9 min-w-9 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-[11px] px-2.5 text-xs font-medium whitespace-nowrap transition-all duration-200 hover:px-3 ${mutedTextCls} hover:text-[var(--foreground)]`}
                  title="Ouvrir et lire un fichier depuis ton appareil"
                  aria-label="Lire un fichier"
                >
                  <FileText className="size-3.5 shrink-0" style={{ color: themeHex }} />
                  <span className="max-w-0 overflow-hidden opacity-0 transition-all duration-200 group-hover/exp:ml-1.5 group-hover/exp:max-w-[140px] group-hover/exp:opacity-100 group-focus-visible/exp:ml-1.5 group-focus-visible/exp:max-w-[140px] group-focus-visible/exp:opacity-100">
                    Lire un fichier
                  </span>
                </button>
              </>
            )}

            {/* Trash Bin Button */}
            <button
              type="button"
              onClick={() => setTrashOpen((prev) => !prev)}
              style={glassControlStyle}
              className={`group/exp inline-flex h-9 min-w-9 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-[11px] px-2.5 text-xs font-medium whitespace-nowrap transition-all duration-200 hover:px-3 ${
                trashOpen
                  ? "text-rose-500 ring-1 ring-rose-500/40"
                  : `${mutedTextCls} hover:text-[var(--foreground)]`
              }`}
              title="Corbeille (conservation 30 jours)"
              aria-label="Corbeille"
            >
              <Trash2 className="size-3.5 shrink-0" />
              <span className="max-w-0 overflow-hidden opacity-0 transition-all duration-200 group-hover/exp:ml-1.5 group-hover/exp:max-w-[120px] group-hover/exp:opacity-100 group-focus-visible/exp:ml-1.5 group-focus-visible/exp:max-w-[120px] group-focus-visible/exp:opacity-100">
                Corbeille
              </span>
              {trashItems.length > 0 && (
                <span className="ml-1 rounded-md bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-rose-500 tabular-nums">
                  {trashItems.length}
                </span>
              )}
            </button>

            {/* Top Search Bar */}
            {!trashOpen && (
              <div ref={searchWrapperRef}>
                <ExpandingSearch
                  items={shelfSearchItems}
                  value={searchQuery}
                  onValueChange={setSearchQuery}
                  onSelect={(item) => {
                    const parts = item.id.split("::");
                    const kind = parts[0];
                    const sub = subjects.find((s) => s.id === parts[1]);
                    if (!sub) return;
                    if (kind === "sub") {
                      navigateTo(sub.id, null);
                      return;
                    }
                    const ch = sub.chapters.find((c) => c.id === parts[2]);
                    if (!ch) return;
                    if (kind === "ch") {
                      navigateTo(sub.id, ch.id);
                      return;
                    }
                    const isEx = kind === "ex";
                    const fileList = isEx ? ch.exercises ?? [] : ch.files;
                    const file = fileList.find((f) => f.id === parts[3]);
                    navigateTo(sub.id, ch.id, isEx);
                    if (file) {
                      setPreviewCourse({
                        file,
                        subjectName: sub.name,
                        chapterLabel: `Chapitre ${ch.number} · ${ch.title}${isEx ? " · Exercices" : ""}`,
                        accent: sub.palette.accent,
                        isExercise: isEx,
                      });
                    }
                  }}
                  inputRef={searchInputRef}
                  placeholder="Rechercher un cours, chapitre…"
                  emptyText="Aucun cours ou chapitre trouvé"
                  shortcutHint="⌘K"
                  expandedWidth={340}
                  collapsedWidth={76}
                  anchor="end"
                  themeMode={themeMode}
                  accentRgb={themeEdgeCss}
                  ariaLabel="Rechercher un cours ou chapitre"
                />
              </div>
            )}

            {!trashOpen &&
              (!activeSubject ? (
                <ExpandOnHoverButton
                  type="button"
                  onClick={() => {
                    setAddSubjectStep(1);
                    setFormNewSubjectName("");
                    setFormNewSubjectGroup("Sciences");
                    setShowMoreDomains(false);
                    setCustomDomainDraft("");
                    setFormNewSubjectColorHex("#38bdf8");
                    setAddSubjectOpen(true);
                  }}
                  style={{
                    boxShadow: `0 6px 20px -6px rgba(${themeEdgeCss}, 0.45)`,
                  }}
                  icon={<Plus className="size-3.5" />}
                  label="Ajouter une matière"
                  className={`${primaryCtaCls} min-w-9 px-2.5 hover:px-3.5`}
                />
              ) : !activeChapter ? (
                <div className="flex items-center gap-2">
                  <ExpandOnHoverButton
                    type="button"
                    onClick={handleExportFolderBundle}
                    style={glassControlStyle}
                    icon={<Download className="size-3.5" />}
                    label="Exporter"
                    className="h-9 min-w-9 shrink-0 rounded-[11px] px-2.5 text-xs font-semibold text-[var(--foreground)] hover:px-3 hover:opacity-85"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setChapterModalTitle("");
                      setAddChapterOpen(true);
                    }}
                    style={{
                      boxShadow: `0 6px 20px -6px rgba(${themeEdgeCss}, 0.45)`,
                    }}
                    className={primaryCtaCls}
                  >
                    <FolderPlus className="size-3.5" />
                    <span>Nouveau chapitre</span>
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <ExpandOnHoverButton
                    type="button"
                    onClick={handleExportFolderBundle}
                    style={glassControlStyle}
                    icon={<Download className="size-3.5" />}
                    label="Exporter"
                    className="h-9 min-w-9 shrink-0 rounded-[11px] px-2.5 text-xs font-semibold text-[var(--foreground)] hover:px-3 hover:opacity-85"
                  />
                  {onGenerateFlashcardsFromChapter && (
                    <button
                      type="button"
                      onClick={() => {
                        const chapterSummary = [
                          ...activeChapter.files,
                          ...(activeChapter.exercises ?? []),
                        ]
                          .map((f) => `${f.name}: ${f.summary}`)
                          .join("\n\n");
                        onGenerateFlashcardsFromChapter({
                          subjectName: activeSubject.name,
                          chapterTitle: activeChapter.title,
                          sourceText:
                            chapterSummary ||
                            `Chapitre ${activeChapter.number} : ${activeChapter.title} (${activeSubject.name})`,
                        });
                      }}
                      style={glassControlStyle}
                      className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-[11px] px-3 text-xs font-semibold text-[var(--foreground)] whitespace-nowrap transition-opacity hover:opacity-85"
                    >
                      <Layers
                        className="size-3.5"
                        style={{ color: themeHex }}
                      />
                      <span>Générer flashcards</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleOpenAddCourseModal(chapterDropKind)}
                    style={{
                      boxShadow: `0 6px 20px -6px rgba(${themeEdgeCss}, 0.45)`,
                    }}
                    className={primaryCtaCls}
                  >
                    <Plus className="size-3.5" />
                    <span className="hidden sm:inline">Ajouter</span>
                  </button>
                </div>
              ))}

            {/* Shelf Segmented Grid / List Toggle */}
            {!trashOpen && (
              <div
                className="relative flex h-9 shrink-0 rounded-[11px] p-1"
                style={glassControlStyle}
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1 left-1 h-7 w-8 rounded-[7px] transition-transform duration-300 ease-out"
                  style={{
                    transform:
                      viewMode === "list" ? "translateX(32px)" : "translateX(0px)",
                    background: isLight
                      ? "rgba(18, 20, 26, 0.08)"
                      : "linear-gradient(180deg, rgba(255, 255, 255, 0.16), rgba(255, 255, 255, 0.07))",
                  }}
                />
                <button
                  type="button"
                  onClick={() => setViewMode("grid")}
                  aria-label="Affichage en grille"
                  className={`relative z-10 grid w-8 cursor-pointer place-items-center transition-colors ${
                    viewMode === "grid"
                      ? "text-[var(--foreground)]"
                      : faintTextCls
                  }`}
                >
                  <Grid className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  aria-label="Affichage en liste"
                  className={`relative z-10 grid w-8 cursor-pointer place-items-center transition-colors ${
                    viewMode === "list"
                      ? "text-[var(--foreground)]"
                      : faintTextCls
                  }`}
                >
                  <List className="size-3.5" />
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Notice banner */}
        {dropNotice && (
          <div className="mx-5 mt-3 flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-4 py-2 text-xs text-[var(--foreground)] shadow-sm sm:mx-8">
            <div className="flex items-center gap-2">
              <Sparkles className="size-3.5 shrink-0" style={{ color: themeHex }} />
              <span>{dropNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setDropNotice(null)}
              className="cursor-pointer rounded p-0.5 text-[var(--foreground-faint)] hover:text-[var(--foreground)]"
            >
              <X className="size-3.5" />
            </button>
          </div>
        )}

        {/* Main Content Canvas with Smooth View & Display-Mode Transitions + Translucent Right RailToc */}
        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          <div
            ref={subjectsScrollRef}
            className={`no-scrollbar flex-1 overflow-y-auto px-5 py-6 sm:px-8 ${
              showSubjectsRailToc ? "lg:pr-14" : ""
            }`}
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={contentAnimKey}
                initial={{ opacity: 0, y: 10, scale: 0.988 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.988 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="min-h-full"
            >
              {/* TRASH BIN VIEW (30-DAY AUTO-PURGE + VORTEX CLEAR + 4-COLUMN PREVIEW CARDS) */}
              {trashOpen ? (
                <TrashVortexWorkspace
                  items={trashItems}
                  isLight={isLight}
                  themeHex={themeHex}
                  onRestoreOne={handleRestoreTrashItem}
                  onRestoreMany={handleRestoreManyTrashItems}
                  onPermanentDeleteMany={handlePermanentDeleteManyTrashItems}
                  onBackToSubjects={() => setTrashOpen(false)}
                />
              ) : searchResults ? (
                /* Global Search Results View */
                <div className="space-y-8">
                  {searchResults.matchedChapters.length === 0 &&
                  searchResults.matchedFiles.length === 0 ? (
                    <div className="flex min-h-[260px] flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-strong)] p-8 text-center">
                      <Search className={`mb-3 size-8 ${faintTextCls}`} />
                      <p className="text-sm font-medium text-[var(--foreground)]">
                        Aucun chapitre ou cours trouvé pour « {searchQuery} »
                      </p>
                    </div>
                  ) : (
                    <>
                      {searchResults.matchedChapters.length > 0 && (
                        <section className="space-y-4">
                          <div className="flex items-center gap-3.5">
                            <b className="text-[15px] font-semibold text-[var(--foreground)]">
                              Chapitres correspondants
                            </b>
                            <span
                              className={`font-mono text-xs tabular-nums ${faintTextCls}`}
                            >
                              {searchResults.matchedChapters.length}
                            </span>
                            <hr className="h-px flex-1 border-0 bg-[var(--border-subtle)]" />
                          </div>
                          <div className="grid grid-cols-1 gap-x-10 gap-y-12 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
                            {searchResults.matchedChapters.map(
                              ({ subject, chapter }) => (
                                <button
                                  key={chapter.id}
                                  type="button"
                                  onClick={() =>
                                    navigateTo(subject.id, chapter.id)
                                  }
                                  className="group flex cursor-pointer flex-col items-center rounded-2xl p-3 text-center transition-colors hover:bg-[var(--surface-subtle)] focus-visible:outline-none"
                                >
                                  <ShelfFolderIcon
                                    palette={subject.palette}
                                    variant="chapter"
                                    badgeText={`CH. ${String(chapter.number).padStart(2, "0")}`}
                                  />
                                  <div className="mt-4 w-full truncate px-1 text-[14px] font-medium text-[var(--foreground)]">
                                    {chapter.title}
                                  </div>
                                  <div
                                    className="mt-0.5 text-xs tabular-nums"
                                    style={{
                                      color: isLight
                                        ? subject.palette.b2
                                        : subject.palette.accent,
                                    }}
                                  >
                                    {subject.name} · {chapter.files.length} cours
                                  </div>
                                </button>
                              )
                            )}
                          </div>
                        </section>
                      )}

                      {searchResults.matchedFiles.length > 0 && (
                        <section className="space-y-4">
                          <div className="flex items-center gap-3.5">
                            <b className="text-[15px] font-semibold text-[var(--foreground)]">
                              Cours et exercices
                            </b>
                            <span
                              className={`font-mono text-xs tabular-nums ${faintTextCls}`}
                            >
                              {searchResults.matchedFiles.length}
                            </span>
                            <hr className="h-px flex-1 border-0 bg-[var(--border-subtle)]" />
                          </div>
                          <div className="space-y-1">
                            {searchResults.matchedFiles.map(
                              ({ subject, chapter, file, kind }) => (
                                <div
                                  key={`${kind}-${file.id}`}
                                  onClick={() =>
                                    setPreviewCourse({
                                      file,
                                      subjectName: subject.name,
                                      chapterLabel: `Chapitre ${chapter.number} · ${chapter.title}${kind === "exercise" ? " · Exercices" : ""}`,
                                      accent: subject.palette.accent,
                                      isExercise: kind === "exercise",
                                    })
                                  }
                                  className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-transparent px-3 py-3 transition-colors hover:border-[var(--border-subtle)] hover:bg-[var(--surface-subtle)]"
                                >
                                  <div className="flex min-w-0 items-center gap-3.5">
                                    <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--surface-subtle)] text-[var(--foreground)]">
                                      <FileText className="size-4" />
                                    </div>
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-2">
                                        <span className="truncate text-sm font-medium text-[var(--foreground)]">
                                          {file.name}
                                        </span>
                                        {kind === "exercise" && (
                                          <span className="rounded bg-[var(--surface-subtle)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--foreground-muted)]">
                                            Exercice
                                          </span>
                                        )}
                                      </div>
                                      <div className={`truncate text-xs ${mutedTextCls}`}>
                                        {subject.name} · Chapitre {chapter.number} ·{" "}
                                        {file.size}
                                      </div>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      navigateTo(
                                        subject.id,
                                        chapter.id,
                                        kind === "exercise"
                                      );
                                    }}
                                    className="shrink-0 cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--foreground)] hover:opacity-85"
                                  >
                                    {kind === "exercise"
                                      ? "Ouvrir Exercices"
                                      : "Ouvrir le chapitre"}
                                  </button>
                                </div>
                              )
                            )}
                          </div>
                        </section>
                      )}
                    </>
                  )}
                </div>
              ) : !activeSubject && subjects.length === 0 ? (
                <SubjectStarter
                  buttonBg={themeHex}
                  buttonText="#0b0d12"
                  onCreate={(picked) =>
                    setSubjects(
                      picked.map((subject, i) => ({
                        id: `sub-${Date.now()}-${i}`,
                        name: subject.name,
                        group: subject.group,
                        description: "",
                        palette: buildFolderPaletteFromHex(subject.hex),
                        isCustom: true,
                        chapters: [],
                      }))
                    )
                  }
                />
              ) : !activeSubject ? (
                /* LEVEL 1: ALL SUBJECT FOLDERS GROUPED BY DOMAIN */
                viewMode === "grid" ? (
                  <div className="space-y-12">
                    {groupedSubjectSections.length > 1 && (
                      <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1 lg:hidden">
                        {groupedSubjectSections.map((section) => (
                          <button
                            key={section.title}
                            type="button"
                            onClick={() => {
                              const el = document.getElementById(
                                slugSubjectAnchor("sub-dom", section.title)
                              );
                              el?.scrollIntoView({
                                behavior: "smooth",
                                block: "start",
                              });
                            }}
                            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)] whitespace-nowrap transition-colors hover:border-[var(--border-strong)]"
                          >
                            <span
                              className="size-2 rounded-full"
                              style={{ backgroundColor: themeHex }}
                            />
                            <span>{section.title}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {groupedSubjectSections.map((section) => (
                      <section
                        key={section.title}
                        id={slugSubjectAnchor("sub-dom", section.title)}
                        className="scroll-mt-4 space-y-6"
                      >
                        <div className="flex items-center gap-3.5">
                          <b className="text-[15px] font-semibold text-[var(--foreground)]">
                            {section.title}
                          </b>
                          <span
                            className={`font-mono text-xs tabular-nums ${faintTextCls}`}
                          >
                            {section.items.length} matière
                            {section.items.length > 1 ? "s" : ""}
                          </span>
                          <hr className="h-px flex-1 border-0 bg-[var(--border-subtle)]" />
                        </div>

                        <div className="grid grid-cols-1 gap-x-10 gap-y-12 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
                          {section.items.map((sub) => {
                            return (
                              <div
                                key={sub.id}
                                id={slugSubjectAnchor("sub-card", sub.id)}
                                className="group relative flex scroll-mt-4 flex-col items-center"
                              >
                                <button
                                  type="button"
                                  onClick={() => navigateTo(sub.id, null)}
                                  className="flex h-full w-full min-w-0 cursor-pointer flex-col items-center justify-start rounded-2xl p-3 text-center transition-colors hover:bg-[var(--surface-subtle)] focus-visible:outline-none"
                                >
                                  <ShelfFolderIcon
                                    palette={sub.palette}
                                    variant="subject"
                                  />
                                  <div className="mt-4 min-h-[1.5em] w-full truncate px-1 text-[15px] font-medium text-[var(--foreground)]">
                                    {sub.name}
                                  </div>
                                </button>
                                {sub.isCustom && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteSubject(sub.id)}
                                    aria-label={`Supprimer ${sub.name}`}
                                    className="absolute top-2 right-2 cursor-pointer rounded-full bg-black/75 p-1.5 text-white/80 opacity-0 backdrop-blur-sm transition-opacity hover:bg-rose-500/90 hover:text-white group-hover:opacity-100"
                                  >
                                    <Trash2 className="size-3.5" />
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    ))}
                  </div>
                ) : (
                  /* LEVEL 1 LIST VIEW */
                  <div>
                    <div
                      className={`grid grid-cols-12 border-b border-[var(--border-subtle)] px-3 pb-2.5 text-xs font-medium ${faintTextCls}`}
                    >
                      <span className="col-span-6">Matière</span>
                      <span className="col-span-2">Chapitres</span>
                      <span className="col-span-2">Cours</span>
                      <span className="col-span-2">Domaine</span>
                    </div>
                    <div className="divide-y divide-[var(--border-subtle)]">
                      {subjects.map((sub) => {
                        const fileCount = sub.chapters.reduce(
                          (acc, c) => acc + c.files.length,
                          0
                        );
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => navigateTo(sub.id, null)}
                            className="group grid w-full cursor-pointer grid-cols-12 items-center rounded-xl px-3 py-3 text-left transition-colors hover:bg-[var(--surface-subtle)]"
                          >
                            <div className="col-span-6 flex min-w-0 items-center gap-3.5">
                              <ShelfFolderIcon palette={sub.palette} size="sm" />
                              <span className="truncate text-[15px] font-medium text-[var(--foreground)]">
                                {sub.name}
                              </span>
                            </div>
                            <span
                              className="col-span-2 text-[13px] tabular-nums"
                              style={{
                                color: isLight
                                  ? sub.palette.b2
                                  : sub.palette.accent,
                              }}
                            >
                              {sub.chapters.length} chapitres
                            </span>
                            <span
                              className={`col-span-2 text-[13px] tabular-nums ${mutedTextCls}`}
                            >
                              {fileCount} cours
                            </span>
                            <span
                              className={`col-span-2 truncate text-[13px] ${faintTextCls}`}
                            >
                              {sub.group}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )
              ) : !activeChapter ? (
                /* LEVEL 2: CHAPTER FOLDERS INSIDE SELECTED SUBJECT (with Direct Drag-and-Drop + Rename + Trash) */
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center gap-3.5">
                    <b className="text-[15px] font-semibold text-[var(--foreground)]">
                      Chapitres · {activeSubject.name}
                    </b>
                    <hr className="h-px flex-1 border-0 bg-[var(--border-subtle)]" />
                    <button
                      type="button"
                      onClick={() =>
                        setChapterSortMode((prev) =>
                          prev === "asc" ? "desc" : prev === "desc" ? "date" : "asc"
                        )
                      }
                      title="Trier les chapitres"
                      className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 text-[11px] font-semibold whitespace-nowrap text-[var(--foreground)] transition-colors hover:bg-[var(--surface-elevated)]"
                    >
                      <ArrowUpDown className="size-3" />
                      <span>
                        {chapterSortMode === "asc"
                          ? "1 → N"
                          : chapterSortMode === "desc"
                            ? "N → 1"
                            : "Date"}
                      </span>
                    </button>
                  </div>

                  {activeSubject.chapters.length === 0 ? (
                    <div className="flex min-h-[240px] flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-strong)] p-8 text-center">
                      <p className="text-sm font-medium text-[var(--foreground)]">
                        Aucun chapitre dans {activeSubject.name}
                      </p>
                      <button
                        type="button"
                        onClick={() => setAddChapterOpen(true)}
                        className={`mt-3 ${primaryCtaCls}`}
                      >
                        Créer le premier chapitre
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenAddCourseModal("course")}
                        className="mt-3 cursor-pointer text-xs font-medium text-[var(--foreground-muted)] underline underline-offset-4 hover:text-[var(--foreground)]"
                      >
                        Ajouter un cours tout de suite
                      </button>
                    </div>
                  ) : viewMode === "grid" ? (
                    <div className="grid grid-cols-1 gap-x-10 gap-y-12 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
                      {[...activeSubject.chapters]
                        .sort((a, b) => {
                          if (Boolean(a.pinned) !== Boolean(b.pinned)) {
                            return a.pinned ? -1 : 1;
                          }
                          if (chapterSortMode === "desc") return b.number - a.number;
                          if (chapterSortMode === "date") {
                            return (b.createdAt ?? b.number) - (a.createdAt ?? a.number);
                          }
                          return a.number - b.number;
                        })
                        .map((ch) => {
                        const isDropTarget = dragOverChapterId === ch.id;
                        const isRenaming = renamingChapterId === ch.id;
                        return (
                          <div
                            key={ch.id}
                            onDragOver={(e) => {
                              e.preventDefault();
                              setDragOverChapterId(ch.id);
                            }}
                            onDragLeave={() => {
                              setDragOverChapterId((prev) =>
                                prev === ch.id ? null : prev
                              );
                            }}
                            onDrop={(e) => {
                              e.preventDefault();
                              setDragOverChapterId(null);
                              if (e.dataTransfer.files?.length > 0) {
                                handleDirectDropFilesToChapter(
                                  activeSubject.id,
                                  ch.id,
                                  e.dataTransfer.files
                                );
                              }
                            }}
                            className={`group relative flex flex-col items-center rounded-2xl p-3 text-center transition-all ${
                              isDropTarget
                                ? "border-2 border-dashed bg-[var(--surface-subtle)] scale-[1.02]"
                                : "hover:bg-[var(--surface-subtle)]"
                            }`}
                            style={
                              isDropTarget
                                ? { borderColor: activeSubject.palette.f2 }
                                : undefined
                            }
                          >
                            {/* Quick Chapter Actions (Pin + Rename + Trash) */}
                            <div
                              className={`absolute top-2 right-2 z-20 flex items-center gap-1 transition-opacity ${
                                ch.pinned ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleTogglePinChapter(activeSubject.id, ch.id);
                                }}
                                aria-label={ch.pinned ? `Désépingler ${ch.title}` : `Épingler ${ch.title}`}
                                title={ch.pinned ? "Désépingler" : "Épingler"}
                                style={ch.pinned ? { color: themeHex } : undefined}
                                className="cursor-pointer rounded-full bg-[var(--surface)]/90 p-1.5 text-[var(--foreground-muted)] shadow-sm ring-1 ring-[var(--border-subtle)] hover:text-[var(--foreground)]"
                              >
                                <Pin className={`size-3 ${ch.pinned ? "fill-current" : ""}`} />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setRenamingChapterId(ch.id);
                                  setRenameChapterValue(ch.title);
                                }}
                                aria-label={`Renommer ${ch.title}`}
                                className="cursor-pointer rounded-full bg-[var(--surface)]/90 p-1.5 text-[var(--foreground-muted)] shadow-sm ring-1 ring-[var(--border-subtle)] hover:text-[var(--foreground)]"
                              >
                                <Pencil className="size-3" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleMoveChapterToTrash(
                                    activeSubject.id,
                                    ch.id
                                  );
                                }}
                                aria-label={`Mettre ${ch.title} à la corbeille`}
                                className="cursor-pointer rounded-full bg-[var(--surface)]/90 p-1.5 text-[var(--foreground-muted)] shadow-sm ring-1 ring-[var(--border-subtle)] hover:bg-rose-500 hover:text-white"
                              >
                                <Trash2 className="size-3" />
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => navigateTo(activeSubject.id, ch.id)}
                              className="flex w-full cursor-pointer flex-col items-center focus-visible:outline-none"
                            >
                              <ShelfFolderIcon
                                palette={activeSubject.palette}
                                variant="chapter"
                                badgeText={`CH. ${String(ch.number).padStart(2, "0")}`}
                              />
                            </button>

                            {isRenaming ? (
                              <form
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  handleRenameChapter(
                                    activeSubject.id,
                                    ch.id,
                                    renameChapterValue
                                  );
                                }}
                                className="mt-3 flex w-full items-center gap-1"
                              >
                                <input
                                  autoFocus
                                  value={renameChapterValue}
                                  onChange={(e) =>
                                    setRenameChapterValue(e.target.value)
                                  }
                                  onBlur={() =>
                                    handleRenameChapter(
                                      activeSubject.id,
                                      ch.id,
                                      renameChapterValue
                                    )
                                  }
                                  className="min-w-0 flex-1 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--foreground)] focus:outline-none"
                                />
                                <button
                                  type="submit"
                                  className="cursor-pointer rounded-lg bg-[var(--foreground)] p-1 text-[var(--background)]"
                                >
                                  <Check className="size-3" />
                                </button>
                              </form>
                            ) : (
                              <button
                                type="button"
                                onClick={() => navigateTo(activeSubject.id, ch.id)}
                                className="mt-4 w-full min-w-0 cursor-pointer px-1 text-[14px] leading-snug font-medium text-[var(--foreground)]"
                              >
                                <MarqueeText align="center" text={ch.title} />
                              </button>
                            )}

                            <div
                              className="mt-1 text-[13px] tabular-nums"
                              style={{
                                color: isLight
                                  ? activeSubject.palette.b2
                                  : activeSubject.palette.accent,
                              }}
                            >
                              {isDropTarget
                                ? "Déposer ici pour indexer"
                                : `${ch.files.length} cours · ${(ch.exercises ?? []).length} exo${(ch.exercises ?? []).length > 1 ? "s" : ""}`}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div>
                      <div
                        className={`grid grid-cols-12 border-b border-[var(--border-subtle)] px-3 pb-2.5 text-xs font-medium ${faintTextCls}`}
                      >
                        <span className="col-span-5">Chapitre</span>
                        <span className="col-span-2">Contenu</span>
                        <span className="col-span-2">Modifié</span>
                        <span className="col-span-3 text-right">Actions</span>
                      </div>
                      <div className="divide-y divide-[var(--border-subtle)]">
                        {[...activeSubject.chapters]
                          .sort((a, b) => {
                            if (Boolean(a.pinned) !== Boolean(b.pinned)) {
                              return a.pinned ? -1 : 1;
                            }
                            if (chapterSortMode === "desc") return b.number - a.number;
                            if (chapterSortMode === "date") {
                              return (b.createdAt ?? b.number) - (a.createdAt ?? a.number);
                            }
                            return a.number - b.number;
                          })
                          .map((ch) => {
                          const isDropTarget = dragOverChapterId === ch.id;
                          return (
                            <div
                              key={ch.id}
                              onDragOver={(e) => {
                                e.preventDefault();
                                setDragOverChapterId(ch.id);
                              }}
                              onDragLeave={() => {
                                setDragOverChapterId((prev) =>
                                  prev === ch.id ? null : prev
                                );
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                setDragOverChapterId(null);
                                if (e.dataTransfer.files?.length > 0) {
                                  handleDirectDropFilesToChapter(
                                    activeSubject.id,
                                    ch.id,
                                    e.dataTransfer.files
                                  );
                                }
                              }}
                              onClick={() => navigateTo(activeSubject.id, ch.id)}
                              className={`group grid w-full cursor-pointer grid-cols-12 items-center rounded-xl px-3 py-3 text-left transition-colors ${
                                isDropTarget
                                  ? "bg-[var(--surface-subtle)] ring-1 ring-dashed"
                                  : "hover:bg-[var(--surface-subtle)]"
                              }`}
                            >
                              <div className="col-span-5 flex min-w-0 items-center gap-3.5">
                                <ShelfFolderIcon
                                  palette={activeSubject.palette}
                                  size="sm"
                                />
                                <MarqueeText
                                  text={`Chapitre ${ch.number} · ${ch.title}`}
                                  className="text-[15px] font-medium text-[var(--foreground)]"
                                />
                              </div>
                              <span
                                className="col-span-2 text-[13px] tabular-nums"
                                style={{
                                  color: isLight
                                    ? activeSubject.palette.b2
                                    : activeSubject.palette.accent,
                                }}
                              >
                                {ch.files.length} cours ·{" "}
                                {(ch.exercises ?? []).length} exos
                              </span>
                              <span className={`col-span-2 text-[13px] ${mutedTextCls}`}>
                                {ch.updated}
                              </span>
                              <div className="col-span-3 flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleMoveChapterToTrash(
                                      activeSubject.id,
                                      ch.id
                                    );
                                  }}
                                  aria-label={`Supprimer ${ch.title}`}
                                  className="cursor-pointer rounded-lg p-1.5 text-[var(--foreground-faint)] hover:bg-rose-500/15 hover:text-rose-500"
                                >
                                  <Trash2 className="size-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                /* LEVEL 3 / LEVEL 4: CHAPTER COURSES + EXERCISES FOLDER INSIDE CHAPTER */
                (() => {
                  const chapterCourses = activeChapter.files;
                  const chapterExercises = activeChapter.exercises ?? [];

                  const renderChapterDocGrid = (
                    docs: CourseFile[],
                    docKind: "course" | "exercise"
                  ) => (
                    <div className="grid grid-cols-2 items-stretch gap-x-8 gap-y-10 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-4">
                      {docs.map((file, docIdx) => {
                        const isImage =
                          file.dataUrl && file.mimeType?.startsWith("image/");
                        const extLabel =
                          file.fileExtension ||
                          (file.fileName
                            ? extractExtension(file.fileName)
                            : docKind === "exercise"
                              ? "EXO"
                              : "COURS");
                        const chapterCtxLabel = `Chapitre ${activeChapter.number} · ${activeChapter.title}${docKind === "exercise" ? " · Exercices" : ""}`;
                        return (
                          <div
                            key={file.id}
                            draggable
                            onDragStart={(e) => {
                              setDraggingDocId(file.id);
                              e.dataTransfer.effectAllowed = "move";
                              e.dataTransfer.setData("text/plain", file.id);
                            }}
                            onDragEnd={() => setDraggingDocId(null)}
                            onDragOver={(e) => {
                              if (draggingDocId && draggingDocId !== file.id) {
                                e.preventDefault();
                                e.stopPropagation();
                              }
                            }}
                            onDrop={(e) => {
                              if (draggingDocId && draggingDocId !== file.id) {
                                e.preventDefault();
                                e.stopPropagation();
                                handleSwapDocsInChapter(
                                  activeSubject.id,
                                  activeChapter.id,
                                  docKind,
                                  draggingDocId,
                                  file.id
                                );
                                setDraggingDocId(null);
                              }
                            }}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              setCourseContextMenu({
                                x: Math.min(e.clientX, window.innerWidth - 230),
                                y: Math.min(e.clientY, window.innerHeight - 120),
                                file,
                                docKind,
                                subjectId: activeSubject.id,
                                subjectName: activeSubject.name,
                                chapterLabel: chapterCtxLabel,
                                accent: activeSubject.palette.accent,
                              });
                            }}
                            className={`group relative flex h-full min-w-0 flex-col items-center text-center transition-opacity ${
                              draggingDocId === file.id ? "opacity-45" : ""
                            }`}
                          >
                            {docs.length > 1 && (
                              <div className="pointer-events-auto absolute -top-2 left-1/2 z-20 flex -translate-x-1/2 items-center gap-0.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface)]/95 px-1 py-0.5 opacity-0 shadow-sm backdrop-blur-sm transition-opacity group-hover:opacity-100">
                                <button
                                  type="button"
                                  disabled={docIdx === 0}
                                  title="Déplacer avant"
                                  aria-label="Déplacer avant"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (docIdx > 0) {
                                      handleSwapDocsInChapter(
                                        activeSubject.id,
                                        activeChapter.id,
                                        docKind,
                                        file.id,
                                        docs[docIdx - 1].id
                                      );
                                    }
                                  }}
                                  className="cursor-pointer rounded-full p-0.5 text-[var(--foreground-muted)] hover:bg-[var(--surface-elevated)] hover:text-[var(--foreground)] disabled:opacity-30"
                                >
                                  <ArrowLeft className="size-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={docIdx === docs.length - 1}
                                  title="Déplacer après"
                                  aria-label="Déplacer après"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (docIdx < docs.length - 1) {
                                      handleSwapDocsInChapter(
                                        activeSubject.id,
                                        activeChapter.id,
                                        docKind,
                                        file.id,
                                        docs[docIdx + 1].id
                                      );
                                    }
                                  }}
                                  className="cursor-pointer rounded-full p-0.5 text-[var(--foreground-muted)] hover:bg-[var(--surface-elevated)] hover:text-[var(--foreground)] disabled:opacity-30"
                                >
                                  <ArrowRight className="size-3" />
                                </button>
                              </div>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewCourse({
                                  file,
                                  subjectName: activeSubject.name,
                                  chapterLabel: chapterCtxLabel,
                                  accent: activeSubject.palette.accent,
                                  isExercise: docKind === "exercise",
                                })
                              }
                              className="relative flex size-[128px] cursor-pointer flex-col overflow-hidden rounded-[16px] p-1.5 transition-transform duration-300 ease-out group-hover:-translate-y-1.5 group-hover:scale-[1.03]"
                              style={{
                                background:
                                  "linear-gradient(180deg, #fdfdfd, #e9ecea)",
                                boxShadow: isLight
                                  ? "0 12px 24px -8px rgba(18, 20, 26, 0.16), inset 0 1px 0 #ffffff, 0 0 0 1px rgba(18,20,26,0.06)"
                                  : "0 14px 28px -8px rgba(0, 0, 0, 0.65), inset 0 1px 0 #ffffff",
                              }}
                            >
                              {isImage ? (
                                <img
                                  src={file.dataUrl}
                                  alt={file.name}
                                  className="h-full w-full rounded-[11px] object-cover"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center rounded-[11px] bg-[#f4f6fb]">
                                  <FileCard
                                    formatFile={inferFormatFileFromName(
                                      file.fileName || file.name,
                                      file.mimeType
                                    )}
                                    className="scale-[1.2]"
                                  />
                                </div>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                handleDownloadCourse(
                                  file,
                                  activeSubject.name,
                                  chapterCtxLabel
                                )
                              }
                              aria-label={`Télécharger ${file.name}`}
                              className="absolute top-1 left-4 cursor-pointer rounded-full bg-black/75 p-1.5 text-white/85 opacity-0 backdrop-blur-sm transition-opacity hover:bg-black hover:text-white group-hover:opacity-100"
                            >
                              <Download className="size-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                setPendingFileDelete({
                                  fileName: file.name,
                                  onConfirm: () =>
                                    handleDeleteCourse(
                                      activeSubject.id,
                                      activeChapter.id,
                                      file.id,
                                      docKind
                                    ),
                                })
                              }
                              aria-label={`Mettre ${file.name} à la corbeille`}
                              className="absolute top-1 right-4 cursor-pointer rounded-full bg-black/75 p-1.5 text-white/80 opacity-0 backdrop-blur-sm transition-opacity hover:bg-rose-500 hover:text-white group-hover:opacity-100"
                            >
                              <Trash2 className="size-3.5" />
                            </button>

                            <div className="mt-3.5 w-full min-w-0 px-1 text-[14px] leading-snug font-medium text-[var(--foreground)]">
                              <MarqueeText align="center" text={file.name} />
                            </div>
                            <div
                              className={`mt-auto pt-0.5 text-[12px] tabular-nums ${faintTextCls}`}
                            >
                              {extLabel} · {file.size}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );

                  const renderChapterDocList = (
                    docs: CourseFile[],
                    docKind: "course" | "exercise"
                  ) => (
                    <div>
                      <div
                        className={`grid grid-cols-12 border-b border-[var(--border-subtle)] px-3 pb-2 text-xs font-medium ${faintTextCls}`}
                      >
                        <span className="col-span-5">Nom</span>
                        <span className="col-span-2">Taille</span>
                        <span className="col-span-2">Modifié</span>
                        <span className="col-span-3 text-right">Actions</span>
                      </div>
                      <div className="divide-y divide-[var(--border-subtle)]">
                        {docs.map((file) => {
                          const chapterCtxLabel = `Chapitre ${activeChapter.number} · ${activeChapter.title}${docKind === "exercise" ? " · Exercices" : ""}`;
                          return (
                            <div
                              key={file.id}
                              onContextMenu={(e) => {
                                e.preventDefault();
                                setCourseContextMenu({
                                  x: Math.min(e.clientX, window.innerWidth - 230),
                                  y: Math.min(e.clientY, window.innerHeight - 120),
                                  file,
                                  docKind,
                                  subjectId: activeSubject.id,
                                  subjectName: activeSubject.name,
                                  chapterLabel: chapterCtxLabel,
                                  accent: activeSubject.palette.accent,
                                });
                              }}
                              onClick={() =>
                                setPreviewCourse({
                                  file,
                                  subjectName: activeSubject.name,
                                  chapterLabel: chapterCtxLabel,
                                  accent: activeSubject.palette.accent,
                                  isExercise: docKind === "exercise",
                                })
                              }
                              className="group grid cursor-pointer grid-cols-12 items-center rounded-xl px-3 py-3 transition-colors hover:bg-[var(--surface-subtle)]"
                            >
                              <div className="col-span-5 flex min-w-0 items-center gap-3">
                                <div className="relative flex size-9 shrink-0 items-center justify-center overflow-visible">
                                  <FileCard
                                    formatFile={inferFormatFileFromName(
                                      file.fileName || file.name,
                                      file.mimeType
                                    )}
                                    className="origin-center scale-[0.48]"
                                  />
                                </div>
                                <MarqueeText
                                  text={file.name}
                                  className="text-sm font-medium text-[var(--foreground)]"
                                />
                              </div>
                              <span
                                className={`col-span-2 text-xs tabular-nums ${mutedTextCls}`}
                              >
                                {file.size}
                              </span>
                              <span className={`col-span-2 text-xs ${faintTextCls}`}>
                                {file.updated}
                              </span>
                              <div className="col-span-3 flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setPreviewCourse({
                                      file,
                                      subjectName: activeSubject.name,
                                      chapterLabel: chapterCtxLabel,
                                      accent: activeSubject.palette.accent,
                                      isExercise: docKind === "exercise",
                                    });
                                  }}
                                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--foreground)] hover:opacity-85"
                                >
                                  <Eye className="size-3" />
                                  <span>Ouvrir</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDownloadCourse(
                                      file,
                                      activeSubject.name,
                                      chapterCtxLabel
                                    );
                                  }}
                                  aria-label={`Télécharger ${file.name}`}
                                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--foreground)] hover:opacity-85"
                                >
                                  <Download className="size-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setPendingFileDelete({
                                      fileName: file.name,
                                      onConfirm: () =>
                                        handleDeleteCourse(
                                          activeSubject.id,
                                          activeChapter.id,
                                          file.id,
                                          docKind
                                        ),
                                    });
                                  }}
                                  aria-label={`Mettre ${file.name} à la corbeille`}
                                  className={`cursor-pointer rounded-lg p-1.5 ${faintTextCls} hover:bg-rose-500/15 hover:text-rose-500`}
                                >
                                  <Trash2 className="size-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );

                  return (
                    <div
                      className="space-y-8"
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsChapterCanvasDragOver(true);
                      }}
                      onDragLeave={() => setIsChapterCanvasDragOver(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsChapterCanvasDragOver(false);
                        if (e.dataTransfer.files?.length > 0) {
                          handleDirectDropFilesToChapter(
                            activeSubject.id,
                            activeChapter.id,
                            e.dataTransfer.files,
                            chapterDropKind
                          );
                        }
                      }}
                    >
                      {/* Single Unified Dropzone */}
                      <input
                        ref={chapterDirectDropPickerRef}
                        type="file"
                        multiple
                        className="hidden"
                        onChange={(e) => {
                          if (e.target.files?.length) {
                            handleDirectDropFilesToChapter(
                              activeSubject.id,
                              activeChapter.id,
                              e.target.files,
                              chapterDropKind
                            );
                          }
                          e.target.value = "";
                        }}
                      />
                      {/* Cours Section (First) */}
                      <section className="space-y-4">
                        <div className="flex items-center gap-3">
                          <span className="text-[13px] font-semibold text-[var(--foreground)]">
                            Cours
                          </span>
                          <span className={`font-mono text-xs tabular-nums ${faintTextCls}`}>
                            {chapterCourses.length}
                          </span>
                          <hr className="h-px flex-1 border-0 bg-[var(--border-subtle)]" />
                          <button
                            type="button"
                            onClick={() => handleOpenAddCourseModal("course")}
                            className="inline-flex shrink-0 cursor-pointer items-center gap-1 text-xs font-medium text-[var(--foreground)] underline underline-offset-2 transition-opacity hover:opacity-80"
                          >
                            <span>Ajouter un cours</span>
                          </button>
                        </div>

                        {chapterCourses.length === 0 ? (
                          <div className="flex items-center justify-between rounded-xl border border-dashed border-[var(--border-subtle)] px-4 py-4 text-xs">
                            <span className={mutedTextCls}>
                              Aucun cours indexé dans ce chapitre pour le moment.
                            </span>
                            <button
                              type="button"
                              onClick={() => handleOpenAddCourseModal("course")}
                              className="cursor-pointer font-medium text-[var(--foreground)] underline underline-offset-2"
                            >
                              Ajouter un cours
                            </button>
                          </div>
                        ) : viewMode === "grid" ? (
                          renderChapterDocGrid(chapterCourses, "course")
                        ) : (
                          renderChapterDocList(chapterCourses, "course")
                        )}
                      </section>

                      {/* Subtle Exercices Section Below Cours */}
                      <section
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setIsExercisesDragOver(true);
                        }}
                        onDragLeave={(e) => {
                          e.stopPropagation();
                          setIsExercisesDragOver(false);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setIsExercisesDragOver(false);
                          if (e.dataTransfer.files?.length > 0) {
                            handleDirectDropFilesToChapter(
                              activeSubject.id,
                              activeChapter.id,
                              e.dataTransfer.files,
                              "exercise"
                            );
                          }
                        }}
                        className={`space-y-4 rounded-2xl transition-colors ${
                          isExercisesDragOver
                            ? "bg-[var(--surface-subtle)]/70 p-2 -m-2"
                            : ""
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-3 pt-2">
                          <span className="text-[13px] font-semibold text-[var(--foreground)]">
                            Exercices
                          </span>
                          <span className={`font-mono text-xs tabular-nums ${faintTextCls}`}>
                            {chapterExercises.length}
                          </span>
                          <hr className="h-px min-w-[40px] flex-1 border-0 bg-[var(--border-subtle)]" />
                          <span className={`hidden text-[11px] sm:inline ${faintTextCls}`}>
                            Minuteur et correction disponibles dans le lecteur
                          </span>
                          <button
                            type="button"
                            onClick={() => handleOpenAddCourseModal("exercise")}
                            className={`inline-flex shrink-0 cursor-pointer items-center gap-1 text-xs font-medium ${mutedTextCls} transition-colors hover:text-[var(--foreground)]`}
                          >
                            <Plus className="size-3.5" />
                            <span>Ajouter</span>
                          </button>
                        </div>

                        {chapterExercises.length === 0 ? (
                          <div className="flex items-center justify-between rounded-xl border border-dashed border-[var(--border-subtle)] px-4 py-4 text-xs">
                            <span className={mutedTextCls}>
                              Aucun exercice pour le moment — dépose un sujet ici ou clique sur Ajouter.
                            </span>
                            <button
                              type="button"
                              onClick={() => handleOpenAddCourseModal("exercise")}
                              className="cursor-pointer font-medium text-[var(--foreground)] underline underline-offset-2"
                            >
                              Ajouter un exercice
                            </button>
                          </div>
                        ) : viewMode === "grid" ? (
                          renderChapterDocGrid(chapterExercises, "exercise")
                        ) : (
                          renderChapterDocList(chapterExercises, "exercise")
                        )}
                      </section>
                    </div>
                  );
                })()
              )}
            </motion.div>
          </AnimatePresence>
          </div>

          {showSubjectsRailToc && (
            <CollapsibleRailToc
              items={subjectRailTocItems}
              containerRef={subjectsScrollRef}
              offset={24}
              title="Matières"
              accentHex={themeHex}
            />
          )}
        </div>
      </div>

      {/* Course Preview, Fullscreen PDF Reader & Download Modal */}
      {previewCourse && (() => {
        const isPdfPreview =
          previewCourse.file.mimeType === "application/pdf" ||
          previewCourse.file.fileExtension?.toUpperCase() === "PDF" ||
          Boolean(previewCourse.file.fileName?.toLowerCase().endsWith(".pdf"));

        if (isPdfPreview) {
          if (previewPdfLoading || !previewPdfUrl) {
            return (
              <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-[var(--background)] text-[var(--foreground)]">
                <span className="text-xs text-[var(--foreground-muted)]">
                  {previewPdfLoading
                    ? "Ouverture du lecteur PDF…"
                    : "Impossible d'ouvrir l'aperçu PDF."}
                </span>
                <button
                  type="button"
                  onClick={handleClosePreviewCourse}
                  className="cursor-pointer rounded-full border border-[var(--border-strong)] px-4 py-1.5 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-subtle)]"
                >
                  Fermer
                </button>
              </div>
            );
          }

          return (
            <FullscreenPdfWorkspace
              open
              src={previewPdfUrl}
              fileName={
                previewCourse.file.fileName ||
                `${sanitizeFileName(previewCourse.file.name)}.pdf`
              }
              subjectName={previewCourse.subjectName}
              chapterLabel={previewCourse.chapterLabel}
              sourceSummary={previewCourse.file.summary}
              pdfDataUrl={previewPdfDataUrl ?? previewCourse.file.dataUrl}
              showUpload={false}
              isExercise={Boolean(
                previewCourse.isExercise ||
                  /exercice/i.test(previewCourse.chapterLabel) ||
                  previewCourse.file.fileExtension?.toUpperCase() === "EXO"
              )}
              themePalette={themePalette}
              themeMode={themeMode}
              initialOpenSummarySidebar={Boolean(previewCourse.initialOpenSummarySidebar)}
              onClose={handleClosePreviewCourse}
              onDownload={() =>
                handleDownloadCourse(
                  previewCourse.file,
                  previewCourse.subjectName,
                  previewCourse.chapterLabel
                )
              }
              onGenerateFlashcards={(payload) => {
                if (onPrepareFlashcardsFromPdf) {
                  onPrepareFlashcardsFromPdf(payload);
                } else if (onGenerateFlashcardsFromChapter) {
                  onGenerateFlashcardsFromChapter({
                    subjectName: payload.subjectName || previewCourse.subjectName,
                    chapterTitle:
                      payload.chapterLabel || previewCourse.chapterLabel,
                    sourceText:
                      payload.summaryText ||
                      `${previewCourse.file.name}\n\n${previewCourse.file.summary}`,
                  });
                }
                setPreviewCourse(null);
              }}
            />
          );
        }

        return (
          <FullscreenDocumentWorkspace
            open
            documentData={{
              id: previewCourse.file.id,
              title: previewCourse.file.name,
              fileName: previewCourse.file.fileName,
              fileExtension: previewCourse.file.fileExtension,
              mimeType: previewCourse.file.mimeType,
              size: previewCourse.file.size,
              subjectName: previewCourse.subjectName,
              chapterLabel: previewCourse.chapterLabel,
              accent: previewCourse.accent,
              content: previewCourse.file.summary,
              dataUrl: previewPdfDataUrl ?? previewCourse.file.dataUrl,
            }}
            isExercise={Boolean(
              previewCourse.isExercise ||
                /exercice/i.test(previewCourse.chapterLabel) ||
                previewCourse.file.fileExtension?.toUpperCase() === "EXO"
            )}
            themePalette={themePalette}
            themeMode={themeMode}
            initialOpenSummarySidebar={Boolean(previewCourse.initialOpenSummarySidebar)}
            onClose={handleClosePreviewCourse}
            onDownload={() =>
              handleDownloadCourse(
                previewCourse.file,
                previewCourse.subjectName,
                previewCourse.chapterLabel
              )
            }
            onGenerateFlashcards={(payload) => {
              if (onPrepareFlashcardsFromPdf) {
                onPrepareFlashcardsFromPdf(payload);
              } else if (onGenerateFlashcardsFromChapter) {
                onGenerateFlashcardsFromChapter({
                  subjectName:
                    payload.subjectName || previewCourse.subjectName,
                  chapterTitle:
                    payload.chapterLabel || previewCourse.chapterLabel,
                  sourceText:
                    payload.summaryText ||
                    `${previewCourse.file.name}\n\n${previewCourse.file.summary}`,
                });
              }
              setPreviewCourse(null);
            }}
          />
        );
      })()}



      {/* Standalone / Scanned PDF Fullscreen Reader */}
      {standalonePdf && (
        <FullscreenPdfWorkspace
          open
          src={standalonePdf.src}
          fileName={standalonePdf.name}
          subjectName={standalonePdf.subjectName}
          chapterLabel={standalonePdf.chapterLabel}
          sourceSummary={standalonePdf.sourceSummary}
          pdfDataUrl={standalonePdf.dataUrl}
          showUpload
          themePalette={themePalette}
          themeMode={themeMode}
          isUnsavedScan={standalonePdf.isUnsavedScan}
          availableSubjects={subjects.map((s) => s.name)}
          onSaveScannedDocument={({ title, subjectName, chapterLabel }) => {
            const cleanSlug = sanitizeFileName(title) || "document-scanne";
            addCourseDocumentToSubject(subjectName, {
              name: title,
              summary: standalonePdf.sourceSummary || "",
              fileName: `${cleanSlug}.pdf`,
              fileExtension: "PDF",
              mimeType: "application/pdf",
              dataUrl: standalonePdf.dataUrl,
              chapterTitle: chapterLabel,
              kind: "course",
            });
            setSubjects(loadSubjects());
            setStandalonePdf((prev) =>
              prev
                ? {
                    ...prev,
                    name: `${cleanSlug}.pdf`,
                    subjectName,
                    chapterLabel,
                    isUnsavedScan: false,
                  }
                : null
            );
          }}
          onClose={() => setStandalonePdf(null)}
          onPdfUpload={(file) => {
            const url = URL.createObjectURL(file);
            setStandalonePdf({ name: file.name, src: url });
          }}
          onGenerateFlashcards={(payload) => {
            if (onPrepareFlashcardsFromPdf) {
              onPrepareFlashcardsFromPdf(payload);
            } else if (onGenerateFlashcardsFromChapter) {
              onGenerateFlashcardsFromChapter({
                subjectName: payload.subjectName || "Révisions",
                chapterTitle: payload.chapterLabel || payload.fileName,
                sourceText: payload.summaryText || payload.fileName,
              });
            }
            setStandalonePdf(null);
          }}
        />
      )}

      {/* Scanned / Uploaded Non-PDF Fullscreen Document Reader */}
      {standaloneDocument && (
        <FullscreenDocumentWorkspace
          open
          documentData={standaloneDocument}
          themePalette={themePalette}
          themeMode={themeMode}
          availableSubjects={subjects.map((s) => s.name)}
          onClose={() => setStandaloneDocument(null)}
          onGenerateFlashcards={(payload) => {
            if (onPrepareFlashcardsFromPdf) {
              onPrepareFlashcardsFromPdf(payload);
            } else if (onGenerateFlashcardsFromChapter) {
              onGenerateFlashcardsFromChapter({
                subjectName: payload.subjectName || "Révisions",
                chapterTitle: payload.chapterLabel || payload.fileName,
                sourceText: payload.summaryText || payload.fileName,
              });
            }
            setStandaloneDocument(null);
          }}
        />
      )}

      {/* Dedicated Drag & Drop Scan + Live Carousel Structuring Workspace */}
      <ScanStructureWorkspace
        open={scanWorkspaceOpen}
        themePalette={themePalette}
        themeMode={themeMode}
        accentHex={themeHex}
        initialSubjectName={activeSubject?.name}
        initialChapterTitle={activeChapter?.title}
        onClose={() => setScanWorkspaceOpen(false)}
        onOpenPdfReader={(payload) => {
          setStandalonePdf({
            name: payload.fileName,
            src: payload.src,
            dataUrl: payload.dataUrl,
            subjectName: payload.subjectName,
            chapterLabel: payload.chapterLabel,
            sourceSummary: payload.sourceSummary,
            isUnsavedScan: payload.isUnsavedScan,
          });
        }}
        onOpenDocumentReader={(docPayload) => {
          setStandaloneDocument(docPayload);
        }}
        onSavedToCourse={() => setSubjects(loadSubjects())}
      />

      {/* Add Course Modal */}
      {addCourseOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setAddCourseOpen(false)}
        >
          <form
            onSubmit={handleSubmitNewCourse}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-6 text-[var(--foreground)] shadow-2xl no-scrollbar"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <h3 className="text-base font-semibold text-[var(--foreground)]">
                {formTargetKind === "exercise"
                  ? "Ajouter un exercice"
                  : "Ajouter un cours"}
              </h3>
              <button
                type="button"
                onClick={() => setAddCourseOpen(false)}
                aria-label="Fermer"
                className={`cursor-pointer rounded-full p-1 ${mutedTextCls} hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]`}
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-4">
              {/* 0. Document Kind Switcher (Cours vs Exercice) */}
              <div>
                <label className={`mb-1.5 block text-xs font-medium ${mutedTextCls}`}>
                  Classement dans le chapitre
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: "course", label: "Document de cours" },
                      { id: "exercise", label: "Dossier Exercices" },
                    ] as const
                  ).map((opt) => {
                    const active = formTargetKind === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setFormTargetKind(opt.id)}
                        className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                          active
                            ? "border-[var(--border-strong)] bg-[var(--surface-subtle)] font-semibold text-[var(--foreground)]"
                            : "border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              {/* 1. Subject Selector (hidden when already inside a subject) */}
              {!activeSubject && (
                <div>
                  <label className={`mb-1.5 block text-xs font-medium ${mutedTextCls}`}>
                    Matière
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    {subjects.map((sub) => {
                      const selected = formSubjectId === sub.id;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => handleSubjectInFormChange(sub.id)}
                          className={`flex cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs transition-colors ${
                            selected
                              ? "border-[var(--border-strong)] bg-[var(--surface-subtle)] font-semibold text-[var(--foreground)]"
                              : "border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                          }`}
                        >
                          <span
                            className="size-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: sub.palette.f2 }}
                          />
                          <span className="truncate">{sub.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 2. Chapter Selector (or New Chapter) */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className={`text-xs font-medium ${mutedTextCls}`}>
                    Chapitre
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setCreatingNewChapterInForm((prev) => !prev)
                    }
                    className="cursor-pointer text-[11px] font-medium text-[var(--foreground)] underline-offset-2 hover:underline"
                  >
                    {creatingNewChapterInForm &&
                    formSelectedSubject.chapters.length > 0
                      ? "Choisir un chapitre existant"
                      : "+ Nouveau chapitre"}
                  </button>
                </div>

                {creatingNewChapterInForm ? (
                  <input
                    required
                    value={formNewChapterTitle}
                    onChange={(e) => setFormNewChapterTitle(e.target.value)}
                    placeholder={`Nom du chapitre ${formSelectedSubject.chapters.length + 1}...`}
                    className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--foreground)] placeholder:text-[var(--foreground-faint)] focus:outline-none"
                  />
                ) : (
                  <select
                    value={formChapterId}
                    onChange={(e) => setFormChapterId(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--foreground)] focus:outline-none"
                  >
                    {formSelectedSubject.chapters.map((ch) => (
                      <option key={ch.id} value={ch.id}>
                        Chapitre {ch.number} · {ch.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* 3. Document Name */}
              <div>
                <label className={`mb-1.5 block text-xs font-medium ${mutedTextCls}`}>
                  {formTargetKind === "exercise"
                    ? "Nom de l'exercice"
                    : "Nom du cours"}
                </label>
                <input
                  required
                  value={formCourseName}
                  onChange={(e) => setFormCourseName(e.target.value)}
                  placeholder={
                    formTargetKind === "exercise"
                      ? "Ex: TD 1 · Exercices sur la récurrence"
                      : "Ex: Fiche théorème de convergence"
                  }
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--foreground)] placeholder:text-[var(--foreground-faint)] focus:outline-none"
                />
              </div>

              {/* 4. Unrestricted File Upload */}
              <div>
                <label className={`mb-1.5 block text-xs font-medium ${mutedTextCls}`}>
                  Importer un fichier depuis ton ordinateur (tout format
                  accepté)
                </label>
                <input
                  ref={filePickerRef}
                  type="file"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) processLocalFile(f);
                    e.target.value = "";
                  }}
                />
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingUpload(true);
                  }}
                  onDragLeave={() => setIsDraggingUpload(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingUpload(false);
                    const f = e.dataTransfer.files?.[0];
                    if (f) processLocalFile(f);
                  }}
                  className={`flex flex-col items-center justify-center rounded-xl border border-dashed text-center transition-colors ${
                    isDraggingUpload
                      ? "border-[var(--foreground)] bg-[var(--surface-subtle)]"
                      : "border-[var(--border-strong)] bg-[var(--surface-subtle)] hover:border-[var(--foreground-muted)]"
                  }`}
                >
                  {uploadedFile ? (
                    <div className="flex w-full items-center justify-between gap-3 p-4 text-left">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="rounded-lg px-2 py-1 font-mono text-[11px] font-bold text-[#101218]"
                          style={{
                            background: formSelectedSubject.palette.f1,
                          }}
                        >
                          {uploadedFile.extension}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium text-[var(--foreground)]">
                            {uploadedFile.fileName}
                          </div>
                          <div className={`text-[11px] tabular-nums ${mutedTextCls}`}>
                            {uploadedFile.size} · Prêt à enregistrer
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setUploadedFile(null)}
                        aria-label="Retirer le fichier"
                        className={`cursor-pointer rounded-full p-1 ${mutedTextCls} hover:text-[var(--foreground)]`}
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex w-full flex-col gap-2 p-4">
                      <button
                        type="button"
                        onClick={() => filePickerRef.current?.click()}
                        className="flex w-full cursor-pointer flex-col items-center justify-center gap-1.5 text-center"
                      >
                        <Upload className={`size-5 ${mutedTextCls}`} />
                        <div className="text-xs text-[var(--foreground)]">
                          Déposer ou importer un fichier
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAddCourseOpen(false);
                          setScanWorkspaceOpen(true);
                        }}
                        className="mx-auto inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-elevated)]"
                      >
                        <Camera className="size-3.5" style={{ color: themeHex }} />
                        <span>Scanner un document</span>
                      </button>
                    </div>
                  )}
                </div>
                {!uploadedFile && <CloudFilePicker onFile={processLocalFile} />}
              </div>

              {/* 5. Document Notes / Content */}
              <div>
                <label className={`mb-1.5 block text-xs font-medium ${mutedTextCls}`}>
                  {formTargetKind === "exercise"
                    ? "Énoncé ou notes de l'exercice"
                    : "Contenu ou notes du cours"}
                </label>
                <textarea
                  rows={3}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder={
                    formTargetKind === "exercise"
                      ? "Écris l'énoncé ou les points clés de l'exercice..."
                      : "Écris le contenu, un résumé ou les points clés du cours..."
                  }
                  className="w-full resize-none rounded-xl border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--foreground)] placeholder:text-[var(--foreground-faint)] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
              <button
                type="button"
                onClick={() => setAddCourseOpen(false)}
                className="cursor-pointer rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-subtle)]"
              >
                Annuler
              </button>
              <button type="submit" className={primaryCtaCls}>
                {formTargetKind === "exercise"
                  ? "Enregistrer l'exercice"
                  : "Enregistrer le cours"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Standalone Chapter Modal */}
      {addChapterOpen && activeSubject && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setAddChapterOpen(false)}
        >
          <form
            onSubmit={handleSubmitNewChapter}
            onClick={(e) => e.stopPropagation()}
            className="flex w-full max-w-sm flex-col gap-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-6 text-[var(--foreground)] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <h3 className="text-base font-semibold text-[var(--foreground)]">
                Nouveau chapitre · {activeSubject.name}
              </h3>
              <button
                type="button"
                onClick={() => setAddChapterOpen(false)}
                aria-label="Fermer"
                className={`cursor-pointer rounded-full p-1 ${mutedTextCls} hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]`}
              >
                <X className="size-4" />
              </button>
            </div>

            <div>
              <label className={`mb-1.5 block text-xs font-medium ${mutedTextCls}`}>
                Titre du chapitre {activeSubject.chapters.length + 1}
              </label>
              <input
                autoFocus
                required
                value={chapterModalTitle}
                onChange={(e) => setChapterModalTitle(e.target.value)}
                placeholder="Ex: Intégrales et primitives"
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--foreground)] placeholder:text-[var(--foreground-faint)] focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
              <button
                type="button"
                onClick={() => setAddChapterOpen(false)}
                className="cursor-pointer rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-subtle)]"
              >
                Annuler
              </button>
              <button type="submit" className={primaryCtaCls}>
                Créer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Subject Modal (2-Step Setup) */}
      {addSubjectOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setAddSubjectOpen(false)}
        >
          <form
            onSubmit={handleSubmitNewSubject}
            onClick={(e) => e.stopPropagation()}
            className={`flex w-full flex-col gap-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-6 text-[var(--foreground)] shadow-2xl ${
              addSubjectStep === 2 ? "max-w-lg" : "max-w-md"
            }`}
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div className="flex items-center gap-2.5">
                <h3 className="text-base font-semibold text-[var(--foreground)]">
                  Ajouter une matière
                </h3>
                <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--foreground-muted)]">
                  Étape {addSubjectStep}/2
                </span>
              </div>
              <button
                type="button"
                onClick={() => setAddSubjectOpen(false)}
                aria-label="Fermer"
                className={`cursor-pointer rounded-full p-1 ${mutedTextCls} hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]`}
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Step progress indicator */}
            <div className="grid grid-cols-2 gap-1.5">
              <div
                className="h-1 rounded-full transition-colors"
                style={{ backgroundColor: themeHex }}
              />
              <div
                className="h-1 rounded-full transition-colors"
                style={{
                  backgroundColor:
                    addSubjectStep === 2 ? themeHex : "var(--border-subtle)",
                }}
              />
            </div>

            {addSubjectStep === 1 ? (
              <div className="space-y-4">
                <div>
                  <label className={`mb-1.5 block text-xs font-medium ${mutedTextCls}`}>
                    Nom de la matière
                  </label>
                  <input
                    autoFocus
                    required
                    value={formNewSubjectName}
                    onChange={(e) => setFormNewSubjectName(e.target.value)}
                    placeholder="Ex: Informatique & NSI, Macroéconomie..."
                    className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-2.5 text-xs text-[var(--foreground)] placeholder:text-[var(--foreground-faint)] focus:outline-none"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className={`text-xs font-medium ${mutedTextCls}`}>
                      Domaine
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowMoreDomains((v) => !v)}
                      className="cursor-pointer text-[11px] font-medium underline-offset-2 hover:underline"
                      style={{ color: themeHex }}
                    >
                      {showMoreDomains
                        ? "Réduire la liste"
                        : `Autres domaines (+${EXTENDED_SUBJECT_DOMAINS.length})`}
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {PRIMARY_SUBJECT_DOMAINS.map((grp) => {
                      const active =
                        !customDomainDraft.trim() && formNewSubjectGroup === grp;
                      return (
                        <button
                          key={grp}
                          type="button"
                          onClick={() => {
                            setFormNewSubjectGroup(grp);
                            setCustomDomainDraft("");
                          }}
                          className={`cursor-pointer truncate rounded-xl border px-2.5 py-2 text-center text-[11.5px] font-medium transition-colors ${
                            active
                              ? "border-[var(--border-strong)] bg-[var(--surface-subtle)] text-[var(--foreground)]"
                              : "border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                          }`}
                          title={grp}
                        >
                          {grp}
                        </button>
                      );
                    })}
                  </div>

                  {showMoreDomains && (
                    <div className="mt-2.5 space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/60 p-2.5">
                      <div className="grid grid-cols-2 gap-1.5">
                        {EXTENDED_SUBJECT_DOMAINS.map((grp) => {
                          const active =
                            !customDomainDraft.trim() &&
                            formNewSubjectGroup === grp;
                          return (
                            <button
                              key={grp}
                              type="button"
                              onClick={() => {
                                setFormNewSubjectGroup(grp);
                                setCustomDomainDraft("");
                              }}
                              className={`cursor-pointer truncate rounded-lg border px-2.5 py-1.5 text-left text-[11.5px] font-medium transition-colors ${
                                active
                                  ? "border-[var(--border-strong)] bg-[var(--surface)] text-[var(--foreground)]"
                                  : "border-transparent bg-transparent text-[var(--foreground-muted)] hover:bg-[var(--surface)]/60 hover:text-[var(--foreground)]"
                              }`}
                              title={grp}
                            >
                              {grp}
                            </button>
                          );
                        })}
                      </div>

                      <input
                        value={customDomainDraft}
                        onChange={(e) => setCustomDomainDraft(e.target.value)}
                        placeholder="Ou saisir un domaine personnalisé…"
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--foreground)] placeholder:text-[var(--foreground-faint)] focus:outline-none"
                      />
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <label className={`block text-xs font-medium ${mutedTextCls}`}>
                  Aperçu et couleur du dossier
                </label>
                <div className="flex flex-col items-center gap-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-6 py-7 sm:flex-row sm:items-center sm:gap-7">
                  <div className="group shrink-0">
                    <ShelfFolderIcon
                      palette={buildFolderPaletteFromHex(formNewSubjectColorHex)}
                      size="md"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-3 text-center sm:text-left">
                    <div className="flex items-center justify-center gap-3 sm:justify-start">
                      <label
                        className="relative flex h-12 w-16 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-[var(--border-strong)] shadow-inner transition-transform hover:scale-105"
                        style={{ backgroundColor: formNewSubjectColorHex }}
                        title="Choisir librement une couleur"
                      >
                        <input
                          type="color"
                          aria-label="Sélecteur libre de couleur du dossier"
                          value={formNewSubjectColorHex}
                          onChange={(e) =>
                            setFormNewSubjectColorHex(e.target.value)
                          }
                          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                        />
                      </label>
                      <input
                        type="text"
                        value={formNewSubjectColorHex.toUpperCase()}
                        onChange={(e) => {
                          const val = e.target.value.trim();
                          if (/^#[0-9a-fA-F]{0,6}$/.test(val)) {
                            setFormNewSubjectColorHex(val);
                          }
                        }}
                        maxLength={7}
                        className="w-28 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 font-mono text-sm font-medium text-[var(--foreground)] focus:outline-none"
                      />
                    </div>
                    <p className={`text-xs leading-relaxed ${faintTextCls}`}>
                      Clique sur la vignette colorée pour choisir librement la nuance de ton dossier.
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
              {addSubjectStep === 2 ? (
                <button
                  type="button"
                  onClick={() => setAddSubjectStep(1)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[var(--border-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-subtle)]"
                >
                  <ChevronLeft className="size-3.5" />
                  <span>Précédent</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setAddSubjectOpen(false)}
                  className="cursor-pointer rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-subtle)]"
                >
                  Annuler
                </button>
              )}

              {addSubjectStep === 1 ? (
                <button
                  type="submit"
                  disabled={!formNewSubjectName.trim()}
                  className={`${primaryCtaCls} disabled:cursor-not-allowed disabled:opacity-45`}
                >
                  <span>Suivant</span>
                  <ChevronRight className="size-3.5" />
                </button>
              ) : (
                <button type="submit" className={primaryCtaCls}>
                  Créer la matière
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {/* Optional Post-Creation Guided Flow Modal */}
      {postCreatePrompt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setPostCreatePrompt(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex w-full max-w-md flex-col gap-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-6 text-[var(--foreground)] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
              <div>
                <h3 className="text-base font-semibold text-[var(--foreground)]">
                  {postCreatePrompt.kind === "subject"
                    ? `Matière « ${postCreatePrompt.name} » créée`
                    : `Chapitre « ${postCreatePrompt.name} » créé`}
                </h3>
                <p className={`mt-1 text-xs ${mutedTextCls}`}>
                  {postCreatePrompt.kind === "subject"
                    ? "Veux-tu créer un chapitre ou ajouter directement un cours ?"
                    : "Veux-tu ajouter ou déposer un cours dès maintenant ?"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPostCreatePrompt(null)}
                aria-label="Fermer"
                className={`shrink-0 cursor-pointer rounded-full p-1 ${mutedTextCls} hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]`}
              >
                <X className="size-4" />
              </button>
            </div>

            <div
              className={`grid gap-2.5 ${
                postCreatePrompt.kind === "subject"
                  ? "grid-cols-3"
                  : "grid-cols-2"
              }`}
            >
              {postCreatePrompt.kind === "subject" && (
                <button
                  type="button"
                  onClick={() => {
                    setPostCreatePrompt(null);
                    setAddChapterOpen(true);
                  }}
                  className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-2.5 py-3 text-center text-[11.5px] font-medium leading-tight text-[var(--foreground)] transition-all hover:bg-[var(--surface-elevated)] hover:scale-[1.02]"
                >
                  <span
                    className="grid size-10 place-items-center rounded-xl"
                    style={{
                      backgroundColor: `${themeHex}20`,
                      color: themeHex,
                    }}
                  >
                    <Plus className="size-5" />
                  </span>
                  <span>Créer un chapitre</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setPostCreatePrompt(null);
                  handleOpenAddCourseModal("course");
                }}
                className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-2.5 py-3 text-center text-[11.5px] font-medium leading-tight text-[var(--foreground)] transition-all hover:bg-[var(--surface-elevated)] hover:scale-[1.02]"
              >
                <span
                  className="grid size-10 place-items-center rounded-xl"
                  style={{
                    backgroundColor: `${themeHex}20`,
                    color: themeHex,
                  }}
                >
                  <Upload className="size-5" />
                </span>
                <span>Importer un PDF</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPostCreatePrompt(null);
                  setScanWorkspaceOpen(true);
                }}
                className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-2.5 py-3 text-center text-[11.5px] font-medium leading-tight text-[var(--foreground)] transition-all hover:bg-[var(--surface-elevated)] hover:scale-[1.02]"
              >
                <span
                  className="grid size-10 place-items-center rounded-xl"
                  style={{
                    backgroundColor: `${themeHex}20`,
                    color: themeHex,
                  }}
                >
                  <Sparkles className="size-5" />
                </span>
                <span>Scanner un cours</span>
              </button>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setPostCreatePrompt(null)}
                className="cursor-pointer rounded-xl px-3 py-1.5 text-xs font-medium text-[var(--foreground-muted)] transition-colors hover:text-[var(--foreground)]"
              >
                Plus tard
              </button>
            </div>
          </div>
        </div>
      )}

      <DocumentDownloadModal
        open={Boolean(exportTarget)}
        documentData={exportTarget?.doc ?? null}
        formats={exportTarget?.formats ?? []}
        accentHex={themeHex}
        onClose={() => setExportTarget(null)}
      />

      <DeleteFileConfirmModal
        open={Boolean(pendingFileDelete)}
        fileName={pendingFileDelete?.fileName}
        onCancel={() => setPendingFileDelete(null)}
        onConfirm={() => {
          pendingFileDelete?.onConfirm();
          setPendingFileDelete(null);
        }}
      />
      {courseContextMenu && (
        <div
          role="menu"
          aria-label="Actions sur le document"
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            left: courseContextMenu.x,
            top: courseContextMenu.y,
          }}
          className="fixed z-[120] w-56 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)]/98 p-1.5 text-[var(--foreground)] shadow-2xl backdrop-blur-xl"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const target = courseContextMenu;
              setCourseContextMenu(null);
              if (onPrepareFlashcardsFromPdf) {
                onPrepareFlashcardsFromPdf({
                  fileName: target.file.fileName || target.file.name,
                  subjectName: target.subjectName,
                  chapterLabel: target.chapterLabel,
                  summaryText: `${target.file.name}\n\n${target.file.summary}`,
                });
              } else if (onGenerateFlashcardsFromChapter) {
                onGenerateFlashcardsFromChapter({
                  subjectName: target.subjectName,
                  chapterTitle: target.chapterLabel,
                  sourceText: `${target.file.name}\n\n${target.file.summary}`,
                });
              }
            }}
            className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-elevated)]"
          >
            <Layers className="size-4 shrink-0" style={{ color: themeHex }} />
            <span>Générer des flashcards</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const target = courseContextMenu;
              setCourseContextMenu(null);
              setPreviewCourse({
                file: target.file,
                subjectName: target.subjectName,
                chapterLabel: target.chapterLabel,
                accent: target.accent,
                isExercise: target.docKind === "exercise",
                initialOpenSummarySidebar: true,
              });
            }}
            className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-elevated)]"
          >
            <Sparkles className="size-4 shrink-0" style={{ color: themeHex }} />
            <span>Résumer le cours</span>
          </button>
        </div>
      )}
    </div>
  );
}

export default SubjectsManager;
