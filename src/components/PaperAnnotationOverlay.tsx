"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Circle,
  Highlighter,
  MessageSquarePlus,
  MousePointer,
  Redo2,
  Square,
  Strikethrough,
  Trash2,
  Underline,
  Undo2,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import {
  buildHandDrawnPdfStrokePath,
  loadPdfAnnotations,
  savePdfAnnotations,
  upsertOrRemodulateMark,
  type PdfAnnotation,
  type PdfNormalizedRect,
} from "../lib/pdfAnnotations";
import { type MarkType } from "./ui/kokonut-marker-text";

export type PaperAnnotTool = "cursor" | MarkType | "note";

export const PAPER_ANNOT_SWATCHES = [
  { label: "Jaune", hex: "#facc15" },
  { label: "Azur", hex: "#38bdf8" },
  { label: "Émeraude", hex: "#34d399" },
  { label: "Corail", hex: "#fb7185" },
  { label: "Orange", hex: "#f97316" },
  { label: "Violet", hex: "#a78bfa" },
];

export function usePaperAnnotations(
  documentKey: string,
  keyboardActive: boolean
) {
  const [annotOpen, setAnnotOpen] = useState(false);
  const [annotTool, setAnnotTool] = useState<PaperAnnotTool>("cursor");
  const [annotColor, setAnnotColor] = useState("#facc15");
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);

  const [history, setHistory] = useState<{
    past: PdfAnnotation[][];
    present: PdfAnnotation[];
    future: PdfAnnotation[][];
  }>(() => ({
    past: [],
    present: loadPdfAnnotations(documentKey),
    future: [],
  }));

  const prevKeyRef = useRef(documentKey);
  useEffect(() => {
    if (prevKeyRef.current !== documentKey) {
      prevKeyRef.current = documentKey;
      setHistory({
        past: [],
        present: loadPdfAnnotations(documentKey),
        future: [],
      });
      setActiveNoteId(null);
    }
  }, [documentKey]);

  const resetForDocument = useCallback((key: string) => {
    prevKeyRef.current = key;
    setHistory({
      past: [],
      present: loadPdfAnnotations(key),
      future: [],
    });
    setActiveNoteId(null);
  }, []);

  useEffect(() => {
    if (!documentKey) return;
    savePdfAnnotations(documentKey, history.present);
  }, [documentKey, history.present]);

  const commitAnnotations = useCallback(
    (updater: (current: PdfAnnotation[]) => PdfAnnotation[]) => {
      setHistory((prev) => {
        const nextPresent = updater(prev.present);
        if (nextPresent === prev.present) return prev;
        return {
          past: [...prev.past.slice(-60), prev.present],
          present: nextPresent,
          future: [],
        };
      });
    },
    []
  );

  // Silent update for note text typing so each keystroke doesn't spam undo history
  const updateNoteText = useCallback((id: string, nextText: string) => {
    setHistory((prev) => ({
      ...prev,
      present: prev.present.map((item) =>
        item.id === id && item.kind === "note" ? { ...item, text: nextText } : item
      ),
    }));
  }, []);

  const [remodulatedToast, setRemodulatedToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const addMark = useCallback(
    (markType: MarkType, color: string, rects: PdfNormalizedRect[]) => {
      if (rects.length === 0) return;
      let wasRemodulated = false;
      commitAnnotations((curr) => {
        const result = upsertOrRemodulateMark(curr, {
          idPrefix: "doc-mark",
          pageNumber: 1,
          markType,
          color,
          rects,
        });
        wasRemodulated = result.remodulated;
        return result.nextAnnotations;
      });
      if (wasRemodulated) {
        setRemodulatedToast("Zone déjà annotée · ajustée");
        if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = window.setTimeout(
          () => setRemodulatedToast(null),
          1900
        );
      }
    },
    [commitAnnotations]
  );

  const addNote = useCallback(
    (xPct: number, yPct: number, color: string) => {
      const id = `doc-note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      commitAnnotations((curr) => [
        ...curr,
        {
          id,
          kind: "note",
          pageNumber: 1,
          xPct: Math.min(94, Math.max(4, xPct)),
          yPct: Math.min(94, Math.max(4, yPct)),
          color,
          text: "",
          createdAt: Date.now(),
        },
      ]);
      setActiveNoteId(id);
    },
    [commitAnnotations]
  );

  const deleteAnnotation = useCallback(
    (id: string) => {
      commitAnnotations((curr) => curr.filter((item) => item.id !== id));
      setActiveNoteId((prev) => (prev === id ? null : prev));
    },
    [commitAnnotations]
  );

  const clearAll = useCallback(() => {
    commitAnnotations((curr) => (curr.length === 0 ? curr : []));
    setActiveNoteId(null);
  }, [commitAnnotations]);

  const undo = useCallback(() => {
    setHistory((prev) => {
      if (prev.past.length === 0) return prev;
      const previous = prev.past[prev.past.length - 1];
      return {
        past: prev.past.slice(0, -1),
        present: previous,
        future: [prev.present, ...prev.future.slice(0, 60)],
      };
    });
  }, []);

  const redo = useCallback(() => {
    setHistory((prev) => {
      if (prev.future.length === 0) return prev;
      const next = prev.future[0];
      return {
        past: [...prev.past.slice(-60), prev.present],
        present: next,
        future: prev.future.slice(1),
      };
    });
  }, []);

  const toggleAnnotMode = useCallback(() => {
    setAnnotOpen((prev) => {
      const next = !prev;
      setAnnotTool(next ? "highlight" : "cursor");
      return next;
    });
  }, []);

  // Keyboard shortcuts: Ctrl+Z / Cmd+Z (undo) and Ctrl+Y / Cmd+Shift+Z (redo)
  useEffect(() => {
    if (!keyboardActive) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === "z" && !e.shiftKey) {
        if (history.past.length > 0) {
          e.preventDefault();
          undo();
        }
      } else if (key === "y" || (key === "z" && e.shiftKey)) {
        if (history.future.length > 0) {
          e.preventDefault();
          redo();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [history.future.length, history.past.length, keyboardActive, redo, undo]);

  return {
    annotOpen,
    setAnnotOpen,
    annotTool,
    setAnnotTool,
    annotColor,
    setAnnotColor,
    activeNoteId,
    setActiveNoteId,
    annotations: history.present,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    undo,
    redo,
    clearAll,
    deleteAnnotation,
    updateNoteText,
    addMark,
    addNote,
    toggleAnnotMode,
    resetForDocument,
    remodulatedToast,
  };
}

function collectSelectionRectsRelativeToHost(
  host: HTMLElement
): PdfNormalizedRect[] {
  const cRect = host.getBoundingClientRect();
  if (cRect.width <= 0 || cRect.height <= 0) return [];
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
    return [];
  }
  const range = selection.getRangeAt(0);
  if (
    !host.contains(range.startContainer) &&
    !host.contains(range.endContainer) &&
    !range.intersectsNode(host)
  ) {
    return [];
  }

  const rawRects: DOMRect[] = [];
  try {
    const ancestor =
      range.commonAncestorContainer.nodeType === Node.TEXT_NODE
        ? range.commonAncestorContainer.parentNode ?? host
        : range.commonAncestorContainer;

    const walker = document.createTreeWalker(
      ancestor,
      NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
      {
        acceptNode(node) {
          if (node instanceof HTMLElement) {
            if (node.dataset.docAnnotUi === "true") {
              return NodeFilter.FILTER_REJECT;
            }
            if (node.classList.contains("katex")) {
              return range.intersectsNode(node)
                ? NodeFilter.FILTER_ACCEPT
                : NodeFilter.FILTER_REJECT;
            }
            return NodeFilter.FILTER_SKIP;
          }
          if (node.nodeType === Node.TEXT_NODE) {
            if (!node.textContent || !node.textContent.trim()) {
              return NodeFilter.FILTER_REJECT;
            }
            const parentEl = node.parentElement;
            if (parentEl?.closest("[data-doc-annot-ui='true']")) {
              return NodeFilter.FILTER_REJECT;
            }
            if (parentEl?.closest(".katex")) {
              return NodeFilter.FILTER_REJECT;
            }
            return range.intersectsNode(node)
              ? NodeFilter.FILTER_ACCEPT
              : NodeFilter.FILTER_REJECT;
          }
          return NodeFilter.FILTER_SKIP;
        },
      }
    );

    let current: Node | null = walker.currentNode;
    // Handle single text node selection where commonAncestor IS the text node
    if (ancestor.nodeType === Node.TEXT_NODE || ancestor === range.startContainer) {
      if (
        range.startContainer.nodeType === Node.TEXT_NODE &&
        range.startContainer.textContent?.trim()
      ) {
        const sub = document.createRange();
        sub.setStart(range.startContainer, range.startOffset);
        sub.setEnd(
          range.endContainer,
          range.endContainer === range.startContainer
            ? range.endOffset
            : range.startContainer.textContent.length
        );
        rawRects.push(...Array.from(sub.getClientRects()));
      }
    }

    while ((current = walker.nextNode())) {
      if (!host.contains(current)) continue;
      if (current instanceof HTMLElement && current.classList.contains("katex")) {
        rawRects.push(current.getBoundingClientRect());
        continue;
      }
      if (current.nodeType === Node.TEXT_NODE) {
        const len = current.textContent?.length ?? 0;
        if (len === 0) continue;
        const startOffset =
          current === range.startContainer ? range.startOffset : 0;
        const endOffset =
          current === range.endContainer ? range.endOffset : len;
        if (endOffset <= startOffset) continue;
        const sub = document.createRange();
        sub.setStart(current, startOffset);
        sub.setEnd(current, endOffset);
        rawRects.push(...Array.from(sub.getClientRects()));
      }
    }
  } catch {
    // Fallback below if TreeWalker fails
  }

  // Verification pass: also guarantee the overall range bounds are represented if fragments missed a word
  try {
    const rangeFallbackRects = Array.from(range.getClientRects());
    if (rawRects.length === 0 && rangeFallbackRects.length > 0) {
      rawRects.push(...rangeFallbackRects);
    }
  } catch {
    // ignore
  }

  const valid = rawRects.filter(
    (r) =>
      r.width >= 1.5 &&
      r.height >= 4 &&
      r.bottom > cRect.top &&
      r.top < cRect.bottom &&
      r.right > cRect.left &&
      r.left < cRect.right
  );
  if (valid.length === 0) return [];

  // Merge ALL fragments on the exact same line so full phrases receive ONE continuous centered mark
  const sorted = [...valid].sort((a, b) => a.top - b.top || a.left - b.left);
  const merged: Array<{
    left: number;
    top: number;
    right: number;
    bottom: number;
  }> = [];

  for (const r of sorted) {
    const rHeight = r.bottom - r.top;
    const match = merged.find((box) => {
      const boxHeight = box.bottom - box.top;
      const overlapY =
        Math.min(box.bottom, r.bottom) - Math.max(box.top, r.top);
      const minH = Math.min(boxHeight, rHeight);
      const sameLineByOverlap = minH > 0 && overlapY >= minH * 0.35;
      const rMidY = (r.top + r.bottom) / 2;
      const bMidY = (box.top + box.bottom) / 2;
      const sameLineByCenter = Math.abs(rMidY - bMidY) <= Math.max(boxHeight, rHeight) * 0.55;
      return (sameLineByOverlap || sameLineByCenter) && r.left <= box.right + 48;
    });
    if (match) {
      match.left = Math.min(match.left, r.left);
      match.top = Math.min(match.top, r.top);
      match.right = Math.max(match.right, r.right);
      match.bottom = Math.max(match.bottom, r.bottom);
    } else {
      merged.push({
        left: r.left,
        top: r.top,
        right: r.right,
        bottom: r.bottom,
      });
    }
  }

  return merged
    .map((box) => {
      const xPct = Math.max(0, ((box.left - cRect.left) / cRect.width) * 100);
      const yPct = Math.max(0, ((box.top - cRect.top) / cRect.height) * 100);
      const wPct = Math.min(
        100 - xPct,
        ((box.right - box.left) / cRect.width) * 100
      );
      const hPct = Math.min(
        100 - yPct,
        ((box.bottom - box.top) / cRect.height) * 100
      );
      return { xPct, yPct, wPct, hPct };
    })
    .filter((r) => r.wPct >= 0.3 && r.hPct >= 0.25);
}

interface PaperAnnotationLayerProps {
  paperRef?: React.RefObject<HTMLDivElement | null>;
  annotOpen: boolean;
  annotTool: PaperAnnotTool;
  annotColor: string;
  annotations: PdfAnnotation[];
  activeNoteId: string | null;
  setActiveNoteId: React.Dispatch<React.SetStateAction<string | null>>;
  onAddMark: (markType: MarkType, color: string, rects: PdfNormalizedRect[]) => void;
  onAddNote: (xPct: number, yPct: number, color: string) => void;
  onDeleteAnnotation: (id: string) => void;
  onUpdateNoteText: (id: string, nextText: string) => void;
  children: React.ReactNode;
}

export const PaperAnnotationLayer: React.FC<PaperAnnotationLayerProps> = ({
  annotOpen,
  annotTool,
  annotColor,
  annotations,
  activeNoteId,
  setActiveNoteId,
  onAddMark,
  onAddNote,
  onDeleteAnnotation,
  onUpdateNoteText,
  children,
}) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const [hoveredNoteId, setHoveredNoteId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [dragState, setDragState] = useState<{
    startClientX: number;
    startClientY: number;
    startXPct: number;
    startYPct: number;
    currXPct: number;
    currYPct: number;
    pointerType: string;
    liveRects: PdfNormalizedRect[];
  } | null>(null);

  const dragRef = useRef(dragState);
  dragRef.current = dragState;

  const isInteractiveAnnot = annotTool !== "cursor";

  const pointToHostPct = useCallback((clientX: number, clientY: number) => {
    const host = hostRef.current;
    if (!host) return null;
    const rect = host.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      xPct: Math.max(
        0,
        Math.min(100, ((clientX - rect.left) / rect.width) * 100)
      ),
      yPct: Math.max(
        0,
        Math.min(100, ((clientY - rect.top) / rect.height) * 100)
      ),
    };
  }, []);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (
        !isInteractiveAnnot ||
        !e.isPrimary ||
        (e.pointerType === "mouse" && e.button !== 0)
      ) {
        return;
      }
      const targetEl = e.target as HTMLElement | null;
      if (targetEl?.closest("[data-doc-annot-ui='true']")) return;
      const pt = pointToHostPct(e.clientX, e.clientY);
      if (!pt) return;

      const isTouchOrPen = e.pointerType !== "mouse";
      if (annotTool === "note" || isTouchOrPen) {
        e.preventDefault();
      }
      if (isTouchOrPen) {
        try {
          e.currentTarget.setPointerCapture?.(e.pointerId);
        } catch {
          // ignore
        }
      } else {
        // Clear stale text selection before native mouse drag starts
        try {
          window.getSelection()?.removeAllRanges();
        } catch {
          // ignore
        }
      }

      setDragState({
        startClientX: e.clientX,
        startClientY: e.clientY,
        startXPct: pt.xPct,
        startYPct: pt.yPct,
        currXPct: pt.xPct,
        currYPct: pt.yPct,
        pointerType: e.pointerType || "mouse",
        liveRects: [],
      });
    },
    [annotTool, isInteractiveAnnot, pointToHostPct]
  );

  // Track pointer move & pointerup on window during drag so selection stays synced even outside text bounds
  useEffect(() => {
    if (!dragState) return;

    const handleWindowMove = (e: PointerEvent) => {
      if (!e.isPrimary) return;
      const current = dragRef.current;
      if (!current) return;
      const host = hostRef.current;
      const pt = pointToHostPct(e.clientX, e.clientY);
      if (!host || !pt) return;

      let liveRects: PdfNormalizedRect[] = [];
      if (annotTool !== "note" && annotTool !== "cursor") {
        liveRects = collectSelectionRectsRelativeToHost(host);
      }

      setDragState((prev) =>
        prev
          ? {
              ...prev,
              currXPct: pt.xPct,
              currYPct: pt.yPct,
              liveRects,
            }
          : null
      );
    };

    const handleWindowUp = () => {
      const current = dragRef.current;
      setDragState(null);
      if (!current) return;

      if (annotTool === "note") {
        const dist =
          Math.abs(current.currXPct - current.startXPct) +
          Math.abs(current.currYPct - current.startYPct);
        if (dist < 4) {
          onAddNote(current.currXPct, current.currYPct, annotColor);
        }
        return;
      }

      if (annotTool === "cursor") return;

      const host = hostRef.current;
      const isTouchOrPen = current.pointerType !== "mouse";
      const resolvedTextRects =
        !isTouchOrPen && host
          ? collectSelectionRectsRelativeToHost(host)
          : current.liveRects;

      if (!isTouchOrPen) {
        try {
          window.getSelection()?.removeAllRanges();
        } catch {
          // ignore
        }
      }

      const finalRects =
        resolvedTextRects.length > 0 ? resolvedTextRects : current.liveRects;

      if (finalRects.length > 0) {
        onAddMark(annotTool, annotColor, finalRects);
        return;
      }

      const xPct = Math.min(current.startXPct, current.currXPct);
      const rawYPct = Math.min(current.startYPct, current.currYPct);
      const wPct = Math.abs(current.currXPct - current.startXPct);
      const rawHPct = Math.abs(current.currYPct - current.startYPct);
      const isLinearTool =
        annotTool === "highlight" ||
        annotTool === "underline" ||
        annotTool === "strike";

      if (isTouchOrPen) {
        if (wPct < 1.0 && rawHPct < 0.7) return;
        const hPct = isLinearTool
          ? Math.max(1.8, rawHPct)
          : Math.max(1.4, rawHPct);
        const yPct =
          isLinearTool && rawHPct < 1.8
            ? Math.max(0, rawYPct - (1.8 - rawHPct) / 2)
            : rawYPct;
        onAddMark(annotTool, annotColor, [
          { xPct, yPct, wPct: Math.max(1.6, wPct), hPct },
        ]);
        return;
      }

      if (wPct >= 1.1 && rawHPct >= 0.6) {
        onAddMark(annotTool, annotColor, [{ xPct, yPct: rawYPct, wPct, hPct: rawHPct }]);
      }
    };

    const handleWindowCancel = () => {
      setDragState(null);
    };

    window.addEventListener("pointermove", handleWindowMove);
    window.addEventListener("pointerup", handleWindowUp);
    window.addEventListener("pointercancel", handleWindowCancel);
    return () => {
      window.removeEventListener("pointermove", handleWindowMove);
      window.removeEventListener("pointerup", handleWindowUp);
      window.removeEventListener("pointercancel", handleWindowCancel);
    };
  }, [Boolean(dragState), annotColor, annotTool, onAddMark, onAddNote, pointToHostPct]);

  const noteItems = annotations.filter(
    (a): a is Extract<PdfAnnotation, { kind: "note" }> => a.kind === "note"
  );

  const boxDraftLeft = dragState
    ? Math.min(dragState.startXPct, dragState.currXPct)
    : 0;
  const boxDraftTop = dragState
    ? Math.min(dragState.startYPct, dragState.currYPct)
    : 0;
  const boxDraftWidth = dragState
    ? Math.abs(dragState.currXPct - dragState.startXPct)
    : 0;
  const boxDraftHeight = dragState
    ? Math.abs(dragState.currYPct - dragState.startYPct)
    : 0;

  return (
    <div
      ref={hostRef}
      onPointerDown={handlePointerDown}
      className={`relative flex flex-1 flex-col ${
        annotTool === "note"
          ? "touch-none cursor-crosshair select-none"
          : isInteractiveAnnot
            ? "touch-none xelup-annot-selecting cursor-text select-text"
            : ""
      }`}
    >
      {children}

      {/* Direct SVG Annotations & Note Bubbles Layer */}
      <div className="pointer-events-none absolute inset-0 z-10 overflow-visible">
        {annotations.map((ann) => {
          if (ann.kind !== "mark") return null;
          return (
            <div key={ann.id} className="group/annot pointer-events-none">
              {ann.rects.map((rect, idx) => {
                const pathD = buildHandDrawnPdfStrokePath(
                  ann.markType,
                  `${ann.id}-${idx}`
                );
                const isFill = ann.markType === "highlight";
                // Aspect-independent pixel padding so marks stay razor-sharp at any page size
                const padXPx =
                  ann.markType === "circle"
                    ? 5
                    : ann.markType === "box"
                      ? 4
                      : ann.markType === "highlight"
                        ? 2
                        : 0;
                const padYPx =
                  ann.markType === "circle"
                    ? 3
                    : ann.markType === "box"
                      ? 2
                      : ann.markType === "highlight"
                        ? 1
                        : 0;
                return (
                  <div
                    key={`${ann.id}-${idx}`}
                    className="pointer-events-none absolute"
                    style={{
                      left: `calc(${rect.xPct}% - ${padXPx}px)`,
                      top: `calc(${rect.yPct}% - ${padYPx}px)`,
                      width: `calc(${rect.wPct}% + ${padXPx * 2}px)`,
                      height: `calc(${rect.hPct}% + ${padYPx * 2}px)`,
                    }}
                  >
                    <motion.svg
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      initial={{ opacity: 0.3, scaleX: isFill ? 0.92 : 1 }}
                      animate={{ opacity: 1, scaleX: 1 }}
                      transition={{ duration: 0.18, ease: "easeOut" }}
                      style={{
                        transformOrigin: "left center",
                        mixBlendMode: isFill ? "multiply" : "normal",
                      }}
                      className="h-full w-full overflow-visible"
                    >
                      {isFill ? (
                        <path
                          d={pathD}
                          fill={ann.color}
                          fillOpacity={0.34}
                        />
                      ) : (
                        <motion.path
                          d={pathD}
                          fill="none"
                          stroke={ann.color}
                          strokeWidth={ann.markType === "underline" ? 2.4 : 2}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          vectorEffect="non-scaling-stroke"
                          initial={{ pathLength: 0 }}
                          animate={{ pathLength: 1 }}
                          transition={{ duration: 0.24, ease: "easeOut" }}
                        />
                      )}
                    </motion.svg>

                    {idx === 0 && annotOpen && (
                      <button
                        type="button"
                        data-doc-annot-ui="true"
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmDeleteId(ann.id);
                        }}
                        title="Supprimer cette annotation"
                        aria-label="Supprimer cette annotation"
                        className="pointer-events-auto absolute -top-2.5 -right-2.5 z-20 flex size-5 cursor-pointer items-center justify-center rounded-full border border-black/15 bg-white text-[#12141a] shadow-md sm:hidden sm:group-hover/annot:flex hover:bg-rose-500 hover:text-white"
                      >
                        <X className="size-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}

        {/* Live Sweep Preview (direct text rects or drag area, zero native blue selection) */}
        {dragState && annotTool !== "cursor" && annotTool !== "note" && (
          <>
            {dragState.liveRects.length > 0
              ? dragState.liveRects.map((r, i) => (
                  <div
                    key={`live-${i}`}
                    className="pointer-events-none absolute rounded-sm"
                    style={{
                      left: `${r.xPct}%`,
                      top: `${r.yPct}%`,
                      width: `${r.wPct}%`,
                      height: `${r.hPct}%`,
                      backgroundColor: `${annotColor}45`,
                      outline:
                        annotTool === "box" || annotTool === "circle"
                          ? `1.5px solid ${annotColor}`
                          : undefined,
                      borderBottom:
                        annotTool === "underline"
                          ? `2px solid ${annotColor}`
                          : undefined,
                    }}
                  />
                ))
              : (boxDraftWidth > 0.8 || boxDraftHeight > 0.5) && (
                  <div
                    className="pointer-events-none absolute rounded-sm border-2 border-dashed"
                    style={{
                      left: `${boxDraftLeft}%`,
                      top: `${boxDraftTop}%`,
                      width: `${boxDraftWidth}%`,
                      height: `${boxDraftHeight}%`,
                      borderColor: annotColor,
                      backgroundColor: `${annotColor}22`,
                    }}
                  />
                )}
          </>
        )}

        {/* Interactive Note Pins: hover expands preview, click opens editable card, delete asks confirmation */}
        {noteItems.map((note, idx) => {
          const isEditing = activeNoteId === note.id;
          const isHovered = hoveredNoteId === note.id;
          const showPopover = isEditing || isHovered;
          const openOnLeft = note.xPct > 65;
          return (
            <div
              key={note.id}
              data-doc-annot-ui="true"
              onMouseEnter={() => setHoveredNoteId(note.id)}
              onMouseLeave={() =>
                setHoveredNoteId((prev) => (prev === note.id ? null : prev))
              }
              className="pointer-events-auto absolute z-30"
              style={{
                left: `${note.xPct}%`,
                top: `${note.yPct}%`,
                transform: "translate(-50%, -50%)",
              }}
            >
              <button
                type="button"
                data-doc-annot-ui="true"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveNoteId((prev) => (prev === note.id ? null : note.id));
                }}
                style={{ backgroundColor: note.color }}
                title={note.text || "Cliquer pour modifier cette note"}
                aria-label={`Note ${idx + 1}`}
                className="flex size-7 cursor-pointer items-center justify-center rounded-full border-2 border-white text-[11px] font-bold text-[#12141a] shadow-[0_6px_16px_rgba(0,0,0,0.3)] transition-transform hover:scale-110"
              >
                {idx + 1}
              </button>

              {showPopover && (
                <div
                  data-doc-annot-ui="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!isEditing) setActiveNoteId(note.id);
                  }}
                  className={`absolute top-8 z-40 w-64 rounded-2xl border border-black/15 bg-white p-3 text-[#12141a] shadow-[0_18px_42px_rgba(0,0,0,0.28)] ${
                    openOnLeft ? "right-0" : "left-0"
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold">
                      <span
                        className="inline-block size-2.5 rounded-full"
                        style={{ backgroundColor: note.color }}
                      />
                      <span>Note #{idx + 1}</span>
                      {!isEditing && (
                        <span className="text-[10px] font-normal text-neutral-400">
                          · Cliquer pour modifier
                        </span>
                      )}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmDeleteId(note.id);
                        }}
                        title="Supprimer la note"
                        className="cursor-pointer rounded-md p-1 text-neutral-500 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                      {isEditing && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveNoteId(null);
                          }}
                          title="Fermer"
                          className="cursor-pointer rounded-md p-1 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
                        >
                          <X className="size-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  {isEditing ? (
                    <textarea
                      autoFocus
                      rows={3}
                      value={note.text}
                      onChange={(e) => onUpdateNoteText(note.id, e.target.value)}
                      placeholder="Écrire une remarque sur ce passage…"
                      className="w-full resize-none rounded-xl border border-neutral-200 bg-neutral-50 p-2 text-xs leading-relaxed text-[#12141a] placeholder:text-neutral-400 focus:border-neutral-400 focus:outline-none"
                    />
                  ) : (
                    <p className="cursor-text whitespace-pre-wrap rounded-xl bg-neutral-50 p-2 text-xs leading-relaxed text-[#12141a]">
                      {note.text.trim() ? (
                        note.text
                      ) : (
                        <span className="italic text-neutral-400">
                          Cliquer pour écrire une note…
                        </span>
                      )}
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* In-app deletion confirmation modal for annotations & notes */}
      <AnimatePresence>
        {confirmDeleteId && (
          <motion.div
            data-doc-annot-ui="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              e.stopPropagation();
              setConfirmDeleteId(null);
            }}
            className="fixed inset-0 z-[95] flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={{ duration: 0.16 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-5 text-[var(--foreground)] shadow-2xl"
            >
              <h3 className="text-[15px] font-semibold">
                Supprimer l&apos;annotation
              </h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--foreground-muted)]">
                Êtes-vous sûr de vouloir supprimer l&apos;annotation ?
              </p>
              <div className="mt-5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(null)}
                  className="cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-1.5 text-xs font-medium text-[var(--foreground)] hover:opacity-85"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteAnnotation(confirmDeleteId);
                    setConfirmDeleteId(null);
                  }}
                  className="cursor-pointer rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-rose-500"
                >
                  Supprimer
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

interface PaperAnnotationToolboxProps {
  open: boolean;
  annotTool: PaperAnnotTool;
  setAnnotTool: (tool: PaperAnnotTool) => void;
  annotColor: string;
  setAnnotColor: (hex: string) => void;
  annotationsCount: number;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onClearAll: () => void;
  accentHex: string;
  buttonText: string;
  isLight: boolean;
}

export const PaperAnnotationToolbox: React.FC<PaperAnnotationToolboxProps> = ({
  open,
  annotTool,
  setAnnotTool,
  annotColor,
  setAnnotColor,
  annotationsCount,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onClearAll,
  accentHex,
  buttonText,
  isLight,
}) => {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, y: 10, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 10, scale: 0.97 }}
          transition={{ duration: 0.18 }}
          className={`pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-2xl border px-2.5 py-2 backdrop-blur-xl ${
            isLight
              ? "border-black/12 bg-white/95 text-[#12141a] shadow-[0_14px_36px_rgba(18,20,26,0.18)]"
              : "border-white/14 bg-[#141418]/95 text-white shadow-[0_16px_44px_rgba(0,0,0,0.8)]"
          }`}
        >
          {[
            { id: "cursor" as const, label: "Curseur", icon: MousePointer },
            { id: "highlight" as const, label: "Surligner", icon: Highlighter },
            { id: "underline" as const, label: "Souligner", icon: Underline },
            { id: "circle" as const, label: "Entourer", icon: Circle },
            { id: "box" as const, label: "Encadrer", icon: Square },
            { id: "strike" as const, label: "Barrer", icon: Strikethrough },
            { id: "note" as const, label: "Note", icon: MessageSquarePlus },
          ].map((tool) => {
            const Icon = tool.icon;
            const active = annotTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => setAnnotTool(tool.id)}
                style={
                  active
                    ? {
                        backgroundColor: accentHex,
                        color: buttonText,
                      }
                    : undefined
                }
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                  active
                    ? "shadow-sm"
                    : isLight
                      ? "text-[#4b5563] hover:bg-black/[0.06] hover:text-[#12141a]"
                      : "text-white/75 hover:bg-white/[0.08] hover:text-white"
                }`}
              >
                <Icon className="size-3.5" />
                <span>{tool.label}</span>
              </button>
            );
          })}

          <span
            aria-hidden="true"
            className={`mx-1 h-5 w-px ${isLight ? "bg-black/10" : "bg-white/15"}`}
          />

          <div className="flex items-center gap-1.5 px-1">
            {PAPER_ANNOT_SWATCHES.map((sw) => {
              const selected = annotColor === sw.hex;
              return (
                <button
                  key={sw.hex}
                  type="button"
                  title={sw.label}
                  aria-label={`Couleur ${sw.label}`}
                  onClick={() => setAnnotColor(sw.hex)}
                  style={{ backgroundColor: sw.hex }}
                  className={`size-5 cursor-pointer rounded-full border transition-transform hover:scale-110 ${
                    selected
                      ? "scale-110 ring-2 ring-[var(--foreground)] ring-offset-1 ring-offset-[var(--surface)] border-transparent"
                      : "border-black/20"
                  }`}
                />
              );
            })}
          </div>

          {(canUndo || canRedo || annotationsCount > 0) && (
            <>
              <span
                aria-hidden="true"
                className={`mx-1 h-5 w-px ${isLight ? "bg-black/10" : "bg-white/15"}`}
              />
              <button
                type="button"
                disabled={!canUndo}
                onClick={onUndo}
                title="Annuler (Ctrl + Z)"
                className={`inline-flex cursor-pointer items-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-medium transition-colors disabled:pointer-events-none disabled:opacity-35 ${
                  isLight
                    ? "text-[#4b5563] hover:bg-black/[0.06]"
                    : "text-white/75 hover:bg-white/[0.08]"
                }`}
              >
                <Undo2 className="size-3.5" />
                <span className="hidden sm:inline">Annuler</span>
              </button>
              <button
                type="button"
                disabled={!canRedo}
                onClick={onRedo}
                title="Rétablir (Ctrl + Y)"
                className={`inline-flex cursor-pointer items-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-medium transition-colors disabled:pointer-events-none disabled:opacity-35 ${
                  isLight
                    ? "text-[#4b5563] hover:bg-black/[0.06]"
                    : "text-white/75 hover:bg-white/[0.08]"
                }`}
              >
                <Redo2 className="size-3.5" />
                <span className="hidden sm:inline">Rétablir</span>
              </button>
              {annotationsCount > 0 && (
                <button
                  type="button"
                  onClick={onClearAll}
                  title="Effacer toutes les annotations"
                  className="inline-flex cursor-pointer items-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-medium text-rose-500 transition-colors hover:bg-rose-500/12"
                >
                  <Trash2 className="size-3.5" />
                  <span className="hidden sm:inline">Tout effacer</span>
                </button>
              )}
            </>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
};
