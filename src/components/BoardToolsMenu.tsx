import { useEffect, useRef, useState } from "react";
import { ChevronDown, Wrench, type LucideIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";

export interface BoardTool {
  label: string;
  icon: LucideIcon;
  active?: boolean;
  onSelect: () => void;
}

/** Outils du tableau rangés sous un seul bouton, chacun avec son nom. */
export function BoardToolsMenu({
  tools,
  accentHex,
  bubbleClass,
}: {
  tools: BoardTool[];
  accentHex: string;
  bubbleClass: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer, true);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-semibold ${bubbleClass}`}
      >
        <Wrench aria-hidden="true" className="size-3.5" style={{ color: accentHex }} />
        Outils
        <ChevronDown aria-hidden="true" className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="absolute top-full right-0 z-50 max-sm:-right-24 mt-2 w-64 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] p-1.5 text-[var(--foreground)] shadow-2xl"
          >
            {tools.map(({ label, icon: Icon, active, onSelect }) => (
              <li key={label}>
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setOpen(false);
                    onSelect();
                  }}
                  className="flex min-h-10 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-left text-sm font-medium transition-colors hover:bg-[var(--surface-subtle)]"
                >
                  <Icon aria-hidden="true" className="size-4 shrink-0" style={{ color: accentHex }} />
                  {label}
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
