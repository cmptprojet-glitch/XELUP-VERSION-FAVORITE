"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Check,
  Eraser,
  FunctionSquare,
  Heading1,
  Heading2,
  Highlighter,
  Italic,
  Link,
  List,
  ListOrdered,
  Palette,
  Quote,
  Redo2,
  Strikethrough,
  Underline,
  Undo2,
  X,
} from "lucide-react";

export type ToolbarActionId =
  | "undo"
  | "redo"
  | "bold"
  | "italic"
  | "underline"
  | "strikethrough"
  | "h1"
  | "heading"
  | "bulletList"
  | "orderedList"
  | "quote"
  | "alignLeft"
  | "alignCenter"
  | "alignRight";

interface ToolbarButtonProps {
  icon: React.ComponentType<{ className?: string }>;
  isActive?: boolean;
  onClick: () => void;
  tooltip: string;
}

const ToolbarButton = ({
  icon: Icon,
  isActive = false,
  onClick,
  tooltip,
}: ToolbarButtonProps) => {
  const [showTooltip, setShowTooltip] = React.useState(false);

  return (
    <div className="relative">
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onClick}
        aria-label={tooltip}
        aria-pressed={isActive}
        className={`relative flex size-7.5 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-colors duration-150 hover:bg-[var(--surface-subtle)] ${
          isActive
            ? "bg-[var(--surface-elevated)] text-[var(--foreground)] ring-1 ring-[var(--border-strong)]"
            : "text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
        }`}
        onMouseEnter={() => setShowTooltip(true)}
        onMouseLeave={() => setShowTooltip(false)}
      >
        <Icon className="size-3.5" />
      </button>

      <AnimatePresence>
        {showTooltip && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0, transition: { duration: 0.14 } }}
            exit={{ opacity: 0, y: 4, transition: { duration: 0.1 } }}
            className="pointer-events-none absolute top-full left-1/2 z-[70] mt-1.5 -translate-x-1/2 whitespace-nowrap rounded-md border border-[var(--border-strong)] bg-[var(--foreground)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--background)] shadow-md"
          >
            {tooltip}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

const TEXT_COLOR_SWATCHES = [
  { label: "Noir", hex: "#12141a" },
  { label: "Corail", hex: "#e11d48" },
  { label: "Ambre", hex: "#d97706" },
  { label: "Émeraude", hex: "#059669" },
  { label: "Azur", hex: "#0284c7" },
  { label: "Violet", hex: "#7c3aed" },
];

const HIGHLIGHT_SWATCHES = [
  { label: "Jaune", hex: "#fef08a" },
  { label: "Menthe", hex: "#bbf7d0" },
  { label: "Ciel", hex: "#bae6fd" },
  { label: "Rose", hex: "#fecdd3" },
  { label: "Lavande", hex: "#e9d5ff" },
];

export interface ToolbarProps {
  onAction: (action: ToolbarActionId) => void;
  onInsertLink: (label: string, url: string) => void;
  onApplyColor: (hex: string) => void;
  onApplyHighlight: (hex: string) => void;
  onClearMarker?: () => void;
  onOpenMathModal: () => void;
  activeFormats?: Set<string>;
  activeAlign?: "left" | "center" | "right";
  mathOpen?: boolean;
  accentHex?: string;
  embedded?: boolean;
}

const Toolbar = ({
  onAction,
  onInsertLink,
  onApplyColor,
  onApplyHighlight,
  onClearMarker,
  onOpenMathModal,
  activeFormats,
  activeAlign,
  mathOpen = false,
  accentHex = "#ff8a4c",
  embedded = false,
}: ToolbarProps) => {
  const [textAlign, setTextAlign] = React.useState<"left" | "center" | "right">(
    "left"
  );
  const [localActiveFormats, setLocalActiveFormats] = React.useState<Set<string>>(
    () => new Set()
  );
  const resolvedFormats = activeFormats ?? localActiveFormats;
  const resolvedAlign = activeAlign ?? textAlign;
  const [openPopover, setOpenPopover] = React.useState<
    "link" | "color" | "highlight" | null
  >(null);
  const [linkLabel, setLinkLabel] = React.useState("");
  const [linkUrl, setLinkUrl] = React.useState("https://");
  const barRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!openPopover) return;
    const handleDown = (e: PointerEvent) => {
      if (!barRef.current?.contains(e.target as Node)) {
        setOpenPopover(null);
      }
    };
    window.addEventListener("pointerdown", handleDown);
    return () => window.removeEventListener("pointerdown", handleDown);
  }, [openPopover]);

  const pulseFormat = (format: ToolbarActionId) => {
    if (!activeFormats) {
      setLocalActiveFormats((prev) => {
        const next = new Set(prev);
        if (next.has(format)) next.delete(format);
        else next.add(format);
        return next;
      });
    }
    onAction(format);
  };

  return (
    <div ref={barRef} className="relative inline-flex max-w-full items-center">
      <div
        className={`flex flex-wrap items-center gap-0.5 ${
          embedded
            ? "px-0.5 py-0.5"
            : "rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-2 py-1 shadow-sm"
        }`}
      >
        <ToolbarButton
          icon={Undo2}
          onClick={() => onAction("undo")}
          tooltip="Annuler"
        />
        <ToolbarButton
          icon={Redo2}
          onClick={() => onAction("redo")}
          tooltip="Rétablir"
        />

        <span
          aria-hidden="true"
          className="mx-1 h-4 w-px bg-[var(--border-subtle)]"
        />

        <ToolbarButton
          icon={Bold}
          isActive={resolvedFormats.has("bold")}
          onClick={() => pulseFormat("bold")}
          tooltip="Gras"
        />
        <ToolbarButton
          icon={Italic}
          isActive={resolvedFormats.has("italic")}
          onClick={() => pulseFormat("italic")}
          tooltip="Italique"
        />
        <ToolbarButton
          icon={Underline}
          isActive={resolvedFormats.has("underline")}
          onClick={() => pulseFormat("underline")}
          tooltip="Souligner"
        />
        <ToolbarButton
          icon={Strikethrough}
          isActive={resolvedFormats.has("strikethrough")}
          onClick={() => pulseFormat("strikethrough")}
          tooltip="Barrer"
        />

        <span
          aria-hidden="true"
          className="mx-1 h-4 w-px bg-[var(--border-subtle)]"
        />

        <ToolbarButton
          icon={Heading1}
          isActive={resolvedFormats.has("h1")}
          onClick={() => pulseFormat("h1")}
          tooltip="Grand titre"
        />
        <ToolbarButton
          icon={Heading2}
          isActive={resolvedFormats.has("heading")}
          onClick={() => pulseFormat("heading")}
          tooltip="Titre de section"
        />
        <ToolbarButton
          icon={List}
          isActive={resolvedFormats.has("bulletList")}
          onClick={() => pulseFormat("bulletList")}
          tooltip="Liste à puces"
        />
        <ToolbarButton
          icon={ListOrdered}
          isActive={resolvedFormats.has("orderedList")}
          onClick={() => pulseFormat("orderedList")}
          tooltip="Liste numérotée"
        />
        <ToolbarButton
          icon={Quote}
          isActive={resolvedFormats.has("quote")}
          onClick={() => pulseFormat("quote")}
          tooltip="Encadré / Remarque"
        />
        <ToolbarButton
          icon={Link}
          isActive={openPopover === "link"}
          onClick={() =>
            setOpenPopover((prev) => (prev === "link" ? null : "link"))
          }
          tooltip="Insérer un lien"
        />

        <span
          aria-hidden="true"
          className="mx-1 h-4 w-px bg-[var(--border-subtle)]"
        />

        <ToolbarButton
          icon={Highlighter}
          isActive={openPopover === "highlight"}
          onClick={() =>
            setOpenPopover((prev) =>
              prev === "highlight" ? null : "highlight"
            )
          }
          tooltip="Surligner le texte"
        />
        <ToolbarButton
          icon={Palette}
          isActive={openPopover === "color"}
          onClick={() =>
            setOpenPopover((prev) => (prev === "color" ? null : "color"))
          }
          tooltip="Couleur du texte"
        />

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            setOpenPopover(null);
            onOpenMathModal();
          }}
          style={{
            borderColor: mathOpen ? accentHex : `${accentHex}55`,
            color: accentHex,
            backgroundColor: mathOpen ? `${accentHex}18` : undefined,
          }}
          className="mx-0.5 inline-flex h-7.5 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border bg-[var(--surface-subtle)] px-2.5 text-xs font-semibold whitespace-nowrap transition-opacity hover:opacity-85"
        >
          <FunctionSquare className="size-3.5" />
          <span>Formule math</span>
        </button>

        <span
          aria-hidden="true"
          className="mx-1 h-4 w-px bg-[var(--border-subtle)]"
        />

        <ToolbarButton
          icon={AlignLeft}
          isActive={resolvedAlign === "left"}
          onClick={() => {
            setTextAlign("left");
            onAction("alignLeft");
          }}
          tooltip="Aligner à gauche"
        />
        <ToolbarButton
          icon={AlignCenter}
          isActive={resolvedAlign === "center"}
          onClick={() => {
            setTextAlign("center");
            onAction("alignCenter");
          }}
          tooltip="Centrer"
        />
        <ToolbarButton
          icon={AlignRight}
          isActive={resolvedAlign === "right"}
          onClick={() => {
            setTextAlign("right");
            onAction("alignRight");
          }}
          tooltip="Aligner à droite"
        />
      </div>

      {/* Floating Popovers so top toolbar height never jumps */}
      <AnimatePresence>
        {openPopover === "link" && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="absolute top-full left-0 z-50 mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] p-2.5 shadow-2xl"
          >
            <input
              type="text"
              value={linkLabel}
              onChange={(e) => setLinkLabel(e.target.value)}
              placeholder="Libellé du lien"
              className="h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2.5 text-xs text-[var(--foreground)] focus:outline-none"
            />
            <input
              type="url"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="https://..."
              className="h-8 min-w-[180px] flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2.5 text-xs text-[var(--foreground)] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                if (!linkUrl.trim()) return;
                onInsertLink(
                  linkLabel.trim() || "Lien utile",
                  linkUrl.trim()
                );
                setLinkLabel("");
                setLinkUrl("https://");
                setOpenPopover(null);
              }}
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg bg-[var(--foreground)] px-3 text-xs font-semibold text-[var(--background)]"
            >
              <Check className="size-3.5" />
              <span>Ajouter</span>
            </button>
            <button
              type="button"
              onClick={() => setOpenPopover(null)}
              aria-label="Fermer"
              className="cursor-pointer rounded-lg p-1 text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)]"
            >
              <X className="size-3.5" />
            </button>
          </motion.div>
        )}

        {openPopover === "color" && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="absolute top-full left-1/2 z-50 mt-2 inline-flex -translate-x-1/2 items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 shadow-2xl"
          >
            <span className="text-[11px] font-medium whitespace-nowrap text-[var(--foreground-muted)]">
              Couleur :
            </span>
            {TEXT_COLOR_SWATCHES.map((sw) => (
              <button
                key={sw.hex}
                type="button"
                title={sw.label}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onApplyColor(sw.hex);
                  setOpenPopover(null);
                }}
                style={{ backgroundColor: sw.hex }}
                className="size-5 shrink-0 cursor-pointer rounded-full border border-black/15 transition-transform hover:scale-110"
              />
            ))}
          </motion.div>
        )}

        {openPopover === "highlight" && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="absolute top-full left-1/2 z-50 mt-2 inline-flex -translate-x-1/2 items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 shadow-2xl"
          >
            <span className="text-[11px] font-medium whitespace-nowrap text-[var(--foreground-muted)]">
              Surligner :
            </span>
            <div className="flex items-center gap-1.5">
              {HIGHLIGHT_SWATCHES.map((sw) => (
                <button
                  key={sw.hex}
                  type="button"
                  title={sw.label}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    onApplyHighlight(sw.hex);
                    setOpenPopover(null);
                  }}
                  style={{ backgroundColor: sw.hex }}
                  className="size-5 shrink-0 cursor-pointer rounded-full border border-black/20 transition-transform hover:scale-110"
                />
              ))}
            </div>

            {onClearMarker && (
              <button
                type="button"
                title="Retirer le surlignage"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onClearMarker();
                  setOpenPopover(null);
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2 py-1 text-[10.5px] font-medium text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
              >
                <Eraser className="size-3" />
                <span>Retirer</span>
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export { Toolbar };
export default Toolbar;
