"use client";

import React, { useEffect, useRef, useState } from "react";
import { apiFetch } from "../lib/requestGuard";
import { toPng } from "html-to-image";
import {
  Camera,
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type SharedResponseSnapshot } from "../types/chat";
import { ScientificMarkdown } from "./ScientificMarkdown";

interface ShareResponseModalProps {
  open: boolean;
  promptText: string;
  responseText: string;
  modelName: string;
  elapsed?: number;
  imageDataUrl?: string;
  accentRgb: string;
  onClose: () => void;
  onCreatedShare: (share: SharedResponseSnapshot) => void;
  onOpenSharedPage: (shareId: string) => void;
}

export const ShareResponseModal: React.FC<ShareResponseModalProps> = ({
  open,
  promptText,
  responseText,
  modelName,
  elapsed,
  imageDataUrl,
  accentRgb,
  onClose,
  onCreatedShare,
  onOpenSharedPage,
}) => {
  const captureRef = useRef<HTMLDivElement>(null);
  const [shareId, setShareId] = useState<string | null>(null);
  const [pngUrl, setPngUrl] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onCreatedShareRef = useRef(onCreatedShare);
  onCreatedShareRef.current = onCreatedShare;

  useEffect(() => {
    if (!open) {
      setShareId(null);
      setPngUrl(null);
      setCopiedLink(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setIsGenerating(true);
    setError(null);

    const createSnapshot = async () => {
      // Wait briefly so KaTeX, SVG atoms, SMILES & Mermaid diagrams finish painting before capture
      await new Promise((r) => window.setTimeout(r, 420));
      if (cancelled) return;

      let generatedPng: string | undefined;
      if (captureRef.current) {
        try {
          generatedPng = await toPng(captureRef.current, {
            backgroundColor: "#050507",
            pixelRatio: 2,
            cacheBust: true,
            skipFonts: true,
          });
          if (!cancelled) setPngUrl(generatedPng);
        } catch {
          // Screenshot capture can fail on tainted canvases; page snapshot still works cleanly
        }
      }

      try {
        const res = await apiFetch("/api/shares", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            promptText,
            responseText,
            modelName,
            elapsed,
            imageDataUrl,
            screenshotDataUrl: generatedPng,
          }),
        });
        const data = (await res.json()) as {
          id?: string;
          share?: SharedResponseSnapshot;
          error?: string;
        };
        if (!res.ok || !data.id || !data.share) {
          throw new Error(data.error || "Impossible de créer la page partagée.");
        }
        if (!cancelled) {
          setShareId(data.id);
          onCreatedShareRef.current(data.share);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Impossible de créer le lien de partage."
          );
        }
      } finally {
        if (!cancelled) setIsGenerating(false);
      }
    };

    void createSnapshot();
    return () => {
      cancelled = true;
    };
  }, [open, promptText, responseText, modelName, elapsed, imageDataUrl]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const shareUrl =
    shareId && typeof window !== "undefined"
      ? `${window.location.origin}/?share=${encodeURIComponent(shareId)}`
      : "";

  const handleCopyLink = () => {
    if (!shareUrl || typeof navigator === "undefined" || !navigator.clipboard) {
      return;
    }
    void navigator.clipboard.writeText(shareUrl).then(() => {
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    });
  };

  const handleDownloadPng = async () => {
    let urlToDownload = pngUrl;
    if (!urlToDownload && captureRef.current) {
      try {
        urlToDownload = await toPng(captureRef.current, {
          backgroundColor: "#050507",
          pixelRatio: 2,
          cacheBust: true,
          skipFonts: true,
        });
        setPngUrl(urlToDownload);
      } catch {
        return;
      }
    }
    if (!urlToDownload) return;
    const link = document.createElement("a");
    link.download = `reponse-${shareId || "capture"}.png`;
    link.href = urlToDownload;
    link.click();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md sm:p-6"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: "spring", duration: 0.28, bounce: 0.08 }}
            onClick={(e) => e.stopPropagation()}
            style={{
              borderColor: `rgba(${accentRgb}, 0.28)`,
              boxShadow: `0 24px 70px -16px rgba(0,0,0,0.95), 0 0 38px -14px rgba(${accentRgb}, 0.22)`,
            }}
            className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-[28px] border bg-[#121215]"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
              <div className="flex items-center gap-2.5 text-sm">
                <Camera className="size-4 text-white/75" />
                <span className="font-semibold text-white">
                  Partager cette réponse
                </span>
                <span aria-hidden="true" className="text-white/25">·</span>
                <span className="text-xs text-white/50">
                  Capture de la requête et sa réponse uniquement
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer le partage"
                className="flex size-7 cursor-pointer items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-white/75 transition-colors hover:bg-white/15 hover:text-white"
              >
                <X className="size-3.5" />
              </button>
            </div>

            {/* Scrollable Snapshot Card Preview */}
            <div className="no-scrollbar flex-1 overflow-y-auto p-5">
              <div
                ref={captureRef}
                className="overflow-hidden rounded-[24px] border border-white/[0.12] bg-[#070709] p-5 sm:p-6"
                style={{
                  boxShadow: `inset 0 1px 0 rgba(255,255,255,0.12), 0 18px 40px -16px rgba(${accentRgb}, 0.16)`,
                }}
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3 text-xs text-white/55">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-white">
                      Atelier Sciences
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{modelName}</span>
                    {elapsed ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{elapsed}s</span>
                      </>
                    ) : null}
                  </div>
                  <span className="font-mono text-[11px] tabular-nums">
                    {new Date().toLocaleDateString("fr-FR", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })}
                  </span>
                </div>

                {promptText && (
                  <div className="mb-4 rounded-2xl border border-white/[0.08] bg-[#161619] px-4 py-3 text-sm leading-relaxed text-white/90 whitespace-pre-wrap">
                    {promptText}
                  </div>
                )}

                <div className="text-[15px] leading-relaxed text-white/90">
                  <ScientificMarkdown content={responseText} />
                </div>

                {imageDataUrl && (
                  <img
                    src={imageDataUrl}
                    alt="Illustration générée"
                    referrerPolicy="no-referrer"
                    className="mt-4 max-h-80 rounded-2xl border border-white/10 object-contain"
                  />
                )}
              </div>

              {error && (
                <div className="mt-3 rounded-xl border border-red-500/30 bg-red-950/30 px-3.5 py-2 text-xs text-red-200">
                  {error}
                </div>
              )}
            </div>

            {/* Footer Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] bg-[#0e0e11] px-5 py-3.5">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                {isGenerating ? (
                  <span className="inline-flex items-center gap-2 text-xs text-white/60">
                    <Loader2 className="size-3.5 animate-spin" />
                    <span>Génération de la capture et du lien…</span>
                  </span>
                ) : shareUrl ? (
                  <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white/75">
                    <span className="truncate font-mono">{shareUrl}</span>
                  </div>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleDownloadPng()}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3.5 text-xs font-medium text-white/90 transition-colors hover:bg-white/[0.14]"
                >
                  <Download className="size-3.5" />
                  <span>Capture PNG</span>
                </button>

                {shareId && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenSharedPage(shareId);
                    }}
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3.5 text-xs font-medium text-white/90 transition-colors hover:bg-white/[0.14]"
                  >
                    <ExternalLink className="size-3.5" />
                    <span>Ouvrir la page</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={!shareUrl}
                  onClick={handleCopyLink}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-white px-4 text-xs font-semibold text-black transition-opacity hover:bg-white/90 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {copiedLink ? (
                    <>
                      <Check className="size-3.5 text-emerald-700" />
                      <span>Lien copié</span>
                    </>
                  ) : (
                    <>
                      <Copy className="size-3.5" />
                      <span>Copier le lien</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
