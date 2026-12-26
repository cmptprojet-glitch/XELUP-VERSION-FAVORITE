import { type AiStatusState } from "../components/AiStatus";
import { type FlashcardSourceLesson } from "./flashcards";

export type ThinkLevelId = "quick" | "balanced" | "deep" | "max" | "marathon";

export type MessageFeedback = "like" | "dislike" | null;

export interface AttachedFile {
  id: string;
  name: string;
  mimeType: string;
  dataUrl: string;
  base64: string;
}

export type WorkspaceAction =
  | {
      kind: "create_tasks";
      tasks: Array<{
        title: string;
        subject: string;
        description?: string;
        priority?: "low" | "medium" | "high";
        columnId?: "backlog" | "progress" | "review" | "done";
        dueDate?: string;
        assignedTimerMinutes?: number;
      }>;
    }
  | {
      kind: "schedule_slots";
      slots: Array<{
        name: string;
        date: string;
        time: string;
        endTime?: string;
        durationMinutes?: number;
        category?: string;
        tags?: string[];
        description?: string;
        color?: string;
      }>;
    }
  | {
      kind: "start_timer";
      task: string;
      durationMinutes: number;
      breakMinutes?: number;
      rounds?: number;
      soundId?: number;
      autoStart: boolean;
    }
  | {
      kind: "create_flashcards";
      title?: string;
      subject: string;
      chapter?: string;
      description?: string;
      difficulty?: "Fondamental" | "Intermédiaire" | "Avancé" | "Élite";
      algorithm?: "sm2" | "fsrs";
      colorClass?:
        | "green"
        | "orange"
        | "red"
        | "blue"
        | "purple"
        | "yellow"
        | "cyan";
      savedDeckId?: string;
      sourceLesson?: FlashcardSourceLesson;
      cards: Array<{
        type?:
          | "qa"
          | "qcm"
          | "true_false"
          | "ordering"
          | "matching"
          | "cloze"
          | "code_formula"
          | "advanced_study";
        front: string;
        back: string;
        options?: string[];
        correctIndex?: number;
        isTrue?: boolean;
        orderItems?: string[];
        pairs?: Array<{ left: string; right: string }>;
        codeOrFormula?: string;
        codeLanguage?: string;
        hint?: string;
        trap?: string;
      }>;
    }
  | {
      kind: "create_fiche";
      sheetId: string;
      title: string;
      subject: string;
      chapter?: string;
      level?: string;
      summary?: string;
      keyFormulas?: string[];
      sections?: Array<{ id: string; heading: string; content: string }>;
      traps?: string[];
      isAiGenerated?: boolean;
    }
  | {
      kind: "create_quiz";
      quizId: string;
      title: string;
      subject: string;
      chapter?: string;
      difficulty?: "Fondamental" | "Intermédiaire" | "Avancé";
      durationMinutes?: number;
      questionsCount: number;
      questions?: Array<Record<string, unknown>>;
    }
  | {
      kind: "save_document_summary";
      summaryId: string;
      title: string;
      subject: string;
      chapter?: string;
      sourceFileName?: string;
      summary: string;
      keyPoints: string[];
      keyFormulas?: string[];
      traps?: string[];
      savedSheetId?: string;
    };

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  attachments?: AttachedFile[];
  imageDataUrl?: string;
  error?: boolean;
  createdAt?: number;
  statusState?: AiStatusState;
  statusDetail?: string;
  elapsed?: number;
  feedback?: MessageFeedback;
  reportedReason?: string;
  pinned?: boolean;
  actions?: WorkspaceAction[];
  revealKind?: "flashcards" | "fiche" | "quiz";
  revealHolding?: boolean;
}

export interface ChatSession {
  id: string;
  title: string;
  modelId: string;
  thinkingLevel?: ThinkLevelId;
  messages: ChatMessage[];
  archived: boolean;
  pinned?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface SharedResponseSnapshot {
  id: string;
  promptText: string;
  responseText: string;
  modelName: string;
  elapsed?: number;
  createdAt: number;
  imageDataUrl?: string;
  screenshotDataUrl?: string;
}
