"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Info, X } from "lucide-react";
import { type ColorThemeMode } from "../../types/themeMode";

export interface StudioInfoStat {
  label: string;
  value: string;
  hint?: string;
}

interface StudioInfoButtonProps {
  title?: string;
  items: StudioInfoStat[];
  themeMode?: ColorThemeMode;
  accentHex?: string;
}

export function StudioInfoButton({
  title = "Informations",
  items,
  themeMode = "dark",
  accentHex,
}: StudioInfoButtonProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; right: number }>({
    top: 64,
    right: 24,
  });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const isLight = themeMode === "light";

  const updatePosition = useCallback(() => {
    const btn = buttonRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const right = Math.max(12, window.innerWidth - rect.right);
    const top = Math.min(window.innerHeight - 280, rect.bottom + 8);
    setPos({ top, right });
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        popoverRef.current?.contains(target) ||
        buttonRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    const onResize = () => updatePosition();

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onResize, true);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onResize, true);
    };
  }, [open, updatePosition]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={title}
        aria-expanded={open}
        title={title}
        style={
          open && accentHex
            ? {
                borderColor: accentHex,
                color: accentHex,
              }
            : undefined
        }
        className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[11px] border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--foreground-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--foreground)]"
      >
        <Info className="size-4" />
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={title}
            style={{
              top: pos.top,
              right: pos.right,
              backgroundColor: isLight ? "#ffffff" : "#141418",
              borderColor: isLight ? "#e4e4e7" : "#27272e",
            }}
            className="fixed z-[210] w-[320px] max-w-[calc(100vw-24px)] rounded-2xl border p-4 shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--foreground)]">
                <Info
                  className="size-3.5"
                  style={accentHex ? { color: accentHex } : undefined}
                />
                <span>{title}</span>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Fermer"
                className="cursor-pointer rounded-md p-1 text-[var(--foreground-faint)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
              >
                <X className="size-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {items.map((kpi) => (
                <div
                  key={kpi.label}
                  style={{
                    backgroundColor: isLight ? "#f4f4f6" : "#1d1d24",
                    borderColor: isLight ? "#e4e4e7" : "#2a2a33",
                  }}
                  className="rounded-xl border p-3"
                >
                  <div className="text-[10.5px] font-medium text-[var(--foreground-muted)]">
                    {kpi.label}
                  </div>
                  <div className="mt-1 font-mono text-base font-semibold text-[var(--foreground)] tabular-nums">
                    {kpi.value}
                  </div>
                  {kpi.hint && (
                    <div className="mt-0.5 text-[10px] leading-snug text-[var(--foreground-faint)]">
                      {kpi.hint}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
