import { IS_CLOUD } from "./cloud/net";
import { silentStream, speechNeedsWholeMic } from "./lib/browserSpeech";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { format, isSameDay, parse } from "date-fns";
import {
  ArchiveRestore,
  ArrowUp,
  Calculator,
  Camera,
  CheckCircle2,
  FileText,
  Headphones,
  Loader2,
  Maximize2,
  Mic,
  Minimize2,
  Paperclip,
  Pin,
  Sparkles,
  Square,
  Timer,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { ThinkingOrb, type OrbState } from "thinking-orbs";
import AiStatus, {
  type AiStatusState,
  type AiWorkType,
} from "./components/AiStatus";
import { AnalyticsDashboard } from "./components/AnalyticsDashboard";
import { AnnalsArchive } from "./components/AnnalsArchive";
import { OfflineSyncCapsule } from "./components/OfflineSyncCapsule";
import {
  enqueueOfflineAction,
  ensureOfflineSyncListeners,
  isCurrentlyOffline,
  OFFLINE_XP_FLUSH_EVENT,
} from "./lib/offlineSyncQueue";
import { CameraScannerModal } from "./components/CameraScannerModal";
import { MediaAnalysisModal } from "./components/MediaAnalysisModal";
import { MathFormulaModal } from "./components/ui/MathFormulaModal";
import {
  CHAT_SUGGESTIONS,
  ChatSuggestionsBar,
  type ChatSuggestionItem,
  type SuggestionId,
} from "./components/ChatSuggestionsBar";
import { FlashcardDeckPreviewModal } from "./components/FlashcardDeckPreviewModal";
import { QuizPreviewModal } from "./components/QuizPreviewModal";
import { FichePreviewModal } from "./components/FichePreviewModal";
import {
  FLASHCARD_QA_STYLE_LABELS,
  FlashcardsAiConfigurator,
  type FlashcardsAiConfigPayload,
  type FlashcardsAiPreset,
} from "./components/FlashcardsAiConfigurator";
import {
  QuizAiConfigurator,
  type QuizAiConfigPayload,
  type QuizAiPreset,
} from "./components/QuizAiConfigurator";
import {
  FICHE_SECTION_LABELS,
  FicheAiConfigurator,
  type FicheAiConfigPayload,
  type FicheAiPreset,
} from "./components/FicheAiConfigurator";
import {
  SummaryAiConfigurator,
  type SummaryAiConfigPayload,
} from "./components/SummaryAiConfigurator";
import {
  autoAnnotateFlashcardDeck,
  autoAnnotateRevisionSheet,
  buildAnnotationPromptInstructions,
  buildEffectiveMarkerSettings,
} from "./lib/autoAnnotate";
import { LearningSpace, type LearningZoneId } from "./components/LearningSpace";
import {
  estimateQuizDurationMinutes,
  LEARNING_EXERCISE_LABELS,
  loadQuizzes,
  loadRevisionSheets,
  normalizeExerciseType,
  saveQuizzes,
  saveRevisionSheets,
  type QuizDeck,
  type QuizQuestionItem,
  type RevisionSheet,
} from "./types/learningSpace";
import { DocumentDownloadModal } from "./components/DocumentDownloadModal";
import { FileCard, type FormatFileProps } from "./components/ui/file-card-collections";
import {
  inferFormatFileFromName,
  inferSmartFormatsForDocument,
  parseMarkdownTableRows,
  type ExportableDocument,
} from "./lib/documentExport";
import ModelPicker, { type PickerModel } from "./components/ModelPicker";
import {
  AnthropicLogo,
  DeepSeekLogo,
  GoogleLogo,
  MistralLogo,
  OpenAILogo,
} from "./components/ProviderLogos";
import {
  buildDynamicModelNamesMap,
  getDynamicActiveModelIds,
  getPreferredActiveModelId,
  initDynamicModels,
  useDynamicModels,
  type DiscoveryProviderId,
} from "./lib/dynamicModelsStore";
import { type RailTocItem } from "./components/RailToc";
import { MessageActions } from "./components/MessageActions";
import {
  SafelightSidebar,
  type SidebarNavId,
} from "./components/SafelightSidebar";
import {
  SectionEmptyPage,
  type WorkspacePageId,
} from "./components/SectionEmptyPage";
import { SessionHistory } from "./components/SessionHistory";
import { ShareResponseModal } from "./components/ShareResponseModal";
import { ScientificMarkdown } from "./components/ScientificMarkdown";
import { SharedResponsePage } from "./components/SharedResponsePage";
import { StreamingText } from "./components/StreamingText";
import { ScienceTableauSuggestion } from "./components/science/ScienceTableauSuggestion";
import {
  TableauWorkspace,
  type TableauSeedPayload,
} from "./components/TableauWorkspace";
import { ProgressionSpace } from "./components/ProgressionSpace";
import {
  computeLevelMetrics,
  recordDailyCheckIn,
  recordWeeklyXp,
  syncProgressionDivisionWithXp,
} from "./lib/progressionStore";
import { compileWhiteboardFromStream } from "./lib/whiteboard/whiteboard-compiler";
import {
  FullscreenPdfWorkspace,
  type PdfFlashcardTriggerPayload,
} from "./components/FullscreenPdfWorkspace";
import { SelectionExplainTooltip } from "./components/SelectionExplainTooltip";
import { VoiceStatusToastHost } from "./components/VoiceStatusToastHost";
import {
  requestSpokenAssistantSummary,
  streamPlayHumanTts,
  type StreamingVoicePlaybackHandle,
} from "./lib/voiceInput";
import {
  getBargeInRmsThreshold,
  loadAssistantVoicePrefs,
} from "./lib/assistantVoiceStore";
import { ScheduleNotificationsHost } from "./components/ScheduleNotificationsHost";
import { dataUrlToBlobUrl } from "./lib/pdfBlobStore";
import { apiFetch, cachedFetchJson } from "./lib/requestGuard";
import {
  PDF_DISCUSSIONS_UPDATED_EVENT,
  deletePdfDiscussion,
  loadPdfDiscussions,
  type PdfDiscussionThread,
} from "./types/pdfChatHistory";
import {
  type ScheduleSlot,
} from "./components/StudyWorkspaceModals";
import { ProfileSettingsPage } from "./components/ProfileSettingsPage";
import {
  SubjectsManager,
  addCourseDocumentToSubject,
  loadSubjects,
  type SubjectFolder,
} from "./components/SubjectsManager";
import { CourseDesignCard } from "./components/ui/course-design-cards";
import {
  CalendarDemo,
  CALENDAR_STORAGE_KEY,
  hydrateCalendarEvents,
  ScheduleSlotChatBubble,
  serializeCalendarEvents,
  type CalendarData,
  type CalendarEvent,
} from "./components/ui/fullscreen-calendar";
import {
  type PomodoroActivationRequest,
  type PomodoroRound,
} from "./components/ui/crestly-pomodoro";
import { OverviewWidgetsDashboard } from "./components/OverviewWidgetsDashboard";
import { ChatMoodRimLayer } from "./components/ChatMoodRimLayer";
import { GlobalPomodoroExperience } from "./components/ConcentrationOverlayAndBubble";
import {
  activatePomodoroFromRequest,
  applyPomodoroWizardConfig,
  setPomodoroConcentrationOpen,
} from "./lib/pomodoroStore";
import {
  SlotWizardBubble,
  TaskWizardBubble,
  TimerWizardBubble,
} from "./components/QuickCreationWizards";
import {
  GlyphMoundComposerLayer,
  type ComposerVoiceMode,
} from "./components/ui/glyph-mound-voice-input";
import {
  DEFAULT_KANBAN_CARDS,
  DEFAULT_KANBAN_COLUMNS,
  KanbanBoard,
  type KanbanCard,
} from "./components/ui/kanban-board";
import { consumeChatStream } from "./lib/chatStream";
import {
  type AttachedFile,
  type ChatMessage,
  type ChatSession,
  type MessageFeedback,
  type SharedResponseSnapshot,
  type ThinkLevelId,
  type WorkspaceAction,
} from "./types/chat";
import {
  FLASHCARD_TYPE_LABELS,
  inferCourseCardColor,
  isCardDue,
  loadFlashcardDecks,
  normalizeFlashcardDeck,
  normalizeFlashcardItem,
  saveFlashcardDecks,
  type CourseCardColorClass,
  type FlashcardDeck,
  type FlashcardSourceLesson,
  type FlashcardType,
} from "./types/flashcards";
import {
  getThemeActionColors,
  resolveSidebarTheme,
  type SidebarThemeConfig,
  type SidebarThemePalette,
} from "./types/sidebarTheme";
import {
  type ColorThemeMode,
  loadStoredThemeMode,
  THEME_MODE_STORAGE_KEY,
} from "./types/themeMode";
import {
  loadMarkerSettings,
  saveMarkerSettings,
  type MarkerSettingsConfig,
} from "./types/markerSettings";
import { GridReveal } from "./components/ui/grid-reveal";
import {
  OPEN_IN_TABLEAU_EVENT,
  type OpenInTableauDetail,
} from "./lib/pedagogicalEngine";

const FLASHCARD_SUBJECT_COLOR_HEX: Record<CourseCardColorClass, string> = {
  blue: "#38bdf8",
  purple: "#8b5cf6",
  orange: "#f59e0b",
  green: "#2fb48c",
  red: "#fb7185",
  yellow: "#eab308",
  cyan: "#22d3ee",
};

function stripMarkdownForSpeech(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\$\$[\s\S]*?\$\$/g, " formule mathématique ")
    .replace(/\$[^$]*\$/g, " ")
    .replace(/[*_`#>~|]/g, " ")
    .replace(/\[(.*?)\]\(.*?\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function getProviderLogo(providerId: DiscoveryProviderId): React.ReactNode {
  switch (providerId) {
    case "claude":
      return <AnthropicLogo className="size-4" />;
    case "openai":
      return <OpenAILogo className="size-4" />;
    case "mistral":
      return <MistralLogo className="size-4" />;
    case "deepseek":
      return <DeepSeekLogo className="size-4" />;
    case "gemini":
      return <GoogleLogo className="size-4" />;
    default:
      return <Sparkles className="size-4" />;
  }
}
const VALID_THINK_LEVELS = new Set<ThinkLevelId>([
  "quick",
  "balanced",
  "deep",
  "max",
  "marathon",
]);
const STORAGE_KEY = "atelier_noir_sessions_v1";
const XP_STORAGE_KEY = "atelier_noir_xp_v1";
const KANBAN_STORAGE_KEY = "atelier_noir_kanban_v1";
const SCHEDULE_STORAGE_KEY = "atelier_noir_schedule_v1";
const SIDEBAR_THEME_STORAGE_KEY = "atelier_noir_sidebar_theme_v1";
const SUBJECTS_STORAGE_KEY = "atelier_noir_subjects_chapters_v2";
const DEFAULT_SESSION_TITLE = "Nouvelle discussion";

function loadStoredSubjectsCount(): number {
  try {
    const raw = localStorage.getItem(SUBJECTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.length;
      }
    }
  } catch {
    // ignore
  }
  return 7;
}

const DEFAULT_SCHEDULE: ScheduleSlot[] = [
  {
    id: "sch-1",
    day: "Lun",
    time: "18:00",
    subject: "Mathématiques",
    topic: "Suites numériques & récurrence",
  },
  {
    id: "sch-2",
    day: "Mer",
    time: "17:30",
    subject: "Physique-Chimie",
    topic: "Acides, bases & titrages pH-métriques",
  },
  {
    id: "sch-3",
    day: "Sam",
    time: "10:00",
    subject: "Biologie · SVT",
    topic: "Génétique & mitose/méiose",
  },
];

function loadStoredXp(): number {
  try {
    const raw = localStorage.getItem(XP_STORAGE_KEY);
    if (raw !== null) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed >= 0) return parsed;
    }
  } catch {
    // ignore
  }
  return 65;
}

function loadStoredKanbanCards(): KanbanCard[] {
  try {
    const raw = localStorage.getItem(KANBAN_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return (parsed as KanbanCard[]).map((card) =>
          card.columnId === "review" ? { ...card, columnId: "backlog" } : card
        );
      }
    }
  } catch {
    // ignore
  }
  return DEFAULT_KANBAN_CARDS;
}

function loadStoredSchedule(): ScheduleSlot[] {
  try {
    const raw = localStorage.getItem(SCHEDULE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as ScheduleSlot[];
    }
  } catch {
    // ignore
  }
  return DEFAULT_SCHEDULE;
}

function loadStoredSidebarTheme(): SidebarThemeConfig {
  try {
    const raw = localStorage.getItem(SIDEBAR_THEME_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SidebarThemeConfig>;
      const validPresets = new Set([
        "orange",
        "monochrome",
        "cobalt",
        "violet",
        "emerald",
        "custom",
      ]);
      if (parsed.presetId && validPresets.has(parsed.presetId)) {
        return {
          presetId: parsed.presetId,
          customHex:
            typeof parsed.customHex === "string" &&
            /^#[0-9a-fA-F]{6}$/.test(parsed.customHex)
              ? parsed.customHex
              : "#ff8a4c",
        };
      }
    }
  } catch {
    // ignore
  }
  return { presetId: "orange", customHex: "#ff8a4c" };
}

function buildClientWorkspaceContext(cards: KanbanCard[]) {
  let subjectsPayload: Array<{
    name: string;
    chapters: Array<{ number: number; title: string; courses: string[] }>;
  }> = [];
  try {
    const raw = localStorage.getItem(SUBJECTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SubjectFolder[];
      if (Array.isArray(parsed)) {
        subjectsPayload = parsed.map((sub) => ({
          name: sub.name,
          chapters: (sub.chapters ?? []).map((ch) => ({
            number: ch.number,
            title: ch.title,
            courses: (ch.files ?? []).map((f) => f.name),
          })),
        }));
      }
    }
  } catch {
    // ignore
  }

  return {
    todayIso: format(new Date(), "yyyy-MM-dd"),
    subjects: subjectsPayload,
    tasks: cards.map((c) => ({
      title: c.title,
      subject: c.tag,
      status: c.columnId,
      priority: c.priority,
    })),
  };
}

function createEmptySession(
  modelId = getPreferredActiveModelId(),
  thinkingLevel: ThinkLevelId = "balanced"
): ChatSession {
  const now = Date.now();
  return {
    id: `s-${now}-${Math.random().toString(36).slice(2, 6)}`,
    title: DEFAULT_SESSION_TITLE,
    modelId: modelId || getPreferredActiveModelId(),
    thinkingLevel,
    messages: [],
    archived: false,
    pinned: false,
    createdAt: now,
    updatedAt: now,
  };
}

function loadStoredState(): {
  sessions: ChatSession[];
  activeSessionId: string;
} {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as {
        sessions?: ChatSession[];
        activeSessionId?: string;
      };
      if (Array.isArray(parsed.sessions) && parsed.sessions.length > 0) {
        const sanitized = parsed.sessions.map((s) => ({
          ...s,
          modelId:
            typeof s.modelId === "string" && s.modelId.trim()
              ? s.modelId.trim()
              : getPreferredActiveModelId(),
          thinkingLevel:
            s.thinkingLevel && VALID_THINK_LEVELS.has(s.thinkingLevel)
              ? s.thinkingLevel
              : ("balanced" as ThinkLevelId),
        }));
        const validActive = sanitized.some(
          (s) => s.id === parsed.activeSessionId
        )
          ? (parsed.activeSessionId as string)
          : sanitized[0].id;
        return { sessions: sanitized, activeSessionId: validActive };
      }
    }
  } catch {
    // ignore corrupted storage
  }
  const initial = createEmptySession();
  return { sessions: [initial], activeSessionId: initial.id };
}

function persistState(sessions: ChatSession[], activeSessionId: string) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ sessions, activeSessionId })
    );
  } catch {
    try {
      const compactSessions = sessions.map((s) => ({
        ...s,
        messages: s.messages.map((m) => ({
          ...m,
          imageDataUrl: undefined,
          attachments: m.attachments?.map((a) => ({
            ...a,
            dataUrl: "",
            base64: "",
          })),
        })),
      }));
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ sessions: compactSessions, activeSessionId })
      );
    } catch {
      // ignore if storage unavailable
    }
  }
}

function deriveSessionTitle(text: string, attachments: AttachedFile[]): string {
  const clean = text.trim().replace(/\s+/g, " ");
  if (clean) {
    return clean.length > 42 ? `${clean.slice(0, 42)}…` : clean;
  }
  if (attachments.length > 0) {
    return attachments[0].name;
  }
  return DEFAULT_SESSION_TITLE;
}

function truncateLabel(text: string, max = 24): string {
  const clean = text.trim().replace(/\s+/g, " ");
  if (!clean) return "Message";
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}

function joinTranscriptSegments(left: string, right: string): string {
  const a = left.trimEnd();
  const b = right.trim();
  if (!a) return b;
  if (!b) return a;
  if (/^[,.;:!?)'’\]]/.test(b) || /['’(\[]$/.test(a)) {
    return `${a}${b}`;
  }
  return `${a} ${b}`;
}

function encodePcm16kBase64(
  samples: Float32Array,
  sourceSampleRate: number
): string {
  const targetRate = 16000;
  let mono16k: Float32Array;
  if (sourceSampleRate === targetRate) {
    mono16k = samples;
  } else {
    const ratio = sourceSampleRate / targetRate;
    const outLength = Math.max(1, Math.floor(samples.length / ratio));
    mono16k = new Float32Array(outLength);
    for (let i = 0; i < outLength; i++) {
      const pos = i * ratio;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const s0 = samples[idx] ?? 0;
      const s1 = samples[Math.min(idx + 1, samples.length - 1)] ?? s0;
      mono16k[i] = s0 + (s1 - s0) * frac;
    }
  }

  const pcm = new Int16Array(mono16k.length);
  for (let i = 0; i < mono16k.length; i++) {
    const clamped = Math.max(-1, Math.min(1, mono16k[i]));
    pcm[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }

  const bytes = new Uint8Array(pcm.buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

interface ChatMessageItemProps {
  msg: ChatMessage;
  isLatestAssistant: boolean;
  isSending: boolean;
  isLight: boolean;
  themeMode: ColorThemeMode;
  themePalette: SidebarThemePalette;
  themeEdgeCss: string;
  themeAccentHex: string;
  chatScrollRef: React.RefObject<HTMLDivElement | null>;
  onNavigatePage: (page: WorkspacePageId, zone?: LearningZoneId) => void;
  onOpenFlashcardPreview: (target: {
    messageId: string;
    actionIdx: number;
    deck: FlashcardDeck;
    isSaved: boolean;
  }) => void;
  onOpenQuizPreview: (quiz: QuizDeck) => void;
  onOpenFichePreview: (sheet: RevisionSheet) => void;
  onFeedback: (msgId: string, fb: MessageFeedback) => void;
  onTogglePin: (msgId: string) => void;
  onReload: (msgId: string) => void;
  onShare: (msgId: string) => void;
  onDownload: (msgId: string) => void;
  onReport: (msgId: string, reason: string) => void;
  onPreviewPdf?: (file: AttachedFile) => void;
  onOpenInTableau?: (msg: ChatMessage) => void;
}

const ChatMessageItem = React.memo(function ChatMessageItem({
  msg,
  isLatestAssistant,
  isSending,
  isLight,
  themeMode,
  themePalette,
  themeEdgeCss,
  themeAccentHex,
  chatScrollRef,
  onNavigatePage,
  onOpenFlashcardPreview,
  onOpenQuizPreview,
  onOpenFichePreview,
  onFeedback,
  onTogglePin,
  onReload,
  onShare,
  onDownload,
  onReport,
  onPreviewPdf,
  onOpenInTableau,
}: ChatMessageItemProps) {
  const isLiveStreaming =
    msg.role === "assistant" &&
    (msg.statusState === "thinking" ||
      msg.statusState === "analyzing" ||
      msg.statusState === "writing" ||
      msg.statusState === "generating_cards");

  const [streamVisibleLen, setStreamVisibleLen] = useState<number | null>(() =>
    isLiveStreaming ? 0 : null
  );

  useEffect(() => {
    setStreamVisibleLen(isLiveStreaming ? 0 : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [msg.id]);

  const effectiveRawText =
    msg.role === "assistant" && streamVisibleLen !== null
      ? msg.text.slice(0, streamVisibleLen)
      : msg.text;

  const hasLegacyWhiteboard = useMemo(() => {
    if (msg.role !== "assistant" || msg.revealKind || msg.error || !effectiveRawText) {
      return false;
    }
    return /```(?:wb|whiteboard)\b/i.test(effectiveRawText);
  }, [msg.role, msg.revealKind, msg.error, effectiveRawText]);

  const hasInlineVisualCards = useMemo(() => {
    if (msg.role !== "assistant" || !effectiveRawText) return false;
    return /```(?:atom|bohr|lewis|smiles|molecule|molecule3d|mol3d|3dmol|xyz|pdb|plot|graph|math-plot|plotly|spectrum|titration|geometry|jsxgraph|geo|trig|trigo|unit-circle|circle|triangle|right-triangle|square|rectangle|circuit|elec|wheatstone|opamp|diode|transformer|oscilloscope|optics|optique|lens|refraction|mirror|prism|telescope|diffraction|schema|physics|forces|energy|reaction-energy|predominance|battery|pile|fresnel|pv|carnot|waves|cram|titration-setup|projectile|pendulum|doppler|radioactivity|decay|magnetic|lorentz|archimedes|newman|distillation|reflux|ccm|electrolysis|dna|rna|genetics|adn|arn|bionetwork|cytoscape|pathway|mermaid)\b/i.test(
      effectiveRawText
    );
  }, [msg.role, effectiveRawText]);

  const hasDisplayScienceMath = useMemo(() => {
    if (msg.role !== "assistant" || !effectiveRawText) return false;
    return /\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\ce\{[^}]+\}/.test(effectiveRawText);
  }, [msg.role, effectiveRawText]);

  const handleStreamProgress = useCallback(() => {
    const scroller = chatScrollRef.current;
    if (
      scroller &&
      scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 120
    ) {
      scroller.scrollTop = scroller.scrollHeight;
    }
  }, [chatScrollRef]);

  const [isResponseZoneActive, setIsResponseZoneActive] = useState(false);

  useEffect(() => {
    if (!isResponseZoneActive) return;
    const handleOutsideTouch = (ev: TouchEvent | PointerEvent) => {
      if ("pointerType" in ev && ev.pointerType !== "touch") return;
      const container = document.getElementById(`msg-${msg.id}`);
      if (container && ev.target instanceof Node && !container.contains(ev.target)) {
        setIsResponseZoneActive(false);
      }
    };
    window.addEventListener("touchstart", handleOutsideTouch, { passive: true });
    window.addEventListener("pointerdown", handleOutsideTouch, { passive: true });
    return () => {
      window.removeEventListener("touchstart", handleOutsideTouch);
      window.removeEventListener("pointerdown", handleOutsideTouch);
    };
  }, [isResponseZoneActive, msg.id]);

  return (
    <div
      id={`msg-${msg.id}`}
      onPointerEnter={(e) => {
        if (msg.role === "assistant" && e.pointerType !== "touch") {
          setIsResponseZoneActive(true);
        }
      }}
      onPointerLeave={(e) => {
        if (msg.role === "assistant" && e.pointerType !== "touch") {
          setIsResponseZoneActive(false);
        }
      }}
      onTouchStart={() => {
        if (msg.role === "assistant") {
          setIsResponseZoneActive(true);
        }
      }}
      onTouchMove={() => {
        if (msg.role === "assistant" && !isResponseZoneActive) {
          setIsResponseZoneActive(true);
        }
      }}
      className={
        msg.role === "user"
          ? "ml-auto flex max-w-[88%] flex-col items-end gap-2"
          : "group/message mr-auto flex w-full max-w-[98%] flex-col items-start gap-2"
      }
    >
      {msg.attachments && msg.attachments.length > 0 && (
        <div className="flex flex-wrap justify-end gap-2">
          {msg.attachments.map((file) => {
            if (file.mimeType.startsWith("image/") && file.dataUrl) {
              return (
                <img
                  key={file.id}
                  src={file.dataUrl}
                  alt={file.name}
                  referrerPolicy="no-referrer"
                  className={`max-h-44 rounded-2xl border object-cover ${
                    isLight ? "border-black/10" : "border-white/10"
                  }`}
                />
              );
            }
            const formatFile = inferFormatFileFromName(file.name, file.mimeType);
            const isPdf = formatFile === "pdf";
            if (isPdf && (file.dataUrl || file.base64) && onPreviewPdf) {
              return (
                <button
                  key={file.id}
                  type="button"
                  onClick={() => onPreviewPdf(file)}
                  title="Ouvrir dans la visionneuse PDF"
                  className={`flex cursor-pointer items-center gap-2 rounded-xl border py-1.5 pr-3 pl-2 text-xs transition-colors ${
                    isLight
                      ? "border-black/15 bg-white text-[#12141a] hover:bg-black/[0.04]"
                      : "border-white/15 bg-[#171717] text-white/90 hover:border-white/30 hover:bg-[#1f1f24]"
                  }`}
                >
                  <div className="relative flex h-9 w-8 shrink-0 items-center justify-center overflow-visible">
                    <FileCard
                      formatFile={formatFile}
                      className="origin-center scale-[0.45]"
                    />
                  </div>
                  <span className="max-w-[160px] truncate font-medium">
                    {file.name}
                  </span>
                </button>
              );
            }
            return (
              <div
                key={file.id}
                className={`flex items-center gap-2 rounded-xl border py-1.5 pr-3 pl-2 text-xs ${
                  isLight
                    ? "border-black/10 bg-white text-[#12141a]"
                    : "border-white/10 bg-[#171717] text-white/80"
                }`}
              >
                <div className="relative flex h-9 w-8 shrink-0 items-center justify-center overflow-visible">
                  <FileCard
                    formatFile={formatFile}
                    className="origin-center scale-[0.45]"
                  />
                </div>
                <span className="max-w-[160px] truncate">{file.name}</span>
              </div>
            );
          })}
        </div>
      )}

      {msg.role === "assistant" && (() => {
        const hasFlashcardsAction = Boolean(
          msg.actions?.some((a) => a.kind === "create_flashcards")
        );
        const flashcardAction = msg.actions?.find(
          (a): a is Extract<WorkspaceAction, { kind: "create_flashcards" }> =>
            a.kind === "create_flashcards"
        );
        const isGeneratingFlashcards =
          msg.statusState === "generating_cards" && !hasFlashcardsAction;
        const activeRevealKind =
          msg.revealKind ?? (isGeneratingFlashcards ? "flashcards" : undefined);
        const isRevealActive = Boolean(activeRevealKind);

        const derivedWorkType: AiWorkType =
          activeRevealKind === "flashcards" || hasFlashcardsAction
            ? "flashcards"
            : msg.actions?.some((a) => a.kind === "schedule_slots")
              ? "schedule"
              : msg.actions?.some((a) => a.kind === "create_tasks")
                ? "tasks"
                : msg.actions?.some((a) => a.kind === "start_timer")
                  ? "timer"
                  : msg.statusState === "researching"
                    ? "research"
                    : msg.statusState === "writing" ||
                        activeRevealKind === "fiche" ||
                        activeRevealKind === "quiz"
                      ? "writing"
                      : "chat";

        const subjectSeed =
          flashcardAction?.subject || msg.statusDetail || "Général";
        const subjectColorClass = inferCourseCardColor(subjectSeed);
        const subjectAccentHex =
          FLASHCARD_SUBJECT_COLOR_HEX[subjectColorClass] ?? "#38bdf8";

        const revealCaption =
          activeRevealKind === "quiz"
            ? msg.revealHolding
              ? "Finalisation du quiz…"
              : msg.statusDetail
                ? `Génération · ${msg.statusDetail}`
                : "Génération du quiz…"
            : activeRevealKind === "fiche"
              ? msg.revealHolding
                ? "Finalisation de la fiche…"
                : msg.statusDetail
                  ? `Génération · ${msg.statusDetail}`
                  : "Génération de la fiche…"
              : msg.revealHolding
                ? "Finalisation des flashcards…"
                : msg.statusDetail
                  ? `Génération · ${msg.statusDetail}`
                  : "Génération des flashcards…";

        return (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <AiStatus
                state={msg.statusState ?? (msg.error ? "error" : "done")}
                detail={msg.statusDetail}
                elapsed={msg.elapsed}
                workType={derivedWorkType}
                themeMode={themeMode}
                orbColor={
                  derivedWorkType === "flashcards" && !isRevealActive
                    ? subjectAccentHex
                    : themeAccentHex
                }
              />
              {msg.pinned && (
                <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/35 bg-amber-400/12 px-1.5 py-0.5 text-[10px] font-semibold text-amber-500">
                  <Pin className="size-2.5" />
                  Épinglée
                </span>
              )}
            </div>
            {isRevealActive && (
              <div className="w-full max-w-[340px]">
                <GridReveal
                  accentColor={themeAccentHex}
                  themeMode={themeMode}
                  aspect={1.52}
                  estimatedDuration={4400}
                  completing={Boolean(msg.revealHolding)}
                  caption={revealCaption}
                />
              </div>
            )}
          </>
        );
      })()}

      {/* Ne jamais afficher le Tableau automatiquement : suggestion optionnelle uniquement */}

      {msg.text &&
        (msg.role === "user" ? (
          <div
            style={{
              borderColor: `rgba(${themeEdgeCss}, 0.24)`,
            }}
            className={`rounded-[26px] border px-5 py-3.5 text-[15.5px] leading-relaxed whitespace-pre-wrap transition-colors duration-500 ${
              isLight
                ? "bg-white text-[#12141a] shadow-sm"
                : "bg-[#1f1f22] text-white"
            }`}
          >
            {msg.text}
          </div>
        ) : msg.revealKind ? null : msg.error ? (
          <div
            className={`rounded-2xl border px-5 py-3 text-sm whitespace-pre-wrap ${
              isLight
                ? "border-rose-500/35 bg-rose-500/10 text-rose-700"
                : "border-red-500/30 bg-red-950/30 text-red-200"
            }`}
          >
            {msg.text}
          </div>
        ) : (
          <StreamingText
            text={msg.text}
            animateOnMount={isLiveStreaming}
            isStreaming={isLiveStreaming}
            onProgress={handleStreamProgress}
            onVisibleLengthChange={setStreamVisibleLen}
            className={`w-full px-1 py-0.5 text-[15.5px] leading-relaxed ${
              isLight ? "text-[#12141a]" : "text-white/92"
            }`}
          />
        ))}

      {msg.role === "assistant" &&
        !msg.revealKind &&
        !msg.error &&
        !isLiveStreaming &&
        (streamVisibleLen === null || streamVisibleLen >= msg.text.length) &&
        (hasLegacyWhiteboard || (hasDisplayScienceMath && !hasInlineVisualCards)) && (
          <div className="mt-1 w-full max-w-[780px]">
            {hasLegacyWhiteboard && onOpenInTableau ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--foreground-muted)]">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--foreground)]">
                    <Sparkles className="size-3.5" />
                  </span>
                  <span className="truncate text-[11.5px] leading-snug">
                    Optionnel · Un schéma Tableau est prêt à ouvrir et annoter
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenInTableau(msg)}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--foreground)] transition-colors hover:bg-[var(--surface-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--foreground)]"
                >
                  <span>Ouvrir sur le Tableau</span>
                </button>
              </div>
            ) : (
              <ScienceTableauSuggestion
                kind="math"
                rawCode={compileWhiteboardFromStream(msg.text).prose}
                title={
                  msg.text
                    .match(/^#{1,3}\s+([^\n]+)/m)?.[1]
                    ?.replace(/[*_`]/g, "")
                    .trim()
                    .slice(0, 72) || undefined
                }
                responseText={msg.text}
                compact
              />
            )}
          </div>
        )}

      {msg.imageDataUrl && (
        <img
          src={msg.imageDataUrl}
          alt="Generated visual"
          referrerPolicy="no-referrer"
          className="max-h-[420px] rounded-2xl border border-white/10 object-contain"
        />
      )}

      {msg.role === "assistant" &&
        !msg.revealKind &&
        msg.actions &&
        msg.actions.length > 0 && (() => {
          const pillActions = msg.actions.filter(
            (act) => act.kind === "create_tasks" || act.kind === "start_timer"
          );
          const scheduleActions = msg.actions.filter(
            (act): act is Extract<WorkspaceAction, { kind: "schedule_slots" }> =>
              act.kind === "schedule_slots"
          );
          const designCardActions = msg.actions.filter(
            (act) =>
              act.kind === "create_flashcards" ||
              act.kind === "create_quiz" ||
              act.kind === "create_fiche" ||
              act.kind === "save_document_summary"
          );

          return (
            <div className="mt-2 flex w-full flex-col gap-3">
              {pillActions.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {pillActions.map((act, actIdx) => {
                    if (act.kind === "create_tasks") {
                      return (
                        <button
                          key={actIdx}
                          type="button"
                          onClick={() => onNavigatePage("tasks")}
                          style={{
                            borderColor: `rgba(${themeEdgeCss}, 0.28)`,
                            backgroundColor: `rgba(${themeEdgeCss}, 0.1)`,
                          }}
                          className="inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium text-[var(--foreground)] transition-colors hover:opacity-85"
                        >
                          <CheckCircle2
                            className="size-3.5 shrink-0"
                            style={{ color: themeAccentHex }}
                          />
                          <span>
                            {act.tasks.length} tâche
                            {act.tasks.length > 1 ? "s" : ""} ajoutée
                            {act.tasks.length > 1 ? "s" : ""} · Ouvrir Tâches
                          </span>
                        </button>
                      );
                    }
                    if (act.kind === "start_timer") {
                      return (
                        <button
                          key={actIdx}
                          type="button"
                          onClick={() => onNavigatePage("tasks")}
                          style={{
                            borderColor: `rgba(${themeEdgeCss}, 0.28)`,
                            backgroundColor: `rgba(${themeEdgeCss}, 0.1)`,
                          }}
                          className="inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium text-[var(--foreground)] transition-colors hover:opacity-85"
                        >
                          <Timer
                            className="size-3.5 shrink-0"
                            style={{ color: themeAccentHex }}
                          />
                          <span>
                            Chronomètre préparé ({act.durationMinutes} min) ·{" "}
                            {act.task}
                          </span>
                        </button>
                      );
                    }
                    return null;
                  })}
                </div>
              )}

              {scheduleActions.length > 0 && (
                <div className="flex w-full max-w-xl flex-col gap-2">
                  {scheduleActions.flatMap((act, actIdx) =>
                    act.slots.map((slot, slotIdx) => (
                      <motion.div
                        key={`${msg.id}-slot-${actIdx}-${slotIdx}`}
                        initial={{ opacity: 0, y: 8, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{
                          duration: 0.26,
                          delay: Math.min(slotIdx * 0.05, 0.2),
                          ease: [0.22, 1, 0.36, 1],
                        }}
                      >
                        <ScheduleSlotChatBubble
                          slot={slot}
                          accentHex={themeAccentHex}
                          isLight={isLight}
                          onClick={() => onNavigatePage("schedule")}
                        />
                      </motion.div>
                    ))
                  )}
                </div>
              )}

              {designCardActions.length > 0 && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {msg.actions.map((act, actIdx) => {
                    if (act.kind === "create_flashcards") {
                      const normalizedDeck = normalizeFlashcardDeck({
                        id: act.savedDeckId || `preview-${msg.id}-${actIdx}`,
                        title:
                          act.title ||
                          `${act.subject}${act.chapter ? ` · ${act.chapter}` : ""}`,
                        subject: act.subject,
                        chapter: act.chapter,
                        description: act.description,
                        difficulty: act.difficulty ?? "Intermédiaire",
                        algorithm: act.algorithm ?? "fsrs",
                        colorClass: inferCourseCardColor(act.subject),
                        sourceLesson: act.sourceLesson,
                        cards: act.cards.map((c, cIdx) =>
                          normalizeFlashcardItem(
                            {
                              ...c,
                              type: (c.type ?? "qa") as FlashcardType,
                            },
                            cIdx
                          )
                        ),
                        createdAt: msg.createdAt ?? Date.now(),
                      });

                      const uniqueTypes = Array.from(
                        new Set(normalizedDeck.cards.map((c) => c.type))
                      );
                      const typesSummary = uniqueTypes
                        .slice(0, 3)
                        .map((t) => FLASHCARD_TYPE_LABELS[t])
                        .join(" · ");

                      const openPreviewModal = () =>
                        onOpenFlashcardPreview({
                          messageId: msg.id,
                          actionIdx: actIdx,
                          deck: normalizedDeck,
                          isSaved: Boolean(act.savedDeckId),
                        });

                      return (
                        <motion.div
                          key={`${msg.id}-fc-${actIdx}`}
                          initial={{ opacity: 0, y: 10, scale: 0.96 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          transition={{
                            duration: 0.3,
                            ease: [0.22, 1, 0.36, 1],
                          }}
                        >
                          <CourseDesignCard
                            themeMode={themeMode}
                            themePalette={themePalette}
                            data={{
                              id: normalizedDeck.id,
                              colorClass: normalizedDeck.colorClass ?? "orange",
                              date: "Généré par IA",
                              title:
                                normalizedDeck.title || normalizedDeck.subject,
                              description: normalizedDeck.subject,
                              typesSummary:
                                typesSummary +
                                (uniqueTypes.length > 3
                                  ? ` +${uniqueTypes.length - 3}`
                                  : ""),
                              cardCountLabel: `${normalizedDeck.cards.length} carte${
                                normalizedDeck.cards.length > 1 ? "s" : ""
                              }`,
                              difficultyLabel:
                                normalizedDeck.difficulty ?? "Intermédiaire",
                              chapterLabel: normalizedDeck.chapter,
                              progressPercent: act.savedDeckId ? "100%" : "0%",
                              progressValue: act.savedDeckId
                                ? "Validé"
                                : "À valider",
                              countdownText: act.savedDeckId
                                ? "Dans Flashcards"
                                : "Aperçu prêt",
                              actionLabel: act.savedDeckId
                                ? "Voir les cartes"
                                : "Inspecter & valider",
                              isValidated: Boolean(act.savedDeckId),
                            }}
                            onCardClick={openPreviewModal}
                            onStartTraining={openPreviewModal}
                          />
                        </motion.div>
                      );
                    }

                    if (act.kind === "create_quiz") {
                      const storedQuiz = loadQuizzes().find(
                        (q) => q.id === act.quizId
                      );
                      const fallbackQuestions: QuizQuestionItem[] = (
                        Array.isArray(act.questions) ? act.questions : []
                      ).map((item, qIdx) => {
                        const normType = normalizeExerciseType(
                          typeof item.type === "string" ? item.type : undefined
                        );
                        return {
                          id: `q-chat-${msg.id}-${actIdx}-${qIdx}`,
                          type: normType,
                          prompt: String(
                            item.prompt || `Question ${qIdx + 1}`
                          ),
                          options:
                            normType === "true_false"
                              ? ["Vrai", "Faux"]
                              : Array.isArray(item.options)
                                ? item.options.map(String)
                                : undefined,
                          correctIndex:
                            typeof item.correctIndex === "number"
                              ? item.correctIndex
                              : undefined,
                          isTrue:
                            typeof item.isTrue === "boolean"
                              ? item.isTrue
                              : undefined,
                          orderItems: Array.isArray(item.orderItems)
                            ? item.orderItems.map(String)
                            : undefined,
                          pairs: Array.isArray(item.pairs)
                            ? (
                                item.pairs as Array<{
                                  left?: unknown;
                                  right?: unknown;
                                }>
                              ).map((p) => ({
                                left: String(p.left ?? ""),
                                right: String(p.right ?? ""),
                              }))
                            : undefined,
                          codeOrFormula:
                            typeof item.codeOrFormula === "string"
                              ? item.codeOrFormula
                              : undefined,
                          codeLanguage:
                            typeof item.codeLanguage === "string"
                              ? item.codeLanguage
                              : undefined,
                          hint:
                            typeof item.hint === "string"
                              ? item.hint
                              : undefined,
                          trap:
                            typeof item.trap === "string"
                              ? item.trap
                              : undefined,
                          correctAnswer: String(item.correctAnswer || ""),
                          explanation: String(item.explanation || ""),
                        };
                      });
                      const diff =
                        act.difficulty === "Fondamental" ||
                        act.difficulty === "Avancé"
                          ? act.difficulty
                          : "Intermédiaire";
                      const resolvedQuiz: QuizDeck = storedQuiz ?? {
                        id: act.quizId,
                        title: act.title,
                        subject: act.subject,
                        chapter: act.chapter,
                        difficulty: diff,
                        durationMinutes:
                          act.durationMinutes ??
                          estimateQuizDurationMinutes(fallbackQuestions, diff),
                        questions: fallbackQuestions,
                        attemptsCount: 0,
                        createdAt: msg.createdAt ?? Date.now(),
                        updatedAt: msg.createdAt ?? Date.now(),
                        isAiGenerated: true,
                      };
                      const qCount =
                        resolvedQuiz.questions.length || act.questionsCount;
                      const bestPct =
                        typeof resolvedQuiz.bestScorePercent === "number"
                          ? resolvedQuiz.bestScorePercent
                          : 0;
                      const formatLabels = Array.from(
                        new Set(
                          resolvedQuiz.questions.map(
                            (q) =>
                              LEARNING_EXERCISE_LABELS[
                                normalizeExerciseType(q.type)
                              ]
                          )
                        )
                      );
                      const typesSummary =
                        formatLabels.length > 0
                          ? formatLabels.slice(0, 3).join(" · ") +
                            (formatLabels.length > 3
                              ? ` +${formatLabels.length - 3}`
                              : "")
                          : "Questions variées";

                      const openQuizModal = () =>
                        onOpenQuizPreview(resolvedQuiz);

                      return (
                        <motion.div
                          key={`${msg.id}-quiz-${actIdx}`}
                          initial={{ opacity: 0, y: 10, scale: 0.96 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          transition={{
                            duration: 0.3,
                            ease: [0.22, 1, 0.36, 1],
                          }}
                        >
                          <CourseDesignCard
                            themeMode={themeMode}
                            themePalette={themePalette}
                            data={{
                              id: resolvedQuiz.id,
                              colorClass: inferCourseCardColor(
                                resolvedQuiz.subject
                              ),
                              date: "Quizz · Généré par IA",
                              title: resolvedQuiz.title,
                              description:
                                resolvedQuiz.chapter || resolvedQuiz.subject,
                              precisionsHeading: "Précisions du quiz",
                              countMetaLabel: "Questions",
                              difficultyMetaLabel: "Niveau",
                              formatsMetaLabel: "Formats inclus",
                              viewActionLabel: "Voir les cartes",
                              menuAriaLabel: "Précisions et options du quiz",
                              typesSummary,
                              cardCountLabel: `${qCount} question${
                                qCount > 1 ? "s" : ""
                              }`,
                              difficultyLabel: resolvedQuiz.difficulty,
                              chapterLabel: resolvedQuiz.chapter,
                              progressLabel: "Meilleur score",
                              progressPercent: `${bestPct}%`,
                              progressValue:
                                typeof resolvedQuiz.bestScorePercent ===
                                "number"
                                  ? `${resolvedQuiz.bestScorePercent}%`
                                  : "À tenter",
                              countdownText: `${qCount} q. · ~${resolvedQuiz.durationMinutes} min`,
                              actionLabel: "Voir les cartes",
                              isValidated: bestPct >= 80,
                            }}
                            onCardClick={openQuizModal}
                            onStartTraining={openQuizModal}
                          />
                        </motion.div>
                      );
                    }

                    if (
                      act.kind === "create_fiche" ||
                      act.kind === "save_document_summary"
                    ) {
                      const lookupId =
                        act.kind === "create_fiche"
                          ? act.sheetId
                          : `sheet-sum-${act.summaryId}`;
                      const storedSheet = loadRevisionSheets().find(
                        (s) => s.id === lookupId
                      );
                      const nowTs = msg.createdAt ?? Date.now();
                      const resolvedSheet: RevisionSheet =
                        storedSheet ??
                        (act.kind === "create_fiche"
                          ? {
                              id: act.sheetId,
                              title: act.title,
                              subject: act.subject,
                              chapter: act.chapter,
                              level: act.level,
                              summary:
                                act.summary ||
                                `Fiche de révision sur ${act.title}.`,
                              keyFormulas: act.keyFormulas ?? [],
                              sections:
                                act.sections && act.sections.length > 0
                                  ? act.sections
                                  : [
                                      {
                                        id: `sec-${nowTs}-0`,
                                        heading: "L'essentiel",
                                        content:
                                          act.summary ||
                                          `Synthèse sur ${act.title}.`,
                                      },
                                    ],
                              traps: act.traps ?? [],
                              createdAt: nowTs,
                              updatedAt: nowTs,
                              isAiGenerated: act.isAiGenerated ?? true,
                            }
                          : {
                              id: lookupId,
                              title: act.title,
                              subject: act.subject,
                              chapter:
                                act.chapter ||
                                (act.sourceFileName
                                  ? `Document · ${act.sourceFileName}`
                                  : undefined),
                              summary: act.summary,
                              keyFormulas: act.keyFormulas ?? [],
                              sections: [
                                {
                                  id: `sec-${nowTs}-0`,
                                  heading: "Synthèse du document",
                                  content: act.summary,
                                },
                                ...(act.keyPoints.length > 0
                                  ? [
                                      {
                                        id: `sec-${nowTs}-1`,
                                        heading: "Points clés à retenir",
                                        content: act.keyPoints
                                          .map((p) => `- ${p}`)
                                          .join("\n"),
                                      },
                                    ]
                                  : []),
                              ],
                              traps: act.traps ?? [],
                              createdAt: nowTs,
                              updatedAt: nowTs,
                              isAiGenerated: true,
                            });

                      const partsSummary = [
                        `${resolvedSheet.sections.length} partie${
                          resolvedSheet.sections.length > 1 ? "s" : ""
                        }`,
                        resolvedSheet.keyFormulas.length > 0
                          ? `${resolvedSheet.keyFormulas.length} formule${
                              resolvedSheet.keyFormulas.length > 1 ? "s" : ""
                            }`
                          : null,
                        resolvedSheet.traps.length > 0
                          ? `${resolvedSheet.traps.length} piège${
                              resolvedSheet.traps.length > 1 ? "s" : ""
                            }`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" · ");

                      const openFicheModal = () =>
                        onOpenFichePreview(resolvedSheet);

                      return (
                        <motion.div
                          key={`${msg.id}-fiche-${actIdx}`}
                          initial={{ opacity: 0, y: 10, scale: 0.96 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          transition={{
                            duration: 0.3,
                            ease: [0.22, 1, 0.36, 1],
                          }}
                        >
                          <CourseDesignCard
                            themeMode={themeMode}
                            themePalette={themePalette}
                            data={{
                              id: resolvedSheet.id,
                              colorClass: inferCourseCardColor(
                                resolvedSheet.subject
                              ),
                              date:
                                act.kind === "save_document_summary"
                                  ? "Résumé PDF · Fiche"
                                  : "Fiche · Généré par IA",
                              title: resolvedSheet.title,
                              description: resolvedSheet.summary,
                              precisionsHeading: "Précisions de la fiche",
                              countMetaLabel: "Contenu",
                              difficultyMetaLabel: "Niveau",
                              formatsMetaLabel: "Éléments inclus",
                              viewActionLabel: "Voir les cartes",
                              menuAriaLabel:
                                "Précisions et options de la fiche",
                              typesSummary: partsSummary,
                              cardCountLabel: `${
                                resolvedSheet.sections.length
                              } partie${
                                resolvedSheet.sections.length > 1 ? "s" : ""
                              }`,
                              difficultyLabel:
                                resolvedSheet.level || "Terminale",
                              chapterLabel: resolvedSheet.chapter,
                              progressLabel: "Structure de fiche",
                              progressPercent: "100%",
                              progressValue: `${
                                resolvedSheet.sections.length
                              } partie${
                                resolvedSheet.sections.length > 1 ? "s" : ""
                              }`,
                              countdownText: "Dans Fiches",
                              actionLabel: "Voir les cartes",
                              isValidated: true,
                            }}
                            onCardClick={openFicheModal}
                            onStartTraining={openFicheModal}
                          />
                        </motion.div>
                      );
                    }

                    return null;
                  })}
                </div>
              )}
            </div>
          );
        })()}

      {msg.role === "assistant" && !msg.error && (
        <MessageActions
          messageId={msg.id}
          text={msg.text}
          isLatest={isLatestAssistant}
          isStreaming={isLiveStreaming}
          isZoneActive={isResponseZoneActive}
          disabled={isSending}
          feedback={msg.feedback ?? null}
          reportedReason={msg.reportedReason}
          pinned={Boolean(msg.pinned)}
          themeMode={themeMode}
          accentRgb={themeEdgeCss}
          onFeedback={(fb) => onFeedback(msg.id, fb)}
          onTogglePin={() => onTogglePin(msg.id)}
          onReload={() => onReload(msg.id)}
          onShare={() => onShare(msg.id)}
          onDownload={() => onDownload(msg.id)}
          onReport={(reason) => onReport(msg.id, reason)}
        />
      )}
    </div>
  );
});

export default function App() {
  const initialState = useMemo(() => loadStoredState(), []);
  const [sessions, setSessions] = useState<ChatSession[]>(
    initialState.sessions
  );
  const [activeSessionId, setActiveSessionId] = useState<string>(
    initialState.activeSessionId
  );

  const dynamicModels = useDynamicModels();

  useEffect(() => {
    initDynamicModels();
  }, []);

  const pickerModels = useMemo<PickerModel[]>(() => {
    const chatDiscovered = dynamicModels.models.filter(
      (m) => m.providerId !== "mcp"
    );
    if (chatDiscovered.length > 0) {
      return chatDiscovered.map((m) => ({
        id: m.id,
        name: m.name,
        provider: m.provider,
        icon: getProviderLogo(m.providerId),
        description: m.description,
        speed: m.speed,
        intelligence: m.intelligence,
        accent: m.accent,
        inactive: m.inactive,
      }));
    }
    const fallbackId = getPreferredActiveModelId(dynamicModels);
    return [
      {
        id: fallbackId,
        name: dynamicModels.loading
          ? "Connexion aux modèles…"
          : "Google Gemini",
        provider: "Google",
        icon: <GoogleLogo className="size-4" />,
        description: dynamicModels.error
          ? dynamicModels.error
          : "Détection automatique depuis l'API",
        speed: 5,
        intelligence: 4,
        accent: "#38bdf8",
      },
    ];
  }, [dynamicModels]);

  const activeChatModelIds = useMemo(
    () => getDynamicActiveModelIds(dynamicModels),
    [dynamicModels]
  );

  const preferredFallbackModelId = useMemo(
    () => getPreferredActiveModelId(dynamicModels),
    [dynamicModels]
  );

  const activeSession =
    sessions.find((s) => s.id === activeSessionId) ?? sessions[0];
  const selectedModel = activeSession?.modelId ?? preferredFallbackModelId;
  const selectedThinkingLevel: ThinkLevelId =
    activeSession?.thinkingLevel ?? "balanced";
  const activeModelObj =
    pickerModels.find((m) => m.id === selectedModel) ?? pickerModels[0];
  const messages = activeSession?.messages ?? [];

  useEffect(() => {
    if (!dynamicModels.initialized || activeChatModelIds.size === 0) return;
    setSessions((prev) => {
      let changed = false;
      const next = prev.map((s) => {
        if (!activeChatModelIds.has(s.modelId)) {
          changed = true;
          return { ...s, modelId: preferredFallbackModelId };
        }
        return s;
      });
      return changed ? next : prev;
    });
  }, [dynamicModels.initialized, activeChatModelIds, preferredFallbackModelId]);

  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<AttachedFile[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [modelGlowBurst, setModelGlowBurst] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [mediaModalOpen, setMediaModalOpen] = useState(false);
  const [mathCalcOpen, setMathCalcOpen] = useState(false);
  const [voiceCaptureMode, setVoiceCaptureMode] = useState<
    "dictation" | "assistant" | null
  >(null);
  const [isAiSpeaking, setIsAiSpeaking] = useState(false);
  const [orbReplyPending, setOrbReplyPending] = useState(false);
  const [assistantFollowUpSecLeft, setAssistantFollowUpSecLeft] = useState<
    number | null
  >(null);
  const [activeSuggestionId, setActiveSuggestionId] =
    useState<SuggestionId | null>(null);
  const [prefixBeforeVoice, setPrefixBeforeVoice] = useState("");
  const [liveTranscriptText, setLiveTranscriptText] = useState("");
  const [dictationSettling, setDictationSettling] = useState(false);
  const [lockedVoiceHeight, setLockedVoiceHeight] = useState<number>(48);
  const [isOverSevenLines, setIsOverSevenLines] = useState(false);
  const [isComposerExpanded, setIsComposerExpanded] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [activePage, setActivePage] = useState<WorkspacePageId>("chat");
  const [tableauSeed, setTableauSeed] = useState<TableauSeedPayload | null>(
    null
  );
  const [xp, setXp] = useState<number>(() => loadStoredXp());
  const [kanbanCards, setKanbanCards] = useState<KanbanCard[]>(() =>
    loadStoredKanbanCards()
  );
  const [scheduleSlots] = useState<ScheduleSlot[]>(() =>
    loadStoredSchedule()
  );
  const [sidebarTheme, setSidebarTheme] = useState<SidebarThemeConfig>(() =>
    loadStoredSidebarTheme()
  );
  const [themeMode, setThemeMode] = useState<ColorThemeMode>(() =>
    loadStoredThemeMode()
  );
  const [markerSettings, setMarkerSettings] = useState<MarkerSettingsConfig>(
    () => loadMarkerSettings()
  );
  const handleChangeMarkerSettings = useCallback(
    (next: MarkerSettingsConfig) => {
      setMarkerSettings(saveMarkerSettings(next));
    },
    []
  );
  const [calendarData, setCalendarData] = useState<CalendarData[]>(() =>
    hydrateCalendarEvents()
  );
  const [pomodoroActivation, setPomodoroActivation] =
    useState<PomodoroActivationRequest | null>(null);
  const [subjectsCount, setSubjectsCount] = useState<number>(() =>
    loadStoredSubjectsCount()
  );
  const [flashcardsCounts, setFlashcardsCounts] = useState<{
    decks: number;
    due: number;
  }>(() => {
    const initialDecks = loadFlashcardDecks();
    const now = Date.now();
    return {
      decks: initialDecks.length,
      due: initialDecks.reduce(
        (acc, d) => acc + d.cards.filter((c) => isCardDue(c, now)).length,
        0
      ),
    };
  });
  const [flashcardsAiOpen, setFlashcardsAiOpen] = useState(false);
  const [flashcardsAiPreset, setFlashcardsAiPreset] =
    useState<FlashcardsAiPreset | null>(null);
  const [quizAiOpen, setQuizAiOpen] = useState(false);
  const [quizAiPreset, setQuizAiPreset] = useState<QuizAiPreset | null>(null);
  const [ficheAiOpen, setFicheAiOpen] = useState(false);
  const [ficheAiPreset, setFicheAiPreset] = useState<FicheAiPreset | null>(null);
  const [summaryAiOpen, setSummaryAiOpen] = useState(false);
  const [taskWizardOpen, setTaskWizardOpen] = useState(false);
  const [slotWizardOpen, setSlotWizardOpen] = useState(false);
  const [timerWizardOpen, setTimerWizardOpen] = useState(false);
  const [learningZoneRequest, setLearningZoneRequest] = useState<{
    id: number;
    zone: LearningZoneId;
    quiz?: QuizDeck;
  } | null>(null);
  const [previewFlashcardTarget, setPreviewFlashcardTarget] = useState<{
    messageId: string;
    actionIdx: number;
    deck: FlashcardDeck;
    isSaved: boolean;
  } | null>(null);
  const [previewQuizTarget, setPreviewQuizTarget] = useState<QuizDeck | null>(
    null
  );
  const [previewFicheTarget, setPreviewFicheTarget] =
    useState<RevisionSheet | null>(null);
  const [subjectCourseTarget, setSubjectCourseTarget] = useState<{
    id: number;
    subjectName: string;
    chapterTitle?: string;
    courseTitle?: string;
    returnToOrigin?: "flashcards";
  } | null>(null);
  const [returnFromCoursePage, setReturnFromCoursePage] = useState<
    "flashcards" | null
  >(null);
  const [pdfPreviewModal, setPdfPreviewModal] = useState<{
    name: string;
    src: string;
    dataUrl?: string;
    base64?: string;
    subjectName?: string;
    chapterLabel?: string;
    summaryText?: string;
    initialThread?: PdfDiscussionThread | null;
  } | null>(null);
  const [pdfDiscussions, setPdfDiscussions] = useState<PdfDiscussionThread[]>(() =>
    loadPdfDiscussions()
  );
  const [selectedPdfHistoryThread, setSelectedPdfHistoryThread] =
    useState<PdfDiscussionThread | null>(null);
  const [autoTaskDraft, setAutoTaskDraft] = useState("");
  const [autoTaskLoading, setAutoTaskLoading] = useState(false);
  const [autoTaskError, setAutoTaskError] = useState<string | null>(null);
  const [sharedSnapshots, setSharedSnapshots] = useState<
    SharedResponseSnapshot[]
  >([]);
  const [activeSharePageId, setActiveSharePageId] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    return new URLSearchParams(window.location.search).get("share");
  });
  const [shareModalTarget, setShareModalTarget] = useState<{
    promptText: string;
    responseText: string;
    modelName: string;
    elapsed?: number;
    imageDataUrl?: string;
  } | null>(null);
  const [downloadModalTarget, setDownloadModalTarget] = useState<{
    doc: ExportableDocument;
    formats: FormatFileProps[];
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const expandedTextareaRef = useRef<HTMLTextAreaElement>(null);
  const dictationScrollRef = useRef<HTMLDivElement>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const modelBurstTimerRef = useRef<number | null>(null);
  const audioLevelRef = useRef<number>(0);
  const audioContextRef = useRef<AudioContext | null>(null);
  const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const liveWsRef = useRef<WebSocket | null>(null);
  const speechRecRef = useRef<{
    stop: () => void;
    onresult: unknown;
    onerror: unknown;
  } | null>(null);
  const rollingTimerRef = useRef<number | null>(null);
  const rollingBusyRef = useRef<boolean>(false);
  const settleTimerRef = useRef<number | null>(null);
  const committedVoiceRef = useRef<string>("");
  const interimVoiceRef = useRef<string>("");
  const liveTranscriptRef = useRef<string>("");
  const prefixBeforeVoiceRef = useRef<string>("");
  const voiceWordRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const voiceCaptureModeRef = useRef<"dictation" | "assistant" | null>(null);
  const speechDetectedRef = useRef<boolean>(false);
  const lastSpeechAtRef = useRef<number>(0);
  const silenceTimerRef = useRef<number | null>(null);
  const attachmentsRef = useRef<AttachedFile[]>(attachments);
  attachmentsRef.current = attachments;
  const pendingFlashcardsSourceRef = useRef<FlashcardSourceLesson | undefined>(
    undefined
  );
  const pendingFlashcardsAnnotateRef = useRef<boolean>(true);
  const revealHoldTimersRef = useRef<Map<string, number>>(new Map());
  useEffect(() => {
    const timers = revealHoldTimersRef.current;
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
    };
  }, []);
  const speechQueueRef = useRef<string[]>([]);
  const speechBusyRef = useRef<boolean>(false);
  const speechSessionIdRef = useRef<number>(0);
  const assistantAudioRef = useRef<HTMLAudioElement | null>(null);
  const assistantAudioUrlRef = useRef<string | null>(null);
  const assistantTtsAbortRef = useRef<AbortController | null>(null);
  const assistantStreamHandleRef = useRef<StreamingVoicePlaybackHandle | null>(
    null
  );
  const spokenCharsOffsetRef = useRef<number>(0);
  const chatAbortControllerRef = useRef<AbortController | null>(null);
  const assistantFollowUpActiveRef = useRef<boolean>(false);
  const assistantStreamDoneRef = useRef<boolean>(true);
  const assistantFollowUpTimerRef = useRef<number | null>(null);
  const assistantIsFollowUpListenRef = useRef<boolean>(false);
  const isRecordingRef = useRef<boolean>(false);
  isRecordingRef.current = isRecording;
  const isTranscribingRef = useRef<boolean>(false);
  isTranscribingRef.current = isTranscribing;
  const isSendingRef = useRef<boolean>(false);
  isSendingRef.current = isSending;
  const bargeInCleanupRef = useRef<(() => void) | null>(null);
  const bargeInTriggeredRef = useRef<boolean>(false);

  const liveWords = useMemo(() => {
    const trimmed = liveTranscriptText.trim();
    return trimmed ? trimmed.split(/\s+/).filter(Boolean) : [];
  }, [liveTranscriptText]);

  const modelNames = useMemo(
    () => buildDynamicModelNamesMap(dynamicModels),
    [dynamicModels]
  );

  const tocItems = useMemo<RailTocItem[]>(() => {
    return messages.map((msg) => {
      if (msg.role === "user") {
        const label = msg.text
          ? truncateLabel(msg.text, 24)
          : msg.attachments?.[0]?.name
            ? truncateLabel(msg.attachments[0].name, 24)
            : "Question";
        return { id: `msg-${msg.id}`, label, depth: 0, role: "user" };
      }
      const cleanAssistantText = msg.text
        ? compileWhiteboardFromStream(msg.text).prose
        : "";
      const label = cleanAssistantText
        ? truncateLabel(cleanAssistantText, 22)
        : "Tableau explicatif";
      return {
        id: `msg-${msg.id}`,
        label,
        depth: 1,
        role: "assistant",
        pinned: Boolean(msg.pinned),
      };
    });
  }, [messages]);

  useEffect(() => {
    persistState(sessions, activeSessionId);
  }, [sessions, activeSessionId]);

  useEffect(() => {
    try {
      localStorage.setItem(XP_STORAGE_KEY, String(xp));
    } catch {
      // ignore
    }
    syncProgressionDivisionWithXp(xp);
  }, [xp]);

  useEffect(() => {
    try {
      localStorage.setItem(KANBAN_STORAGE_KEY, JSON.stringify(kanbanCards));
    } catch {
      // ignore
    }
  }, [kanbanCards]);

  useEffect(() => {
    try {
      localStorage.setItem(SCHEDULE_STORAGE_KEY, JSON.stringify(scheduleSlots));
    } catch {
      // ignore
    }
  }, [scheduleSlots]);

  useEffect(() => {
    try {
      localStorage.setItem(
        SIDEBAR_THEME_STORAGE_KEY,
        JSON.stringify(sidebarTheme)
      );
    } catch {
      // ignore
    }
  }, [sidebarTheme]);

  useEffect(() => {
    try {
      localStorage.setItem(THEME_MODE_STORAGE_KEY, themeMode);
      if (themeMode === "light") {
        document.documentElement.classList.remove("dark");
      } else {
        document.documentElement.classList.add("dark");
      }
    } catch {
      // ignore
    }
  }, [themeMode]);

  useEffect(() => {
    const refreshCounts = () => {
      const allDecks = loadFlashcardDecks();
      const now = Date.now();
      const nextDecks = allDecks.length;
      const nextDue = allDecks.reduce(
        (acc, d) => acc + d.cards.filter((c) => isCardDue(c, now)).length,
        0
      );
      setFlashcardsCounts((prev) =>
        prev.decks === nextDecks && prev.due === nextDue
          ? prev
          : { decks: nextDecks, due: nextDue }
      );
    };
    window.addEventListener("xelup-flashcards-updated", refreshCounts);
    return () =>
      window.removeEventListener("xelup-flashcards-updated", refreshCounts);
  }, []);

  const handleFlashcardsCountsChange = useCallback(
    (decks: number, due: number) => {
      setFlashcardsCounts((prev) =>
        prev.decks === decks && prev.due === due ? prev : { decks, due }
      );
    },
    []
  );

  useEffect(() => {
    recordDailyCheckIn();
  }, []);

  const handleAwardXp = useCallback((amount: number) => {
    if (isCurrentlyOffline()) {
      enqueueOfflineAction({
        kind: "xp",
        entityId: `xp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        label: `+${amount} XP`,
        xpDelta: amount,
      });
      return;
    }
    setXp((prev) => prev + amount);
    recordWeeklyXp(amount);
  }, []);

  useEffect(() => {
    ensureOfflineSyncListeners();
    const handleOfflineXpFlush = (e: Event) => {
      const detail = (e as CustomEvent<{ xpDelta?: number }>).detail;
      const delta = Number(detail?.xpDelta) || 0;
      if (delta > 0) {
        setXp((prev) => prev + delta);
        recordWeeklyXp(delta);
      }
    };
    window.addEventListener(OFFLINE_XP_FLUSH_EVENT, handleOfflineXpFlush);
    return () => {
      window.removeEventListener(OFFLINE_XP_FLUSH_EVENT, handleOfflineXpFlush);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        CALENDAR_STORAGE_KEY,
        JSON.stringify(serializeCalendarEvents(calendarData))
      );
    } catch {
      // ignore
    }
  }, [calendarData]);

  useEffect(() => {
    if (messages.length > 0) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages.length, activeSessionId]);

  useEffect(() => {
    const measureAndResize = () => {
      const el = textareaRef.current;
      if (!el) return;
      const styles = window.getComputedStyle(el);
      const lineHeight = parseFloat(styles.lineHeight) || 24;
      const padTop = parseFloat(styles.paddingTop) || 4;
      const padBottom = parseFloat(styles.paddingBottom) || 4;
      const sevenLineLimit = Math.round(lineHeight * 7 + padTop + padBottom);

      el.style.height = "auto";
      const naturalHeight = el.scrollHeight;
      const capped = Math.max(48, Math.min(naturalHeight, sevenLineLimit));
      el.style.height = `${capped}px`;
      el.style.overflowY = naturalHeight > sevenLineLimit + 2 ? "auto" : "hidden";
      setIsOverSevenLines(naturalHeight > sevenLineLimit + 2);
    };

    measureAndResize();
    window.addEventListener("resize", measureAndResize);
    return () => window.removeEventListener("resize", measureAndResize);
  }, [input, isComposerExpanded]);

  useEffect(() => {
    const el = dictationScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [liveTranscriptText]);

  useEffect(() => {
    if (!isComposerExpanded) return;
    const raf = window.requestAnimationFrame(() => {
      const el = expandedTextareaRef.current;
      if (el) {
        el.focus();
        const len = el.value.length;
        el.setSelectionRange(len, len);
      }
    });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsComposerExpanded(false);
        window.requestAnimationFrame(() => textareaRef.current?.focus());
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isComposerExpanded]);

  const hasActiveFeatureOverlay =
    flashcardsAiOpen ||
    quizAiOpen ||
    ficheAiOpen ||
    summaryAiOpen ||
    taskWizardOpen ||
    slotWizardOpen ||
    timerWizardOpen;

  const closeActiveFeatureOverlays = useCallback(() => {
    setFlashcardsAiOpen(false);
    setFlashcardsAiPreset(null);
    setQuizAiOpen(false);
    setQuizAiPreset(null);
    setFicheAiOpen(false);
    setFicheAiPreset(null);
    setSummaryAiOpen(false);
    setTaskWizardOpen(false);
    setSlotWizardOpen(false);
    setTimerWizardOpen(false);
    setActiveSuggestionId((prev) =>
      prev &&
      [
        "flashcards",
        "quiz",
        "creer-fiche",
        "fiche",
        "preparer-tache",
        "planifier-seance",
        "lancer-timer",
      ].includes(prev)
        ? null
        : prev
    );
  }, []);

  useEffect(() => {
    if (!hasActiveFeatureOverlay) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeActiveFeatureOverlays();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [hasActiveFeatureOverlay, closeActiveFeatureOverlays]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
      }
      if (modelBurstTimerRef.current !== null) {
        window.clearTimeout(modelBurstTimerRef.current);
      }
      if (rollingTimerRef.current !== null) {
        window.clearInterval(rollingTimerRef.current);
      }
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
      }
      if (silenceTimerRef.current !== null) {
        window.clearInterval(silenceTimerRef.current);
      }
      if (assistantFollowUpTimerRef.current !== null) {
        window.clearTimeout(assistantFollowUpTimerRef.current);
      }
      assistantFollowUpActiveRef.current = false;
      bargeInCleanupRef.current?.();
      bargeInCleanupRef.current = null;
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
      if (scriptProcessorRef.current) {
        scriptProcessorRef.current.onaudioprocess = null;
        scriptProcessorRef.current.disconnect();
      }
      if (audioContextRef.current) {
        void audioContextRef.current.close().catch(() => {});
      }
      if (liveWsRef.current) {
        try {
          liveWsRef.current.close();
        } catch {
          // ignore
        }
      }
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        mediaRecorderRef.current.stop();
      }
      mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  useEffect(() => {
    const syncUrlShare = () => {
      const id = new URLSearchParams(window.location.search).get("share");
      setActiveSharePageId(id);
    };
    window.addEventListener("popstate", syncUrlShare);
    return () => window.removeEventListener("popstate", syncUrlShare);
  }, []);

  useEffect(() => {
    let active = true;
    void cachedFetchJson<{ shares?: SharedResponseSnapshot[] }>(
      "/api/shares",
      60_000
    ).then((data) => {
      if (active && data && Array.isArray(data.shares)) {
        setSharedSnapshots(data.shares);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  function updateSession(
    sessionId: string,
    updater: (session: ChatSession) => ChatSession
  ) {
    setSessions((prev) =>
      prev.map((s) => (s.id === sessionId ? updater(s) : s))
    );
  }

  function handleModelChange(modelId: string) {
    if (!activeSession) return;
    updateSession(activeSession.id, (s) => ({
      ...s,
      modelId,
    }));
    if (modelBurstTimerRef.current !== null) {
      window.clearTimeout(modelBurstTimerRef.current);
    }
    setModelGlowBurst(true);
    modelBurstTimerRef.current = window.setTimeout(() => {
      setModelGlowBurst(false);
      modelBurstTimerRef.current = null;
    }, 1150);
  }

  function handleThinkingLevelChange(thinkingLevel: ThinkLevelId) {
    if (!activeSession) return;
    updateSession(activeSession.id, (s) => ({
      ...s,
      thinkingLevel,
    }));
  }

  function handleSelectSession(id: string) {
    if (isSending || isRecording) return;
    setActivePage("chat");
    setActiveSessionId(id);
    setInput("");
    setAttachments([]);
    setVoiceError(null);
    setIsComposerExpanded(false);
  }

  function handleNewSession() {
    if (isSending || isRecording) return;
    setActivePage("chat");
    if (
      activeSession &&
      activeSession.messages.length === 0 &&
      !activeSession.archived &&
      activeSession.title === DEFAULT_SESSION_TITLE
    ) {
      textareaRef.current?.focus();
      return;
    }
    const next = createEmptySession(selectedModel);
    setSessions((prev) => [next, ...prev]);
    setActiveSessionId(next.id);
    setInput("");
    setAttachments([]);
    setVoiceError(null);
    setIsComposerExpanded(false);
    textareaRef.current?.focus();
  }

  function handleRenameSession(id: string, newTitle: string) {
    updateSession(id, (s) => ({
      ...s,
      title: newTitle,
      updatedAt: Date.now(),
    }));
  }

  function handleToggleArchive(id: string) {
    const target = sessions.find((s) => s.id === id);
    if (!target) return;
    const nextArchived = !target.archived;

    const updated = sessions.map((s) =>
      s.id === id
        ? {
            ...s,
            archived: nextArchived,
            pinned: nextArchived ? false : s.pinned,
          }
        : s
    );

    if (nextArchived && id === activeSessionId) {
      const nextActive = updated.find((s) => !s.archived);
      if (nextActive) {
        setSessions(updated);
        setActiveSessionId(nextActive.id);
      } else {
        const fresh = createEmptySession(selectedModel);
        setSessions([fresh, ...updated]);
        setActiveSessionId(fresh.id);
      }
      return;
    }

    setSessions(updated);
  }

  function handleTogglePin(id: string) {
    updateSession(id, (s) => ({
      ...s,
      pinned: !s.pinned,
    }));
  }

  function handleDeleteSession(id: string) {
    const remaining = sessions.filter((s) => s.id !== id);
    if (remaining.length === 0) {
      const fresh = createEmptySession(selectedModel);
      setSessions([fresh]);
      setActiveSessionId(fresh.id);
      return;
    }
    setSessions(remaining);
    if (id === activeSessionId) {
      const nextActive = remaining.find((s) => !s.archived) ?? remaining[0];
      setActiveSessionId(nextActive.id);
    }
  }

  function handleClearArchived() {
    const remaining = sessions.filter((s) => !s.archived);
    if (remaining.length === 0) {
      const fresh = createEmptySession(selectedModel);
      setSessions([fresh]);
      setActiveSessionId(fresh.id);
      return;
    }
    setSessions(remaining);
    if (!remaining.some((s) => s.id === activeSessionId)) {
      setActiveSessionId(remaining[0].id);
    }
  }

  function stopBargeInMonitor() {
    if (bargeInCleanupRef.current) {
      bargeInCleanupRef.current();
      bargeInCleanupRef.current = null;
    }
  }

  function startBargeInMonitor(sessionGuard: number) {
    stopBargeInMonitor();
    const prefs = loadAssistantVoicePrefs();
    if (!prefs.bargeIn) return;
    if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      return;
    }

    bargeInTriggeredRef.current = false;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let audioCtx: AudioContext | null = null;
    let intervalId: number | null = null;
    let rec: {
      lang: string;
      continuous: boolean;
      interimResults: boolean;
      onresult: ((ev: {
        results: ArrayLike<{
          isFinal: boolean;
          0: { transcript: string };
        }>;
      }) => void) | null;
      onerror: (() => void) | null;
      start: () => void;
      stop: () => void;
    } | null = null;

    const cleanup = () => {
      cancelled = true;
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
      if (rec) {
        try {
          rec.onresult = null;
          rec.onerror = null;
          rec.stop();
        } catch {
          // ignore
        }
        rec = null;
      }
      if (audioCtx) {
        void audioCtx.close().catch(() => {});
        audioCtx = null;
      }
      if (stream) {
        stream.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {
            // ignore
          }
        });
        stream = null;
      }
    };

    bargeInCleanupRef.current = cleanup;

    const triggerInterrupt = () => {
      if (cancelled || bargeInTriggeredRef.current) return;
      if (sessionGuard !== speechSessionIdRef.current) return;
      if (isRecordingRef.current || isTranscribingRef.current) return;
      bargeInTriggeredRef.current = true;
      cleanup();
      bargeInCleanupRef.current = null;
      stopAssistantSpeech();
      assistantFollowUpActiveRef.current = true;
      void startVoiceRecording("assistant", { isFollowUp: false });
    };

    const startedAt = Date.now();
    const graceMs = 320;
    const threshold = getBargeInRmsThreshold(prefs.sensitivity);

    void navigator.mediaDevices
      .getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })
      .then((mediaStream) => {
        if (cancelled || sessionGuard !== speechSessionIdRef.current) {
          mediaStream.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = mediaStream;
        const AudioCtxCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (AudioCtxCtor) {
          audioCtx = new AudioCtxCtor();
          const source = audioCtx.createMediaStreamSource(mediaStream);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 256;
          source.connect(analyser);
          const data = new Uint8Array(analyser.fftSize);
          let hotFrames = 0;

          intervalId = window.setInterval(() => {
            if (cancelled || sessionGuard !== speechSessionIdRef.current) {
              cleanup();
              return;
            }
            if (Date.now() - startedAt < graceMs) return;
            analyser.getByteTimeDomainData(data);
            let sum = 0;
            for (let i = 0; i < data.length; i++) {
              const v = (data[i] - 128) / 128;
              sum += v * v;
            }
            const rms = Math.sqrt(sum / data.length);
            if (rms >= threshold) {
              hotFrames += 1;
              if (hotFrames >= 2) {
                triggerInterrupt();
              }
            } else {
              hotFrames = 0;
            }
          }, 45);
        }

        // Concurrent lightweight speech check (catches soft speech in FR/EN instantly)
        try {
          const win = window as unknown as {
            SpeechRecognition?: new () => NonNullable<typeof rec>;
            webkitSpeechRecognition?: new () => NonNullable<typeof rec>;
          };
          const SpeechRec =
            win.SpeechRecognition || win.webkitSpeechRecognition;
          if (SpeechRec) {
            rec = new SpeechRec();
            rec.lang = prefs.language === "en" ? "en-US" : "fr-FR";
            rec.continuous = true;
            rec.interimResults = true;
            rec.onresult = (ev) => {
              if (cancelled || Date.now() - startedAt < graceMs) return;
              for (let i = 0; i < ev.results.length; i++) {
                const phrase = (ev.results[i]?.[0]?.transcript || "").trim();
                if (phrase.length >= 2) {
                  triggerInterrupt();
                  return;
                }
              }
            };
            rec.onerror = () => {
              // RMS detector handles barge-in cleanly
            };
            rec.start();
          }
        } catch {
          // Optional enhancement
        }
      })
      .catch(() => {
        // Mic unavailable or permission denied; speech playback continues unaffected
      });
  }

  function stopAssistantSpeech() {
    stopBargeInMonitor();
    speechSessionIdRef.current += 1;
    speechQueueRef.current = [];
    speechBusyRef.current = false;
    spokenCharsOffsetRef.current = 0;
    if (assistantStreamHandleRef.current) {
      assistantStreamHandleRef.current.stop();
      assistantStreamHandleRef.current = null;
    }
    if (assistantTtsAbortRef.current) {
      assistantTtsAbortRef.current.abort();
      assistantTtsAbortRef.current = null;
    }
    if (assistantAudioRef.current) {
      try {
        assistantAudioRef.current.pause();
        assistantAudioRef.current.src = "";
      } catch {
        // ignore
      }
      assistantAudioRef.current = null;
    }
    if (assistantAudioUrlRef.current) {
      try {
        URL.revokeObjectURL(assistantAudioUrlRef.current);
      } catch {
        // ignore
      }
      assistantAudioUrlRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setIsAiSpeaking(false);
  }

  function buildFallbackSpokenSummary(
    rawText: string,
    hasActions: boolean,
    lang: "fr" | "en"
  ): string {
    const cleaned = stripMarkdownForSpeech(rawText);
    if (!cleaned) {
      return lang === "en"
        ? "Everything is ready on your screen. Would you like to go deeper?"
        : "Tout est prêt sur ton écran. Tu veux qu'on approfondisse un point ?";
    }
    const firstSentence = cleaned.split(/(?<=[.!?])\s+/)[0] || cleaned;
    const clipped = firstSentence.slice(0, 170).trim();
    if (lang === "en") {
      return hasActions
        ? `Done! ${clipped} Everything is displayed right in front of you.`
        : `${clipped} The full details are displayed right in front of you.`;
    }
    return hasActions
      ? `C'est fait ! ${clipped} Tout le détail est affiché juste devant toi.`
      : `${clipped} Tout le détail est affiché juste devant toi.`;
  }

  async function playFluidHumanVoice(
    rawText: string,
    sessionGuard: number,
    opts?: {
      isLiveReply?: boolean;
      userPrompt?: string;
      recentHistory?: Array<{ role: "user" | "assistant"; text: string }>;
      actionLabels?: string[];
      forceLanguage?: "fr" | "en" | "auto";
      skipFollowUp?: boolean;
    }
  ): Promise<void> {
    if (!rawText.trim() || sessionGuard !== speechSessionIdRef.current) {
      setIsAiSpeaking(false);
      return;
    }
    const controller = new AbortController();
    assistantTtsAbortRef.current = controller;
    speechBusyRef.current = true;
    setIsAiSpeaking(true);

    try {
      const prefs = loadAssistantVoicePrefs();
      let textToSpeak = stripMarkdownForSpeech(rawText);

      if (opts?.isLiveReply && textToSpeak.length >= 180) {
        try {
          const spokenSummary = await requestSpokenAssistantSummary({
            writtenText: rawText,
            userPrompt: opts.userPrompt,
            recentHistory: opts.recentHistory,
            language: opts.forceLanguage ?? prefs.language,
            style: prefs.spokenStyle,
            actionLabels: opts.actionLabels,
            signal: controller.signal,
          });
          if (spokenSummary) {
            textToSpeak = spokenSummary;
          } else {
            textToSpeak = buildFallbackSpokenSummary(
              rawText,
              Boolean(opts.actionLabels && opts.actionLabels.length > 0),
              prefs.language === "en" ? "en" : "fr"
            );
          }
        } catch (err) {
          if ((err as Error)?.name === "AbortError") return;
          textToSpeak = buildFallbackSpokenSummary(
            rawText,
            Boolean(opts.actionLabels && opts.actionLabels.length > 0),
            prefs.language === "en" ? "en" : "fr"
          );
        }
      }

      if (!textToSpeak || sessionGuard !== speechSessionIdRef.current) {
        speechBusyRef.current = false;
        setIsAiSpeaking(false);
        return;
      }

      const handle = streamPlayHumanTts({
        text: textToSpeak.slice(0, 2200),
        language: opts?.forceLanguage,
        signal: controller.signal,
        onStart: () => {
          if (sessionGuard === speechSessionIdRef.current && assistantFollowUpActiveRef.current) {
            startBargeInMonitor(sessionGuard);
          }
        },
      });
      assistantStreamHandleRef.current = handle;
      await handle.done;
      if (assistantStreamHandleRef.current === handle) {
        assistantStreamHandleRef.current = null;
      }
      stopBargeInMonitor();
      if (sessionGuard !== speechSessionIdRef.current) return;
      speechBusyRef.current = false;
      setIsAiSpeaking(false);
      if (!opts?.skipFollowUp) {
        scheduleAssistantFollowUpListen();
      }
    } catch (err) {
      stopBargeInMonitor();
      if ((err as Error)?.name === "AbortError") return;
      if (sessionGuard !== speechSessionIdRef.current) return;
      speechBusyRef.current = false;
      setIsAiSpeaking(false);
    } finally {
      if (assistantTtsAbortRef.current === controller) {
        assistantTtsAbortRef.current = null;
      }
    }
  }

  function enqueueSpeechSentences(
    fullRawText: string,
    flushRemainder: boolean,
    sessionGuard: number,
    opts?: {
      isLiveReply?: boolean;
      userPrompt?: string;
      recentHistory?: Array<{ role: "user" | "assistant"; text: string }>;
      actionLabels?: string[];
      skipFollowUp?: boolean;
    }
  ) {
    if (!flushRemainder || sessionGuard !== speechSessionIdRef.current) {
      return;
    }
    if (!fullRawText.trim()) return;
    void playFluidHumanVoice(fullRawText, sessionGuard, opts);
  }

  function updateLiveDisplay(nextLive: string) {
    liveTranscriptRef.current = nextLive;
    setLiveTranscriptText(nextLive);
  }

  function cancelAssistantFollowUp() {
    stopBargeInMonitor();
    assistantFollowUpActiveRef.current = false;
    assistantIsFollowUpListenRef.current = false;
    if (assistantFollowUpTimerRef.current !== null) {
      window.clearTimeout(assistantFollowUpTimerRef.current);
      assistantFollowUpTimerRef.current = null;
    }
    setAssistantFollowUpSecLeft(null);
  }

  function scheduleAssistantFollowUpListen() {
    if (!assistantFollowUpActiveRef.current) return;
    if (!loadAssistantVoicePrefs().handsFree) return;
    if (!assistantStreamDoneRef.current) return;
    if (speechBusyRef.current || speechQueueRef.current.length > 0) return;
    if (assistantFollowUpTimerRef.current !== null) {
      window.clearTimeout(assistantFollowUpTimerRef.current);
      assistantFollowUpTimerRef.current = null;
    }
    assistantFollowUpTimerRef.current = window.setTimeout(() => {
      assistantFollowUpTimerRef.current = null;
      if (!assistantFollowUpActiveRef.current) return;
      if (!loadAssistantVoicePrefs().handsFree) return;
      if (
        isRecordingRef.current ||
        isTranscribingRef.current ||
        isSendingRef.current ||
        speechBusyRef.current ||
        speechQueueRef.current.length > 0
      ) {
        return;
      }
      void startVoiceRecording("assistant", { isFollowUp: true });
    }, 240);
  }

  function finishDictationTransition(
    finalSpokenText: string,
    mode: "dictation" | "assistant" = "dictation"
  ) {
    if (mode === "assistant") {
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
      setDictationSettling(false);
      setLiveTranscriptText("");
      setPrefixBeforeVoice("");
      liveTranscriptRef.current = "";
      committedVoiceRef.current = "";
      interimVoiceRef.current = "";
      voiceCaptureModeRef.current = null;
      setVoiceCaptureMode(null);
      setAssistantFollowUpSecLeft(null);

      const spokenPrompt = finalSpokenText.trim();
      if (spokenPrompt) {
        assistantFollowUpActiveRef.current = true;
        void submitChat(spokenPrompt, [...attachmentsRef.current], {
          speakReply: true,
        });
      } else {
        cancelAssistantFollowUp();
      }
      return;
    }

    const combined = joinTranscriptSegments(
      prefixBeforeVoiceRef.current,
      finalSpokenText
    );
    if (combined) {
      setInput(combined);
    }

    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
    }
    setDictationSettling(true);
    settleTimerRef.current = window.setTimeout(() => {
      setDictationSettling(false);
      setLiveTranscriptText("");
      setPrefixBeforeVoice("");
      liveTranscriptRef.current = "";
      committedVoiceRef.current = "";
      interimVoiceRef.current = "";
      voiceCaptureModeRef.current = null;
      setVoiceCaptureMode(null);
      settleTimerRef.current = null;
      textareaRef.current?.focus();
    }, 120);
  }

  function cleanupAudioCapture(preserveMode = false) {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rollingTimerRef.current !== null) {
      window.clearInterval(rollingTimerRef.current);
      rollingTimerRef.current = null;
    }
    if (silenceTimerRef.current !== null) {
      window.clearInterval(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    speechDetectedRef.current = false;
    if (speechRecRef.current) {
      try {
        speechRecRef.current.onresult = null;
        speechRecRef.current.onerror = null;
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
    }
    rollingBusyRef.current = false;
    if (scriptProcessorRef.current) {
      scriptProcessorRef.current.onaudioprocess = null;
      try {
        scriptProcessorRef.current.disconnect();
      } catch {
        // ignore
      }
      scriptProcessorRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    audioLevelRef.current = 0;
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    mediaStreamRef.current = null;
    mediaRecorderRef.current = null;
    setIsRecording(false);
    setRecordingSeconds(0);
    if (!preserveMode) {
      voiceCaptureModeRef.current = null;
      setVoiceCaptureMode(null);
    }
  }

  async function requestBatchTranscription(
    blob: Blob,
    mimeType: string
  ): Promise<string> {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          resolve(reader.result);
        } else {
          reject(new Error("Impossible de lire l'enregistrement audio."));
        }
      };
      reader.onerror = () =>
        reject(new Error("Impossible de lire l'enregistrement audio."));
      reader.readAsDataURL(blob);
    });

    const response = await apiFetch("/api/transcribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        audioBase64: dataUrl,
        mimeType,
      }),
    });

    const data = (await response.json()) as {
      transcript?: string;
      error?: string;
    };

    if (!response.ok) {
      throw new Error(data.error || "Échec de la transcription vocale.");
    }

    return data.transcript?.trim() ?? "";
  }

  async function transcribeAudioBlob(
    blob: Blob,
    mimeType: string,
    mode: "dictation" | "assistant" = "dictation"
  ) {
    setIsTranscribing(true);
    setVoiceError(null);
    try {
      const transcript = await requestBatchTranscription(blob, mimeType);
      if (transcript) {
        updateLiveDisplay(transcript);
        finishDictationTransition(transcript, mode);
      } else if (liveTranscriptRef.current.trim()) {
        finishDictationTransition(liveTranscriptRef.current, mode);
      } else {
        setVoiceError(null);
        setLiveTranscriptText("");
        setPrefixBeforeVoice("");
        voiceCaptureModeRef.current = null;
        setVoiceCaptureMode(null);
      }
    } catch (err) {
      if (liveTranscriptRef.current.trim()) {
        finishDictationTransition(liveTranscriptRef.current, mode);
      } else {
        setVoiceError(
          err instanceof Error
            ? err.message
            : "Erreur lors de la transcription vocale."
        );
        setLiveTranscriptText("");
        setPrefixBeforeVoice("");
        voiceCaptureModeRef.current = null;
        setVoiceCaptureMode(null);
      }
    } finally {
      setIsTranscribing(false);
    }
  }

  function stopCurrentVoiceRecording() {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      try {
        mediaRecorderRef.current.requestData();
      } catch {
        // ignore
      }
      mediaRecorderRef.current.stop();
    } else {
      const activeMode = voiceCaptureModeRef.current ?? "dictation";
      cleanupAudioCapture();
      const fallbackLive = liveTranscriptRef.current.trim();
      if (fallbackLive) {
        finishDictationTransition(fallbackLive, activeMode);
      } else {
        setLiveTranscriptText("");
        setPrefixBeforeVoice("");
      }
    }
  }

  async function handleToggleVoice() {
    if (isTranscribing || isSending) return;
    if (isRecording) {
      stopCurrentVoiceRecording();
      return;
    }
    await startVoiceRecording("dictation");
  }

  async function handleToggleOrbAssistant() {
    // Unlock speech synthesis right inside the user click gesture
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        if (isAiSpeaking) {
          cancelAssistantFollowUp();
          stopAssistantSpeech();
          return;
        }
        window.speechSynthesis.cancel();
        const primer = new SpeechSynthesisUtterance("");
        primer.volume = 0;
        window.speechSynthesis.speak(primer);
      } catch {
        // ignore
      }
    } else if (isAiSpeaking) {
      cancelAssistantFollowUp();
      stopAssistantSpeech();
      return;
    }

    if (isTranscribing || isSending) return;

    if (isRecording) {
      if (
        voiceCaptureMode === "assistant" &&
        !liveTranscriptRef.current.trim()
      ) {
        cancelAssistantFollowUp();
      }
      stopCurrentVoiceRecording();
      return;
    }

    assistantFollowUpActiveRef.current = true;
    await startVoiceRecording("assistant", { isFollowUp: false });
  }

  function handleStartVoiceAssistantFromOrb() {
    setActivePage("chat");
    const prefs = loadAssistantVoicePrefs();
    assistantFollowUpActiveRef.current = true;
    assistantStreamDoneRef.current = true;
    stopAssistantSpeech();

    if (prefs.greetingOnActivate) {
      const greeting =
        prefs.language === "en"
          ? "Hello! How can I help you today?"
          : "Bonjour ! Comment puis-je t'aider ?";
      const guard = speechSessionIdRef.current;
      void playFluidHumanVoice(greeting, guard, {
        isLiveReply: false,
        forceLanguage: prefs.language === "en" ? "en" : "fr",
      });
    } else {
      window.setTimeout(() => {
        if (!isRecordingRef.current && !isSendingRef.current) {
          void startVoiceRecording("assistant", { isFollowUp: false });
        }
      }, 180);
    }
  }

  async function startVoiceRecording(
    mode: "dictation" | "assistant",
    options?: { isFollowUp?: boolean }
  ) {
    const isFollowUp = mode === "assistant" && Boolean(options?.isFollowUp);
    assistantIsFollowUpListenRef.current = isFollowUp;
    if (assistantFollowUpTimerRef.current !== null) {
      window.clearTimeout(assistantFollowUpTimerRef.current);
      assistantFollowUpTimerRef.current = null;
    }
    setAssistantFollowUpSecLeft(isFollowUp ? 15 : null);
    const listenStartedAt = Date.now();
    const measuredHeight = textareaRef.current?.offsetHeight ?? 48;
    setLockedVoiceHeight(Math.max(48, Math.min(168, measuredHeight)));
    setVoiceError(null);
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
    setDictationSettling(false);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setVoiceError(
        "La capture micro n'est pas prise en charge par ce navigateur."
      );
      return;
    }

    voiceCaptureModeRef.current = mode;
    setVoiceCaptureMode(mode);
    speechDetectedRef.current = false;
    lastSpeechAtRef.current = Date.now();

    const currentPrefix = mode === "assistant" ? "" : input.trimEnd();
    prefixBeforeVoiceRef.current = currentPrefix;
    setPrefixBeforeVoice(currentPrefix);
    committedVoiceRef.current = "";
    interimVoiceRef.current = "";
    updateLiveDisplay("");

    try {
      // Sur téléphone, la dictée du navigateur a besoin du micro pour elle seule.
      const speechOnly = speechNeedsWholeMic();
      const stream = speechOnly
        ? silentStream()
        : await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const preferredTypes = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ];
      const supportedType = preferredTypes.find((type) =>
        MediaRecorder.isTypeSupported(type)
      );

      let wsReady = false;
      let wsFallback = false;
      let stoppingVoice = false;
      let srHasWords = false;
      let silenceAutoStopped = false;
      const SILENCE_AUTO_STOP_MS = 15000;
      const earlyPcmQueue: string[] = [];

      // Concurrent Web Speech API instant live preview (<80ms appearance)
      let srAccumulatedFinal = "";
      try {
        const win = window as unknown as {
          SpeechRecognition?: new () => {
            lang: string;
            continuous: boolean;
            interimResults: boolean;
            onresult: ((ev: {
              results: ArrayLike<{
                isFinal: boolean;
                0: { transcript: string };
              }>;
            }) => void) | null;
            onerror: (() => void) | null;
            onend: (() => void) | null;
            start: () => void;
            stop: () => void;
          };
          webkitSpeechRecognition?: new () => {
            lang: string;
            continuous: boolean;
            interimResults: boolean;
            onresult: ((ev: {
              results: ArrayLike<{
                isFinal: boolean;
                0: { transcript: string };
              }>;
            }) => void) | null;
            onerror: (() => void) | null;
            onend: (() => void) | null;
            start: () => void;
            stop: () => void;
          };
        };
        const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
        if (SpeechRec) {
          const rec = new SpeechRec();
          rec.lang = loadAssistantVoicePrefs().language === "en" ? "en-US" : "fr-FR";
          rec.continuous = true;
          rec.interimResults = true;
          let sessionFinal = "";
          rec.onresult = (ev) => {
            let finalPart = "";
            let interimPart = "";
            for (let i = 0; i < ev.results.length; i++) {
              const r = ev.results[i];
              const chunk = r?.[0]?.transcript ?? "";
              if (r?.isFinal) finalPart += `${chunk} `;
              else interimPart += chunk;
            }
            sessionFinal = finalPart.trim();
            const allFinal = joinTranscriptSegments(srAccumulatedFinal, sessionFinal);
            const combined = joinTranscriptSegments(allFinal, interimPart);
            if (combined) {
              if (speechOnly) audioLevelRef.current = 0.3 + Math.random() * 0.4;
              srHasWords = true;
              speechDetectedRef.current = true;
              lastSpeechAtRef.current = Date.now();
              updateLiveDisplay(combined);
            }
          };
          rec.onerror = ((ev?: { error?: string }) => {
            if (speechOnly && /not-allowed/.test(ev?.error ?? "")) {
              setVoiceError("Accès au micro refusé. Autorise le micro dans les réglages du navigateur.");
            }
          }) as () => void;
          rec.onend = () => {
            if (sessionFinal) {
              srAccumulatedFinal = joinTranscriptSegments(srAccumulatedFinal, sessionFinal);
              sessionFinal = "";
            }
            if (!stoppingVoice && speechRecRef.current === rec) {
              window.setTimeout(() => {
                if (!stoppingVoice && speechRecRef.current === rec) {
                  try {
                    rec.start();
                  } catch {
                    // ignore already-started or permission edge cases
                  }
                }
              }, 140);
            }
          };
          rec.start();
          speechRecRef.current = rec;
        }
      } catch {
        // Browser speech preview optional
      }

      const startRollingFallback = (mimeType: string) => {
        if (rollingTimerRef.current !== null) return;
        let rollingAttempts = 0;
        const MAX_ROLLING_PREVIEWS = 2;
        rollingTimerRef.current = window.setInterval(async () => {
          if (
            rollingBusyRef.current ||
            audioChunksRef.current.length === 0 ||
            srHasWords ||
            wsReady ||
            rollingAttempts >= MAX_ROLLING_PREVIEWS
          ) {
            if (rollingAttempts >= MAX_ROLLING_PREVIEWS && rollingTimerRef.current !== null) {
              window.clearInterval(rollingTimerRef.current);
              rollingTimerRef.current = null;
            }
            return;
          }
          rollingBusyRef.current = true;
          rollingAttempts += 1;
          try {
            const snapBlob = new Blob(audioChunksRef.current, {
              type: mimeType,
            });
            if (snapBlob.size > 4800) {
              const partial = await requestBatchTranscription(
                snapBlob,
                mimeType
              );
              if (partial && !srHasWords) {
                committedVoiceRef.current = partial;
                interimVoiceRef.current = "";
                updateLiveDisplay(partial);
              }
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : "";
            if (/429|limite|quota|trop de requ/i.test(msg) && rollingTimerRef.current !== null) {
              window.clearInterval(rollingTimerRef.current);
              rollingTimerRef.current = null;
            }
          } finally {
            rollingBusyRef.current = false;
            if (rollingAttempts >= MAX_ROLLING_PREVIEWS && rollingTimerRef.current !== null) {
              window.clearInterval(rollingTimerRef.current);
              rollingTimerRef.current = null;
            }
          }
        }, 20000);
      };

      const recorder = supportedType
        ? new MediaRecorder(stream, { mimeType: supportedType })
        : new MediaRecorder(stream);
      const resolvedMime = recorder.mimeType || supportedType || "audio/webm";

      // Connect real-time WebSocket transcription bridge
      // Le pont en direct n'existe que dans la version AI Studio.
      const wsProto = window.location.protocol === "https:" ? "wss" : "ws";
      const wsUrl = `${wsProto}://${window.location.host}/api/live-transcribe`;
      const ws = IS_CLOUD ? null : new WebSocket(wsUrl);
      liveWsRef.current = ws;
      if (!ws) wsFallback = true;
      if (ws) {

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data as string) as {
            type?: string;
            text?: string;
            error?: string;
            rateLimited?: boolean;
          };
          if (msg.type === "ready") {
            wsReady = true;
            if (earlyPcmQueue.length > 0 && ws.readyState === WebSocket.OPEN) {
              for (const b64 of earlyPcmQueue) {
                ws.send(JSON.stringify({ audio: b64 }));
              }
              earlyPcmQueue.length = 0;
            }
          } else if (msg.type === "interim" && typeof msg.text === "string") {
            interimVoiceRef.current = msg.text;
            if (msg.text.trim()) {
              speechDetectedRef.current = true;
              lastSpeechAtRef.current = Date.now();
            }
            const nextWs = joinTranscriptSegments(
              committedVoiceRef.current,
              msg.text
            );
            if (!srHasWords || nextWs.length >= liveTranscriptRef.current.length) {
              updateLiveDisplay(nextWs);
            }
          } else if (
            msg.type === "transcript" &&
            typeof msg.text === "string"
          ) {
            const incoming = msg.text.trim();
            if (incoming) {
              speechDetectedRef.current = true;
              lastSpeechAtRef.current = Date.now();
              const prev = committedVoiceRef.current.trim();
              if (
                prev &&
                incoming.toLowerCase().startsWith(prev.toLowerCase())
              ) {
                committedVoiceRef.current = incoming;
              } else {
                committedVoiceRef.current = joinTranscriptSegments(
                  prev,
                  incoming
                );
              }
              interimVoiceRef.current = "";
              if (
                !srHasWords ||
                committedVoiceRef.current.length >=
                  liveTranscriptRef.current.length
              ) {
                updateLiveDisplay(committedVoiceRef.current);
              }
            }
          } else if (msg.type === "fallback") {
            wsFallback = true;
            earlyPcmQueue.length = 0;
            const isRl =
              Boolean(msg.rateLimited) ||
              /429|limite|quota|trop de requ/i.test(String(msg.error || ""));
            if (!isRl) {
              startRollingFallback(resolvedMime);
            }
            try {
              ws.close();
            } catch {
              // ignore
            }
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onerror = () => {
        if (!stoppingVoice) {
          wsFallback = true;
          earlyPcmQueue.length = 0;
          startRollingFallback(resolvedMime);
        }
      };

      ws.onclose = () => {
        if (!stoppingVoice) {
          wsFallback = true;
          earlyPcmQueue.length = 0;
          startRollingFallback(resolvedMime);
        }
      };
      }

      // Capture 16kHz PCM + real-time RMS amplitude (64ms frames)
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (AudioCtx) {
          let audioCtx: AudioContext;
          try {
            audioCtx = new AudioCtx({ sampleRate: 16000 });
          } catch {
            audioCtx = new AudioCtx();
          }
          audioContextRef.current = audioCtx;
          if (audioCtx.state === "suspended") {
            await audioCtx.resume().catch(() => {});
          }
          const source = audioCtx.createMediaStreamSource(stream);
          const processor = audioCtx.createScriptProcessor(512, 1, 1);
          const silentGain = audioCtx.createGain();
          silentGain.gain.value = 0;

          processor.onaudioprocess = (event) => {
            const channel = event.inputBuffer.getChannelData(0);
            let sumSq = 0;
            for (let i = 0; i < channel.length; i++) {
              const s = channel[i];
              sumSq += s * s;
            }
            const rms = Math.sqrt(sumSq / channel.length);
            audioLevelRef.current = Math.min(1, rms * 4.2);
            if (rms > 0.025) {
              speechDetectedRef.current = true;
              lastSpeechAtRef.current = Date.now();
            }

            if (ws && !wsFallback) {
              const b64 = encodePcm16kBase64(channel, audioCtx.sampleRate);
              if (ws.readyState === WebSocket.OPEN && wsReady) {
                ws.send(JSON.stringify({ audio: b64 }));
              } else if (earlyPcmQueue.length < 40) {
                earlyPcmQueue.push(b64);
              }
            }
          };

          source.connect(processor);
          processor.connect(silentGain);
          silentGain.connect(audioCtx.destination);
          scriptProcessorRef.current = processor;
        }
      } catch {
        audioLevelRef.current = 0.25;
      }

      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        stoppingVoice = true;
        const capturedMode = mode;
        const blob = new Blob(audioChunksRef.current, { type: resolvedMime });
        audioChunksRef.current = [];
        const usedLiveWs = wsReady && !wsFallback;
        cleanupAudioCapture(true);

        if (usedLiveWs && liveWsRef.current) {
          const activeWs = liveWsRef.current;
          liveWsRef.current = null;
          const hasImmediateLive = liveTranscriptRef.current.trim().length > 0;
          if (!hasImmediateLive) {
            setIsTranscribing(true);
          }

          await new Promise<void>((resolve) => {
            let done = false;
            const finish = () => {
              if (done) return;
              done = true;
              resolve();
            };
            const timeout = window.setTimeout(
              finish,
              hasImmediateLive ? 110 : 320
            );
            const prevOnClose = activeWs.onclose;
            activeWs.onclose = (ev) => {
              window.clearTimeout(timeout);
              prevOnClose?.call(activeWs, ev);
              finish();
            };
            try {
              if (activeWs.readyState === WebSocket.OPEN) {
                activeWs.send(JSON.stringify({ type: "stop" }));
              } else {
                window.clearTimeout(timeout);
                finish();
              }
            } catch {
              window.clearTimeout(timeout);
              finish();
            }
          });

          try {
            if (activeWs.readyState === WebSocket.OPEN) {
              activeWs.close();
            }
          } catch {
            // ignore
          }

          setIsTranscribing(false);

          const liveText = liveTranscriptRef.current.trim();
          if (liveText) {
            finishDictationTransition(liveText, capturedMode);
            return;
          }
        } else {
          try {
            liveWsRef.current?.close();
          } catch {
            // ignore
          }
          liveWsRef.current = null;
          const quickLive = liveTranscriptRef.current.trim();
          if (quickLive) {
            finishDictationTransition(quickLive, capturedMode);
            return;
          }
        }

        if (
          capturedMode === "assistant" &&
          !assistantFollowUpActiveRef.current &&
          !liveTranscriptRef.current.trim()
        ) {
          setLiveTranscriptText("");
          setPrefixBeforeVoice("");
          setAssistantFollowUpSecLeft(null);
          voiceCaptureModeRef.current = null;
          setVoiceCaptureMode(null);
          return;
        }

        if (
          silenceAutoStopped &&
          !liveTranscriptRef.current.trim()
        ) {
          setVoiceError(null);
          setLiveTranscriptText("");
          setPrefixBeforeVoice("");
          setAssistantFollowUpSecLeft(null);
          voiceCaptureModeRef.current = null;
          setVoiceCaptureMode(null);
          if (capturedMode === "assistant") {
            cancelAssistantFollowUp();
          }
          return;
        }

        if (speechOnly && !liveTranscriptRef.current.trim()) {
          setVoiceError((prev) => prev ?? "Je n'ai rien entendu. Réessaie en parlant près du micro.");
        }
        if (blob.size > 0 && !speechOnly) {
          await transcribeAudioBlob(blob, resolvedMime, capturedMode);
        } else {
          setLiveTranscriptText("");
          setPrefixBeforeVoice("");
          setAssistantFollowUpSecLeft(null);
          voiceCaptureModeRef.current = null;
          setVoiceCaptureMode(null);
          if (capturedMode === "assistant") {
            cancelAssistantFollowUp();
          }
        }
      };

      recorder.onerror = () => {
        stoppingVoice = true;
        cancelAssistantFollowUp();
        cleanupAudioCapture();
        setVoiceError("Erreur lors de l'enregistrement audio.");
      };

      recorder.start(250);
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((sec) => sec + 1);
      }, 1000);

      {
        let lastDisplayedSec = isFollowUp ? 15 : -1;
        silenceTimerRef.current = window.setInterval(() => {
          const now = Date.now();
          if (speechDetectedRef.current) {
            if (lastDisplayedSec !== -1) {
              lastDisplayedSec = -1;
              setAssistantFollowUpSecLeft(null);
            }
            if (
              mode === "assistant" &&
              now - lastSpeechAtRef.current >= 1050
            ) {
              if (silenceTimerRef.current !== null) {
                window.clearInterval(silenceTimerRef.current);
                silenceTimerRef.current = null;
              }
              stopCurrentVoiceRecording();
            }
          } else {
            const elapsed = now - listenStartedAt;
            if (mode === "assistant" && assistantIsFollowUpListenRef.current) {
              const secLeft = Math.max(
                0,
                Math.ceil((SILENCE_AUTO_STOP_MS - elapsed) / 1000)
              );
              if (secLeft !== lastDisplayedSec) {
                lastDisplayedSec = secLeft;
                setAssistantFollowUpSecLeft(secLeft);
              }
            }
            if (elapsed >= SILENCE_AUTO_STOP_MS) {
              silenceAutoStopped = true;
              if (silenceTimerRef.current !== null) {
                window.clearInterval(silenceTimerRef.current);
                silenceTimerRef.current = null;
              }
              if (mode === "assistant") {
                cancelAssistantFollowUp();
              }
              stopCurrentVoiceRecording();
            }
          }
        }, 120);
      }
    } catch {
      cleanupAudioCapture();
      setLiveTranscriptText("");
      setPrefixBeforeVoice("");
      setVoiceError("Accès au microphone refusé ou indisponible.");
    }
  }


  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    for (const file of files) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result !== "string") return;
        const base64 = reader.result.includes(",")
          ? reader.result.split(",")[1]
          : reader.result;
        setAttachments((prev) => [
          ...prev,
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: file.name,
            mimeType: file.type || "application/octet-stream",
            dataUrl: reader.result as string,
            base64,
          },
        ]);
      };
      reader.readAsDataURL(file);
    }
    e.target.value = "";
  }

  function removeAttachment(id: string) {
    setAttachments((prev) => prev.filter((item) => item.id !== id));
  }

  useEffect(() => {
    const sync = () => setPdfDiscussions(loadPdfDiscussions());
    window.addEventListener(PDF_DISCUSSIONS_UPDATED_EVENT, sync);
    return () => window.removeEventListener(PDF_DISCUSSIONS_UPDATED_EVENT, sync);
  }, []);

  // PDF engine initializes lazily on first PDF open to avoid a 4.6 MB WASM burst at startup.

  useEffect(() => {
    return () => {
      if (pdfPreviewModal?.src && pdfPreviewModal.src.startsWith("blob:")) {
        URL.revokeObjectURL(pdfPreviewModal.src);
      }
    };
  }, [pdfPreviewModal]);

  const handleOpenPdfAttachment = useCallback((file: AttachedFile) => {
    const rawDataUrl =
      file.dataUrl ||
      (file.base64
        ? `data:${file.mimeType || "application/pdf"};base64,${file.base64}`
        : "");
    if (!rawDataUrl) return;
    const blobUrl = dataUrlToBlobUrl(rawDataUrl);
    if (!blobUrl) return;
    setPdfPreviewModal({
      name: file.name,
      src: blobUrl,
      dataUrl: rawDataUrl,
      base64: file.base64,
    });
  }, []);

  const handlePrepareFlashcardsFromPdf = useCallback(
    (payload: PdfFlashcardTriggerPayload) => {
      setPdfPreviewModal(null);
      setFlashcardsAiOpen(false);
      setQuizAiOpen(false);
      setFicheAiOpen(false);
      setActivePage("chat");
      setActiveSuggestionId("flashcards");

      const base64Clean =
        payload.base64 ||
        (payload.dataUrl && payload.dataUrl.includes(",")
          ? payload.dataUrl.split(",")[1]
          : undefined);

      if (base64Clean) {
        const resolvedDataUrl =
          payload.dataUrl ||
          `data:${payload.mimeType || "application/pdf"};base64,${base64Clean}`;
        setAttachments((prev) => {
          const alreadyExists = prev.some(
            (a) => a.name === payload.fileName && a.base64 === base64Clean
          );
          if (alreadyExists) return prev;
          return [
            ...prev,
            {
              id: `pdf-fc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name: payload.fileName || "document.pdf",
              mimeType: payload.mimeType || "application/pdf",
              dataUrl: resolvedDataUrl,
              base64: base64Clean,
            },
          ];
        });
      }

      const contextParts = [
        `Génère des flashcards complètes (Recto / Verso) à partir du document PDF « ${payload.fileName} »`,
        payload.subjectName ? `Matière : ${payload.subjectName}` : "",
        payload.chapterLabel ? `Chapitre : ${payload.chapterLabel}` : "",
      ].filter(Boolean);

      const preparedPrompt = [
        contextParts.join(" · ") + ".",
        "Inclus les définitions exactes, notions clés, formules essentielles et pièges fréquents.",
        !base64Clean && payload.summaryText
          ? `\nContenu de référence :\n${payload.summaryText.slice(0, 1800)}`
          : "",
      ]
        .filter(Boolean)
        .join("\n");

      setInput(preparedPrompt);
      window.requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (el) {
          el.focus();
          el.setSelectionRange(preparedPrompt.length, preparedPrompt.length);
        }
      });
    },
    []
  );

  const openAiFlashcardsConfigurator = useCallback(
    (preset?: FlashcardsAiPreset) => {
      setActivePage("chat");
      setQuizAiOpen(false);
      setFicheAiOpen(false);
      setFlashcardsAiPreset(preset ?? null);
      setFlashcardsAiOpen(true);
      setActiveSuggestionId("flashcards");
    },
    []
  );

  const openAiQuizConfigurator = useCallback((preset?: QuizAiPreset) => {
    setActivePage("chat");
    setFlashcardsAiOpen(false);
    setFicheAiOpen(false);
    setQuizAiPreset(preset ?? null);
    setQuizAiOpen(true);
    setActiveSuggestionId("quiz");
  }, []);

  const openAiFicheConfigurator = useCallback((preset?: FicheAiPreset) => {
    setActivePage("chat");
    setFlashcardsAiOpen(false);
    setQuizAiOpen(false);
    setFicheAiPreset(preset ?? null);
    setFicheAiOpen(true);
    setActiveSuggestionId("creer-fiche");
  }, []);

  function handleInsertMathLatex(latexVal: string, displayModeVal: boolean) {
    const snippet = displayModeVal
      ? `\n$$\n${latexVal}\n$$\n`
      : `$${latexVal}$`;
    const activeEl = isComposerExpanded
      ? expandedTextareaRef.current
      : textareaRef.current;

    if (activeEl) {
      const start = activeEl.selectionStart ?? input.length;
      const end = activeEl.selectionEnd ?? start;
      const needsLeadingSpace =
        !displayModeVal && start > 0 && !/\s$/.test(input.slice(0, start));
      const needsTrailingSpace =
        !displayModeVal &&
        end < input.length &&
        !/^\s/.test(input.slice(end));
      const inserted = `${needsLeadingSpace ? " " : ""}${snippet}${
        needsTrailingSpace ? " " : ""
      }`;
      const next = `${input.slice(0, start)}${inserted}${input.slice(end)}`;
      setInput(next);
      window.requestAnimationFrame(() => {
        activeEl.focus();
        const caret = start + inserted.length;
        activeEl.setSelectionRange(caret, caret);
      });
    } else {
      setInput((prev) =>
        prev ? `${prev}${displayModeVal ? "" : " "}${snippet}` : snippet.trim()
      );
    }
  }

  function handleSelectSuggestion(item: ChatSuggestionItem) {
    if (item.id === "flashcards") {
      setAutoTaskError(null);
      setQuizAiOpen(false);
      setFicheAiOpen(false);
      setSummaryAiOpen(false);
      setTaskWizardOpen(false);
      setSlotWizardOpen(false);
      setTimerWizardOpen(false);
      setFlashcardsAiOpen((prev) => {
        const next = !prev;
        setActiveSuggestionId(next ? "flashcards" : null);
        if (!next) setFlashcardsAiPreset(null);
        return next;
      });
      return;
    }

    if (item.id === "quiz") {
      setAutoTaskError(null);
      setFlashcardsAiOpen(false);
      setFicheAiOpen(false);
      setSummaryAiOpen(false);
      setTaskWizardOpen(false);
      setSlotWizardOpen(false);
      setTimerWizardOpen(false);
      setQuizAiOpen((prev) => {
        const next = !prev;
        setActiveSuggestionId(next ? "quiz" : null);
        if (!next) setQuizAiPreset(null);
        return next;
      });
      return;
    }

    if (item.id === "creer-fiche") {
      setAutoTaskError(null);
      setFlashcardsAiOpen(false);
      setQuizAiOpen(false);
      setSummaryAiOpen(false);
      setTaskWizardOpen(false);
      setSlotWizardOpen(false);
      setTimerWizardOpen(false);
      setFicheAiOpen((prev) => {
        const next = !prev;
        setActiveSuggestionId(next ? "creer-fiche" : null);
        if (!next) setFicheAiPreset(null);
        return next;
      });
      return;
    }

    if (item.id === "fiche") {
      setAutoTaskError(null);
      setFlashcardsAiOpen(false);
      setQuizAiOpen(false);
      setFicheAiOpen(false);
      setTaskWizardOpen(false);
      setSlotWizardOpen(false);
      setTimerWizardOpen(false);
      setSummaryAiOpen((prev) => {
        const next = !prev;
        setActiveSuggestionId(next ? "fiche" : null);
        return next;
      });
      return;
    }

    if (item.id === "preparer-tache") {
      setFlashcardsAiOpen(false);
      setQuizAiOpen(false);
      setFicheAiOpen(false);
      setSummaryAiOpen(false);
      setSlotWizardOpen(false);
      setTimerWizardOpen(false);
      setAutoTaskError(null);
      setTaskWizardOpen((prev) => {
        const next = !prev;
        setActiveSuggestionId(next ? "preparer-tache" : null);
        return next;
      });
      return;
    }

    if (item.id === "planifier-seance") {
      setFlashcardsAiOpen(false);
      setQuizAiOpen(false);
      setFicheAiOpen(false);
      setSummaryAiOpen(false);
      setTaskWizardOpen(false);
      setTimerWizardOpen(false);
      setAutoTaskError(null);
      setSlotWizardOpen((prev) => {
        const next = !prev;
        setActiveSuggestionId(next ? "planifier-seance" : null);
        return next;
      });
      return;
    }

    if (item.id === "lancer-timer") {
      setFlashcardsAiOpen(false);
      setQuizAiOpen(false);
      setFicheAiOpen(false);
      setSummaryAiOpen(false);
      setTaskWizardOpen(false);
      setSlotWizardOpen(false);
      setAutoTaskError(null);
      setTimerWizardOpen((prev) => {
        const next = !prev;
        setActiveSuggestionId(next ? "lancer-timer" : null);
        return next;
      });
      return;
    }

    if (
      activeSuggestionId === item.id &&
      (input === item.promptPrefix || input === item.attachmentFallbackPrompt)
    ) {
      setActiveSuggestionId(null);
      setInput("");
      textareaRef.current?.focus();
      return;
    }

    setActiveSuggestionId(item.id);
    const matchedExisting = CHAT_SUGGESTIONS.find(
      (s) => s.promptPrefix && input.startsWith(s.promptPrefix)
    );

    let nextInput = item.promptPrefix;
    if (matchedExisting) {
      const remainder = input.slice(matchedExisting.promptPrefix.length);
      nextInput = `${item.promptPrefix}${remainder}`;
    } else if (!input.trim() && attachments.length > 0) {
      nextInput = item.attachmentFallbackPrompt;
    } else if (input.trim()) {
      nextInput = `${item.promptPrefix}${input.trimStart()}`;
    }

    setInput(nextInput);
    window.requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(nextInput.length, nextInput.length);
      }
    });
  }

  async function handleAutoCreateTasks(e?: React.FormEvent) {
    e?.preventDefault();
    if (!activeSession || autoTaskLoading) return;
    const instruction = autoTaskDraft.trim() || input.trim();
    const recentMsgs = activeSession.messages
      .slice(-4)
      .filter((m) => m.text.trim().length > 0)
      .map((m) => `${m.role === "user" ? "Élève" : "Assistant"}: ${m.text.slice(0, 320)}`)
      .join("\n");

    if (!instruction && !recentMsgs) {
      setAutoTaskError("Indiquez ce qu'il faut planifier ou réviser.");
      return;
    }

    setAutoTaskLoading(true);
    setAutoTaskError(null);

    try {
      const subjects = loadSubjects().map((s) => s.name);
      const response = await apiFetch("/api/tasks/auto", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instruction,
          recentContext: recentMsgs,
          subjects,
        }),
      });
      const data = (await response.json()) as {
        tasks?: Array<{
          title: string;
          subject: string;
          description?: string;
          priority?: string;
          dueDate?: string;
          subtasks?: string[];
        }>;
        error?: string;
      };

      if (!response.ok || !Array.isArray(data.tasks) || data.tasks.length === 0) {
        throw new Error(
          data.error || "Aucune tâche n'a pu être créée automatiquement."
        );
      }

      const now = Date.now();
      const createdCards: KanbanCard[] = data.tasks.map((t, idx) => {
        const cleanPriority =
          t.priority === "high" || t.priority === "low" || t.priority === "medium"
            ? t.priority
            : "medium";
        return {
          id: `auto-task-${now}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
          title: t.title,
          description: t.description,
          columnId: "backlog",
          priority: cleanPriority,
          tag: t.subject,
          dueDate: t.dueDate,
          subtasks: Array.isArray(t.subtasks)
            ? t.subtasks
                .filter((st) => typeof st === "string" && st.trim().length > 0)
                .map((st, sIdx) => ({
                  id: `sub-${now}-${idx}-${sIdx}`,
                  title: st.trim(),
                  done: false,
                }))
            : undefined,
        };
      });

      setKanbanCards((prev) => [...createdCards, ...prev]);
      setXp((prev) => prev + 15);

      const actionTasks = createdCards.map((c) => ({
        title: c.title,
        subject: c.tag || "Révisions",
        description: c.description,
        priority: c.priority,
        columnId: "backlog" as const,
        dueDate: c.dueDate,
      }));

      const summaryList = createdCards
        .map(
          (c) =>
            `- **${c.title}**${c.tag ? ` (${c.tag})` : ""}${
              c.dueDate ? ` · échéance ${c.dueDate}` : ""
            }`
        )
        .join("\n");

      const confirmMsg: ChatMessage = {
        id: `auto-msg-${now}`,
        role: "assistant",
        text: `${createdCards.length} tâche${
          createdCards.length > 1 ? "s ont été créées" : " a été créée"
        } automatiquement dans votre tableau :\n${summaryList}`,
        statusState: "done",
        actions: [{ kind: "create_tasks", tasks: actionTasks }],
        createdAt: now,
      };

      updateSession(activeSession.id, (s) => ({
        ...s,
        messages: [...s.messages, confirmMsg],
        updatedAt: now,
      }));

      setAutoTaskDraft("");
      setActiveSuggestionId(null);
    } catch (err) {
      setAutoTaskError(
        err instanceof Error
          ? err.message
          : "Impossible de créer la tâche automatiquement."
      );
    } finally {
      setAutoTaskLoading(false);
    }
  }

  function handleGenerateAiFlashcardsFromConfig(cfg: FlashcardsAiConfigPayload) {
    setFlashcardsAiOpen(false);
    setFlashcardsAiPreset(null);
    setActiveSuggestionId(null);
    pendingFlashcardsSourceRef.current = cfg.sourceLesson;
    pendingFlashcardsAnnotateRef.current = cfg.annotationConfig.enabled;

    const stylesLabel = cfg.selectedStyles
      .map((s) => FLASHCARD_QA_STYLE_LABELS[s])
      .join(", ");

    const promptLines = [
      `Génère exactement ${cfg.count} flashcards classiques Question / Réponse (Recto / Verso) via l'outil create_flashcards pour la matière "${cfg.subject}"${
        cfg.chapter ? `, chapitre "${cfg.chapter}"` : ""
      }.`,
      `Niveau de difficulté demandé : ${cfg.difficulty}.`,
      `Angles pédagogiques prioritaires : ${stylesLabel}.`,
      cfg.courseContext
        ? `\nContenu des cours enregistrés de l'élève :\n${cfg.courseContext}`
        : "",
      cfg.topicNote
        ? `\nPrécision / extrait supplémentaire de l'élève : ${cfg.topicNote}`
        : "",
      `\nRenseigne le titre, une description courte, le niveau "${cfg.difficulty}", et pour chaque carte uniquement "front" (question/notion claire) et "back" (réponse structurée).`,
      buildAnnotationPromptInstructions(cfg.annotationConfig),
    ]
      .filter(Boolean)
      .join("\n");

    void submitChat(promptLines, [...attachments], {
      initialStatus: "generating_cards",
      initialDetail: cfg.subject,
      revealKind: "flashcards",
      markerSettingsOverride: buildEffectiveMarkerSettings(
        cfg.annotationConfig,
        markerSettings
      ),
    });
  }

  function handleGenerateAiSummaryFromConfig(cfg: SummaryAiConfigPayload) {
    if (!activeSession || isSending) return;
    setSummaryAiOpen(false);
    setActiveSuggestionId(null);

    const hasAttachments = attachments.length > 0;
    const promptLines = [
      hasAttachments
        ? `Analyse intégralement le(s) document(s) ci-joint(s) et fais-en un résumé ${cfg.formatMode.toLowerCase()} en français (${cfg.subject}${
            cfg.chapter ? ` · ${cfg.chapter}` : ""
          }), puis enregistre-le avec save_document_summary.`
        : `Fais un résumé ${cfg.formatMode.toLowerCase()} complet et structuré en français pour "${cfg.subject}"${
            cfg.chapter ? ` (${cfg.chapter})` : ""
          } (idée générale, définitions, points clés, formules essentielles et pièges à éviter), puis enregistre-le avec save_document_summary.`,
      cfg.courseContext
        ? `\nContenu des cours sélectionnés :\n${cfg.courseContext}`
        : "",
      cfg.topicNote ? `\nConsignes / texte à résumer : ${cfg.topicNote}` : "",
      `\n${buildAnnotationPromptInstructions(cfg.annotationConfig)}`,
    ]
      .filter(Boolean)
      .join("\n");

    void submitChat(promptLines, [...attachments], {
      initialStatus: hasAttachments ? "analyzing" : "writing",
      initialDetail: `Résumé · ${cfg.subject}`,
      markerSettingsOverride: buildEffectiveMarkerSettings(
        cfg.annotationConfig,
        markerSettings
      ),
    });
  }

  function scheduleDelayedReveal(
    targetSessionId: string,
    assistantMsgId: string,
    finalPatch: Partial<ChatMessage>,
    delayMs = 2000
  ) {
    const prevTimer = revealHoldTimersRef.current.get(assistantMsgId);
    if (prevTimer) window.clearTimeout(prevTimer);

    updateSession(targetSessionId, (s) => ({
      ...s,
      updatedAt: Date.now(),
      messages: s.messages.map((m) =>
        m.id === assistantMsgId ? { ...m, revealHolding: true } : m
      ),
    }));

    const timerId = window.setTimeout(() => {
      revealHoldTimersRef.current.delete(assistantMsgId);
      updateSession(targetSessionId, (s) => ({
        ...s,
        updatedAt: Date.now(),
        messages: s.messages.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                ...finalPatch,
                revealKind: undefined,
                revealHolding: false,
              }
            : m
        ),
      }));
    }, delayMs);

    revealHoldTimersRef.current.set(assistantMsgId, timerId);
  }

  async function handleGenerateAiQuizFromConfig(cfg: QuizAiConfigPayload) {
    if (!activeSession || isSending) return;
    setQuizAiOpen(false);
    setQuizAiPreset(null);
    setActiveSuggestionId(null);

    const now = Date.now();
    const targetSessionId = activeSession.id;
    const formatsSummary = cfg.selectedTypes
      .map((t) => LEARNING_EXERCISE_LABELS[t])
      .join(", ");
    const userPrompt = [
      `Créer un quiz (${cfg.count} questions, ${cfg.difficulty}) — ${cfg.subject}${
        cfg.chapter ? ` · ${cfg.chapter}` : ""
      }`,
      `Formats : ${formatsSummary}`,
      cfg.topicNote ? `Consignes : ${cfg.topicNote}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    const userMsgId = `u-quiz-${now}`;
    const assistantMsgId = `a-quiz-${now + 1}`;
    const sourceText = [cfg.courseContext, cfg.topicNote, cfg.chapter]
      .filter(Boolean)
      .join("\n\n");

    updateSession(targetSessionId, (s) => ({
      ...s,
      updatedAt: now,
      messages: [
        ...s.messages,
        { id: userMsgId, role: "user", text: userPrompt, createdAt: now },
        {
          id: assistantMsgId,
          role: "assistant",
          text: "",
          statusState: "writing",
          statusDetail: `Quizz · ${cfg.subject}`,
          revealKind: "quiz",
          createdAt: now + 1,
        },
      ],
    }));

    setIsSending(true);
    try {
      const res = await apiFetch("/api/learning/quiz/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: cfg.subject,
          chapter: cfg.chapter ?? "",
          difficulty: cfg.difficulty,
          count: cfg.count,
          sourceText: sourceText || cfg.subject,
          selectedTypes: cfg.selectedTypes,
          mixMode: cfg.mixMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Impossible de générer le quiz.");
      }

      const rawQs = Array.isArray(data.questions) ? data.questions : [];
      const parsedQuestions: QuizQuestionItem[] = rawQs.map(
        (item: Record<string, unknown>, idx: number) => {
          const normType = normalizeExerciseType(
            typeof item.type === "string" ? item.type : undefined
          );
          return {
            id: `q-ai-${now}-${idx}`,
            type: normType,
            prompt: String(item.prompt || `Question ${idx + 1}`),
            options:
              normType === "true_false"
                ? ["Vrai", "Faux"]
                : Array.isArray(item.options)
                  ? item.options.map(String)
                  : undefined,
            correctIndex:
              typeof item.correctIndex === "number"
                ? item.correctIndex
                : undefined,
            isTrue: typeof item.isTrue === "boolean" ? item.isTrue : undefined,
            orderItems: Array.isArray(item.orderItems)
              ? item.orderItems.map(String)
              : undefined,
            pairs: Array.isArray(item.pairs)
              ? (item.pairs as Array<{ left?: unknown; right?: unknown }>).map(
                  (p) => ({
                    left: String(p.left ?? ""),
                    right: String(p.right ?? ""),
                  })
                )
              : undefined,
            codeOrFormula:
              typeof item.codeOrFormula === "string"
                ? item.codeOrFormula
                : undefined,
            codeLanguage:
              typeof item.codeLanguage === "string"
                ? item.codeLanguage
                : undefined,
            hint: typeof item.hint === "string" ? item.hint : undefined,
            trap: typeof item.trap === "string" ? item.trap : undefined,
            errorCategory:
              typeof item.errorCategory === "string"
                ? item.errorCategory
                : undefined,
            methodNote:
              typeof item.methodNote === "string"
                ? item.methodNote
                : undefined,
            correctAnswer: String(item.correctAnswer || ""),
            explanation: String(item.explanation || ""),
          };
        }
      );

      if (parsedQuestions.length === 0) {
        throw new Error("Aucune question générée pour ce quiz.");
      }

      const newQuiz: QuizDeck = {
        id: `quiz-ai-${now}`,
        title: String(data.title || cfg.chapter || `Quizz ${cfg.subject}`),
        subject: String(data.subject || cfg.subject),
        chapter: cfg.chapter || (data.chapter ? String(data.chapter) : undefined),
        difficulty: cfg.difficulty,
        durationMinutes: estimateQuizDurationMinutes(
          parsedQuestions,
          cfg.difficulty
        ),
        questions: parsedQuestions,
        attemptsCount: 0,
        createdAt: now,
        updatedAt: now,
        isAiGenerated: true,
      };

      const existing = loadQuizzes();
      saveQuizzes([newQuiz, ...existing]);
      setXp((prev) => prev + 25);

      const elapsed = (Date.now() - now) / 1000;
      scheduleDelayedReveal(
        targetSessionId,
        assistantMsgId,
        {
          text: `Le quiz **${newQuiz.title}** (${parsedQuestions.length} questions · ~${newQuiz.durationMinutes} min) a été créé et enregistré dans votre **Espace d'apprentissage → Quizz**.`,
          statusState: "done",
          statusDetail: undefined,
          elapsed,
          actions: [
            {
              kind: "create_quiz",
              quizId: newQuiz.id,
              title: newQuiz.title,
              subject: newQuiz.subject,
              chapter: newQuiz.chapter,
              difficulty: newQuiz.difficulty,
              durationMinutes: newQuiz.durationMinutes,
              questionsCount: parsedQuestions.length,
              questions: parsedQuestions as unknown as Array<
                Record<string, unknown>
              >,
            },
          ],
        },
        2000
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Impossible de générer le quiz.";
      const prevTimer = revealHoldTimersRef.current.get(assistantMsgId);
      if (prevTimer) {
        window.clearTimeout(prevTimer);
        revealHoldTimersRef.current.delete(assistantMsgId);
      }
      updateSession(targetSessionId, (s) => ({
        ...s,
        messages: s.messages.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                text: message,
                error: true,
                statusState: "error",
                statusDetail: undefined,
                revealKind: undefined,
                revealHolding: false,
              }
            : m
        ),
      }));
    } finally {
      setIsSending(false);
    }
  }

  async function handleGenerateAiFicheFromConfig(cfg: FicheAiConfigPayload) {
    if (!activeSession || isSending) return;
    setFicheAiOpen(false);
    setFicheAiPreset(null);
    setActiveSuggestionId(null);

    const now = Date.now();
    const targetSessionId = activeSession.id;
    const sectionsLabel = cfg.sectionsToInclude
      .map((s) => FICHE_SECTION_LABELS[s])
      .join(", ");
    const userPrompt = [
      `Créer une fiche de révision (${cfg.density} · ${cfg.level}) — ${cfg.subject}${
        cfg.chapter ? ` · ${cfg.chapter}` : ""
      }`,
      `Blocs : ${sectionsLabel}`,
      cfg.topicNote ? `Consignes : ${cfg.topicNote}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    const userMsgId = `u-fiche-${now}`;
    const assistantMsgId = `a-fiche-${now + 1}`;
    const sourceText = [cfg.courseContext, cfg.topicNote, cfg.chapter]
      .filter(Boolean)
      .join("\n\n");

    updateSession(targetSessionId, (s) => ({
      ...s,
      updatedAt: now,
      messages: [
        ...s.messages,
        { id: userMsgId, role: "user", text: userPrompt, createdAt: now },
        {
          id: assistantMsgId,
          role: "assistant",
          text: "",
          statusState: "writing",
          statusDetail: `Fiche · ${cfg.subject}`,
          revealKind: "fiche",
          createdAt: now + 1,
        },
      ],
    }));

    setIsSending(true);
    try {
      const effectiveMarkers = buildEffectiveMarkerSettings(
        cfg.annotationConfig,
        markerSettings
      );
      const res = await apiFetch("/api/learning/fiche/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: cfg.subject,
          chapter: cfg.chapter ?? "",
          level: cfg.level,
          density: cfg.density,
          sectionsToInclude: cfg.sectionsToInclude.map(
            (s) => FICHE_SECTION_LABELS[s]
          ),
          sourceText: [
            sourceText || cfg.subject,
            buildAnnotationPromptInstructions(cfg.annotationConfig),
          ]
            .filter(Boolean)
            .join("\n\n"),
          markerSettings: effectiveMarkers,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Impossible de créer la fiche.");
      }

      const rawSheet: RevisionSheet = {
        id: `sheet-ai-${now}`,
        title: String(data.title || cfg.chapter || `Fiche ${cfg.subject}`),
        subject: String(data.subject || cfg.subject),
        chapter: cfg.chapter || (data.chapter ? String(data.chapter) : undefined),
        level: String(data.level || cfg.level),
        summary: String(data.summary || "Fiche de révision synthétique."),
        keyFormulas: Array.isArray(data.keyFormulas)
          ? data.keyFormulas.map(String)
          : [],
        sections: Array.isArray(data.sections)
          ? data.sections.map(
              (sec: { heading?: string; content?: string }, idx: number) => ({
                id: `sec-${now}-${idx}`,
                heading: String(sec.heading || `Partie ${idx + 1}`),
                content: String(sec.content || ""),
              })
            )
          : [],
        traps: Array.isArray(data.traps) ? data.traps.map(String) : [],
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
              .filter(
                (
                  rc: unknown
                ): rc is { question?: unknown; cue?: unknown; answer?: unknown } =>
                  Boolean(rc && typeof rc === "object")
              )
              .map(
                (rc: { question?: unknown; cue?: unknown; answer?: unknown }) => ({
                  question: String(rc.question || rc.cue || "").trim(),
                  answer: String(rc.answer || "").trim(),
                })
              )
              .filter(
                (rc: { question: string; answer: string }) =>
                  rc.question && rc.answer
              )
          : undefined,
        createdAt: now,
        updatedAt: now,
        isAiGenerated: true,
      };
      const newSheet = autoAnnotateRevisionSheet(
        rawSheet,
        cfg.annotationConfig.enabled
      );

      const existing = loadRevisionSheets();
      saveRevisionSheets([newSheet, ...existing]);
      setXp((prev) => prev + 25);

      const elapsed = (Date.now() - now) / 1000;
      scheduleDelayedReveal(
        targetSessionId,
        assistantMsgId,
        {
          text: `La fiche **${newSheet.title}** (${newSheet.sections.length} section${
            newSheet.sections.length > 1 ? "s" : ""
          }) a été générée et enregistrée dans votre **Espace d'apprentissage → Fiche**.`,
          statusState: "done",
          statusDetail: undefined,
          elapsed,
          actions: [
            {
              kind: "create_fiche",
              sheetId: newSheet.id,
              title: newSheet.title,
              subject: newSheet.subject,
              chapter: newSheet.chapter,
            },
          ],
        },
        2000
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Impossible de créer la fiche.";
      const prevTimer = revealHoldTimersRef.current.get(assistantMsgId);
      if (prevTimer) {
        window.clearTimeout(prevTimer);
        revealHoldTimersRef.current.delete(assistantMsgId);
      }
      updateSession(targetSessionId, (s) => ({
        ...s,
        messages: s.messages.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                text: message,
                error: true,
                statusState: "error",
                statusDetail: undefined,
                revealKind: undefined,
                revealHolding: false,
              }
            : m
        ),
      }));
    } finally {
      setIsSending(false);
    }
  }

  function handleValidateAndSaveChatDeck(deckToSave: FlashcardDeck) {
    if (!previewFlashcardTarget) return;
    const { messageId, actionIdx } = previewFlashcardTarget;

    const baseDeck = normalizeFlashcardDeck({
      ...deckToSave,
      id: deckToSave.id.startsWith("preview-")
        ? `deck-fsrs-${Date.now()}`
        : deckToSave.id,
      algorithm: "fsrs",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    const normalized = autoAnnotateFlashcardDeck(
      baseDeck,
      pendingFlashcardsAnnotateRef.current && markerSettings.enabled
    );

    const existing = loadFlashcardDecks();
    saveFlashcardDecks([normalized, ...existing]);
    setXp((prev) => prev + 15);

    if (activeSession) {
      updateSession(activeSession.id, (s) => ({
        ...s,
        messages: s.messages.map((m) =>
          m.id === messageId && Array.isArray(m.actions)
            ? {
                ...m,
                actions: m.actions.map((act, idx) =>
                  idx === actionIdx && act.kind === "create_flashcards"
                    ? { ...act, savedDeckId: normalized.id }
                    : act
                ),
              }
            : m
        ),
      }));
    }

    setPreviewFlashcardTarget({
      messageId,
      actionIdx,
      deck: normalized,
      isSaved: true,
    });
  }

  function applyWorkspaceAction(
    action: WorkspaceAction,
    turnTracker?: { createdTaskIds: string[]; firstDueDate?: string }
  ) {
    if (action.kind === "create_tasks") {
      const created: KanbanCard[] = action.tasks.map((t, idx) => {
        const id = `ai-task-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`;
        return {
          id,
          title: t.title,
          description: t.description,
          columnId: t.columnId ?? "backlog",
          priority: t.priority ?? "medium",
          tag: t.subject,
          dueDate: t.dueDate ?? turnTracker?.firstDueDate,
          assignedTimerMinutes: t.assignedTimerMinutes,
        };
      });
      if (turnTracker) {
        turnTracker.createdTaskIds.push(...created.map((c) => c.id));
      }
      setKanbanCards((prev) => [...created, ...prev]);
      setXp((prev) => prev + 10);
      return;
    }

    if (action.kind === "schedule_slots") {
      const firstSlot = action.slots[0];
      const scheduledDue = firstSlot
        ? `${firstSlot.date}T${firstSlot.time}`
        : undefined;
      if (turnTracker && scheduledDue && !turnTracker.firstDueDate) {
        turnTracker.firstDueDate = scheduledDue;
      }
      if (turnTracker && scheduledDue && turnTracker.createdTaskIds.length > 0) {
        const idsToLink = new Set(turnTracker.createdTaskIds);
        setKanbanCards((prev) =>
          prev.map((card) =>
            idsToLink.has(card.id) && !card.dueDate
              ? { ...card, dueDate: scheduledDue }
              : card
          )
        );
      }

      setCalendarData((prev) => {
        let next = [...prev];
        action.slots.forEach((slot, idx) => {
          const parsedDay = parse(slot.date, "yyyy-MM-dd", new Date());
          const targetDay = Number.isNaN(parsedDay.getTime())
            ? new Date()
            : parsedDay;
          const slotLabel =
            slot.durationMinutes &&
            !slot.name.includes(`${slot.durationMinutes} min`)
              ? `${slot.name} (${slot.durationMinutes} min)`
              : slot.name;
          const newEvt: CalendarEvent = {
            id: Date.now() + idx,
            name: slotLabel,
            time: slot.time,
            endTime: slot.endTime,
            datetime: format(targetDay, "yyyy-MM-dd"),
            color: slot.color,
            category: slot.category ?? "Révision",
            tags: slot.tags,
            description: slot.description,
          };
          const existingIdx = next.findIndex((entry) =>
            isSameDay(entry.day, targetDay)
          );
          if (existingIdx >= 0) {
            next[existingIdx] = {
              ...next[existingIdx],
              events: [...next[existingIdx].events, newEvt],
            };
          } else {
            next.push({ day: targetDay, events: [newEvt] });
          }
        });
        return next;
      });
      setXp((prev) => prev + 10);
      return;
    }

    if (action.kind === "create_fiche") {
      const now = Date.now();
      const existing = loadRevisionSheets();
      if (!existing.some((s) => s.id === action.sheetId)) {
        const newSheet: RevisionSheet = {
          id: action.sheetId,
          title: action.title,
          subject: action.subject,
          chapter: action.chapter,
          level: action.level,
          summary:
            action.summary ||
            `Fiche de révision structurée sur ${action.title} (${action.subject}).`,
          keyFormulas: Array.isArray(action.keyFormulas)
            ? action.keyFormulas
            : [],
          sections:
            Array.isArray(action.sections) && action.sections.length > 0
              ? action.sections
              : [
                  {
                    id: `sec-${now}-0`,
                    heading: "L'essentiel",
                    content:
                      action.summary ||
                      `Synthèse sur ${action.title} (${action.subject}).`,
                  },
                ],
          traps: Array.isArray(action.traps) ? action.traps : [],
          createdAt: now,
          updatedAt: now,
          isAiGenerated: action.isAiGenerated ?? true,
        };
        saveRevisionSheets([
          autoAnnotateRevisionSheet(newSheet, markerSettings.enabled),
          ...existing,
        ]);
        setXp((prev) => prev + 25);
      }
      return;
    }

    if (action.kind === "create_quiz") {
      const now = Date.now();
      const rawQs = Array.isArray(action.questions) ? action.questions : [];
      if (rawQs.length > 0) {
        const existing = loadQuizzes();
        if (!existing.some((q) => q.id === action.quizId)) {
          const parsedQuestions: QuizQuestionItem[] = rawQs.map((item, idx) => {
            const normType = normalizeExerciseType(
              typeof item.type === "string" ? item.type : undefined
            );
            return {
              id: `q-ai-${now}-${idx}`,
              type: normType,
              prompt: String(item.prompt || `Question ${idx + 1}`),
              options:
                normType === "true_false"
                  ? ["Vrai", "Faux"]
                  : Array.isArray(item.options)
                    ? item.options.map(String)
                    : undefined,
              correctIndex:
                typeof item.correctIndex === "number"
                  ? item.correctIndex
                  : undefined,
              isTrue: typeof item.isTrue === "boolean" ? item.isTrue : undefined,
              orderItems: Array.isArray(item.orderItems)
                ? item.orderItems.map(String)
                : undefined,
              pairs: Array.isArray(item.pairs)
                ? (item.pairs as Array<{ left?: unknown; right?: unknown }>).map(
                    (p) => ({
                      left: String(p.left ?? ""),
                      right: String(p.right ?? ""),
                    })
                  )
                : undefined,
              codeOrFormula:
                typeof item.codeOrFormula === "string"
                  ? item.codeOrFormula
                  : undefined,
              codeLanguage:
                typeof item.codeLanguage === "string"
                  ? item.codeLanguage
                  : undefined,
              hint: typeof item.hint === "string" ? item.hint : undefined,
              trap: typeof item.trap === "string" ? item.trap : undefined,
              correctAnswer: String(item.correctAnswer || ""),
              explanation: String(item.explanation || ""),
            };
          });
          const diff =
            action.difficulty === "Fondamental" || action.difficulty === "Avancé"
              ? action.difficulty
              : "Intermédiaire";
          const newQuiz: QuizDeck = {
            id: action.quizId,
            title: action.title,
            subject: action.subject,
            chapter: action.chapter,
            difficulty: diff,
            durationMinutes:
              action.durationMinutes ??
              estimateQuizDurationMinutes(parsedQuestions, diff),
            questions: parsedQuestions,
            attemptsCount: 0,
            createdAt: now,
            updatedAt: now,
            isAiGenerated: true,
          };
          saveQuizzes([newQuiz, ...existing]);
          setXp((prev) => prev + 25);
        }
      }
      return;
    }

    if (action.kind === "save_document_summary") {
      const now = Date.now();
      const sheetId = `sheet-sum-${action.summaryId}`;
      const existing = loadRevisionSheets();
      if (!existing.some((s) => s.id === sheetId)) {
        const pointsMd = action.keyPoints.map((p) => `- ${p}`).join("\n");
        const newSheet: RevisionSheet = {
          id: sheetId,
          title: action.title,
          subject: action.subject,
          chapter:
            action.chapter ||
            (action.sourceFileName ? `Document · ${action.sourceFileName}` : undefined),
          summary: action.summary,
          keyFormulas: Array.isArray(action.keyFormulas)
            ? action.keyFormulas
            : [],
          sections: [
            {
              id: `sec-${now}-0`,
              heading: "Synthèse du document",
              content: action.summary,
            },
            ...(pointsMd
              ? [
                  {
                    id: `sec-${now}-1`,
                    heading: "Points clés à retenir",
                    content: pointsMd,
                  },
                ]
              : []),
          ],
          traps: Array.isArray(action.traps) ? action.traps : [],
          createdAt: now,
          updatedAt: now,
          isAiGenerated: true,
        };
        saveRevisionSheets([
          autoAnnotateRevisionSheet(newSheet, markerSettings.enabled),
          ...existing,
        ]);
        setXp((prev) => prev + 20);
      }
      return;
    }

    if (action.kind === "start_timer") {
      // Never auto-start the timer directly when triggered by the AI:
      // assign it to the task created in the same turn (or prepare it cleanly).
      if (turnTracker && turnTracker.createdTaskIds.length > 0) {
        const idsToLink = new Set(turnTracker.createdTaskIds);
        setKanbanCards((prev) =>
          prev.map((card) =>
            idsToLink.has(card.id)
              ? { ...card, assignedTimerMinutes: action.durationMinutes }
              : card
          )
        );
      }
      applyPomodoroWizardConfig({
        task: action.task,
        focusMinutes: action.durationMinutes,
        breakMinutes: action.breakMinutes ?? 5,
        rounds: action.rounds ?? 2,
        soundId: action.soundId ?? 1,
        autoStart: false,
      });
      const req: PomodoroActivationRequest = {
        id: Date.now(),
        task: action.task,
        durationMinutes: action.durationMinutes,
        autoStart: false,
      };
      setPomodoroActivation(req);
      return;
    }
  }

  const handlePomodoroRound = useCallback((round: PomodoroRound) => {
    if (round.mode === "focus" && round.minutes > 0) {
      // XP strictly proportional to actual elapsed focus time (30 XP per 25 min => 1.2 XP/min)
      const earnedXp = Math.max(1, Math.round((round.minutes / 25) * 30));
      setXp((prev) => prev + earnedXp);
    }
  }, []);

  async function submitChat(
    promptText: string,
    currentAttachments: AttachedFile[],
    options?: {
      initialStatus?: AiStatusState;
      initialDetail?: string;
      revealKind?: "flashcards" | "fiche" | "quiz";
      speakReply?: boolean;
      markerSettingsOverride?: MarkerSettingsConfig;
    }
  ) {
    if (!activeSession) return;
    const trimmed = promptText.trim();
    if ((!trimmed && currentAttachments.length === 0) || isSending) return;

    if (
      dynamicModels.initialized &&
      activeChatModelIds.size > 0 &&
      !activeChatModelIds.has(selectedModel)
    ) {
      const now = Date.now();
      const modelLabel = activeModelObj?.name ?? selectedModel;
      const availableLabels = pickerModels
        .filter((m) => !m.inactive)
        .slice(0, 3)
        .map((m) => m.name)
        .join(", ");
      const userMsg: ChatMessage = {
        id: `u-${now}`,
        role: "user",
        text: trimmed,
        attachments: currentAttachments,
        createdAt: now,
      };
      const blockedMsg: ChatMessage = {
        id: `a-${now + 1}`,
        role: "assistant",
        text: `Le modèle « ${modelLabel} » n'est pas actif pour le moment.${availableLabels ? ` Sélectionnez un modèle disponible (${availableLabels}).` : ""}`,
        error: true,
        statusState: "error",
        createdAt: now + 1,
      };
      updateSession(activeSession.id, (s) => ({
        ...s,
        archived: false,
        title:
          s.title === DEFAULT_SESSION_TITLE && s.messages.length === 0
            ? deriveSessionTitle(trimmed, currentAttachments)
            : s.title,
        messages: [...s.messages, userMsg, blockedMsg],
        updatedAt: now,
      }));
      setInput("");
      setAttachments([]);
      setActiveSuggestionId(null);
      setIsComposerExpanded(false);
      return;
    }

    const targetSessionId = activeSession.id;
    const priorHistory = activeSession.messages
      .filter((m) => !m.error && m.text.trim().length > 0)
      .map((m) => ({ role: m.role, text: m.text }));

    const now = Date.now();
    const userMsg: ChatMessage = {
      id: `u-${now}`,
      role: "user",
      text: trimmed,
      attachments: currentAttachments,
      createdAt: now,
    };
    const assistantMsgId = `a-${now + 1}`;
    const initialStatus: AiStatusState =
      options?.initialStatus ??
      (currentAttachments.length > 0 ? "analyzing" : "thinking");
    const initialDetail =
      options?.initialDetail ??
      (currentAttachments.length > 0 ? currentAttachments[0].name : undefined);

    const pendingAssistantMsg: ChatMessage = {
      id: assistantMsgId,
      role: "assistant",
      text: "",
      statusState: initialStatus,
      statusDetail: initialDetail,
      revealKind: options?.revealKind,
      createdAt: now + 1,
    };

    const turnTracker: { createdTaskIds: string[]; firstDueDate?: string } = {
      createdTaskIds: [],
    };
    let activeRevealKind: "flashcards" | "fiche" | "quiz" | undefined =
      options?.revealKind;
    const bufferedActions: WorkspaceAction[] = [];
    let streamedAssistantText = "";
    let startedEarlyVoice = false;
    let speechGuard = speechSessionIdRef.current;
    if (options?.speakReply) {
      assistantStreamDoneRef.current = false;
      assistantFollowUpActiveRef.current = true;
      stopAssistantSpeech();
      speechGuard = speechSessionIdRef.current;
      setOrbReplyPending(true);
    }

    updateSession(targetSessionId, (s) => ({
      ...s,
      archived: false,
      title:
        s.title === DEFAULT_SESSION_TITLE && s.messages.length === 0
          ? deriveSessionTitle(trimmed, currentAttachments)
          : s.title,
      messages: [...s.messages, userMsg, pendingAssistantMsg],
      updatedAt: now,
    }));

    setInput("");
    setAttachments([]);
    setActiveSuggestionId(null);
    setIsComposerExpanded(false);
    setIsSending(true);

    chatAbortControllerRef.current?.abort();
    const abortController = new AbortController();
    chatAbortControllerRef.current = abortController;

    try {
      const response = await apiFetch("/api/chat", {
        method: "POST",
        signal: abortController.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modelId: selectedModel,
          thinkingLevel: selectedThinkingLevel,
          voiceAssistant: Boolean(options?.speakReply),
          prompt: trimmed,
          history: priorHistory,
          workspaceContext: buildClientWorkspaceContext(kanbanCards),
          markerSettings: options?.markerSettingsOverride ?? markerSettings,
          attachments: currentAttachments.map((a) => ({
            name: a.name,
            mimeType: a.mimeType,
            base64: a.base64,
          })),
        }),
      });

      await consumeChatStream(response, (event) => {
        if (event.type === "status") {
          if (event.state === "generating_cards" && !activeRevealKind) {
            activeRevealKind = "flashcards";
          }
          updateSession(targetSessionId, (s) => ({
            ...s,
            messages: s.messages.map((m) =>
              m.id === assistantMsgId
                ? {
                    ...m,
                    statusState: event.state,
                    statusDetail: event.detail,
                    revealKind: activeRevealKind ?? m.revealKind,
                  }
                : m
            ),
          }));
        } else if (event.type === "chunk" && !event.isThought && event.text) {
          streamedAssistantText += event.text;
          if (options?.speakReply) {
            setOrbReplyPending(false);
            // Start progressive streaming TTS on the very first natural sentence/clause
            // BEFORE the entire AI response has finished generating (ultra-low latency).
            if (
              !startedEarlyVoice &&
              !activeRevealKind &&
              !streamedAssistantText.includes("```") &&
              !streamedAssistantText.includes("$$") &&
              streamedAssistantText.length >= 26
            ) {
              const sentenceMatch = /^([^.!?\n]{18,160}[.!?])(?:\s|$)/.exec(
                streamedAssistantText.trimStart()
              );
              const clauseMatch =
                streamedAssistantText.length >= 88
                  ? /^([^,;:\n]{32,120}[,;:])\s/.exec(
                      streamedAssistantText.trimStart()
                    )
                  : null;
              const firstSpoken = (sentenceMatch?.[1] || clauseMatch?.[1] || "").trim();
              if (firstSpoken && !/[*#`|]/.test(firstSpoken)) {
                startedEarlyVoice = true;
                void playFluidHumanVoice(firstSpoken, speechGuard, {
                  isLiveReply: false,
                  skipFollowUp: true,
                });
              }
            }
          }
          if (!activeRevealKind) {
            updateSession(targetSessionId, (s) => ({
              ...s,
              messages: s.messages.map((m) =>
                m.id === assistantMsgId
                  ? { ...m, text: m.text + event.text }
                  : m
              ),
            }));
          }
        } else if (event.type === "action") {
          const enrichedAction: WorkspaceAction =
            event.action.kind === "create_flashcards"
              ? {
                  ...event.action,
                  sourceLesson:
                    event.action.sourceLesson ??
                    pendingFlashcardsSourceRef.current,
                }
              : event.action;
          if (event.action.kind === "create_flashcards") {
            pendingFlashcardsSourceRef.current = undefined;
            activeRevealKind = "flashcards";
          } else if (event.action.kind === "create_fiche") {
            activeRevealKind = "fiche";
          } else if (event.action.kind === "create_quiz") {
            activeRevealKind = "quiz";
          }
          applyWorkspaceAction(enrichedAction, turnTracker);
          bufferedActions.push(enrichedAction);
          if (activeRevealKind) {
            updateSession(targetSessionId, (s) => ({
              ...s,
              messages: s.messages.map((m) =>
                m.id === assistantMsgId
                  ? { ...m, revealKind: activeRevealKind }
                  : m
              ),
            }));
          } else {
            updateSession(targetSessionId, (s) => ({
              ...s,
              messages: s.messages.map((m) =>
                m.id === assistantMsgId
                  ? { ...m, actions: [...(m.actions ?? []), enrichedAction] }
                  : m
              ),
            }));
          }
        } else if (event.type === "done") {
          setXp((prev) => prev + 25);
          if (options?.speakReply) {
            assistantStreamDoneRef.current = true;
            setOrbReplyPending(false);
            const actionLabels = bufferedActions.map((a) => {
              if (a.kind === "create_flashcards") return "flashcards";
              if (a.kind === "create_fiche") return "fiche de révision";
              if (a.kind === "create_quiz") return "quiz";
              if (a.kind === "create_tasks") return "tâches";
              if (a.kind === "schedule_slots") return "séances au planning";
              if (a.kind === "save_document_summary") return "résumé";
              if (a.kind === "start_timer") return "minuteur";
              return "élément";
            });
            if (startedEarlyVoice) {
              // First clause is already playing live via streaming PCM!
              // If the user hasn't interrupted, schedule follow-up cleanly once audio ends.
              if (!speechBusyRef.current) {
                scheduleAssistantFollowUpListen();
              }
            } else if (streamedAssistantText.trim() || actionLabels.length > 0) {
              enqueueSpeechSentences(
                streamedAssistantText || "C'est prêt.",
                true,
                speechGuard,
                {
                  isLiveReply: true,
                  userPrompt: trimmed,
                  recentHistory: priorHistory.slice(-6),
                  actionLabels,
                }
              );
            }
            // If no speech was queued or browser TTS isn't available, open the 15s follow-up window right away
            if (!speechBusyRef.current && speechQueueRef.current.length === 0) {
              scheduleAssistantFollowUpListen();
            }
          }
          if (activeRevealKind) {
            scheduleDelayedReveal(
              targetSessionId,
              assistantMsgId,
              {
                text: streamedAssistantText,
                actions: bufferedActions,
                statusState: "done",
                statusDetail: undefined,
                elapsed: event.elapsed,
              },
              2000
            );
          } else {
            updateSession(targetSessionId, (s) => ({
              ...s,
              updatedAt: Date.now(),
              messages: s.messages.map((m) =>
                m.id === assistantMsgId
                  ? {
                      ...m,
                      statusState: "done",
                      statusDetail: undefined,
                      elapsed: event.elapsed,
                    }
                  : m
              ),
            }));
          }
        } else if (event.type === "error") {
          if (options?.speakReply) {
            assistantStreamDoneRef.current = true;
            setOrbReplyPending(false);
            scheduleAssistantFollowUpListen();
          }
          const prevTimer = revealHoldTimersRef.current.get(assistantMsgId);
          if (prevTimer) {
            window.clearTimeout(prevTimer);
            revealHoldTimersRef.current.delete(assistantMsgId);
          }
          updateSession(targetSessionId, (s) => ({
            ...s,
            updatedAt: Date.now(),
            messages: s.messages.map((m) =>
              m.id === assistantMsgId
                ? {
                    ...m,
                    text: event.error,
                    error: true,
                    statusState: "error",
                    statusDetail: undefined,
                    revealKind: undefined,
                    revealHolding: false,
                    elapsed: event.elapsed,
                  }
                : m
            ),
          }));
        }
      });
    } catch (err) {
      const isAbort =
        (err instanceof DOMException && err.name === "AbortError") ||
        (err instanceof Error && err.name === "AbortError");
      if (options?.speakReply) {
        assistantStreamDoneRef.current = true;
        setOrbReplyPending(false);
        if (isAbort) {
          cancelAssistantFollowUp();
        } else {
          scheduleAssistantFollowUpListen();
        }
      }

      if (isAbort) {
        const prevTimer = revealHoldTimersRef.current.get(assistantMsgId);
        if (prevTimer) {
          window.clearTimeout(prevTimer);
          revealHoldTimersRef.current.delete(assistantMsgId);
        }
        updateSession(targetSessionId, (s) => ({
          ...s,
          updatedAt: Date.now(),
          messages: s.messages.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  text: m.text.trim() ? m.text : "Réponse interrompue.",
                  error: false,
                  statusState: "done",
                  statusDetail: undefined,
                  revealKind: undefined,
                  revealHolding: false,
                }
              : m
          ),
        }));
      } else {
        const message =
          err instanceof Error
            ? err.message
            : "Une erreur est survenue lors de l'envoi.";

        updateSession(targetSessionId, (s) => ({
          ...s,
          updatedAt: Date.now(),
          messages: s.messages.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  text: message,
                  error: true,
                  statusState: "error",
                  statusDetail: undefined,
                }
              : m
          ),
        }));
      }
    } finally {
      if (chatAbortControllerRef.current === abortController) {
        chatAbortControllerRef.current = null;
      }
      setOrbReplyPending(false);
      setIsSending(false);
    }
  }

  function handleStopChat() {
    const controller = chatAbortControllerRef.current;
    if (controller) {
      chatAbortControllerRef.current = null;
      controller.abort();
    }
    stopAssistantSpeech();
    setOrbReplyPending(false);
    setIsSending(false);
  }

  async function handleSubmit(e?: React.FormEvent) {
    e?.preventDefault();
    if (isSending) return;
    await submitChat(input, [...attachments]);
  }

  function handleCameraAttach(file: AttachedFile) {
    setAttachments((prev) => [...prev, file]);
    textareaRef.current?.focus();
  }

  function handleCameraScanAndSend(file: AttachedFile) {
    const matchedSuggestion = CHAT_SUGGESTIONS.find(
      (s) => s.id === activeSuggestionId
    );
    const promptToSend = input.trim()
      ? input
      : matchedSuggestion?.attachmentFallbackPrompt ??
        "Analyse ce document scanné avec précision : extrais les informations clés et réponds ou résous ce qu'il contient.";
    void submitChat(promptToSend, [...attachments, file]);
  }

  function handleSendAnalysisToChat(prompt: string) {
    setActivePage("chat");
    setTimeout(() => {
      void submitChat(prompt, []);
    }, 60);
  }

  const activeSessionRef = useRef(activeSession);
  activeSessionRef.current = activeSession;
  const kanbanCardsRef = useRef(kanbanCards);
  kanbanCardsRef.current = kanbanCards;

  const handleReloadMessage = useCallback(async (assistantMsgId: string) => {
    const currentSession = activeSessionRef.current;
    if (!currentSession) return;
    const msgIdx = currentSession.messages.findIndex(
      (m) => m.id === assistantMsgId
    );
    if (msgIdx === -1) return;

    let userIdx = -1;
    for (let i = msgIdx - 1; i >= 0; i--) {
      if (currentSession.messages[i].role === "user") {
        userIdx = i;
        break;
      }
    }
    if (userIdx === -1) return;

    const userMsg = currentSession.messages[userIdx];
    const targetSessionId = currentSession.id;
    const priorHistory = currentSession.messages
      .slice(0, userIdx)
      .filter((m) => !m.error && m.text.trim().length > 0)
      .map((m) => ({ role: m.role, text: m.text }));

    const turnTracker: { createdTaskIds: string[]; firstDueDate?: string } = {
      createdTaskIds: [],
    };

    updateSession(targetSessionId, (s) => ({
      ...s,
      messages: s.messages.map((m) =>
        m.id === assistantMsgId
          ? {
              ...m,
              text: "",
              error: false,
              statusState: userMsg.attachments?.length ? "analyzing" : "thinking",
              statusDetail: userMsg.attachments?.[0]?.name,
              elapsed: undefined,
              feedback: null,
              reportedReason: undefined,
            }
          : m
      ),
    }));

    const reloadModelId = currentSession.modelId ?? preferredFallbackModelId;
    if (
      dynamicModels.initialized &&
      activeChatModelIds.size > 0 &&
      !activeChatModelIds.has(reloadModelId)
    ) {
      const modelLabel =
        pickerModels.find((m) => m.id === reloadModelId)?.name ?? reloadModelId;
      updateSession(targetSessionId, (s) => ({
        ...s,
        messages: s.messages.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                text: `Le modèle « ${modelLabel} » est actuellement inactif. Sélectionnez un modèle connecté pour relancer cette réponse.`,
                error: true,
                statusState: "error",
                statusDetail: undefined,
              }
            : m
        ),
      }));
      return;
    }

    setIsSending(true);
    chatAbortControllerRef.current?.abort();
    const abortController = new AbortController();
    chatAbortControllerRef.current = abortController;
    try {
      const response = await apiFetch("/api/chat", {
        method: "POST",
        signal: abortController.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modelId: reloadModelId,
          thinkingLevel: currentSession.thinkingLevel ?? "balanced",
          prompt: userMsg.text,
          history: priorHistory,
          workspaceContext: buildClientWorkspaceContext(kanbanCardsRef.current),
          markerSettings,
          attachments: (userMsg.attachments ?? []).map((a) => ({
            name: a.name,
            mimeType: a.mimeType,
            base64: a.base64,
          })),
        }),
      });

      await consumeChatStream(response, (event) => {
        if (event.type === "status") {
          updateSession(targetSessionId, (s) => ({
            ...s,
            messages: s.messages.map((m) =>
              m.id === assistantMsgId
                ? {
                    ...m,
                    statusState: event.state,
                    statusDetail: event.detail,
                  }
                : m
            ),
          }));
        } else if (event.type === "chunk" && !event.isThought && event.text) {
          updateSession(targetSessionId, (s) => ({
            ...s,
            messages: s.messages.map((m) =>
              m.id === assistantMsgId
                ? { ...m, text: m.text + event.text }
                : m
            ),
          }));
        } else if (event.type === "action") {
          applyWorkspaceAction(event.action, turnTracker);
          updateSession(targetSessionId, (s) => ({
            ...s,
            messages: s.messages.map((m) =>
              m.id === assistantMsgId
                ? { ...m, actions: [...(m.actions ?? []), event.action] }
                : m
            ),
          }));
        } else if (event.type === "done") {
          updateSession(targetSessionId, (s) => ({
            ...s,
            updatedAt: Date.now(),
            messages: s.messages.map((m) =>
              m.id === assistantMsgId
                ? {
                    ...m,
                    statusState: "done",
                    statusDetail: undefined,
                    elapsed: event.elapsed,
                  }
                : m
            ),
          }));
        } else if (event.type === "error") {
          updateSession(targetSessionId, (s) => ({
            ...s,
            updatedAt: Date.now(),
            messages: s.messages.map((m) =>
              m.id === assistantMsgId
                ? {
                    ...m,
                    text: event.error,
                    error: true,
                    statusState: "error",
                    statusDetail: undefined,
                    elapsed: event.elapsed,
                  }
                : m
            ),
          }));
        }
      });
    } catch (err) {
      const isAbort =
        (err instanceof DOMException && err.name === "AbortError") ||
        (err instanceof Error && err.name === "AbortError");
      if (isAbort) {
        updateSession(targetSessionId, (s) => ({
          ...s,
          messages: s.messages.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  text: m.text.trim() ? m.text : "Réponse interrompue.",
                  error: false,
                  statusState: "done",
                  statusDetail: undefined,
                }
              : m
          ),
        }));
      } else {
        const message =
          err instanceof Error
            ? err.message
            : "Impossible de régénérer la réponse.";
        updateSession(targetSessionId, (s) => ({
          ...s,
          messages: s.messages.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  text: message,
                  error: true,
                  statusState: "error",
                  statusDetail: undefined,
                }
              : m
          ),
        }));
      }
    } finally {
      if (chatAbortControllerRef.current === abortController) {
        chatAbortControllerRef.current = null;
      }
      setIsSending(false);
    }
  }, []);

  const handleMessageFeedback = useCallback(
    (assistantMsgId: string, feedback: MessageFeedback) => {
      const currentSession = activeSessionRef.current;
      if (!currentSession) return;
      updateSession(currentSession.id, (s) => ({
        ...s,
        messages: s.messages.map((m) =>
          m.id === assistantMsgId ? { ...m, feedback } : m
        ),
      }));
    },
    []
  );

  const handleTogglePinMessage = useCallback((assistantMsgId: string) => {
    const currentSession = activeSessionRef.current;
    if (!currentSession) return;
    updateSession(currentSession.id, (s) => ({
      ...s,
      messages: s.messages.map((m) =>
        m.id === assistantMsgId ? { ...m, pinned: !m.pinned } : m
      ),
    }));
  }, []);

  const handleMessageReport = useCallback(
    (assistantMsgId: string, reason: string) => {
      const currentSession = activeSessionRef.current;
      if (!currentSession) return;
      updateSession(currentSession.id, (s) => ({
        ...s,
        messages: s.messages.map((m) =>
          m.id === assistantMsgId ? { ...m, reportedReason: reason } : m
        ),
      }));
    },
    []
  );

  const handleOpenShareForMessage = useCallback(
    (assistantMsgId: string) => {
      const currentSession = activeSessionRef.current;
      if (!currentSession) return;
      const idx = currentSession.messages.findIndex(
        (m) => m.id === assistantMsgId
      );
      if (idx === -1) return;
      const assistantMsg = currentSession.messages[idx];
      let promptText = "";
      for (let i = idx - 1; i >= 0; i--) {
        if (currentSession.messages[i].role === "user") {
          promptText = currentSession.messages[i].text;
          break;
        }
      }
      const modelObj =
        pickerModels.find((m) => m.id === currentSession.modelId) ?? pickerModels[0];
      setShareModalTarget({
        promptText,
        responseText: assistantMsg.text,
        modelName: modelObj?.name ?? currentSession.modelId,
        elapsed: assistantMsg.elapsed,
        imageDataUrl: assistantMsg.imageDataUrl,
      });
    },
    [pickerModels]
  );

  const handleOpenDownloadForMessage = useCallback(
    (assistantMsgId: string) => {
      const currentSession = activeSessionRef.current;
      if (!currentSession) return;
      const idx = currentSession.messages.findIndex(
        (m) => m.id === assistantMsgId
      );
      if (idx === -1) return;
      const assistantMsg = currentSession.messages[idx];
      let promptTitle = currentSession.title || "Réponse Assistant";
      for (let i = idx - 1; i >= 0; i--) {
        if (currentSession.messages[i].role === "user") {
          const raw = currentSession.messages[i].text.trim();
          if (raw) {
            promptTitle = raw.slice(0, 64);
          }
          break;
        }
      }
      const parsedRows = parseMarkdownTableRows(assistantMsg.text);
      const captureEl =
        typeof document !== "undefined"
          ? document.getElementById(`msg-${assistantMsg.id}`)
          : null;
      const doc: ExportableDocument = {
        title: promptTitle,
        subtitle: `Réponse Chat IA · ${currentSession.title}`,
        category: "Export Chat IA",
        content: assistantMsg.text,
        markdown: assistantMsg.text,
        rows: parsedRows.length > 0 ? parsedRows : undefined,
        imageDataUrl: assistantMsg.imageDataUrl,
        captureElement: captureEl,
      };
      setDownloadModalTarget({
        doc,
        formats: inferSmartFormatsForDocument(doc, "chat-message"),
      });
    },
    []
  );

  const handleOpenFlashcardPreview = useCallback(
    (target: {
      messageId: string;
      actionIdx: number;
      deck: FlashcardDeck;
      isSaved: boolean;
    }) => {
      setPreviewFlashcardTarget(target);
    },
    []
  );

  const handleOpenQuizPreview = useCallback((quiz: QuizDeck) => {
    setPreviewQuizTarget(quiz);
  }, []);

  const handleOpenFichePreview = useCallback((sheet: RevisionSheet) => {
    setPreviewFicheTarget(sheet);
  }, []);

  const handleNavigatePage = useCallback(
    (page: WorkspacePageId, zone?: LearningZoneId) => {
      if (zone) {
        setLearningZoneRequest({ id: Date.now(), zone });
      }
      setActivePage(page);
    },
    []
  );

  function handleOpenSharedPage(shareId: string) {
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("share", shareId);
      window.history.pushState({}, "", url.toString());
    }
    setActiveSharePageId(shareId);
  }

  function handleBackFromSharePage() {
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.delete("share");
      window.history.pushState({}, "", url.toString());
    }
    setActiveSharePageId(null);
  }

  function handleSelectSidebarNav(nav: SidebarNavId) {
    setPomodoroConcentrationOpen(false);
    if (nav === "tableau") {
      setTableauSeed(null);
    }
    setActivePage(nav);
  }

  const handleOpenInTableau = useCallback(
    (assistantMsg: ChatMessage) => {
      const idx = messages.findIndex((m) => m.id === assistantMsg.id);
      let promptTitle = "Explication interactive";
      if (idx > 0) {
        for (let i = idx - 1; i >= 0; i--) {
          if (messages[i].role === "user" && messages[i].text.trim()) {
            promptTitle = messages[i].text.trim();
            break;
          }
        }
      }
      setTableauSeed({
        id: Date.now(),
        prompt: promptTitle,
        responseText: assistantMsg.text,
      });
      setActivePage("tableau");
    },
    [messages]
  );

  const { level, xpIntoLevel, xpForNextLevel, xpProgressPercent } =
    computeLevelMetrics(xp);
  const completedTasksCount = kanbanCards.filter(
    (c) => c.columnId === "done"
  ).length;
  const calendarEventsCount = useMemo(
    () =>
      calendarData.reduce((acc, entry) => acc + entry.events.length, 0),
    [calendarData]
  );
  const themePalette = useMemo(
    () => resolveSidebarTheme(sidebarTheme),
    [sidebarTheme]
  );
  const themeEdgeCss = themePalette.edgeRgb.replace(/ /g, ",");

  const latestAssistantId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === "assistant" && messages[i].text.trim()) {
        return messages[i].id;
      }
    }
    return null;
  }, [messages]);

  const canSend =
    (input.trim().length > 0 || attachments.length > 0) &&
    !isSending &&
    !isRecording &&
    !isTranscribing;

  const composerVoiceMode: ComposerVoiceMode = isRecording
    ? "listening"
    : isTranscribing
      ? "thinking"
      : "idle";

  const showDictationWords =
    isRecording || isTranscribing || dictationSettling;

  const isVoiceOrGlowBurst = modelGlowBurst || composerVoiceMode !== "idle";

  const orbButtonState: OrbState =
    isRecording && voiceCaptureMode === "assistant"
      ? "listening"
      : (isTranscribing && voiceCaptureMode === "assistant") || orbReplyPending
        ? "solving"
        : isAiSpeaking
          ? "composing"
          : "breathing";
  const isOrbButtonActive = orbButtonState !== "breathing";

  if (activeSharePageId) {
    const cached =
      sharedSnapshots.find((item) => item.id === activeSharePageId) ?? null;
    return (
      <SharedResponsePage
        shareId={activeSharePageId}
        initialSnapshot={cached}
        onBackToApp={handleBackFromSharePage}
      />
    );
  }

  const isLight = themeMode === "light";
  const themeActionColors = useMemo(
    () => getThemeActionColors(themePalette, themeMode),
    [themePalette, themeMode]
  );

  useEffect(() => {
    const onOpenInTableau = (ev: Event) => {
      const detail = (ev as CustomEvent<OpenInTableauDetail>).detail;
      if (!detail?.prompt) return;
      setTableauSeed({
        id: Date.now(),
        title: detail.title || detail.topic,
        prompt: detail.prompt,
        responseText: detail.responseText ?? "",
      });
      setActivePage("tableau");
    };
    window.addEventListener(OPEN_IN_TABLEAU_EVENT, onOpenInTableau);
    return () =>
      window.removeEventListener(OPEN_IN_TABLEAU_EVENT, onOpenInTableau);
  }, []);

  return (
    <main className="relative flex h-screen w-full overflow-hidden bg-[var(--background)] text-[var(--foreground)]">
      {/* Left Collapsible Safelight Sidebar */}
      <SafelightSidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        mobileOpen={mobileSidebarOpen}
        onOpenMobile={() => setMobileSidebarOpen(true)}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        activeNav={activePage}
        onSelectNav={handleSelectSidebarNav}
        themePalette={themePalette}
        themeMode={themeMode}
        xp={xp}
        level={level}
        xpIntoLevel={xpIntoLevel}
        xpForNextLevel={xpForNextLevel}
        xpProgressPercent={xpProgressPercent}
        completedTasksCount={completedTasksCount}
        totalTasksCount={kanbanCards.length}
        scheduleCount={calendarEventsCount}
        subjectsCount={subjectsCount}
        flashcardsCount={flashcardsCounts.decks}
        dueFlashcardsCount={flashcardsCounts.due}
        kanbanCards={kanbanCards}
        calendarData={calendarData}
        sanctuaryHidden={false}
      />

      {/* Right Main Workspace */}
      <div className="relative flex h-full min-w-0 flex-1 flex-col items-center">
        {/* Subtle Global Theme Ambient Accent */}
        {activePage === "chat" && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-44 right-12 h-[380px] w-[540px] rounded-full opacity-55 transition-colors duration-500"
            style={{
              background: `radial-gradient(closest-side, rgba(${themeEdgeCss}, 0.075), transparent 72%)`,
            }}
          />
        )}

        {/* Static Top-right Session History Drawer Trigger */}
      {activePage === "chat" && (
        <SessionHistory
          sessions={sessions}
          activeSessionId={activeSession?.id ?? ""}
          modelNames={modelNames}
          themePalette={themePalette}
          pdfDiscussions={pdfDiscussions}
          tocItems={tocItems}
          chatScrollRef={chatScrollRef}
          onSelectSession={handleSelectSession}
          onNewSession={handleNewSession}
          onRenameSession={handleRenameSession}
          onToggleArchive={handleToggleArchive}
          onTogglePin={handleTogglePin}
          onDeleteSession={handleDeleteSession}
          onClearArchived={handleClearArchived}
          onOpenPdfDiscussion={(thread) => setSelectedPdfHistoryThread(thread)}
          onDeletePdfDiscussion={(id) =>
            setPdfDiscussions(deletePdfDiscussion(id))
          }
        />
      )}

      <AnimatePresence mode="wait">
        <motion.div
          key={activePage}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="flex h-full w-full min-w-0 flex-1 flex-col items-center"
        >
      {activePage === "tableau" ? (
        <TableauWorkspace
          seed={tableauSeed}
          modelId={selectedModel}
          thinkingLevel={selectedThinkingLevel}
          themePalette={themePalette}
          themeMode={themeMode}
          onBackToChat={() => setActivePage("chat")}
          onSendToChat={handleSendAnalysisToChat}
        />
      ) : activePage === "subjects" ? (
        <SubjectsManager
          themePalette={themePalette}
          themeMode={themeMode}
          initialTarget={subjectCourseTarget}
          onConsumeInitialTarget={() => setSubjectCourseTarget(null)}
          onReturnFromCourse={
            returnFromCoursePage
              ? () => {
                  const dest = returnFromCoursePage;
                  setReturnFromCoursePage(null);
                  setActivePage(dest);
                }
              : undefined
          }
          onSubjectsCountChange={setSubjectsCount}
          onGenerateFlashcardsFromChapter={openAiFlashcardsConfigurator}
          onPrepareFlashcardsFromPdf={handlePrepareFlashcardsFromPdf}
        />
      ) : activePage === "flashcards" ? (
        <LearningSpace
          themePalette={themePalette}
          themeMode={themeMode}
          requestedZone={learningZoneRequest}
          onRequestAiFlashcards={openAiFlashcardsConfigurator}
          onRequestAiFiche={openAiFicheConfigurator}
          onRequestAiQuiz={openAiQuizConfigurator}
          onOpenSubjectCourse={(target) => {
            setReturnFromCoursePage("flashcards");
            setSubjectCourseTarget({
              id: Date.now(),
              subjectName: target.subjectName,
              chapterTitle: target.chapterTitle,
              courseTitle: target.courseTitle,
              returnToOrigin: "flashcards",
            });
            setActivePage("subjects");
          }}
          onAwardXp={handleAwardXp}
          onDecksCountChange={handleFlashcardsCountsChange}
        />
      ) : activePage === "annals" ? (
        <AnnalsArchive
          themePalette={themePalette}
          themeMode={themeMode}
          onAddCourseToSubjects={(p) => {
            addCourseDocumentToSubject(p.subjectName, {
              name: p.name,
              summary: p.summary,
              fileExtension: "ANNALE",
              chapterTitle: p.chapterTitle,
            });
            setSubjectsCount(loadStoredSubjectsCount());
          }}
          onLaunchPomodoro={(task, minutes) => {
            setPomodoroActivation({
              id: Date.now(),
              task,
              durationMinutes: minutes,
              autoStart: true,
            });
            setActivePage("tasks");
          }}
          onGenerateFlashcards={openAiFlashcardsConfigurator}
          onAwardXp={handleAwardXp}
        />
      ) : activePage === "schedule" ? (
        <CalendarDemo
          calendarData={calendarData}
          onCalendarDataChange={setCalendarData}
          themePalette={themePalette}
          themeMode={themeMode}
        />
      ) : activePage === "tasks" ? (
        <KanbanBoard
          columns={DEFAULT_KANBAN_COLUMNS}
          cards={kanbanCards}
          onCardsChange={setKanbanCards}
          themePalette={themePalette}
          themeMode={themeMode}
          pomodoroActivation={pomodoroActivation}
          onTriggerPomodoro={setPomodoroActivation}
          onPomodoroRound={handlePomodoroRound}
        />
      ) : activePage === "profile" ? (
        <ProfileSettingsPage
          level={level}
          xp={xp}
          xpIntoLevel={xpIntoLevel}
          xpForNextLevel={xpForNextLevel}
          sidebarTheme={sidebarTheme}
          onChangeSidebarTheme={setSidebarTheme}
          themeMode={themeMode}
          onChangeThemeMode={setThemeMode}
          markerSettings={markerSettings}
          onChangeMarkerSettings={handleChangeMarkerSettings}
        />
      ) : activePage === "analytics" ? (
        <AnalyticsDashboard
          kanbanCards={kanbanCards}
          calendarData={calendarData}
          sessions={sessions}
          modelNames={modelNames}
          xp={xp}
          level={level}
          xpIntoLevel={xpIntoLevel}
          xpForNextLevel={xpForNextLevel}
          xpProgressPercent={xpProgressPercent}
          themePalette={themePalette}
          themeMode={themeMode}
          onNavigate={setActivePage}
        />
      ) : activePage === "overview" ? (
        <OverviewWidgetsDashboard
          kanbanCards={kanbanCards}
          calendarData={calendarData}
          sessions={sessions}
          xp={xp}
          level={level}
          xpProgressPercent={xpProgressPercent}
          themePalette={themePalette}
          themeMode={themeMode}
          onNavigate={setActivePage}
          onOpenLearningZone={(zone) => {
            setLearningZoneRequest({ id: Date.now(), zone });
            setActivePage("flashcards");
          }}
          onOpenSubject={(subjectName) => {
            setSubjectCourseTarget({
              id: Date.now(),
              subjectName,
            });
            setActivePage("subjects");
          }}
          onResumeChatSession={handleSelectSession}
          onNewChatSession={handleNewSession}
          onStartVoiceChat={handleStartVoiceAssistantFromOrb}
          onToggleTaskDone={(cardId) => {
            setKanbanCards((prev) =>
              prev.map((c) => {
                if (c.id !== cardId) return c;
                const nextDone = c.columnId !== "done";
                return {
                  ...c,
                  previousColumnId: nextDone ? c.columnId : undefined,
                  columnId: nextDone
                    ? "done"
                    : c.previousColumnId ?? "backlog",
                };
              })
            );
          }}
          onAwardXp={handleAwardXp}
          onLaunchSmartFocus={(payload) => {
            const req: PomodoroActivationRequest = {
              id: Date.now(),
              taskId: payload.taskId,
              task: payload.task,
              durationMinutes: payload.durationMinutes,
              autoStart: true,
            };
            setPomodoroActivation(req);
            activatePomodoroFromRequest(req);
          }}
        />
      ) : activePage === "levels" ? (
        <ProgressionSpace
          xp={xp}
          level={level}
          xpIntoLevel={xpIntoLevel}
          xpForNextLevel={xpForNextLevel}
          xpProgressPercent={xpProgressPercent}
          kanbanCards={kanbanCards}
          sessions={sessions}
          themePalette={themePalette}
          themeMode={themeMode}
        />
      ) : activePage !== "chat" ? (
        <SectionEmptyPage
          pageId={activePage}
          onBackToChat={() => setActivePage("chat")}
          themePalette={themePalette}
        />
      ) : (
        <div className="relative flex h-full w-full flex-col overflow-hidden bg-transparent">
          {/* Floating Transparent Composer Dock: messages scroll seamlessly behind the pills and chat bubble */}
          {/* Full-width Scrollable Chat Messages Area (scrollbar hidden, wheel works across entire width) */}
          <div
            ref={chatScrollRef}
            className="no-scrollbar h-full w-full overflow-y-auto px-4 pt-20 pb-56 sm:px-8"
          >
            {messages.length > 0 && (
              <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
                {messages.map((msg) => (
                  <ChatMessageItem
                    key={msg.id}
                    msg={msg}
                    isLatestAssistant={msg.id === latestAssistantId}
                    isSending={isSending}
                    isLight={isLight}
                    themeMode={themeMode}
                    themePalette={themePalette}
                    themeEdgeCss={themeEdgeCss}
                    themeAccentHex={themeActionColors.accentHex}
                    chatScrollRef={chatScrollRef}
                    onNavigatePage={handleNavigatePage}
                    onOpenFlashcardPreview={handleOpenFlashcardPreview}
                    onOpenQuizPreview={handleOpenQuizPreview}
                    onOpenFichePreview={handleOpenFichePreview}
                    onFeedback={handleMessageFeedback}
                    onTogglePin={handleTogglePinMessage}
                    onReload={handleReloadMessage}
                    onShare={handleOpenShareForMessage}
                    onDownload={handleOpenDownloadForMessage}
                    onReport={handleMessageReport}
                    onPreviewPdf={handleOpenPdfAttachment}
                    onOpenInTableau={handleOpenInTableau}
                  />
                ))}
                <div ref={bottomRef} />
              </div>
            )}
          </div>

          {/* Floating Transparent Composer Dock at Bottom */}
          <div className="pointer-events-none absolute right-0 bottom-0 left-0 z-20 bg-transparent px-4 pt-2 pb-6 sm:px-8">
            <div className="relative mx-auto w-full max-w-4xl">
              {activeSession?.archived && (
                <div className="pointer-events-auto mb-3 flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)]/95 px-4 py-2.5 text-xs text-[var(--foreground-muted)] backdrop-blur-md">
                  <span>Cette session est archivée.</span>
                  <button
                    type="button"
                    onClick={() => handleToggleArchive(activeSession.id)}
                    className="inline-flex cursor-pointer items-center gap-1.5 text-[var(--foreground)] transition-opacity hover:opacity-80"
                  >
                    <ArchiveRestore className="size-3.5" />
                    <span>Désarchiver</span>
                  </button>
                </div>
              )}

              {/* Floating Voice Error Banner (never shifts composer) */}
              {voiceError && (
                <div
                  role="alert"
                  className={`pointer-events-auto absolute right-0 bottom-full left-0 z-20 mb-2 flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2 text-xs shadow-lg backdrop-blur-md ${
                    isLight
                      ? "border-rose-500/35 bg-white/95 text-rose-700"
                      : "border-red-500/35 bg-[#1a1416]/95 text-red-200"
                  }`}
                >
                  <span>{voiceError}</span>
                  <button
                    type="button"
                    onClick={() => setVoiceError(null)}
                    aria-label="Fermer l'erreur vocale"
                    className="cursor-pointer rounded-full p-0.5 opacity-75 hover:opacity-100"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              )}

              {/* Inactive Model Banner when a disconnected provider/model is selected */}
              {dynamicModels.initialized &&
                activeChatModelIds.size > 0 &&
                !activeChatModelIds.has(selectedModel) && (
                <div
                  role="status"
                  className={`pointer-events-auto mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs ${
                    isLight
                      ? "border-amber-500/35 bg-amber-50/90 text-amber-950"
                      : "border-amber-400/25 bg-[#1b1915]/95 text-amber-100"
                  }`}
                >
                  <span>
                    <strong>{activeModelObj?.name ?? selectedModel}</strong> est
                    actuellement indisponible. Sélectionnez un modèle actif pour
                    discuter.
                  </span>
                  <div className="flex items-center gap-1.5">
                    {pickerModels
                      .filter((m) => !m.inactive)
                      .slice(0, 2)
                      .map((activeCandidate) => (
                        <button
                          key={activeCandidate.id}
                          type="button"
                          onClick={() => handleModelChange(activeCandidate.id)}
                          className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            isLight
                              ? "border-black/15 bg-white text-[#12141a] hover:bg-black/5"
                              : "border-white/15 bg-white/10 text-white hover:bg-white/20"
                          }`}
                        >
                          {activeCandidate.name}
                        </button>
                      ))}
                  </div>
                </div>
              )}

              {/* Suggestions Bar */}
              <div className="pointer-events-auto flex flex-col gap-1.5 bg-transparent">
                <ChatSuggestionsBar
                  activeSuggestionId={activeSuggestionId}
                  accentRgb={themeEdgeCss}
                  glowBurst={isVoiceOrGlowBurst}
                  disabled={isSending}
                  collapsed={hasActiveFeatureOverlay}
                  themeMode={themeMode}
                  onSelect={handleSelectSuggestion}
                />
              </div>

          {/* Chat Composer Bubble */}
          <form
            onSubmit={handleSubmit}
            style={{
              borderColor: isVoiceOrGlowBurst
                ? `rgba(${themeEdgeCss}, 0.55)`
                : `rgba(${themeEdgeCss}, 0.24)`,
              boxShadow: isLight
                ? isVoiceOrGlowBurst
                  ? `0 16px 42px -12px rgba(18,20,26,0.18), 0 0 28px -6px rgba(${themeEdgeCss}, 0.28)`
                  : `0 12px 32px -12px rgba(18,20,26,0.12), inset 0 0 12px rgba(${themeEdgeCss}, 0.04)`
                : isVoiceOrGlowBurst
                  ? `0 16px 50px -12px rgba(0,0,0,0.85), inset 0 0 28px rgba(${themeEdgeCss}, 0.24), 0 0 38px -6px rgba(${themeEdgeCss}, 0.38)`
                  : `0 16px 50px -12px rgba(0,0,0,0.85), inset 0 0 18px rgba(${themeEdgeCss}, 0.08), 0 0 24px -10px rgba(${themeEdgeCss}, 0.14)`,
            }}
            className={`pointer-events-auto relative w-full rounded-[26px] border px-4 pt-3.5 pb-3 transition-[border-color,box-shadow] duration-500 ${
              isLight ? "bg-white" : "bg-[#161618]"
            }`}
          >
            {/* Dynamic Mood Rim perimeter light trail & inner edge aura matching theme */}
            <ChatMoodRimLayer
              isSending={isSending}
              hasText={Boolean(input.trim())}
              activityTick={input.length}
              isVoiceActive={isVoiceOrGlowBurst}
              accentRgb={themeEdgeCss}
              themeMode={themeMode}
              borderRadius={26}
            />
            {/* Ambient & arrival caustic glow inside the main composer bubble matching the page theme */}
            <div
              aria-hidden="true"
              style={{
                background: isVoiceOrGlowBurst
                  ? `radial-gradient(65% 110% at 18% 100%, rgba(${themeEdgeCss}, 0.24), transparent 72%), radial-gradient(80% 70% at 50% 0%, rgba(${themeEdgeCss}, 0.14), transparent 70%)`
                  : `radial-gradient(60% 100% at 18% 100%, rgba(${themeEdgeCss}, 0.1), transparent 72%)`,
              }}
              className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-[26px] transition-all duration-500"
            />
            <div
              aria-hidden="true"
              style={{
                opacity: isVoiceOrGlowBurst ? 0.95 : 0.35,
                background: `radial-gradient(closest-side, rgba(${themeEdgeCss}, 0.9), rgba(${themeEdgeCss}, 0.35), transparent)`,
              }}
              className="pointer-events-none absolute -top-px right-10 left-10 z-0 h-[1.5px] rounded-full transition-opacity duration-500"
            />

            {/* GlyphMound shimmering voice animation targeting progressive spoken words */}
            <GlyphMoundComposerLayer
              mode={composerVoiceMode}
              accentRgb={themeEdgeCss}
              themeMode={themeMode}
              audioLevelRef={audioLevelRef}
              elapsedSeconds={recordingSeconds}
              liveWords={liveWords}
              wordRefs={voiceWordRefs}
            />
            {attachments.length > 0 && (
              <div className="mb-3 flex flex-wrap gap-2">
                {attachments.map((file) => {
                  const formatFile = inferFormatFileFromName(file.name, file.mimeType);
                  const isPdf = formatFile === "pdf";
                  return (
                    <div
                      key={file.id}
                      className={`group relative flex items-center gap-2 rounded-xl border p-1.5 pr-7 text-xs ${
                        isLight
                          ? "border-black/10 bg-[#f5f5f2] text-[#12141a]"
                          : "border-white/10 bg-[#222225] text-white/85"
                      }`}
                    >
                      {file.mimeType.startsWith("image/") ? (
                        <img
                          src={file.dataUrl}
                          alt={file.name}
                          referrerPolicy="no-referrer"
                          className="size-9 rounded-lg object-cover"
                        />
                      ) : isPdf ? (
                        <button
                          type="button"
                          onClick={() => handleOpenPdfAttachment(file)}
                          title="Ouvrir l'aperçu PDF"
                          className="relative flex h-9 w-8 shrink-0 cursor-pointer items-center justify-center overflow-visible"
                        >
                          <FileCard
                            formatFile={formatFile}
                            className="origin-center scale-[0.45]"
                          />
                        </button>
                      ) : (
                        <div className="relative flex h-9 w-8 shrink-0 items-center justify-center overflow-visible">
                          <FileCard
                            formatFile={formatFile}
                            className="origin-center scale-[0.45]"
                          />
                        </div>
                      )}
                      {isPdf ? (
                        <button
                          type="button"
                          onClick={() => handleOpenPdfAttachment(file)}
                          title="Ouvrir dans la visionneuse PDF"
                          className="max-w-[140px] cursor-pointer truncate text-left hover:underline"
                        >
                          {file.name}
                        </button>
                      ) : (
                        <span className="max-w-[140px] truncate">{file.name}</span>
                      )}
                      <button
                        type="button"
                        onClick={() => removeAttachment(file.id)}
                        aria-label={`Remove ${file.name}`}
                        className={`absolute top-1.5 right-1.5 cursor-pointer rounded-full p-0.5 transition-colors ${
                          isLight
                            ? "text-[#12141a]/50 hover:bg-black/10 hover:text-[#12141a]"
                            : "text-white/50 hover:bg-white/10 hover:text-white"
                        }`}
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <AnimatePresence>
              {isOverSevenLines && !showDictationWords && (
                <motion.button
                  key="expand-composer-btn"
                  type="button"
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.85 }}
                  transition={{ duration: 0.16 }}
                  onClick={() => setIsComposerExpanded(true)}
                  aria-label="Afficher en grand écran"
                  title="Agrandir la zone de texte"
                  className={`absolute top-3 right-3 z-20 flex size-7 cursor-pointer items-center justify-center rounded-full border backdrop-blur-sm transition-colors focus-visible:outline-none focus-visible:ring-2 ${
                    isLight
                      ? "border-black/15 bg-white/80 text-[#12141a]/75 hover:bg-black/10 hover:text-[#12141a] focus-visible:ring-black/20"
                      : "border-white/15 bg-black/50 text-white/75 hover:border-white/30 hover:bg-white/15 hover:text-white focus-visible:ring-white/30"
                  }`}
                >
                  <Maximize2 className="size-3.5" />
                </motion.button>
              )}
            </AnimatePresence>

            {showDictationWords ? (
              <div
                ref={dictationScrollRef}
                aria-live="polite"
                style={{ height: `${lockedVoiceHeight}px` }}
                className={`no-scrollbar relative z-10 w-full overflow-y-auto px-1 py-1 pr-28 text-[15px] leading-6 ${
                  isLight ? "text-[#12141a]" : "text-white/95"
                }`}
              >
                {liveWords.length === 0 && !prefixBeforeVoice ? (
                  <span
                    className={
                      isLight ? "text-[#12141a]/45" : "text-white/45"
                    }
                  >
                    {voiceCaptureMode === "assistant"
                      ? "Parlez à l'assistant…"
                      : "Parlez maintenant…"}
                  </span>
                ) : (
                  <p className="m-0 whitespace-pre-wrap">
                    {prefixBeforeVoice ? (
                      <>
                        <span>{prefixBeforeVoice}</span>
                        {liveWords.length > 0 ? " " : null}
                      </>
                    ) : null}
                    {liveWords.map((wd, i) => (
                      <React.Fragment key={i}>
                        <span
                          ref={(el) => {
                            voiceWordRefs.current[i] = el;
                            voiceWordRefs.current.length = liveWords.length;
                          }}
                          className="inline-block"
                          style={{ opacity: 0.85 }}
                        >
                          {wd}
                        </span>
                        {i < liveWords.length - 1 ? " " : null}
                      </React.Fragment>
                    ))}
                  </p>
                )}
              </div>
            ) : (
              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => {
                  const val = e.target.value;
                  setInput(val);
                  if (!val.trim() && activeSuggestionId) {
                    setActiveSuggestionId(null);
                  }
                }}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                    e.preventDefault();
                    void handleSubmit();
                  }
                }}
                placeholder="Poser une question… (Entrée : ligne · Ctrl + Entrée : envoyer)"
                aria-label="Zone de saisie du message"
                className={`no-scrollbar relative z-10 min-h-[48px] w-full resize-none bg-transparent px-1 py-1 text-[15px] leading-6 focus:outline-none ${
                  isLight
                    ? "text-[#12141a] placeholder:text-[#12141a]/45"
                    : "text-white placeholder:text-white/40"
                } ${isOverSevenLines ? "pr-10" : ""}`}
              />
            )}

            <div className="relative z-20 mt-2.5 flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*,.pdf,.txt,.md,.csv,.json"
                  className="hidden"
                  onChange={handleFileChange}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Upload files"
                  title="Upload files"
                  className={`flex size-8 cursor-pointer items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 ${
                    isLight
                      ? "text-[#12141a]/70 hover:bg-black/[0.06] hover:text-[#12141a] focus-visible:ring-black/20"
                      : "text-white/70 hover:bg-white/[0.08] hover:text-white focus-visible:ring-white/25"
                  }`}
                >
                  <Paperclip className="size-4" />
                </button>

                <ModelPicker
                  models={pickerModels}
                  value={selectedModel}
                  onChange={handleModelChange}
                  thinkingLevel={selectedThinkingLevel}
                  onThinkingLevelChange={handleThinkingLevelChange}
                />

                <button
                  type="button"
                  onClick={() => setCameraOpen(true)}
                  disabled={isSending}
                  aria-label="Scanner avec la caméra"
                  title="Scanner avec la caméra"
                  className={`flex size-8 cursor-pointer items-center justify-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 ${
                    isLight
                      ? "text-[#12141a]/70 hover:bg-black/[0.06] hover:text-[#12141a] focus-visible:ring-black/20"
                      : "text-white/70 hover:bg-white/[0.08] hover:text-white focus-visible:ring-white/25"
                  }`}
                >
                  <Camera className="size-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setMediaModalOpen(true)}
                  disabled={isSending}
                  aria-label="Analyser un audio ou une vidéo"
                  title="Analyser un audio ou une vidéo"
                  className={`flex size-8 cursor-pointer items-center justify-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 ${
                    isLight
                      ? "text-[#12141a]/70 hover:bg-black/[0.06] hover:text-[#12141a] focus-visible:ring-black/20"
                      : "text-white/70 hover:bg-white/[0.08] hover:text-white focus-visible:ring-white/25"
                  }`}
                >
                  <Headphones className="size-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setMathCalcOpen((prev) => !prev)}
                  disabled={isSending}
                  aria-pressed={mathCalcOpen}
                  aria-label="Calculatrice et formules mathématiques"
                  title="Calculatrice & formules mathématiques"
                  style={
                    mathCalcOpen
                      ? {
                          backgroundColor: `rgba(${themeEdgeCss}, 0.2)`,
                          color: themeActionColors.accentHex,
                        }
                      : undefined
                  }
                  className={`flex size-8 cursor-pointer items-center justify-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 ${
                    mathCalcOpen
                      ? ""
                      : isLight
                        ? "text-[#12141a]/70 hover:bg-black/[0.06] hover:text-[#12141a] focus-visible:ring-black/20"
                        : "text-white/70 hover:bg-white/[0.08] hover:text-white focus-visible:ring-white/25"
                  }`}
                >
                  <Calculator className="size-4" />
                </button>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleToggleVoice()}
                  disabled={
                    isTranscribing ||
                    isSending ||
                    (isRecording && voiceCaptureMode === "assistant")
                  }
                  aria-label={
                    isRecording && voiceCaptureMode === "dictation"
                      ? "Stop voice recording"
                      : "Start voice input"
                  }
                  title={
                    isRecording && voiceCaptureMode === "dictation"
                      ? "Stop recording"
                      : "Dictée vocale"
                  }
                  style={
                    isRecording && voiceCaptureMode === "dictation"
                      ? {
                          backgroundColor: `rgba(${themeEdgeCss}, 0.22)`,
                          color: `rgb(${themeEdgeCss})`,
                          boxShadow: `0 0 16px -3px rgba(${themeEdgeCss}, 0.5)`,
                        }
                      : undefined
                  }
                  className={
                    isRecording && voiceCaptureMode === "dictation"
                      ? "flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
                      : `flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 ${
                          isLight
                            ? "text-[#12141a]/70 hover:bg-black/[0.06] hover:text-[#12141a] focus-visible:ring-black/20"
                            : "text-white/70 hover:bg-white/[0.08] hover:text-white focus-visible:ring-white/25"
                        }`
                  }
                >
                  {isTranscribing && voiceCaptureMode === "dictation" ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : isRecording && voiceCaptureMode === "dictation" ? (
                    <Square className="size-3.5 fill-current" />
                  ) : (
                    <Mic className="size-4" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => void handleToggleOrbAssistant()}
                  disabled={
                    (isSending && !orbReplyPending) ||
                    (isRecording && voiceCaptureMode === "dictation") ||
                    (isTranscribing && voiceCaptureMode !== "assistant")
                  }
                  aria-label={
                    isAiSpeaking
                      ? "Couper la réponse vocale"
                      : isRecording && voiceCaptureMode === "assistant"
                        ? "Envoyer votre question vocale"
                        : "Parler à l'assistant (réponse à l'oral)"
                  }
                  title={
                    isAiSpeaking
                      ? "Réponse vocale en cours · Cliquer pour couper"
                      : isRecording && voiceCaptureMode === "assistant"
                        ? assistantFollowUpSecLeft !== null
                          ? `À l'écoute (${assistantFollowUpSecLeft} s pour continuer) · Parlez ou cliquez pour arrêter`
                          : "À l'écoute · Parlez puis faites une pause (ou cliquez pour envoyer)"
                        : "Assistant vocal direct dans le chat"
                  }
                  style={
                    isOrbButtonActive
                      ? {
                          backgroundColor: `rgba(${themeEdgeCss}, 0.2)`,
                          boxShadow: `0 0 16px -3px rgba(${themeEdgeCss}, 0.48)`,
                        }
                      : undefined
                  }
                  className={`flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 ${
                    isLight
                      ? "hover:bg-black/[0.06] focus-visible:ring-black/20"
                      : "hover:bg-white/[0.08] focus-visible:ring-white/25"
                  }`}
                >
                  <ThinkingOrb
                    state={orbButtonState}
                    size={20}
                    theme={themeMode}
                    speed={isAiSpeaking ? 1.2 : 1}
                    color={themeActionColors.accentHex}
                  />
                </button>

                {isSending ? (
                  <button
                    type="button"
                    onClick={handleStopChat}
                    aria-label="Arrêter la réponse"
                    title="Arrêter la réponse"
                    className={`flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-opacity ${
                      isLight
                        ? "bg-[#12141a] text-white hover:opacity-85"
                        : "bg-white text-black hover:bg-white/90"
                    }`}
                  >
                    <Square className="size-3.5 fill-current" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!canSend}
                    aria-label="Envoyer le message (Ctrl + Entrée)"
                    title="Envoyer (Ctrl + Entrée)"
                    className={`flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-opacity disabled:cursor-not-allowed disabled:opacity-30 ${
                      isLight
                        ? "bg-[#12141a] text-white hover:opacity-85"
                        : "bg-white text-black hover:bg-white/90"
                    }`}
                  >
                    <ArrowUp className="size-4" />
                  </button>
                )}
              </div>
            </div>
          </form>
            </div>
          </div>
        </div>
      )}
        </motion.div>
      </AnimatePresence>

      {/* Centered Blurred Focus Overlay for All Creation & Organisation Feature Bubbles */}
      <AnimatePresence>
        {hasActiveFeatureOverlay && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={closeActiveFeatureOverlays}
            className={`fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-lg sm:p-8 ${
              isLight ? "bg-slate-950/25" : "bg-black/45"
            }`}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ type: "spring", duration: 0.28, bounce: 0.08 }}
              onClick={(e) => e.stopPropagation()}
              className="no-scrollbar max-h-[90vh] w-full max-w-4xl overflow-y-auto"
            >
              {flashcardsAiOpen && (
                <FlashcardsAiConfigurator
                  open={flashcardsAiOpen}
                  userLevel={level}
                  accentRgb={themeEdgeCss}
                  themeHex={themeActionColors.accentHex}
                  themePalette={themePalette}
                  themeMode={themeMode}
                  preset={flashcardsAiPreset}
                  disabled={isSending}
                  onClose={() => {
                    setFlashcardsAiOpen(false);
                    setFlashcardsAiPreset(null);
                    if (activeSuggestionId === "flashcards") {
                      setActiveSuggestionId(null);
                    }
                  }}
                  onGenerate={handleGenerateAiFlashcardsFromConfig}
                />
              )}

              {quizAiOpen && (
                <QuizAiConfigurator
                  open={quizAiOpen}
                  userLevel={level}
                  accentRgb={themeEdgeCss}
                  themeHex={themeActionColors.accentHex}
                  themePalette={themePalette}
                  themeMode={themeMode}
                  preset={quizAiPreset}
                  disabled={isSending}
                  onClose={() => {
                    setQuizAiOpen(false);
                    setQuizAiPreset(null);
                    if (activeSuggestionId === "quiz") {
                      setActiveSuggestionId(null);
                    }
                  }}
                  onGenerate={(cfg) => void handleGenerateAiQuizFromConfig(cfg)}
                />
              )}

              {ficheAiOpen && (
                <FicheAiConfigurator
                  open={ficheAiOpen}
                  accentRgb={themeEdgeCss}
                  themeHex={themeActionColors.accentHex}
                  themePalette={themePalette}
                  themeMode={themeMode}
                  preset={ficheAiPreset}
                  disabled={isSending}
                  onClose={() => {
                    setFicheAiOpen(false);
                    setFicheAiPreset(null);
                    if (activeSuggestionId === "creer-fiche") {
                      setActiveSuggestionId(null);
                    }
                  }}
                  onGenerate={(cfg) => void handleGenerateAiFicheFromConfig(cfg)}
                />
              )}

              {summaryAiOpen && (
                <SummaryAiConfigurator
                  open={summaryAiOpen}
                  accentRgb={themeEdgeCss}
                  themeHex={themeActionColors.accentHex}
                  themePalette={themePalette}
                  themeMode={themeMode}
                  attachmentsCount={attachments.length}
                  disabled={isSending}
                  onClose={() => {
                    setSummaryAiOpen(false);
                    if (activeSuggestionId === "fiche") {
                      setActiveSuggestionId(null);
                    }
                  }}
                  onGenerate={(cfg) => void handleGenerateAiSummaryFromConfig(cfg)}
                />
              )}

              {taskWizardOpen && (
                <TaskWizardBubble
                  open={taskWizardOpen}
                  themePalette={themePalette}
                  themeMode={themeMode}
                  onClose={() => {
                    setTaskWizardOpen(false);
                    if (activeSuggestionId === "preparer-tache") {
                      setActiveSuggestionId(null);
                    }
                  }}
                  onCreateTask={(payload) => {
                    const dueDate = payload.dueDate
                      ? payload.dueTime
                        ? `${payload.dueDate}T${payload.dueTime}`
                        : payload.dueDate
                      : undefined;
                    const newCard: KanbanCard = {
                      id: `qp-task-${Date.now()}`,
                      title: payload.title,
                      description: payload.description,
                      columnId: "backlog",
                      priority: payload.priority,
                      tag: payload.subject,
                      dueDate,
                    };
                    setKanbanCards((prev) => [newCard, ...prev]);
                    setXp((prev) => prev + 10);
                    setActivePage("tasks");
                  }}
                />
              )}

              {slotWizardOpen && (
                <SlotWizardBubble
                  open={slotWizardOpen}
                  themePalette={themePalette}
                  themeMode={themeMode}
                  onClose={() => {
                    setSlotWizardOpen(false);
                    if (activeSuggestionId === "planifier-seance") {
                      setActiveSuggestionId(null);
                    }
                  }}
                  onScheduleSlot={(payload) => {
                    const parsedDay = parse(payload.date, "yyyy-MM-dd", new Date());
                    const targetDay = Number.isNaN(parsedDay.getTime())
                      ? new Date()
                      : parsedDay;
                    const slotName = `${payload.title} (${payload.durationMinutes} min)`;
                    const newEvt: CalendarEvent = {
                      id: Date.now(),
                      name: slotName,
                      time: payload.time,
                      datetime: format(targetDay, "yyyy-MM-dd"),
                    };
                    setCalendarData((prev) => {
                      const next = [...prev];
                      const existingIdx = next.findIndex((entry) =>
                        isSameDay(entry.day, targetDay)
                      );
                      if (existingIdx >= 0) {
                        next[existingIdx] = {
                          ...next[existingIdx],
                          events: [...next[existingIdx].events, newEvt],
                        };
                      } else {
                        next.push({ day: targetDay, events: [newEvt] });
                      }
                      return next;
                    });
                    if (payload.alsoCreateTask) {
                      const newCard: KanbanCard = {
                        id: `qp-task-${Date.now()}`,
                        title: payload.title,
                        columnId: "backlog",
                        priority: "medium",
                        tag: payload.subject,
                        dueDate: `${payload.date}T${payload.time}`,
                      };
                      setKanbanCards((prev) => [newCard, ...prev]);
                    }
                    setXp((prev) => prev + 10);
                    setActivePage("schedule");
                  }}
                />
              )}

              {timerWizardOpen && (
                <TimerWizardBubble
                  open={timerWizardOpen}
                  themePalette={themePalette}
                  themeMode={themeMode}
                  onClose={() => {
                    setTimerWizardOpen(false);
                    if (activeSuggestionId === "lancer-timer") {
                      setActiveSuggestionId(null);
                    }
                  }}
                  onStartTimer={(payload) => {
                    applyPomodoroWizardConfig({
                      task: payload.task,
                      focusMinutes: payload.focusMinutes,
                      breakMinutes: payload.breakMinutes,
                      rounds: payload.rounds,
                      soundId: payload.soundId,
                      autoStart: true,
                    });
                    setPomodoroConcentrationOpen(true);
                  }}
                />
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Expanded Fullscreen Composer Overlay */}
      <AnimatePresence>
        {isComposerExpanded && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md sm:p-8"
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ type: "spring", duration: 0.28, bounce: 0.08 }}
              onSubmit={handleSubmit}
              style={{
                borderColor: `rgba(${themeEdgeCss}, 0.32)`,
                boxShadow: `0 24px 70px -16px rgba(0,0,0,0.95), inset 0 0 28px rgba(${themeEdgeCss}, 0.12), 0 0 40px -12px rgba(${themeEdgeCss}, 0.24)`,
              }}
              className={`relative flex h-[min(82vh,760px)] w-full max-w-4xl flex-col rounded-[28px] border p-5 sm:p-6 ${
                isLight ? "bg-white text-[#12141a]" : "bg-[#141416] text-white"
              }`}
            >
              <ChatMoodRimLayer
                isSending={isSending}
                hasText={Boolean(input.trim())}
                activityTick={input.length}
                isVoiceActive={isVoiceOrGlowBurst}
                accentRgb={themeEdgeCss}
                themeMode={themeMode}
                borderRadius={28}
              />
              <div
                className={`relative z-10 mb-3 flex items-center justify-between border-b pb-3 ${
                  isLight ? "border-black/10" : "border-white/[0.08]"
                }`}
              >
                <div className="flex items-center gap-2.5 text-sm">
                  <span
                    className={`font-semibold ${
                      isLight ? "text-[#12141a]" : "text-white"
                    }`}
                  >
                    Rédaction grand écran
                  </span>
                  <span
                    aria-hidden="true"
                    className={isLight ? "text-black/25" : "text-white/25"}
                  >
                    ·
                  </span>
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      isLight ? "text-[#12141a]/55" : "text-white/50"
                    }`}
                  >
                    {input.split("\n").length} lignes · {input.length} car.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsComposerExpanded(false);
                    window.requestAnimationFrame(() => textareaRef.current?.focus());
                  }}
                  aria-label="Quitter le grand écran"
                  title="Réduire"
                  className={`flex size-7 cursor-pointer items-center justify-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 ${
                    isLight
                      ? "border-black/15 bg-black/5 text-[#12141a]/75 hover:bg-black/10 hover:text-[#12141a] focus-visible:ring-black/20"
                      : "border-white/15 bg-white/[0.06] text-white/75 hover:border-white/30 hover:bg-white/15 hover:text-white focus-visible:ring-white/30"
                  }`}
                >
                  <Minimize2 className="size-3.5" />
                </button>
              </div>

              <textarea
                ref={expandedTextareaRef}
                value={input}
                onChange={(e) => {
                  const val = e.target.value;
                  setInput(val);
                  if (!val.trim() && activeSuggestionId) {
                    setActiveSuggestionId(null);
                  }
                }}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                    e.preventDefault();
                    void handleSubmit();
                  }
                }}
                placeholder="Rédigez votre message complet… (Entrée : à la ligne · Ctrl + Entrée : envoyer)"
                aria-label="Zone de rédaction grand écran"
                className={`no-scrollbar relative z-10 flex-1 w-full resize-none bg-transparent text-[15px] leading-7 focus:outline-none ${
                  isLight
                    ? "text-[#12141a] placeholder:text-[#12141a]/45"
                    : "text-white placeholder:text-white/40"
                }`}
              />

              <div
                className={`relative z-10 mt-3 flex items-center justify-between gap-3 border-t pt-3 ${
                  isLight ? "border-black/10" : "border-white/[0.08]"
                }`}
              >
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    aria-label="Joindre des fichiers"
                    title="Joindre des fichiers"
                    className={`flex size-8 cursor-pointer items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 ${
                      isLight
                        ? "text-[#12141a]/70 hover:bg-black/5 hover:text-[#12141a] focus-visible:ring-black/20"
                        : "text-white/70 hover:bg-white/[0.08] hover:text-white focus-visible:ring-white/25"
                    }`}
                  >
                    <Paperclip className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setMathCalcOpen((prev) => !prev)}
                    aria-pressed={mathCalcOpen}
                    aria-label="Calculatrice et formules mathématiques"
                    title="Calculatrice & formules mathématiques"
                    style={
                      mathCalcOpen
                        ? {
                            backgroundColor: `rgba(${themeEdgeCss}, 0.2)`,
                            color: themeActionColors.accentHex,
                          }
                        : undefined
                    }
                    className={`flex size-8 cursor-pointer items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 ${
                      mathCalcOpen
                        ? ""
                        : isLight
                          ? "text-[#12141a]/70 hover:bg-black/5 hover:text-[#12141a] focus-visible:ring-black/20"
                          : "text-white/70 hover:bg-white/[0.08] hover:text-white focus-visible:ring-white/25"
                    }`}
                  >
                    <Calculator className="size-4" />
                  </button>
                  <span
                    className={`text-xs ${
                      isLight ? "text-[#12141a]/45" : "text-white/45"
                    }`}
                  >
                    Entrée pour aller à la ligne · Ctrl + Entrée pour envoyer
                  </span>
                </div>

                {isSending ? (
                  <button
                    type="button"
                    onClick={handleStopChat}
                    aria-label="Arrêter la réponse"
                    className={`inline-flex h-9 cursor-pointer items-center gap-2 rounded-full px-4 text-xs font-semibold transition-opacity ${
                      isLight
                        ? "bg-[#12141a] text-white hover:opacity-85"
                        : "bg-white text-black hover:bg-white/90"
                    }`}
                  >
                    <Square className="size-3.5 fill-current" />
                    <span>Arrêter</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!canSend}
                    aria-label="Envoyer le message (Ctrl + Entrée)"
                    className={`inline-flex h-9 cursor-pointer items-center gap-2 rounded-full px-4 text-xs font-semibold transition-opacity disabled:cursor-not-allowed disabled:opacity-30 ${
                      isLight
                        ? "bg-[#12141a] text-white hover:opacity-85"
                        : "bg-white text-black hover:bg-white/90"
                    }`}
                  >
                    <ArrowUp className="size-3.5" />
                    <span>Envoyer</span>
                  </button>
                )}
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Single-Response Screenshot Share Modal */}
      <ShareResponseModal
        open={Boolean(shareModalTarget)}
        promptText={shareModalTarget?.promptText ?? ""}
        responseText={shareModalTarget?.responseText ?? ""}
        modelName={shareModalTarget?.modelName ?? activeModelObj?.name ?? ""}
        elapsed={shareModalTarget?.elapsed}
        imageDataUrl={shareModalTarget?.imageDataUrl}
        accentRgb={themeEdgeCss}
        onClose={() => setShareModalTarget(null)}
        onCreatedShare={(share) => {
          setSharedSnapshots((prev) => [
            share,
            ...prev.filter((s) => s.id !== share.id),
          ]);
        }}
        onOpenSharedPage={handleOpenSharedPage}
      />

      {/* Smart FileCard Multi-Format Download Modal (Chat IA) */}
      <DocumentDownloadModal
        open={Boolean(downloadModalTarget)}
        documentData={downloadModalTarget?.doc ?? null}
        formats={downloadModalTarget?.formats ?? []}
        accentHex={themeActionColors.accentHex}
        onClose={() => setDownloadModalTarget(null)}
      />

      {/* Camera Scanner Modal */}

      <CameraScannerModal
        open={cameraOpen}
        accentRgb={themeEdgeCss}
        accentHex={themeActionColors.accentHex}
        themeMode={themeMode}
        onClose={() => setCameraOpen(false)}
        onAttach={handleCameraAttach}
        onScanAndSend={handleCameraScanAndSend}
        onOpenSubjects={() => {
          setCameraOpen(false);
          setActivePage("subjects");
        }}
        onOpenLearningFiches={() => {
          setCameraOpen(false);
          setLearningZoneRequest({ id: Date.now(), zone: "fiches" });
          setActivePage("flashcards");
        }}
      />

      {/* Audio & Video Analysis Modal */}
      <MediaAnalysisModal
        open={mediaModalOpen}
        themeMode={themeMode}
        accentHex={themeActionColors.accentHex}
        onClose={() => setMediaModalOpen(false)}
        onSendToChat={handleSendAnalysisToChat}
      />

      {/* Scientific Math Vocabulary & Calculator Bubble */}
      <MathFormulaModal
        open={mathCalcOpen}
        accentHex={themeActionColors.accentHex}
        onClose={() => setMathCalcOpen(false)}
        onInsert={handleInsertMathLatex}
      />

      {/* Inspect & Validate AI-Generated FSRS Deck Modal */}
      <FlashcardDeckPreviewModal
        open={Boolean(previewFlashcardTarget)}
        deck={previewFlashcardTarget?.deck ?? null}
        isSaved={Boolean(previewFlashcardTarget?.isSaved)}
        themePalette={themePalette}
        themeMode={themeMode}
        onClose={() => setPreviewFlashcardTarget(null)}
        onValidateAndSave={handleValidateAndSaveChatDeck}
        onOpenInFlashcards={() => {
          setPreviewFlashcardTarget(null);
          setActivePage("flashcards");
        }}
      />

      {/* Inspect AI-Generated Quiz Modal */}
      <QuizPreviewModal
        open={Boolean(previewQuizTarget)}
        quiz={previewQuizTarget}
        themePalette={themePalette}
        themeMode={themeMode}
        onClose={() => setPreviewQuizTarget(null)}
        onLaunchQuiz={(quiz) => {
          setPreviewQuizTarget(null);
          setLearningZoneRequest({ id: Date.now(), zone: "quiz", quiz });
          setActivePage("flashcards");
        }}
      />

      {/* Inspect AI-Generated Revision Sheet / PDF Summary Modal */}
      <FichePreviewModal
        open={Boolean(previewFicheTarget)}
        sheet={previewFicheTarget}
        themePalette={themePalette}
        themeMode={themeMode}
        onClose={() => setPreviewFicheTarget(null)}
        onOpenInFiches={() => {
          setPreviewFicheTarget(null);
          setLearningZoneRequest({ id: Date.now(), zone: "fiches" });
          setActivePage("flashcards");
        }}
      />

      {/* Chat IA Fullscreen PDF Reader Workspace */}
      {pdfPreviewModal && (
        <FullscreenPdfWorkspace
          open
          src={pdfPreviewModal.src}
          fileName={pdfPreviewModal.name}
          subjectName={pdfPreviewModal.subjectName}
          chapterLabel={pdfPreviewModal.chapterLabel}
          sourceSummary={pdfPreviewModal.summaryText}
          pdfDataUrl={pdfPreviewModal.dataUrl}
          pdfBase64={pdfPreviewModal.base64}
          initialThread={pdfPreviewModal.initialThread}
          showUpload={false}
          themePalette={themePalette}
          themeMode={themeMode}
          onClose={() => setPdfPreviewModal(null)}
          onGenerateFlashcards={handlePrepareFlashcardsFromPdf}
        />
      )}

      {/* Separate PDF Discussion History Reader Modal */}
      {selectedPdfHistoryThread && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setSelectedPdfHistoryThread(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--foreground)] shadow-2xl"
          >
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-3.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <FileText
                  className="size-4 shrink-0"
                  style={{ color: themeActionColors.accentHex }}
                />
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">
                    {selectedPdfHistoryThread.fileName}
                  </div>
                  <div className="text-[11px] text-[var(--foreground-muted)]">
                    Discussion PDF enregistrée ({selectedPdfHistoryThread.requestCount}{" "}
                    requêtes)
                    {selectedPdfHistoryThread.subjectName
                      ? ` · ${selectedPdfHistoryThread.subjectName}`
                      : ""}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPdfHistoryThread(null)}
                aria-label="Fermer la discussion PDF"
                className="cursor-pointer rounded-full p-1.5 text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="no-scrollbar flex-1 space-y-3 overflow-y-auto p-5">
              {selectedPdfHistoryThread.messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                    msg.role === "user"
                      ? "ml-8 border border-[var(--border-strong)] bg-[var(--surface-elevated)] text-[var(--foreground)]"
                      : "border border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--foreground)]"
                  }`}
                >
                  {msg.role === "user" ? (
                    <p className="whitespace-pre-wrap">{msg.text}</p>
                  ) : (
                    <ScientificMarkdown content={msg.text} compact />
                  )}
                </div>
              ))}
              {selectedPdfHistoryThread.personalNotes?.trim() && (
                <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] p-4">
                  <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--foreground-muted)]">
                    Mes notes associées
                  </div>
                  <p className="whitespace-pre-wrap text-xs leading-relaxed text-[var(--foreground)]">
                    {selectedPdfHistoryThread.personalNotes}
                  </p>
                </div>
              )}
            </div>

            <div className="flex shrink-0 items-center justify-between border-t border-[var(--border-subtle)] px-5 py-3">
              <button
                type="button"
                onClick={() => {
                  const t = selectedPdfHistoryThread;
                  setSelectedPdfHistoryThread(null);
                  const summaryContext = t.messages
                    .filter((m) => m.role === "assistant")
                    .map((m) => m.text)
                    .join("\n\n");
                  handlePrepareFlashcardsFromPdf({
                    fileName: t.fileName,
                    subjectName: t.subjectName,
                    chapterLabel: t.chapterLabel,
                    summaryText: summaryContext,
                  });
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-3.5 py-1.5 text-xs font-medium text-[var(--foreground)] hover:opacity-85"
              >
                <Sparkles
                  className="size-3.5"
                  style={{ color: themeActionColors.accentHex }}
                />
                <span>Générer flashcards</span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedPdfHistoryThread(null)}
                className="cursor-pointer rounded-full border border-[var(--border-subtle)] px-4 py-1.5 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-subtle)]"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
      <ScheduleNotificationsHost
        calendarData={calendarData}
        themePalette={themePalette}
        themeMode={themeMode}
        onOpenSchedule={() => setActivePage("schedule")}
      />
      <GlobalPomodoroExperience
        xp={xp}
        level={level}
        xpIntoLevel={xpIntoLevel}
        xpForNextLevel={xpForNextLevel}
        xpProgressPercent={xpProgressPercent}
        themePalette={themePalette}
        onPomodoroRound={handlePomodoroRound}
        onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
        suppressFloatingBubble={Boolean(pdfPreviewModal)}
        tasks={kanbanCards}
        onToggleTaskSubtask={(taskId, subtaskId) => {
          setKanbanCards((prev) =>
            prev.map((card) =>
              card.id !== taskId
                ? card
                : {
                    ...card,
                    subtasks: (card.subtasks ?? []).map((st) =>
                      st.id === subtaskId ? { ...st, done: !st.done } : st
                    ),
                  }
            )
          );
        }}
      />
      <SelectionExplainTooltip
        themeMode={themeMode}
        accentHex={themePalette.hex}
      />
      <VoiceStatusToastHost
        themeMode={themeMode}
        accentHex={themePalette.hex}
      />
      <OfflineSyncCapsule isLight={themeMode === "light"} />
    </div>
    </main>
  );
}
