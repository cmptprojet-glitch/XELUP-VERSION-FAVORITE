"use client";

import React, { useEffect } from "react";
import { Trash2, X } from "lucide-react";

interface DeleteFileConfirmModalProps {
  open: boolean;
  fileName?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export const DeleteFileConfirmModal: React.FC<DeleteFileConfirmModalProps> = ({
  open,
  fileName,
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onCancel, open]);

  if (!open) return null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="delete-file-confirm-title"
      onClick={onCancel}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-5 text-[var(--foreground)] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400">
              <Trash2 className="size-4" />
            </div>
            <div>
              <h3
                id="delete-file-confirm-title"
                className="text-sm font-semibold text-[var(--foreground)]"
              >
                Êtes-vous sûr de vouloir supprimer le fichier ?
              </h3>
              {fileName && (
                <p className="mt-0.5 line-clamp-1 text-xs text-[var(--foreground-muted)]">
                  {fileName}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Fermer"
            className="cursor-pointer rounded-full p-1 text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="cursor-pointer rounded-xl border border-red-500/35 bg-red-500/8 px-4 py-2 text-xs font-bold text-red-600 transition-colors hover:bg-red-500/15 dark:text-red-500"
          >
            Non
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="cursor-pointer rounded-xl bg-[var(--foreground)] px-4 py-2 text-xs font-semibold text-[var(--background)] transition-opacity hover:opacity-90"
          >
            Oui
          </button>
        </div>
      </div>
    </div>
  );
};

export default DeleteFileConfirmModal;
