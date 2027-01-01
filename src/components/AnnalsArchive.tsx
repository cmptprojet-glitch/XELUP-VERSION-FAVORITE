"use client";

import { useEffect, useMemo, useState } from "react";
import { ScientificMarkdown } from "./ScientificMarkdown";
import {
  AlertTriangle,
  Archive,
  Bookmark,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Download,
  FileText,
  Folder,
  FolderPlus,
  Layers,
  Lightbulb,
  Loader2,
  Play,
  Presentation,
  ShieldCheck,
  Sparkles,
  Timer,
  X,
} from "lucide-react";
import { ExpandingSearch, type ExpandingSearchItem } from "./ui/expanding-search";
import { ExpandOnHoverButton } from "./ui/ExpandOnHoverButton";
import { apiFetch } from "../lib/requestGuard";
import {
  dispatchOpenInTableau,
  useAcademicPreferences,
  useAutoSanctuary,
} from "../lib/pedagogicalEngine";
import {
  getThemeActionColors,
  SIDEBAR_THEME_PRESETS,
  type SidebarThemePalette,
} from "../types/sidebarTheme";
import { type ColorThemeMode } from "../types/themeMode";
import {
  ANNAL_DIFFICULTIES,
  ANNAL_LEVELS,
  ANNAL_SUBJECTS,
  ANNALS_CATALOG,
  loadGeneratedAnnals,
  loadSavedAnnalIds,
  saveGeneratedAnnals,
  saveSavedAnnalIds,
  type AnnalDifficulty,
  type AnnalLevel,
  type AnnalResource,
  type AnnalResourceType,
} from "../data/annalsCatalog";
import { addCourseDocumentToSubject, loadSubjects } from "../lib/subjectsStore.ts";
import { ShelfFolderIcon, type FolderColorPalette } from "./shelf/ShelfFolderIcon";
import { DocumentDownloadModal } from "./DocumentDownloadModal";
import { type FormatFileProps } from "./ui/file-card-collections";
import {
  inferSmartFormatsForDocument,
  sanitizeFileName,
  type ExportableDocument,
} from "../lib/documentExport";

export interface AnnalsArchiveProps {
  themePalette?: SidebarThemePalette;
  themeMode?: ColorThemeMode;
  onAddCourseToSubjects?: (payload: {
    subjectName: string;
    name: string;
    summary: string;
    chapterTitle?: string;
  }) => void;
  onLaunchPomodoro?: (task: string, minutes: number) => void;
  onGenerateFlashcards?: (payload: {
    subjectName: string;
    chapterTitle: string;
    sourceText: string;
  }) => void;
  onAwardXp?: (amount: number) => void;
}

const RESOURCE_TABS: Array<{
  id: AnnalResourceType | "all";
  label: string;
}> = [
  { id: "all", label: "Tout" },
  { id: "exam", label: "Sujets d'examen" },
  { id: "exercise", label: "Exercices corrigés" },
];

const FALLBACK_FOLDER_PALETTES: FolderColorPalette[] = [
  {
    b1: "#38bdf8",
    b2: "#0369a1",
    f1: "#bae6fd",
    f2: "#38bdf8",
    glow: "#38bdf8",
    accent: "#7dd3fc",
  },
  {
    b1: "#fb923c",
    b2: "#c2410c",
    f1: "#fed7aa",
    f2: "#fb923c",
    glow: "#fb923c",
    accent: "#fdba74",
  },
  {
    b1: "#2fb48c",
    b2: "#166b54",
    f1: "#b4f8e0",
    f2: "#4dd1a7",
    glow: "#49e3b4",
    accent: "#7cebc6",
  },
  {
    b1: "#fb7185",
    b2: "#9f1239",
    f1: "#fecdd3",
    f2: "#fb7185",
    glow: "#fda4af",
    accent: "#fda4af",
  },
  {
    b1: "#8b5cf6",
    b2: "#4c1d95",
    f1: "#ddd6fe",
    f2: "#8b5cf6",
    glow: "#a78bfa",
    accent: "#c4b5fd",
  },
  {
    b1: "#eab308",
    b2: "#854d0e",
    f1: "#fef08a",
    f2: "#eab308",
    glow: "#facc15",
    accent: "#fde047",
  },
  {
    b1: "#06b6d4",
    b2: "#155e75",
    f1: "#a5f3fc",
    f2: "#22d3ee",
    glow: "#22d3ee",
    accent: "#67e8f9",
  },
];

function difficultyTextTone(diff: AnnalDifficulty, isLight: boolean): string {
  switch (diff) {
    case "Fondamental":
      return isLight ? "text-emerald-700" : "text-emerald-400";
    case "Intermédiaire":
      return isLight ? "text-sky-700" : "text-sky-400";
    case "Avancé":
      return isLight ? "text-amber-700" : "text-amber-400";
    case "Élite":
      return isLight ? "text-rose-700" : "text-rose-400";
  }
}

function resourceTypeLabel(type: AnnalResourceType): string {
  return type === "exam" ? "Examen" : "Exercice";
}

function AnnalMarkdown({
  text,
  className = "text-sm leading-relaxed text-[var(--foreground)]",
}: {
  text: string;
  className?: string;
}) {
  return (
    <ScientificMarkdown content={text} compact className={className} />
  );
}

export function AnnalsArchive({
  themePalette,
  themeMode = "dark",
  onAddCourseToSubjects,
  onLaunchPomodoro,
  onGenerateFlashcards,
  onAwardXp,
}: AnnalsArchiveProps) {
  const isLight = themeMode === "light";
  const resolvedPalette = themePalette ?? SIDEBAR_THEME_PRESETS.orange;
  const themeColors = getThemeActionColors(resolvedPalette, themeMode);
  const accentHex = themeColors.accentHex;
  const accentRgb = themeColors.edgeCss;

  const [generatedItems, setGeneratedItems] = useState<AnnalResource[]>(() =>
    loadGeneratedAnnals()
  );
  const [savedIds, setSavedIds] = useState<string[]>(() => loadSavedAnnalIds());

  // Progressive Document-Repository Navigation
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const [selectedLevel, setSelectedLevel] = useState<AnnalLevel | null>(null);
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [selectedUniversity, setSelectedUniversity] = useState<string | null>(
    null
  );
  const [selectedDifficulty, setSelectedDifficulty] =
    useState<AnnalDifficulty | null>(null);
  const [selectedResourceId, setSelectedResourceId] = useState<string | null>(
    null
  );

  // Secondary repository search & saved mode
  const [searchQuery, setSearchQuery] = useState("");
  const [onlySaved, setOnlySaved] = useState(false);
  const [activeTab, setActiveTab] = useState<AnnalResourceType | "all">("all");

  // Document reader state
  const [showCorrection, setShowCorrection] = useState(false);
  const [readerSection, setReaderSection] = useState<"correction" | "method">(
    "correction"
  );

  // 3-phase Exam Simulator state
  const academicPrefs = useAcademicPreferences();
  const [simulatorActive, setSimulatorActive] = useState(false);
  const [simulatorPhase, setSimulatorPhase] = useState<1 | 2 | 3>(1);
  const [cadrageGivens, setCadrageGivens] = useState("");
  const [cadrageMethod, setCadrageMethod] = useState("");
  const [showCadrageGuide, setShowCadrageGuide] = useState(false);
  const [draftSolution, setDraftSolution] = useState("");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2>(0);
  const [rubricLoading, setRubricLoading] = useState(false);
  const [rubricData, setRubricData] = useState<{
    cadrageGuide: {
      givens: string[];
      unknowns: string[];
      recommendedMethod: string;
    };
    hint1: string;
    hint2: string;
    gradingRubric: Array<{
      criterion: string;
      points: string;
      expectation: string;
    }>;
    juryTraps: string[];
  } | null>(null);
  const [checkedCriteria, setCheckedCriteria] = useState<
    Record<number, boolean>
  >({});

  // Feedback & AI Similar Exercise state
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [isGeneratingSimilar, setIsGeneratingSimilar] = useState(false);
  const [similarError, setSimilarError] = useState<string | null>(null);
  const [exportTarget, setExportTarget] = useState<{
    doc: ExportableDocument;
    formats: FormatFileProps[];
  } | null>(null);

  const formatTimerClock = (totalSec: number): string => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  };

  useEffect(() => {
    setSimulatorActive(false);
    setSimulatorPhase(1);
    setCadrageGivens("");
    setCadrageMethod("");
    setShowCadrageGuide(false);
    setDraftSolution("");
    setElapsedSeconds(0);
    setHintLevel(0);
    setRubricData(null);
    setCheckedCriteria({});
  }, [selectedResourceId]);

  useEffect(() => {
    if (!simulatorActive || simulatorPhase !== 2) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [simulatorActive, simulatorPhase]);

  const openResourceExportModal = (res: AnnalResource) => {
    const markdown = [
      `# ${res.title}`,
      `**Matière :** ${res.subject} · **Niveau :** ${res.level} · **Programme :** ${res.year} · **Épreuve :** ${res.university} · **Difficulté :** ${res.difficulty}`,
      "",
      "## Énoncé",
      res.statement,
      "",
      "## Méthode",
      res.method,
      "",
      "## Corrigé détaillé",
      res.correction,
      res.examinerTraps.length > 0
        ? `\n## Pièges fréquents\n${res.examinerTraps.map((t) => `- ${t}`).join("\n")}`
        : "",
    ]
      .filter(Boolean)
      .join("\n\n");

    const doc: ExportableDocument = {
      title: res.title,
      subtitle: `${res.subject} · ${res.university} (${res.year})`,
      category: "Annale & Corrigé",
      content: markdown,
      markdown,
    };
    setExportTarget({
      doc,
      formats: inferSmartFormatsForDocument(doc, "prose"),
    });
  };

  const openSubjectAnnalsBundle = (subjectName: string) => {
    const docs = allItems.filter((item) => item.subject === subjectName);
    if (docs.length === 0) return;
    const bundleFiles = docs.map((res, idx) => ({
      name: `${String(idx + 1).padStart(2, "0")}_${res.year}_${sanitizeFileName(res.title)}.md`,
      content: `# ${res.title}\n\n## Énoncé\n${res.statement}\n\n## Corrigé\n${res.correction}`,
    }));
    const combinedMd = docs
      .map(
        (res) =>
          `# ${res.title} (${res.year} · ${res.university})\n\n${res.statement}\n\n### Corrigé\n${res.correction}`
      )
      .join("\n\n---\n\n");

    const doc: ExportableDocument = {
      title: `Annales - ${subjectName}`,
      subtitle: `${docs.length} sujet(s) et corrigé(s)`,
      category: "Pack d'annales",
      content: combinedMd,
      markdown: combinedMd,
      bundleFiles,
    };
    setExportTarget({
      doc,
      formats: inferSmartFormatsForDocument(doc, "bundle"),
    });
  };

  const allItems = useMemo(
    () => [...generatedItems, ...ANNALS_CATALOG],
    [generatedItems]
  );

  const storedSubjects = useMemo(() => loadSubjects(), []);

  useEffect(() => {
    saveSavedAnnalIds(savedIds);
  }, [savedIds]);

  useEffect(() => {
    saveGeneratedAnnals(generatedItems);
  }, [generatedItems]);

  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(null), 3200);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  const subjectCards = useMemo(() => {
    const orderedSubjects = Array.from(
      new Set([...ANNAL_SUBJECTS, ...allItems.map((i) => i.subject)])
    );
    return orderedSubjects.map((subject, idx) => {
      const docs = allItems.filter((i) => i.subject === subject);
      const norm = subject.toLowerCase();
      const matchedFolder = storedSubjects.find(
        (s) =>
          s.name.toLowerCase() === norm ||
          s.name.toLowerCase().includes(norm) ||
          norm.includes(s.name.toLowerCase())
      );
      const palette =
        matchedFolder?.palette ??
        FALLBACK_FOLDER_PALETTES[idx % FALLBACK_FOLDER_PALETTES.length];
      const years = Array.from(new Set(docs.map((d) => d.year))).sort(
        (a, b) => b - a
      );
      const levels = Array.from(new Set(docs.map((d) => d.level)));
      return {
        subject,
        palette,
        docs,
        count: docs.length,
        yearsRange:
          years.length > 1
            ? `${years[years.length - 1]}–${years[0]}`
            : years[0]
              ? String(years[0])
              : "Archive",
        levelsCount: levels.length,
      };
    });
  }, [allItems, storedSubjects]);

  // Items matching the current subject & progressive path
  const subjectScopedItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allItems.filter((item) => {
      if (selectedSubject && item.subject !== selectedSubject) return false;
      if (activeTab !== "all" && item.resourceType !== activeTab) return false;
      if (selectedLevel && item.level !== selectedLevel) return false;
      if (selectedYear && item.year !== selectedYear) return false;
      if (selectedUniversity && item.university !== selectedUniversity)
        return false;
      if (selectedDifficulty && item.difficulty !== selectedDifficulty)
        return false;
      if (onlySaved && !savedIds.includes(item.id)) return false;
      if (q) {
        const hay =
          `${item.title} ${item.subject} ${item.university} ${item.level} ${item.statement}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    allItems,
    selectedSubject,
    activeTab,
    selectedLevel,
    selectedYear,
    selectedUniversity,
    selectedDifficulty,
    onlySaved,
    savedIds,
    searchQuery,
  ]);

  // Progressive next-level folders (one classification axis shown at a time)
  const activeClassificationTier = useMemo(() => {
    if (!selectedSubject) return null;

    if (!selectedLevel) {
      const counts = new Map<AnnalLevel, number>();
      subjectScopedItems.forEach((i) =>
        counts.set(i.level, (counts.get(i.level) ?? 0) + 1)
      );
      const options = ANNAL_LEVELS.filter((lvl) => (counts.get(lvl) ?? 0) > 0);
      if (options.length === 0) return null;
      return {
        kind: "level" as const,
        label: "Niveau",
        options: options.map((lvl) => ({
          key: lvl,
          label: lvl,
          count: counts.get(lvl) ?? 0,
        })),
      };
    }

    if (!selectedYear) {
      const counts = new Map<number, number>();
      subjectScopedItems.forEach((i) =>
        counts.set(i.year, (counts.get(i.year) ?? 0) + 1)
      );
      const years = Array.from(counts.keys()).sort((a, b) => b - a);
      if (years.length === 0) return null;
      return {
        kind: "year" as const,
        label: "Année",
        options: years.map((y) => ({
          key: String(y),
          label: `Programme ${y}`,
          value: y,
          count: counts.get(y) ?? 0,
        })),
      };
    }

    if (!selectedUniversity) {
      const counts = new Map<string, number>();
      subjectScopedItems.forEach((i) =>
        counts.set(i.university, (counts.get(i.university) ?? 0) + 1)
      );
      const unis = Array.from(counts.keys());
      if (unis.length === 0) return null;
      return {
        kind: "university" as const,
        label: "Type d'épreuve",
        options: unis.map((u) => ({
          key: u,
          label: u,
          count: counts.get(u) ?? 0,
        })),
      };
    }

    if (!selectedDifficulty) {
      const counts = new Map<AnnalDifficulty, number>();
      subjectScopedItems.forEach((i) =>
        counts.set(i.difficulty, (counts.get(i.difficulty) ?? 0) + 1)
      );
      const diffs = ANNAL_DIFFICULTIES.filter((d) => (counts.get(d) ?? 0) > 0);
      if (diffs.length === 0) return null;
      return {
        kind: "difficulty" as const,
        label: "Difficulté",
        options: diffs.map((d) => ({
          key: d,
          label: d,
          count: counts.get(d) ?? 0,
        })),
      };
    }

    return null;
  }, [
    selectedSubject,
    selectedLevel,
    selectedYear,
    selectedUniversity,
    selectedDifficulty,
    subjectScopedItems,
  ]);

  const selectedResource = useMemo(() => {
    if (!selectedResourceId) return null;
    return allItems.find((i) => i.id === selectedResourceId) ?? null;
  }, [allItems, selectedResourceId]);

  useAutoSanctuary(
    Boolean(selectedResource && simulatorActive && simulatorPhase === 2),
    selectedResource
      ? {
          id: `annale-${selectedResource.id}`,
          source: "annale",
          title: selectedResource.title,
          subject: selectedResource.subject,
          subtitle: "Simulateur d'épreuve · Résolution chronométrée",
        }
      : null
  );

  const ensureRubricLoaded = async (resItem: AnnalResource) => {
    if (rubricData || rubricLoading) return;
    setRubricLoading(true);
    try {
      const resp = await apiFetch("/api/annals/rubric", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: resItem.title,
          subject: resItem.subject,
          level: resItem.level,
          academicTier: academicPrefs.academicTier,
          statement: resItem.statement,
          method: resItem.method,
          correction: resItem.correction,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        throw new Error(json?.error || "Barème indisponible");
      }
      setRubricData({
        cadrageGuide: {
          givens: Array.isArray(json?.cadrageGuide?.givens)
            ? json.cadrageGuide.givens.map(String)
            : ["Identifier toutes les données numériques et conditions du sujet."],
          unknowns: Array.isArray(json?.cadrageGuide?.unknowns)
            ? json.cadrageGuide.unknowns.map(String)
            : ["Formuler clairement l'objectif exact de chaque question."],
          recommendedMethod:
            typeof json?.cadrageGuide?.recommendedMethod === "string" &&
            json.cadrageGuide.recommendedMethod.trim()
              ? json.cadrageGuide.recommendedMethod.trim()
              : resItem.method,
        },
        hint1:
          typeof json?.hint1 === "string" && json.hint1.trim()
            ? json.hint1.trim()
            : "Commence par lister les grandeurs connues et la relation ou le théorème qui relie les hypothèses à la question.",
        hint2:
          typeof json?.hint2 === "string" && json.hint2.trim()
            ? json.hint2.trim()
            : resItem.method,
        gradingRubric:
          Array.isArray(json?.gradingRubric) && json.gradingRubric.length > 0
            ? json.gradingRubric.map(
                (r: { criterion?: unknown; points?: unknown; expectation?: unknown }) => ({
                  criterion: String(r.criterion || "Critère d'évaluation"),
                  points: String(r.points || "4 pts"),
                  expectation: String(r.expectation || "Justification attendue."),
                })
              )
            : [
                {
                  criterion: "Cadrage des hypothèses et notations",
                  points: "5 pts",
                  expectation: "Énoncer le cadre d'application et vérifier les conditions.",
                },
                {
                  criterion: "Rigueur du raisonnement",
                  points: "8 pts",
                  expectation: resItem.method.slice(0, 180),
                },
                {
                  criterion: "Exactitude du résultat & unités",
                  points: "4 pts",
                  expectation: "Conclusion explicite, homogène et interprétée.",
                },
                {
                  criterion: "Vigilance sur les pièges classiques",
                  points: "3 pts",
                  expectation: resItem.examinerTraps[0] || "Contrôle des cas limites.",
                },
              ],
        juryTraps:
          Array.isArray(json?.juryTraps) && json.juryTraps.length > 0
            ? json.juryTraps.map(String)
            : resItem.examinerTraps,
      });
    } catch {
      setRubricData({
        cadrageGuide: {
          givens: ["Relever les données de l'énoncé et leur domaine de validité."],
          unknowns: ["Clarifier l'inconnue principale de chaque étape."],
          recommendedMethod: resItem.method,
        },
        hint1:
          "Vérifie d'abord les hypothèses d'entrée avant de choisir la méthode de résolution.",
        hint2: resItem.method,
        gradingRubric: [
          {
            criterion: "Hypothèses & modélisation",
            points: "6 pts",
            expectation: "Poser le cadre mathématique ou conceptuel sans ambiguïté.",
          },
          {
            criterion: "Développement & étapes clés",
            points: "10 pts",
            expectation: "Justifier chaque transition majeure.",
          },
          {
            criterion: "Conclusion & pièges évités",
            points: "4 pts",
            expectation:
              resItem.examinerTraps[0] || "Vérifier l'homogénéité et les cas limites.",
          },
        ],
        juryTraps: resItem.examinerTraps,
      });
    } finally {
      setRubricLoading(false);
    }
  };

  const annalSearchItems = useMemo<ExpandingSearchItem[]>(() => {
    const scope = selectedSubject
      ? allItems.filter((i) => i.subject === selectedSubject)
      : allItems;
    return scope.map((item) => ({
      id: item.id,
      label: item.title,
      description: `${item.subject} · ${item.level} · ${item.year} · ${item.university}`,
      group: item.subject,
      badge: item.difficulty,
      keywords: [item.university, item.method, item.statement, item.resourceType],
    }));
  }, [allItems, selectedSubject]);

  const handleOpenSubject = (subject: string) => {
    setSelectedSubject(subject);
    setSelectedLevel(null);
    setSelectedYear(null);
    setSelectedUniversity(null);
    setSelectedDifficulty(null);
    setSelectedResourceId(null);
    setActiveTab("all");
  };

  const handleBackNavigation = () => {
    if (selectedResourceId) {
      setSelectedResourceId(null);
      setShowCorrection(false);
      setSimilarError(null);
      return;
    }
    if (selectedDifficulty) {
      setSelectedDifficulty(null);
      return;
    }
    if (selectedUniversity) {
      setSelectedUniversity(null);
      return;
    }
    if (selectedYear) {
      setSelectedYear(null);
      return;
    }
    if (selectedLevel) {
      setSelectedLevel(null);
      return;
    }
    if (selectedSubject) {
      setSelectedSubject(null);
      return;
    }
    if (onlySaved) {
      setOnlySaved(false);
    }
  };

  const handleToggleSave = (id: string) => {
    setSavedIds((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((x) => x !== id) : [id, ...prev];
      setToastMsg(
        exists
          ? "Ressource retirée des favoris."
          : "Annale sauvegardée dans tes favoris."
      );
      return next;
    });
  };

  const handleAddToCourses = (item: AnnalResource) => {
    const formattedSummary = [
      `## ${item.title}`,
      `**Niveau :** ${item.level} · **Programme :** ${item.year} · **Épreuve :** ${item.university} · **Difficulté :** ${item.difficulty}`,
      "",
      "### Énoncé",
      item.statement,
      "",
      "### Méthode de résolution",
      item.method,
      "",
      "### Corrigé détaillé",
      item.correction,
      "",
      "### Pièges des examinateurs",
      ...item.examinerTraps.map((t) => `- ${t}`),
    ].join("\n");

    if (onAddCourseToSubjects && item.resourceType !== "exercise") {
      onAddCourseToSubjects({
        subjectName: item.subject,
        name: `[Entraînement] ${item.title}`,
        summary: formattedSummary,
        chapterTitle: "Annales & Ressources importées",
      });
    } else {
      addCourseDocumentToSubject(item.subject, {
        name: `[Entraînement] ${item.title}`,
        summary: formattedSummary,
        fileExtension: item.resourceType === "exercise" ? "EXO" : "ANNALE",
        chapterTitle: "Annales & Ressources importées",
        kind: item.resourceType === "exercise" ? "exercise" : "course",
      });
    }
    setToastMsg(
      item.resourceType === "exercise"
        ? `Exercice ajouté dans « ${item.subject} → Annales & Ressources importées → Exercices »`
        : `Ajouté dans « ${item.subject} → Annales & Ressources importées »`
    );
  };

  const handleGenerateSimilar = async (item: AnnalResource) => {
    setSimilarError(null);
    setIsGeneratingSimilar(true);
    try {
      const res = await apiFetch("/api/annals/similar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: item.title,
          subject: item.subject,
          level: item.level,
          difficulty: item.difficulty,
          statement: item.statement,
          method: item.method,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Échec de génération de l'exercice.");
      }
      const created: AnnalResource = {
        id: `ann-ai-${Date.now()}`,
        title:
          typeof data.title === "string" && data.title.trim()
            ? data.title.trim()
            : `Variante IA · ${item.title}`,
        level: item.level,
        year: 2025,
        university: "Générateur IA",
        subject: item.subject,
        difficulty: item.difficulty,
        resourceType: "exercise",
        durationLabel: item.durationLabel,
        statement: String(data.statement ?? ""),
        correction: String(data.correction ?? ""),
        method: String(data.method ?? ""),
        examinerTraps: Array.isArray(data.examinerTraps)
          ? data.examinerTraps.map(String)
          : ["Vérifier chaque hypothèse d'existence avant de conclure."],
        isAiGenerated: true,
      };
      setGeneratedItems((prev) => [created, ...prev]);
      setSelectedSubject(created.subject);
      setSelectedLevel(null);
      setSelectedYear(null);
      setSelectedUniversity(null);
      setSelectedDifficulty(null);
      setSelectedResourceId(created.id);
      setShowCorrection(false);
      onAwardXp?.(25);
      setToastMsg(
        "Exercice similaire généré avec corrigé et pièges (+25 XP) !"
      );
    } catch (err) {
      setSimilarError(
        err instanceof Error
          ? err.message
          : "Erreur réseau lors de la génération."
      );
    } finally {
      setIsGeneratingSimilar(false);
    }
  };

  const parseDurationMinutes = (label: string): number => {
    const hourMatch = label.match(/(\d+)\s*h\s*(\d+)?/i);
    if (hourMatch) {
      const h = Number(hourMatch[1]) || 0;
      const m = Number(hourMatch[2]) || 0;
      return Math.min(90, Math.max(25, h * 60 + m));
    }
    const minMatch = label.match(/(\d+)\s*min/i);
    if (minMatch) return Math.min(90, Math.max(15, Number(minMatch[1]) || 25));
    return 25;
  };

  const isGlobalSearchOrSaved =
    !selectedSubject && (Boolean(searchQuery.trim()) || onlySaved);
  const canNavigateUp = Boolean(
    selectedResourceId ||
      selectedDifficulty ||
      selectedUniversity ||
      selectedYear ||
      selectedLevel ||
      selectedSubject ||
      onlySaved
  );

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[var(--background)] text-[var(--foreground)]">
      {/* Header Bar with Document Repository Breadcrumb */}
      <header className="shrink-0 border-b border-[var(--border-subtle)] bg-[var(--surface)]/85 px-5 pt-16 pb-3.5 backdrop-blur-md sm:px-8 md:pt-5">
        <div className="mx-auto flex max-w-6xl flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              {canNavigateUp && (
                <button
                  type="button"
                  onClick={handleBackNavigation}
                  aria-label="Retour"
                  className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 text-xs font-medium text-[var(--foreground)] transition-colors hover:opacity-85"
                >
                  <ChevronLeft className="size-3.5" />
                  <span>Retour</span>
                </button>
              )}

              <div className="min-w-0">
                <h1 className="truncate text-lg font-semibold tracking-tight text-[var(--foreground)] sm:text-xl">
                  {selectedResource
                    ? selectedResource.title
                    : selectedSubject
                      ? selectedSubject
                      : onlySaved
                        ? "Sujets sauvegardés"
                        : "Sujets type examen"}
                </h1>

                {/* Hierarchical Repository Breadcrumb */}
                <nav
                  aria-label="Chemin d'archive"
                  className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-[var(--foreground-muted)]"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSubject(null);
                      setSelectedLevel(null);
                      setSelectedYear(null);
                      setSelectedUniversity(null);
                      setSelectedDifficulty(null);
                      setSelectedResourceId(null);
                      setOnlySaved(false);
                    }}
                    className={`cursor-pointer transition-colors hover:text-[var(--foreground)] ${
                      !selectedSubject ? "font-medium text-[var(--foreground)]" : ""
                    }`}
                  >
                    Annales
                  </button>

                  {selectedSubject && (
                    <>
                      <ChevronRight className="size-3 opacity-60" />
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedLevel(null);
                          setSelectedYear(null);
                          setSelectedUniversity(null);
                          setSelectedDifficulty(null);
                          setSelectedResourceId(null);
                        }}
                        className={`cursor-pointer transition-colors hover:text-[var(--foreground)] ${
                          !selectedLevel && !selectedResourceId
                            ? "font-medium text-[var(--foreground)]"
                            : ""
                        }`}
                      >
                        {selectedSubject}
                      </button>
                    </>
                  )}

                  {selectedLevel && (
                    <>
                      <ChevronRight className="size-3 opacity-60" />
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedYear(null);
                          setSelectedUniversity(null);
                          setSelectedDifficulty(null);
                          setSelectedResourceId(null);
                        }}
                        className={`cursor-pointer transition-colors hover:text-[var(--foreground)] ${
                          !selectedYear && !selectedResourceId
                            ? "font-medium text-[var(--foreground)]"
                            : ""
                        }`}
                      >
                        {selectedLevel}
                      </button>
                    </>
                  )}

                  {selectedYear && (
                    <>
                      <ChevronRight className="size-3 opacity-60" />
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedUniversity(null);
                          setSelectedDifficulty(null);
                          setSelectedResourceId(null);
                        }}
                        className={`cursor-pointer transition-colors hover:text-[var(--foreground)] ${
                          !selectedUniversity && !selectedResourceId
                            ? "font-medium text-[var(--foreground)]"
                            : ""
                        }`}
                      >
                        {selectedYear}
                      </button>
                    </>
                  )}

                  {selectedUniversity && (
                    <>
                      <ChevronRight className="size-3 opacity-60" />
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDifficulty(null);
                          setSelectedResourceId(null);
                        }}
                        className={`cursor-pointer transition-colors hover:text-[var(--foreground)] ${
                          !selectedDifficulty && !selectedResourceId
                            ? "font-medium text-[var(--foreground)]"
                            : ""
                        }`}
                      >
                        {selectedUniversity}
                      </button>
                    </>
                  )}

                  {selectedDifficulty && (
                    <>
                      <ChevronRight className="size-3 opacity-60" />
                      <button
                        type="button"
                        onClick={() => setSelectedResourceId(null)}
                        className={`cursor-pointer transition-colors hover:text-[var(--foreground)] ${
                          !selectedResourceId
                            ? "font-medium text-[var(--foreground)]"
                            : ""
                        }`}
                      >
                        {selectedDifficulty}
                      </button>
                    </>
                  )}

                  {selectedResource && (
                    <>
                      <ChevronRight className="size-3 opacity-60" />
                      <span className="truncate font-medium text-[var(--foreground)]">
                        Document
                      </span>
                    </>
                  )}
                </nav>
                {!selectedResource && (
                  <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-[var(--foreground-muted)]">
                    Sujets d&apos;entraînement corrigés, écrits dans l&apos;esprit des épreuves. Les sujets
                    officiels du bac sont sur{" "}
                    <a
                      href="https://eduscol.education.fr/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline underline-offset-2 hover:text-[var(--foreground)]"
                    >
                      Éduscol
                    </a>
                    .
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!selectedResource && (
                <ExpandingSearch
                  items={annalSearchItems}
                  value={searchQuery}
                  onValueChange={setSearchQuery}
                  onSelect={(item) => {
                    const target = allItems.find((i) => i.id === item.id);
                    if (!target) return;
                    setSelectedSubject(target.subject);
                    setSelectedLevel(target.level);
                    setSelectedYear(target.year);
                    setSelectedUniversity(target.university);
                    setSelectedDifficulty(target.difficulty);
                    setSelectedResourceId(target.id);
                    setShowCorrection(false);
                    setSearchQuery("");
                  }}
                  placeholder={
                    selectedSubject
                      ? `Rechercher en ${selectedSubject}…`
                      : "Rechercher dans les annales…"
                  }
                  emptyText="Aucun sujet ou corrigé trouvé"
                  expandedWidth={330}
                  collapsedWidth={40}
                  anchor="end"
                  themeMode={themeMode}
                  accentRgb={accentRgb}
                  ariaLabel="Rechercher dans les annales"
                />
              )}

              {selectedSubject && !selectedResource && (
                <ExpandOnHoverButton
                  type="button"
                  onClick={() => openSubjectAnnalsBundle(selectedSubject)}
                  icon={<Download className="size-3.5" />}
                  label="Exporter le dossier"
                  className="h-9 min-w-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 text-xs font-medium text-[var(--foreground)] hover:px-3 hover:opacity-85"
                />
              )}

              <button
                type="button"
                onClick={() => {
                  setOnlySaved((v) => !v);
                  setSelectedResourceId(null);
                }}
                style={
                  onlySaved
                    ? {
                        borderColor: `rgba(${accentRgb}, 0.45)`,
                        backgroundColor: `rgba(${accentRgb}, 0.12)`,
                        color: accentHex,
                      }
                    : undefined
                }
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)] transition-colors hover:opacity-85"
              >
                <Bookmark
                  className={`size-3.5 ${onlySaved ? "fill-current" : ""}`}
                />
                <span>Favoris ({savedIds.length})</span>
              </button>
            </div>
          </div>

          {/* Resource Type Switcher inside a Subject Repository */}
          {selectedSubject && !selectedResource && (
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <div className="no-scrollbar flex items-center gap-1 overflow-x-auto">
                {RESOURCE_TABS.map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      style={
                        active
                          ? {
                              backgroundColor: `rgba(${accentRgb}, 0.14)`,
                              color: accentHex,
                            }
                          : undefined
                      }
                      className={`cursor-pointer rounded-lg px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                        active
                          ? "font-semibold"
                          : "text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <span className="font-mono text-xs text-[var(--foreground-muted)] tabular-nums">
                {subjectScopedItems.length} document
                {subjectScopedItems.length > 1 ? "s" : ""}
              </span>
            </div>
          )}
        </div>
      </header>

      {/* Toast Notice */}
      {toastMsg && (
        <div
          role="status"
          style={{ borderColor: `rgba(${accentRgb}, 0.45)` }}
          className="fixed right-6 bottom-6 z-50 flex items-center gap-2 rounded-2xl border bg-[var(--surface)] px-4 py-2.5 text-xs font-medium text-[var(--foreground)] shadow-xl backdrop-blur-md"
        >
          <CheckCircle2 className="size-4" style={{ color: accentHex }} />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Main Content Area */}
      <div className="no-scrollbar flex-1 overflow-y-auto px-5 py-6 sm:px-8">
        <div className="mx-auto max-w-6xl">
          {/* LEVEL 3: FULL DOCUMENT READER */}
          {selectedResource ? (
            <div
              data-edulia-subject={selectedResource.subject}
              data-edulia-topic={selectedResource.title}
              className="mx-auto flex max-w-4xl flex-col gap-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5 sm:p-8"
            >
              {/* Resource Header */}
              <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--foreground-muted)]">
                    <span className="font-semibold" style={{ color: accentHex }}>
                      {selectedResource.subject}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{selectedResource.level}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {selectedResource.year}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-semibold ${difficultyTextTone(
                        selectedResource.difficulty,
                        isLight
                      )}`}
                    >
                      {selectedResource.difficulty}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggleSave(selectedResource.id)}
                    style={
                      savedIds.includes(selectedResource.id)
                        ? {
                            borderColor: `rgba(${accentRgb}, 0.45)`,
                            color: accentHex,
                          }
                        : undefined
                    }
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)] transition-colors hover:opacity-85"
                  >
                    <Bookmark
                      className={`size-3.5 ${
                        savedIds.includes(selectedResource.id)
                          ? "fill-current"
                          : ""
                      }`}
                    />
                    <span>
                      {savedIds.includes(selectedResource.id)
                        ? "Sauvegardée"
                        : "Sauvegarder"}
                    </span>
                  </button>
                </div>

                <h2 className="text-lg font-semibold leading-snug text-[var(--foreground)] sm:text-xl">
                  {selectedResource.title}
                </h2>
                <p className="text-xs text-[var(--foreground-muted)]">
                  {selectedResource.university} · Durée conseillée :{" "}
                  {selectedResource.durationLabel}
                </p>

                {/* Primary Action Bar */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleAddToCourses(selectedResource)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)] transition-colors hover:opacity-85"
                  >
                    <FolderPlus
                      className="size-3.5"
                      style={{ color: accentHex }}
                    />
                    <span>
                      {selectedResource.resourceType === "exercise"
                        ? "Ajouter aux exercices"
                        : "Ajouter au cours"}
                    </span>
                  </button>

                  {onLaunchPomodoro && (
                    <button
                      type="button"
                      onClick={() =>
                        onLaunchPomodoro(
                          `${selectedResource.subject} — ${selectedResource.title}`,
                          parseDurationMinutes(selectedResource.durationLabel)
                        )
                      }
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)] transition-colors hover:opacity-85"
                    >
                      <Timer
                        className="size-3.5"
                        style={{ color: accentHex }}
                      />
                      <span>Pomodoro</span>
                    </button>
                  )}

                  {onGenerateFlashcards && (
                    <button
                      type="button"
                      onClick={() =>
                        onGenerateFlashcards({
                          subjectName: selectedResource.subject,
                          chapterTitle: selectedResource.title,
                          sourceText: `${selectedResource.statement}\n\nMéthode :\n${selectedResource.method}\n\nPièges :\n${selectedResource.examinerTraps.join("\n")}`,
                        })
                      }
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)] transition-colors hover:opacity-85"
                    >
                      <Layers
                        className="size-3.5"
                        style={{ color: accentHex }}
                      />
                      <span>Créer flashcards</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => openResourceExportModal(selectedResource)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)] transition-colors hover:opacity-85"
                  >
                    <Download
                      className="size-3.5"
                      style={{ color: accentHex }}
                    />
                    <span>Télécharger</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const next = !simulatorActive;
                      setSimulatorActive(next);
                      if (next) {
                        setSimulatorPhase(1);
                        void ensureRubricLoaded(selectedResource);
                      }
                    }}
                    style={
                      simulatorActive
                        ? {
                            borderColor: `rgba(${accentRgb}, 0.45)`,
                            backgroundColor: `rgba(${accentRgb}, 0.14)`,
                            color: accentHex,
                          }
                        : undefined
                    }
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      simulatorActive
                        ? ""
                        : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--foreground)] hover:opacity-85"
                    }`}
                  >
                    <ShieldCheck
                      className="size-3.5"
                      style={{ color: accentHex }}
                    />
                    <span>
                      {simulatorActive
                        ? "Quitter le simulateur"
                        : "Simulateur d'épreuve (3 phases)"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      dispatchOpenInTableau({
                        prompt: `Explique pas à pas et schématise la résolution de cette annale (${selectedResource.subject} · ${selectedResource.level}) :\n\n${selectedResource.title}\n\n${selectedResource.statement.slice(0, 1400)}`,
                        title: selectedResource.title,
                        subject: selectedResource.subject,
                        sourceModule: "annale",
                      })
                    }
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)] transition-colors hover:opacity-85"
                  >
                    <Presentation
                      className="size-3.5"
                      style={{ color: accentHex }}
                    />
                    <span>Ouvrir sur le Tableau</span>
                  </button>

                  <button
                    type="button"
                    disabled={isGeneratingSimilar}
                    onClick={() => void handleGenerateSimilar(selectedResource)}
                    style={{
                      backgroundColor: themeColors.buttonBg,
                      color: themeColors.buttonText,
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold shadow-sm transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isGeneratingSimilar ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="size-3.5" />
                    )}
                    <span>
                      {isGeneratingSimilar
                        ? "Génération…"
                        : "Exercice similaire (IA)"}
                    </span>
                  </button>
                </div>

                {similarError && (
                  <div
                    role="alert"
                    className={`rounded-xl border px-3 py-2 text-xs ${
                      isLight
                        ? "border-rose-500/35 bg-rose-500/10 text-rose-700"
                        : "border-rose-500/35 bg-rose-500/10 text-rose-200"
                    }`}
                  >
                    {similarError}
                  </div>
                )}
              </div>

              {simulatorActive ? (
                <div className="space-y-5">
                  {/* Stepper 3 phases */}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {(
                      [
                        { id: 1, label: "1. Cadrage & Stratégie" },
                        { id: 2, label: "2. Résolution chronométrée" },
                        { id: 3, label: "3. Correction & Barème" },
                      ] as const
                    ).map((step) => {
                      const active = simulatorPhase === step.id;
                      return (
                        <button
                          key={step.id}
                          type="button"
                          onClick={() => {
                            setSimulatorPhase(step.id);
                            if (step.id === 3 || step.id === 1) {
                              void ensureRubricLoaded(selectedResource);
                            }
                          }}
                          style={
                            active
                              ? {
                                  borderColor: `rgba(${accentRgb}, 0.5)`,
                                  backgroundColor: `rgba(${accentRgb}, 0.12)`,
                                  color: accentHex,
                                }
                              : undefined
                          }
                          className={`cursor-pointer rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                            active
                              ? ""
                              : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                          }`}
                        >
                          {step.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Statement always visible without spoiler */}
                  <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-5">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--foreground-muted)]">
                        Énoncé d'épreuve
                      </h3>
                      {simulatorPhase === 2 && (
                        <span
                          className="font-mono text-xs font-semibold tabular-nums"
                          style={{ color: accentHex }}
                        >
                          Chrono · {formatTimerClock(elapsedSeconds)}
                        </span>
                      )}
                    </div>
                    <AnnalMarkdown text={selectedResource.statement} />
                  </section>

                  {/* Phase 1: Cadrage */}
                  {simulatorPhase === 1 && (
                    <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-semibold text-[var(--foreground)]">
                            Phase 1 · Cadrage & Stratégie (sans corrigé)
                          </h3>
                          <p className="text-xs text-[var(--foreground-muted)]">
                            Pose d'abord les données, hypothèses et la méthode choisie avant de rédiger.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            void ensureRubricLoaded(selectedResource);
                            setShowCadrageGuide((v) => !v);
                          }}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)] hover:opacity-85"
                        >
                          <Lightbulb className="size-3.5" style={{ color: accentHex }} />
                          <span>
                            {showCadrageGuide
                              ? "Masquer le cadrage type"
                              : "Afficher le cadrage type"}
                          </span>
                        </button>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-medium text-[var(--foreground-muted)]">
                            Données, hypothèses et domaine de validité
                          </label>
                          <textarea
                            rows={4}
                            value={cadrageGivens}
                            onChange={(e) => setCadrageGivens(e.target.value)}
                            placeholder="Ex. Hypothèses du système, notations, conditions limites..."
                            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--foreground)] placeholder:text-[var(--foreground-faint)] focus:border-[var(--border-strong)] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-[var(--foreground-muted)]">
                            Stratégie / théorème / plan pressenti
                          </label>
                          <textarea
                            rows={4}
                            value={cadrageMethod}
                            onChange={(e) => setCadrageMethod(e.target.value)}
                            placeholder="Ex. Appliquer tel théorème puis vérifier l'homogénéité..."
                            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--foreground)] placeholder:text-[var(--foreground-faint)] focus:border-[var(--border-strong)] focus:outline-none"
                          />
                        </div>
                      </div>

                      {showCadrageGuide && (
                        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 text-xs">
                          {rubricLoading && !rubricData ? (
                            <div className="flex items-center gap-2 text-[var(--foreground-muted)]">
                              <Loader2 className="size-3.5 animate-spin" />
                              <span>Préparation du cadrage type…</span>
                            </div>
                          ) : rubricData ? (
                            <div className="space-y-2">
                              <div>
                                <p className="font-semibold text-[var(--foreground)]">
                                  Données & conditions clés
                                </p>
                                <ul className="mt-1 list-disc space-y-1 pl-4 text-[var(--foreground-muted)]">
                                  {rubricData.cadrageGuide.givens.map((g, i) => (
                                    <li key={i}>{g}</li>
                                  ))}
                                </ul>
                              </div>
                              <div>
                                <p className="font-semibold text-[var(--foreground)]">
                                  Objectifs / inconnues
                                </p>
                                <ul className="mt-1 list-disc space-y-1 pl-4 text-[var(--foreground-muted)]">
                                  {rubricData.cadrageGuide.unknowns.map((u, i) => (
                                    <li key={i}>{u}</li>
                                  ))}
                                </ul>
                              </div>
                              <div>
                                <p className="font-semibold text-[var(--foreground)]">
                                  Piste méthodologique
                                </p>
                                <p className="mt-0.5 text-[var(--foreground-muted)]">
                                  {rubricData.cadrageGuide.recommendedMethod}
                                </p>
                              </div>
                            </div>
                          ) : null}
                        </div>
                      )}

                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            void ensureRubricLoaded(selectedResource);
                            setSimulatorPhase(2);
                          }}
                          style={{
                            backgroundColor: themeColors.buttonBg,
                            color: themeColors.buttonText,
                          }}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold shadow-sm hover:opacity-90"
                        >
                          <Play className="size-3.5" />
                          <span>Démarrer la résolution chronométrée</span>
                        </button>
                      </div>
                    </section>
                  )}

                  {/* Phase 2: Timed Resolution */}
                  {simulatorPhase === 2 && (
                    <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-semibold text-[var(--foreground)]">
                            Phase 2 · Résolution active
                          </h3>
                          <p className="text-xs text-[var(--foreground-muted)]">
                            Rédige ton raisonnement complet. Débloque un indice progressif uniquement si tu bloques.
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              void ensureRubricLoaded(selectedResource);
                              setHintLevel((prev) => (prev < 1 ? 1 : prev));
                            }}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)] hover:opacity-85"
                          >
                            <Lightbulb className="size-3.5" style={{ color: accentHex }} />
                            <span>Indice 1 · Amorçage</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void ensureRubricLoaded(selectedResource);
                              setHintLevel(2);
                            }}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)] hover:opacity-85"
                          >
                            <Lightbulb className="size-3.5" style={{ color: accentHex }} />
                            <span>Indice 2 · Structurel</span>
                          </button>
                        </div>
                      </div>

                      {hintLevel >= 1 && (
                        <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5 text-xs">
                          {rubricLoading && !rubricData ? (
                            <span className="text-[var(--foreground-muted)]">
                              Chargement des indices…
                            </span>
                          ) : (
                            <>
                              <div>
                                <span className="font-semibold" style={{ color: accentHex }}>
                                  Indice 1 · Amorçage :{" "}
                                </span>
                                <span className="text-[var(--foreground)]">
                                  {rubricData?.hint1}
                                </span>
                              </div>
                              {hintLevel >= 2 && rubricData?.hint2 && (
                                <div className="border-t border-[var(--border-subtle)] pt-2">
                                  <span className="font-semibold" style={{ color: accentHex }}>
                                    Indice 2 · Structurel :{" "}
                                  </span>
                                  <span className="text-[var(--foreground)]">
                                    {rubricData.hint2}
                                  </span>
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      )}

                      <textarea
                        rows={9}
                        value={draftSolution}
                        onChange={(e) => setDraftSolution(e.target.value)}
                        placeholder="Rédige ici ta démarche, tes calculs intermédiaires et ta conclusion…"
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 text-sm text-[var(--foreground)] placeholder:text-[var(--foreground-faint)] focus:border-[var(--border-strong)] focus:outline-none"
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-[var(--foreground-muted)]">
                          Temps écoulé :{" "}
                          <strong className="font-mono text-[var(--foreground)]">
                            {formatTimerClock(elapsedSeconds)}
                          </strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            void ensureRubricLoaded(selectedResource);
                            setSimulatorPhase(3);
                            onAwardXp?.(20);
                          }}
                          style={{
                            backgroundColor: themeColors.buttonBg,
                            color: themeColors.buttonText,
                          }}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold shadow-sm hover:opacity-90"
                        >
                          <CheckCircle2 className="size-3.5" />
                          <span>Voir le corrigé & barème du jury</span>
                        </button>
                      </div>
                    </section>
                  )}

                  {/* Phase 3: Correction & Barème du Jury */}
                  {simulatorPhase === 3 && (
                    <div className="space-y-5">
                      {draftSolution.trim() && (
                        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
                          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--foreground-muted)]">
                            Ta copie ({formatTimerClock(elapsedSeconds)})
                          </h3>
                          <p className="whitespace-pre-wrap text-xs leading-relaxed text-[var(--foreground)]">
                            {draftSolution}
                          </p>
                        </section>
                      )}

                      {/* Barème analytique du jury */}
                      <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-semibold text-[var(--foreground)]">
                              Barème analytique & auto-évaluation du jury
                            </h3>
                            <p className="text-xs text-[var(--foreground-muted)]">
                              Coche chaque critère maîtrisé ; les critères non cochés pourront être convertis en flashcards.
                            </p>
                          </div>
                          {onGenerateFlashcards && (
                            <button
                              type="button"
                              onClick={() => {
                                const rubricItems = rubricData?.gradingRubric ?? [];
                                const weakPoints = rubricItems
                                  .filter((_, idx) => !checkedCriteria[idx])
                                  .map(
                                    (item) =>
                                      `- ${item.criterion} (${item.points}) : ${item.expectation}`
                                  );
                                const traps =
                                  rubricData?.juryTraps ??
                                  selectedResource.examinerTraps;
                                onGenerateFlashcards({
                                  subjectName: selectedResource.subject,
                                  chapterTitle: `Points à revoir · ${selectedResource.title}`,
                                  sourceText: [
                                    `Sujet : ${selectedResource.title}`,
                                    weakPoints.length > 0
                                      ? `Critères du barème à consolider :\n${weakPoints.join("\n")}`
                                      : `Méthode clé :\n${selectedResource.method}`,
                                    traps.length > 0
                                      ? `Pièges du jury à mémoriser :\n${traps.join("\n")}`
                                      : "",
                                  ]
                                    .filter(Boolean)
                                    .join("\n\n"),
                                });
                                setToastMsg(
                                  "Points à revoir envoyés vers le générateur de flashcards !"
                                );
                              }}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--foreground)] hover:opacity-85"
                            >
                              <Layers className="size-3.5" style={{ color: accentHex }} />
                              <span>Convertir mes points à revoir en Flashcards</span>
                            </button>
                          )}
                        </div>

                        {rubricLoading && !rubricData ? (
                          <div className="flex items-center gap-2 py-4 text-xs text-[var(--foreground-muted)]">
                            <Loader2 className="size-4 animate-spin" />
                            <span>Élaboration du barème détaillé du jury…</span>
                          </div>
                        ) : (
                          <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)]">
                            {(rubricData?.gradingRubric ?? []).map((item, idx) => {
                              const acquired = Boolean(checkedCriteria[idx]);
                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() =>
                                    setCheckedCriteria((prev) => ({
                                      ...prev,
                                      [idx]: !prev[idx],
                                    }))
                                  }
                                  className="flex w-full cursor-pointer items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--surface-subtle)]"
                                >
                                  <span
                                    className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded border ${
                                      acquired
                                        ? "border-emerald-500 bg-emerald-500 text-white"
                                        : "border-[var(--border-strong)] bg-[var(--surface)]"
                                    }`}
                                  >
                                    {acquired && <Check className="size-3" />}
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span className="text-xs font-semibold text-[var(--foreground)]">
                                        {item.criterion}
                                      </span>
                                      <span className="font-mono text-[11px] font-semibold text-[var(--foreground-muted)] tabular-nums">
                                        {item.points} · {acquired ? "Acquis" : "À revoir"}
                                      </span>
                                    </div>
                                    <p className="mt-1 text-xs leading-relaxed text-[var(--foreground-muted)]">
                                      {item.expectation}
                                    </p>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </section>

                      {/* Jury traps */}
                      <section className="rounded-2xl border border-amber-500/35 bg-amber-500/8 p-4">
                        <div
                          className={`mb-2.5 flex items-center gap-2 ${
                            isLight ? "text-amber-700" : "text-amber-300"
                          }`}
                        >
                          <AlertTriangle className="size-4 shrink-0" />
                          <h3 className="text-xs font-semibold uppercase tracking-wider">
                            Pièges signalés par le jury
                          </h3>
                        </div>
                        <ul className="space-y-2">
                          {(rubricData?.juryTraps ?? selectedResource.examinerTraps).map(
                            (trap, idx) => (
                              <li key={idx} className="flex items-start gap-2.5">
                                <span
                                  aria-hidden="true"
                                  className="mt-1.5 size-1.5 shrink-0 rounded-full bg-amber-500"
                                />
                                <div className="min-w-0 flex-1">
                                  <AnnalMarkdown
                                    text={trap}
                                    className="text-xs leading-relaxed text-[var(--foreground)]"
                                  />
                                </div>
                              </li>
                            )
                          )}
                        </ul>
                      </section>

                      {/* Corrigé & Méthode */}
                      <div className="space-y-3">
                        <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-0.5">
                          <button
                            type="button"
                            onClick={() => setReaderSection("correction")}
                            className={`cursor-pointer rounded-lg px-3 py-1 text-xs font-medium transition-colors ${
                              readerSection === "correction"
                                ? "bg-[var(--surface)] text-[var(--foreground)] shadow-sm"
                                : "text-[var(--foreground-muted)]"
                            }`}
                          >
                            Corrigé détaillé
                          </button>
                          <button
                            type="button"
                            onClick={() => setReaderSection("method")}
                            className={`cursor-pointer rounded-lg px-3 py-1 text-xs font-medium transition-colors ${
                              readerSection === "method"
                                ? "bg-[var(--surface)] text-[var(--foreground)] shadow-sm"
                                : "text-[var(--foreground-muted)]"
                            }`}
                          >
                            Méthode du jury
                          </button>
                        </div>
                        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-5">
                          <AnnalMarkdown
                            text={
                              readerSection === "correction"
                                ? selectedResource.correction
                                : selectedResource.method
                            }
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {/* Statement */}
                  <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-5">
                    <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--foreground-muted)]">
                      Énoncé
                    </h3>
                    <AnnalMarkdown text={selectedResource.statement} />
                  </section>

                  {/* Examiner Traps — Rendered with full KaTeX + mhchem Math support */}
                  <section className="rounded-2xl border border-amber-500/35 bg-amber-500/8 p-4">
                    <div
                      className={`mb-2.5 flex items-center gap-2 ${
                        isLight ? "text-amber-700" : "text-amber-300"
                      }`}
                    >
                      <AlertTriangle className="size-4 shrink-0" />
                      <h3 className="text-xs font-semibold uppercase tracking-wider">
                        Pièges des examinateurs
                      </h3>
                    </div>
                    <ul className="space-y-2">
                      {selectedResource.examinerTraps.map((trap, idx) => (
                        <li key={idx} className="flex items-start gap-2.5">
                          <span
                            aria-hidden="true"
                            className="mt-1.5 size-1.5 shrink-0 rounded-full bg-amber-500"
                          />
                          <div className="min-w-0 flex-1">
                            <AnnalMarkdown
                              text={trap}
                              className="text-xs leading-relaxed text-[var(--foreground)]"
                            />
                          </div>
                        </li>
                      ))}
                    </ul>
                  </section>

                  {/* Correction & Method Toggle */}
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setShowCorrection((v) => !v)}
                        style={
                          showCorrection
                            ? {
                                borderColor: `rgba(${accentRgb}, 0.45)`,
                                backgroundColor: `rgba(${accentRgb}, 0.12)`,
                                color: accentHex,
                              }
                            : undefined
                        }
                        className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition-colors ${
                          showCorrection
                            ? ""
                            : "border-[var(--border-strong)] bg-[var(--surface-subtle)] text-[var(--foreground)] hover:opacity-85"
                        }`}
                      >
                        <BookOpen className="size-3.5" />
                        <span>
                          {showCorrection
                            ? "Masquer le corrigé"
                            : "Afficher le corrigé & la méthode"}
                        </span>
                      </button>

                      {showCorrection && (
                        <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-0.5">
                          <button
                            type="button"
                            onClick={() => setReaderSection("correction")}
                            className={`cursor-pointer rounded-lg px-3 py-1 text-xs font-medium transition-colors ${
                              readerSection === "correction"
                                ? "bg-[var(--surface)] text-[var(--foreground)] shadow-sm"
                                : "text-[var(--foreground-muted)]"
                            }`}
                          >
                            Corrigé détaillé
                          </button>
                          <button
                            type="button"
                            onClick={() => setReaderSection("method")}
                            className={`cursor-pointer rounded-lg px-3 py-1 text-xs font-medium transition-colors ${
                              readerSection === "method"
                                ? "bg-[var(--surface)] text-[var(--foreground)] shadow-sm"
                                : "text-[var(--foreground-muted)]"
                            }`}
                          >
                            Méthode
                          </button>
                        </div>
                      )}
                    </div>

                    {showCorrection && (
                      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-5">
                        <AnnalMarkdown
                          text={
                            readerSection === "correction"
                              ? selectedResource.correction
                              : selectedResource.method
                          }
                        />
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          ) : selectedSubject || isGlobalSearchOrSaved ? (
            /* LEVEL 2: PROGRESSIVE DOCUMENT REPOSITORY INSIDE A SUBJECT */
            <div className="space-y-6">
              {/* Progressive Classification Folder Tier (One level at a time) */}
              {selectedSubject && activeClassificationTier && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--foreground-muted)]">
                      Dossiers · {activeClassificationTier.label}
                    </h2>
                    {(selectedLevel ||
                      selectedYear ||
                      selectedUniversity ||
                      selectedDifficulty) && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedLevel(null);
                          setSelectedYear(null);
                          setSelectedUniversity(null);
                          setSelectedDifficulty(null);
                        }}
                        className="cursor-pointer text-xs text-[var(--foreground-muted)] underline-offset-2 hover:text-[var(--foreground)] hover:underline"
                      >
                        Tout afficher dans {selectedSubject}
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                    {activeClassificationTier.options.map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => {
                          if (activeClassificationTier.kind === "level") {
                            setSelectedLevel(opt.key as AnnalLevel);
                          } else if (activeClassificationTier.kind === "year") {
                            setSelectedYear(
                              "value" in opt ? opt.value : Number(opt.key)
                            );
                          } else if (
                            activeClassificationTier.kind === "university"
                          ) {
                            setSelectedUniversity(opt.key);
                          } else if (
                            activeClassificationTier.kind === "difficulty"
                          ) {
                            setSelectedDifficulty(opt.key as AnnalDifficulty);
                          }
                        }}
                        className="group flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-4 py-3.5 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div
                            className="grid size-9 shrink-0 place-items-center rounded-xl"
                            style={{
                              backgroundColor: `rgba(${accentRgb}, 0.14)`,
                              color: accentHex,
                            }}
                          >
                            <Folder className="size-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium text-[var(--foreground)]">
                              {opt.label}
                            </div>
                            <div className="text-[11px] text-[var(--foreground-muted)] tabular-nums">
                              {opt.count} document{opt.count > 1 ? "s" : ""}
                            </div>
                          </div>
                        </div>
                        <ChevronRight className="size-4 shrink-0 text-[var(--foreground-faint)] transition-transform group-hover:translate-x-0.5" />
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* Active Filter Summary Chips (when refined inside subject) */}
              {selectedSubject &&
                (selectedLevel ||
                  selectedYear ||
                  selectedUniversity ||
                  selectedDifficulty) && (
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedLevel && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedLevel(null);
                          setSelectedYear(null);
                          setSelectedUniversity(null);
                          setSelectedDifficulty(null);
                        }}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--foreground)] hover:opacity-85"
                      >
                        <span>{selectedLevel}</span>
                        <X className="size-3 opacity-65" />
                      </button>
                    )}
                    {selectedYear && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedYear(null);
                          setSelectedUniversity(null);
                          setSelectedDifficulty(null);
                        }}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--foreground)] hover:opacity-85"
                      >
                        <span>Programme {selectedYear}</span>
                        <X className="size-3 opacity-65" />
                      </button>
                    )}
                    {selectedUniversity && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedUniversity(null);
                          setSelectedDifficulty(null);
                        }}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--foreground)] hover:opacity-85"
                      >
                        <span>{selectedUniversity}</span>
                        <X className="size-3 opacity-65" />
                      </button>
                    )}
                    {selectedDifficulty && (
                      <button
                        type="button"
                        onClick={() => setSelectedDifficulty(null)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--foreground)] hover:opacity-85"
                      >
                        <span>{selectedDifficulty}</span>
                        <X className="size-3 opacity-65" />
                      </button>
                    )}
                  </div>
                )}

              {/* Stored Documents List */}
              <section className="space-y-3">
                <div className="flex items-center gap-3">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--foreground-muted)]">
                    Documents archivés
                  </h2>
                  <span className="font-mono text-xs text-[var(--foreground-faint)] tabular-nums">
                    {subjectScopedItems.length}
                  </span>
                  <hr className="h-px flex-1 border-0 bg-[var(--border-subtle)]" />
                </div>

                {subjectScopedItems.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-10 text-center">
                    <Archive className="mb-2 size-6 text-[var(--foreground-faint)]" />
                    <p className="text-sm font-medium text-[var(--foreground)]">
                      Aucun document dans ce dossier
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedLevel(null);
                        setSelectedYear(null);
                        setSelectedUniversity(null);
                        setSelectedDifficulty(null);
                        setSearchQuery("");
                        setOnlySaved(false);
                        setActiveTab("all");
                      }}
                      style={{
                        backgroundColor: themeColors.buttonBg,
                        color: themeColors.buttonText,
                      }}
                      className="mt-4 cursor-pointer rounded-xl px-3.5 py-1.5 text-xs font-semibold"
                    >
                      Réinitialiser ce dossier
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--border-subtle)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)]">
                    {subjectScopedItems.map((item) => {
                      const isSaved = savedIds.includes(item.id);
                      return (
                        <div
                          key={item.id}
                          onClick={() => {
                            setSelectedResourceId(item.id);
                            setShowCorrection(false);
                            setSimilarError(null);
                          }}
                          className="group flex cursor-pointer items-center justify-between gap-4 px-4 py-3.5 transition-colors hover:bg-[var(--surface-subtle)]"
                        >
                          <div className="flex min-w-0 items-center gap-3.5">
                            <div
                              className="grid size-10 shrink-0 place-items-center rounded-xl"
                              style={{
                                backgroundColor: `rgba(${accentRgb}, 0.14)`,
                                color: accentHex,
                              }}
                            >
                              <FileText className="size-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--foreground-muted)]">
                                <span className="font-medium text-[var(--foreground)]">
                                  {resourceTypeLabel(item.resourceType)}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{item.level}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">
                                  {item.year}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{item.university}</span>
                                <span aria-hidden="true">·</span>
                                <span
                                  className={`font-semibold ${difficultyTextTone(
                                    item.difficulty,
                                    isLight
                                  )}`}
                                >
                                  {item.difficulty}
                                </span>
                                {item.isAiGenerated && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span
                                      className="font-semibold"
                                      style={{ color: accentHex }}
                                    >
                                      IA
                                    </span>
                                  </>
                                )}
                              </div>
                              <div className="mt-0.5 truncate text-sm font-medium text-[var(--foreground)]">
                                {item.title}
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-3">
                            <span className="hidden font-mono text-xs text-[var(--foreground-muted)] tabular-nums sm:inline">
                              {item.durationLabel}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleSave(item.id);
                              }}
                              aria-label="Sauvegarder"
                              className="cursor-pointer rounded-lg p-1.5 text-[var(--foreground-muted)] hover:bg-[var(--surface)]"
                            >
                              <Bookmark
                                className={`size-4 ${
                                  isSaved ? "fill-current" : ""
                                }`}
                                style={
                                  isSaved ? { color: accentHex } : undefined
                                }
                              />
                            </button>
                            <ChevronRight className="size-4 text-[var(--foreground-faint)] transition-transform group-hover:translate-x-0.5" />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          ) : (
            /* LEVEL 1: MAIN ANNALS DIRECTORY — ONLY SUBJECT REPOSITORIES */
            <div className="grid grid-cols-1 gap-x-10 gap-y-12 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
              {subjectCards.map((card) => (
                <button
                  key={card.subject}
                  type="button"
                  onClick={() => handleOpenSubject(card.subject)}
                  className="group flex cursor-pointer flex-col items-center rounded-2xl p-4 text-center transition-colors hover:bg-[var(--surface-subtle)] focus-visible:outline-none"
                >
                  <ShelfFolderIcon
                    palette={card.palette}
                    variant="subject"
                  />
                  <div className="mt-4 w-full truncate px-1 text-[15px] font-medium text-[var(--foreground)]">
                    {card.subject}
                  </div>
                  <div
                    className="mt-0.5 text-[13px] tabular-nums"
                    style={{
                      color: isLight ? card.palette.b2 : card.palette.accent,
                    }}
                  >
                    {card.count} document{card.count > 1 ? "s" : ""} ·{" "}
                    {card.yearsRange}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <DocumentDownloadModal
        open={Boolean(exportTarget)}
        documentData={exportTarget?.doc ?? null}
        formats={exportTarget?.formats ?? []}
        accentHex={accentHex}
        onClose={() => setExportTarget(null)}
      />
    </div>
  );
}

export default AnnalsArchive;
