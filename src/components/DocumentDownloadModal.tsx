"use client";

import React, { useEffect, useState } from "react";
import { Check, Download, Loader2, X } from "lucide-react";
import { FileCard, type FormatFileProps } from "./ui/file-card-collections";
import {
  exportDocumentAsFormat,
  FORMAT_META,
  type ExportableDocument,
} from "../lib/documentExport";

interface DocumentDownloadModalProps {
  open: boolean;
  documentData: ExportableDocument | null;
  formats: FormatFileProps[];
  accentHex?: string;
  onClose: () => void;
}

export const DocumentDownloadModal: React.FC<DocumentDownloadModalProps> = ({
  open,
  documentData,
  formats,
  accentHex = "#ff8a4c",
  onClose,
}) => {
  const [downloadingFmt, setDownloadingFmt] = useState<FormatFileProps | null>(
    null
  );
  const [downloadedFmt, setDownloadedFmt] = useState<FormatFileProps | null>(
    null
  );
  const [lastFilename, setLastFilename] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setDownloadingFmt(null);
      setDownloadedFmt(null);
      setLastFilename(null);
      return;
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [open, onClose]);

  if (!open || !documentData) return null;

  const handleDownload = async (fmt: FormatFileProps) => {
    if (downloadingFmt) return;
    setDownloadingFmt(fmt);
    try {
      const fname = await exportDocumentAsFormat(documentData, fmt);
      setDownloadedFmt(fmt);
      setLastFilename(fname);
    } finally {
      setDownloadingFmt(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Télécharger ${documentData.title}`}
        onClick={(e) => e.stopPropagation()}
        className="no-scrollbar flex max-h-[88vh] w-full max-w-2xl flex-col gap-5 overflow-y-auto rounded-[24px] border border-[var(--border-strong)] bg-[var(--surface)] p-6 text-[var(--foreground)] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--foreground-muted)]">
              <Download className="size-3.5 shrink-0" style={{ color: accentHex }} />
              <span>{documentData.category || "Télécharger le document"}</span>
            </div>
            <h2 className="mt-1 truncate text-base font-semibold text-[var(--foreground)] sm:text-lg">
              {documentData.title}
            </h2>
            {documentData.subtitle && (
              <p className="mt-0.5 truncate text-xs text-[var(--foreground-muted)]">
                {documentData.subtitle}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre de téléchargement"
            className="cursor-pointer rounded-full p-1.5 text-[var(--foreground-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Context-Adapted FileCard Grid */}
        <div className="space-y-3">
          <p className="text-xs text-[var(--foreground-muted)]">
            Choisissez le format adapté à ce contenu pour lancer le téléchargement :
          </p>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {formats.map((fmt) => {
              const meta = FORMAT_META[fmt];
              const isBusy = downloadingFmt === fmt;
              const isDone = downloadedFmt === fmt;
              return (
                <button
                  key={fmt}
                  type="button"
                  disabled={Boolean(downloadingFmt)}
                  onClick={() => void handleDownload(fmt)}
                  style={
                    isDone
                      ? {
                          borderColor: accentHex,
                        }
                      : undefined
                  }
                  className="group flex cursor-pointer flex-col items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-4 text-center transition-all hover:-translate-y-0.5 hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)] disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2"
                >
                  <div className="transition-transform duration-150 group-hover:scale-105">
                    <FileCard formatFile={fmt} />
                  </div>

                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center justify-center gap-1 text-xs font-semibold text-[var(--foreground)]">
                      {isBusy ? (
                        <Loader2 className="size-3 animate-spin" />
                      ) : isDone ? (
                        <Check
                          className="size-3.5 shrink-0"
                          style={{ color: accentHex }}
                        />
                      ) : null}
                      <span>{meta.label}</span>
                    </div>
                    <div className="truncate text-[10.5px] text-[var(--foreground-faint)]">
                      {meta.hint}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Download Confirmation Bar */}
        {lastFilename && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-2.5 text-xs text-[var(--foreground)]"
          >
            <div className="flex min-w-0 items-center gap-2">
              <Check className="size-4 shrink-0" style={{ color: accentHex }} />
              <span className="truncate">
                Fichier téléchargé : <strong className="font-mono">{lastFilename}</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 cursor-pointer font-semibold hover:underline"
              style={{ color: accentHex }}
            >
              Terminer
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
