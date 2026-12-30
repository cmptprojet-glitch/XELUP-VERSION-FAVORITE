"use client";

/**
 * Decoupled Strict Finite State Machine for interactive Tableau narration:
 * - Enforces a locked transition table so the AI NEVER triggers an explanation
 *   marker before receiving explicit confirmation that the board document is
 *   rendered in memory inside WhiteboardCanvas.
 * - Cleanly separates visual/camera state (semantic zoom, spatial focus,
 *   highlight, timeline history, interaction analytics) from audio synthesis.
 * - If the audiovisual bridge fails at any point, switches seamlessly into
 *   `fallback_standard` using locally constructed steps and the original base
 *   standard voice (zero crash!), while persistently logging the failure.
 */

import type { TableauNarrationBlockInput, TableauNarrationStep } from "./voiceInput";

export type TableauGraphPhase =
  | "idle"
  | "awaiting_board_render"
  | "board_ready"
  | "planning"
  | "narrating"
  | "fallback_standard"
  | "paused"
  | "paused_for_question"
  | "answering_question"
  | "resuming"
  | "completed"
  | "error";

export type SemanticZoomScope = "overview" | "zone" | "detail" | "micro";

export interface EnrichedNarrationStep extends TableauNarrationStep {
  zoomScope: SemanticZoomScope;
  /** Normalized stereo position in [-0.65, +0.65] for StereoPannerNode focus cues */
  spatialPan: number;
  detailHint: string;
}

export interface BoardRenderReceipt {
  confirmed: boolean;
  signature: string;
  elementCount: number;
  revision: number;
  confirmedAt: number;
}

export interface TableauBridgeFailureLogEntry {
  at: number;
  boardKey: string;
  phase: TableauGraphPhase;
  code: string;
  reason: string;
  elementCount: number;
  recoveredWithStandardVoice: boolean;
}

export interface BlockInteractionMetric {
  blockId: string;
  label: string;
  views: number;
  clicks: number;
  revisits: number;
  questionsAsked: number;
  lastInteractedAt: number;
}

export interface SavedTableauTourSession {
  boardKey: string;
  title: string;
  steps: EnrichedNarrationStep[];
  savedAt: number;
  visitedStepIds: string[];
  completed: boolean;
}

export interface TableauGraphSnapshot {
  phase: TableauGraphPhase;
  boardKey: string;
  boardRender: BoardRenderReceipt;
  steps: EnrichedNarrationStep[];
  currentIndex: number;
  /** Exact step index saved when the user interrupts mid-tour with a question */
  savedResumeIndex: number | null;
  visitedStepIds: string[];
  historyStack: number[];
  activeQuestion: string | null;
  activeAnswer: string | null;
  activeZoomScope: SemanticZoomScope;
  activeSpatialPan: number;
  spatialAudioEnabled: boolean;
  usingStandardFallback: boolean;
  fallbackReason: string | null;
  error: string | null;
  interactions: Record<string, BlockInteractionMetric>;
  viewedCount: number;
  revisitedCount: number;
  adaptiveHint: string | null;
  hasReplayableSession: boolean;
  failureCount: number;
}

const INTERACTIONS_STORAGE_KEY = "edulia_tableau_interactions_v1";
const SESSIONS_STORAGE_KEY = "edulia_tableau_tour_sessions_v1";
const FAILURE_LOG_STORAGE_KEY = "edulia_tableau_failure_log_v1";

/**
 * Strict transition lock table: prevents firing narration markers out of order
 * or before board memory render confirmation.
 */
const ALLOWED_TRANSITIONS: Record<TableauGraphPhase, Set<TableauGraphPhase>> = {
  idle: new Set(["awaiting_board_render", "board_ready", "planning", "error"]),
  awaiting_board_render: new Set(["board_ready", "idle", "error"]),
  board_ready: new Set([
    "planning",
    "fallback_standard",
    "awaiting_board_render",
    "idle",
    "error",
  ]),
  planning: new Set([
    "narrating",
    "fallback_standard",
    "awaiting_board_render",
    "idle",
    "error",
  ]),
  narrating: new Set([
    "narrating",
    "fallback_standard",
    "paused",
    "paused_for_question",
    "completed",
    "idle",
    "error",
  ]),
  fallback_standard: new Set([
    "fallback_standard",
    "narrating",
    "paused",
    "paused_for_question",
    "completed",
    "idle",
    "error",
  ]),
  paused: new Set([
    "narrating",
    "fallback_standard",
    "answering_question",
    "paused_for_question",
    "completed",
    "idle",
  ]),
  paused_for_question: new Set([
    "answering_question",
    "resuming",
    "narrating",
    "fallback_standard",
    "idle",
  ]),
  answering_question: new Set([
    "paused_for_question",
    "resuming",
    "narrating",
    "fallback_standard",
    "paused",
    "idle",
  ]),
  resuming: new Set(["narrating", "fallback_standard", "completed", "idle"]),
  completed: new Set([
    "planning",
    "narrating",
    "fallback_standard",
    "awaiting_board_render",
    "board_ready",
    "idle",
  ]),
  error: new Set(["idle", "awaiting_board_render", "board_ready", "planning", "fallback_standard"]),
};

function safeReadStorage<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function safeWriteStorage<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota
  }
}

export function getTableauFailureLog(): TableauBridgeFailureLogEntry[] {
  return safeReadStorage<TableauBridgeFailureLogEntry[]>(
    FAILURE_LOG_STORAGE_KEY,
    []
  );
}

/**
 * Build deterministic spoken steps directly from rendered board blocks & prose
 * when the audiovisual narration bridge fails (crash-free standard fallback).
 */
export function buildLocalStandardSteps(
  blocks: TableauNarrationBlockInput[],
  prose: string,
  lang: "fr" | "en" = "fr"
): EnrichedNarrationStep[] {
  const cleanProse = String(prose || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/<mark[^>]*>([\s\S]*?)<\/mark>/gi, "$1")
    .replace(/[#*_`>|~]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Split prose into crisp pedagogical sentences so fallback narration teaches the real subject
  const proseSentences = cleanProse
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 18);

  const annotationCycle: Array<"box" | "highlight" | "circle" | "underline"> = [
    "box",
    "highlight",
    "circle",
    "underline",
  ];
  const total = Math.max(1, blocks.length);
  const perBlock = Math.max(1, Math.ceil(proseSentences.length / total));

  const isGenericUiLabel = (lbl: string): boolean =>
    /^(?:bloc|zone|étape|élément|calcul\s*pas\s*[àa]\s*pas|légende|note|schéma)\b/i.test(lbl);

  const rawSteps: TableauNarrationStep[] = blocks.map((b, idx) => {
    const rawLabel = String(b.label || (lang === "en" ? `Point ${idx + 1}` : `Point ${idx + 1}`)).trim();
    const labelClean =
      rawLabel
        .replace(
          /^(?:\d+\.\s*)?(?:Schémas?\s*&\s*Structure|Mécanisme\s*&\s*Exemple|Explication\s*&\s*Principe|Exemple\s*pas\s*[àa]\s*pas|Approfondissement)\s*[—–-]\s*/i,
          ""
        )
        .trim() || rawLabel;
    const summaryClean = String(b.summary || "")
      .replace(/\[SMILES:[^\]]+\]/gi, " ")
      .replace(/^(?:Calcul\s*pas\s*[àa]\s*pas|Légende(?:\s*&\s*symboles)?)\s*[·:—–-]?\s*/i, "")
      .replace(/[#*_`>|~]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 600);
    const annotationStyle = annotationCycle[idx % annotationCycle.length];

    const startS = idx * perBlock;
    const assignedProse = proseSentences.slice(startS, startS + Math.max(2, perBlock)).join(" ").trim();

    let text: string;
    if (assignedProse && assignedProse.length >= 40) {
      text =
        summaryClean && !isGenericUiLabel(labelClean) && !assignedProse.toLowerCase().includes(labelClean.toLowerCase().slice(0, 14))
          ? `${assignedProse} En particulier ici, ${summaryClean}.`
          : assignedProse;
    } else if (lang === "en") {
      text =
        summaryClean ||
        (cleanProse ? cleanProse.slice(0, 380) : "Let's walk through how each physical quantity, species, or step directly determines the result.");
    } else {
      text =
        summaryClean ||
        (cleanProse
          ? cleanProse.slice(0, 380)
          : "Voyons concrètement comment chaque grandeur, espèce en jeu ou étape de raisonnement conduit au résultat exact.");
    }

    return {
      id: `std-${idx}-${b.id}`,
      targetId: b.id,
      zoneId: b.zoneId,
      label: labelClean.slice(0, 90),
      text,
      markTag: `<mark name="${b.id}"/>`,
      annotationStyle,
      bounds: b.bounds,
    };
  });

  return enrichNarrationSteps(rawSteps);
}

/**
 * Determine semantic zoom level based on step content & relative block size.
 */
export function computeSemanticZoomScope(
  step: TableauNarrationStep,
  allSteps: TableauNarrationStep[]
): { scope: SemanticZoomScope; detailHint: string } {
  const combined = `${step.label} ${step.text}`.toLowerCase();
  const area = Math.max(1, step.bounds.width * step.bounds.height);
  const maxArea = Math.max(
    area,
    ...allSteps.map((s) => Math.max(1, s.bounds.width * s.bounds.height))
  );
  const ratio = area / maxArea;

  if (
    /formule|équation|fraction|atome|molécule|calcul|indice|exposant|micro|détail/i.test(
      combined
    ) ||
    ratio < 0.24
  ) {
    return { scope: "micro", detailHint: "Zoom fin · détail clé" };
  }
  if (ratio < 0.48 || allSteps.length >= 5) {
    return { scope: "detail", detailHint: "Vue détaillée · bloc actif" };
  }
  if (
    /vue d'ensemble|résumé|global|conclusion|bilan|introduction/i.test(combined) ||
    ratio > 0.85
  ) {
    return { scope: "overview", detailHint: "Vue d'ensemble · structure" };
  }
  return { scope: "zone", detailHint: "Zoom zone · notion" };
}

/**
 * Map a block's horizontal center relative to the full board span onto stereo pan [-0.65, +0.65].
 */
export function computeSpatialPan(
  step: TableauNarrationStep,
  allSteps: TableauNarrationStep[]
): number {
  let minX = Infinity;
  let maxX = -Infinity;
  for (const s of allSteps) {
    if (s.bounds.x < minX) minX = s.bounds.x;
    if (s.bounds.x + s.bounds.width > maxX) maxX = s.bounds.x + s.bounds.width;
  }
  const span = maxX - minX;
  if (!Number.isFinite(span) || span < 40) return 0;
  const center = step.bounds.x + step.bounds.width / 2;
  const normalized = ((center - minX) / span) * 2 - 1;
  return Math.max(-0.65, Math.min(0.65, Number((normalized * 0.65).toFixed(2))));
}

export function enrichNarrationSteps(
  steps: TableauNarrationStep[]
): EnrichedNarrationStep[] {
  return steps.map((step) => {
    const { scope, detailHint } = computeSemanticZoomScope(step, steps);
    const spatialPan = computeSpatialPan(step, steps);
    return {
      ...step,
      zoomScope: scope,
      spatialPan,
      detailHint,
    };
  });
}

export function formatPanLabel(pan: number): string {
  if (pan <= -0.22) return "G";
  if (pan >= 0.22) return "D";
  return "C";
}

export class TableauStateGraph {
  private listeners = new Set<(snap: TableauGraphSnapshot) => void>();
  private phase: TableauGraphPhase = "idle";
  private boardKey = "default";
  private boardRender: BoardRenderReceipt = {
    confirmed: false,
    signature: "",
    elementCount: 0,
    revision: 0,
    confirmedAt: 0,
  };
  private steps: EnrichedNarrationStep[] = [];
  private currentIndex = -1;
  private savedResumeIndex: number | null = null;
  private visitedSet = new Set<string>();
  private historyStack: number[] = [];
  private activeQuestion: string | null = null;
  private activeAnswer: string | null = null;
  private spatialAudioEnabled = true;
  private usingStandardFallback = false;
  private pausedFromPhase: "narrating" | "fallback_standard" | "answering_question" | null = null;
  private fallbackReason: string | null = null;
  private error: string | null = null;
  private interactionsByBoard: Record<
    string,
    Record<string, BlockInteractionMetric>
  >;
  private sessionsByBoard: Record<string, SavedTableauTourSession>;
  private failureLog: TableauBridgeFailureLogEntry[];

  constructor() {
    this.interactionsByBoard = safeReadStorage(INTERACTIONS_STORAGE_KEY, {});
    this.sessionsByBoard = safeReadStorage(SESSIONS_STORAGE_KEY, {});
    this.failureLog = safeReadStorage(FAILURE_LOG_STORAGE_KEY, []);
  }

  /**
   * Strict finite-state transition lock. Rejects illegal transitions and logs them.
   */
  private transitionTo(next: TableauGraphPhase, context = ""): boolean {
    if (this.phase === next) return true;
    const allowed = ALLOWED_TRANSITIONS[this.phase];
    if (!allowed || !allowed.has(next)) {
      console.warn(
        `[TableauStateGraph] Transition verrouillée refusée: ${this.phase} -> ${next}${context ? ` (${context})` : ""}`
      );
      return false;
    }
    this.phase = next;
    return true;
  }

  public canStartNarration(): boolean {
    return this.boardRender.confirmed && this.boardRender.elementCount > 0;
  }

  public requestAwaitBoardRender(): void {
    this.boardRender = {
      ...this.boardRender,
      confirmed: false,
    };
    this.error = null;
    this.usingStandardFallback = false;
    this.fallbackReason = null;
    if (this.phase !== "idle" && this.phase !== "awaiting_board_render") {
      this.phase = "idle";
    }
    this.transitionTo("awaiting_board_render", "new-board-generation");
    this.emit();
  }

  /**
   * Called strictly by WhiteboardCanvas after engine.setDocument() has painted
   * the board elements into memory. Unlocks narration marker transitions.
   */
  public confirmBoardRendered(signature: string, elementCount: number): void {
    const nextRev = this.boardRender.revision + 1;
    this.boardRender = {
      confirmed: elementCount > 0,
      signature,
      elementCount,
      revision: nextRev,
      confirmedAt: Date.now(),
    };
    if (this.phase === "awaiting_board_render" && elementCount > 0) {
      this.transitionTo("board_ready", `rev=${nextRev}`);
    } else if (this.phase === "idle" && elementCount > 0) {
      this.transitionTo("board_ready", `rev=${nextRev}`);
    }
    this.emit();
  }

  public recordBridgeFailure(
    code: string,
    reason: string,
    recoveredWithStandardVoice: boolean
  ): void {
    const entry: TableauBridgeFailureLogEntry = {
      at: Date.now(),
      boardKey: this.boardKey,
      phase: this.phase,
      code,
      reason: String(reason || "").slice(0, 320),
      elementCount: this.boardRender.elementCount,
      recoveredWithStandardVoice,
    };
    console.warn(
      `[TableauStateGraph] Échec pont audiovisuel [${code}]: ${entry.reason}`
    );
    this.failureLog = [entry, ...this.failureLog].slice(0, 40);
    safeWriteStorage(FAILURE_LOG_STORAGE_KEY, this.failureLog);
    if (recoveredWithStandardVoice) {
      this.usingStandardFallback = true;
      this.fallbackReason = entry.reason;
    }
    this.emit();
  }

  public setBoardKey(key: string): void {
    const safeKey = key.trim().slice(0, 120) || "default";
    if (safeKey === this.boardKey) return;
    this.boardKey = safeKey;
    const saved = this.sessionsByBoard[safeKey];
    if ((this.phase === "idle" || this.phase === "board_ready") && saved?.steps?.length) {
      this.steps = saved.steps;
      this.visitedSet = new Set(saved.visitedStepIds || []);
    } else if (this.phase === "idle" || this.phase === "board_ready") {
      this.steps = [];
      this.visitedSet = new Set();
    }
    this.emit();
  }

  public subscribe(listener: (snap: TableauGraphSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getSnapshot(): TableauGraphSnapshot {
    const currentStep =
      this.currentIndex >= 0 && this.currentIndex < this.steps.length
        ? this.steps[this.currentIndex]
        : null;
    const boardMetrics = this.interactionsByBoard[this.boardKey] || {};
    const metricVals = Object.values(boardMetrics);
    const viewedCount = this.steps.filter((s) =>
      this.visitedSet.has(s.targetId)
    ).length;
    const revisitedCount = metricVals.filter((m) => m.revisits > 0).length;

    let adaptiveHint: string | null = null;
    const mostAsked = [...metricVals].sort(
      (a, b) => b.questionsAsked + b.revisits - (a.questionsAsked + a.revisits)
    )[0];
    if (mostAsked && (mostAsked.questionsAsked > 0 || mostAsked.revisits >= 2)) {
      adaptiveHint = `Rythme adapté · focus sur « ${mostAsked.label} »`;
    }

    return {
      phase: this.phase,
      boardKey: this.boardKey,
      boardRender: { ...this.boardRender },
      steps: this.steps,
      currentIndex: this.currentIndex,
      savedResumeIndex: this.savedResumeIndex,
      visitedStepIds: Array.from(this.visitedSet),
      historyStack: [...this.historyStack],
      activeQuestion: this.activeQuestion,
      activeAnswer: this.activeAnswer,
      activeZoomScope: currentStep?.zoomScope ?? "overview",
      activeSpatialPan: currentStep?.spatialPan ?? 0,
      spatialAudioEnabled: this.spatialAudioEnabled,
      usingStandardFallback: this.usingStandardFallback,
      fallbackReason: this.fallbackReason,
      error: this.error,
      interactions: { ...boardMetrics },
      viewedCount,
      revisitedCount,
      adaptiveHint,
      hasReplayableSession:
        this.steps.length > 0 ||
        Boolean(this.sessionsByBoard[this.boardKey]?.steps?.length),
      failureCount: this.failureLog.length,
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    this.listeners.forEach((cb) => {
      try {
        cb(snap);
      } catch {
        // ignore listener errors
      }
    });
  }

  private bumpMetric(
    blockId: string,
    label: string,
    field: "views" | "clicks" | "revisits" | "questionsAsked"
  ): void {
    if (!blockId) return;
    if (!this.interactionsByBoard[this.boardKey]) {
      this.interactionsByBoard[this.boardKey] = {};
    }
    const map = this.interactionsByBoard[this.boardKey];
    const existing = map[blockId] ?? {
      blockId,
      label: label.slice(0, 80),
      views: 0,
      clicks: 0,
      revisits: 0,
      questionsAsked: 0,
      lastInteractedAt: 0,
    };
    existing[field] += 1;
    existing.label = label.slice(0, 80) || existing.label;
    existing.lastInteractedAt = Date.now();
    map[blockId] = existing;
    safeWriteStorage(INTERACTIONS_STORAGE_KEY, this.interactionsByBoard);
  }

  private persistSession(title: string, completed: boolean): void {
    if (this.steps.length === 0) return;
    this.sessionsByBoard[this.boardKey] = {
      boardKey: this.boardKey,
      title: title.slice(0, 140),
      steps: this.steps,
      savedAt: Date.now(),
      visitedStepIds: Array.from(this.visitedSet),
      completed,
    };
    safeWriteStorage(SESSIONS_STORAGE_KEY, this.sessionsByBoard);
  }

  public toggleSpatialAudio(): void {
    this.spatialAudioEnabled = !this.spatialAudioEnabled;
    this.emit();
  }

  /**
   * Locked planning entry: refuses to advance if board is not confirmed in memory.
   */
  public startPlanning(): boolean {
    if (!this.canStartNarration()) {
      this.recordBridgeFailure(
        "BOARD_NOT_RENDERED",
        "En attente de confirmation mémoire du tableau avant le marqueur d'explication.",
        false
      );
      this.transitionTo("awaiting_board_render", "waiting-for-render-lock");
      this.emit();
      return false;
    }
    this.error = null;
    this.activeQuestion = null;
    this.activeAnswer = null;
    this.usingStandardFallback = false;
    this.fallbackReason = null;
    const ok = this.transitionTo("planning", "render-confirmed");
    this.emit();
    return ok;
  }

  public loadSteps(
    rawSteps: TableauNarrationStep[],
    title: string,
    useStandardFallback = false,
    fallbackReason?: string
  ): EnrichedNarrationStep[] {
    this.steps = enrichNarrationSteps(rawSteps);
    this.currentIndex = 0;
    this.savedResumeIndex = null;
    this.historyStack = [];
    this.activeQuestion = null;
    this.activeAnswer = null;
    this.error = null;
    this.usingStandardFallback = useStandardFallback;
    this.fallbackReason = fallbackReason ?? null;
    this.persistSession(title, false);
    this.emit();
    return this.steps;
  }

  public enterStep(
    index: number,
    isUserJump = false,
    fallbackMode = this.usingStandardFallback
  ): EnrichedNarrationStep | null {
    if (index < 0 || index >= this.steps.length) return null;
    const step = this.steps[index];
    const alreadySeen = this.visitedSet.has(step.targetId);
    this.visitedSet.add(step.targetId);

    if (this.currentIndex >= 0 && this.currentIndex !== index) {
      this.historyStack = [...this.historyStack.slice(-24), this.currentIndex];
    }
    this.currentIndex = index;
    const targetPhase: TableauGraphPhase = fallbackMode
      ? "fallback_standard"
      : "narrating";
    this.transitionTo(targetPhase, `step-${index + 1}`);
    this.activeQuestion = null;
    this.activeAnswer = null;
    this.error = null;

    this.bumpMetric(
      step.targetId,
      step.label,
      alreadySeen ? "revisits" : "views"
    );
    if (isUserJump) {
      this.bumpMetric(step.targetId, step.label, "clicks");
    }
    this.persistSession(step.label, false);
    this.emit();
    return step;
  }

  public recordBlockClick(blockId: string, label: string): void {
    this.bumpMetric(blockId, label, "clicks");
    this.emit();
  }

  public pause(): void {
    if (
      this.phase === "narrating" ||
      this.phase === "fallback_standard" ||
      this.phase === "answering_question"
    ) {
      this.pausedFromPhase = this.phase;
      this.transitionTo("paused", "user-pause");
      this.emit();
    }
  }

  public resumeInPlace(): boolean {
    if (this.phase !== "paused") return false;
    const target =
      this.pausedFromPhase ??
      (this.usingStandardFallback ? "fallback_standard" : "narrating");
    this.pausedFromPhase = null;
    const ok = this.transitionTo(target, "user-resume-in-place");
    this.emit();
    return ok;
  }

  public pauseForQuestion(question: string): number {
    const resumeIdx = this.currentIndex >= 0 ? this.currentIndex : 0;
    this.savedResumeIndex = resumeIdx;
    this.activeQuestion = question.trim();
    this.activeAnswer = null;
    this.transitionTo("paused_for_question", "mid-tour-question");
    const step = this.steps[resumeIdx];
    if (step) {
      this.bumpMetric(step.targetId, step.label, "questionsAsked");
    }
    this.emit();
    return resumeIdx;
  }

  public setAnsweringQuestion(): void {
    this.transitionTo("answering_question", "fetching-answer");
    this.emit();
  }

  public setQuestionAnswer(answer: string): void {
    this.activeAnswer = answer.trim();
    this.transitionTo("paused_for_question", "answer-ready");
    this.emit();
  }

  public beginResume(): number {
    const resumeIdx =
      this.savedResumeIndex !== null
        ? this.savedResumeIndex
        : this.currentIndex >= 0
          ? this.currentIndex
          : 0;
    this.savedResumeIndex = null;
    this.activeQuestion = null;
    this.activeAnswer = null;
    this.transitionTo("resuming", `resume-at-${resumeIdx}`);
    this.emit();
    return Math.max(0, Math.min(Math.max(0, this.steps.length - 1), resumeIdx));
  }

  public complete(title: string): void {
    this.transitionTo("completed", "tour-finished");
    this.savedResumeIndex = null;
    this.persistSession(title, true);
    this.emit();
  }

  public fail(message: string): void {
    this.recordBridgeFailure("TOUR_ERROR", message, false);
    this.phase = "error";
    this.error = message;
    this.emit();
  }

  public reset(): void {
    this.phase = this.canStartNarration() ? "board_ready" : "idle";
    this.currentIndex = -1;
    this.savedResumeIndex = null;
    this.activeQuestion = null;
    this.activeAnswer = null;
    this.error = null;
    this.emit();
  }

  public getReplayableSteps(): EnrichedNarrationStep[] {
    if (this.steps.length > 0) return this.steps;
    return this.sessionsByBoard[this.boardKey]?.steps ?? [];
  }
}
