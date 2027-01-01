"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowUpRight,
  CheckSquare,
  ChevronUp,
  Circle,
  Diamond,
  Download,
  Eraser,
  Grid3x3,
  Hand,
  Maximize2,
  MessageSquare,
  Minimize2,
  Minus,
  MousePointer,
  Pencil,
  PenTool,
  Plus,
  Redo2,
  Scan,
  ScanSearch,
  Square,
  StickyNote,
  Trash2,
  Triangle,
  Type,
  Undo2,
} from "lucide-react";
import {
  WhiteboardEngine,
  type WhiteboardOcrBundle,
  type WhiteboardTextRequest,
  whiteboardFontFamily,
} from "../lib/whiteboard/whiteboard-engine";
import { WHITEBOARD_LABELS } from "../lib/whiteboard/whiteboard-labels";
import { WHITEBOARD_GRID_SIZE } from "../lib/whiteboard/whiteboard-math";
import type {
  WhiteboardDocument,
  WhiteboardElement,
  WhiteboardTool,
  WhiteboardViewport,
  WhiteboardZoneInfo,
} from "../lib/whiteboard/whiteboard.models";
import type { ColorThemeMode } from "../types/themeMode";

export type WhiteboardSemanticZoom = "overview" | "zone" | "detail" | "micro";

export interface WhiteboardFocusRequest {
  zoneId: string | null;
  nonce: number;
  targetBounds?: { x: number; y: number; width: number; height: number };
  highlightLabel?: string;
  highlightColor?: string;
  semanticZoom?: WhiteboardSemanticZoom;
}

export type WhiteboardAnnotationStyle =
  | "highlight"
  | "underline"
  | "box"
  | "circle";

export interface WhiteboardHighlightSpec {
  bounds: { x: number; y: number; width: number; height: number };
  color?: string;
  annotationStyle?: WhiteboardAnnotationStyle;
  semanticZoom?: WhiteboardSemanticZoom;
}

export interface WhiteboardCanvasProps {
  value: WhiteboardDocument;
  onChange?: (doc: WhiteboardDocument) => void;
  title?: string;
  subtitle?: string;
  readonly?: boolean;
  initialInteractive?: boolean;
  showToolbar?: boolean;
  showGrid?: boolean;
  fullPage?: boolean;
  dockPlacement?: "bottom" | "top";
  onFullscreen?: () => void;
  zones?: WhiteboardZoneInfo[];
  activeZoneId?: string | null;
  focusRequest?: WhiteboardFocusRequest | null;
  activeHighlight?: WhiteboardHighlightSpec | null;
  onZoneSelect?: (zoneId: string | null) => void;
  topLeftSlot?: React.ReactNode;
  topRightExtra?: React.ReactNode;
  exportSnapshotRef?: React.MutableRefObject<(() => string | null) | null>;
  exportOcrBundleRef?: React.MutableRefObject<
    ((excludeIds?: Set<string>) => WhiteboardOcrBundle | null) | null
  >;
  insertMathTextRef?: React.MutableRefObject<((expr: string) => void) | null>;
  baselineElementIds?: Set<string>;
  onUserAnnotationBoundsChange?: (
    info: {
      count: number;
      screenRect: { x: number; y: number; width: number; height: number };
    } | null
  ) => void;
  onBoardRendered?: (info: {
    signature: string;
    elementCount: number;
  }) => void;
  onSendBoardToChat?: () => void;
  onRequestRetranscribe?: () => void;
  themeMode?: ColorThemeMode;
  accentHex?: string;
  isStreaming?: boolean;
  className?: string;
}

const TOOL_BUTTONS: Array<{
  value: WhiteboardTool;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: "hand", icon: Hand },
  { value: "select", icon: MousePointer },
  { value: "rectangle", icon: Square },
  { value: "triangle", icon: Triangle },
  { value: "diamond", icon: Diamond },
  { value: "ellipse", icon: Circle },
  { value: "arrow", icon: ArrowUpRight },
  { value: "line", icon: Minus },
  { value: "pencil", icon: Pencil },
  { value: "text", icon: Type },
  { value: "note", icon: StickyNote },
  { value: "eraser", icon: Eraser },
];

const STROKE_SWATCHES_DARK = [
  "#e2e8f0",
  "#38bdf8",
  "#34d399",
  "#a78bfa",
  "#fbbf24",
  "#fb7185",
];

const STROKE_SWATCHES_LIGHT = [
  "#0f172a",
  "#0284c7",
  "#059669",
  "#7c3aed",
  "#d97706",
  "#e11d48",
];

export const WhiteboardCanvas: React.FC<WhiteboardCanvasProps> = React.memo(
  ({
    value,
    onChange,
    title = "Tableau explicatif",
    subtitle,
    readonly: readonlyProp = true,
    initialInteractive,
    showToolbar = true,
    showGrid: initialShowGrid = true,
    fullPage = false,
    dockPlacement = "bottom",
    onFullscreen,
    zones,
    activeZoneId = null,
    focusRequest,
    activeHighlight = null,
    onZoneSelect,
    topLeftSlot,
    topRightExtra,
    exportSnapshotRef,
    exportOcrBundleRef,
    insertMathTextRef,
    baselineElementIds,
    onUserAnnotationBoundsChange,
    onBoardRendered,
    onSendBoardToChat,
    onRequestRetranscribe,
    themeMode = "dark",
    accentHex = "#38bdf8",
    isStreaming = false,
    className = "",
  }) => {
    const isLight = themeMode === "light";
    const labels = WHITEBOARD_LABELS.fr;
    const swatches = isLight ? STROKE_SWATCHES_LIGHT : STROKE_SWATCHES_DARK;

    const sectionRef = useRef<HTMLElement | null>(null);
    const canvasHostRef = useRef<HTMLDivElement | null>(null);
    const engineRef = useRef<WhiteboardEngine | null>(null);
    const textAreaRef = useRef<HTMLTextAreaElement | null>(null);
    const prevElementIdsRef = useRef<Set<string>>(new Set());
    const userAdjustedViewRef = useRef(false);
    const lastStreamDocRef = useRef<WhiteboardDocument | null>(null);
    const onChangeRef = useRef(onChange);
    onChangeRef.current = onChange;

    const startInteractive = initialInteractive ?? !readonlyProp;
    const [interactiveMode, setInteractiveMode] = useState(startInteractive);
    const effectiveReadonly = !interactiveMode;
    const [tool, setTool] = useState<WhiteboardTool>(
      startInteractive ? "select" : "hand"
    );
    const [strokeColor, setStrokeColor] = useState(
      isLight ? "#0284c7" : accentHex || "#38bdf8"
    );
    const [strokeWidth, setStrokeWidth] = useState<number>(2);
    const [showGrid, setShowGrid] = useState(initialShowGrid);
    const [expanded, setExpanded] = useState(false);
    const [viewport, setViewport] = useState<WhiteboardViewport>({
      x: 0,
      y: 0,
      zoom: 1,
    });
    const [canUndo, setCanUndo] = useState(false);
    const [canRedo, setCanRedo] = useState(false);
    const [textEdit, setTextEdit] = useState<WhiteboardElement | undefined>(
      undefined
    );
    const [textDraft, setTextDraft] = useState("");
    const [elementCount, setElementCount] = useState(value.elements.length);
    const [selectedCount, setSelectedCount] = useState(0);
    const [contextMenu, setContextMenu] = useState<{
      x: number;
      y: number;
    } | null>(null);
    const baselineIdsRef = useRef<Set<string> | undefined>(baselineElementIds);
    baselineIdsRef.current = baselineElementIds;
    const onBoundsChangeRef = useRef(onUserAnnotationBoundsChange);
    onBoundsChangeRef.current = onUserAnnotationBoundsChange;

    const computeUserBoundsInfo = useCallback(
      (doc: WhiteboardDocument, view: WhiteboardViewport) => {
        const baseline = baselineIdsRef.current;
        const userEls = doc.elements.filter((el) => {
          if (el.type === "pencil") return true;
          if (baseline && baseline.size > 0) return !baseline.has(el.id);
          return false;
        });
        if (userEls.length === 0) return null;
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const el of userEls) {
          if (el.type === "pencil" && el.points && el.points.length >= 2) {
            for (let i = 0; i < el.points.length; i += 2) {
              const px = el.x + el.points[i];
              const py = el.y + el.points[i + 1];
              if (px < minX) minX = px;
              if (py < minY) minY = py;
              if (px > maxX) maxX = px;
              if (py > maxY) maxY = py;
            }
          } else {
            const x1 = el.x;
            const y1 = el.y;
            const x2 = el.x + Math.max(24, el.width || 0);
            const y2 = el.y + Math.max(24, el.height || 0);
            if (x1 < minX) minX = x1;
            if (y1 < minY) minY = y1;
            if (x2 > maxX) maxX = x2;
            if (y2 > maxY) maxY = y2;
          }
        }
        if (!Number.isFinite(minX) || !Number.isFinite(minY)) return null;
        return {
          count: userEls.length,
          screenRect: {
            x: view.x + minX * view.zoom,
            y: view.y + minY * view.zoom,
            width: Math.max(20, (maxX - minX) * view.zoom),
            height: Math.max(20, (maxY - minY) * view.zoom),
          },
        };
      },
      []
    );

    const paperBg = isLight ? "#f8fafc" : "#000000";
    const minorGridColor = isLight
      ? "rgba(15, 23, 42, 0.055)"
      : "rgba(255, 255, 255, 0.055)";
    const majorGridColor = isLight
      ? "rgba(15, 23, 42, 0.11)"
      : "rgba(255, 255, 255, 0.11)";

    const bubbleClass = isLight
      ? "border border-black/10 bg-white/90 text-slate-800 shadow-[0_6px_20px_-8px_rgba(15,23,42,0.18)] backdrop-blur-md"
      : "border border-white/[0.12] bg-[#0a0a0a]/88 text-white/90 shadow-[0_8px_24px_-10px_rgba(0,0,0,0.9)] backdrop-blur-md";

    const bubbleBtnHover = isLight
      ? "hover:bg-slate-900/6 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-sky-500"
      : "hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-400";

    useEffect(() => {
      if (initialInteractive !== undefined) {
        setInteractiveMode(initialInteractive);
        setTool(initialInteractive ? "select" : "hand");
      } else {
        setInteractiveMode(!readonlyProp);
        setTool(!readonlyProp ? "select" : "hand");
      }
    }, [readonlyProp, initialInteractive]);

    // Mount Konva WhiteboardEngine once in the browser
    useEffect(() => {
      const container = canvasHostRef.current;
      if (!container) return;

      const engine = new WhiteboardEngine(container, value, {
        change: (nextDoc, undoFlag, redoFlag) => {
          lastStreamDocRef.current = nextDoc;
          setCanUndo(undoFlag);
          setCanRedo(redoFlag);
          setElementCount(nextDoc.elements.length);
          onBoundsChangeRef.current?.(
            computeUserBoundsInfo(nextDoc, engine.viewport)
          );
          onChangeRef.current?.(nextDoc);
        },
        selection: (selected) => {
          setSelectedCount(selected.length);
          if (selected[0]) {
            setStrokeColor(selected[0].stroke);
            setStrokeWidth(selected[0].strokeWidth);
          }
        },
        viewport: (view) => {
          setViewport(view);
          onBoundsChangeRef.current?.(
            computeUserBoundsInfo(engine.document, view)
          );
        },
        editText: (req: WhiteboardTextRequest) => {
          const started = engine.beginTextEdit(req);
          if (!started) return;
          setTextDraft(started.text ?? "");
          setTextEdit(started);
        },
        drawComplete: () => {
          setTool("select");
        },
      });

      engine.setReadonly(effectiveReadonly);
      engine.setTool(effectiveReadonly ? "hand" : tool);
      engine.setGridSnap(showGrid);
      engine.setThemeColors(paperBg, "#fef08a");
      engineRef.current = engine;

      prevElementIdsRef.current = new Set(value.elements.map((e) => e.id));
      const padTop = fullPage ? 72 : 58;
      if (value.elements.length > 0) {
        engine.fitToContent(24, padTop, 24, 24);
        const mountSig = value.elements
          .map((e) => `${e.id}:${Math.round(e.x)}:${Math.round(e.y)}`)
          .join("|");
        const mountCount = value.elements.length;
        requestAnimationFrame(() => {
          onBoardRendered?.({ signature: mountSig, elementCount: mountCount });
        });
      }

      const ro = new ResizeObserver((entries) => {
        const rect = entries[0]?.contentRect;
        if (!rect || rect.width <= 0 || rect.height <= 0) return;
        engine.resize(rect.width, rect.height);
        if (!userAdjustedViewRef.current && engine.document.elements.length > 0) {
          engine.fitToContent(24, padTop, 24, 24);
        }
      });
      ro.observe(container);

      return () => {
        ro.disconnect();
        engine.destroy();
        engineRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
      engineRef.current?.setThemeColors(paperBg, "#fef08a");
    }, [paperBg]);

    useEffect(() => {
      engineRef.current?.setGridSnap(showGrid);
    }, [showGrid]);

    const prevSignatureRef = useRef<string>("");

    useEffect(() => {
      const engine = engineRef.current;
      if (!engine || value === lastStreamDocRef.current) return;

      const sig = value.elements
        .map(
          (e) =>
            `${e.id}:${Math.round(e.x)}:${Math.round(e.y)}:${e.stroke}:${
              e.text ?? ""
            }`
        )
        .join("|");
      if (sig === prevSignatureRef.current) return;
      prevSignatureRef.current = sig;

      const prevIds = prevElementIdsRef.current;
      const newIds = new Set<string>();
      for (const el of value.elements) {
        if (!prevIds.has(el.id)) newIds.add(el.id);
      }
      prevElementIdsRef.current = new Set(value.elements.map((e) => e.id));

      setTextEdit(undefined);
      engine.setDocument(value, newIds.size > 0 ? newIds : undefined);
      setElementCount(value.elements.length);
      setCanUndo(false);
      setCanRedo(false);

      if (!userAdjustedViewRef.current && value.elements.length > 0) {
        const padTop = fullPage ? 72 : 58;
        engine.fitToContent(24, padTop, 24, 24);
      }
      const renderedCount = value.elements.length;
      const renderedSig = sig;
      if (renderedCount > 0) {
        requestAnimationFrame(() => {
          onBoardRendered?.({
            signature: renderedSig,
            elementCount: renderedCount,
          });
        });
      }
    }, [value, fullPage, onBoardRendered]);

    useEffect(() => {
      const engine = engineRef.current;
      if (!engine) return;
      engine.setReadonly(effectiveReadonly);
      engine.setTool(effectiveReadonly ? "hand" : tool);
    }, [effectiveReadonly, tool]);

    useEffect(() => {
      engineRef.current?.applyStyle({
        stroke: strokeColor,
        strokeWidth,
      });
    }, [strokeColor, strokeWidth]);

    // Delete ONLY the selected element(s) on Delete / Backspace when editing
    useEffect(() => {
      if (effectiveReadonly || textEdit) return;
      const onKeyDown = (e: KeyboardEvent) => {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        if (e.key === "Delete" || e.key === "Backspace") {
          if (selectedCount > 0) {
            e.preventDefault();
            engineRef.current?.deleteSelection();
          }
        }
      };
      window.addEventListener("keydown", onKeyDown);
      return () => window.removeEventListener("keydown", onKeyDown);
    }, [effectiveReadonly, textEdit, selectedCount]);

    // Refresh user annotation bubble bounds when baseline changes
    useEffect(() => {
      const engine = engineRef.current;
      if (!engine) return;
      onBoundsChangeRef.current?.(
        computeUserBoundsInfo(engine.document, engine.viewport)
      );
    }, [baselineElementIds, value, computeUserBoundsInfo]);

    useEffect(() => {
      if (textEdit && textAreaRef.current) {
        const el = textAreaRef.current;
        el.focus({ preventScroll: true });
        el.setSelectionRange(0, el.value.length);
      }
    }, [textEdit]);

    const [internalZoneId, setInternalZoneId] = useState<string | null>(null);
    const currentZoneId = onZoneSelect ? activeZoneId : internalZoneId;

    const focusOnZone = useCallback(
      (
        zoneId: string | null,
        targetBounds?: { x: number; y: number; width: number; height: number },
        semanticZoom?: WhiteboardSemanticZoom
      ) => {
        const engine = engineRef.current;
        if (!engine) return;
        const padTop = fullPage ? 80 : 58;
        const padBottom = fullPage ? 168 : 24;
        const zoomMargin =
          semanticZoom === "micro"
            ? 24
            : semanticZoom === "detail"
              ? 44
              : semanticZoom === "overview"
                ? 110
                : 68;
        if (targetBounds && semanticZoom !== "overview") {
          userAdjustedViewRef.current = true;
          engine.focusBounds(
            targetBounds,
            { left: zoomMargin, top: padTop, bottom: padBottom, right: zoomMargin },
            true
          );
          return;
        }
        if (!zoneId || semanticZoom === "overview") {
          userAdjustedViewRef.current = false;
          engine.fitToContentAnimated(28, padTop, padBottom, 28);
          return;
        }
        const targetZone = zones?.find((z) => z.id === zoneId);
        if (!targetZone) return;
        userAdjustedViewRef.current = true;
        engine.focusBounds(
          targetZone.bounds,
          { left: zoomMargin, top: padTop, bottom: padBottom, right: zoomMargin },
          true
        );
      },
      [zones, fullPage]
    );

    const lastFocusNonceRef = useRef<number | null>(null);
    useEffect(() => {
      if (!focusRequest || focusRequest.nonce === lastFocusNonceRef.current) {
        return;
      }
      lastFocusNonceRef.current = focusRequest.nonce;
      focusOnZone(
        focusRequest.zoneId,
        focusRequest.targetBounds,
        focusRequest.semanticZoom
      );
    }, [focusRequest, focusOnZone]);

    const handleZoneClick = useCallback(
      (zoneId: string | null) => {
        if (onZoneSelect) onZoneSelect(zoneId);
        else setInternalZoneId(zoneId);
        focusOnZone(zoneId);
      },
      [onZoneSelect, focusOnZone]
    );

    const finishTextEdit = useCallback(
      (draft?: string) => {
        if (!textEdit) return;
        setTextEdit(undefined);
        engineRef.current?.finishTextEdit(
          effectiveReadonly ? undefined : draft
        );
      },
      [textEdit, effectiveReadonly]
    );

    const textEditorLayout = useMemo(() => {
      if (!textEdit || !engineRef.current) return null;
      return engineRef.current.textEditorLayout(textEdit, textDraft);
    }, [textEdit, textDraft]);

    const textEditorTransform = useMemo(() => {
      if (!textEdit) return undefined;
      const { x, y, zoom } = viewport;
      const left = x + textEdit.x * zoom;
      const top = y + textEdit.y * zoom;
      return `translate(${left}px, ${top}px) rotate(${
        textEdit.rotation ?? 0
      }deg) scale(${zoom * (textEdit.scaleX ?? 1)}, ${
        zoom * (textEdit.scaleY ?? 1)
      })`;
    }, [textEdit, viewport]);

    const handleFit = () => {
      userAdjustedViewRef.current = false;
      const padTop = fullPage ? 72 : 58;
      engineRef.current?.fitToContent(24, padTop, 24, 24);
    };

    const handleZoomIn = () => {
      userAdjustedViewRef.current = true;
      engineRef.current?.zoom(1.18);
    };

    const handleZoomOut = () => {
      userAdjustedViewRef.current = true;
      engineRef.current?.zoom(1 / 1.18);
    };

    const handleExportPng = () => {
      const dataUrl = engineRef.current?.exportPng({
        backgroundColor: paperBg,
        padding: 32,
        pixelRatio: 2,
      });
      if (!dataUrl) return;
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `${
        title
          .toLowerCase()
          .replace(/[^a-z0-9]+/gi, "-")
          .replace(/^-|-$/g, "") || "tableau"
      }.png`;
      a.click();
    };

    useEffect(() => {
      if (!exportSnapshotRef) return;
      exportSnapshotRef.current = () =>
        engineRef.current?.exportPng({
          backgroundColor: paperBg,
          padding: 28,
          pixelRatio: 2,
        }) ?? null;
      return () => {
        exportSnapshotRef.current = null;
      };
    }, [exportSnapshotRef, paperBg]);

    useEffect(() => {
      if (!exportOcrBundleRef) return;
      exportOcrBundleRef.current = (excludeIds?: Set<string>) =>
        engineRef.current?.exportOcrBundle({
          padding: 32,
          pixelRatio: 2,
          excludeIds,
        }) ?? null;
      return () => {
        exportOcrBundleRef.current = null;
      };
    }, [exportOcrBundleRef]);

    useEffect(() => {
      if (!insertMathTextRef) return;
      insertMathTextRef.current = (expr: string) => {
        const engine = engineRef.current;
        const clean = expr.trim();
        if (!engine || !clean) return;
        const center = engine.getCenterWorldPoint();
        const fontSize = 26;
        engine.addElement({
          id: `wb-math-${Date.now().toString(36)}`,
          type: "text",
          x: Math.round(center.x - 90),
          y: Math.round(center.y - 26),
          width: Math.max(160, clean.length * 14),
          height: 68,
          stroke: isLight ? "#0f172a" : "#f8fafc",
          fill: "transparent",
          strokeWidth: 2,
          opacity: 1,
          lineStyle: "solid",
          fontSize,
          fontWeight: 600,
          text: clean,
          textAlign: "left",
        });
      };
      return () => {
        insertMathTextRef.current = null;
      };
    }, [insertMathTextRef, isLight]);

    useEffect(() => {
      if (!contextMenu) return;
      const close = () => setContextMenu(null);
      window.addEventListener("pointerdown", close);
      window.addEventListener("scroll", close, true);
      window.addEventListener("keydown", close);
      return () => {
        window.removeEventListener("pointerdown", close);
        window.removeEventListener("scroll", close, true);
        window.removeEventListener("keydown", close);
      };
    }, [contextMenu]);

    const handleToggleFullscreen = () => {
      if (onFullscreen) {
        onFullscreen();
        return;
      }
      setExpanded((prev) => !prev);
    };

    const zoomPercent = `${Math.round(viewport.zoom * 100)}%`;

    const gridBackgroundImage = showGrid
      ? [
          `linear-gradient(to right, ${majorGridColor} 1px, transparent 1px)`,
          `linear-gradient(to bottom, ${majorGridColor} 1px, transparent 1px)`,
          `linear-gradient(to right, ${minorGridColor} 1px, transparent 1px)`,
          `linear-gradient(to bottom, ${minorGridColor} 1px, transparent 1px)`,
        ].join(", ")
      : undefined;

    const gridBackgroundSize = showGrid
      ? `${WHITEBOARD_GRID_SIZE * 5}px ${WHITEBOARD_GRID_SIZE * 5}px, ${
          WHITEBOARD_GRID_SIZE * 5
        }px ${WHITEBOARD_GRID_SIZE * 5}px, ${WHITEBOARD_GRID_SIZE}px ${WHITEBOARD_GRID_SIZE}px, ${WHITEBOARD_GRID_SIZE}px ${WHITEBOARD_GRID_SIZE}px`
      : undefined;

    return (
      <section
        ref={sectionRef}
        aria-label={title}
        style={
          {
            "--ngs-whiteboard-accent": accentHex,
            "--ngs-whiteboard-paper": paperBg,
            "--ngs-whiteboard-handle": isLight ? "#ffffff" : "#181a20",
            "--ngs-whiteboard-note": "#fef08a",
          } as React.CSSProperties
        }
        className={`relative overflow-hidden transition-colors ${
          fullPage
            ? "h-full w-full flex-1 rounded-none border-0"
            : `w-full max-w-[780px] rounded-2xl border ${
                isLight
                  ? "border-black/10 bg-[#f8fafc] text-[#0f172a] shadow-[0_10px_28px_-14px_rgba(15,23,42,0.16)]"
                  : "border-white/[0.1] bg-[#000000] text-white shadow-[0_14px_36px_-16px_rgba(0,0,0,0.95)]"
              }`
        } ${className}`}
      >
        {/* Full-bleed Canvas Stage */}
        <div
          className={`relative w-full overflow-hidden ${
            fullPage
              ? "h-full"
              : expanded
                ? "h-[490px] sm:h-[560px] transition-[height] duration-200"
                : "h-[330px] sm:h-[370px] transition-[height] duration-200"
          }`}
          style={{
            backgroundColor: paperBg,
            backgroundImage: gridBackgroundImage,
            backgroundSize: gridBackgroundSize,
            backgroundPosition: "0 0",
          }}
        >
          <div
            ref={canvasHostRef}
            tabIndex={0}
            aria-label={`${title}. ${labels.canvasHelp}`}
            onContextMenu={(e) => {
              if (!onRequestRetranscribe && selectedCount === 0) return;
              e.preventDefault();
              e.stopPropagation();
              const rect = sectionRef.current?.getBoundingClientRect();
              const relX = rect ? e.clientX - rect.left : e.clientX;
              const relY = rect ? e.clientY - rect.top : e.clientY;
              setContextMenu({
                x: Math.max(8, Math.min((rect?.width ?? 900) - 210, relX)),
                y: Math.max(8, Math.min((rect?.height ?? 600) - 140, relY)),
              });
            }}
            className="absolute inset-0 touch-none outline-none select-none cursor-grab active:cursor-grabbing"
          />

          {/* Synchronized Active-Zone Isolation Mask + Native Annotations (zero text badges) */}
          {activeHighlight && (() => {
            const hlColor = activeHighlight.color || accentHex;
            const styleMode = activeHighlight.annotationStyle || "box";
            const pad = styleMode === "circle" ? 18 : 12;
            const screenX =
              viewport.x + (activeHighlight.bounds.x - pad) * viewport.zoom;
            const screenY =
              viewport.y + (activeHighlight.bounds.y - pad) * viewport.zoom;
            const screenW = Math.max(
              38,
              (activeHighlight.bounds.width + pad * 2) * viewport.zoom
            );
            const screenH = Math.max(
              28,
              (activeHighlight.bounds.height + pad * 2) * viewport.zoom
            );
            const maskColor = isLight
              ? "rgba(15, 23, 42, 0.24)"
              : "rgba(7, 10, 18, 0.42)";

            return (
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute z-10 transition-all duration-700 ease-out ${
                  styleMode === "circle" ? "rounded-full" : "rounded-2xl"
                }`}
                style={{
                  left: screenX,
                  top: screenY,
                  width: screenW,
                  height: screenH,
                  boxShadow:
                    styleMode === "box"
                      ? `0 0 0 9999px ${maskColor}, 0 0 0 3px ${hlColor}33, 0 0 32px -4px ${hlColor}70`
                      : `0 0 0 9999px ${maskColor}, 0 0 28px -6px ${hlColor}55`,
                  border:
                    styleMode === "box"
                      ? `2.5px solid ${hlColor}`
                      : "1px solid transparent",
                  backgroundColor:
                    styleMode === "highlight"
                      ? `${hlColor}26`
                      : "transparent",
                }}
              >
                {/* Surligné: soft luminous marker sweep across the active zone */}
                {styleMode === "highlight" && (
                  <div
                    className="h-full w-full rounded-2xl transition-all duration-700 ease-out"
                    style={{
                      background: `linear-gradient(105deg, ${hlColor}18 0%, ${hlColor}34 45%, ${hlColor}1e 100%)`,
                      borderLeft: `4px solid ${hlColor}aa`,
                      borderRight: `4px solid ${hlColor}aa`,
                    }}
                  />
                )}

                {/* Souligné: crisp glowing underline stroke beneath the active zone */}
                {styleMode === "underline" && (
                  <div
                    className="absolute -bottom-1.5 left-1 right-1 h-1.5 rounded-full transition-all duration-700 ease-out"
                    style={{
                      backgroundColor: hlColor,
                      boxShadow: `0 2px 14px ${hlColor}aa`,
                    }}
                  />
                )}

                {/* Entouré: smooth organic SVG ellipse encircling the active zone */}
                {styleMode === "circle" && (
                  <svg
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    className="h-full w-full overflow-visible"
                  >
                    <ellipse
                      cx="50"
                      cy="50"
                      rx="49"
                      ry="48"
                      fill="none"
                      stroke={hlColor}
                      strokeWidth="2.8"
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                      style={{
                        filter: `drop-shadow(0 0 8px ${hlColor}88)`,
                      }}
                    />
                  </svg>
                )}
              </div>
            );
          })()}

          {/* Top-Left Floating Bubble (Title / Board Tabs Slot) */}
          <div className="pointer-events-none absolute top-3 left-3 z-20 flex max-w-[calc(100%-260px)] flex-wrap items-center gap-2">
            {topLeftSlot ? (
              <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
                {topLeftSlot}
              </div>
            ) : zones && zones.length > 1 ? (
              <div
                className={`pointer-events-auto flex flex-wrap items-center gap-1 rounded-full p-1 ${bubbleClass}`}
                role="group"
                aria-label="Navigation entre les zones du tableau"
              >
                <button
                  type="button"
                  onClick={() => handleZoneClick(null)}
                  style={
                    currentZoneId === null
                      ? { backgroundColor: accentHex, color: "#0b0d12" }
                      : undefined
                  }
                  className={`inline-flex h-6 cursor-pointer items-center rounded-full px-2.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                    currentZoneId === null ? "shadow-xs" : bubbleBtnHover
                  }`}
                >
                  Vue globale
                </button>
                {zones.map((z) => {
                  const active = currentZoneId === z.id;
                  return (
                    <button
                      key={z.id}
                      type="button"
                      onClick={() => handleZoneClick(z.id)}
                      style={
                        active
                          ? { backgroundColor: z.accent, color: "#0b0d12" }
                          : undefined
                      }
                      className={`inline-flex h-6 cursor-pointer items-center rounded-full px-2.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                        active ? "shadow-xs" : bubbleBtnHover
                      }`}
                    >
                      {z.shortLabel}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div
                className={`pointer-events-auto flex min-w-0 items-center gap-2 rounded-full px-3.5 py-1.5 ${bubbleClass}`}
              >
                <PenTool
                  className="size-3.5 shrink-0"
                  style={{ color: accentHex }}
                />
                <span className="truncate text-[12.5px] font-semibold tracking-tight">
                  {title}
                </span>
                {subtitle && (
                  <span
                    className={`hidden truncate text-[11px] sm:inline ${
                      isLight ? "text-slate-500" : "text-white/55"
                    }`}
                  >
                    · {subtitle}
                  </span>
                )}
                {isStreaming && (
                  <span
                    className={`shrink-0 text-[11px] font-medium ${
                      isLight ? "text-sky-700" : "text-sky-300"
                    }`}
                  >
                    · En direct
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Top-Right Floating Glass Action Bubbles Side-by-Side */}
          {showToolbar && (
            <div className="pointer-events-none absolute top-3 right-3 z-20 flex flex-wrap items-center justify-end gap-1.5">
              {/* Zoom Group Bubble */}
              <div
                className={`pointer-events-auto inline-flex items-center rounded-full p-0.5 ${bubbleClass}`}
              >
                <button
                  type="button"
                  onClick={handleZoomOut}
                  title={labels.zoomOut}
                  aria-label={labels.zoomOut}
                  className={`inline-flex size-7 cursor-pointer items-center justify-center rounded-full transition-colors ${bubbleBtnHover}`}
                >
                  <Minus className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleFit}
                  title={labels.fit}
                  className={`inline-flex h-7 cursor-pointer items-center rounded-full px-2 font-mono text-[11px] font-medium tabular-nums transition-colors ${bubbleBtnHover}`}
                >
                  {zoomPercent}
                </button>
                <button
                  type="button"
                  onClick={handleZoomIn}
                  title={labels.zoomIn}
                  aria-label={labels.zoomIn}
                  className={`inline-flex size-7 cursor-pointer items-center justify-center rounded-full transition-colors ${bubbleBtnHover}`}
                >
                  <Plus className="size-3.5" />
                </button>
              </div>

              {/* Quick Actions Bubble (Ajuster, Grille, Télécharger) */}
              <div
                className={`pointer-events-auto inline-flex items-center rounded-full p-0.5 ${bubbleClass}`}
              >
                <button
                  type="button"
                  onClick={handleFit}
                  title={labels.fit}
                  aria-label={labels.fit}
                  className={`inline-flex size-7 cursor-pointer items-center justify-center rounded-full transition-colors ${bubbleBtnHover}`}
                >
                  <Scan className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowGrid((prev) => !prev)}
                  title={`${labels.grid} (1 carreau = 1 unité)`}
                  aria-label={labels.grid}
                  aria-pressed={showGrid}
                  className={`inline-flex size-7 cursor-pointer items-center justify-center rounded-full transition-colors ${
                    showGrid
                      ? isLight
                        ? "bg-slate-900/10 text-slate-950"
                        : "bg-white/14 text-white"
                      : bubbleBtnHover
                  }`}
                >
                  <Grid3x3 className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleExportPng}
                  title={labels.exportPng}
                  aria-label={labels.exportPng}
                  className={`inline-flex size-7 cursor-pointer items-center justify-center rounded-full transition-colors ${bubbleBtnHover}`}
                >
                  <Download className="size-3.5" />
                </button>
              </div>

              {/* Retractable Icon-Only Annotate / Edit Bubble (expands on hover) */}
              <button
                type="button"
                onClick={() => {
                  const next = !interactiveMode;
                  setInteractiveMode(next);
                  setTool(next ? "select" : "hand");
                }}
                aria-pressed={interactiveMode}
                title={interactiveMode ? "Réduire l'édition" : labels.annotate}
                aria-label={interactiveMode ? "Réduire l'édition" : "Ouvrir l'édition"}
                style={
                  interactiveMode
                    ? { borderColor: accentHex, color: accentHex }
                    : undefined
                }
                className={`group pointer-events-auto inline-flex h-8 cursor-pointer items-center rounded-full px-2.5 text-[11.5px] font-semibold whitespace-nowrap transition-all duration-200 ${bubbleClass} ${bubbleBtnHover}`}
              >
                <Pencil className="size-3.5 shrink-0" />
                <span className="max-w-0 overflow-hidden opacity-0 transition-all duration-200 group-hover:ml-1.5 group-hover:max-w-[96px] group-hover:opacity-100">
                  {interactiveMode ? "Édition" : labels.annotate}
                </span>
              </button>

              {/* Replace redundant Fullscreen with "Utiliser dans le chat IA" when provided */}
              {onSendBoardToChat ? (
                <button
                  type="button"
                  onClick={onSendBoardToChat}
                  title="Utiliser ce tableau dans le chat IA"
                  aria-label="Utiliser dans le chat IA"
                  className={`group pointer-events-auto inline-flex h-8 cursor-pointer items-center rounded-full px-2.5 text-[11.5px] font-semibold whitespace-nowrap transition-all duration-200 ${bubbleClass} ${bubbleBtnHover}`}
                >
                  <MessageSquare
                    className="size-3.5 shrink-0"
                    style={{ color: accentHex }}
                  />
                  <span className="max-w-0 overflow-hidden opacity-0 transition-all duration-200 group-hover:ml-1.5 group-hover:max-w-[165px] group-hover:opacity-100">
                    Utiliser dans le chat IA
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleToggleFullscreen}
                  title={
                    onFullscreen
                      ? "Plein écran"
                      : expanded
                        ? "Réduire"
                        : "Plein écran"
                  }
                  aria-label={
                    onFullscreen
                      ? "Plein écran"
                      : expanded
                        ? "Réduire"
                        : "Plein écran"
                  }
                  className={`pointer-events-auto inline-flex size-8 cursor-pointer items-center justify-center rounded-full transition-colors ${bubbleClass} ${bubbleBtnHover}`}
                >
                  {expanded && !onFullscreen ? (
                    <Minimize2 className="size-3.5" />
                  ) : (
                    <Maximize2 className="size-3.5" />
                  )}
                </button>
              )}

              {topRightExtra && (
                <div className="pointer-events-auto flex items-center gap-1.5">
                  {topRightExtra}
                </div>
              )}
            </div>
          )}

          {/* Right-click context menu on whiteboard */}
          {contextMenu && (
            <div
              role="menu"
              style={{ left: contextMenu.x, top: contextMenu.y }}
              onPointerDown={(e) => e.stopPropagation()}
              className={`absolute z-40 min-w-[186px] rounded-2xl p-1.5 ${bubbleClass}`}
            >
              {onRequestRetranscribe && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setContextMenu(null);
                    onRequestRetranscribe();
                  }}
                  className={`flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors ${bubbleBtnHover}`}
                >
                  <ScanSearch className="size-3.5 shrink-0" style={{ color: accentHex }} />
                  <span>Retranscrire</span>
                </button>
              )}
              {selectedCount > 0 && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setContextMenu(null);
                    engineRef.current?.deleteSelection();
                  }}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-rose-500 transition-colors hover:bg-rose-500/12"
                >
                  <Trash2 className="size-3.5 shrink-0" />
                  <span>Supprimer la sélection</span>
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setContextMenu(null);
                  handleFit();
                }}
                className={`flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors ${bubbleBtnHover}`}
              >
                <Scan className="size-3.5 shrink-0 opacity-70" />
                <span>Ajuster la vue</span>
              </button>
            </div>
          )}

          {/* Floating Drawing Dock when Annoter / Édition is active */}
          {showToolbar && interactiveMode && (
            <div
              className={`pointer-events-none absolute left-1/2 z-20 flex max-w-[calc(100%-24px)] -translate-x-1/2 flex-col items-center gap-1.5 ${
                dockPlacement === "top" ? "top-14" : "bottom-3"
              }`}
            >
              <div
                className={`no-scrollbar pointer-events-auto flex items-center gap-1.5 overflow-x-auto rounded-full px-2.5 py-1 ${bubbleClass}`}
              >
                <div className="flex shrink-0 items-center gap-0.5">
                  {TOOL_BUTTONS.map(({ value: tVal, icon: IconComp }) => {
                    const active = tool === tVal;
                    return (
                      <React.Fragment key={tVal}>
                        <button
                          type="button"
                          title={labels.tools[tVal]}
                          aria-label={labels.tools[tVal]}
                          aria-pressed={active}
                          onClick={() => setTool(tVal)}
                          style={
                            active
                              ? { backgroundColor: accentHex, color: "#0b0d12" }
                              : undefined
                          }
                          className={`inline-flex size-7 cursor-pointer items-center justify-center rounded-full transition-colors ${
                            active ? "font-semibold shadow-xs" : bubbleBtnHover
                          }`}
                        >
                          <IconComp className="size-3.5" />
                        </button>
                        {tVal === "select" && (
                          <button
                            type="button"
                            title="Tout sélectionner"
                            aria-label="Tout sélectionner"
                            onClick={() => {
                              engineRef.current?.selectAll();
                              setTool("hand");
                            }}
                            className={`inline-flex size-7 cursor-pointer items-center justify-center rounded-full transition-colors ${bubbleBtnHover}`}
                          >
                            <CheckSquare className="size-3.5" />
                          </button>
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>

                <div className="h-4 w-px shrink-0 bg-current opacity-15" />

                <div className="flex shrink-0 items-center gap-1">
                  {swatches.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Couleur ${hex}`}
                      onClick={() => setStrokeColor(hex)}
                      style={{ backgroundColor: hex }}
                      className={`size-3.5 cursor-pointer rounded-full transition-transform ${
                        strokeColor.toLowerCase() === hex.toLowerCase()
                          ? "scale-120 ring-2 ring-[var(--foreground)] ring-offset-1 ring-offset-transparent"
                          : "opacity-80 hover:opacity-100"
                      }`}
                    />
                  ))}
                </div>

                <div className="h-4 w-px shrink-0 bg-current opacity-15" />

                <div className="flex shrink-0 items-center gap-0.5">
                  <button
                    type="button"
                    disabled={!canUndo}
                    onClick={() => engineRef.current?.undo()}
                    title={labels.undo}
                    aria-label={labels.undo}
                    className={`inline-flex size-7 cursor-pointer items-center justify-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-30 ${bubbleBtnHover}`}
                  >
                    <Undo2 className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={!canRedo}
                    onClick={() => engineRef.current?.redo()}
                    title={labels.redo}
                    aria-label={labels.redo}
                    className={`inline-flex size-7 cursor-pointer items-center justify-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-30 ${bubbleBtnHover}`}
                  >
                    <Redo2 className="size-3.5" />
                  </button>
                  {selectedCount > 0 ? (
                    <button
                      type="button"
                      onClick={() => engineRef.current?.deleteSelection()}
                      title={`Supprimer ${selectedCount > 1 ? `les ${selectedCount} éléments sélectionnés` : "l'élément sélectionné"} (Suppr)`}
                      aria-label="Supprimer l'élément sélectionné"
                      className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full bg-rose-500/15 px-2.5 text-[11px] font-semibold text-rose-500 transition-colors hover:bg-rose-500/25"
                    >
                      <Trash2 className="size-3.5" />
                      <span>Supprimer{selectedCount > 1 ? ` (${selectedCount})` : ""}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={elementCount === 0}
                      onClick={() => engineRef.current?.clear()}
                      title="Tout effacer le tableau"
                      aria-label="Tout effacer le tableau"
                      className="inline-flex size-7 cursor-pointer items-center justify-center rounded-full text-rose-500/75 transition-colors hover:bg-rose-500/10 hover:text-rose-500 disabled:cursor-not-allowed disabled:opacity-30"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  )}
                </div>

                <div className="h-4 w-px shrink-0 bg-current opacity-15" />

                <button
                  type="button"
                  onClick={() => {
                    setInteractiveMode(false);
                    setTool("hand");
                  }}
                  title="Réduire la barre d'édition"
                  aria-label="Réduire la barre d'édition"
                  className={`inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors ${bubbleBtnHover}`}
                >
                  <ChevronUp className="size-3.5" />
                </button>
              </div>

              {tool === "select" && (
                <div
                  className={`pointer-events-none hidden rounded-full px-3 py-0.5 text-[10.5px] font-medium sm:block ${bubbleClass} opacity-85`}
                >
                  Glisser un bloc complet · Double-cliquer une valeur (ex: a = 3)
                  pour recalculer
                </div>
              )}
            </div>
          )}

          {/* Inline Text / Sticky Note / Formula Value Editor */}
          {textEdit && textEditorLayout && (
            <textarea
              ref={textAreaRef}
              value={textDraft}
              aria-label={
                textEdit.type === "note" ? labels.noteText : labels.text
              }
              placeholder={
                textEdit.type === "note" ? labels.notePlaceholder : undefined
              }
              onChange={(e) => setTextDraft(e.target.value)}
              onBlur={(e) => finishTextEdit(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  finishTextEdit(undefined);
                } else if (
                  e.key === "Enter" &&
                  (e.ctrlKey || e.metaKey || textEdit.type !== "note")
                ) {
                  if (textEdit.type === "text" && !e.shiftKey) {
                    e.preventDefault();
                    finishTextEdit(e.currentTarget.value);
                  } else if (e.ctrlKey || e.metaKey) {
                    e.preventDefault();
                    finishTextEdit(e.currentTarget.value);
                  }
                }
              }}
              style={{
                position: "absolute",
                inset: "0 auto auto 0",
                zIndex: 25,
                transformOrigin: "top left",
                transform: textEditorTransform,
                width: `${textEditorLayout.width}px`,
                height:
                  textEdit.type === "text"
                    ? undefined
                    : `${textEditorLayout.height}px`,
                padding: `${textEditorLayout.padding}px`,
                paddingTop: `${textEditorLayout.paddingTop}px`,
                fontSize: `${textEdit.fontSize}px`,
                fontFamily: textEdit.fontFamily ?? whiteboardFontFamily,
                fontWeight: textEdit.fontWeight,
                lineHeight: textEditorLayout.lineHeight,
                textAlign: textEdit.textAlign ?? "left",
                color: textEdit.stroke,
                opacity: textEdit.opacity,
                background: isLight
                  ? "rgba(255,255,255,0.9)"
                  : "rgba(15,18,26,0.9)",
                border: "1.5px solid rgba(56,189,248,0.8)",
                borderRadius: "6px",
                outline: "none",
                resize: "none",
                overflow: textEdit.type === "text" ? "hidden" : "auto",
              }}
            />
          )}

          {elementCount === 0 && !interactiveMode && (
            <div
              className={`pointer-events-none absolute inset-0 flex items-center justify-center text-xs ${
                isLight ? "text-slate-400" : "text-white/40"
              }`}
            >
              {fullPage
                ? "Demandez une explication ou cliquez sur Annoter pour tracer au tableau."
                : "Schéma en cours de préparation…"}
            </div>
          )}
        </div>
      </section>
    );
  }
);

WhiteboardCanvas.displayName = "WhiteboardCanvas";
export default WhiteboardCanvas;
