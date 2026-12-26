"use client";

import React, { useEffect, useState } from "react";
import { BookOpenText, HelpCircle } from "lucide-react";
import { type SidebarThemePalette } from "../types/sidebarTheme";
import { type ColorThemeMode } from "../types/themeMode";
import { FlashcardLogo } from "./SafelightSidebar";
import {
  FlashcardsStudio,
  type FlashcardsGenerationRequest,
} from "./FlashcardsStudio";
import { RevisionSheetsStudio } from "./RevisionSheetsStudio";
import { QuizStudio } from "./QuizStudio";
import { type QuizDeck } from "../types/learningSpace";

export type LearningZoneId = "flashcards" | "fiches" | "quiz";

interface LearningSpaceProps {
  themePalette?: SidebarThemePalette;
  themeMode?: ColorThemeMode;
  initialZone?: LearningZoneId;
  requestedZone?: { id: number; zone: LearningZoneId; quiz?: QuizDeck } | null;
  initialGenerationRequest?: FlashcardsGenerationRequest | null;
  onConsumeGenerationRequest?: () => void;
  onRequestAiFlashcards?: (preset?: {
    subjectName?: string;
    chapterTitle?: string;
    sourceText?: string;
  }) => void;
  onRequestAiFiche?: (preset?: {
    subjectName?: string;
    chapterTitle?: string;
    sourceText?: string;
  }) => void;
  onRequestAiQuiz?: (preset?: {
    subjectName?: string;
    chapterTitle?: string;
    sourceText?: string;
  }) => void;
  onOpenSubjectCourse?: (target: {
    subjectName: string;
    chapterTitle?: string;
    courseTitle?: string;
  }) => void;
  onAwardXp?: (amount: number) => void;
  onDecksCountChange?: (decksCount: number, dueCount: number) => void;
}

export function LearningSpace({
  themePalette,
  themeMode = "dark",
  initialZone = "flashcards",
  requestedZone,
  initialGenerationRequest,
  onConsumeGenerationRequest,
  onRequestAiFlashcards,
  onRequestAiFiche,
  onRequestAiQuiz,
  onOpenSubjectCourse,
  onAwardXp,
  onDecksCountChange,
}: LearningSpaceProps) {
  const [activeZone, setActiveZone] = useState<LearningZoneId>(initialZone);
  const [pendingQuizLaunch, setPendingQuizLaunch] = useState<{
    id: number;
    quiz: QuizDeck;
  } | null>(null);

  useEffect(() => {
    if (requestedZone?.zone) {
      setActiveZone(requestedZone.zone);
    }
    if (requestedZone?.quiz) {
      setPendingQuizLaunch({
        id: requestedZone.id,
        quiz: requestedZone.quiz,
      });
    }
  }, [requestedZone?.id, requestedZone?.zone, requestedZone?.quiz]);

  const zones: Array<{
    id: LearningZoneId;
    label: string;
    icon: React.ReactNode;
  }> = [
    {
      id: "flashcards",
      label: "Flashcards",
      icon: <FlashcardLogo size={16} strokeColor="currentColor" />,
    },
    {
      id: "fiches",
      label: "Fiches",
      icon: <BookOpenText className="size-4 shrink-0" />,
    },
    {
      id: "quiz",
      label: "Quiz",
      icon: <HelpCircle className="size-4 shrink-0" />,
    },
  ];

  // Always-visible icon + text zone switcher embedded into the single studio top bar
  const zoneSwitcher = (
    <nav
      aria-label="Zones de l'espace d'apprentissage"
      className="flex shrink-0 items-center gap-0.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--surface)] p-0.5"
    >
      {zones.map((zone) => {
        const active = activeZone === zone.id;
        return (
          <button
            key={zone.id}
            type="button"
            onClick={() => setActiveZone(zone.id)}
            aria-pressed={active}
            className={`inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-[9px] px-2.5 text-xs font-semibold whitespace-nowrap transition-colors ${
              active
                ? "bg-[var(--foreground)] text-[var(--background)] shadow-xs"
                : "text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
            }`}
          >
            {zone.icon}
            <span>{zone.label}</span>
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="relative flex h-full w-full flex-1 flex-col overflow-hidden bg-[var(--background)] text-[var(--foreground)]">
      {/* Single unified viewport — no separate "Espace d'apprentissage" title bar */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {activeZone === "flashcards" && (
          <FlashcardsStudio
            hideOuterHeader
            zoneSwitcher={zoneSwitcher}
            themePalette={themePalette}
            themeMode={themeMode}
            initialGenerationRequest={initialGenerationRequest}
            onConsumeGenerationRequest={onConsumeGenerationRequest}
            onRequestAiFlashcards={onRequestAiFlashcards}
            onOpenSubjectCourse={onOpenSubjectCourse}
            onOpenQuiz={(quiz) => {
              setPendingQuizLaunch({ id: Date.now(), quiz });
              setActiveZone("quiz");
            }}
            onAwardXp={onAwardXp}
            onDecksCountChange={onDecksCountChange}
          />
        )}

        {activeZone === "fiches" && (
          <RevisionSheetsStudio
            zoneSwitcher={zoneSwitcher}
            themePalette={themePalette}
            themeMode={themeMode}
            onRequestAiFiche={onRequestAiFiche}
            onAwardXp={onAwardXp}
          />
        )}

        {activeZone === "quiz" && (
          <QuizStudio
            zoneSwitcher={zoneSwitcher}
            themePalette={themePalette}
            themeMode={themeMode}
            requestedQuizLaunch={pendingQuizLaunch}
            onConsumeQuizLaunch={() => setPendingQuizLaunch(null)}
            onRequestAiQuiz={onRequestAiQuiz}
            onAwardXp={onAwardXp}
          />
        )}
      </div>
    </div>
  );
}

export default LearningSpace;
