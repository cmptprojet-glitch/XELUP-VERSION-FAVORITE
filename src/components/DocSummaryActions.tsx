"use client";

import React, { useState } from "react";
import {
  Check,
  ClipboardPaste,
  Copy,
  Pin,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";

const FEEDBACK_STORAGE_KEY = "xelup_doc_ai_actions_v1";

interface StoredActionState {
  feedback?: "like" | "dislike" | null;
  pinned?: boolean;
}

function readActionMap(): Record<string, StoredActionState> {
  try {
    const raw = localStorage.getItem(FEEDBACK_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, StoredActionState>;
  } catch {
    return {};
  }
}

function writeActionState(key: string, next: StoredActionState): void {
  try {
    const map = readActionMap();
    map[key] = next;
    localStorage.setItem(FEEDBACK_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export interface DocSummaryActionsProps {
  actionKey: string;
  text: string;
  accentHex: string;
  onPasteToNotes?: (text: string) => void;
  extra?: React.ReactNode;
}

export const DocSummaryActions: React.FC<DocSummaryActionsProps> = ({
  actionKey,
  text,
  accentHex,
  onPasteToNotes,
  extra,
}) => {
  const [state, setState] = useState<StoredActionState>(() => {
    const map = readActionMap();
    return map[actionKey] ?? {};
  });
  const [copied, setCopied] = useState(false);
  const [pasted, setPasted] = useState(false);

  const updateState = (patch: Partial<StoredActionState>) => {
    setState((prev) => {
      const next = { ...prev, ...patch };
      writeActionState(actionKey, next);
      return next;
    });
  };

  const handleCopy = () => {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    });
  };

  const handlePaste = () => {
    if (onPasteToNotes) {
      onPasteToNotes(text);
      setPasted(true);
      window.setTimeout(() => setPasted(false), 1600);
      return;
    }
    if (typeof navigator !== "undefined" && navigator.clipboard?.readText) {
      void navigator.clipboard.readText().then(() => {
        setPasted(true);
        window.setTimeout(() => setPasted(false), 1600);
      });
    }
  };

  return (
    <div
      role="toolbar"
      aria-label="Actions sur la synthèse"
      className="mt-2 flex flex-wrap items-center gap-1 border-t border-[var(--border-subtle)] pt-2"
    >
      <button
        type="button"
        onClick={handleCopy}
        title={copied ? "Copié" : "Copier"}
        aria-label="Copier"
        className="inline-flex size-7 cursor-pointer items-center justify-center rounded-lg text-[var(--foreground-muted)] transition-colors hover:bg-[var(--surface-elevated)] hover:text-[var(--foreground)]"
      >
        {copied ? (
          <Check className="size-3.5 text-emerald-500" />
        ) : (
          <Copy className="size-3.5" />
        )}
      </button>

      <button
        type="button"
        onClick={handlePaste}
        title={pasted ? "Collé dans Mes notes" : "Coller dans Mes notes"}
        aria-label="Coller dans Mes notes"
        className="inline-flex size-7 cursor-pointer items-center justify-center rounded-lg text-[var(--foreground-muted)] transition-colors hover:bg-[var(--surface-elevated)] hover:text-[var(--foreground)]"
      >
        {pasted ? (
          <Check className="size-3.5 text-emerald-500" />
        ) : (
          <ClipboardPaste className="size-3.5" />
        )}
      </button>

      <button
        type="button"
        onClick={() =>
          updateState({ feedback: state.feedback === "like" ? null : "like" })
        }
        aria-pressed={state.feedback === "like"}
        title="J'aime"
        aria-label="J'aime"
        className={`inline-flex size-7 cursor-pointer items-center justify-center rounded-lg transition-colors hover:bg-[var(--surface-elevated)] ${
          state.feedback === "like"
            ? "text-emerald-500"
            : "text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
        }`}
      >
        <ThumbsUp className="size-3.5" />
      </button>

      <button
        type="button"
        onClick={() =>
          updateState({
            feedback: state.feedback === "dislike" ? null : "dislike",
          })
        }
        aria-pressed={state.feedback === "dislike"}
        title="À améliorer"
        aria-label="À améliorer"
        className={`inline-flex size-7 cursor-pointer items-center justify-center rounded-lg transition-colors hover:bg-[var(--surface-elevated)] ${
          state.feedback === "dislike"
            ? "text-rose-500"
            : "text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
        }`}
      >
        <ThumbsDown className="size-3.5" />
      </button>

      <button
        type="button"
        onClick={() => updateState({ pinned: !state.pinned })}
        aria-pressed={Boolean(state.pinned)}
        title={state.pinned ? "Désépingler" : "Épingler"}
        aria-label={state.pinned ? "Désépingler" : "Épingler"}
        style={state.pinned ? { color: accentHex } : undefined}
        className="inline-flex size-7 cursor-pointer items-center justify-center rounded-lg text-[var(--foreground-muted)] transition-colors hover:bg-[var(--surface-elevated)] hover:text-[var(--foreground)]"
      >
        <Pin className={`size-3.5 ${state.pinned ? "fill-current" : ""}`} />
      </button>

      {extra && <div className="ml-auto flex flex-wrap items-center gap-1.5">{extra}</div>}
    </div>
  );
};
