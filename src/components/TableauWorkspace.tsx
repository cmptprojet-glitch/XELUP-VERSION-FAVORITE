"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowUp,
  BookOpenText,
  Calculator,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  FileText,
  Layers,
  Loader2,
  MessageSquare,
  Mic,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  ScanSearch,
  Search,
  Square as StopSquare,
  Trash2,
  Type,
  Volume2,
  X,
} from "lucide-react";
import { TableauGalleryCard, getSubjectSwatch } from "./TableauGalleryCard";
import { inferTableauSubject } from "../lib/subjectColors";
import { PagedCarousel } from "./ui/paged-carousel";
import { CollapsibleRailToc, type RailTocItem } from "./RailToc";
import { ThinkingOrb } from "thinking-orbs";
import { splitIntoTwoLineChunks } from "../lib/whiteboard/whiteboard-ink-engine";
import { apiFetch } from "../lib/requestGuard";
import {
  requestTableauNarration,
  requestTableauQuickAnswer,
  startVoiceRecording,
  type ActiveVoiceRecording,
  type TableauNarrationBlockInput,
} from "../lib/voiceInput";
import {
  orchestrateVoiceSpeak,
  unlockBaseSpeechSynthesis,
  type OrchestratedVoiceHandle,
} from "../lib/voiceOrchestrator";
import {
  TableauStateGraph,
  buildLocalStandardSteps,
  type EnrichedNarrationStep,
  type TableauGraphSnapshot,
} from "../lib/tableauStateGraph";
import {
  WhiteboardCanvas,
  type WhiteboardFocusRequest,
  type WhiteboardHighlightSpec,
} from "./WhiteboardCanvas";
import {
  HandwritingResultModal,
  type HandwritingResult,
} from "./HandwritingResultModal";
import { AudioTrackPanel } from "./AudioTrackPanel";
import { VoiceToTextDots, tokenizeSpeechText } from "./VoiceToTextDots";
import { formatStackedFractionsOffline } from "../lib/offlineDocFormatter";
import { TableauCalculator } from "./TableauCalculator";
import { JSXGraphStudio } from "./science/JSXGraphStudio";
import type {
  WhiteboardOcrBounds,
  WhiteboardOcrBundle,
} from "../lib/whiteboard/whiteboard-engine";
import { ScientificMarkdown } from "./ScientificMarkdown";
import {
  buildUnifiedZonesDocument,
  compileCommand,
  compileWhiteboardFromStream,
} from "../lib/whiteboard/whiteboard-compiler";
import { consumeChatStream } from "../lib/chatStream";
import type { WhiteboardDocument } from "../lib/whiteboard/whiteboard.models";
import type { SidebarThemePalette } from "../types/sidebarTheme";
import type { ColorThemeMode } from "../types/themeMode";
import type { ThinkLevelId } from "../types/chat";
import { useAutoSanctuary } from "../lib/pedagogicalEngine";

export interface TableauSeedPayload {
  id: number;
  title?: string;
  prompt: string;
  responseText: string;
}

function sanitizeBoardTitle(raw: string, maxLen = 72): string {
  const cleaned = raw
    .replace(/\[Tableau en direct[^\]]*\]/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "Explication interactive";
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 1)}…` : cleaned;
}

export interface TableauHistoryEntry {
  id: string;
  prompt: string;
  responseText: string;
  editedDoc?: WhiteboardDocument | null;
  updatedAt: number;
  zonesCount: number;
  category: string;
  pinned?: boolean;
  deletedAt?: number;
}

interface TableauWorkspaceProps {
  seed: TableauSeedPayload | null;
  modelId: string;
  thinkingLevel: ThinkLevelId;
  themePalette: SidebarThemePalette;
  themeMode: ColorThemeMode;
  onBackToChat?: () => void;
  onSendToChat?: (prompt: string) => void;
}

const STORAGE_KEY = "edulia_tableau_workspace_v1";
const HISTORY_STORAGE_KEY = "edulia_tableau_history_v1";
const TRASH_STORAGE_KEY = "edulia_tableau_trash_v1";
const TRASH_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_HISTORY_ITEMS = 50;

const DEFAULT_TABLEAU_RESPONSE = `### Théorème de Pythagore

### 1. Définition claire
Dans un **triangle rectangle**, le carré de la longueur de l'**hypoténuse** (le côté opposé à l'angle droit) est toujours égal à la somme des carrés des longueurs des deux autres côtés :
$$c^2 = a^2 + b^2$$

\`\`\`wb
{"op":"board","title":"1. Explication & Principe — Pythagore","subtitle":"Triangle rectangle"}
{"op":"pythagore","x":100,"y":60,"a":"a","b":"b","c":"c"}
\`\`\`

### 2. Comment ça fonctionne
L'aire construite sur le plus grand côté ($c^2$) équivaut exactement à la réunion des aires construites sur les deux côtés de l'angle droit ($a^2 + b^2$). Cette propriété ne s'applique **que si le triangle possède un angle droit** ($90^\\circ$).

### 3. Analogie concrète
Imaginez deux bassins carrés remplis d'eau accolés aux petits côtés d'un coin de mur à $90^\\circ$ : en vidant exactement leur contenu dans le grand bassin carré posé le long de la diagonale, celui-ci se remplit à ras bord sans déborder.

### 4. Exemple complet résolu pas à pas
Soit un triangle rectangle dont les deux côtés de l'angle droit mesurent $a = 3$ et $b = 4$. Calculons l'hypoténuse $c$ :

\`\`\`wb
{"op":"board","title":"2. Exemple pas à pas — Application chiffrée","subtitle":"Double-cliquez une valeur pour recalculer"}
{"op":"pythagore","x":100,"y":60,"a":"3","b":"4","c":"5"}
{"op":"equation","x":380,"y":40,"title":"Calcul de l'hypoténuse :","steps":["c² = a² + b²","c² = 3² + 4² = 9 + 16 = 25","c = √25 = 5"],"color":"#34d399"}
\`\`\`

### 5. Points clés & pièges à éviter
- Vérifiez toujours quel sommet porte l'**angle droit** avant de nommer l'hypoténuse.
- N'oubliez pas l'étape finale de la **racine carrée** ($c = \\sqrt{c^2}$).`;

const CHEMISTRY_STARTER_RESPONSE = `### Acide éthanoïque & estérification

### 1. Définition & vue d'ensemble (niveau macroscopique)
L'**acide éthanoïque** ($\\ce{CH3COOH}$, responsable de l'acidité du vinaigre) est un **acide carboxylique** à deux carbones. Mis en présence d'**éthanol** ($\\ce{CH3CH2OH}$, un alcool à deux carbones), il réagit lentement pour former un **ester** à l'odeur fruitée (l'**éthanoate d'éthyle**) et de l'**eau**.

\`\`\`wb
{"op":"board","title":"1. Schémas & Structure — Acide éthanoïque & Éthanol","subtitle":"Formules topologiques, semi-développées & légende"}
{"op":"molecule","x":60,"y":40,"w":275,"h":175,"smiles":"CC(=O)O","title":"Acide éthanoïque","formula":"CH₃COOH","caption":"1 carbone méthyle + 1 groupe carboxyle –COOH"}
{"op":"semi-developed","x":60,"y":255,"title":"Acide éthanoïque (semi-développée)","formula":"CH3 - COOH","color":"#fb7185"}
{"op":"molecule","x":60,"y":365,"w":275,"h":170,"smiles":"CCO","title":"Éthanol (alcool)","formula":"C₂H₆O","caption":"Chaîne à 2 carbones + groupe hydroxyle –OH"}
{"op":"legend","x":380,"y":40,"w":330,"title":"Légende des symboles & groupes","items":[{"symbol":"Sommet","label":"Atome de carbone implicite (+ atomes H pour atteindre 4 liaisons)","color":"#94a3b8"},{"symbol":"—","label":"Liaison covalente simple (1 doublet d'électrons partagé)","color":"#38bdf8"},{"symbol":"=","label":"Double liaison C=O (fonction carbonyle polarisée)","color":"#a78bfa"},{"symbol":"–COOH","label":"Groupe carboxyle (acide carboxylique : libère H⁺)","color":"#fb7185"},{"symbol":"–OH","label":"Groupe hydroxyle (fonction alcool : attaque le C=O)","color":"#34d399"}]}
{"op":"note","x":380,"y":290,"w":330,"text":"Règle de lecture : chaque carbone forme exactement 4 liaisons. Dans l'acide éthanoïque, le C n°1 est lié 2 fois à O, 1 fois à –OH et 1 fois au C n°2 (CH₃)."}
\`\`\`

### 2. Mécanisme détaillé (niveau microscopique)
Sous l'action d'un **catalyseur acide** ($\\ce{H2SO4}$) et d'un **chauffage à reflux**, l'oxygène du groupe hydroxyle ($\\ce{-OH}$) de l'éthanol attaque le carbone polarisé $\\delta^+$ du carbonyle ($\\ce{C=O}$) de l'acide éthanoïque. Concrètement, l'acide perd le fragment $\\ce{-OH}$ et l'alcool perd un hydrogène $\\ce{-H}$, ce qui forme une molécule d'**eau** ($\\ce{H2O}$) tout en soudant les deux chaînes carbonées par un **groupe ester** ($\\ce{-COO-}$).

### 3. Analogie concrète
Imaginez deux wagons munis chacun d'un crochet : le wagon « acide » détache un bout ($\\ce{-OH}$) et le wagon « alcool » détache une attache ($\\ce{-H}$). Ces deux pièces libres s'assemblent en une petite remorque ($\\ce{H2O}$), tandis que les deux wagons se verrouillent ensemble pour former le train « ester ».

### 4. Équation bilan & montage expérimental (niveau symbolique)
$$\\ce{CH3COOH(l) + CH3CH2OH(l) <=> CH3COOCH2CH3(l) + H2O(l)}$$

\`\`\`wb
{"op":"board","title":"2. Mécanisme & Exemple — Estérification","subtitle":"Équation topologique, montage & légende de réaction"}
{"op":"molecule","x":60,"y":40,"w":300,"h":175,"smiles":"CC(=O)O.OCC>>CC(=O)OCC.O","title":"Réaction d'estérification","formula":"CH₃COOH + C₂H₅OH ⇌ CH₃COOC₂H₅ + H₂O","caption":"L'acide perd –OH, l'alcool perd –H → ester + eau"}
{"op":"experiment","kind":"titration","x":60,"y":255,"title":"Contrôle de l'acide restant (titrage)","titrant":"Soude (HO⁻)","titrated":"Acide éthanoïque restant","color":"#34d399"}
{"op":"legend","x":395,"y":40,"w":335,"title":"Légende de la réaction & conditions","items":[{"symbol":"⇌","label":"Réaction lente, athermique et limitée (équilibre chimique)","color":"#fbbf24"},{"symbol":"H₂SO₄","label":"Catalyseur acide : accélère sans déplacer l'équilibre","color":"#fb7185"},{"symbol":"Δ (reflux)","label":"Chauffage à reflux : accélère sans perdre les vapeurs","color":"#38bdf8"},{"symbol":"–COO–","label":"Groupe ester formé : éthanoate d'éthyle (odeur fruitée)","color":"#34d399"}]}
{"op":"equation","x":395,"y":260,"title":"Bilan & amélioration du rendement :","steps":["Mélange équimolaire (1 mol + 1 mol) → ~0,67 mol d'ester (67 %)","Augmenter le rendement : excès d'un réactif","OU éliminer l'eau / l'ester au fur et à mesure","Bilan atomique : 4 C, 8 H, 3 O conservés de chaque côté"],"color":"#a78bfa"}
\`\`\`

### 5. Points clés & pièges à éviter
- Ne confondez pas la **vitesse** (augmentée par $\\ce{H2SO4}$ et la température) et le **rendement final** (inchangé par un catalyseur).
- En formule topologique, **n'écrivez jamais les C ni les H portés par les carbones**, mais indiquez toujours explicitement les hétéroatomes ($\\ce{O}$, $\\ce{OH}$).`;

function buildContextQuickTopics(title: string, text: string): string[] {
  const combined = `${title} ${text}`.toLowerCase();
  if (/trig|trigo|sin\b|cos\b|tan\b|radian|cercle trig|cercle unit/.test(combined)) {
    return [
      "Explique cos, sin et tan pour 2π/3 et π/6 sur le cercle",
      "Montre l'identité cos²θ + sin²θ = 1 géométriquement",
      "Résous cos(x) = 1/2 sur [0 ; 2π] étape par étape",
      "Trace sin(x) et sa tangente au point d'abscisse 0",
    ];
  }
  if (/vecteur|produit scalaire|droite|repère|espace|pythagore|thal[eè]s|d[ée]riv[ée]e|int[ée]grale|proba|suite/.test(combined)) {
    return [
      "Explique le cercle trigonométrique et les valeurs remarquables",
      "Visualise la dérivée comme pente de la tangente en un point",
      "Explique le théorème de Thalès avec un exemple chiffré",
      "Montre le produit scalaire et le projeté orthogonal",
    ];
  }
  if (/mol[ée]cul|smiles|titrage|chimie|acide|base|est[ée]r|alcane|alcool|oxydor|redox|ph\b/.test(combined)) {
    return [
      "Explique la formule topologique de l'acide éthanoïque et l'estérification",
      "Explique le titrage acido-basique avec le schéma du montage",
      "Schématise une réaction d'oxydoréduction et les demi-équations",
      "Explique le diagramme de prédominance acide-base (pKa)",
    ];
  }
  if (/circuit|condensateur|résistance|lentille|optique|force|poids|mécanique|onde|électri/.test(combined)) {
    return [
      "Explique le bilan des forces sur un solide avec schéma",
      "Explique une lentille convergente et le tracé des 3 rayons",
      "Schématise la charge d'un condensateur dans un circuit RC",
      "Explique les lois de Snell-Descartes sur un dioptre",
    ];
  }
  if (/adn|arn|g[ée]n[ée]tique|mitose|cellule|enzyme|svt|biologi|synapse/.test(combined)) {
    return [
      "Schématise la transcription de l'ADN en ARNm et la traduction",
      "Explique le fonctionnement d'une enzyme et son site actif",
      "Compare la mitose et la méiose étape par étape",
      "Explique la régulation de la glycémie avec un schéma bilan",
    ];
  }
  return [
    "Explique le théorème de Pythagore avec un exemple chiffré",
    "Explique le cercle trigonométrique (cos θ, sin θ, tan θ)",
    "Explique le bilan des forces sur un solide",
    "Explique le titrage acido-basique avec le schéma du montage",
  ];
}


function inferTableauSubGroup(
  category: string,
  prompt = "",
  text = ""
): string {
  return inferTableauSubject(category, prompt, text);
}

function slugBoardAnchor(prefix: string, raw: string): string {
  return `${prefix}-${raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")}`;
}

function inferCategory(prompt: string, text: string): string {
  const combined = `${prompt} ${text}`.toLowerCase();
  if (/philo|kant|platon|aristote|descartes|nietzsche|conscience|liberté|morale|dissertation philosoph/.test(combined)) {
    return "Philosophie";
  }
  if (/histoire|géographie|geographie|guerre|siècle|siecle|révolution|revolution|empire|mondialisation/.test(combined)) {
    return "Histoire-Géo";
  }
  if (/littérat|litterat|roman|poésie|poesie|théâtre|theatre|molière|hugo|baudelaire|français|francais|commentaire composé/.test(combined)) {
    return "Lettres";
  }
  if (/anglais|espagnol|allemand|grammaire|vocabulaire|english|español/.test(combined)) {
    return "Langues";
  }
  if (/cellule|adn|mitose|génétiqu|genetiqu|svt|biologi|écosyst|ecosyst|immun/.test(combined)) {
    return "SVT";
  }
  if (
    /pythagor|thalès|thales|trigonom|cercle\s+trigo|sinus|cosinus|tangente|fonction|dériv|deriv|intégral|integral|équat|equat|vecteur|probabilit|statistiq|géométr|geometr|triangle|polynôm|polynom|logarithm|exponentiel|suite\s+numér|matrice/.test(
      combined
    )
  ) {
    return "Mathématiques";
  }
  if (
    /molécul|molecul|smiles|titrage|chimie|acido[- ]basiq|couple\s+acide|base\s+conjugu|acide\s+carboxyl|solution\s+aqueuse|estér|alcane|alcool|distillat|semi-développ|topologiqu/.test(
      combined
    )
  ) {
    return "Chimie";
  }
  if (/force|circuit|lentille|optique|vitesse|électri|mécani|physiqu|tension/.test(combined)) {
    return "Physique";
  }
  return "Mathématiques";
}



function formatHistoryDate(ts: number): string {
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return "À l'instant";
  if (diffMin < 60) return `Il y a ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `Il y a ${diffHours} h`;
  try {
    return new Intl.DateTimeFormat("fr-FR", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(ts));
  } catch {
    return "Précédemment";
  }
}

function makeHistoryId(prompt: string, text: string): string {
  const seed = `${prompt.trim().toLowerCase().slice(0, 80)}::${text.slice(0, 120)}`;
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return `tbl-${Math.abs(hash).toString(36)}`;
}

function loadInitialHistory(): TableauHistoryEntry[] {
  const starters: TableauHistoryEntry[] = [
    {
      id: makeHistoryId("Théorème de Pythagore", DEFAULT_TABLEAU_RESPONSE),
      prompt: "Théorème de Pythagore",
      responseText: DEFAULT_TABLEAU_RESPONSE,
      updatedAt: Date.now() - 1000 * 60 * 5,
      zonesCount: 2,
      category: "Mathématiques",
    },
    {
      id: makeHistoryId(
        "Formules topologique, semi-développée & titrage",
        CHEMISTRY_STARTER_RESPONSE
      ),
      prompt: "Formules topologique, semi-développée & titrage",
      responseText: CHEMISTRY_STARTER_RESPONSE,
      updatedAt: Date.now() - 1000 * 60 * 40,
      zonesCount: 2,
      category: "Chimie",
    },
  ];
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return starters;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) return starters;
    return parsed.filter(
      (item): item is TableauHistoryEntry =>
        !!item &&
        typeof item === "object" &&
        typeof (item as TableauHistoryEntry).id === "string" &&
        typeof (item as TableauHistoryEntry).prompt === "string" &&
        typeof (item as TableauHistoryEntry).responseText === "string"
    );
  } catch {
    return starters;
  }
}

function loadInitialTrash(): TableauHistoryEntry[] {
  try {
    const raw = localStorage.getItem(TRASH_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    return parsed.filter(
      (item): item is TableauHistoryEntry =>
        !!item &&
        typeof item === "object" &&
        typeof (item as TableauHistoryEntry).id === "string" &&
        typeof (item as TableauHistoryEntry).prompt === "string" &&
        typeof (item as TableauHistoryEntry).responseText === "string" &&
        typeof (item as TableauHistoryEntry).deletedAt === "number" &&
        now - ((item as TableauHistoryEntry).deletedAt ?? 0) < TRASH_RETENTION_MS
    );
  } catch {
    return [];
  }
}

function daysLeftInTrash(deletedAt?: number): number {
  if (!deletedAt) return 30;
  const remainingMs = TRASH_RETENTION_MS - (Date.now() - deletedAt);
  return Math.max(0, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
}

export const TableauWorkspace: React.FC<TableauWorkspaceProps> = ({
  seed,
  modelId,
  thinkingLevel,
  themePalette,
  themeMode,
  onBackToChat,
  onSendToChat,
}) => {
  const isLight = themeMode === "light";
  const accentHex = themePalette.hex || "#38bdf8";

  const [promptTitle, setPromptTitle] = useState<string>(() => {
    if (seed?.prompt) return seed.prompt;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as { prompt?: string };
        if (parsed.prompt) return parsed.prompt;
      }
    } catch {
      // ignore storage failure
    }
    return "Théorème de Pythagore";
  });

  const [responseText, setResponseText] = useState<string>(() => {
    if (seed?.responseText) return seed.responseText;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as { responseText?: string };
        if (parsed.responseText) return parsed.responseText;
      }
    } catch {
      // ignore storage failure
    }
    return DEFAULT_TABLEAU_RESPONSE;
  });

  const [history, setHistory] = useState<TableauHistoryEntry[]>(() =>
    loadInitialHistory()
  );
  const [trash, setTrash] = useState<TableauHistoryEntry[]>(() =>
    loadInitialTrash()
  );
  const [trashOpen, setTrashOpen] = useState(false);
  const [trashToast, setTrashToast] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const trashToastTimerRef = useRef<number | null>(null);
  const [viewMode, setViewMode] = useState<"hub" | "board">(() =>
    seed ? "board" : "hub"
  );
  const [historySearch, setHistorySearch] = useState("");

  const [openingBoard, setOpeningBoard] = useState<{
    title: string;
    category: string;
  } | null>(null);
  const openBoardTimerRef = useRef<number | null>(null);
  const hubScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (openBoardTimerRef.current !== null) {
        window.clearTimeout(openBoardTimerRef.current);
      }
    };
  }, []);

  const [activeZoneId, setActiveZoneId] = useState<string | null>(null);
  const [canvasSessionKey, setCanvasSessionKey] = useState<number>(1);
  const [focusRequest, setFocusRequest] =
    useState<WhiteboardFocusRequest | null>(null);
  const [activeHighlight, setActiveHighlight] =
    useState<WhiteboardHighlightSpec | null>(null);
  const graphRef = useRef<TableauStateGraph | null>(null);
  if (!graphRef.current) {
    graphRef.current = new TableauStateGraph();
  }
  const [graphSnap, setGraphSnap] = useState<TableauGraphSnapshot>(() =>
    graphRef.current!.getSnapshot()
  );
  const narrationAbortRef = useRef<AbortController | null>(null);
  const narrationHandleRef = useRef<OrchestratedVoiceHandle | null>(null);
  const narrationRunIdRef = useRef<number>(0);
  const narrationCompletionTimerRef = useRef<number | null>(null);
  const pendingBoardRenderTimerRef = useRef<number | null>(null);
  const pendingTourRef = useRef<{
    title: string;
    prose: string;
    doc: WhiteboardDocument;
    zones: typeof unified.zones;
  } | null>(null);

  useEffect(() => {
    const graph = graphRef.current!;
    const unsub = graph.subscribe(setGraphSnap);
    return unsub;
  }, []);

  useEffect(() => {
    graphRef.current?.setBoardKey(promptTitle || "default");
  }, [promptTitle]);

  const narrationSteps = graphSnap.steps;
  const narrationIdx = graphSnap.currentIndex;
  const activeFullSubtitle =
    graphSnap.phase === "completed"
      ? "Explication terminée."
      : graphSnap.activeQuestion
        ? graphSnap.phase === "answering_question"
          ? "Réponse en cours…"
          : graphSnap.activeAnswer || ""
        : narrationSteps[narrationIdx]?.text || "";

  const subtitleChunks = useMemo(
    () => splitIntoTwoLineChunks(activeFullSubtitle, 108),
    [activeFullSubtitle]
  );
  const [subtitleChunkIdx, setSubtitleChunkIdx] = useState(0);

  useEffect(() => {
    setSubtitleChunkIdx(0);
    if (subtitleChunks.length <= 1 || graphSnap.phase === "paused") return;
    const perChunkMs = Math.max(2400, Math.min(4800, 3200));
    const timer = window.setInterval(() => {
      setSubtitleChunkIdx((prev) =>
        prev + 1 < subtitleChunks.length ? prev + 1 : prev
      );
    }, perChunkMs);
    return () => window.clearInterval(timer);
  }, [activeFullSubtitle, graphSnap.phase, subtitleChunks.length]);

  const currentTwoLineSubtitle =
    subtitleChunks[subtitleChunkIdx] ?? activeFullSubtitle;
  const narrationStatus: "idle" | "loading" | "playing" | "paused" =
    graphSnap.phase === "planning" || graphSnap.phase === "awaiting_board_render"
      ? "loading"
      : graphSnap.phase === "narrating" ||
          graphSnap.phase === "fallback_standard" ||
          graphSnap.phase === "answering_question"
        ? "playing"
        : graphSnap.phase === "paused" || graphSnap.phase === "paused_for_question"
          ? "paused"
          : "idle";
  const narrationTokens = useMemo(
    () => tokenizeSpeechText(formatStackedFractionsOffline(activeFullSubtitle)),
    [activeFullSubtitle]
  );
  const [narrationWordIdx, setNarrationWordIdx] = useState(0);
  const [narrationAudioStarted, setNarrationAudioStarted] = useState(false);
  const [narrationCurrentSec, setNarrationCurrentSec] = useState<number | undefined>(undefined);
  const [narrationTotalSec, setNarrationTotalSec] = useState<number | undefined>(undefined);
  const narrationBoundarySeenRef = useRef(false);

  useEffect(() => {
    setNarrationWordIdx(0);
    setNarrationAudioStarted(false);
    setNarrationCurrentSec(undefined);
    setNarrationTotalSec(undefined);
    narrationBoundarySeenRef.current = false;
  }, [activeFullSubtitle, narrationIdx]);

  // Fallback progressive ticker ONLY AFTER audio has actually started playing AND only if engine emits neither onProgress nor onBoundary
  useEffect(() => {
    if (!narrationAudioStarted || narrationStatus !== "playing" || narrationTokens.length <= 1) {
      return;
    }
    let raf = 0;
    let lastMs = performance.now();
    let floatIdx = narrationWordIdx;
    const wordsPerSec = 3.1;

    const tick = (nowMs: number) => {
      const dt = Math.min(0.1, (nowMs - lastMs) / 1000);
      lastMs = nowMs;
      if (!narrationBoundarySeenRef.current) {
        floatIdx = Math.min(narrationTokens.length - 1, floatIdx + dt * wordsPerSec);
        const nextIdx = Math.floor(floatIdx);
        setNarrationWordIdx((prev) => (nextIdx > prev ? nextIdx : prev));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [narrationAudioStarted, narrationStatus, narrationTokens.length, activeFullSubtitle]);

  const narrationError = graphSnap.error;

  useAutoSanctuary(
    narrationStatus === "playing",
    narrationStatus === "playing"
      ? {
          id: `tableau:${promptTitle || "board"}`,
          source: "tableau",
          title: promptTitle || "Explication sur le Tableau",
          subtitle: "Visite audio guidée",
        }
      : null
  );
  const [editedUnifiedDoc, setEditedUnifiedDoc] =
    useState<WhiteboardDocument | null>(() => {
      if (seed?.responseText) return null;
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as {
            editedDoc?: WhiteboardDocument | null;
          };
          if (parsed.editedDoc && Array.isArray(parsed.editedDoc.elements)) {
            return parsed.editedDoc;
          }
        }
      } catch {
        // ignore storage failure
      }
      return null;
    });
  const [explanationsOpen, setExplanationsOpen] = useState<boolean>(false);
  const [calcOpen, setCalcOpen] = useState<boolean>(false);
  const [jsxStudioOpen, setJsxStudioOpen] = useState<boolean>(false);
  const [inlineOcrCollapsed, setInlineOcrCollapsed] = useState<boolean>(false);
  const [justSavedBoard, setJustSavedBoard] = useState<boolean>(false);
  const [chatInput, setChatInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const lastConsumedSeedIdRef = useRef<number | null>(null);
  const composerInputRef = useRef<HTMLTextAreaElement | null>(null);
  const boardSnapshotRef = useRef<(() => string | null) | null>(null);
  const insertMathTextRef = useRef<((expr: string) => void) | null>(null);
  const boardOcrRef = useRef<
    ((excludeIds?: Set<string>) => WhiteboardOcrBundle | null) | null
  >(null);

  const [hwOpen, setHwOpen] = useState(false);
  const [hwMode, setHwMode] = useState<"transcribe" | "analyze">("transcribe");
  const [hwLoading, setHwLoading] = useState(false);
  const [hwError, setHwError] = useState<string | null>(null);
  const [hwResult, setHwResult] = useState<HandwritingResult | null>(null);
  const [hwPreviewUrl, setHwPreviewUrl] = useState<string | null>(null);
  const [hwCapturedMeta, setHwCapturedMeta] = useState<{
    userElementIds: string[];
    userBounds: WhiteboardOcrBounds | null;
    scannedUserOnly: boolean;
  } | null>(null);
  const [ttsOpen, setTtsOpen] = useState(false);

  // Inline floating retranscription bubble right beside user handwriting
  const [userAnnotInfo, setUserAnnotInfo] = useState<{
    count: number;
    screenRect: { x: number; y: number; width: number; height: number };
  } | null>(null);
  const [inlineOcrStatus, setInlineOcrStatus] = useState<
    "idle" | "loading" | "done" | "error"
  >("idle");
  const [inlineOcrText, setInlineOcrText] = useState("");
  const [inlineOcrError, setInlineOcrError] = useState<string | null>(null);
  const [inlineOcrDismissed, setInlineOcrDismissed] = useState(false);
  const [inlineCapturedCount, setInlineCapturedCount] = useState(0);
  const [inlineAudioPlaying, setInlineAudioPlaying] = useState(false);
  const inlineSpeechHandleRef = useRef<OrchestratedVoiceHandle | null>(null);
  const prevAnnotCountRef = useRef(0);

  // Integrated microphone capture for spoken questions on the board
  const [isTableauRecording, setIsTableauRecording] = useState(false);
  const [isTableauTranscribing, setIsTableauTranscribing] = useState(false);
  const tableauRecorderRef = useRef<ActiveVoiceRecording | null>(null);

  useEffect(() => {
    const count = userAnnotInfo?.count ?? 0;
    if (count === 0) {
      prevAnnotCountRef.current = 0;
      setInlineOcrDismissed(false);
      if (inlineOcrStatus !== "loading") {
        setInlineOcrStatus("idle");
        setInlineOcrText("");
        setInlineOcrError(null);
        setInlineCapturedCount(0);
      }
      return;
    }
    if (count > prevAnnotCountRef.current) {
      setInlineOcrDismissed(false);
      if (inlineOcrStatus === "done" && count !== inlineCapturedCount) {
        setInlineOcrStatus("idle");
      }
    }
    prevAnnotCountRef.current = count;
  }, [userAnnotInfo?.count, inlineOcrStatus, inlineCapturedCount]);

  useEffect(() => {
    return () => {
      tableauRecorderRef.current?.cancel();
      if (inlineSpeechHandleRef.current) {
        inlineSpeechHandleRef.current.stop();
        inlineSpeechHandleRef.current = null;
      }
    };
  }, []);

  const upsertHistoryEntry = useCallback(
    (prompt: string, text: string, zonesCount: number) => {
      const cleanPrompt = prompt.trim() || "Explication interactive";
      const cleanText = text.trim();
      if (!cleanText || cleanText.length < 30) return;
      const entryId = makeHistoryId(cleanPrompt, cleanText);
      const entry: TableauHistoryEntry = {
        id: entryId,
        prompt: cleanPrompt,
        responseText: cleanText,
        updatedAt: Date.now(),
        zonesCount: Math.max(1, zonesCount),
        category: inferCategory(cleanPrompt, cleanText),
      };
      setHistory((prev) => {
        const existing = prev.find((item) => item.id === entryId);
        const merged = existing?.pinned ? { ...entry, pinned: true } : entry;
        const filtered = prev.filter((item) => item.id !== entryId);
        return [merged, ...filtered].slice(0, MAX_HISTORY_ITEMS);
      });
    },
    []
  );

  // Persist history safely and notify Overview widget
  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
      window.dispatchEvent(new Event("xelup-tableau-updated"));
    } catch {
      // ignore storage quota errors
    }
  }, [history]);

  // Persist trash (auto-purging anything older than 30 days)
  useEffect(() => {
    try {
      const now = Date.now();
      const valid = trash.filter(
        (item) => now - (item.deletedAt ?? now) < TRASH_RETENTION_MS
      );
      localStorage.setItem(TRASH_STORAGE_KEY, JSON.stringify(valid));
    } catch {
      // ignore storage quota errors
    }
  }, [trash]);

  useEffect(() => {
    return () => {
      if (trashToastTimerRef.current !== null) {
        window.clearTimeout(trashToastTimerRef.current);
      }
    };
  }, []);

  // Compile raw response into 1..N logical boards, then ALWAYS merge into ONE unified boxed canvas
  const compiled = useMemo(() => {
    const base = compileWhiteboardFromStream(responseText, isLight, {
      embedStandaloneSmiles: true,
    });
    const hasAnyElement = base.boards.some((b) => b.document.elements.length > 0);
    if (hasAnyElement || isStreaming || !responseText.trim()) {
      return base;
    }

    // Fallback synthesis when chat answer contains prose without compiled diagrams
    const combined = `${promptTitle} ${responseText}`.toLowerCase();
    const synthTitle = sanitizeBoardTitle(promptTitle || base.title || "Synthèse visuelle", 64);
    const elements = [];
    if (/trig|trigo|sin\b|cos\b|tan\b|radian|cercle/.test(combined)) {
      elements.push(
        ...compileCommand(
          { op: "trig", x: 50, y: 45, angleDeg: 30, title: synthTitle },
          1,
          isLight
        ),
        ...compileCommand(
          {
            op: "legend",
            x: 420,
            y: 45,
            w: 360,
            title: "1. Les bases : Cercle unité & projections",
            items: [
              { symbol: "Cercle (R=1)", label: "Point M(cos θ ; sin θ) sur le cercle de rayon 1", color: isLight ? "#7c3aed" : "#c084fc" },
              { symbol: "θ = π/6", label: "Angle orienté depuis (Ox) : π rad = 180°, donc π/6 = 30°", color: isLight ? "#e11d48" : "#fb7185" },
              { symbol: "cos θ", label: "Abscisse horizontale sur (Ox) : √3/2 pour θ = 30°", color: isLight ? "#0284c7" : "#38bdf8" },
              { symbol: "sin θ", label: "Ordonnée verticale sur (Oy) : 1/2 pour θ = 30°", color: isLight ? "#059669" : "#34d399" },
              { symbol: "tan θ", label: "Ordonnée sur la droite tangente x = 1 : sin θ / cos θ", color: isLight ? "#d97706" : "#fbbf24" },
            ],
          },
          2,
          isLight
        )
      );
    } else if (/circuit|condensateur|résistance|intensité|tension/.test(combined)) {
      elements.push(
        ...compileCommand({ op: "experiment", kind: "circuit", x: 60, y: 45, title: synthTitle }, 1, isLight)
      );
    } else if (/optique|lentille|réfraction|rayon|focale/.test(combined)) {
      elements.push(
        ...compileCommand({ op: "experiment", kind: "optics", x: 60, y: 45, title: synthTitle }, 1, isLight)
      );
    } else if (/force|poids|réaction|vitesse|accélération|mécanique/.test(combined)) {
      elements.push(
        ...compileCommand({ op: "experiment", kind: "forces", x: 60, y: 45, title: synthTitle }, 1, isLight)
      );
    } else {
      const cleanLines = base.prose
        .replace(/[#*`>$]/g, " ")
        .split(/\n+/)
        .map((l) => l.trim())
        .filter((l) => l.length > 8)
        .slice(0, 5);
      elements.push(
        ...compileCommand(
          {
            op: "equation",
            x: 60,
            y: 45,
            title: synthTitle,
            steps: cleanLines.length > 0 ? cleanLines : [synthTitle],
            color: accentHex,
          },
          1,
          isLight
        )
      );
    }

    const fallbackBoard = {
      id: "board-1",
      title: `1. ${synthTitle}`,
      commandCount: elements.length,
      document: { version: 1 as const, elements },
    };
    return {
      ...base,
      hasWhiteboard: true,
      title: fallbackBoard.title,
      document: fallbackBoard.document,
      boards: [fallbackBoard],
    };
  }, [responseText, isLight, isStreaming, promptTitle, accentHex]);

  const smartSuggestions = useMemo(
    () => buildContextQuickTopics(promptTitle, responseText),
    [promptTitle, responseText]
  );

  const unified = useMemo(
    () =>
      buildUnifiedZonesDocument(compiled.boards, {}, isLight, promptTitle),
    [compiled.boards, isLight, promptTitle]
  );

  const aiBaselineIds = useMemo(
    () => new Set(unified.document.elements.map((e) => e.id)),
    [unified.document.elements]
  );

  const runBoardHandwriting = useCallback(
    async (mode: "transcribe" | "analyze" = "transcribe") => {
      const bundle = boardOcrRef.current?.(aiBaselineIds) ?? null;
      const dataUrl = bundle?.dataUrl || boardSnapshotRef.current?.() || null;
      setHwMode(mode);
      setHwOpen(true);
      setHwError(null);
      setHwResult(null);
      setHwCapturedMeta(
        bundle
          ? {
              userElementIds: bundle.userElementIds,
              userBounds: bundle.userBounds,
              scannedUserOnly: bundle.scannedUserOnly,
            }
          : null
      );
      if (!dataUrl) {
        setHwLoading(false);
        setHwError(
          "Impossible de capturer le tableau. Écrivez ou tracez quelque chose puis réessayez."
        );
        return;
      }
      setHwPreviewUrl(bundle?.handwritingCropDataUrl || dataUrl);
      setHwLoading(true);
      try {
        const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
        const cropUrl = bundle?.handwritingCropDataUrl || null;
        const cropBase64 = cropUrl
          ? cropUrl.includes(",")
            ? cropUrl.split(",")[1]
            : cropUrl
          : null;
        const res = await apiFetch("/api/handwriting/process", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pages: [{ mimeType: "image/png", base64 }],
            mode,
            source: "whiteboard",
            complexity: "diagrams",
            subjectDomain: "all",
            documentType:
              bundle && bundle.pencilCount > 0
                ? "handwritten_notes"
                : "diagrams_tables",
            titleHint: bundle?.scannedUserOnly
              ? "Écriture manuscrite du tableau"
              : promptTitle,
            handwritingCrop: cropBase64
              ? { mimeType: "image/png", base64: cropBase64 }
              : null,
            elementsSummary: bundle?.elementsSummary || "",
            scannedUserOnly: Boolean(bundle?.scannedUserOnly),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || "Impossible d'analyser le tableau.");
        }
        setHwResult(data as HandwritingResult);
      } catch (err) {
        setHwError(
          err instanceof Error
            ? err.message
            : "Erreur pendant la lecture du tableau."
        );
      } finally {
        setHwLoading(false);
      }
    },
    [aiBaselineIds, promptTitle]
  );

  const runInlineRetranscribe = useCallback(async () => {
    const bundle = boardOcrRef.current?.(aiBaselineIds) ?? null;
    const dataUrl = bundle?.dataUrl || boardSnapshotRef.current?.() || null;
    setInlineOcrDismissed(false);
    setInlineOcrError(null);
    setInlineOcrText("");
    setInlineCapturedCount(userAnnotInfo?.count ?? 0);
    setHwCapturedMeta(
      bundle
        ? {
            userElementIds: bundle.userElementIds,
            userBounds: bundle.userBounds,
            scannedUserOnly: bundle.scannedUserOnly,
          }
        : null
    );
    if (bundle) {
      setHwPreviewUrl(bundle.handwritingCropDataUrl || dataUrl);
    }
    if (!dataUrl) {
      setInlineOcrStatus("error");
      setInlineOcrError("Écrivez un mot ou schéma puis réessayez.");
      return;
    }
    setInlineOcrStatus("loading");
    try {
      const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
      const cropUrl = bundle?.handwritingCropDataUrl || null;
      const cropBase64 = cropUrl
        ? cropUrl.includes(",")
          ? cropUrl.split(",")[1]
          : cropUrl
        : null;
      const res = await apiFetch("/api/handwriting/process", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pages: [{ mimeType: "image/png", base64 }],
          mode: "transcribe",
          source: "whiteboard",
          complexity: "diagrams",
          subjectDomain: "all",
          documentType:
            bundle && bundle.pencilCount > 0
              ? "handwritten_notes"
              : "diagrams_tables",
          titleHint: bundle?.scannedUserOnly
            ? "Écriture manuscrite du tableau"
            : promptTitle,
          handwritingCrop: cropBase64
            ? { mimeType: "image/png", base64: cropBase64 }
            : null,
          elementsSummary: bundle?.elementsSummary || "",
          scannedUserOnly: Boolean(bundle?.scannedUserOnly),
          fastMode: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Lecture impossible.");
      }
      const typed = data as HandwritingResult;
      setHwResult(typed);
      const clean = (typed.plainTranscription || typed.markdownContent || "")
        .replace(/^#+\s*/gm, "")
        .trim();
      setInlineOcrText(clean || "Texte transcrit");
      setInlineOcrStatus("done");
    } catch (err) {
      setInlineOcrStatus("error");
      setInlineOcrError(
        err instanceof Error ? err.message : "Lecture impossible."
      );
    }
  }, [aiBaselineIds, promptTitle, userAnnotInfo?.count]);

  const handleSpeakInlineOcr = useCallback(async () => {
    if (inlineAudioPlaying && inlineSpeechHandleRef.current) {
      inlineSpeechHandleRef.current.stop();
      inlineSpeechHandleRef.current = null;
      setInlineAudioPlaying(false);
      return;
    }
    const text = inlineOcrText.trim();
    if (!text) return;
    setInlineAudioPlaying(true);
    try {
      const handle = orchestrateVoiceSpeak({
        text,
        title: "inline-ocr",
        onEnd: () => setInlineAudioPlaying(false),
        onError: () => setInlineAudioPlaying(false),
      });
      inlineSpeechHandleRef.current = handle;
      await handle.done;
      if (inlineSpeechHandleRef.current === handle) {
        inlineSpeechHandleRef.current = null;
      }
      setInlineAudioPlaying(false);
    } catch {
      setInlineAudioPlaying(false);
    }
  }, [inlineAudioPlaying, inlineOcrText]);

  const handleReplaceUserStrokesOnBoard = useCallback(
    (cleanText: string) => {
      const trimmed = cleanText.trim();
      if (!trimmed || !hwCapturedMeta || hwCapturedMeta.userElementIds.length === 0) {
        return;
      }
      const removeSet = new Set(hwCapturedMeta.userElementIds);
      const baseDoc = editedUnifiedDoc ?? unified.document;
      const remaining = baseDoc.elements.filter((el) => !removeSet.has(el.id));
      const bounds = hwCapturedMeta.userBounds ?? {
        x: 120,
        y: 120,
        width: 180,
        height: 44,
      };
      const fontSize = Math.max(
        20,
        Math.min(44, Math.round(bounds.height * 0.65))
      );
      const textElement = {
        id: `wb-ocr-${Date.now().toString(36)}`,
        type: "text" as const,
        x: bounds.x,
        y: bounds.y,
        width: Math.max(120, bounds.width + 48, trimmed.length * fontSize * 0.62),
        height: Math.max(40, bounds.height, fontSize * 1.4),
        stroke: isLight ? "#0f172a" : "#f8fafc",
        fill: "transparent",
        strokeWidth: 2,
        opacity: 1,
        lineStyle: "solid" as const,
        fontSize,
        fontWeight: 600,
        text: trimmed,
        textAlign: "left" as const,
      };
      setEditedUnifiedDoc({
        ...baseDoc,
        elements: [...remaining, textElement],
      });
      setCanvasSessionKey((k) => k + 1);
      setHwCapturedMeta(null);
      setInlineOcrStatus("idle");
      setInlineOcrText("");
      setInlineOcrDismissed(true);
    },
    [editedUnifiedDoc, unified.document, hwCapturedMeta, isLight]
  );

  // Sync incoming seed from Chat "Plein écran" button or inter-module "Ouvrir sur le Tableau" bridge
  useEffect(() => {
    if (!seed || seed.id === lastConsumedSeedIdRef.current) return;
    lastConsumedSeedIdRef.current = seed.id;
    setViewMode("board");
    const cleanTitle = sanitizeBoardTitle(
      seed.title || seed.prompt || "Explication interactive"
    );
    if (!seed.responseText.trim() && seed.prompt.trim()) {
      void handleSendTopic(seed.prompt, cleanTitle);
      return;
    }
    setPromptTitle(cleanTitle);
    setResponseText(seed.responseText);
    setEditedUnifiedDoc(null);
    setActiveZoneId(null);
    setCanvasSessionKey((k) => k + 1);
    setFocusRequest({ zoneId: null, nonce: Date.now() });
    setStreamError(null);
    const seedCompiled = compileWhiteboardFromStream(
      seed.responseText,
      isLight,
      { embedStandaloneSmiles: true }
    );
    upsertHistoryEntry(cleanTitle, seed.responseText, seedCompiled.boards.length);
  }, [seed, isLight, upsertHistoryEntry]);

  // Persist active Tableau state locally (including edited strokes & drawings)
  useEffect(() => {
    if (isStreaming) return;
    if (!responseText && !editedUnifiedDoc) return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          prompt: promptTitle,
          responseText,
          editedDoc: editedUnifiedDoc,
        })
      );
      window.dispatchEvent(new Event("xelup-tableau-updated"));
    } catch {
      // ignore quota
    }
  }, [promptTitle, responseText, editedUnifiedDoc, isStreaming]);

  const handleSaveBoard = useCallback(() => {
    const docToSave = editedUnifiedDoc ?? unified.document;
    const cleanPrompt = promptTitle.trim() || "Tableau enregistré";
    const entryId = makeHistoryId(cleanPrompt, responseText || cleanPrompt);
    const entry: TableauHistoryEntry = {
      id: entryId,
      prompt: cleanPrompt,
      responseText,
      editedDoc: docToSave,
      updatedAt: Date.now(),
      zonesCount: Math.max(1, unified.zones.length),
      category: inferCategory(cleanPrompt, responseText),
    };
    setHistory((prev) => {
      const existing = prev.find((item) => item.id === entryId);
      const merged = existing?.pinned ? { ...entry, pinned: true } : entry;
      const filtered = prev.filter((item) => item.id !== entryId);
      return [merged, ...filtered].slice(0, MAX_HISTORY_ITEMS);
    });
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          prompt: cleanPrompt,
          responseText,
          editedDoc: docToSave,
        })
      );
      window.dispatchEvent(new Event("xelup-tableau-updated"));
    } catch {
      // ignore quota
    }
    setJustSavedBoard(true);
    window.setTimeout(() => setJustSavedBoard(false), 1800);
  }, [editedUnifiedDoc, unified.document, unified.zones.length, promptTitle, responseText]);

  const stopNarration = useCallback((resetView = false) => {
    narrationRunIdRef.current += 1;
    pendingTourRef.current = null;
    if (narrationCompletionTimerRef.current !== null) {
      window.clearTimeout(narrationCompletionTimerRef.current);
      narrationCompletionTimerRef.current = null;
    }
    if (pendingBoardRenderTimerRef.current !== null) {
      window.clearTimeout(pendingBoardRenderTimerRef.current);
      pendingBoardRenderTimerRef.current = null;
    }
    narrationAbortRef.current?.abort();
    narrationAbortRef.current = null;
    if (narrationHandleRef.current) {
      narrationHandleRef.current.stop();
      narrationHandleRef.current = null;
    }
    graphRef.current?.reset();
    setActiveHighlight(null);
    if (resetView) {
      setActiveZoneId(null);
      setFocusRequest({ zoneId: null, nonce: Date.now() + Math.random() });
    }
  }, []);

  const handleNewExplanation = useCallback(() => {
    abortRef.current?.abort();
    stopNarration(false);
    setIsStreaming(false);
    setStreamError(null);
    setPromptTitle("Nouveau tableau");
    setResponseText("");
    setEditedUnifiedDoc({
      version: 1,
      elements: [],
    });
    setActiveZoneId(null);
    setInlineOcrStatus("idle");
    setInlineOcrText("");
    setInlineOcrError(null);
    setInlineOcrDismissed(true);
    setHwCapturedMeta(null);
    setChatInput("");
    setCanvasSessionKey((k) => k + 1);
    setFocusRequest({ zoneId: null, nonce: Date.now() });
    setExplanationsOpen(false);
    setCalcOpen(false);
    setTtsOpen(false);
    setViewMode("board");
    try {
      localStorage.removeItem(STORAGE_KEY);
      window.dispatchEvent(new Event("xelup-tableau-updated"));
    } catch {
      // ignore
    }
    window.setTimeout(() => {
      composerInputRef.current?.focus();
    }, 60);
  }, [stopNarration]);

  useEffect(() => {
    return () => {
      narrationRunIdRef.current += 1;
      if (narrationCompletionTimerRef.current !== null) {
        window.clearTimeout(narrationCompletionTimerRef.current);
      }
      if (pendingBoardRenderTimerRef.current !== null) {
        window.clearTimeout(pendingBoardRenderTimerRef.current);
      }
      narrationAbortRef.current?.abort();
      narrationHandleRef.current?.stop();
    };
  }, []);

  const extractNarrationBlocks = useCallback(
    (
      overrideDoc?: WhiteboardDocument,
      overrideZones?: typeof unified.zones
    ): TableauNarrationBlockInput[] => {
      const doc = overrideDoc ?? editedUnifiedDoc ?? unified.document;
      const zones = overrideZones ?? unified.zones;
      if (!doc?.elements?.length) return [];

    // Group graphical elements logically by groupId if present, else by zoneId
    const groups = new Map<
      string,
      {
        id: string;
        zoneId: string;
        groupLabel: string;
        texts: string[];
        minX: number;
        minY: number;
        maxX: number;
        maxY: number;
      }
    >();

    for (const el of doc.elements) {
      if (el.locked) continue;
      const gKey = el.groupId || el.zoneId || "board-main";
      let bucket = groups.get(gKey);
      if (!bucket) {
        bucket = {
          id: gKey.replace(/[^a-zA-Z0-9_-]/g, "_"),
          zoneId: el.zoneId || zones[0]?.id || "",
          groupLabel: el.groupLabel || "",
          texts: [],
          minX: Infinity,
          minY: Infinity,
          maxX: -Infinity,
          maxY: -Infinity,
        };
        groups.set(gKey, bucket);
      }
      if (!bucket.groupLabel && el.groupLabel) {
        bucket.groupLabel = el.groupLabel;
      }
      if (el.text && el.text.trim()) {
        const cleaned = el.text.trim();
        const isZoneHeaderText =
          /^(?:\d+\.\s*)?(?:Schémas?\s*&\s*Structure|Mécanisme\s*&\s*Exemple|Explication\s*&\s*Principe|Exemple\s*pas\s*[àa]\s*pas|Approfondissement)\b/i.test(
            cleaned
          );
        if (!isZoneHeaderText && !bucket.texts.includes(cleaned)) {
          bucket.texts.push(cleaned);
        }
      } else if (el.moleculeSpec) {
        const kindLabel = el.moleculeSpec.isReaction
          ? "Réaction chimique"
          : el.moleculeSpec.style === "condensed"
            ? "Formule condensée"
            : "Formule topologique";
        const molParts = [
          el.moleculeSpec.title || kindLabel,
          el.moleculeSpec.formula ? `(${el.moleculeSpec.formula})` : "",
          el.moleculeSpec.smiles ? `[SMILES: ${el.moleculeSpec.smiles}]` : "",
        ].filter(Boolean);
        bucket.texts.push(molParts.join(" "));
      }
      if (el.points && el.points.length >= 2) {
        for (let i = 0; i < el.points.length; i += 2) {
          const px = el.x + el.points[i];
          const py = el.y + el.points[i + 1];
          if (px < bucket.minX) bucket.minX = px;
          if (py < bucket.minY) bucket.minY = py;
          if (px > bucket.maxX) bucket.maxX = px;
          if (py > bucket.maxY) bucket.maxY = py;
        }
      } else {
        const w = Math.max(24, el.width || 60);
        const h = Math.max(24, el.height || 30);
        if (el.x < bucket.minX) bucket.minX = el.x;
        if (el.y < bucket.minY) bucket.minY = el.y;
        if (el.x + w > bucket.maxX) bucket.maxX = el.x + w;
        if (el.y + h > bucket.maxY) bucket.maxY = el.y + h;
      }
    }

    const isGenericGroupLabel = (lbl: string) =>
      /^(?:calcul\s*pas\s*[àa]\s*pas|l[ée]gende(?:\s*&\s*symboles)?|note|astuce|bloc\s*\d+)$/i.test(
        lbl.trim()
      );

    const fromGroups: TableauNarrationBlockInput[] = Array.from(groups.values())
      .filter((b) => Number.isFinite(b.minX) && b.maxX > b.minX)
      .slice(0, 10)
      .map((b, i) => {
        const zoneMeta = zones.find((z) => z.id === b.zoneId);
        const meaningfulText = b.texts.find((t) => !isGenericGroupLabel(t));
        const label =
          (!isGenericGroupLabel(b.groupLabel) && b.groupLabel?.slice(0, 72)) ||
          meaningfulText?.slice(0, 72) ||
          b.groupLabel?.slice(0, 72) ||
          zoneMeta?.shortLabel ||
          `Notion ${i + 1}`;
        const fullSummary = b.texts.join(" · ").slice(0, 900);
        return {
          id: b.id,
          zoneId: b.zoneId,
          label,
          summary: fullSummary || label,
          bounds: {
            x: b.minX,
            y: b.minY,
            width: Math.max(80, b.maxX - b.minX),
            height: Math.max(48, b.maxY - b.minY),
          },
        };
      });

    if (fromGroups.length >= 2) return fromGroups;

    return zones.slice(0, 8).map((z) => ({
      id: z.id.replace(/[^a-zA-Z0-9_-]/g, "_"),
      zoneId: z.id,
      label: z.shortLabel || z.label,
      summary: z.label,
      bounds: z.bounds,
    }));
  }, [editedUnifiedDoc, unified.document, unified.zones]);

  const playNarrationFromStep = useCallback(
    async (
      steps: EnrichedNarrationStep[],
      startIndex: number,
      runId: number,
      isUserJump = false
    ) => {
      const graph = graphRef.current!;
      for (let i = startIndex; i < steps.length; i++) {
        if (runId !== narrationRunIdRef.current) return;
        const step =
          graph.enterStep(i, isUserJump && i === startIndex) ?? steps[i];
        const zoneColor =
          unified.zones.find((z) => z.id === step.zoneId)?.accent || accentHex;
        const spatialEnabled = graph.getSnapshot().spatialAudioEnabled;

        // Decoupled visual update driven strictly by the State Graph
        // (opacity mask + native annotation style, zero overlay pills)
        if (step.zoneId) setActiveZoneId(step.zoneId);
        setActiveHighlight({
          bounds: step.bounds,
          color: zoneColor,
          annotationStyle: step.annotationStyle || "box",
          semanticZoom: step.zoomScope,
        });
        setFocusRequest({
          zoneId: step.zoneId || null,
          targetBounds: step.bounds,
          highlightColor: zoneColor,
          semanticZoom: step.zoomScope,
          nonce: Date.now() + Math.random(),
        });

        const stepTokens = tokenizeSpeechText(formatStackedFractionsOffline(step.text));
        const rawStepTokens = tokenizeSpeechText(step.text);
        narrationBoundarySeenRef.current = false;
        setNarrationAudioStarted(false);
        setNarrationWordIdx(0);
        setNarrationCurrentSec(0);
        setNarrationTotalSec(undefined);

        const handle = orchestrateVoiceSpeak({
          text: step.text,
          spatialPan: spatialEnabled ? step.spatialPan : 0,
          playSpatialCue: spatialEnabled,
          forceBaseVoice: false,
          title: `tableau-step-${i + 1}`,
          onStart: () => {
            if (runId !== narrationRunIdRef.current) return;
            setNarrationAudioStarted(true);
          },
          onProgress: ({ currentSec, totalSec, ratio }) => {
            if (runId !== narrationRunIdRef.current) return;
            narrationBoundarySeenRef.current = true;
            setNarrationAudioStarted(true);
            setNarrationCurrentSec(currentSec);
            setNarrationTotalSec(totalSec);
            if (stepTokens.length > 0) {
              const targetIdx = Math.min(
                stepTokens.length - 1,
                Math.max(0, Math.round(ratio * (stepTokens.length - 1)))
              );
              setNarrationWordIdx(targetIdx);
            }
          },
          onBoundary: (charIndex) => {
            if (runId !== narrationRunIdRef.current) return;
            narrationBoundarySeenRef.current = true;
            setNarrationAudioStarted(true);
            let found = 0;
            for (let t = 0; t < rawStepTokens.length; t += 1) {
              if (rawStepTokens[t].startChar <= charIndex) found = t;
              else break;
            }
            const clamped = Math.min(Math.max(0, stepTokens.length - 1), found);
            setNarrationWordIdx(clamped);
          },
        });
        narrationHandleRef.current = handle;
        await handle.done;
        if (narrationHandleRef.current === handle) {
          narrationHandleRef.current = null;
        }
        if (runId !== narrationRunIdRef.current) return;
        // Brief natural breath between blocks
        await new Promise((r) => window.setTimeout(r, 220));
      }

      if (runId === narrationRunIdRef.current) {
        graph.complete(promptTitle || "Tableau");
        setActiveHighlight(null);
        setActiveZoneId(null);
        setFocusRequest({
          zoneId: null,
          semanticZoom: "overview",
          nonce: Date.now() + Math.random(),
        });
        if (narrationCompletionTimerRef.current !== null) {
          window.clearTimeout(narrationCompletionTimerRef.current);
        }
        // Automatically dismiss the live transcript HUD so chat & suggestions reappear smoothly
        narrationCompletionTimerRef.current = window.setTimeout(() => {
          narrationCompletionTimerRef.current = null;
          if (runId === narrationRunIdRef.current) {
            graphRef.current?.reset();
          }
        }, 420);
      }
    },
    [accentHex, promptTitle, unified.zones]
  );

  const ORAL_CACHE_KEY = "edulia_tableau_oral_cache_v2";

  const readCachedOralSteps = (
    cacheId: string
  ): { steps: EnrichedNarrationStep[]; fallbackUsed: boolean; fallbackReason?: string } | null => {
    try {
      const raw = localStorage.getItem(ORAL_CACHE_KEY);
      if (!raw) return null;
      const map = JSON.parse(raw) as Record<
        string,
        { steps: EnrichedNarrationStep[]; fallbackUsed?: boolean; fallbackReason?: string }
      >;
      const entry = map[cacheId];
      if (!entry || !Array.isArray(entry.steps) || entry.steps.length === 0) return null;
      return {
        steps: entry.steps,
        fallbackUsed: Boolean(entry.fallbackUsed),
        fallbackReason: entry.fallbackReason,
      };
    } catch {
      return null;
    }
  };

  const writeCachedOralSteps = (
    cacheId: string,
    steps: EnrichedNarrationStep[],
    fallbackUsed: boolean,
    fallbackReason?: string
  ) => {
    try {
      const raw = localStorage.getItem(ORAL_CACHE_KEY);
      const map = (raw ? JSON.parse(raw) : {}) as Record<
        string,
        { steps: EnrichedNarrationStep[]; fallbackUsed?: boolean; fallbackReason?: string; savedAt: number }
      >;
      map[cacheId] = { steps, fallbackUsed, fallbackReason, savedAt: Date.now() };
      // Keep the 25 most recent saved oral presentations so storage stays nimble
      const entries = Object.entries(map);
      if (entries.length > 25) {
        entries.sort((a, b) => (b[1].savedAt || 0) - (a[1].savedAt || 0));
        const trimmed = Object.fromEntries(entries.slice(0, 25));
        localStorage.setItem(ORAL_CACHE_KEY, JSON.stringify(trimmed));
      } else {
        localStorage.setItem(ORAL_CACHE_KEY, JSON.stringify(map));
      }
    } catch {
      // ignore storage quota errors
    }
  };

  const startBoardVoiceTour = useCallback(
    async (
      overrideTitle?: string,
      overrideProse?: string,
      overrideDoc?: WhiteboardDocument,
      overrideZones?: typeof unified.zones
    ) => {
      unlockBaseSpeechSynthesis();
      const graph = graphRef.current!;
      const blocks = extractNarrationBlocks(overrideDoc, overrideZones);
      if (blocks.length === 0) {
        graph.fail("Tracez ou générez d'abord un schéma au tableau.");
        return;
      }

      const candidateDoc = overrideDoc ?? editedUnifiedDoc ?? unified.document;
      // Never deadlock if the board is already rendered or stream has finished
      if (!graph.canStartNarration() && candidateDoc.elements.length > 0) {
        graph.confirmBoardRendered(
          `mounted-${candidateDoc.elements.length}`,
          candidateDoc.elements.length
        );
      }

      pendingTourRef.current = null;
      stopNarration(false);
      const runId = narrationRunIdRef.current;
      const controller = new AbortController();
      narrationAbortRef.current = controller;
      const titleToUse = overrideTitle ?? promptTitle;
      const proseToUse = overrideProse ?? (compiled.prose || responseText);
      const oralSignatureSrc = `${titleToUse}::${blocks.map((b) => b.id).join(",")}::${proseToUse.slice(0, 320)}`;
      let oralHash = 2166136261;
      for (let hi = 0; hi < oralSignatureSrc.length; hi += 1) {
        oralHash ^= oralSignatureSrc.charCodeAt(hi);
        oralHash = Math.imul(oralHash, 16777619);
      }
      const oralCacheId = `${(titleToUse || "tableau").trim().toLowerCase().slice(0, 48)}::${blocks.length}::${(oralHash >>> 0).toString(36)}`;

      const unlocked = graph.startPlanning();
      if (!unlocked) {
        graph.confirmBoardRendered(
          `fallback-${candidateDoc.elements.length}`,
          candidateDoc.elements.length
        );
        graph.startPlanning();
      }

      // Reuse saved oral presentation offline (zero AI regeneration!)
      const cachedOral = readCachedOralSteps(oralCacheId);
      if (cachedOral) {
        const enriched = graph.loadSteps(
          cachedOral.steps,
          titleToUse,
          cachedOral.fallbackUsed,
          cachedOral.fallbackReason
        );
        void playNarrationFromStep(enriched, 0, runId, false);
        return;
      }

      try {
        const narrationPromise = requestTableauNarration({
          title: titleToUse,
          prose: proseToUse,
          blocks,
          signal: controller.signal,
        });
        const raceTimeout = new Promise<never>((_, reject) => {
          window.setTimeout(() => {
            reject(new Error("Délai dépassé pour la synthèse guidée : mode direct activé."));
          }, 5800);
        });
        const result = await Promise.race([narrationPromise, raceTimeout]);
        if (runId !== narrationRunIdRef.current) return;
        if (result.steps.length === 0) {
          throw new Error("Aucune étape retournée par le pont audiovisuel.");
        }
        if (result.fallbackUsed) {
          graph.recordBridgeFailure(
            "BRIDGE_PARTIAL_FALLBACK",
            result.fallbackReason || "Narration IA indisponible : script standard activé.",
            true
          );
        }
        const enriched = graph.loadSteps(
          result.steps,
          titleToUse,
          Boolean(result.fallbackUsed),
          result.fallbackReason
        );
        writeCachedOralSteps(
          oralCacheId,
          enriched,
          Boolean(result.fallbackUsed),
          result.fallbackReason
        );
        void playNarrationFromStep(enriched, 0, runId, false);
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        if (runId !== narrationRunIdRef.current) return;
        controller.abort();
        const reason =
          err instanceof Error
            ? err.message
            : "Pont audiovisuel indisponible.";
        graph.recordBridgeFailure("BRIDGE_FAILED_RECOVERED", reason, true);
        const stdSteps = buildLocalStandardSteps(blocks, proseToUse, "fr");
        const loaded = graph.loadSteps(stdSteps, titleToUse, true, reason);
        writeCachedOralSteps(oralCacheId, loaded, true, reason);
        void playNarrationFromStep(loaded, 0, runId, false);
      }
    },
    [
      compiled.prose,
      editedUnifiedDoc,
      extractNarrationBlocks,
      playNarrationFromStep,
      promptTitle,
      responseText,
      stopNarration,
      unified.document,
      unified.zones,
    ]
  );

  // Explicit memory render confirmation callback wired to WhiteboardCanvas
  const handleBoardRenderedConfirmed = useCallback(
    (info: { signature: string; elementCount: number }) => {
      const graph = graphRef.current!;
      graph.confirmBoardRendered(info.signature, info.elementCount);
      if (pendingBoardRenderTimerRef.current !== null) {
        window.clearTimeout(pendingBoardRenderTimerRef.current);
        pendingBoardRenderTimerRef.current = null;
      }
      const pending = pendingTourRef.current;
      if (pending && info.elementCount > 0) {
        pendingTourRef.current = null;
        void startBoardVoiceTour(
          pending.title,
          pending.prose,
          pending.doc,
          pending.zones
        );
      }
    },
    [startBoardVoiceTour]
  );

  const handleReplayTour = useCallback(() => {
    const graph = graphRef.current!;
    const replaySteps = graph.getReplayableSteps();
    if (replaySteps.length === 0) {
      void startBoardVoiceTour();
      return;
    }
    narrationRunIdRef.current += 1;
    if (narrationHandleRef.current) {
      narrationHandleRef.current.stop();
      narrationHandleRef.current = null;
    }
    const runId = narrationRunIdRef.current;
    void playNarrationFromStep(replaySteps, 0, runId, true);
  }, [playNarrationFromStep, startBoardVoiceTour]);

  const handleJumpNarrationStep = useCallback(
    (nextIdx: number) => {
      if (narrationSteps.length === 0) return;
      const clamped = Math.max(0, Math.min(narrationSteps.length - 1, nextIdx));
      narrationRunIdRef.current += 1;
      if (narrationHandleRef.current) {
        narrationHandleRef.current.stop();
        narrationHandleRef.current = null;
      }
      const runId = narrationRunIdRef.current;
      void playNarrationFromStep(narrationSteps, clamped, runId, true);
    },
    [narrationSteps, playNarrationFromStep]
  );

  const handleResumeAfterQuestion = useCallback(() => {
    const graph = graphRef.current!;
    if (narrationSteps.length === 0) return;
    narrationRunIdRef.current += 1;
    if (narrationHandleRef.current) {
      narrationHandleRef.current.stop();
      narrationHandleRef.current = null;
    }
    const resumeIdx = graph.beginResume();
    const runId = narrationRunIdRef.current;
    void playNarrationFromStep(narrationSteps, resumeIdx, runId, false);
  }, [narrationSteps, playNarrationFromStep]);

  const handleAskMidTourQuestion = useCallback(
    async (question: string) => {
      const cleanQ = question.trim();
      if (!cleanQ) return;
      const graph = graphRef.current!;
      const runId = ++narrationRunIdRef.current;
      if (narrationHandleRef.current) {
        narrationHandleRef.current.stop();
        narrationHandleRef.current = null;
      }
      const pausedIdx = graph.pauseForQuestion(cleanQ);
      const step = graph.getSnapshot().steps[pausedIdx];
      graph.setAnsweringQuestion();
      setChatInput("");

      try {
        const answer = await requestTableauQuickAnswer({
          question: cleanQ,
          title: promptTitle,
          currentStepLabel: step?.label,
          currentStepText: step?.text,
          boardContext: compiled.prose || responseText,
        });
        if (runId !== narrationRunIdRef.current) return;
        graph.setQuestionAnswer(answer);
        const handle = orchestrateVoiceSpeak({
          text: answer,
          spatialPan: step?.spatialPan ?? 0,
          title: "tableau-mid-answer",
        });
        narrationHandleRef.current = handle;
        await handle.done;
        if (narrationHandleRef.current === handle) {
          narrationHandleRef.current = null;
        }
      } catch {
        if (runId !== narrationRunIdRef.current) return;
        graph.setQuestionAnswer(
          "Bonne question ! Je suis prêt à reprendre la visite guidée juste où nous nous étions arrêtés."
        );
      }
    },
    [compiled.prose, promptTitle, responseText]
  );

  const handleToggleNarrationPause = useCallback(() => {
    const graph = graphRef.current!;
    if (
      graphSnap.phase === "narrating" ||
      graphSnap.phase === "fallback_standard" ||
      graphSnap.phase === "answering_question"
    ) {
      if (narrationHandleRef.current) {
        narrationHandleRef.current.pause();
      }
      graph.pause();
    } else if (graphSnap.phase === "paused_for_question") {
      handleResumeAfterQuestion();
    } else if (graphSnap.phase === "paused" && narrationHandleRef.current) {
      graph.resumeInPlace();
      narrationHandleRef.current.resume();
    } else if (
      (graphSnap.phase === "paused" || graphSnap.phase === "completed") &&
      narrationSteps.length > 0
    ) {
      const resumeAt =
        graphSnap.phase === "completed"
          ? 0
          : narrationIdx >= 0
            ? narrationIdx
            : 0;
      const runId = ++narrationRunIdRef.current;
      void playNarrationFromStep(narrationSteps, resumeAt, runId, false);
    }
  }, [
    graphSnap.phase,
    handleResumeAfterQuestion,
    narrationIdx,
    narrationSteps,
    playNarrationFromStep,
  ]);

  const handleJumpToZone = (zoneId: string | null) => {
    setActiveHighlight(null);
    setActiveZoneId(zoneId);
    if (zoneId) {
      const z = unified.zones.find((item) => item.id === zoneId);
      if (z) graphRef.current?.recordBlockClick(zoneId, z.shortLabel || z.label);
    }
    setFocusRequest({ zoneId, nonce: Date.now() + Math.random() });
  };

  const handleRestoreHistory = (entry: TableauHistoryEntry) => {
    if (openBoardTimerRef.current !== null) {
      window.clearTimeout(openBoardTimerRef.current);
    }
    setOpeningBoard({ title: entry.prompt, category: entry.category });

    openBoardTimerRef.current = window.setTimeout(() => {
      openBoardTimerRef.current = null;
      abortRef.current?.abort();
      stopNarration(false);
      setIsStreaming(false);
      setStreamError(null);
      setPromptTitle(entry.prompt);
      setResponseText(entry.responseText);
      setEditedUnifiedDoc(entry.editedDoc ?? null);
      setActiveZoneId(null);
      setCanvasSessionKey((k) => k + 1);
      setFocusRequest({ zoneId: null, nonce: Date.now() });
      setExplanationsOpen(false);
      setCalcOpen(false);
      setTtsOpen(false);
      setViewMode("board");
      setOpeningBoard(null);
    }, 2000);
  };

  const handleExitBoard = useCallback(() => {
    abortRef.current?.abort();
    setIsStreaming(false);
    stopNarration(false);
    setTtsOpen(false);
    setExplanationsOpen(false);
    setCalcOpen(false);
    setHwOpen(false);

    const hasEditedElements = (editedUnifiedDoc?.elements?.length ?? 0) > 0;
    const hasProse = responseText.trim().length >= 30;
    if (hasEditedElements || hasProse) {
      const docToSave = editedUnifiedDoc ?? unified.document;
      const cleanPrompt = promptTitle.trim() || "Tableau enregistré";
      const entryId = makeHistoryId(cleanPrompt, responseText || cleanPrompt);
      const entry: TableauHistoryEntry = {
        id: entryId,
        prompt: cleanPrompt,
        responseText,
        editedDoc: docToSave,
        updatedAt: Date.now(),
        zonesCount: Math.max(1, unified.zones.length),
        category: inferCategory(cleanPrompt, responseText),
      };
      setHistory((prev) => {
        const existing = prev.find((item) => item.id === entryId);
        const merged = existing?.pinned ? { ...entry, pinned: true } : entry;
        const filtered = prev.filter((item) => item.id !== entryId);
        return [merged, ...filtered].slice(0, MAX_HISTORY_ITEMS);
      });
    }

    setViewMode("hub");
  }, [editedUnifiedDoc, promptTitle, responseText, stopNarration, unified.document, unified.zones.length]);

  const handleDeleteHistory = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setHistory((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) {
        const trashedEntry: TableauHistoryEntry = {
          ...target,
          pinned: false,
          deletedAt: Date.now(),
        };
        setTrash((tPrev) => [
          trashedEntry,
          ...tPrev.filter((it) => it.id !== id),
        ]);
        setTrashToast({ id: target.id, title: target.prompt });
        if (trashToastTimerRef.current !== null) {
          window.clearTimeout(trashToastTimerRef.current);
        }
        trashToastTimerRef.current = window.setTimeout(() => {
          setTrashToast(null);
          trashToastTimerRef.current = null;
        }, 4500);
      }
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleRestoreFromTrash = (id: string) => {
    setTrash((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) {
        const { deletedAt: _ignored, ...restored } = target;
        void _ignored;
        setHistory((hPrev) => [
          { ...restored, updatedAt: Date.now() },
          ...hPrev.filter((it) => it.id !== id),
        ].slice(0, MAX_HISTORY_ITEMS));
      }
      return prev.filter((item) => item.id !== id);
    });
    setTrashToast((curr) => (curr?.id === id ? null : curr));
  };

  const handlePermanentDeleteTrash = (id: string) => {
    setTrash((prev) => prev.filter((item) => item.id !== id));
  };

  const handleEmptyTrash = () => {
    setTrash([]);
  };

  const handleTogglePinHistory = (id: string) => {
    setHistory((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, pinned: !item.pinned } : item
      )
    );
  };

  const handleSendTopic = async (rawPrompt?: string, overrideTitle?: string) => {
    const query = (rawPrompt ?? chatInput).trim();
    if (!query || isStreaming) return;
    const cleanTitle = sanitizeBoardTitle(overrideTitle || query);

    // Mid-explanation pause/answer/resume flow when a Tableau voice tour is active
    const activePhase = graphRef.current?.getSnapshot().phase;
    if (
      !rawPrompt &&
      (activePhase === "narrating" ||
        activePhase === "fallback_standard" ||
        activePhase === "paused" ||
        activePhase === "paused_for_question")
    ) {
      void handleAskMidTourQuestion(query);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    stopNarration(false);
    setChatInput("");
    setPromptTitle(cleanTitle);
    setResponseText("");
    setEditedUnifiedDoc(null);
    setActiveZoneId(null);
    setCanvasSessionKey((k) => k + 1);
    setViewMode("board");
    setStreamError(null);
    setIsStreaming(true);

    const enrichedPrompt = `${query}\n\n[Tableau en direct — PÉDAGOGIE PROGRESSIVE UNIVERSELLE : Sauf si l'élève demande explicitement de sauter les bases, démarre TOUJOURS des notions fondamentales simples (ce qu'est chaque objet, grandeur, angle ou espèce chimique isolément + intuition concrète), puis détaille EXPLICITEMENT chaque étape intermédiaire de conversion ou de démonstration (ex. cercle unité R=1, π rad = 180° ⇒ π/6 = 30°, calcul de cos et sin) avant d'aller vers l'approfondissement, l'exemple chiffré résolu pas à pas et le piège d'examen. Ne fais JAMAIS de présentation méta de l'interface. EN PARALLÈLE, trace obligatoirement DEUX ZONES bien délimitées et sans aucun chevauchement via deux blocs wb : Zone 1 (bases visuelles à gauche + légende des définitions réelles à droite x >= 400), et Zone 2 (démonstration / conversion / exemple pas à pas avec carte equation à droite x >= 400). Pour un cercle trigonométrique, utilise TOUJOURS {"op":"trig",...} (jamais de circle nu avec des lignes séparées) ; en physique-chimie, utilise molecule, semi-developed, zigzag, network et experiment.]`;

    try {
      const response = await apiFetch("/api/chat", {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modelId,
          thinkingLevel,
          prompt: enrichedPrompt,
          history: [],
          allowWhiteboard: true,
        }),
      });

      let accumulated = "";
      await consumeChatStream(response, (ev) => {
        if (ev.type === "chunk" && !ev.isThought && ev.text) {
          accumulated += ev.text;
          setResponseText(accumulated);
        } else if (ev.type === "error") {
          setStreamError(ev.error || "Erreur lors de la génération.");
        }
      });

      if (accumulated.trim()) {
        const finalCompiled = compileWhiteboardFromStream(accumulated, isLight, {
          embedStandaloneSmiles: true,
        });
        upsertHistoryEntry(cleanTitle, accumulated, finalCompiled.boards.length);
        const hasCompiledEls = finalCompiled.boards.some(
          (b) => b.document.elements.length > 0
        );
        if (hasCompiledEls && !controller.signal.aborted) {
          const finalUnified = buildUnifiedZonesDocument(
            finalCompiled.boards,
            {},
            isLight,
            cleanTitle
          );
          pendingTourRef.current = {
            title: cleanTitle,
            prose: finalCompiled.prose || accumulated,
            doc: finalUnified.document,
            zones: finalUnified.zones,
          };
          graphRef.current?.requestAwaitBoardRender();
          // Safety release in case WhiteboardCanvas already rendered identical elements
          if (pendingBoardRenderTimerRef.current !== null) {
            window.clearTimeout(pendingBoardRenderTimerRef.current);
          }
          pendingBoardRenderTimerRef.current = window.setTimeout(() => {
            pendingBoardRenderTimerRef.current = null;
            const pending = pendingTourRef.current;
            if (pending) {
              pendingTourRef.current = null;
              graphRef.current?.confirmBoardRendered(
                `auto-${pending.doc.elements.length}`,
                pending.doc.elements.length
              );
              void startBoardVoiceTour(
                pending.title,
                pending.prose,
                pending.doc,
                pending.zones
              );
            }
          }, 420);
        }
      }
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        setStreamError("Impossible de contacter l'assistant pour le tableau.");
      }
    } finally {
      setIsStreaming(false);
    }
  };

  const handleToggleTableauMic = async () => {
    if (isTableauTranscribing || isStreaming) return;
    if (isTableauRecording && tableauRecorderRef.current) {
      setIsTableauRecording(false);
      setIsTableauTranscribing(true);
      try {
        const spoken = await tableauRecorderRef.current.stop();
        tableauRecorderRef.current = null;
        if (spoken.trim()) {
          const activePhase = graphRef.current?.getSnapshot().phase;
          if (
            activePhase === "narrating" ||
            activePhase === "paused" ||
            activePhase === "paused_for_question"
          ) {
            void handleAskMidTourQuestion(spoken.trim());
          } else {
            void handleSendTopic(spoken.trim());
          }
        }
      } catch (err) {
        setStreamError(
          err instanceof Error
            ? err.message
            : "Impossible de transcrire votre voix."
        );
      } finally {
        setIsTableauTranscribing(false);
      }
      return;
    }

    setStreamError(null);
    try {
      const rec = await startVoiceRecording();
      tableauRecorderRef.current = rec;
      setIsTableauRecording(true);
    } catch (err) {
      setStreamError(
        err instanceof Error
          ? err.message
          : "Autorisez le microphone pour parler au tableau."
      );
    }
  };

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    const list = history.filter((item) => {
      if (!q) return true;
      const sub = inferTableauSubGroup(item.category, item.prompt, item.responseText);
      return (
        item.prompt.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        sub.toLowerCase().includes(q) ||
        item.responseText.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
      if (pinDiff !== 0) return pinDiff;
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
  }, [history, historySearch]);

  const pinnedEntries = useMemo(
    () => filteredHistory.filter((item) => Boolean(item.pinned)),
    [filteredHistory]
  );

  const unpinnedEntries = useMemo(
    () => filteredHistory.filter((item) => !item.pinned),
    [filteredHistory]
  );

  const dynamicSubjectGroups = useMemo(() => {
    const map = new Map<string, typeof filteredHistory>();
    for (const item of filteredHistory) {
      if (item.pinned) continue;
      const sub = inferTableauSubGroup(item.category, item.prompt, item.responseText);
      const list = map.get(sub) ?? [];
      list.push(item);
      map.set(sub, list);
    }
    const preferredOrder = [
      "Physique",
      "Chimie",
      "Mathématiques",
      "SVT",
      "Philosophie",
      "Histoire-Géographie",
      "Histoire",
      "Géographie",
      "Français",
      "Anglais",
      "NSI",
      "SES",
    ];
    return Array.from(map.entries())
      .map(([name, items]) => ({
        name,
        items,
        swatch: getSubjectSwatch(name),
      }))
      .sort((a, b) => {
        const ia = preferredOrder.indexOf(a.name);
        const ib = preferredOrder.indexOf(b.name);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return a.name.localeCompare(b.name, "fr");
      });
  }, [filteredHistory]);

  const tableauRailTocItems = useMemo<RailTocItem[]>(() => {
    const items: RailTocItem[] = [];
    if (pinnedEntries.length > 0) {
      items.push({
        id: "tbl-section-epingles",
        label: "Épinglés",
        depth: 0,
        color: "#fbbf24",
        pinned: true,
      });
    }
    for (const group of dynamicSubjectGroups) {
      items.push({
        id: slugBoardAnchor("tbl-sub", group.name),
        label: group.name,
        depth: 0,
        color: group.swatch.hex,
      });
    }
    return items;
  }, [dynamicSubjectGroups, pinnedEntries.length]);

  const bubbleClass = isLight
    ? "border border-black/10 bg-white/92 text-slate-800 shadow-[0_8px_24px_-8px_rgba(15,23,42,0.18)] backdrop-blur-md"
    : "border border-white/[0.12] bg-[#0a0a0a]/90 text-white/90 shadow-[0_12px_30px_-10px_rgba(0,0,0,0.92)] backdrop-blur-md";

  const topLeftZoneNav = (
    <div
      className={`flex flex-wrap items-center gap-1 rounded-full p-1 ${bubbleClass}`}
      role="group"
      aria-label="Zones du tableau"
    >
      <button
        type="button"
        onClick={() => handleJumpToZone(null)}
        style={
          activeZoneId === null
            ? { backgroundColor: accentHex, color: "#0b0d12" }
            : undefined
        }
        className={`inline-flex h-6 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
          activeZoneId === null
            ? "shadow-xs"
            : isLight
              ? "text-slate-700 hover:bg-black/6"
              : "text-white/80 hover:bg-white/10"
        }`}
      >
        <Layers className="size-3 shrink-0" />
        <span>Vue globale</span>
      </button>

      {unified.zones.map((zone) => {
        const isActive = activeZoneId === zone.id;
        return (
          <button
            key={zone.id}
            type="button"
            onClick={() => handleJumpToZone(zone.id)}
            title={zone.label}
            style={
              isActive
                ? { backgroundColor: zone.accent, color: "#0b0d12" }
                : undefined
            }
            className={`inline-flex h-6 cursor-pointer items-center rounded-full px-2.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
              isActive
                ? "shadow-xs"
                : isLight
                  ? "text-slate-700 hover:bg-black/6"
                  : "text-white/80 hover:bg-white/10"
            }`}
          >
            {zone.shortLabel}
          </button>
        );
      })}
    </div>
  );

  const handleSendBoardToChat = useCallback(() => {
    const context = (compiled.prose || responseText || promptTitle || "").trim();
    const msg = context
      ? `Voici mon tableau « ${promptTitle} » :\n\n${context.slice(0, 1400)}\n\nPeux-tu poursuivre ou approfondir cette explication avec moi ?`
      : `Aide-moi à approfondir le sujet « ${promptTitle} » de mon tableau.`;
    if (onSendToChat) {
      onSendToChat(msg);
    } else if (onBackToChat) {
      onBackToChat();
    }
  }, [compiled.prose, responseText, promptTitle, onSendToChat, onBackToChat]);

  const topRightControls = (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => {
          setCalcOpen((prev) => !prev);
          setJsxStudioOpen(false);
          setExplanationsOpen(false);
        }}
        aria-expanded={calcOpen}
        title="Ouvrir la calculatrice visuelle"
        aria-label="Calculatrice"
        style={calcOpen ? { borderColor: accentHex, color: accentHex } : undefined}
        className={`group inline-flex h-8 cursor-pointer items-center rounded-full px-2.5 text-[11.5px] font-semibold whitespace-nowrap transition-all duration-200 ${bubbleClass}`}
      >
        <Calculator className="size-3.5 shrink-0" style={{ color: accentHex }} />
        <span className="max-w-0 overflow-hidden opacity-0 transition-all duration-200 group-hover:ml-1.5 group-hover:max-w-[96px] group-hover:opacity-100">
          Calculatrice
        </span>
      </button>

      <button
        type="button"
        onClick={() => {
          setJsxStudioOpen((prev) => !prev);
          setCalcOpen(false);
          setExplanationsOpen(false);
        }}
        aria-expanded={jsxStudioOpen}
        title="Ouvrir le repère interactif 2D transparent (JSXGraph)"
        aria-label="Repère 2D"
        style={jsxStudioOpen ? { borderColor: accentHex, color: accentHex } : undefined}
        className={`group inline-flex h-8 cursor-pointer items-center rounded-full px-2.5 text-[11.5px] font-semibold whitespace-nowrap transition-all duration-200 ${bubbleClass}`}
      >
        <Compass className="size-3.5 shrink-0" style={{ color: accentHex }} />
        <span className="max-w-0 overflow-hidden opacity-0 transition-all duration-200 group-hover:ml-1.5 group-hover:max-w-[110px] group-hover:opacity-100">
          Repère 2D
        </span>
      </button>

      <button
        type="button"
        onClick={handleSaveBoard}
        title="Enregistrer ce tableau et vos annotations"
        aria-label="Enregistrer"
        className={`group inline-flex h-8 cursor-pointer items-center rounded-full px-2.5 text-[11.5px] font-semibold whitespace-nowrap transition-all duration-200 ${bubbleClass}`}
        style={
          justSavedBoard
            ? { borderColor: "#10b981", color: "#10b981" }
            : undefined
        }
      >
        {justSavedBoard ? (
          <Check className="size-3.5 shrink-0" />
        ) : (
          <Save className="size-3.5 shrink-0" style={{ color: accentHex }} />
        )}
        <span className="max-w-0 overflow-hidden opacity-0 transition-all duration-200 group-hover:ml-1.5 group-hover:max-w-[96px] group-hover:opacity-100">
          {justSavedBoard ? "Enregistré" : "Enregistrer"}
        </span>
      </button>

      <button
        type="button"
        onClick={() => void runBoardHandwriting("transcribe")}
        title="Retranscrire vos écritures en document (PDF, DOCX, MD)"
        aria-label="Retranscrire"
        className={`group inline-flex h-8 cursor-pointer items-center rounded-full px-2.5 text-[11.5px] font-semibold whitespace-nowrap transition-all duration-200 ${bubbleClass}`}
      >
        <ScanSearch className="size-3.5 shrink-0" style={{ color: accentHex }} />
        <span className="max-w-0 overflow-hidden opacity-0 transition-all duration-200 group-hover:ml-1.5 group-hover:max-w-[100px] group-hover:opacity-100">
          Retranscrire
        </span>
      </button>

      <button
        type="button"
        onClick={() => {
          setExplanationsOpen((prev) => !prev);
          setCalcOpen(false);
          setJsxStudioOpen(false);
        }}
        aria-expanded={explanationsOpen}
        title="Explications détaillées"
        aria-label="Explications"
        style={
          explanationsOpen
            ? { borderColor: accentHex, color: accentHex }
            : undefined
        }
        className={`group inline-flex h-8 cursor-pointer items-center rounded-full px-2.5 text-[11.5px] font-semibold whitespace-nowrap transition-all duration-200 ${bubbleClass}`}
      >
        <BookOpenText className="size-3.5 shrink-0" />
        <span className="max-w-0 overflow-hidden opacity-0 transition-all duration-200 group-hover:ml-1.5 group-hover:max-w-[120px] group-hover:opacity-100">
          Explications{isStreaming ? " · direct" : ""}
        </span>
      </button>

      <button
        type="button"
        onClick={() => {
          if (narrationStatus === "playing" || narrationStatus === "loading") {
            stopNarration(true);
          } else {
            void startBoardVoiceTour();
          }
        }}
        title="Explication orale guidée (tracker & surbrillance synchronisés)"
        aria-label="Expliquer à voix haute"
        aria-pressed={narrationStatus === "playing" || narrationStatus === "loading"}
        style={
          narrationStatus === "playing" || narrationStatus === "loading"
            ? { borderColor: "#F2542D", color: isLight ? "#C23E1C" : "#FF8E72" }
            : undefined
        }
        className={`group inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-[11.5px] font-semibold whitespace-nowrap transition-all duration-200 ${bubbleClass}`}
      >
        {narrationStatus === "loading" ? (
          <Loader2 className="size-3.5 shrink-0 animate-spin text-[#F2542D]" />
        ) : (
          <span
            aria-hidden="true"
            className="inline-flex h-3.5 items-center gap-[2px]"
          >
            <span
              className={`w-[3px] rounded-full bg-[#F2542D] transition-all ${
                narrationStatus === "playing" ? "h-3 animate-pulse" : "h-1.5"
              }`}
            />
            <span
              className={`w-[3px] rounded-full bg-[#F2542D] transition-all ${
                narrationStatus === "playing" ? "h-3.5 animate-pulse" : "h-3"
              }`}
              style={{ animationDelay: "120ms" }}
            />
            <span
              className={`w-[3px] rounded-full bg-[#F2542D] transition-all ${
                narrationStatus === "playing" ? "h-2 animate-pulse" : "h-2"
              }`}
              style={{ animationDelay: "240ms" }}
            />
          </span>
        )}
        <span className="max-w-0 overflow-hidden opacity-0 transition-all duration-200 group-hover:ml-0.5 group-hover:max-w-[132px] group-hover:opacity-100">
          {narrationStatus === "playing"
            ? "Arrêter la voix"
            : narrationStatus === "loading"
              ? "Préparation…"
              : "Expliquer à l'oral"}
        </span>
      </button>

      <button
        type="button"
        onClick={handleExitBoard}
        title="Quitter le tableau"
        aria-label="Quitter le tableau"
        className={`inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors ${bubbleClass}`}
      >
        <X className="size-3.5" />
      </button>
    </div>
  );

  const isOralExplanationActive =
    graphSnap.phase === "awaiting_board_render" ||
    graphSnap.phase === "planning" ||
    graphSnap.phase === "narrating" ||
    graphSnap.phase === "fallback_standard" ||
    graphSnap.phase === "paused" ||
    graphSnap.phase === "paused_for_question" ||
    graphSnap.phase === "answering_question";

  const showNarrationHud =
    Boolean(narrationError) ||
    (graphSnap.phase !== "idle" && graphSnap.phase !== "board_ready");

  const loadingOverlay = (
    <AnimatePresence>
      {openingBoard && (
        <motion.div
          key="tableau-loading-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className={`fixed inset-0 z-[180] flex flex-col items-center justify-center gap-4 backdrop-blur-md ${
            isLight ? "bg-[#f6f7fb]/92 text-slate-900" : "bg-black/94 text-white"
          }`}
          role="status"
          aria-live="polite"
        >
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.25 }}
            className="relative flex size-14 items-center justify-center"
          >
            <div
              className={`absolute inset-0 rounded-full border-2 ${
                isLight ? "border-black/10" : "border-white/12"
              }`}
            />
            <div
              className="absolute inset-0 animate-spin rounded-full border-2 border-transparent"
              style={{
                borderTopColor: accentHex,
                borderRightColor: accentHex,
                animationDuration: "0.62s",
              }}
            />
          </motion.div>
          <div className="flex flex-col items-center gap-1 text-center">
            <p className="text-[15px] font-semibold tracking-tight">
              Chargement de la page
            </p>
            <p
              className={`max-w-[320px] truncate text-xs ${
                isLight ? "text-slate-500" : "text-white/55"
              }`}
            >
              {openingBoard.title}
            </p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (viewMode === "hub") {
    return (
      <section
        aria-label="Mes tableaux blancs"
        className={`relative flex h-full w-full flex-1 overflow-hidden ${
          isLight ? "bg-[#f6f7fb] text-slate-900" : "bg-[var(--background)] text-white"
        }`}
      >
        <div
          ref={hubScrollRef}
          className={`no-scrollbar flex h-full flex-1 flex-col overflow-y-auto px-5 py-7 sm:px-8 sm:py-8 ${
            tableauRailTocItems.length > 0 ? "lg:pr-14" : ""
          }`}
        >
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
            {/* Single header row with centered search bar aligned with title & Rubriques */}
            <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-[1fr_auto_1fr]">
              <div className="flex items-center gap-3">
                <h1 className="text-xl font-bold tracking-tight whitespace-nowrap">Tableaux</h1>
                <button
                  type="button"
                  onClick={handleNewExplanation}
                  className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-semibold whitespace-nowrap transition-opacity hover:opacity-90"
                  style={{
                    backgroundColor: isLight ? "#12141a" : "#ffffff",
                    color: isLight ? "#ffffff" : "#000000",
                  }}
                >
                  <Plus className="size-3.5" />
                  <span>Nouveau tableau</span>
                </button>
              </div>

              <div className="flex items-center justify-center sm:justify-self-center">
                <div
                  className={`flex h-9 w-full items-center gap-2 rounded-xl border px-3 sm:w-72 ${
                    isLight
                      ? "border-black/10 bg-white text-slate-900"
                      : "border-white/15 bg-black text-white"
                  }`}
                >
                  <Search className="size-3.5 shrink-0 opacity-50" />
                  <input
                    type="text"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="Rechercher un tableau…"
                    className="w-full bg-transparent text-xs outline-none placeholder:opacity-55"
                  />
                  {historySearch && (
                    <button
                      type="button"
                      onClick={() => setHistorySearch("")}
                      aria-label="Effacer la recherche"
                      className="cursor-pointer opacity-50 hover:opacity-100"
                    >
                      <X className="size-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="hidden sm:block" aria-hidden="true" />
            </div>

            {/* Pinned section with compact header spacing + 3-item PagedCarousel */}
            <AnimatePresence initial={false}>
              {pinnedEntries.length > 0 && (() => {
                const pinnedPages = Math.ceil(pinnedEntries.length / 3);
                return (
                  <motion.div
                    id="tbl-section-epingles"
                    layout
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                    className="flex flex-col gap-1 scroll-mt-6"
                  >
                    <div className="flex items-center gap-2 pb-1">
                      <h2 className="text-[13px] font-bold tracking-tight whitespace-nowrap">
                        Épinglés
                      </h2>
                      <span className="text-[11px] font-medium text-[var(--foreground-muted)] tabular-nums">
                        {pinnedEntries.length}
                      </span>
                    </div>
                    <PagedCarousel
                      pageCount={pinnedPages}
                      resetKey={`pinned-${historySearch}-${pinnedEntries.length}`}
                      ariaLabel="Tableaux épinglés"
                      minHeight={260}
                      renderPage={(pageIdx) => {
                        const slice = pinnedEntries.slice(pageIdx * 3, pageIdx * 3 + 3);
                        return (
                          <div className="grid w-full grid-cols-3 items-start gap-3 px-2 pt-0.5 pb-2 sm:gap-4">
                            {slice.map((entry) => (
                              <motion.div
                                key={entry.id}
                                id={`tbl-item-${entry.id}`}
                                layout
                                layoutId={`tableau-card-slot-${entry.id}`}
                                transition={{ type: "spring", stiffness: 270, damping: 28 }}
                                className="mx-auto w-full max-w-[308px]"
                              >
                                <TableauGalleryCard
                                  title={entry.prompt}
                                  category={inferTableauSubGroup(
                                    entry.category,
                                    entry.prompt,
                                    entry.responseText
                                  )}
                                  zonesCount={entry.zonesCount}
                                  relativeTime={formatHistoryDate(entry.updatedAt)}
                                  pinned={true}
                                  isLight={isLight}
                                  editedDoc={entry.editedDoc}
                                  responseText={entry.responseText}
                                  onOpen={() => handleRestoreHistory(entry)}
                                  onTogglePin={() => handleTogglePinHistory(entry.id)}
                                  onDelete={(e) => handleDeleteHistory(entry.id, e)}
                                />
                              </motion.div>
                            ))}
                          </div>
                        );
                      }}
                    />
                  </motion.div>
                );
              })()}
            </AnimatePresence>

            {/* Clear separator line between pinned and non-pinned tableaux */}
            {pinnedEntries.length > 0 && unpinnedEntries.length > 0 && (
              <div
                role="separator"
                className={`h-px w-full ${
                  isLight ? "bg-black/10" : "bg-white/12"
                }`}
              />
            )}

            {/* Non-pinned tableaux in a 3-column vertical scrolling grid (no carousel) */}
            {unpinnedEntries.length > 0 && (
              <div className="grid w-full grid-cols-1 gap-4 pb-6 sm:grid-cols-2 lg:grid-cols-3">
                {unpinnedEntries.map((entry) => (
                  <motion.div
                    key={entry.id}
                    id={`tbl-item-${entry.id}`}
                    layout
                    layoutId={`tableau-card-slot-${entry.id}`}
                    transition={{ type: "spring", stiffness: 270, damping: 28 }}
                    className="mx-auto w-full max-w-[320px]"
                  >
                    <TableauGalleryCard
                      title={entry.prompt}
                      category={inferTableauSubGroup(
                        entry.category,
                        entry.prompt,
                        entry.responseText
                      )}
                      zonesCount={entry.zonesCount}
                      relativeTime={formatHistoryDate(entry.updatedAt)}
                      pinned={false}
                      isLight={isLight}
                      editedDoc={entry.editedDoc}
                      responseText={entry.responseText}
                      onOpen={() => handleRestoreHistory(entry)}
                      onTogglePin={() => handleTogglePinHistory(entry.id)}
                      onDelete={(e) => handleDeleteHistory(entry.id, e)}
                    />
                  </motion.div>
                ))}
              </div>
            )}

            {filteredHistory.length === 0 && (
              <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-[var(--border-subtle)] py-12 text-center">
                <p
                  className={`text-xs ${
                    isLight ? "text-slate-500" : "text-white/55"
                  }`}
                >
                  {historySearch.trim()
                    ? `Aucun tableau ne correspond à « ${historySearch} ».`
                    : "Aucun tableau disponible."}
                </p>
                <button
                  type="button"
                  onClick={handleNewExplanation}
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-3 text-xs font-semibold hover:bg-[var(--surface-subtle)]"
                >
                  <Plus className="size-3.5" />
                  <span>Créer un tableau</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Exact same floating translucent right RailToc bubble as Matières & Cours, with Corbeille beside Rubriques */}
        <CollapsibleRailToc
          items={tableauRailTocItems}
          containerRef={hubScrollRef}
          title="Rubriques"
          accentHex={accentHex}
          className="top-7 sm:top-8"
          headerLeading={
            <button
              type="button"
              onClick={() => setTrashOpen(true)}
              aria-label={`Ouvrir la corbeille (${trash.length})`}
              title="Corbeille (conservation 30 jours)"
              className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-semibold shadow-md backdrop-blur-md transition-colors ${
                trashOpen
                  ? "border-rose-400/50 bg-rose-500/15 text-rose-400"
                  : "border-[var(--border-subtle)] bg-[var(--surface)]/80 text-[var(--foreground)] hover:border-[var(--border-strong)] hover:bg-[var(--surface)]"
              }`}
            >
              <Trash2 className="size-3.5 shrink-0" />
              <span className="whitespace-nowrap">Corbeille</span>
              {trash.length > 0 && (
                <span className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-rose-500/20 px-1 text-[10px] font-bold text-rose-400 tabular-nums">
                  {trash.length}
                </span>
              )}
            </button>
          }
        />

        {/* Mobile/tablet Corbeille button when desktop rail is hidden */}
        <button
          type="button"
          onClick={() => setTrashOpen(true)}
          aria-label={`Ouvrir la corbeille (${trash.length})`}
          className="fixed right-4 bottom-5 z-30 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface)]/90 px-3 text-xs font-semibold text-[var(--foreground)] shadow-lg backdrop-blur-md lg:hidden"
        >
          <Trash2 className="size-3.5" />
          <span>Corbeille</span>
          {trash.length > 0 && (
            <span className="rounded-full bg-rose-500/20 px-1.5 text-[10px] font-bold text-rose-400 tabular-nums">
              {trash.length}
            </span>
          )}
        </button>

        {/* Corbeille drawer/modal (30-day retention, restore or permanently delete) */}
        <AnimatePresence>
          {trashOpen && (
            <motion.div
              key="tableau-trash-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => setTrashOpen(false)}
              className="fixed inset-0 z-[150] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
            >
              <motion.div
                key="tableau-trash-dialog"
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 12 }}
                transition={{ type: "spring", stiffness: 320, damping: 28 }}
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                aria-label="Corbeille des tableaux"
                className={`flex max-h-[82vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border shadow-2xl ${
                  isLight
                    ? "border-black/10 bg-white text-slate-900"
                    : "border-white/12 bg-[#111216] text-white"
                }`}
              >
                <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-rose-500/15 text-rose-400">
                      <Trash2 className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-sm font-bold tracking-tight">
                        Corbeille
                      </h2>
                      <p className="text-[11px] text-[var(--foreground-muted)]">
                        Suppression automatique après 30 jours
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {trash.length > 0 && (
                      <button
                        type="button"
                        onClick={handleEmptyTrash}
                        className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/10 px-3 text-[11px] font-semibold text-rose-400 transition-colors hover:bg-rose-500/20"
                      >
                        Vider
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setTrashOpen(false)}
                      aria-label="Fermer la corbeille"
                      className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] text-[var(--foreground-muted)] transition-colors hover:text-[var(--foreground)]"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                </div>

                <div className="no-scrollbar flex-1 overflow-y-auto p-4">
                  {trash.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
                      <Trash2 className="size-8 opacity-25" />
                      <p className="text-sm font-medium text-[var(--foreground-muted)]">
                        La corbeille est vide
                      </p>
                      <p className="text-xs text-[var(--foreground-faint)]">
                        Les tableaux supprimés restent récupérables pendant 30 jours.
                      </p>
                    </div>
                  ) : (
                    <ul className="flex flex-col gap-2.5">
                      {trash.map((entry) => {
                        const sub = inferTableauSubGroup(
                          entry.category,
                          entry.prompt,
                          entry.responseText
                        );
                        const swatch = getSubjectSwatch(sub);
                        const leftDays = daysLeftInTrash(entry.deletedAt);
                        return (
                          <li
                            key={entry.id}
                            className={`flex items-center justify-between gap-3 rounded-2xl border p-3 ${
                              isLight
                                ? "border-black/8 bg-slate-50"
                                : "border-white/10 bg-white/[0.04]"
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <div
                                className="relative h-11 w-14 shrink-0 overflow-hidden rounded-lg"
                                style={{
                                  background: `linear-gradient(145deg, ${swatch.hex}dd, ${swatch.deep})`,
                                }}
                              >
                                <div
                                  className="absolute inset-0 opacity-25"
                                  style={{
                                    backgroundImage:
                                      "linear-gradient(to right, rgba(255,255,255,0.4) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.4) 1px, transparent 1px)",
                                    backgroundSize: "10px 10px",
                                  }}
                                />
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-[13px] font-semibold">
                                  {entry.prompt}
                                </p>
                                <p className="truncate text-[11px] text-[var(--foreground-muted)]">
                                  {sub} · Suppression dans {leftDays} j
                                </p>
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleRestoreFromTrash(entry.id)}
                                title="Restaurer ce tableau"
                                className={`inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl border px-2.5 text-[11px] font-semibold transition-colors ${
                                  isLight
                                    ? "border-black/10 bg-white text-slate-800 hover:bg-slate-100"
                                    : "border-white/12 bg-white/8 text-white hover:bg-white/15"
                                }`}
                              >
                                <RotateCcw className="size-3" />
                                Restaurer
                              </button>
                              <button
                                type="button"
                                onClick={() => handlePermanentDeleteTrash(entry.id)}
                                title="Supprimer définitivement"
                                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/12 px-2.5 text-[11px] font-semibold text-rose-400 transition-colors hover:bg-rose-500/25"
                              >
                                <Trash2 className="size-3" />
                                Supprimer
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Non-blocking undo toast when moving a tableau to trash */}
        <AnimatePresence>
          {trashToast && (
            <motion.div
              key="tableau-trash-toast"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 16 }}
              transition={{ duration: 0.2 }}
              className="fixed bottom-5 left-1/2 z-[160] flex -translate-x-1/2 items-center gap-3 rounded-full border border-white/15 bg-[#121318]/95 px-4 py-2 text-xs text-white shadow-2xl backdrop-blur-md"
            >
              <Trash2 className="size-3.5 text-rose-400" />
              <span className="max-w-[220px] truncate">
                « {trashToast.title} » placé dans la corbeille
              </span>
              <button
                type="button"
                onClick={() => handleRestoreFromTrash(trashToast.id)}
                className="cursor-pointer font-semibold text-sky-400 hover:text-sky-300"
              >
                Annuler
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {loadingOverlay}
      </section>
    );
  }

  return (
    <motion.section
      key={`board-open-${canvasSessionKey}`}
      initial={{ opacity: 0, scale: 0.99 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      aria-label="Tableau interactif plein écran"
      className="relative h-full w-full flex-1 overflow-hidden"
    >
      {/* Single Unified Multi-Zone Interactive Whiteboard Canvas */}
      <WhiteboardCanvas
        key={`tableau-canvas-${canvasSessionKey}`}
        value={editedUnifiedDoc ?? unified.document}
        onChange={(nextDoc) => setEditedUnifiedDoc(nextDoc)}
        title={promptTitle}
        readonly={true}
        initialInteractive={false}
        showToolbar={true}
        fullPage={true}
        dockPlacement="top"
        onFullscreen={onBackToChat}
        onSendBoardToChat={handleSendBoardToChat}
        onRequestRetranscribe={() => void runInlineRetranscribe()}
        insertMathTextRef={insertMathTextRef}
        zones={unified.zones}
        activeZoneId={activeZoneId}
        focusRequest={focusRequest}
        activeHighlight={activeHighlight}
        onZoneSelect={setActiveZoneId}
        topLeftSlot={topLeftZoneNav}
        topRightExtra={topRightControls}
        exportSnapshotRef={boardSnapshotRef}
        exportOcrBundleRef={boardOcrRef}
        baselineElementIds={aiBaselineIds}
        onUserAnnotationBoundsChange={setUserAnnotInfo}
        onBoardRendered={handleBoardRenderedConfirmed}
        themeMode={themeMode}
        accentHex={accentHex}
        isStreaming={isStreaming}
      />

      <AnimatePresence>
        {calcOpen && (
          <TableauCalculator
            themeMode={themeMode}
            accentHex={accentHex}
            onClose={() => setCalcOpen(false)}
            onInsertToBoard={(expr) => {
              insertMathTextRef.current?.(expr);
              setCalcOpen(false);
            }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {jsxStudioOpen && (
          <motion.div
            key="tableau-jsx-studio"
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className={`fixed top-16 right-4 z-40 max-h-[calc(100vh-5.5rem)] w-[min(94vw,860px)] overflow-y-auto rounded-2xl border shadow-2xl backdrop-blur-md ${
              isLight
                ? "border-black/12 bg-white/75 text-slate-900"
                : "border-white/14 bg-black/55 text-white"
            }`}
          >
            <div className="flex items-center justify-end px-3 pt-2.5">
              <button
                type="button"
                onClick={() => setJsxStudioOpen(false)}
                aria-label="Fermer le repère JSXGraph"
                className="inline-flex size-7 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-subtle)] opacity-75 transition-opacity hover:opacity-100"
              >
                <X className="size-3.5" />
              </button>
            </div>
            <JSXGraphStudio
              className="border-none pt-1"
              initialMode={
                /trig|trigo|sin\b|cos\b|tan\b|radian|cercle/i.test(`${promptTitle} ${responseText}`)
                  ? "trig"
                  : /vecteur/i.test(`${promptTitle} ${responseText}`)
                    ? "vectors"
                    : /d[ée]riv[ée]e|tangente|fonction/i.test(`${promptTitle} ${responseText}`)
                      ? "calculus"
                      : /proba|normale|gauss|densit[ée]/i.test(`${promptTitle} ${responseText}`)
                        ? "proba"
                        : "trig"
              }
              transparent={true}
              themeMode={themeMode}
              accentHex={accentHex}
              allowModeSwitch={true}
              onInsertToBoard={(expr) => {
                insertMathTextRef.current?.(expr);
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Compact inline floating editorial bubble right beside user handwriting */}
      <AnimatePresence>
        {userAnnotInfo && userAnnotInfo.count > 0 && !inlineOcrDismissed && (() => {
          const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
          const vh = typeof window !== "undefined" ? window.innerHeight : 800;
          const r = userAnnotInfo.screenRect;
          const estimatedW = inlineOcrStatus === "done" ? 290 : 156;
          const prefersRight = r.x + r.width + 14 + estimatedW < vw - 12;
          const left = prefersRight
            ? Math.max(16, r.x + r.width + 12)
            : Math.max(16, Math.min(vw - estimatedW - 12, r.x));
          const top = Math.max(70, Math.min(vh - 150, r.y));
          return (
            <motion.div
              key="inline-ocr-bubble"
              initial={{ opacity: 0, scale: 0.94, y: 4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 4 }}
              transition={{ duration: 0.16 }}
              style={{ left, top }}
              className={`pointer-events-auto fixed z-25 flex max-w-[300px] items-center gap-1.5 rounded-full px-2.5 py-1.5 ${bubbleClass}`}
            >
              {inlineOcrCollapsed ? (
                <button
                  type="button"
                  onClick={() => setInlineOcrCollapsed(false)}
                  title="Ouvrir la bulle Retranscrire"
                  aria-label="Ouvrir la bulle Retranscrire"
                  className="inline-flex size-6 cursor-pointer items-center justify-center rounded-full"
                >
                  <ScanSearch
                    className="size-3.5 shrink-0"
                    style={{ color: accentHex }}
                  />
                </button>
              ) : (
                inlineOcrStatus === "idle" && (
                  <>
                    <button
                      type="button"
                      onClick={() => void runInlineRetranscribe()}
                      className="inline-flex cursor-pointer items-center gap-1.5 text-[11.5px] font-semibold whitespace-nowrap transition-opacity hover:opacity-80"
                    >
                      <ScanSearch
                        className="size-3.5 shrink-0"
                        style={{ color: accentHex }}
                      />
                      <span>Retranscrire</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setInlineOcrCollapsed(true)}
                      title="Réduire la bulle"
                      aria-label="Réduire la bulle"
                      className="inline-flex size-5 cursor-pointer items-center justify-center rounded-full opacity-55 transition-opacity hover:opacity-100"
                    >
                      <ChevronRight className="size-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setInlineOcrDismissed(true)}
                      aria-label="Masquer la bulle"
                      className="inline-flex size-5 cursor-pointer items-center justify-center rounded-full opacity-50 transition-opacity hover:opacity-100"
                    >
                      <X className="size-3" />
                    </button>
                  </>
                )
              )}

              {inlineOcrStatus === "loading" && (
                <div className="flex items-center gap-2 pr-1 text-[11.5px] font-medium whitespace-nowrap">
                  <ThinkingOrb
                    state="connecting"
                    size={20}
                    theme={themeMode}
                    color={accentHex}
                  />
                  <span>Lecture…</span>
                </div>
              )}

              {inlineOcrStatus === "error" && (
                <>
                  <span className="max-w-[170px] truncate text-[11px] font-medium text-rose-500">
                    {inlineOcrError || "Lecture impossible."}
                  </span>
                  <button
                    type="button"
                    onClick={() => void runInlineRetranscribe()}
                    className="cursor-pointer rounded-full px-1.5 text-[11px] font-semibold underline"
                  >
                    Réessayer
                  </button>
                  <button
                    type="button"
                    onClick={() => setInlineOcrDismissed(true)}
                    aria-label="Fermer"
                    className="inline-flex size-5 cursor-pointer items-center justify-center rounded-full opacity-50 hover:opacity-100"
                  >
                    <X className="size-3" />
                  </button>
                </>
              )}

              {inlineOcrStatus === "done" && (
                <>
                  <span
                    className="max-w-[155px] truncate px-1 font-serif text-[13px] font-semibold tracking-tight"
                    title={inlineOcrText}
                  >
                    {inlineOcrText}
                  </span>
                  {hwCapturedMeta && hwCapturedMeta.userElementIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        handleReplaceUserStrokesOnBoard(inlineOcrText)
                      }
                      title="Remplacer votre écriture par ce texte numérique"
                      aria-label="Remplacer par le texte numérique"
                      className={`inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors ${
                        isLight ? "hover:bg-black/8" : "hover:bg-white/12"
                      }`}
                    >
                      <Type className="size-3.5" style={{ color: accentHex }} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleSpeakInlineOcr()}
                    title="Écouter la retranscription"
                    aria-label="Écouter la retranscription"
                    className={`inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors ${
                      inlineAudioPlaying
                        ? "bg-rose-500/20 text-rose-500"
                        : isLight
                          ? "hover:bg-black/8"
                          : "hover:bg-white/12"
                    }`}
                  >
                    <Volume2 className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setHwMode("transcribe");
                      setHwOpen(true);
                    }}
                    title="Exporter en PDF / DOCX / MD / TXT"
                    aria-label="Ouvrir l'export de retranscription"
                    className={`inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors ${
                      isLight ? "hover:bg-black/8" : "hover:bg-white/12"
                    }`}
                  >
                    <FileText className="size-3.5 opacity-80" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setInlineOcrDismissed(true)}
                    aria-label="Fermer la bulle"
                    className="inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-full opacity-50 transition-opacity hover:opacity-100"
                  >
                    <X className="size-3" />
                  </button>
                </>
              )}
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* Slide-out Lateral Explanations Floating Drawer */}
      <AnimatePresence>
        {explanationsOpen && (
          <motion.aside
            initial={{ opacity: 0, x: 28, scale: 0.98 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 28, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            aria-label="Explications écrites détaillées"
            className={`absolute top-14 right-3 bottom-24 z-30 flex w-[min(410px,calc(100%-24px))] flex-col overflow-hidden rounded-[24px] ${bubbleClass}`}
          >
            <div
              className={`flex shrink-0 items-center justify-between gap-2 border-b px-4 py-3 ${
                isLight ? "border-black/8" : "border-white/10"
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <BookOpenText
                    className="size-4 shrink-0"
                    style={{ color: accentHex }}
                  />
                  <h2 className="truncate text-[13.5px] font-bold tracking-tight">
                    Explications détaillées
                  </h2>
                </div>
                <p
                  className={`mt-0.5 truncate text-[11px] ${
                    isLight ? "text-slate-500" : "text-white/55"
                  }`}
                >
                  {promptTitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExplanationsOpen(false)}
                aria-label="Fermer les explications"
                className={`inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors ${
                  isLight
                    ? "text-slate-500 hover:bg-black/6 hover:text-slate-900"
                    : "text-white/60 hover:bg-white/10 hover:text-white"
                }`}
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-3.5 text-[13.5px] leading-relaxed">
              {compiled.prose ? (
                <ScientificMarkdown
                  content={compiled.prose}
                  isStreaming={isStreaming}
                />
              ) : (
                <p
                  className={`text-xs ${
                    isLight ? "text-slate-500" : "text-white/55"
                  }`}
                >
                  {isStreaming
                    ? "Rédaction des explications en cours…"
                    : "Posez une question en bas du tableau pour afficher ici la définition, le mécanisme, l'analogie et l'exemple pas à pas."}
                </p>
              )}
              {streamError && (
                <div className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
                  {streamError}
                </div>
              )}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Bottom Floating Dedicated Tableau Chat Bar */}
      <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex flex-col items-center gap-2 px-3">
        {/* Voice to Text (Dots) oral explanation tracker with Back/Forward navigation arrows */}
        <AnimatePresence>
          {showNarrationHud && (
            <motion.div
              key="tableau-voice-dots-hud"
              initial={{ opacity: 0, y: 14, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.98 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-auto flex w-full max-w-[720px] flex-col items-center gap-2"
            >
              <VoiceToTextDots
                title={promptTitle || "Explication orale"}
                meta={
                  narrationSteps.length > 0 && narrationIdx >= 0
                    ? `Étape ${Math.min(narrationSteps.length, narrationIdx + 1)} / ${narrationSteps.length}`
                    : narrationStatus === "loading"
                      ? "Préparation"
                      : "Lecture guidée"
                }
                text={activeFullSubtitle}
                isPlaying={narrationStatus === "playing"}
                isLoading={
                  graphSnap.phase === "awaiting_board_render" ||
                  graphSnap.phase === "planning"
                }
                error={narrationError}
                currentWordIdx={narrationWordIdx}
                currentSec={narrationCurrentSec}
                totalSec={narrationTotalSec}
                onTogglePlayPause={handleToggleNarrationPause}
                onStepBack={() => handleJumpNarrationStep(narrationIdx - 1)}
                onStepForward={() => handleJumpNarrationStep(narrationIdx + 1)}
                canStepBack={narrationIdx > 0}
                canStepForward={narrationIdx < narrationSteps.length - 1}
                onRestart={handleReplayTour}
                onClose={() => stopNarration(true)}
                onSeekWord={(idx) => setNarrationWordIdx(idx)}
                isLight={isLight}
                defaultExpanded
              />
              {graphSnap.phase === "paused_for_question" && (
                <button
                  type="button"
                  onClick={handleResumeAfterQuestion}
                  className="cursor-pointer rounded-full bg-[#F2542D] px-4 py-1.5 text-xs font-semibold text-white shadow-md transition-transform hover:scale-105"
                >
                  Reprendre la démonstration
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {ttsOpen && (
          <div className="pointer-events-auto w-full max-w-[660px]">
            <AudioTrackPanel
              text={
                hwResult?.plainTranscription ||
                hwResult?.markdownContent ||
                compiled.prose ||
                responseText
              }
              title={promptTitle || "Explication du tableau"}
              themeMode={themeMode}
              accentHex={accentHex}
              onClose={() => setTtsOpen(false)}
              onMicTranscript={(spoken) => void handleSendTopic(spoken)}
            />
          </div>
        )}

        <AnimatePresence initial={false}>
          {!isOralExplanationActive && !isStreaming && (
            <motion.div
              key="tableau-smart-suggestions"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="no-scrollbar pointer-events-auto flex max-w-[780px] items-center gap-1.5 overflow-x-auto pb-0.5"
            >
              {smartSuggestions.map((topic) => (
                <button
                  key={topic}
                  type="button"
                  onClick={() => handleSendTopic(topic)}
                  className={`shrink-0 cursor-pointer rounded-full px-3 py-1 text-[11px] font-medium transition-transform hover:-translate-y-0.5 ${bubbleClass}`}
                >
                  {topic}
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence initial={false}>
          {!isOralExplanationActive && (
            <motion.form
              key="tableau-bottom-composer"
              initial={{ opacity: 0, y: 14, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 14, scale: 0.98 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              onSubmit={(e) => {
                e.preventDefault();
                handleSendTopic();
              }}
              className={`pointer-events-auto flex w-full max-w-[760px] items-center gap-2.5 rounded-full py-2 pr-2 pl-4.5 transition-all ${bubbleClass}`}
            >
              <MessageSquare
                className="size-4 shrink-0 opacity-70"
                style={{ color: accentHex }}
              />
              <textarea
                ref={composerInputRef}
                rows={1}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSendTopic();
                  }
                }}
                placeholder="Demander une formule topologique, un cercle trigonométrique, un montage ou une explication…"
                className={`max-h-28 min-h-[28px] flex-1 resize-none bg-transparent py-1 text-[14px] outline-none ${
                  isLight
                    ? "text-slate-900 placeholder:text-slate-400"
                    : "text-white placeholder:text-white/45"
                }`}
              />
              <button
                type="button"
                onClick={() => void handleToggleTableauMic()}
                disabled={isTableauTranscribing}
                title={
                  isTableauRecording
                    ? "Arrêter et envoyer votre question vocale"
                    : "Poser une question à l'oral"
                }
                aria-label={
                  isTableauRecording ? "Arrêter le micro" : "Parler au micro"
                }
                className={`inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors disabled:opacity-50 ${
                  isTableauRecording
                    ? "bg-rose-500 text-white"
                    : isLight
                      ? "text-slate-600 hover:bg-black/6 hover:text-slate-900"
                      : "text-white/70 hover:bg-white/10 hover:text-white"
                }`}
              >
                {isTableauTranscribing ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : isTableauRecording ? (
                  <StopSquare className="size-3.5 fill-current" />
                ) : (
                  <Mic className="size-4" />
                )}
              </button>
              {isStreaming ? (
                <button
                  type="button"
                  onClick={() => {
                    abortRef.current?.abort();
                    setIsStreaming(false);
                  }}
                  aria-label="Arrêter la génération"
                  className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-rose-500 text-white transition-transform hover:scale-105"
                >
                  <StopSquare className="size-3.5 fill-current" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!chatInput.trim()}
                  aria-label="Tracer au tableau"
                  style={
                    chatInput.trim()
                      ? { backgroundColor: accentHex, color: "#0b0d12" }
                      : undefined
                  }
                  className={`inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-all disabled:cursor-not-allowed disabled:opacity-35 ${
                    !chatInput.trim()
                      ? isLight
                        ? "bg-slate-200 text-slate-500"
                        : "bg-white/10 text-white/50"
                      : "hover:scale-105"
                  }`}
                >
                  <ArrowUp className="size-4" />
                </button>
              )}
            </motion.form>
          )}
        </AnimatePresence>
      </div>

      <HandwritingResultModal
        open={hwOpen}
        isLoading={hwLoading}
        error={hwError}
        result={hwResult}
        initialTab={hwMode}
        sourceLabel={
          hwCapturedMeta?.scannedUserOnly
            ? "Votre écriture manuscrite"
            : "Analyse du tableau"
        }
        previewImageUrl={hwPreviewUrl}
        themeMode={themeMode}
        accentHex={accentHex}
        onClose={() => setHwOpen(false)}
        onRetry={() => void runBoardHandwriting(hwMode)}
        onSendToChat={onSendToChat}
        onReplaceOnBoard={
          hwCapturedMeta && hwCapturedMeta.userElementIds.length > 0
            ? handleReplaceUserStrokesOnBoard
            : undefined
        }
      />
      {loadingOverlay}
    </motion.section>
  );
};

export default TableauWorkspace;
