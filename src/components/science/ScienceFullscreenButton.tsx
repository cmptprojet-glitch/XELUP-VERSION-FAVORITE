"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Maximize2, Minimize2, X } from "lucide-react";

export function useScienceFullscreen() {
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsFullscreen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isFullscreen]);

  return {
    isFullscreen,
    openFullscreen: () => setIsFullscreen(true),
    closeFullscreen: () => setIsFullscreen(false),
    toggleFullscreen: () => setIsFullscreen((v) => !v),
  };
}

export function ScienceFullscreenButton({
  isFullscreen,
  onClick,
  light = false,
}: {
  isFullscreen: boolean;
  onClick: () => void;
  light?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={isFullscreen ? "Quitter le plein écran" : "Plein écran"}
      aria-label={isFullscreen ? "Quitter le plein écran" : "Plein écran"}
      className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] font-medium transition-colors ${
        light
          ? "border-black/10 bg-black/[0.04] text-black/70 hover:bg-black/[0.08] hover:text-black"
          : "border-white/12 bg-white/[0.04] text-white/75 hover:bg-white/[0.1] hover:text-white"
      }`}
    >
      {isFullscreen ? <Minimize2 className="size-3" /> : <Maximize2 className="size-3" />}
      <span className="hidden sm:inline">{isFullscreen ? "Réduire" : "Plein écran"}</span>
    </button>
  );
}

export function ScienceFullscreenPortal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
}) {
  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title || "Vue plein écran"}
      className="fixed inset-0 z-[260] flex items-center justify-center bg-black/78 p-3 backdrop-blur-md sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-white/14 bg-[#0b0c10] p-4 shadow-2xl sm:p-6">
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer le plein écran"
          className="absolute top-3.5 right-3.5 z-10 inline-flex size-8 cursor-pointer items-center justify-center rounded-xl border border-white/14 bg-white/[0.06] text-white/80 transition-colors hover:bg-white/[0.14] hover:text-white"
        >
          <X className="size-4" />
        </button>
        <div className="min-h-0 flex-1 overflow-y-auto pr-1">{children}</div>
      </div>
    </div>,
    document.body
  );
}
