"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { apiFetch } from "../lib/requestGuard";
import {
  BookOpenText,
  Check,
  Download,
  FilePlus2,
  Loader2,
  Sparkles,
  X,
} from "lucide-react";
import { type SidebarThemePalette } from "../types/sidebarTheme";
import { type ColorThemeMode } from "../types/themeMode";
import {
  loadRevisionSheets,
  saveRevisionSheets,
  type RevisionSheet,
  type RevisionSheetSection,
} from "../types/learningSpace";
import {
  findMatchingSubjectColor,
  resolveCardColorClassFromSubjects,
  resolveSubjectAccentHex,
} from "../types/flashcards";
import { loadSubjects } from "../lib/subjectsStore.ts";
import { CourseDesignCard } from "./ui/course-design-cards";
import { ExpandingSearch, type ExpandingSearchItem } from "./ui/expanding-search";
import { ExpandOnHoverButton } from "./ui/ExpandOnHoverButton";
import { StudioInfoButton } from "./ui/StudioInfoButton";
import { CollapsibleRailToc, type RailTocItem } from "./RailToc";
import { DocumentDownloadModal } from "./DocumentDownloadModal";
import { type FormatFileProps } from "./ui/file-card-collections";
import {
  inferSmartFormatsForDocument,
  sanitizeFileName,
  type ExportableDocument,
} from "../lib/documentExport";
import { FullscreenSheetWorkspace } from "./FullscreenSheetWorkspace";
import { DeleteFileConfirmModal } from "./ui/DeleteFileConfirmModal";
import { MathFormulaModal } from "./ui/MathFormulaModal";
import { loadMarkerSettings } from "../types/markerSettings";
import { useAcademicPreferences } from "../lib/pedagogicalEngine";

interface RevisionSheetsStudioProps {
  themePalette?: SidebarThemePalette;
  themeMode?: ColorThemeMode;
  onAwardXp?: (amount: number) => void;
  onRequestAiFiche?: (preset?: {
    subjectName?: string;
    chapterTitle?: string;
    sourceText?: string;
  }) => void;
  zoneSwitcher?: React.ReactNode;
}

const DEFAULT_SUBJECTS = [
  "Mathématiques",
  "Physique-Chimie",
  "SVT & Biologie",
  "Philosophie",
  "Littérature & Français",
  "Histoire-Géographie",
  "Langues vivantes",
];

function slugAnchor(prefix: string, label: string): string {
  return `${prefix}-${label
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")}`;
}

function formatSheetDate(ts: number): string {
  try {
    return new Date(ts).toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "short",
    });
  } catch {
    return "Récent";
  }
}

function computeSheetDensityPercent(sheet: RevisionSheet): number {
  const hasSummary = sheet.summary.trim().length > 15 ? 25 : 10;
  const sectionsScore = Math.min(45, sheet.sections.length * 15);
  const formulasScore = Math.min(15, sheet.keyFormulas.length * 8);
  const trapsScore = Math.min(15, sheet.traps.length * 8);
  return Math.min(100, hasSummary + sectionsScore + formulasScore + trapsScore);
}

function sheetToMarkdown(sheet: RevisionSheet): string {
  const parts: string[] = [
    `# ${sheet.title}`,
    `**Matière :** ${sheet.subject}${sheet.chapter ? ` · **Chapitre :** ${sheet.chapter}` : ""}${sheet.level ? ` · **Niveau :** ${sheet.level}` : ""}`,
    "",
    `> ${sheet.summary}`,
  ];
  if (sheet.keyFormulas.length > 0) {
    parts.push(
      "",
      "## Formules & repères essentiels",
      ...sheet.keyFormulas.map((f) => `- $$${f}$$`)
    );
  }
  if (sheet.schemaNote?.trim()) {
    parts.push("", "## Schéma & Légende", sheet.schemaNote.trim());
  }
  for (const sec of sheet.sections) {
    parts.push("", `## ${sec.heading}`, sec.content);
  }
  if (sheet.recallCues && sheet.recallCues.length > 0) {
    parts.push(
      "",
      "## Questions de rappel actif (Cornell)",
      ...sheet.recallCues.map(
        (rc) => `- **Q :** ${rc.question}\n  **R :** ${rc.answer}`
      )
    );
  }
  if (sheet.traps.length > 0) {
    parts.push(
      "",
      "## Pièges d'examen à éviter",
      ...sheet.traps.map((t) => `- ${t}`)
    );
  }
  if (sheet.feynmanPrompt?.trim()) {
    parts.push("", "## Auto-test Feynman", sheet.feynmanPrompt.trim());
  }
  return parts.join("\n");
}

export function RevisionSheetsStudio({
  themePalette,
  themeMode = "dark",
  onAwardXp,
  onRequestAiFiche,
  zoneSwitcher,
}: RevisionSheetsStudioProps) {
  const isLight = themeMode === "light";
  const isMono = themePalette?.id === "monochrome";
  const academicPrefs = useAcademicPreferences();
  const themeHex = themePalette?.hex ?? "#ff8a4c";
  const themeEdgeCss = themePalette
    ? themePalette.edgeRgb.replace(/ /g, ",")
    : "255,138,76";

  const [sheets, setSheets] = useState<RevisionSheet[]>(() =>
    loadRevisionSheets()
  );
  const [storedSubjects, setStoredSubjects] = useState(() => loadSubjects());
  const [subjectFilter, setSubjectFilter] = useState<string>("Toutes");
  const [searchQuery, setSearchQuery] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  // Fullscreen PDF-Style Sheet Workspace State (handles Read, Edit & Create)
  const [workspaceSheet, setWorkspaceSheet] = useState<{
    sheet: RevisionSheet;
    isNew: boolean;
    initialMode: "write" | "preview";
  } | null>(null);

  // Delete Confirmation Modal State
  const [deleteTargetSheet, setDeleteTargetSheet] =
    useState<RevisionSheet | null>(null);

  // AI Generation Modal
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiSubject, setAiSubject] = useState("Mathématiques");
  const [aiChapter, setAiChapter] = useState("");
  const [aiLevel, setAiLevel] = useState("Terminale");
  const [aiSourceText, setAiSourceText] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [mathVocabOpen, setMathVocabOpen] = useState(false);

  // Scroll & Export
  const libraryScrollRef = useRef<HTMLDivElement>(null);
  const [exportTarget, setExportTarget] = useState<{
    doc: ExportableDocument;
    formats: FormatFileProps[];
  } | null>(null);

  useEffect(() => {
    saveRevisionSheets(sheets);
  }, [sheets]);

  useEffect(() => {
    const syncLearning = () => {
      const latest = loadRevisionSheets();
      setSheets((prev) =>
        JSON.stringify(prev) === JSON.stringify(latest) ? prev : latest
      );
    };
    const syncSubjects = () => setStoredSubjects(loadSubjects());
    window.addEventListener("xelup-learning-updated", syncLearning);
    window.addEventListener("xelup-subjects-updated", syncSubjects);
    return () => {
      window.removeEventListener("xelup-learning-updated", syncLearning);
      window.removeEventListener("xelup-subjects-updated", syncSubjects);
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 3500);
    return () => window.clearTimeout(t);
  }, [notice]);

  const subjectOptions = useMemo(() => {
    const set = new Set<string>(DEFAULT_SUBJECTS);
    storedSubjects.forEach((s) => set.add(s.name));
    sheets.forEach((s) => set.add(s.subject));
    return Array.from(set);
  }, [sheets, storedSubjects]);

  const filteredSheets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sheets.filter((s) => {
      if (subjectFilter !== "Toutes" && s.subject !== subjectFilter) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.subject.toLowerCase().includes(q) ||
        (s.chapter ?? "").toLowerCase().includes(q) ||
        s.summary.toLowerCase().includes(q) ||
        s.sections.some(
          (sec) =>
            sec.heading.toLowerCase().includes(q) ||
            sec.content.toLowerCase().includes(q)
        )
      );
    });
  }, [sheets, subjectFilter, searchQuery]);

  const groupedSheets = useMemo(() => {
    const map = new Map<string, RevisionSheet[]>();
    for (const s of filteredSheets) {
      const key = s.subject || "Général";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(s);
    }
    return Array.from(map.entries()).map(([subject, items]) => ({
      subject,
      anchorId: slugAnchor("fiche-sub", subject),
      color: isMono
        ? isLight
          ? "#12141a"
          : "#e4e4e7"
        : resolveSubjectAccentHex(subject, isLight, storedSubjects),
      items,
    }));
  }, [filteredSheets, isLight, isMono, storedSubjects]);

  const tocItems = useMemo<RailTocItem[]>(() => {
    const items: RailTocItem[] = [];
    for (const g of groupedSheets) {
      items.push({
        id: g.anchorId,
        label: g.subject,
        depth: 0,
        color: g.color,
      });
      for (const s of g.items) {
        items.push({
          id: slugAnchor("fiche-card", s.id),
          label: s.title,
          depth: 1,
          color: g.color,
        });
      }
    }
    return items;
  }, [groupedSheets]);

  const stats = useMemo(() => {
    const totalSections = sheets.reduce((acc, s) => acc + s.sections.length, 0);
    const totalFormulas = sheets.reduce((acc, s) => acc + s.keyFormulas.length, 0);
    const totalTraps = sheets.reduce((acc, s) => acc + s.traps.length, 0);
    const subjectsCount = new Set(sheets.map((s) => s.subject)).size;
    return { totalSections, totalFormulas, totalTraps, subjectsCount };
  }, [sheets]);

  const searchItems = useMemo<ExpandingSearchItem[]>(
    () =>
      sheets.map((s) => ({
        id: s.id,
        label: s.title,
        description: `${s.subject}${s.chapter ? ` · ${s.chapter}` : ""}`,
        group: s.subject,
        badge: s.level || "Fiche",
        keywords: [s.summary, ...s.sections.map((sec) => sec.heading)],
      })),
    [sheets]
  );

  const openWorkspace = (
    sheet: RevisionSheet,
    initialMode: "write" | "preview",
    isNew = false
  ) => {
    setWorkspaceSheet({ sheet, isNew, initialMode });
  };

  const openCreateModal = () => {
    const now = Date.now();
    openWorkspace(
      {
        id: `sheet-${now}`,
        title: "",
        subject:
          subjectFilter !== "Toutes"
            ? subjectFilter
            : storedSubjects[0]?.name ?? "Mathématiques",
        chapter: "",
        level: "Terminale",
        summary: "",
        keyFormulas: [],
        sections: [],
        traps: [],
        createdAt: now,
        updatedAt: now,
      },
      "write",
      true
    );
  };

  const handleSaveSheetFromWorkspace = (
    cleaned: RevisionSheet,
    wasNew: boolean
  ) => {
    const exists = sheets.some((s) => s.id === cleaned.id);
    if (wasNew && !exists) {
      setSheets((prev) => [cleaned, ...prev]);
      setNotice(`Fiche « ${cleaned.title} » créée et enregistrée.`);
      onAwardXp?.(20);
      setWorkspaceSheet((prev) =>
        prev ? { ...prev, sheet: cleaned, isNew: false } : prev
      );
    } else {
      setSheets((prev) =>
        prev.map((s) => (s.id === cleaned.id ? cleaned : s))
      );
      setNotice(`Fiche « ${cleaned.title} » enregistrée.`);
      setWorkspaceSheet((prev) =>
        prev ? { ...prev, sheet: cleaned, isNew: false } : prev
      );
    }
  };

  const handleDeleteSheet = (id: string) => {
    setSheets((prev) => prev.filter((s) => s.id !== id));
    if (workspaceSheet?.sheet.id === id) {
      setWorkspaceSheet(null);
    }
    setDeleteTargetSheet(null);
    setNotice("Fiche supprimée.");
  };

  const handleGenerateAiSheet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiSourceText.trim() && !aiChapter.trim()) {
      setAiError("Indique un sujet ou colle tes notes de cours.");
      return;
    }
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await apiFetch("/api/learning/fiche/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: aiSubject,
          chapter: aiChapter,
          level: aiLevel,
          academicTier: academicPrefs.academicTier,
          sourceText: aiSourceText,
          markerSettings: loadMarkerSettings(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Impossible de générer la fiche.");
      }

      const now = Date.now();
      const rawSections = Array.isArray(data.sections) ? data.sections : [];
      const newSheet: RevisionSheet = {
        id: `sheet-ai-${now}`,
        title: String(data.title || aiChapter || `Fiche ${aiSubject}`),
        subject: String(data.subject || aiSubject),
        chapter: data.chapter
          ? String(data.chapter)
          : aiChapter || undefined,
        level: data.level ? String(data.level) : aiLevel,
        academicTier: academicPrefs.academicTier,
        summary: String(data.summary || ""),
        schemaNote:
          typeof data.schemaNote === "string" && data.schemaNote.trim()
            ? data.schemaNote.trim()
            : undefined,
        feynmanPrompt:
          typeof data.feynmanPrompt === "string" && data.feynmanPrompt.trim()
            ? data.feynmanPrompt.trim()
            : undefined,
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
          : undefined,
        keyFormulas: Array.isArray(data.keyFormulas)
          ? data.keyFormulas.map(String).filter(Boolean)
          : [],
        sections: rawSections.map(
          (
            sec: { heading?: string; content?: string },
            idx: number
          ): RevisionSheetSection => ({
            id: `sec-${now}-${idx}`,
            heading: String(sec.heading || `Partie ${idx + 1}`),
            content: String(sec.content || ""),
          })
        ),
        traps: Array.isArray(data.traps)
          ? data.traps.map(String).filter(Boolean)
          : [],
        createdAt: now,
        updatedAt: now,
        isAiGenerated: true,
      };

      setSheets((prev) => [newSheet, ...prev]);
      setSubjectFilter("Toutes");
      setAiModalOpen(false);
      setAiChapter("");
      setAiSourceText("");
      setNotice(`Fiche « ${newSheet.title} » générée et enregistrée.`);
      onAwardXp?.(30);
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : "Erreur de génération."
      );
    } finally {
      setAiLoading(false);
    }
  };

  const openSingleSheetExport = (
    sheet: RevisionSheet,
    captureElement: HTMLElement | null = null
  ) => {
    const md = sheetToMarkdown(sheet);
    const slides = [
      { title: sheet.title, points: [sheet.summary] },
      ...(sheet.keyFormulas.length > 0
        ? [{ title: "Formules & repères clés", points: sheet.keyFormulas }]
        : []),
      ...sheet.sections.map((sec) => ({
        title: sec.heading,
        points: sec.content
          .split("\n")
          .map((l) => l.replace(/^[-*]\s*/, "").trim())
          .filter(Boolean)
          .slice(0, 6),
      })),
      ...(sheet.traps.length > 0
        ? [{ title: "Pièges à éviter", points: sheet.traps }]
        : []),
    ];
    const doc: ExportableDocument = {
      title: sheet.title,
      subtitle: `${sheet.subject}${sheet.chapter ? ` · ${sheet.chapter}` : ""}`,
      category: "Fiche de révision",
      content: md,
      markdown: md,
      slides,
      captureElement,
    };
    setExportTarget({
      doc,
      formats: inferSmartFormatsForDocument(doc, "study-sheet"),
    });
  };

  const openAllSheetsBundleExport = () => {
    if (sheets.length === 0) return;
    const bundleFiles = sheets.map((s, i) => ({
      name: `${String(i + 1).padStart(2, "0")}_${sanitizeFileName(s.title)}.md`,
      content: sheetToMarkdown(s),
    }));
    const combinedMd = sheets.map(sheetToMarkdown).join("\n\n---\n\n");
    const doc: ExportableDocument = {
      title: "Toutes mes fiches de révision",
      subtitle: `${sheets.length} fiche(s)`,
      category: "Pack de fiches",
      content: combinedMd,
      markdown: combinedMd,
      bundleFiles,
    };
    setExportTarget({
      doc,
      formats: inferSmartFormatsForDocument(doc, "bundle"),
    });
  };

  const primaryCtaCls =
    "inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-[11px] bg-[var(--foreground)] px-3.5 text-xs font-semibold text-[var(--background)] whitespace-nowrap transition-opacity hover:opacity-90";

  // LIBRARY VIEW (MATCHING FLASHCARDS LAYOUT: KPI STRIP + SUBJECT-GROUPED COURSE CARDS + TRANSLUCENT RIGHT RAILTOC)
  return (
    <div className="relative flex h-full w-full flex-1 flex-col overflow-hidden bg-[var(--background)] text-[var(--foreground)]">
      {/* Single Unified Header Toolbar */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-[var(--border-subtle)] px-5 py-3 sm:px-7">
        <div className="flex items-center gap-2">{zoneSwitcher}</div>

        <div className="flex flex-wrap items-center gap-2">
          <ExpandingSearch
            items={searchItems}
            value={searchQuery}
            onValueChange={setSearchQuery}
            onSelect={(item) => {
              const found = sheets.find((s) => s.id === item.id);
              if (found) openWorkspace(found, "preview", false);
            }}
            placeholder="Rechercher une fiche…"
            emptyText="Aucune fiche trouvée"
            expandedWidth={280}
            collapsedWidth={40}
            anchor="end"
            themeMode={themeMode}
            accentRgb={themeEdgeCss}
            ariaLabel="Rechercher une fiche"
          />

          <ExpandOnHoverButton
            type="button"
            onClick={openAllSheetsBundleExport}
            icon={<Download className="size-3.5" />}
            label="Exporter tout"
            className="h-9 min-w-9 shrink-0 rounded-[11px] border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 text-xs font-semibold text-[var(--foreground)] hover:border-[var(--border-strong)] hover:px-3"
          />

          <button
            type="button"
            onClick={() => {
              if (onRequestAiFiche) {
                onRequestAiFiche();
              } else {
                setAiModalOpen(true);
              }
            }}
            style={{
              borderColor: `rgba(${themeEdgeCss}, 0.4)`,
              color: themeHex,
            }}
            className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-[11px] border bg-[var(--surface)] px-3 text-xs font-semibold whitespace-nowrap transition-opacity hover:opacity-85"
          >
            <Sparkles className="size-3.5 shrink-0" />
            <span>Générer par IA</span>
          </button>

          <ExpandOnHoverButton
            type="button"
            onClick={openCreateModal}
            icon={<FilePlus2 className="size-3.5" />}
            label="Créer une fiche"
            className={`${primaryCtaCls} min-w-9 px-2.5 hover:px-3.5`}
          />

          <StudioInfoButton
            title="Statistiques des fiches"
            themeMode={themeMode}
            accentHex={themeHex}
            items={[
              {
                label: "Fiches de révision",
                value: `${sheets.length} fiche${sheets.length > 1 ? "s" : ""}`,
                hint: `${stats.subjectsCount} matière${stats.subjectsCount > 1 ? "s" : ""}`,
              },
              {
                label: "Sections structurées",
                value: `${stats.totalSections}`,
                hint: "Synthèses & notions",
              },
              {
                label: "Formules & repères",
                value: `${stats.totalFormulas}`,
                hint: "Encadrés clés",
              },
              {
                label: "Pièges d'examen",
                value: `${stats.totalTraps}`,
                hint: "Points de vigilance",
              },
            ]}
          />
        </div>
      </header>

      {notice && (
        <div className="mx-5 mt-3 flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-4 py-2 text-xs text-[var(--foreground)] sm:mx-7">
          <div className="flex items-center gap-2">
            <Check className="size-3.5" style={{ color: themeHex }} />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="cursor-pointer text-[var(--foreground-faint)] hover:text-[var(--foreground)]"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {/* Main Scrollable Content + Stationary Translucent Right RailToc */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <div
          ref={libraryScrollRef}
          className="no-scrollbar flex-1 space-y-6 overflow-y-auto px-5 py-6 sm:px-7 lg:pr-14"
        >
          {/* Mobile horizontal subject anchors */}
          {groupedSheets.length > 0 && (
            <div className="no-scrollbar flex items-center gap-2 overflow-x-auto lg:hidden">
              {groupedSheets.map((g) => (
                <button
                  key={g.anchorId}
                  type="button"
                  onClick={() => {
                    const el = document.getElementById(g.anchorId);
                    const scroller = libraryScrollRef.current;
                    if (el && scroller) {
                      const top =
                        el.getBoundingClientRect().top -
                        scroller.getBoundingClientRect().top +
                        scroller.scrollTop -
                        16;
                      scroller.scrollTo({ top, behavior: "smooth" });
                    }
                  }}
                  style={{
                    color: g.color,
                    borderColor: `${g.color}55`,
                  }}
                  className="cursor-pointer rounded-xl border bg-[var(--surface)] px-3 py-1 text-xs font-semibold whitespace-nowrap"
                >
                  {g.subject}
                </button>
              ))}
            </div>
          )}

          {/* Subject-Grouped Fiches */}
          {groupedSheets.length === 0 ? (
            <div className="flex min-h-[240px] flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-strong)] p-8 text-center">
              <BookOpenText className="mb-2 size-7 text-[var(--foreground-faint)]" />
              <p className="text-sm font-medium text-[var(--foreground)]">
                Aucune fiche dans cette sélection
              </p>
              <button
                type="button"
                onClick={openCreateModal}
                className={`mt-4 ${primaryCtaCls}`}
              >
                <FilePlus2 className="size-3.5" />
                <span>Créer une fiche</span>
              </button>
            </div>
          ) : (
            <div className="space-y-9 pb-6">
              {groupedSheets.map((group) => (
                <section
                  key={group.subject}
                  id={group.anchorId}
                  className="scroll-mt-6 space-y-4"
                >
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: group.color }}
                    />
                    <h2
                      className="text-sm font-semibold"
                      style={{ color: group.color }}
                    >
                      {group.subject}
                    </h2>
                    <span className="font-mono text-xs text-[var(--foreground-faint)] tabular-nums">
                      {group.items.length}
                    </span>
                    <hr className="h-px flex-1 border-0 bg-[var(--border-subtle)]" />
                  </div>

                  <div className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {group.items.map((sheet) => {
                      const matchedSub = findMatchingSubjectColor(
                        sheet.subject,
                        storedSubjects
                      );
                      const densityPct = computeSheetDensityPercent(sheet);
                      const partsSummary = [
                        `${sheet.sections.length} section${sheet.sections.length > 1 ? "s" : ""}`,
                        sheet.keyFormulas.length > 0
                          ? `${sheet.keyFormulas.length} formule${sheet.keyFormulas.length > 1 ? "s" : ""}`
                          : null,
                        sheet.traps.length > 0
                          ? `${sheet.traps.length} piège${sheet.traps.length > 1 ? "s" : ""}`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" · ");

                      return (
                        <div
                          key={sheet.id}
                          id={slugAnchor("fiche-card", sheet.id)}
                          className="h-full min-w-0 scroll-mt-6"
                        >
                          <CourseDesignCard
                            themeMode={themeMode}
                            themePalette={themePalette}
                            data={{
                              id: sheet.id,
                              colorClass: resolveCardColorClassFromSubjects(
                                sheet.subject,
                                storedSubjects
                              ),
                              customAccentHex: matchedSub?.palette.b1,
                              date: formatSheetDate(
                                sheet.updatedAt ?? sheet.createdAt
                              ),
                              title: sheet.title,
                              description: sheet.summary,
                              precisionsHeading: "Précisions de la fiche",
                              countMetaLabel: "Contenu",
                              difficultyMetaLabel: "Niveau",
                              formatsMetaLabel: "Éléments inclus",
                              editActionLabel: "Modifier la fiche",
                              menuAriaLabel: "Précisions et options de la fiche",
                              cardCountLabel: `${sheet.sections.length} partie${sheet.sections.length > 1 ? "s" : ""}`,
                              difficultyLabel: sheet.level || "Terminale",
                              chapterLabel: sheet.chapter,
                              typesSummary: partsSummary,
                              progressLabel: "Structure de fiche",
                              progressPercent: `${densityPct}%`,
                              progressValue: `${sheet.sections.length} partie${sheet.sections.length > 1 ? "s" : ""}`,
                              actionLabel: "Lire la fiche",
                            }}
                            onCardClick={() =>
                              openWorkspace(sheet, "preview", false)
                            }
                            onStartTraining={() =>
                              openWorkspace(sheet, "preview", false)
                            }
                            secondaryActionLabel="Télécharger"
                            secondaryActionIcon={<Download className="size-3.5" />}
                            onSecondaryAction={() => openSingleSheetExport(sheet)}
                            onEdit={() => openWorkspace(sheet, "write", false)}
                            onExport={() => openSingleSheetExport(sheet)}
                            onDelete={() => setDeleteTargetSheet(sheet)}
                          />
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>

        {groupedSheets.length > 0 && (
          <CollapsibleRailToc
            items={tocItems}
            containerRef={libraryScrollRef}
            offset={24}
            title="Fiches"
            accentHex={themeHex}
          />
        )}
      </div>

      {/* AI SHEET GENERATION MODAL */}
      {aiModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => !aiLoading && setAiModalOpen(false)}
        >
          <form
            onSubmit={handleGenerateAiSheet}
            onClick={(e) => e.stopPropagation()}
            className="flex w-full max-w-lg flex-col gap-4 rounded-[24px] border border-[var(--border-strong)] bg-[var(--surface)] p-6 text-[var(--foreground)] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="size-4" style={{ color: themeHex }} />
                <h3 className="text-base font-bold">
                  Générer une fiche de révision par IA
                </h3>
              </div>
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => setAiModalOpen(false)}
                className="cursor-pointer rounded-full p-1 text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)]"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--foreground-muted)]">
                  Matière
                </label>
                <select
                  value={aiSubject}
                  onChange={(e) => setAiSubject(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-xs text-[var(--foreground)] focus:outline-none"
                >
                  {subjectOptions.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--foreground-muted)]">
                  Niveau
                </label>
                <input
                  type="text"
                  value={aiLevel}
                  onChange={(e) => setAiLevel(e.target.value)}
                  placeholder="Terminale"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-xs text-[var(--foreground)] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--foreground-muted)]">
                Chapitre ou notion
              </label>
              <input
                type="text"
                value={aiChapter}
                onChange={(e) => setAiChapter(e.target.value)}
                placeholder="Ex. Intégrales et primitives, Guerre froide…"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-xs text-[var(--foreground)] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--foreground-muted)]">
                Notes de cours ou consignes (optionnel)
              </label>
              <textarea
                rows={4}
                value={aiSourceText}
                onChange={(e) => setAiSourceText(e.target.value)}
                placeholder="Colle un extrait de cours ou précise ce que la fiche doit couvrir..."
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-xs text-[var(--foreground)] focus:outline-none"
              />
            </div>

            {aiError && (
              <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
                {aiError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => setAiModalOpen(false)}
                className="cursor-pointer rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium text-[var(--foreground)]"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={aiLoading}
                className={primaryCtaCls}
              >
                {aiLoading ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    <span>Génération…</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="size-3.5" />
                    <span>Générer la fiche</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      <FullscreenSheetWorkspace
        open={Boolean(workspaceSheet)}
        sheet={workspaceSheet?.sheet ?? null}
        isNew={workspaceSheet?.isNew ?? false}
        initialMode={workspaceSheet?.initialMode ?? "write"}
        subjectOptions={subjectOptions}
        storedSubjects={storedSubjects}
        themePalette={themePalette}
        themeMode={themeMode}
        onClose={() => setWorkspaceSheet(null)}
        onSave={handleSaveSheetFromWorkspace}
        onRequestDownload={(s, el) => openSingleSheetExport(s, el)}
        onDelete={handleDeleteSheet}
      />

      <DeleteFileConfirmModal
        open={Boolean(deleteTargetSheet)}
        fileName={deleteTargetSheet?.title}
        onCancel={() => setDeleteTargetSheet(null)}
        onConfirm={() => {
          if (deleteTargetSheet) {
            handleDeleteSheet(deleteTargetSheet.id);
          }
        }}
      />

      <DocumentDownloadModal
        open={Boolean(exportTarget)}
        documentData={exportTarget?.doc ?? null}
        formats={exportTarget?.formats ?? []}
        accentHex={themeHex}
        onClose={() => setExportTarget(null)}
      />

      <MathFormulaModal
        open={mathVocabOpen}
        accentHex={themeHex}
        insertButtonLabel={aiModalOpen ? "Insèrer" : "Copier la formule"}
        onClose={() => setMathVocabOpen(false)}
        onInsert={(latexVal, displayModeVal) => {
          const snippet = displayModeVal
            ? `\n$$\n${latexVal}\n$$\n`
            : `$${latexVal}$`;
          if (aiModalOpen) {
            setAiSourceText((prev) => (prev ? `${prev} ${snippet}` : snippet));
          } else {
            void navigator.clipboard?.writeText(snippet).catch(() => {});
            setNotice(`Formule copiée dans le presse-papiers : ${snippet}`);
            setMathVocabOpen(false);
          }
        }}
      />
    </div>
  );
}

export default RevisionSheetsStudio;
