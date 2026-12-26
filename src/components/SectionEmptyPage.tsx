"use client";

import React from "react";
import { type SidebarThemePalette } from "../types/sidebarTheme";

export type WorkspacePageId =
  | "chat"
  | "tableau"
  | "overview"
  | "subjects"
  | "annals"
  | "schedule"
  | "tasks"
  | "analytics"
  | "levels"
  | "flashcards"
  | "profile";

interface SectionEmptyPageProps {
  pageId: Exclude<WorkspacePageId, "chat">;
  onBackToChat: () => void;
  themePalette?: SidebarThemePalette;
}

export const SectionEmptyPage: React.FC<SectionEmptyPageProps> = ({
  pageId,
  themePalette,
}) => {
  const edgeCss = themePalette
    ? themePalette.edgeRgb.replace(/ /g, ",")
    : "255,138,76";

  const isLevels = pageId === "levels";

  return (
    <section
      aria-label={pageId}
      className="relative h-full w-full flex-1 overflow-hidden bg-[var(--background)]"
    >
      {!isLevels && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-48 -right-32 h-[420px] w-[540px] rounded-full opacity-55 transition-colors duration-500"
          style={{
            background: `radial-gradient(closest-side, rgba(${edgeCss}, 0.08), transparent 72%)`,
          }}
        />
      )}
    </section>
  );
};
