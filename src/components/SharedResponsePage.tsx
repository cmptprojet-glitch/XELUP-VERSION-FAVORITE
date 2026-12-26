"use client";

import React, { useEffect, useRef, useState } from "react";
import { apiFetch } from "../lib/requestGuard";
import { toPng } from "html-to-image";
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  Loader2,
} from "lucide-react";
import { type SharedResponseSnapshot } from "../types/chat";
import { ScientificMarkdown } from "./ScientificMarkdown";
import { WhiteboardCanvas } from "./WhiteboardCanvas";
import { compileWhiteboardFromStream } from "../lib/whiteboard/whiteboard-compiler";

interface SharedResponsePageProps {
  shareId: string;
  initialSnapshot?: SharedResponseSnapshot | null;
  onBackToApp: () => void;
}

export const SharedResponsePage: React.FC<SharedResponsePageProps> = ({
  shareId,
  initialSnapshot = null,
  onBackToApp,
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const [snapshot, setSnapshot] = useState<SharedResponseSnapshot | null>(
    initialSnapshot
  );
  const [loading, setLoading] = useState(!initialSnapshot);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (initialSnapshot && initialSnapshot.id === shareId) {
      setSnapshot(initialSnapshot);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    apiFetch(`/api/shares/${encodeURIComponent(shareId)}`)
      .then(async (res) => {
        const data = (await res.json()) as {
          share?: SharedResponseSnapshot;
          error?: string;
        };
        if (!res.ok || !data.share) {
          throw new Error(data.error || "Réponse partagée introuvable.");
        }
        if (!cancelled) setSnapshot(data.share);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Impossible de charger cette réponse partagée."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [shareId, initialSnapshot]);

  const handleCopyLink = () => {
    if (typeof window === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard.writeText(window.location.href).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    });
  };

  const handleDownloadPng = async () => {
    if (snapshot?.screenshotDataUrl) {
      const link = document.createElement("a");
      link.download = `reponse-${shareId}.png`;
      link.href = snapshot.screenshotDataUrl;
      link.click();
      return;
    }
    if (!cardRef.current) return;
    try {
      const url = await toPng(cardRef.current, {
        backgroundColor: "#050507",
        pixelRatio: 2,
        cacheBust: true,
        skipFonts: true,
      });
      const link = document.createElement("a");
      link.download = `reponse-${shareId}.png`;
      link.href = url;
      link.click();
    } catch {
      // ignore fallback errors
    }
  };

  return (
    <div className="no-scrollbar flex h-screen w-full flex-col overflow-y-auto bg-black text-white">
      {/* Minimal Top Bar */}
      <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-white/[0.08] bg-black/90 px-4 py-3 backdrop-blur-md sm:px-8">
        <button
          type="button"
          onClick={onBackToApp}
          className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border border-white/12 bg-white/[0.05] px-3.5 text-xs font-medium text-white/90 transition-colors hover:bg-white/[0.12] whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="size-3.5" />
          <span>Retour au chat</span>
        </button>

        <div className="text-xs font-medium text-white/55 whitespace-nowrap shrink-0">
          Capture de réponse partagée
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleDownloadPng()}
            disabled={!snapshot}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.05] px-3.5 text-xs font-medium text-white/90 transition-colors hover:bg-white/[0.12] disabled:opacity-40 whitespace-nowrap"
          >
            <Download className="size-3.5" />
            <span>PNG</span>
          </button>
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-white px-3.5 text-xs font-semibold text-black transition-opacity hover:bg-white/90 whitespace-nowrap"
          >
            {copied ? (
              <>
                <Check className="size-3.5 text-emerald-700" />
                <span>Copié</span>
              </>
            ) : (
              <>
                <Copy className="size-3.5" />
                <span>Lien</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Single-Response Screenshot Card */}
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-start px-4 py-8 sm:px-8">
        {loading ? (
          <div className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-[#101013] px-5 py-4 text-sm text-white/70">
            <Loader2 className="size-4 animate-spin" />
            <span>Chargement de la capture partagée…</span>
          </div>
        ) : error || !snapshot ? (
          <div className="w-full max-w-lg rounded-2xl border border-red-500/30 bg-red-950/25 p-6 text-center">
            <div className="text-sm font-semibold text-red-200">
              {error || "Réponse introuvable."}
            </div>
            <button
              type="button"
              onClick={onBackToApp}
              className="mt-4 inline-flex h-9 cursor-pointer items-center gap-2 rounded-full bg-white px-4 text-xs font-semibold text-black"
            >
              Retour à l&apos;atelier
            </button>
          </div>
        ) : (
          <article
            ref={cardRef}
            className="w-full overflow-hidden rounded-[28px] border border-white/[0.12] bg-[#08080b] p-6 shadow-[0_28px_80px_-20px_rgba(255,138,76,0.18)] sm:p-8"
          >
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3.5 text-xs text-white/55">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-white">
                  Atelier Sciences
                </span>
                <span aria-hidden="true">·</span>
                <span>{snapshot.modelName}</span>
                {snapshot.elapsed ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{snapshot.elapsed}s</span>
                  </>
                ) : null}
              </div>
              <span className="font-mono text-[11px] tabular-nums">
                {new Date(snapshot.createdAt).toLocaleString("fr-FR", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            </div>

            {snapshot.promptText && (
              <div className="mb-5 rounded-2xl border border-white/[0.08] bg-[#161619] px-5 py-3.5 text-[15px] leading-relaxed text-white/92 whitespace-pre-wrap">
                {snapshot.promptText}
              </div>
            )}

            {(() => {
              const compiled = compileWhiteboardFromStream(
                snapshot.responseText,
                false
              );
              return (
                <>
                  {compiled.hasWhiteboard && (
                    <WhiteboardCanvas
                      value={compiled.document}
                      title={compiled.title || "Tableau explicatif"}
                      subtitle={compiled.subtitle}
                      readonly={true}
                      showToolbar={true}
                      themeMode="dark"
                      className="mb-5 w-full max-w-[760px]"
                    />
                  )}
                  <div className="text-[15.5px] leading-relaxed text-white/92">
                    <ScientificMarkdown content={compiled.prose} />
                  </div>
                </>
              );
            })()}

            {snapshot.imageDataUrl && (
              <img
                src={snapshot.imageDataUrl}
                alt="Illustration générée"
                referrerPolicy="no-referrer"
                className="mt-5 max-h-[420px] rounded-2xl border border-white/10 object-contain"
              />
            )}
          </article>
        )}
      </main>
    </div>
  );
};
