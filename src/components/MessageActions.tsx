"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  Download,
  Flag,
  Loader2,
  Pin,
  RotateCcw,
  Share2,
  Square,
  ThumbsDown,
  ThumbsUp,
  Volume2,
} from "lucide-react";
import { type MessageFeedback } from "../types/chat";
import { type ColorThemeMode } from "../types/themeMode";
import {
  orchestrateVoiceSpeak,
  unlockBaseSpeechSynthesis,
  type OrchestratedVoiceHandle,
} from "../lib/voiceOrchestrator";
import { VoiceExplanationPlayer } from "./VoiceExplanationPlayer";

interface MessageActionsProps {
  messageId: string;
  text: string;
  isLatest: boolean;
  isStreaming: boolean;
  isZoneActive?: boolean;
  disabled?: boolean;
  feedback?: MessageFeedback;
  reportedReason?: string;
  pinned?: boolean;
  themeMode?: ColorThemeMode;
  accentRgb: string;
  onFeedback: (next: MessageFeedback) => void;
  onTogglePin?: () => void;
  onReload: () => void;
  onShare: () => void;
  onDownload?: () => void;
  onReport: (reason: string) => void;
}

const REPORT_REASONS = [
  "Erreur scientifique ou de calcul",
  "Réponse incomplète",
  "Schéma ou formule mal affiché",
  "Information hors sujet",
];

function stripMarkdownForSpeech(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, " Schéma ou bloc technique. ")
    .replace(/\$\$[\s\S]*?\$\$/g, " formule mathématique ")
    .replace(/\$([^$]+)\$/g, "$1")
    .replace(/\\ce\{([^}]+)\}/g, "$1")
    .replace(/\\pu\{([^}]+)\}/g, "$1")
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, "$1 sur $2")
    .replace(/[#*_`>|~]/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function ActionButton({
  label,
  active = false,
  activeColor,
  activeBg,
  isLight = false,
  disabled = false,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  activeColor?: string;
  activeBg?: string;
  isLight?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
      aria-pressed={active || undefined}
      title={label}
      style={
        active && activeColor
          ? {
              color: activeColor,
              backgroundColor:
                activeBg ??
                (isLight ? "rgba(18, 20, 26, 0.08)" : "rgba(255, 255, 255, 0.1)"),
            }
          : undefined
      }
      className={`group/btn relative flex size-9 cursor-pointer items-center justify-center rounded-xl transition-colors disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 ${
        isLight
          ? "text-[#12141a]/65 hover:bg-black/[0.07] hover:text-[#12141a] focus-visible:ring-black/25"
          : "text-white/65 hover:bg-white/[0.1] hover:text-white focus-visible:ring-white/30"
      }`}
    >
      <span aria-hidden="true" className="absolute -inset-1 sm:hidden" />
      {children}
      <span
        role="tooltip"
        className={`pointer-events-none absolute -top-8 left-1/2 z-30 -translate-x-1/2 rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap opacity-0 shadow-lg group-hover/btn:opacity-100 group-focus-visible/btn:opacity-100 ${
          isLight
            ? "border-black/10 bg-[#18191f] text-white"
            : "border-white/15 bg-[#121215] text-white/95"
        }`}
      >
        {label}
      </span>
    </button>
  );
}

export const MessageActions: React.FC<MessageActionsProps> = ({
  messageId,
  text,
  isLatest,
  isStreaming,
  isZoneActive = false,
  disabled = false,
  feedback = null,
  reportedReason,
  pinned = false,
  themeMode = "dark",
  accentRgb,
  onFeedback,
  onTogglePin,
  onReload,
  onShare,
  onDownload,
  onReport,
}) => {
  const isLight = themeMode === "light";
  const [copied, setCopied] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isLoadingSpeech, setIsLoadingSpeech] = useState(false);
  const [playerOpen, setPlayerOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const reportRef = useRef<HTMLDivElement>(null);
  const speechHandleRef = useRef<OrchestratedVoiceHandle | null>(null);
  const speechAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!reportOpen) return;
    const handleDown = (e: PointerEvent) => {
      if (!reportRef.current?.contains(e.target as Node)) {
        setReportOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setReportOpen(false);
    };
    window.addEventListener("pointerdown", handleDown);
    window.addEventListener("keydown", handleEsc);
    return () => {
      window.removeEventListener("pointerdown", handleDown);
      window.removeEventListener("keydown", handleEsc);
    };
  }, [reportOpen]);

  const stopReadAloud = () => {
    speechAbortRef.current?.abort();
    speechAbortRef.current = null;
    if (speechHandleRef.current) {
      speechHandleRef.current.stop();
      speechHandleRef.current = null;
    }
    setIsLoadingSpeech(false);
    setIsSpeaking(false);
  };

  useEffect(() => {
    return () => {
      speechAbortRef.current?.abort();
      speechAbortRef.current = null;
      if (speechHandleRef.current) {
        speechHandleRef.current.stop();
        speechHandleRef.current = null;
      }
    };
  }, []);

  if (isStreaming || !text.trim()) {
    return null;
  }

  const handleCopy = () => {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    });
  };

  const handleReadAloud = async () => {
    unlockBaseSpeechSynthesis();
    if (playerOpen || isSpeaking || isLoadingSpeech) {
      stopReadAloud();
      setPlayerOpen(false);
      return;
    }
    const spoken = stripMarkdownForSpeech(text);
    if (!spoken) return;
    setPlayerOpen(true);
    setIsSpeaking(true);
    void orchestrateVoiceSpeak;
  };

  const keepVisible = isZoneActive || reportOpen || playerOpen || copied;
  const visibilityClass = keepVisible
    ? "opacity-100 pointer-events-auto"
    : "opacity-0 pointer-events-none group-hover/message:opacity-100 group-hover/message:pointer-events-auto group-focus-within/message:opacity-100 group-focus-within/message:pointer-events-auto";

  return (
    <div
      role="toolbar"
      aria-label="Message actions"
      data-message-id={messageId}
      className={`relative mt-1.5 flex flex-wrap items-center gap-1.5 pt-0.5 transition-opacity duration-200 ${visibilityClass}`}
    >
      {/* Copy */}
      <ActionButton
        label={copied ? "Copié" : "Copier"}
        active={copied}
        activeColor="#34d399"
        isLight={isLight}
        onClick={handleCopy}
      >
        {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
      </ActionButton>

      {/* Like */}
      <ActionButton
        label="J'aime cette réponse"
        active={feedback === "like"}
        activeColor="#34d399"
        isLight={isLight}
        onClick={() => onFeedback(feedback === "like" ? null : "like")}
      >
        <ThumbsUp className="size-4" />
      </ActionButton>

      {/* Dislike */}
      <ActionButton
        label="Réponse à améliorer"
        active={feedback === "dislike"}
        activeColor="#fb7185"
        isLight={isLight}
        onClick={() => onFeedback(feedback === "dislike" ? null : "dislike")}
      >
        <ThumbsDown className="size-4" />
      </ActionButton>

      {/* Épingler la réponse */}
      {onTogglePin && (
        <ActionButton
          label={pinned ? "Désépingler la réponse" : "Épingler la réponse"}
          active={pinned}
          activeColor={isLight ? "#b45309" : "#fbbf24"}
          activeBg={
            isLight
              ? "rgba(245, 158, 11, 0.16)"
              : "rgba(251, 191, 36, 0.18)"
          }
          isLight={isLight}
          onClick={onTogglePin}
        >
          <Pin className={`size-4 ${pinned ? "fill-current" : ""}`} />
        </ActionButton>
      )}

      {/* Reload la réponse */}
      <ActionButton
        label="Régénérer la réponse"
        disabled={disabled}
        isLight={isLight}
        onClick={onReload}
      >
        <RotateCcw className="size-4" />
      </ActionButton>

      {/* Partager la réponse */}
      <ActionButton
        label="Partager la réponse"
        activeColor={`rgb(${accentRgb})`}
        isLight={isLight}
        onClick={onShare}
      >
        <Share2 className="size-4" />
      </ActionButton>

      {/* Télécharger la réponse */}
      {onDownload && (
        <ActionButton
          label="Télécharger / Exporter"
          activeColor={`rgb(${accentRgb})`}
          isLight={isLight}
          onClick={onDownload}
        >
          <Download className="size-4" />
        </ActionButton>
      )}

      {/* Read aloud + glowing explanation player */}
      <ActionButton
        label={
          playerOpen || isSpeaking
            ? "Arrêter la lecture"
            : "Lire à voix haute"
        }
        active={playerOpen || isSpeaking || isLoadingSpeech}
        activeColor={`rgb(${accentRgb})`}
        isLight={isLight}
        onClick={() => void handleReadAloud()}
      >
        {isLoadingSpeech ? (
          <Loader2 className="size-4 animate-spin" />
        ) : playerOpen || isSpeaking ? (
          <Square className="size-3.5 fill-current" />
        ) : (
          <Volume2 className="size-4" />
        )}
      </ActionButton>
      <VoiceExplanationPlayer
        open={playerOpen}
        title="Explication vocale"
        text={text}
        accentRgb={accentRgb}
        isLight={isLight}
        onClose={() => {
          setPlayerOpen(false);
          setIsSpeaking(false);
        }}
      />

      {/* Report problem */}
      <div ref={reportRef} className="relative">
        <ActionButton
          label={reportedReason ? `Signalé : ${reportedReason}` : "Signaler un problème"}
          active={Boolean(reportedReason) || reportOpen}
          activeColor="#fbbf24"
          isLight={isLight}
          onClick={() => setReportOpen((prev) => !prev)}
        >
          <Flag className="size-4" />
        </ActionButton>

        {reportOpen && (
          <div
            role="menu"
            aria-label="Motif du signalement"
            className={`absolute bottom-9 left-0 z-40 w-60 rounded-2xl border p-1.5 shadow-2xl ${
              isLight
                ? "border-black/12 bg-white text-[#12141a]"
                : "border-white/15 bg-[#131316] text-white"
            }`}
          >
            <div
              className={`px-2.5 py-1.5 text-[11px] font-medium ${
                isLight ? "text-[#525866]" : "text-white/55"
              }`}
            >
              Signaler un problème
            </div>
            {REPORT_REASONS.map((reason) => {
              const selected = reportedReason === reason;
              return (
                <button
                  key={reason}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onReport(reason);
                    setReportOpen(false);
                  }}
                  className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs transition-colors ${
                    selected
                      ? isLight
                        ? "bg-amber-500/15 text-amber-800"
                        : "bg-amber-400/15 text-amber-200"
                      : isLight
                        ? "text-[#12141a]/85 hover:bg-black/5 hover:text-[#12141a]"
                        : "text-white/85 hover:bg-white/[0.08] hover:text-white"
                  }`}
                >
                  <span>{reason}</span>
                  {selected && (
                    <Check
                      className={`size-3.5 ${
                        isLight ? "text-amber-600" : "text-amber-300"
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {reportedReason && (
        <span className="ml-2 text-[11px] text-amber-300/80">
          Signalé
        </span>
      )}
    </div>
  );
};
