"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Check,
  Compass,
  Copy,
  GitBranch,
  Layers,
  Loader2,
  Presentation,
  Sigma,
  Sparkles,
  Square,
  Volume2,
  X,
} from "lucide-react";
import { apiFetch } from "../lib/requestGuard";
import {
  dispatchOpenInTableau,
  resolveDisciplineProfile,
  type ExplainMode,
} from "../lib/pedagogicalEngine";
import {
  orchestrateVoiceSpeak,
  type OrchestratedVoiceHandle,
} from "../lib/voiceOrchestrator";
import { ScientificMarkdown } from "./ScientificMarkdown";
import type { ColorThemeMode } from "../types/themeMode";

interface SelectionExplainTooltipProps {
  themeMode?: ColorThemeMode;
  accentHex?: string;
}

interface MenuState {
  x: number;
  y: number;
  text: string;
  subject?: string;
  topic?: string;
}

interface TooltipState {
  x: number;
  y: number;
  selectedText: string;
  mode: ExplainMode;
  modeTitle: string;
  subject?: string;
  topic?: string;
  loading: boolean;
  explanation: string;
  error: string | null;
}

function clampPosition(
  x: number,
  y: number,
  width: number,
  height: number
): { left: number; top: number } {
  const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const left = Math.max(12, Math.min(vw - width - 12, x));
  const top = Math.max(12, Math.min(vh - height - 12, y));
  return { left, top };
}

function makeConciseTopic(text: string, fallback?: string): string {
  if (fallback && fallback.trim()) return fallback.trim();
  const singleLine = text.replace(/\s+/g, " ").trim();
  return singleLine.length > 60 ? `${singleLine.slice(0, 57)}…` : singleLine;
}

export const SelectionExplainTooltip: React.FC<SelectionExplainTooltipProps> = ({
  themeMode = "dark",
  accentHex = "#38bdf8",
}) => {
  const isLight = themeMode === "light";
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isSynthLoading, setIsSynthLoading] = useState(false);
  const [copiedTooltip, setCopiedTooltip] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const speechHandleRef = useRef<OrchestratedVoiceHandle | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const stopSpeech = useCallback(() => {
    ttsAbortRef.current?.abort();
    ttsAbortRef.current = null;
    if (speechHandleRef.current) {
      speechHandleRef.current.stop();
      speechHandleRef.current = null;
    }
    setIsSpeaking(false);
    setIsSynthLoading(false);
  }, []);

  const dismissTooltip = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    stopSpeech();
    setCopiedTooltip(false);
    setTooltip(null);
  }, [stopSpeech]);

  const copyPlainText = useCallback(async (raw: string) => {
    try {
      await navigator.clipboard.writeText(raw);
      return true;
    } catch {
      return false;
    }
  }, []);

  const speakText = useCallback(
    async (textToRead: string) => {
      const clean = textToRead.trim();
      if (!clean) return;
      if (isSpeaking || isSynthLoading) {
        stopSpeech();
        return;
      }
      stopSpeech();
      const ctrl = new AbortController();
      ttsAbortRef.current = ctrl;
      setIsSynthLoading(true);
      try {
        const handle = orchestrateVoiceSpeak({
          text: clean,
          signal: ctrl.signal,
          onStart: () => {
            if (!ctrl.signal.aborted) {
              setIsSynthLoading(false);
              setIsSpeaking(true);
            }
          },
          onFallback: () => {
            if (!ctrl.signal.aborted) {
              setIsSynthLoading(false);
              setIsSpeaking(true);
            }
          },
        });
        speechHandleRef.current = handle;
        await handle.done;
        if (speechHandleRef.current === handle) {
          speechHandleRef.current = null;
        }
        if (!ctrl.signal.aborted) {
          setIsSynthLoading(false);
          setIsSpeaking(false);
        }
      } catch {
        setIsSynthLoading(false);
        setIsSpeaking(false);
      }
    },
    [isSpeaking, isSynthLoading, stopSpeech]
  );

  const runExplain = useCallback(
    async (
      selectedText: string,
      x: number,
      y: number,
      mode: ExplainMode,
      modeTitle: string,
      subject?: string,
      topic?: string
    ) => {
      setMenu(null);
      abortRef.current?.abort();
      stopSpeech();
      setCopiedTooltip(false);
      const ctrl = new AbortController();
      abortRef.current = ctrl;

      setTooltip({
        x,
        y,
        selectedText,
        mode,
        modeTitle,
        subject,
        topic,
        loading: true,
        explanation: "",
        error: null,
      });

      try {
        const res = await apiFetch("/api/explain", {
          method: "POST",
          signal: ctrl.signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: selectedText,
            mode,
            subject,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || "Impossible d'expliquer cet extrait.");
        }
        const explanation = String(data?.explanation || "").trim();
        setTooltip((prev) =>
          prev
            ? {
                ...prev,
                loading: false,
                explanation: explanation || "Aucune explication disponible.",
              }
            : null
        );
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        setTooltip((prev) =>
          prev
            ? {
                ...prev,
                loading: false,
                error:
                  err instanceof Error
                    ? err.message
                    : "Erreur pendant l'explication.",
              }
            : null
        );
      }
    },
    [stopSpeech]
  );

  useEffect(() => {
    const handleContextMenu = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("[data-explain-ui]")) return;

      const selection = window.getSelection();
      const text = selection?.toString().trim() ?? "";
      if (text.length < 2) {
        setMenu(null);
        return;
      }

      const subjectContainer = target?.closest(
        "[data-edulia-subject]"
      ) as HTMLElement | null;
      const detectedSubject =
        subjectContainer?.getAttribute("data-edulia-subject") || undefined;
      const detectedTopic =
        subjectContainer?.getAttribute("data-edulia-topic") || undefined;

      e.preventDefault();
      setMenu({
        x: e.clientX,
        y: e.clientY,
        text: text.slice(0, 1400),
        subject: detectedSubject,
        topic: detectedTopic,
      });
    };

    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && menuRef.current.contains(e.target as Node)) return;
      setMenu(null);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenu(null);
        dismissTooltip();
      }
    };

    document.addEventListener("contextmenu", handleContextMenu);
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("contextmenu", handleContextMenu);
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [dismissTooltip]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      stopSpeech();
    };
  }, [stopSpeech]);

  const surfaceCls = isLight
    ? "border-black/12 bg-white/98 text-slate-900 shadow-[0_18px_46px_-12px_rgba(15,23,42,0.24)] backdrop-blur-xl"
    : "border-white/14 bg-[#141720]/98 text-white shadow-[0_20px_52px_-12px_rgba(0,0,0,0.9)] backdrop-blur-xl";
  const excerptCls = isLight
    ? "border-black/8 bg-slate-100/80 text-slate-700"
    : "border-white/10 bg-white/[0.04] text-white/75";
  const mutedCls = isLight ? "text-slate-500" : "text-white/60";
  const hoverCls = isLight ? "hover:bg-black/6" : "hover:bg-white/10";

  return (
    <>
      <AnimatePresence>
        {menu &&
          (() => {
            const pos = clampPosition(menu.x, menu.y, 248, 218);
            const profile = resolveDisciplineProfile(menu.subject);
            const hypothesesLabel =
              profile.key === "philo" ||
              profile.key === "hist_eco" ||
              profile.key === "law"
                ? "Thèse, Repères & Limites"
                : profile.key === "lang"
                  ? "Règle, Nuance & Pièges"
                  : "Hypothèses, Formules & Limites";

            return (
              <motion.div
                ref={menuRef}
                data-explain-ui="true"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.12 }}
                style={{ left: pos.left, top: pos.top }}
                className={`fixed z-[120] flex w-[248px] flex-col overflow-hidden rounded-2xl border p-1 ${surfaceCls}`}
                role="menu"
                aria-label="Actions pédagogiques sur la sélection"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() =>
                    void runExplain(
                      menu.text,
                      pos.left,
                      pos.top,
                      "dissect",
                      "Décortiquer pas à pas",
                      menu.subject,
                      menu.topic
                    )
                  }
                  className={`flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors ${hoverCls}`}
                >
                  <Layers className="size-3.5 shrink-0" style={{ color: accentHex }} />
                  <span>Décortiquer pas à pas</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() =>
                    void runExplain(
                      menu.text,
                      pos.left,
                      pos.top,
                      "schema",
                      "Schématiser & Légender",
                      menu.subject,
                      menu.topic
                    )
                  }
                  className={`flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors ${hoverCls}`}
                >
                  <GitBranch className="size-3.5 shrink-0" style={{ color: accentHex }} />
                  <span>Schématiser &amp; Légender</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() =>
                    void runExplain(
                      menu.text,
                      pos.left,
                      pos.top,
                      "hypotheses",
                      hypothesesLabel,
                      menu.subject,
                      menu.topic
                    )
                  }
                  className={`flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors ${hoverCls}`}
                >
                  {profile.key === "physics_chem" ||
                  profile.key === "math" ||
                  profile.key === "bio" ||
                  profile.key === "cs" ? (
                    <Sigma className="size-3.5 shrink-0" style={{ color: accentHex }} />
                  ) : (
                    <Compass className="size-3.5 shrink-0" style={{ color: accentHex }} />
                  )}
                  <span>{hypothesesLabel}</span>
                </button>
                <div className="my-0.5 h-px bg-black/10 dark:bg-white/10" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const snapshot = menu;
                    setMenu(null);
                    dismissTooltip();
                    const conciseTitle = makeConciseTopic(
                      snapshot.text,
                      snapshot.topic
                    );
                    dispatchOpenInTableau({
                      subject: snapshot.subject || "Général",
                      title: conciseTitle,
                      topic: conciseTitle,
                      prompt: `Explique pas à pas et schématise avec légendes complètes cet extrait :\n\n« ${snapshot.text} »`,
                      responseText: "",
                    });
                  }}
                  className={`flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors ${hoverCls}`}
                >
                  <Presentation className="size-3.5 shrink-0" style={{ color: accentHex }} />
                  <span>Envoyer au Tableau</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const textToCopy = menu.text;
                    setMenu(null);
                    void copyPlainText(textToCopy);
                  }}
                  className={`flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors ${hoverCls}`}
                >
                  <Copy className="size-3.5 shrink-0 opacity-75" />
                  <span>Copier la sélection</span>
                </button>
              </motion.div>
            );
          })()}
      </AnimatePresence>

      <AnimatePresence>
        {tooltip &&
          (() => {
            const pos = clampPosition(tooltip.x, tooltip.y, 500, 360);
            return (
              <motion.aside
                data-explain-ui="true"
                initial={{ opacity: 0, y: 6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.96 }}
                transition={{ duration: 0.16 }}
                style={{ left: pos.left, top: pos.top }}
                aria-label="Analyse pédagogique"
                className={`fixed z-[121] flex max-h-[72vh] w-[min(500px,calc(100vw-24px))] flex-col rounded-2xl border p-4 ${surfaceCls}`}
              >
                <div className="mb-2.5 flex shrink-0 items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <Sparkles
                      className="size-3.5 shrink-0"
                      style={{ color: accentHex }}
                    />
                    <span className="truncate text-xs font-bold">
                      {tooltip.modeTitle}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {!tooltip.loading && tooltip.explanation && (
                      <>
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await copyPlainText(tooltip.explanation);
                            if (ok) {
                              setCopiedTooltip(true);
                              window.setTimeout(() => setCopiedTooltip(false), 1600);
                            }
                          }}
                          title="Copier l'explication"
                          className={`inline-flex h-6 cursor-pointer items-center gap-1 rounded-lg px-2 text-[11px] font-semibold transition-colors ${hoverCls}`}
                        >
                          {copiedTooltip ? (
                            <Check className="size-3 text-emerald-500" />
                          ) : (
                            <Copy className="size-3 opacity-75" />
                          )}
                          <span>{copiedTooltip ? "Copié" : "Copier"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const snap = tooltip;
                            dismissTooltip();
                            const conciseTitle = makeConciseTopic(
                              snap.selectedText,
                              snap.topic
                            );
                            dispatchOpenInTableau({
                              subject: snap.subject || "Général",
                              title: conciseTitle,
                              topic: conciseTitle,
                              prompt: `Explique pas à pas et schématise avec légendes complètes cet extrait :\n\n« ${snap.selectedText} »\n\nRepères d'analyse :\n${snap.explanation.slice(0, 1100)}`,
                              responseText: "",
                            });
                          }}
                          title="Ouvrir sur le Tableau interactif"
                          className={`inline-flex h-6 cursor-pointer items-center gap-1 rounded-lg px-2 text-[11px] font-semibold transition-colors ${hoverCls}`}
                        >
                          <Presentation className="size-3" style={{ color: accentHex }} />
                          <span>Tableau</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void speakText(tooltip.explanation)}
                          title={
                            isSpeaking ? "Arrêter la lecture" : "Écouter l'explication"
                          }
                          aria-label={
                            isSpeaking ? "Arrêter la lecture" : "Écouter l'explication"
                          }
                          className={`inline-flex size-6 cursor-pointer items-center justify-center rounded-full transition-colors ${
                            isSpeaking
                              ? "bg-rose-500/20 text-rose-500"
                              : hoverCls
                          }`}
                        >
                          {isSynthLoading ? (
                            <Loader2 className="size-3 animate-spin" />
                          ) : isSpeaking ? (
                            <Square className="size-2.5 fill-current" />
                          ) : (
                            <Volume2 className="size-3.5" />
                          )}
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={dismissTooltip}
                      title="Fermer l'explication"
                      aria-label="Fermer l'explication"
                      className={`inline-flex size-6 cursor-pointer items-center justify-center rounded-full transition-colors ${hoverCls}`}
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                </div>

                <div
                  className={`mb-2.5 shrink-0 rounded-xl border px-2.5 py-1.5 text-[11px] leading-snug ${excerptCls}`}
                >
                  <span className="line-clamp-2">« {tooltip.selectedText} »</span>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto pr-1">
                  {tooltip.loading ? (
                    <div className={`flex items-center gap-2 py-3 text-xs ${mutedCls}`}>
                      <Loader2 className="size-3.5 animate-spin" style={{ color: accentHex }} />
                      <span>Analyse en cours…</span>
                    </div>
                  ) : tooltip.error ? (
                    <p className="text-xs leading-relaxed text-rose-500">
                      {tooltip.error}
                    </p>
                  ) : (
                    <div className="text-[13px] leading-relaxed [&_.katex-display]:overflow-x-auto [&_.katex-display]:py-1 [&_table]:block [&_table]:overflow-x-auto">
                      <ScientificMarkdown content={tooltip.explanation} />
                    </div>
                  )}
                </div>
              </motion.aside>
            );
          })()}
      </AnimatePresence>
    </>
  );
};

export default SelectionExplainTooltip;
