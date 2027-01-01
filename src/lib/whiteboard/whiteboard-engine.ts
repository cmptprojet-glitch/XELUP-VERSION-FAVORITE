import Konva from "konva";
import {
  bindingKey,
  connectorBendPoint,
  connectorEndPoint,
  connectorEnds,
  connectorPath,
  cornerRadius,
  findBinding,
  isConnector,
  isConnectorObscured,
  resolveBindings,
  resolveConnector,
  setConnectorBend,
  setConnectorEnds,
} from "./whiteboard-bindings";
import type { ConnectorEnd } from "./whiteboard-bindings";
import { WhiteboardHistory, zoomWhiteboardAt } from "./whiteboard-document";
import type {
  WhiteboardDocument,
  WhiteboardElement,
  WhiteboardElementType,
  WhiteboardExportOptions,
  WhiteboardStyle,
  WhiteboardTool,
  WhiteboardViewport,
} from "./whiteboard.models";
import {
  WHITEBOARD_GRID_SIZE,
  recomputeLinkedMathElements,
  snapCoordToGrid,
} from "./whiteboard-math";
import {
  isLightCanvasColor,
  normalizeWhiteboardSmiles,
  renderMoleculeToImage,
} from "./whiteboard-chemistry";
import {
  InkGroupManager,
  buildTimestampedStroke,
  detectNativeGesture,
  predictNextPoints,
  type InkElementBox,
  type InkPoint,
  type NativeGestureDetection,
  type StrokeGroup,
} from "./whiteboard-ink-engine";

type Point = { x: number; y: number };
type ConnectorHandle = ConnectorEnd | "bend";

const bindingSnapDistance = 14;
const selectionHandleSize = 11;
const selectionPadding = 5;
const eraserTrailDuration = 160;
const eraserTrailRadius = 5;
const noteTextPadding = 16;
const textLineHeight = 1.4;
const textCaretSpace = 2;

export const whiteboardFontFamily =
  '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif';

export type WhiteboardTypography = Pick<
  WhiteboardStyle,
  "fontFamily" | "fontSize" | "textAlign"
>;

export interface WhiteboardOcrOptions extends WhiteboardExportOptions {
  excludeIds?: Set<string>;
}

export interface WhiteboardOcrBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WhiteboardOcrBundle {
  dataUrl: string;
  handwritingCropDataUrl: string | null;
  elementsSummary: string;
  pencilCount: number;
  userElementIds: string[];
  userBounds: WhiteboardOcrBounds | null;
  scannedUserOnly: boolean;
}

export interface WhiteboardTextRequest {
  point: Point;
  type: "text" | "note";
  element?: WhiteboardElement;
}

interface EngineCallbacks {
  change: (
    document: WhiteboardDocument,
    canUndo: boolean,
    canRedo: boolean
  ) => void;
  selection: (elements: readonly WhiteboardElement[]) => void;
  viewport: (view: WhiteboardViewport) => void;
  editText: (request: WhiteboardTextRequest) => void;
  drawComplete?: () => void;
  inkGroupReady?: (group: StrokeGroup) => void;
  nativeGesture?: (gesture: NativeGestureDetection) => void;
}

function createId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `wb-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 9)}`;
}

function tintColor(base: string, alpha: number): string {
  const hex = base.trim();
  const m3 = /^#([0-9a-fA-F]{3})$/.exec(hex);
  if (m3) {
    const r = parseInt(m3[1][0] + m3[1][0], 16);
    const g = parseInt(m3[1][1] + m3[1][1], 16);
    const b = parseInt(m3[1][2] + m3[1][2], 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  const m6 = /^#([0-9a-fA-F]{6})$/.exec(hex);
  if (m6) {
    const r = parseInt(m6[1].slice(0, 2), 16);
    const g = parseInt(m6[1].slice(2, 4), 16);
    const b = parseInt(m6[1].slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return `rgba(56, 189, 248, ${alpha})`;
}

function getColorLuminance(hex: string | undefined): number | null {
  if (!hex || hex === "transparent") return null;
  const cleaned = hex.trim().replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) return null;
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

function resolveContrastStroke(
  stroke: string | undefined,
  isLight: boolean,
  isNote = false
): string {
  if (isNote) {
    const lum = getColorLuminance(stroke);
    if (lum !== null && lum > 0.72) return "#1e293b";
    return stroke || "#1e293b";
  }
  const lum = getColorLuminance(stroke);
  if (lum === null) return stroke || (isLight ? "#0f172a" : "#f8fafc");
  if (isLight && lum > 0.8) return "#0f172a";
  if (!isLight && lum < 0.16) return "#f8fafc";
  return stroke!;
}

const FRACTION_UNIT_SKIP_RE =
  /^(?:mol\/L|mg\/mL|g\/mol|kJ\/mol|kg\/m|m\/s|km\/h|rad\/s|tr\/min|L\/min|N\/kg|V\/m|J\/kg|g\/L|et\/ou|oui\/non)$/i;

const FRACTION_TOKEN_RE =
  /\\(?:d|t|c)?frac\{([^{}]+)\}\{([^{}]+)\}|(?<![\dA-Za-zÀ-ÿ/])([+-−]?(?:\d+(?:[.,]\d+)?π?|\d*√\d+|\d*π|[a-zA-Zθ]))\/(\d+(?:[.,]\d+)?|√\d+|[a-zA-Zπ])(?![\dA-Za-zÀ-ÿ/])/g;

function hasStackedFractionToken(text: string | undefined): boolean {
  if (!text) return false;
  FRACTION_TOKEN_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = FRACTION_TOKEN_RE.exec(text)) !== null) {
    if (!FRACTION_UNIT_SKIP_RE.test(m[0])) return true;
  }
  return false;
}

export function hasWhiteboardText(element: WhiteboardElement): boolean {
  return (
    element.type === "text" ||
    element.type === "note" ||
    ((element.type === "rectangle" ||
      element.type === "diamond" ||
      element.type === "triangle") &&
      !!element.text?.trim())
  );
}

function canEditText(element: WhiteboardElement): boolean {
  return (
    element.type === "rectangle" ||
    element.type === "diamond" ||
    element.type === "triangle" ||
    hasWhiteboardText(element)
  );
}

function arrowHead(element: WhiteboardElement): {
  pointerLength: number;
  pointerWidth: number;
} {
  const points = element.points;
  const [x, y] = element.bend ?? points ?? [];
  const length =
    points?.length === 4 && (element.startBinding || element.endBinding)
      ? Math.min(12, Math.hypot(points[2] - x, points[3] - y))
      : 11;
  return { pointerLength: length, pointerWidth: (length * 10) / 12 };
}

/** Browser-only Konva canvas engine ported from @ngstarter-ui/components/whiteboard. */
export class WhiteboardEngine {
  readonly stage: Konva.Stage;
  private readonly layer = new Konva.Layer();
  private readonly ui = new Konva.Layer();
  private readonly eraserTrail = new Konva.Line<Konva.LineConfig>({
    name: "eraser-trail",
    visible: false,
    listening: false,
    closed: true,
    tension: 0.4,
    opacity: 0.24,
  });
  private readonly eraserTrailAnimation = new Konva.Animation(
    () => this.drawEraserTrail(),
    this.ui
  );
  private readonly transformer: Konva.Transformer;
  private readonly marquee: Konva.Rect;
  private readonly connectorHandles: Record<ConnectorHandle, Konva.Circle>;
  private readonly bindingHints: Record<ConnectorEnd, Konva.Circle>;
  private paper: string;
  private noteFill: string;
  private readonly history: WhiteboardHistory;
  private nodes = new Map<string, Konva.Group>();
  private elements = new Map<string, WhiteboardElement>();
  private connected: readonly WhiteboardElement[] = [];

  private selection = new Set<string>();
  private tool: WhiteboardTool = "hand";
  private readonlyMode = true;
  private space = false;
  private draft?: WhiteboardElement;
  private draftNode?: Konva.Group;
  private textEdit?: { element: WhiteboardElement; existing: boolean };
  private notePreview?: Konva.Group;
  private start?: Point;
  private pan?: { pointer: Point; position: Point };
  private erased = new Set<string>();
  private lastErasePoint?: Point;
  private eraserTrailPoints: { point: Point; time: number }[] = [];
  private lastPenTimestamp = 0;
  private rawInkPoints: InkPoint[] = [];
  private readonly inkGroupManager = new InkGroupManager((group) => {
    this.callbacks.inkGroupReady?.(group);
  });
  private move?: {
    start: Point;
    origins: Map<string, Point>;
    started: boolean;
  };
  private connectorEdit?: {
    element: WhiteboardElement;
    handle: ConnectorHandle;
    start: Point;
    draft?: WhiteboardElement;
  };
  private pointerId?: number;
  private activePointers = new Map<number, Point>();
  private pinch?: {
    startCenter: Point;
    startDist: number;
    startViewport: WhiteboardViewport;
  };
  private lastMoveEnd = -Infinity;
  private focusRafId?: number;
  private readonly pointerListeners = new AbortController();

  toolLocked = true;
  pressureSensitive = false;
  gridSnap = true;
  style: WhiteboardStyle;

  private pointerScreenPoint(event: PointerEvent): Point {
    const rect = this.stage.content.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  private readonly preparePointer = (event: PointerEvent) => {
    if (
      event.pointerType === "mouse" &&
      event.button !== 0 &&
      event.button !== 1
    ) {
      return;
    }
    this.activePointers.set(event.pointerId, this.pointerScreenPoint(event));
    if (this.activePointers.size >= 2) {
      if (!this.pinch) {
        this.cancelGesture();
        const [p1, p2] = [...this.activePointers.values()];
        this.pinch = {
          startCenter: { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 },
          startDist: Math.max(8, Math.hypot(p2.x - p1.x, p2.y - p1.y)),
          startViewport: this.viewport,
        };
      }
      return;
    }
    if (this.pointerId !== undefined || this.transformer.isTransforming()) {
      return;
    }
    this.layer.drawHit();
    this.ui.drawHit();
  };
  private readonly movePointer = (event: PointerEvent) =>
    this.pointerMove(event);
  private readonly finishPointer = (event: PointerEvent) =>
    this.pointerUp(event);
  private readonly cancelPointer = (event: PointerEvent) => {
    if (
      event.type === "lostpointercapture" &&
      event.target !== this.stage.content
    ) {
      return;
    }
    this.activePointers.delete(event.pointerId);
    if (this.pinch && this.activePointers.size < 2) {
      this.pinch = undefined;
    }
    if (event.pointerId === this.pointerId) this.cancelGesture();
  };

  constructor(
    container: HTMLDivElement,
    document: WhiteboardDocument,
    private readonly callbacks: EngineCallbacks
  ) {
    const css = getComputedStyle(container);
    const color = (name: string) =>
      css.getPropertyValue("--ngs-whiteboard-" + name).trim();
    const accent = color("accent") || css.color || "#38bdf8";
    const handle = color("handle") || "#ffffff";
    this.paper = color("paper") || "#0d0e12";
    this.noteFill = color("note") || "#fef08a";
    this.style = {
      stroke: accent,
      fill: "transparent",
      strokeWidth: 2,
      opacity: 1,
      lineStyle: "solid",
      fontSize: 18,
    };

    this.marquee = new Konva.Rect({
      visible: false,
      listening: false,
      fill: tintColor(accent, 0.12),
      stroke: accent,
      strokeWidth: 1,
    });
    const connector = (name: ConnectorHandle) =>
      new Konva.Circle({
        name: "connector-" + name,
        visible: false,
        fill: name === "bend" ? accent : handle,
        stroke: accent,
      });
    this.connectorHandles = {
      start: connector("start"),
      end: connector("end"),
      bend: connector("bend"),
    };
    const hint = () =>
      new Konva.Circle({
        visible: false,
        listening: false,
        stroke: accent,
        fill: tintColor(accent, 0.16),
      });
    this.bindingHints = { start: hint(), end: hint() };

    this.history = new WhiteboardHistory({
      ...document,
      elements: resolveBindings(document.elements),
    });

    this.stage = new Konva.Stage({
      container,
      width: Math.max(container.clientWidth, 1),
      height: Math.max(container.clientHeight, 1),
    });
    this.stage.add(this.layer, this.ui);

    this.transformer = new Konva.Transformer({
      flipEnabled: false,
      rotateEnabled: true,
      rotateLineVisible: false,
      borderStroke: accent,
      anchorStroke: accent,
      anchorFill: handle,
      anchorSize: selectionHandleSize,
      anchorCornerRadius: selectionHandleSize / 2,
      padding: selectionPadding,
      enabledAnchors: [
        "top-left",
        "top-right",
        "bottom-left",
        "bottom-right",
      ],
      rotateAnchorOffset: 24 + 2 * selectionPadding,
      anchorStyleFunc: (anchor) => anchor.hitStrokeWidth(22),
      boundBoxFunc: (oldBox, box) =>
        box.width < Math.min(8, oldBox.width) ||
        box.height < Math.min(8, oldBox.height)
          ? oldBox
          : box,
    });

    const transformer = this.transformer;
    const rotationStem = new Konva.Shape({
      listening: false,
      stroke: transformer.borderStroke(),
      strokeWidth: transformer.borderStrokeWidth(),
      sceneFunc: (context, shape) => {
        if (!transformer.nodes().length || !transformer.rotateEnabled()) return;
        const [a, b, c, d, x, y] = shape
          .getAbsoluteTransform()
          .copy()
          .invert()
          .multiply(transformer.getAbsoluteTransform())
          .getMatrix();
        context.transform(a, b, c, d, x, y);
        const center = transformer.width() / 2;
        const padding = transformer.padding();
        context.beginPath();
        context.moveTo(center, padding - transformer.rotateAnchorOffset());
        context.lineTo(center, -padding);
        context.strokeShape(shape);
      },
    });

    this.ui.add(
      this.marquee,
      rotationStem,
      transformer,
      ...Object.values(this.bindingHints),
      ...Object.values(this.connectorHandles),
      this.eraserTrail
    );

    const signal = this.pointerListeners.signal;
    const options = { capture: true, signal };
    this.stage.content.addEventListener(
      "pointerdown",
      this.preparePointer,
      options
    );
    this.stage.content.addEventListener(
      "pointermove",
      this.movePointer,
      options
    );
    this.stage.content.addEventListener(
      "pointerup",
      this.finishPointer,
      options
    );
    this.stage.content.addEventListener(
      "pointercancel",
      this.cancelPointer,
      options
    );
    this.stage.content.addEventListener(
      "lostpointercapture",
      this.cancelPointer,
      { signal }
    );

    this.transformer.on("transform", () => this.refreshConnections());
    this.transformer.on("transformend", () => this.commitTransforms());
    this.stage.on("pointerdown", (e: Konva.KonvaEventObject<PointerEvent>) =>
      this.pointerDown(e)
    );
    this.stage.on("wheel", (e: Konva.KonvaEventObject<WheelEvent>) => {
      if (e.evt.ctrlKey || e.evt.metaKey) {
        e.evt.preventDefault();
        const p = this.stage.getPointerPosition();
        if (!p || this.pointerId !== undefined || this.transformer.isTransforming()) {
          return;
        }
        this.setViewport(
          zoomWhiteboardAt(
            this.viewport,
            p,
            this.viewport.zoom * Math.exp(-e.evt.deltaY * 0.01)
          )
        );
      } else if (!this.readonlyMode && (Math.abs(e.evt.deltaX) > 0 || e.evt.shiftKey)) {
        e.evt.preventDefault();
        this.setViewport({
          ...this.viewport,
          x: this.stage.x() - e.evt.deltaX,
          y: this.stage.y() - e.evt.deltaY,
        });
      }
    });
    this.stage.on("pointerdblclick dblclick dbltap", (e) => {
      if (
        this.readonlyMode ||
        (this.tool !== "select" && this.tool !== "hand") ||
        e.evt.timeStamp - this.lastMoveEnd < Konva.dblClickWindow
      ) {
        return;
      }
      const element = this.elementFromNode(e.target);
      if (element && canEditText(element)) {
        this.callbacks.editText({
          point: { x: element.x, y: element.y },
          type: element.type === "note" ? "note" : "text",
          element,
        });
      }
    });

    this.render();
  }

  get document(): WhiteboardDocument {
    return this.history.current;
  }

  get viewport(): WhiteboardViewport {
    return { x: this.stage.x(), y: this.stage.y(), zoom: this.stage.scaleX() };
  }

  setThemeColors(paper: string, noteFill?: string): void {
    const prevIsLight = isLightCanvasColor(this.paper);
    this.paper = paper;
    if (noteFill) this.noteFill = noteFill;
    if (prevIsLight !== isLightCanvasColor(paper) && this.elements.size > 0) {
      this.render();
    }
  }

  setGridSnap(enabled: boolean): void {
    this.gridSnap = enabled;
  }

  private expandIdsWithGroups(ids: Iterable<string>): Set<string> {
    const expanded = new Set<string>();
    const groupIds = new Set<string>();
    for (const id of ids) {
      if (!this.nodes.has(id)) continue;
      expanded.add(id);
      const el = this.elements.get(id);
      if (el?.groupId) groupIds.add(el.groupId);
    }
    if (groupIds.size > 0) {
      for (const el of this.document.elements) {
        if (el.groupId && groupIds.has(el.groupId) && this.nodes.has(el.id)) {
          expanded.add(el.id);
        }
      }
    }
    return expanded;
  }

  setDocument(document: WhiteboardDocument, animateNewIds?: Set<string>): void {
    this.finishTextEdit();
    this.cancelGesture();
    this.history.reset({
      ...document,
      elements: resolveBindings(document.elements),
    });
    this.selection.clear();
    this.render(animateNewIds);
    this.emitSelection();
  }

  resize(width: number, height: number): void {
    this.stage.size({
      width: Math.max(1, width),
      height: Math.max(1, height),
    });
  }

  redraw(): void {
    this.layer.draw();
    this.ui.draw();
  }

  setTool(tool: WhiteboardTool): void {
    if (tool === this.tool) return;
    this.cancelGesture();
    this.tool = tool;
    if (tool !== "select" && tool !== "hand") this.selection.clear();
    this.updateInteraction();
    this.emitSelection();
  }

  setReadonly(value: boolean): void {
    if (value) this.finishTextEdit();
    this.cancelGesture();
    this.readonlyMode = value;
    this.updateInteraction();
  }

  setSpace(value: boolean): void {
    if (value === this.space) return;
    if (value && !this.pan) this.cancelGesture();
    this.space = value;
    this.updateInteraction();
  }

  setViewport(view: WhiteboardViewport): void {
    if (this.start || this.move || this.connectorEdit) this.cancelGesture();
    const current = this.viewport;
    if (
      view.x === current.x &&
      view.y === current.y &&
      view.zoom === current.zoom
    ) {
      return;
    }
    this.stage.position({ x: view.x, y: view.y });
    this.stage.scale({ x: view.zoom, y: view.zoom });
    this.eraserTrail.setAttrs({
      x: -view.x / view.zoom,
      y: -view.y / view.zoom,
      scaleX: 1 / view.zoom,
      scaleY: 1 / view.zoom,
    });
    this.marquee.strokeWidth(1 / view.zoom);
    this.updateConnectorHandles();
    this.callbacks.viewport(this.viewport);
  }

  zoom(factor: number): void {
    this.setViewport(
      zoomWhiteboardAt(
        this.viewport,
        { x: this.stage.width() / 2, y: this.stage.height() / 2 },
        this.viewport.zoom * factor
      )
    );
  }

  fitToContent(left = 0, top = 0, bottom = 0, right = 0): void {
    if (!this.document.elements.length) {
      this.setViewport({ x: 0, y: 0, zoom: 1 });
      return;
    }
    // Measure in world coordinates cleanly regardless of current stage transform
    const prevPos = this.stage.position();
    const prevScale = this.stage.scale();
    this.stage.position({ x: 0, y: 0 });
    this.stage.scale({ x: 1, y: 1 });
    const bounds = this.layer.getClientRect();
    this.stage.position(prevPos);
    this.stage.scale(prevScale);

    if (bounds.width <= 0 || bounds.height <= 0) {
      this.setViewport({ x: 0, y: 0, zoom: 1 });
      return;
    }

    const width = Math.max(40, this.stage.width() - left - right);
    const height = Math.max(40, this.stage.height() - top - bottom);
    const padX = Math.min(48, width * 0.12);
    const padY = Math.min(40, height * 0.14);
    const fit = Math.max(
      0.15,
      Math.min(
        1.45,
        (width - padX) / Math.max(bounds.width, 1),
        (height - padY) / Math.max(bounds.height, 1)
      )
    );
    const zoom = fit >= 0.96 && fit < 1.04 ? 1 : fit;
    this.setViewport({
      x: left + width / 2 - (bounds.x + bounds.width / 2) * zoom,
      y: top + height / 2 - (bounds.y + bounds.height / 2) * zoom,
      zoom,
    });
  }

  private animateViewportTo(target: WhiteboardViewport, durationMs = 680): void {
    if (this.focusRafId !== undefined) {
      cancelAnimationFrame(this.focusRafId);
      this.focusRafId = undefined;
    }
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (reduced || durationMs <= 0) {
      this.setViewport(target);
      return;
    }
    const start = { ...this.viewport };
    const t0 = performance.now();
    const step = (now: number) => {
      const elapsed = now - t0;
      const p = Math.min(1, elapsed / durationMs);
      // Smooth ease-in-out cubic for cinematic, non-abrupt camera glides
      const ease =
        p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      this.setViewport({
        x: start.x + (target.x - start.x) * ease,
        y: start.y + (target.y - start.y) * ease,
        zoom: start.zoom + (target.zoom - start.zoom) * ease,
      });
      if (p < 1) {
        this.focusRafId = requestAnimationFrame(step);
      } else {
        this.focusRafId = undefined;
      }
    };
    this.focusRafId = requestAnimationFrame(step);
  }

  focusBounds(
    bounds: { x: number; y: number; width: number; height: number },
    padding?: { left?: number; top?: number; bottom?: number; right?: number },
    animate = true
  ): void {
    const left = padding?.left ?? 28;
    const top = padding?.top ?? 72;
    const bottom = padding?.bottom ?? 84;
    const right = padding?.right ?? 28;
    const width = Math.max(40, this.stage.width() - left - right);
    const height = Math.max(40, this.stage.height() - top - bottom);
    const fit = Math.max(
      0.18,
      Math.min(
        1.45,
        (width - 28) / Math.max(bounds.width, 1),
        (height - 24) / Math.max(bounds.height, 1)
      )
    );
    const target: WhiteboardViewport = {
      x: left + width / 2 - (bounds.x + bounds.width / 2) * fit,
      y: top + height / 2 - (bounds.y + bounds.height / 2) * fit,
      zoom: fit,
    };
    if (animate) this.animateViewportTo(target);
    else this.setViewport(target);
  }

  fitToContentAnimated(left = 24, top = 72, bottom = 84, right = 24): void {
    if (!this.document.elements.length) {
      this.animateViewportTo({ x: 0, y: 0, zoom: 1 });
      return;
    }
    const prevPos = this.stage.position();
    const prevScale = this.stage.scale();
    this.stage.position({ x: 0, y: 0 });
    this.stage.scale({ x: 1, y: 1 });
    const bounds = this.layer.getClientRect();
    this.stage.position(prevPos);
    this.stage.scale(prevScale);
    if (bounds.width <= 0 || bounds.height <= 0) return;
    this.focusBounds(bounds, { left, top, bottom, right }, true);
  }

  undo(): void {
    if (!this.readonlyMode && this.history.canUndo) {
      this.cancelGesture();
      this.history.undo();
      this.changed();
    }
  }

  redo(): void {
    if (!this.readonlyMode && this.history.canRedo) {
      this.cancelGesture();
      this.history.redo();
      this.changed();
    }
  }

  clear(): void {
    if (!this.readonlyMode && this.document.elements.length) this.commit([]);
  }

  deleteSelection(): void {
    if (this.selection.size) {
      this.commit(
        this.document.elements.filter((e) => !this.selection.has(e.id))
      );
    }
  }

  addElement(element: WhiteboardElement): void {
    const prevReadonly = this.readonlyMode;
    this.readonlyMode = false;
    const next: WhiteboardElement = {
      ...element,
      id: element.id || createId(),
    };
    this.selection = new Set([next.id]);
    this.history.commit(resolveBindings([...this.document.elements, next]));
    this.readonlyMode = prevReadonly;
    this.changed();
  }

  getCenterWorldPoint(): Point {
    const view = this.viewport;
    const zoom = Math.max(0.1, view.zoom);
    return {
      x: (this.stage.width() / 2 - view.x) / zoom,
      y: (this.stage.height() / 2 - view.y) / zoom,
    };
  }

  duplicateSelection(): void {
    if (this.readonlyMode || !this.selection.size) return;
    const originals = this.document.elements.filter((e) =>
      this.selection.has(e.id)
    );
    const ids = new Map(originals.map((element) => [element.id, createId()]));
    const copies = originals.map((element) => {
      const copy = {
        ...element,
        id: ids.get(element.id)!,
        x: element.x + 24,
        y: element.y + 24,
      };
      for (const end of connectorEnds) {
        const key = bindingKey[end],
          binding = copy[key];
        if (!binding) continue;
        const elementId = ids.get(binding.elementId);
        copy[key] = elementId ? { ...binding, elementId } : undefined;
      }
      return copy;
    });
    this.selection = new Set(copies.map((e) => e.id));
    this.commit([...this.document.elements, ...copies]);
  }

  selectAll(): void {
    this.selectElements(this.document.elements.map((e) => e.id));
  }

  selectElements(ids: readonly string[]): void {
    this.cancelGesture();
    this.selection = new Set(ids.filter((id) => this.nodes.has(id)));
    this.updateInteraction();
    this.emitSelection();
  }

  deselect(): void {
    this.cancelGesture();
    this.selection.clear();
    this.updateInteraction();
    this.emitSelection();
  }

  nudgeSelection(x: number, y: number): boolean {
    if (
      this.readonlyMode ||
      this.tool !== "select" ||
      !this.selection.size ||
      this.pointerId !== undefined ||
      this.transformer.isTransforming()
    ) {
      return false;
    }
    this.commit(
      this.document.elements.map((element) =>
        this.selection.has(element.id)
          ? { ...element, x: element.x + x, y: element.y + y }
          : element
      )
    );
    return true;
  }

  applyStyle(style: Partial<WhiteboardStyle>): void {
    this.style = { ...this.style, ...style };
    if (this.selection.size) {
      this.commit(
        this.document.elements.map((e) =>
          this.selection.has(e.id) ? { ...e, ...style } : e
        )
      );
    }
  }

  applyTypography(
    style: Partial<WhiteboardTypography>
  ): WhiteboardElement | undefined {
    if (this.readonlyMode) return undefined;
    this.style = { ...this.style, ...style };
    if (this.textEdit) {
      this.textEdit.element = { ...this.textEdit.element, ...style };
      return this.textEdit.element;
    }
    if (
      this.document.elements.some(
        (e) => this.selection.has(e.id) && hasWhiteboardText(e)
      )
    ) {
      this.commit(
        this.document.elements.map((e) =>
          this.selection.has(e.id) && hasWhiteboardText(e)
            ? this.withText({ ...e, ...style }, e.text ?? "")
            : e
        )
      );
    }
    return undefined;
  }

  beginTextEdit(
    request: WhiteboardTextRequest
  ): WhiteboardElement | undefined {
    if (this.readonlyMode || this.textEdit) return undefined;
    const element = request.element
      ? this.elements.get(request.element.id)
      : request.type === "note"
        ? this.createNote(request.point)
        : this.createElement("text", request.point);
    if (!element || !canEditText(element)) return undefined;
    this.textEdit = { element, existing: !!request.element };
    this.renderTextEdit();
    this.updateInteraction();
    return element;
  }

  finishTextEdit(text?: string): void {
    const edit = this.textEdit;
    if (!edit) return;
    this.textEdit = undefined;
    this.notePreview?.destroy();
    this.notePreview = undefined;
    const { element, existing } = edit;
    this.nodes.get(element.id)?.findOne("Text")?.show();
    this.updateInteraction();
    if (
      text === undefined ||
      this.readonlyMode ||
      (!text.trim() && (!existing || element.type === "text"))
    ) {
      return;
    }
    if (
      (element.type === "rectangle" ||
        element.type === "diamond" ||
        element.type === "triangle") &&
      !text.trim()
    ) {
      text = "";
    }
    if (existing) {
      const current = this.elements.get(element.id);
      if (current && (current !== element || (current.text ?? "") !== text)) {
        const updatedElements = this.document.elements.map((e) =>
          e.id === current.id ? this.withText(element, text) : e
        );
        const reactiveElements = recomputeLinkedMathElements(
          this.document.elements,
          updatedElements
        );
        this.commit(reactiveElements);
      }
    } else {
      this.completeDrawing(this.withText(element, text));
    }
  }

  textEditorLayout(element: WhiteboardElement, text: string) {
    const { width, height, fontSize, type } = element;
    if (type === "note") {
      return {
        width,
        height,
        padding: noteTextPadding,
        paddingTop: noteTextPadding,
        lineHeight: textLineHeight,
      };
    }
    if (type === "rectangle" || type === "diamond" || type === "triangle") {
      const label = this.createTextLabel({ ...element, text });
      const paddingTop = Math.max(
        0,
        ((type === "triangle" ? height * 1.16 : height) - label.height()) / 2
      );
      label.destroy();
      return {
        width,
        height: Math.max(height, fontSize),
        padding: 0,
        paddingTop,
        lineHeight: 1,
      };
    }
    const layout = this.withText(element, text);
    return {
      width: layout.width,
      height: Math.max(layout.height, fontSize * textLineHeight),
      padding: 0,
      paddingTop: 0,
      lineHeight: textLineHeight,
    };
  }

  exportPng(options: WhiteboardExportOptions = {}): string {
    const container =
      this.stage.container().ownerDocument.createElement("div");
    const stage = new Konva.Stage({ container, width: 1, height: 1 });
    try {
      const layer = new Konva.Layer();
      stage.add(layer);
      for (const e of this.document.elements) layer.add(this.createNode(e));
      layer.draw();
      const bounds = this.document.elements.length
        ? layer.getClientRect()
        : { x: 0, y: 0, width: 800, height: 600 };
      const padding = Math.max(0, options.padding ?? 32);
      const x = bounds.x - padding,
        y = bounds.y - padding;
      const width = Math.max(1, bounds.width + padding * 2),
        height = Math.max(1, bounds.height + padding * 2);
      const background = new Konva.Rect({
        x,
        y,
        width,
        height,
        fill: options.backgroundColor ?? this.paper,
        listening: false,
      });
      layer.add(background);
      background.moveToBottom();
      layer.draw();
      const pixelRatio = Math.min(
        Math.max(0.1, options.pixelRatio ?? 2),
        4,
        16384 / width,
        16384 / height,
        Math.sqrt(16777216 / (width * height))
      );
      return stage.toDataURL({ x, y, width, height, pixelRatio });
    } finally {
      stage.destroy();
    }
  }

  private normalizeInkForWhitePaper(hex: string | undefined): string {
    if (!hex || hex === "transparent") return "#111827";
    const cleaned = hex.trim().replace("#", "");
    if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) return "#111827";
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    // Very light strokes drawn in Dark Mode become crisp dark ink for OCR
    if (luminance > 0.65) return "#111827";
    return hex;
  }

  exportOcrBundle(options: WhiteboardOcrOptions = {}): WhiteboardOcrBundle {
    const doc = this.stage.container().ownerDocument;
    const isDarkPaper = !isLightCanvasColor(this.paper);
    const excludeIds = options.excludeIds;

    // Identify ONLY elements added/drawn by the user (pencil strokes OR any non-baseline element)
    const userElements = this.document.elements.filter((el) => {
      if (el.type === "pencil") return true;
      if (excludeIds && excludeIds.size > 0) return !excludeIds.has(el.id);
      return false;
    });

    const scannedUserOnly = userElements.length > 0;
    const targetElements = scannedUserOnly ? userElements : this.document.elements;
    const userElementIds = userElements.map((el) => el.id);

    const pencilElements: WhiteboardElement[] = [];
    const summaryLines: string[] = [];

    for (const el of targetElements) {
      if (el.type === "pencil") {
        pencilElements.push(el);
      } else if (el.type === "text" && el.text?.trim()) {
        summaryLines.push(`- Texte ajouté : "${el.text.trim()}"`);
      } else if (el.type === "note" && el.text?.trim()) {
        summaryLines.push(`- Note ajoutée : "${el.text.trim()}"`);
      } else if (el.type === "molecule" && el.moleculeSpec) {
        summaryLines.push(
          `- Molécule : ${el.moleculeSpec.title || ""} ${el.moleculeSpec.formula || ""} (${el.moleculeSpec.smiles || ""})`
        );
      } else if (el.text?.trim()) {
        summaryLines.push(`- ${el.type} : "${el.text.trim()}"`);
      }
    }
    if (pencilElements.length > 0) {
      summaryLines.unshift(
        `- Tracés manuscrits au crayon ajoutés par l'utilisateur : ${pencilElements.length} trait(s) libre(s).`
      );
    }

    // 1. Render targetElements (STRICTLY user-only when userElements exist) onto crisp white canvas
    const fullContainer = doc.createElement("div");
    const fullStage = new Konva.Stage({ container: fullContainer, width: 1, height: 1 });
    let dataUrl = "";
    let userBounds: WhiteboardOcrBounds | null = null;

    try {
      const layer = new Konva.Layer();
      fullStage.add(layer);
      for (const e of targetElements) {
        const forceInk = scannedUserOnly || isDarkPaper;
        const ocrEl: WhiteboardElement = forceInk
          ? {
              ...e,
              stroke:
                e.type === "pencil"
                  ? "#111827"
                  : this.normalizeInkForWhitePaper(e.stroke),
              strokeWidth:
                e.type === "pencil"
                  ? Math.max(4.5, (e.strokeWidth || 2) * 1.6)
                  : e.strokeWidth,
              opacity: 1,
            }
          : e;
        layer.add(this.createNode(ocrEl));
      }
      layer.draw();
      const rawBounds = targetElements.length
        ? layer.getClientRect()
        : { x: 0, y: 0, width: 800, height: 600 };

      if (scannedUserOnly && (rawBounds.width > 0 || rawBounds.height > 0)) {
        userBounds = {
          x: rawBounds.x,
          y: rawBounds.y,
          width: Math.max(40, rawBounds.width),
          height: Math.max(28, rawBounds.height),
        };
      }

      const padding = scannedUserOnly
        ? Math.max(48, Math.max(rawBounds.width, rawBounds.height) * 0.28)
        : Math.max(24, options.padding ?? 32);
      const x = rawBounds.x - padding;
      const y = rawBounds.y - padding;
      const width = Math.max(240, rawBounds.width + padding * 2);
      const height = Math.max(180, rawBounds.height + padding * 2);
      const background = new Konva.Rect({
        x,
        y,
        width,
        height,
        fill: "#ffffff",
        listening: false,
      });
      layer.add(background);
      background.moveToBottom();
      layer.draw();
      const pixelRatio = Math.min(
        Math.max(1.5, options.pixelRatio ?? 2),
        scannedUserOnly ? 4 : 3,
        16384 / width,
        16384 / height,
        Math.sqrt(12000000 / (width * height))
      );
      dataUrl = fullStage.toDataURL({ x, y, width, height, pixelRatio });
    } finally {
      fullStage.destroy();
    }

    // 2. Dedicated zoomed crop isolating ONLY freehand pencil handwriting strokes
    let handwritingCropDataUrl: string | null = null;
    if (pencilElements.length > 0) {
      const cropContainer = doc.createElement("div");
      const cropStage = new Konva.Stage({
        container: cropContainer,
        width: 1,
        height: 1,
      });
      try {
        const cropLayer = new Konva.Layer();
        cropStage.add(cropLayer);
        for (const p of pencilElements) {
          const highContrastStroke: WhiteboardElement = {
            ...p,
            stroke: "#111827",
            strokeWidth: Math.max(5.5, (p.strokeWidth || 2) * 1.9),
            opacity: 1,
          };
          cropLayer.add(this.createNode(highContrastStroke));
        }
        cropLayer.draw();
        const rawBounds = cropLayer.getClientRect();
        if (rawBounds.width > 0 || rawBounds.height > 0) {
          const pad = Math.max(52, Math.max(rawBounds.width, rawBounds.height) * 0.3);
          const cx = rawBounds.x - pad;
          const cy = rawBounds.y - pad;
          const cw = Math.max(240, rawBounds.width + pad * 2);
          const ch = Math.max(220, rawBounds.height + pad * 2);
          const bg = new Konva.Rect({
            x: cx,
            y: cy,
            width: cw,
            height: ch,
            fill: "#ffffff",
            listening: false,
          });
          cropLayer.add(bg);
          bg.moveToBottom();
          cropLayer.draw();
          const targetMax = 1400;
          const scale = Math.min(
            4,
            Math.max(1.8, targetMax / Math.max(cw, ch))
          );
          handwritingCropDataUrl = cropStage.toDataURL({
            x: cx,
            y: cy,
            width: cw,
            height: ch,
            pixelRatio: scale,
          });
        }
      } finally {
        cropStage.destroy();
      }
    }

    return {
      dataUrl,
      handwritingCropDataUrl,
      elementsSummary: summaryLines.join("\n"),
      pencilCount: pencilElements.length,
      userElementIds,
      userBounds,
      scannedUserOnly,
    };
  }

  destroy(): void {
    if (this.focusRafId !== undefined) {
      cancelAnimationFrame(this.focusRafId);
      this.focusRafId = undefined;
    }
    this.eraserTrailAnimation.stop();
    this.inkGroupManager.cancel();
    this.activePointers.clear();
    this.pinch = undefined;
    this.releasePointer();
    this.pointerListeners.abort();
    this.stage.destroy();
  }

  private createElement(
    type: WhiteboardElementType,
    point: Point
  ): WhiteboardElement {
    const { fontFamily, textAlign, ...style } = this.style;
    return {
      id: createId(),
      type,
      ...point,
      width: 0,
      height: 0,
      ...style,
      ...(type === "text" || type === "note"
        ? { fontFamily, textAlign }
        : {}),
    };
  }

  private createNote(point: Point): WhiteboardElement {
    const note = this.createElement("note", point);
    return {
      ...note,
      width: 210,
      height: 150,
      stroke: "#1e293b",
      fill:
        note.fill === "transparent" || !note.fill ? this.noteFill : note.fill,
    };
  }

  private createNoteText(note: WhiteboardElement): Konva.Text {
    return new Konva.Text({
      x: noteTextPadding,
      y: noteTextPadding,
      width: Math.max(1, note.width - 2 * noteTextPadding),
      text: note.text ?? "",
      fontSize: note.fontSize,
      fontFamily: note.fontFamily ?? whiteboardFontFamily,
      fontStyle: note.fontWeight?.toString() ?? "normal",
      align: note.textAlign ?? "left",
      fill: note.stroke,
      lineHeight: textLineHeight,
      wrap: "word",
    });
  }

  private createTextLabel(element: WhiteboardElement): Konva.Text {
    const isLight = isLightCanvasColor(this.paper);
    const blockShape =
      element.type === "rectangle" ||
      element.type === "diamond" ||
      element.type === "triangle";
    const hasExplicitWidth = Boolean(element.width && element.width > 0);
    return new Konva.Text({
      width: element.width || undefined,
      text: element.text ?? "",
      fontSize: element.fontSize,
      fontStyle: element.fontWeight?.toString() ?? "normal",
      fontFamily: element.fontFamily ?? whiteboardFontFamily,
      align: element.textAlign ?? (blockShape ? "center" : "left"),
      fill: resolveContrastStroke(element.stroke, isLight, false),
      lineHeight: blockShape ? 1.15 : textLineHeight,
      wrap: blockShape || hasExplicitWidth ? "word" : "none",
    });
  }

  private createStackedFractionNode(element: WhiteboardElement): Konva.Group {
    const isLight = isLightCanvasColor(this.paper);
    const color = resolveContrastStroke(element.stroke, isLight, false);
    const fontFamily = element.fontFamily ?? whiteboardFontFamily;
    const fontStyle = element.fontWeight?.toString() ?? "600";
    const baseSize = element.fontSize || 18;
    const fracSize = Math.max(10, Math.round(baseSize * 0.78));
    const lineGap = Math.max(baseSize * 2.25, fracSize * 2.75);
    const maxW = element.width && element.width > 40 ? element.width : Infinity;
    const container = new Konva.Group({ listening: true });
    const lines = (element.text ?? "").split("\n");

    let curY = 0;
    for (const line of lines) {
      FRACTION_TOKEN_RE.lastIndex = 0;
      const parts: Array<
        { kind: "text"; value: string } | { kind: "frac"; num: string; den: string }
      > = [];
      let last = 0;
      let m: RegExpExecArray | null;
      while ((m = FRACTION_TOKEN_RE.exec(line)) !== null) {
        if (FRACTION_UNIT_SKIP_RE.test(m[0])) continue;
        if (m.index > last) {
          parts.push({ kind: "text", value: line.slice(last, m.index) });
        }
        parts.push({
          kind: "frac",
          num: (m[1] ?? m[3] ?? "").trim(),
          den: (m[2] ?? m[4] ?? "").trim(),
        });
        last = m.index + m[0].length;
      }
      if (last < line.length) {
        parts.push({ kind: "text", value: line.slice(last) });
      }
      const lineHasFrac = parts.some((p) => p.kind === "frac");
      const rowHeight = lineHasFrac ? lineGap : baseSize * textLineHeight;
      let curX = 0;
      for (const part of parts) {
        if (part.kind === "text") {
          const words = Number.isFinite(maxW) ? part.value.split(/(\s+)/) : [part.value];
          for (const chunk of words) {
            if (!chunk) continue;
            const probe = new Konva.Text({
              text: chunk,
              fontSize: baseSize,
              fontStyle,
              fontFamily,
            });
            const cw = probe.width();
            probe.destroy();
            if (curX > 0 && curX + cw > maxW && !/^\s+$/.test(chunk)) {
              curX = 0;
              curY += rowHeight + 4;
            }
            if (curX === 0 && /^\s+$/.test(chunk)) continue;
            const t = new Konva.Text({
              x: curX,
              y: curY + (rowHeight - baseSize) / 2,
              text: chunk,
              fontSize: baseSize,
              fontStyle,
              fontFamily,
              fill: color,
            });
            container.add(t);
            curX += t.width();
          }
        } else {
          const numNode = new Konva.Text({
            text: part.num,
            fontSize: fracSize,
            fontStyle,
            fontFamily,
            fill: color,
            align: "center",
          });
          const denNode = new Konva.Text({
            text: part.den,
            fontSize: fracSize,
            fontStyle,
            fontFamily,
            fill: color,
            align: "center",
          });
          const colW = Math.max(18, numNode.width(), denNode.width()) + 8;
          if (curX > 0 && curX + colW > maxW) {
            curX = 0;
            curY += rowHeight + 4;
          }
          const midY = curY + rowHeight / 2;
          numNode.setAttrs({
            x: curX,
            y: midY - fracSize - 3,
            width: colW,
          });
          denNode.setAttrs({
            x: curX,
            y: midY + 4,
            width: colW,
          });
          const bar = new Konva.Line({
            points: [curX + 2, midY, curX + colW - 2, midY],
            stroke: color,
            strokeWidth: Math.max(1.5, baseSize * 0.085),
            lineCap: "round",
          });
          container.add(numNode, bar, denNode);
          curX += colW + 4;
        }
      }
      curY += rowHeight + 4;
    }
    return container;
  }

  private withText(
    element: WhiteboardElement,
    text: string
  ): WhiteboardElement {
    const updated = { ...element, text };
    if (updated.type === "note") {
      const label = this.createNoteText(updated);
      updated.height = Math.max(
        updated.height,
        label.height() + 2 * noteTextPadding
      );
      label.destroy();
    } else if (updated.type === "text") {
      const label = this.createTextLabel({ ...updated, width: 0 });
      updated.width = Math.max(
        updated.width,
        80,
        Math.min(540, Math.ceil(label.width() + textCaretSpace))
      );
      label.width(updated.width);
      updated.height = label.height();
      label.destroy();
    }
    return updated;
  }

  private createNode(e: WhiteboardElement): Konva.Group {
    const group = new Konva.Group({
      id: e.id,
      x: e.x,
      y: e.y,
      rotation: e.rotation ?? 0,
      scaleX: e.scaleX ?? 1,
      scaleY: e.scaleY ?? 1,
      opacity: e.opacity,
      listening: !e.locked,
      visible: !isConnectorObscured(e, (id) => this.elements.get(id)),
    });
    const isLightPaper = isLightCanvasColor(this.paper);
    const resolvedStroke = resolveContrastStroke(
      e.stroke,
      isLightPaper,
      e.type === "note"
    );
    const attrs = {
      stroke: resolvedStroke,
      strokeWidth: e.strokeWidth,
      fill: e.fill,
      dash:
        e.lineStyle === "dashed"
          ? [e.strokeWidth * 4.5, e.strokeWidth * 3]
          : e.lineStyle === "dotted"
            ? [e.strokeWidth, e.strokeWidth * 3]
            : [],
      lineCap: "round" as const,
      lineJoin: "round" as const,
      hitStrokeWidth: Math.max(12, e.strokeWidth),
    };
    switch (e.type) {
      case "rectangle":
        group.add(
          new Konva.Rect({
            ...attrs,
            width: e.width,
            height: e.height,
            cornerRadius: cornerRadius(e),
          })
        );
        if (e.text) {
          group.add(
            this.createTextLabel(e)
              .height(e.height)
              .verticalAlign("middle")
          );
        }
        break;
      case "diamond":
        group.add(
          new Konva.Line({
            ...attrs,
            points: [
              e.width / 2,
              0,
              e.width,
              e.height / 2,
              e.width / 2,
              e.height,
              0,
              e.height / 2,
            ],
            closed: true,
          })
        );
        if (e.text) {
          group.add(
            this.createTextLabel(e)
              .height(e.height)
              .verticalAlign("middle")
          );
        }
        break;
      case "triangle":
        group.add(
          new Konva.Line({
            ...attrs,
            points: [e.width / 2, 0, e.width, e.height, 0, e.height],
            closed: true,
          })
        );
        if (e.text) {
          group.add(
            this.createTextLabel(e)
              .y(e.height * 0.16)
              .height(e.height * 0.84)
              .verticalAlign("middle")
          );
        }
        break;
      case "ellipse":
        group.add(
          new Konva.Ellipse({
            ...attrs,
            x: e.width / 2,
            y: e.height / 2,
            radiusX: e.width / 2,
            radiusY: e.height / 2,
          })
        );
        break;
      case "arrow":
        group.add(
          new Konva.Arrow({
            ...attrs,
            ...arrowHead(e),
            ...connectorPath(e),
            fill: e.fill === "transparent" ? e.stroke : e.fill,
          })
        );
        break;
      case "line":
        group.add(
          new Konva.Line({
            ...attrs,
            fill: undefined,
            ...connectorPath(e),
          })
        );
        break;
      case "pencil":
        if (e.pressures) group.add(this.pressureStroke(e));
        else {
          group.add(
            new Konva.Line({
              ...attrs,
              fill: undefined,
              points: [...(e.points ?? [])],
              tension: 0,
              lineCap: "round",
              lineJoin: "round",
            })
          );
        }
        break;
      case "note":
        group.add(
          new Konva.Rect({
            fill: e.fill,
            width: e.width,
            height: e.height,
            cornerRadius: cornerRadius(e),
            shadowColor: "rgba(0,0,0,0.22)",
            shadowBlur: 12,
            shadowOffset: { x: 0, y: 4 },
          })
        );
        group.add(
          this.createNoteText(e).height(Math.max(0, e.height - 2 * noteTextPadding))
        );
        break;
      case "text":
        if (hasStackedFractionToken(e.text)) {
          group.add(this.createStackedFractionNode(e));
        } else {
          group.add(this.createTextLabel(e));
        }
        break;
      case "molecule": {
        const isLight = isLightCanvasColor(this.paper);
        const spec = e.moleculeSpec ?? {
          smiles: e.text ?? "",
          title: "Formule topologique",
        };
        const norm = normalizeWhiteboardSmiles(spec.smiles);
        const isReaction = spec.isReaction ?? norm.isReaction;
        const headerH = 30;
        const footerH = spec.formula ? 24 : 10;
        const imgW = Math.max(120, e.width - 20);
        const imgH = Math.max(70, e.height - headerH - footerH - 4);

        group.add(
          new Konva.Rect({
            width: e.width,
            height: e.height,
            cornerRadius: cornerRadius(e) || 14,
            fill:
              e.fill && e.fill !== "transparent"
                ? e.fill
                : isLight
                  ? "rgba(255,255,255,0.94)"
                  : "rgba(15,18,26,0.92)",
            stroke: e.stroke,
            strokeWidth: Math.max(1.2, e.strokeWidth || 1.5),
          })
        );

        const titleText =
          spec.title ||
          (isReaction ? "Schéma réactionnel" : "Formule topologique");
        group.add(
          new Konva.Text({
            x: 12,
            y: 8,
            width: Math.max(40, e.width - 24),
            text: titleText,
            fontSize: 12,
            fontStyle: "700",
            fontFamily: whiteboardFontFamily,
            fill: isLight ? "#0f172a" : "#f1f5f9",
            ellipsis: true,
            wrap: "none",
          })
        );

        group.add(
          new Konva.Line({
            points: [10, headerH, e.width - 10, headerH],
            stroke: isLight
              ? "rgba(15,23,42,0.08)"
              : "rgba(255,255,255,0.08)",
            strokeWidth: 1,
          })
        );

        const molFallback = new Konva.Text({
          x: 12,
          y: headerH + imgH / 2 - 10,
          width: Math.max(40, e.width - 24),
          text: spec.formula || norm.smiles || "Structure chimique",
          fontSize: 13,
          fontStyle: "600",
          fontFamily: '"IBM Plex Mono", ui-monospace, monospace',
          align: "center",
          fill: isLight ? "#334155" : "#cbd5e1",
        });
        group.add(molFallback);

        const cachedImg = renderMoleculeToImage(
          { ...spec, smiles: norm.smiles, isReaction },
          this.paper,
          imgW,
          imgH,
          (loadedImg) => {
            if (!group.getParent()) return;
            molFallback.hide();
            group.add(
              new Konva.Image({
                x: 10,
                y: headerH + 2,
                width: imgW,
                height: imgH,
                image: loadedImg,
                listening: false,
              })
            );
            this.layer.batchDraw();
          },
          () => {
            if (!group.getParent()) return;
            molFallback.show();
            this.layer.batchDraw();
          }
        );

        if (cachedImg) {
          molFallback.hide();
          group.add(
            new Konva.Image({
              x: 10,
              y: headerH + 2,
              width: imgW,
              height: imgH,
              image: cachedImg,
              listening: false,
            })
          );
        }

        if (spec.formula) {
          group.add(
            new Konva.Text({
              x: 12,
              y: e.height - footerH + 3,
              width: Math.max(40, e.width - 24),
              text: spec.formula,
              fontSize: 11,
              fontStyle: "500",
              fontFamily: '"IBM Plex Mono", ui-monospace, monospace',
              align: "center",
              fill: isLight ? "#475569" : "#94a3b8",
              ellipsis: true,
              wrap: "none",
            })
          );
        }
        break;
      }
    }
    return group;
  }

  private pressureStroke(element: WhiteboardElement): Konva.Shape {
    const points = element.points!,
      pressures = element.pressures!;
    let x = Infinity,
      y = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;
    for (let i = 0; i < points.length; i += 2) {
      x = Math.min(x, points[i]);
      y = Math.min(y, points[i + 1]);
      maxX = Math.max(maxX, points[i]);
      maxY = Math.max(maxY, points[i + 1]);
    }
    return new Konva.Shape({
      x,
      y,
      width: maxX - x,
      height: maxY - y,
      stroke: element.stroke,
      strokeWidth: element.strokeWidth,
      hitStrokeWidth: Math.max(12, element.strokeWidth),
      sceneFunc: (context) => {
        if (points.length < 4) return;
        context.setAttr("strokeStyle", element.stroke);
        context.setAttr("lineCap", "round");
        context.setAttr("lineJoin", "round");
        const safePressure = (idx: number): number => {
          const v = pressures[idx];
          if (Number.isFinite(v)) return Math.max(0.08, Math.min(1, v));
          const fallback = pressures[0];
          return Number.isFinite(fallback) ? Math.max(0.08, Math.min(1, fallback)) : 0.55;
        };
        for (let i = 2; i < points.length; i += 2) {
          const pIdx = i / 2;
          const xPrev = points[i - 2] - x;
          const yPrev = points[i - 1] - y;
          const xCurr = points[i] - x;
          const yCurr = points[i + 1] - y;
          const pAvg = (safePressure(pIdx - 1) + safePressure(pIdx)) * 0.5;
          context.beginPath();
          if (i >= 4) {
            const xPrev2 = points[i - 4] - x;
            const yPrev2 = points[i - 3] - y;
            const midPrevX = (xPrev2 + xPrev) * 0.5;
            const midPrevY = (yPrev2 + yPrev) * 0.5;
            const midCurrX = (xPrev + xCurr) * 0.5;
            const midCurrY = (yPrev + yCurr) * 0.5;
            context.moveTo(midPrevX, midPrevY);
            context.quadraticCurveTo(xPrev, yPrev, midCurrX, midCurrY);
            if (i === points.length - 2) {
              context.lineTo(xCurr, yCurr);
            }
          } else {
            context.moveTo(xPrev, yPrev);
            context.lineTo(xCurr, yCurr);
          }
          context.setAttr("lineWidth", element.strokeWidth * (0.25 + 0.75 * pAvg));
          context.stroke();
        }
      },
      hitFunc: (context, shape) => {
        context.beginPath();
        context.moveTo(points[0] - x, points[1] - y);
        for (let i = 2; i < points.length; i += 2) {
          context.lineTo(points[i] - x, points[i + 1] - y);
        }
        context.strokeShape(shape);
      },
    });
  }

  private render(animateNewIds?: Set<string>): void {
    this.transformer.nodes([]);
    this.layer.destroyChildren();
    this.notePreview = undefined;
    this.nodes.clear();
    this.elements = new Map(
      this.document.elements.map((element) => [element.id, element])
    );
    this.connected = this.document.elements.filter(
      (element) => element.startBinding || element.endBinding
    );
    for (const element of this.document.elements) {
      const node = this.createNode(element);
      this.nodes.set(element.id, node);
      this.layer.add(node);
      if (animateNewIds?.has(element.id)) {
        const targetOpacity = element.opacity;
        const targetY = element.y;
        node.opacity(0);
        node.y(targetY + 8);
        node.to({
          opacity: targetOpacity,
          y: targetY,
          duration: 0.24,
          easing: Konva.Easings.EaseOut,
        });
      }
    }
    this.selection = new Set(
      [...this.selection].filter((id) => this.nodes.has(id))
    );
    this.renderTextEdit();
    this.updateInteraction();
  }

  private renderTextEdit(): void {
    if (!this.textEdit) return;
    const { element, existing } = this.textEdit;
    if (existing) this.nodes.get(element.id)?.findOne("Text")?.hide();
    else if (element.type === "note") {
      this.notePreview = this.createNode(element);
      this.layer.add(this.notePreview);
    }
  }

  private updateInteraction(): void {
    const showTransformer =
      this.canEditCanvas() &&
      this.tool !== "hand" &&
      this.tool !== "eraser" &&
      !this.selectedConnector();
    const transformSelection = this.tool === "select";
    this.transformer.setAttrs({
      listening: transformSelection,
      resizeEnabled: transformSelection,
      rotateEnabled: transformSelection,
    });
    this.transformer.nodes(
      showTransformer
        ? [...this.selection].flatMap((id) => this.nodes.get(id) ?? [])
        : []
    );
    this.updateConnectorHandles();
    this.stage.container().dataset["tool"] =
      this.pan || this.space || this.readonlyMode ? "hand" : this.tool;
  }

  private canEditCanvas(): boolean {
    return !this.space && !this.pan && !this.readonlyMode && !this.textEdit;
  }

  private selectedConnector(): WhiteboardElement | undefined {
    if (
      !this.canEditCanvas() ||
      this.selection.size !== 1 ||
      (this.tool !== "select" &&
        this.tool !== "line" &&
        this.tool !== "arrow")
    ) {
      return undefined;
    }
    const element = this.elements.get(this.selection.values().next().value!);
    return element && isConnector(element) && element.points?.length === 4
      ? element
      : undefined;
  }

  private updateConnectorHandles(): void {
    const element = this.connectorEdit?.draft ?? this.selectedConnector();
    const group = element && this.nodes.get(element.id);
    const line = group?.getChildren()[0];
    if (!element || !group || !(line instanceof Konva.Line)) {
      for (const handle of Object.values(this.connectorHandles)) handle.hide();
      return;
    }
    const points = line.points(),
      end = points.length - 2;
    const [x, y] = element.bend ?? [
      (points[0] + points[end]) / 2,
      (points[1] + points[end + 1]) / 2,
    ];
    const positions = {
      start: { x: points[0], y: points[1] },
      end: { x: points[end], y: points[end + 1] },
      bend: { x, y },
    };
    const zoom = this.viewport.zoom;
    this.connectorHandles.bend.fill(
      element.bend
        ? this.transformer.anchorFill()
        : this.transformer.anchorStroke()
    );
    for (const handle of [...connectorEnds, "bend"] as const) {
      const point = group.getTransform().point(positions[handle]);
      this.connectorHandles[handle].setAttrs({
        ...point,
        radius: (selectionHandleSize + 2) / (2 * zoom),
        strokeWidth: 1 / zoom,
        hitStrokeWidth: 22 / zoom,
        visible: true,
      });
    }
  }

  private showBindingHint(end: ConnectorEnd, point?: Point): void {
    const hint = this.bindingHints[end];
    if (!point) {
      hint.hide();
      return;
    }
    const zoom = this.viewport.zoom;
    hint.setAttrs({
      ...point,
      radius: 9 / zoom,
      strokeWidth: 1.5 / zoom,
      visible: true,
    });
  }

  private liveTransform(element: WhiteboardElement): WhiteboardElement {
    const node = this.nodes.get(element.id);
    return node
      ? {
          ...element,
          ...node.position(),
          rotation: node.rotation(),
          scaleX: node.scaleX(),
          scaleY: node.scaleY(),
        }
      : element;
  }

  private readonly liveElement = (id: string): WhiteboardElement | undefined => {
    const element = this.elements.get(id);
    return element && this.liveTransform(element);
  };

  private updateConnectorPath(element: WhiteboardElement): void {
    const group = this.nodes.get(element.id);
    const line = group?.getChildren()[0];
    if (!group || !(line instanceof Konva.Line) || !element.points) return;
    group.visible(!isConnectorObscured(element, this.liveElement));
    const path = connectorPath(element);
    if (line instanceof Konva.Arrow) {
      line.setAttrs({ ...arrowHead(element), ...path });
    } else {
      line.setAttrs(path);
    }
  }

  private refreshConnections(): void {
    for (const element of this.connected) {
      this.updateConnectorPath(
        resolveConnector(this.liveTransform(element), this.liveElement)
      );
    }
    this.updateConnectorHandles();
  }

  private elementFromNode(node: Konva.Node): WhiteboardElement | undefined {
    let current: Konva.Node | null = node;
    while (current && current !== this.stage) {
      const element = this.elements.get(current.id());
      if (element && !element.locked) return element;
      current = current.getParent();
    }
    return undefined;
  }

  private capturePointer(e: PointerEvent): void {
    this.pointerId = e.pointerId;
    if (e.isTrusted) this.stage.content.setPointerCapture(e.pointerId);
  }

  private releasePointer(): void {
    const pointerId = this.pointerId;
    this.pointerId = undefined;
    if (
      pointerId !== undefined &&
      this.stage.content.hasPointerCapture(pointerId)
    ) {
      this.stage.content.releasePointerCapture(pointerId);
    }
  }

  private pointerDown(event: Konva.KonvaEventObject<PointerEvent>): void {
    const e = event.evt;
    if (e.pointerType === "pen") {
      this.lastPenTimestamp = performance.now();
      this.inkGroupManager.notifyPenDown();
    } else if (
      e.pointerType === "touch" &&
      this.activePointers.size < 2 &&
      performance.now() - this.lastPenTimestamp < 850
    ) {
      // Palm rejection: ignore accidental single-finger palm contact right after stylus input
      return;
    }
    if (
      this.activePointers.size >= 2 ||
      this.pinch ||
      (e.pointerType === "mouse" && e.button !== 0 && e.button !== 1) ||
      this.pointerId !== undefined ||
      this.transformer.isTransforming()
    ) {
      return;
    }
    if (this.textEdit) {
      this.stage.container().focus({ preventScroll: true });
      return;
    }
    const screen = this.stage.getPointerPosition(),
      point = this.stage.getRelativePointerPosition();
    if (!screen || !point) return;
    this.stage.container().focus({ preventScroll: true });
    if (this.space || e.button === 1 || this.readonlyMode) {
      e.preventDefault();
      this.pan = { pointer: screen, position: this.stage.position() };
      this.capturePointer(e);
      this.updateInteraction();
      return;
    }
    if (this.tool === "hand") {
      const element = this.elementFromNode(event.target);
      if (element) {
        e.preventDefault();
        // Hand grabs a single element unless the user already selected multiple elements (e.g. Select All)
        const targetIds =
          this.selection.size > 1 && this.selection.has(element.id)
            ? [...this.selection]
            : [element.id];
        this.selection = new Set(targetIds);
        this.updateInteraction();
        this.emitSelection();
        this.move = {
          start: point,
          origins: new Map(
            [...this.selection].map((id) => [
              id,
              this.nodes.get(id)!.position(),
            ])
          ),
          started: false,
        };
        this.capturePointer(e);
        return;
      }
      e.preventDefault();
      this.pan = { pointer: screen, position: this.stage.position() };
      this.capturePointer(e);
      this.updateInteraction();
      return;
    }
    if (event.target.getParent() === this.transformer) return;
    const connector = this.selectedConnector();
    const handle = (["start", "end", "bend"] as const).find(
      (key) => event.target === this.connectorHandles[key]
    );
    if (connector && handle) {
      this.connectorEdit = { element: connector, handle, start: point };
      this.capturePointer(e);
      return;
    }
    if (this.tool === "select") {
      const element = this.elementFromNode(event.target);
      if (element) {
        const targetIds =
          !e.altKey && element.groupId
            ? [...this.expandIdsWithGroups([element.id])]
            : [element.id];
        if (e.shiftKey || e.metaKey || e.ctrlKey) {
          if (this.selection.has(element.id)) {
            targetIds.forEach((id) => this.selection.delete(id));
          } else {
            targetIds.forEach((id) => this.selection.add(id));
          }
        } else if (!this.selection.has(element.id)) {
          this.selection = new Set(targetIds);
        }
        this.updateInteraction();
        this.emitSelection();
        if (this.selection.has(element.id)) {
          this.move = {
            start: point,
            origins: new Map(
              [...this.selection].map((id) => [
                id,
                this.nodes.get(id)!.position(),
              ])
            ),
            started: false,
          };
          this.capturePointer(e);
        }
        return;
      }
      if (!e.shiftKey) this.selection.clear();
      this.start = point;
      this.marquee.setAttrs({
        x: point.x,
        y: point.y,
        width: 0,
        height: 0,
        visible: true,
      });
      this.updateInteraction();
      this.emitSelection();
      this.capturePointer(e);
      return;
    }
    if (this.selection.size) {
      this.selection.clear();
      this.updateInteraction();
      this.emitSelection();
    }
    this.start = point;
    this.capturePointer(e);
    if (this.tool === "text" || this.tool === "note") return;
    if (this.tool === "eraser") {
      this.clearEraserTrail();
      this.eraserTrail.fill(getComputedStyle(this.stage.container()).color);
      this.eraseTo(screen);
      return;
    }
    this.draft = this.createElement(this.tool, point);
    if (["pencil", "line", "arrow"].includes(this.tool)) {
      this.draft.points = [0, 0, 0.01, 0.01];
    }
    if (this.tool === "pencil") {
      this.inkGroupManager.notifyPenDown();
      const p0 = e.pressure > 0 ? e.pressure : 0.55;
      this.rawInkPoints = [
        {
          x: point.x,
          y: point.y,
          t: performance.now(),
          pressure: p0,
          tiltX: e.tiltX,
          tiltY: e.tiltY,
          pointerType: e.pointerType || "mouse",
        },
      ];
    }
    if (
      this.tool === "pencil" &&
      this.pressureSensitive &&
      e.pointerType === "pen"
    ) {
      const p = e.pressure > 0 ? e.pressure : 0.55;
      this.draft.pressures = [p, p];
    }
    this.draftNode = this.createNode(this.draft).listening(false);
    this.layer.add(this.draftNode);
  }

  private pointerMove(event: PointerEvent): void {
    if (this.activePointers.has(event.pointerId)) {
      this.activePointers.set(event.pointerId, this.pointerScreenPoint(event));
    }
    if (this.pinch && this.activePointers.size >= 2) {
      event.preventDefault();
      const [p1, p2] = [...this.activePointers.values()];
      const center = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
      const dist = Math.max(8, Math.hypot(p2.x - p1.x, p2.y - p1.y));
      const { startCenter, startDist, startViewport } = this.pinch;
      const nextZoom = Math.min(
        4,
        Math.max(0.2, startViewport.zoom * (dist / startDist))
      );
      const nextX =
        center.x -
        ((startCenter.x - startViewport.x) / startViewport.zoom) * nextZoom;
      const nextY =
        center.y -
        ((startCenter.y - startViewport.y) / startViewport.zoom) * nextZoom;
      this.setViewport({ x: nextX, y: nextY, zoom: nextZoom });
      return;
    }
    if (event.pointerId !== this.pointerId) return;
    this.stage.setPointersPositions(event);
    const screen = this.stage.getPointerPosition(),
      point = this.stage.getRelativePointerPosition();
    if (!screen || !point) return;
    if (this.pan) {
      this.setViewport({
        ...this.viewport,
        x: this.pan.position.x + screen.x - this.pan.pointer.x,
        y: this.pan.position.y + screen.y - this.pan.pointer.y,
      });
      return;
    }
    if (this.connectorEdit) {
      this.moveConnectorHandle(point, event);
      return;
    }
    if (this.move) {
      const { start, origins } = this.move;
      let x = point.x - start.x,
        y = point.y - start.y;
      if (!this.move.started && Math.hypot(x, y) * this.viewport.zoom < 3) {
        return;
      }
      this.move.started = true;
      if (this.gridSnap && !event.shiftKey) {
        x = snapCoordToGrid(x, WHITEBOARD_GRID_SIZE);
        y = snapCoordToGrid(y, WHITEBOARD_GRID_SIZE);
      }
      for (const [id, origin] of origins) {
        this.nodes.get(id)?.position({ x: origin.x + x, y: origin.y + y });
      }
      this.refreshConnections();
      return;
    }
    if (!this.start) return;
    if (this.tool === "eraser") {
      this.eraseTo(screen);
      return;
    }
    const width = Math.abs(point.x - this.start.x),
      height = Math.abs(point.y - this.start.y);
    if (this.tool === "select") {
      this.marquee.setAttrs({
        x: Math.min(point.x, this.start.x),
        y: Math.min(point.y, this.start.y),
        width,
        height,
      });
      return;
    }
    if (!this.draft) return;
    if (this.tool === "pencil") {
      const coalesced =
        typeof event.getCoalescedEvents === "function"
          ? event.getCoalescedEvents()
          : [];
      const samples = coalesced.length > 0 ? coalesced : [event];
      const minSpacing = Math.max(0.35, 0.55 / this.viewport.zoom);
      let nextPoints = this.draft.points!;
      let nextPressures = this.draft.pressures;
      let addedAny = false;
      let maxW = this.draft.width;
      let maxH = this.draft.height;

      for (const sample of samples) {
        this.stage.setPointersPositions(sample);
        const sPoint = this.stage.getRelativePointerPosition();
        if (!sPoint) continue;
        const sx = sPoint.x - this.start.x;
        const sy = sPoint.y - this.start.y;
        const lastX = nextPoints[nextPoints.length - 2];
        const lastY = nextPoints[nextPoints.length - 1];
        if (Math.hypot(sx - lastX, sy - lastY) < minSpacing) {
          continue;
        }
        nextPoints = [...nextPoints, sx, sy];
        maxW = Math.max(maxW, Math.abs(sx));
        maxH = Math.max(maxH, Math.abs(sy));
        const rawPressure = sample.pressure > 0 ? sample.pressure : 0.55;
        this.rawInkPoints.push({
          x: sPoint.x,
          y: sPoint.y,
          t: performance.now(),
          pressure: rawPressure,
          tiltX: sample.tiltX,
          tiltY: sample.tiltY,
          pointerType: sample.pointerType || event.pointerType || "mouse",
        });
        if (sample.pointerType === "pen" || event.pointerType === "pen") {
          this.lastPenTimestamp = performance.now();
        }
        if (nextPressures) {
          const pressure =
            event.type === "pointerup"
              ? nextPressures.at(-1)!
              : rawPressure;
          nextPressures = [
            ...nextPressures,
            Math.max(0.08, Math.min(1, pressure)),
          ];
        }
        addedAny = true;
      }

      if (!addedAny) {
        return;
      }
      this.draft.points = nextPoints;
      if (nextPressures) {
        this.draft.pressures = nextPressures;
      }
      this.draft.width = Math.max(width, maxW);
      this.draft.height = Math.max(height, maxH);
    } else if (this.tool === "line" || this.tool === "arrow") {
      let x = point.x - this.start.x,
        y = point.y - this.start.y;
      if (event.shiftKey) {
        const step = Math.PI / 12;
        const angle = Math.round(Math.atan2(y, x) / step) * step;
        const length = Math.hypot(x, y);
        x = Math.cos(angle) * length;
        y = Math.sin(angle) * length;
      }
      const end = { x: this.start.x + x, y: this.start.y + y };
      const bind = !event.ctrlKey && !event.metaKey;
      const tolerance = bindingSnapDistance / this.viewport.zoom;
      const startSnap = bind
        ? findBinding(this.document.elements, this.start, end, tolerance)
        : undefined;
      const endSnap = bind
        ? findBinding(
            this.document.elements,
            end,
            startSnap?.point ?? this.start,
            tolerance,
            startSnap?.binding.elementId
          )
        : undefined;
      this.draft = resolveConnector(
        setConnectorEnds(
          {
            ...this.draft,
            points: [0, 0, x, y],
            width: Math.abs(x),
            height: Math.abs(y),
            startBinding: startSnap?.binding,
            endBinding: endSnap?.binding,
          },
          startSnap?.point,
          endSnap?.point
        ),
        this.liveElement
      );
      this.showBindingHint(
        "start",
        this.draft.startBinding
          ? connectorEndPoint(this.draft, "start")
          : undefined
      );
      this.showBindingHint(
        "end",
        this.draft.endBinding
          ? connectorEndPoint(this.draft, "end")
          : undefined
      );
    } else {
      const size = Math.max(width, height);
      this.draft.width = event.shiftKey ? size : width;
      this.draft.height = event.shiftKey ? size : height;
      this.draft.x =
        point.x < this.start.x ? this.start.x - this.draft.width : this.start.x;
      this.draft.y =
        point.y < this.start.y
          ? this.start.y - this.draft.height
          : this.start.y;
    }
    if (this.tool === "pencil") {
      this.draft.width = Math.max(this.draft.width, width);
      this.draft.height = Math.max(this.draft.height, height);
    }
    this.draftNode?.destroy();
    // Apply 1-2 frame trajectory prediction to the live preview only (retroactively corrected next frame)
    if (this.tool === "pencil" && this.rawInkPoints.length >= 3 && this.draft.points) {
      const predicted = predictNextPoints(this.rawInkPoints, 2);
      if (predicted.length > 0 && this.start) {
        const previewPoints = [...this.draft.points];
        for (const p of predicted) {
          previewPoints.push(p.x - this.start.x, p.y - this.start.y);
        }
        const previewElement: WhiteboardElement = {
          ...this.draft,
          points: previewPoints,
        };
        this.draftNode = this.createNode(previewElement).listening(false);
        this.layer.add(this.draftNode);
        return;
      }
    }
    this.draftNode = this.createNode(this.draft).listening(false);
    this.layer.add(this.draftNode);
  }

  private moveConnectorHandle(point: Point, event: PointerEvent): void {
    const edit = this.connectorEdit!;
    const { element, handle, start } = edit;
    const x = point.x - start.x,
      y = point.y - start.y;
    const zoom = this.viewport.zoom;
    if (!edit.draft && Math.hypot(x, y) * zoom < 3) return;
    const original =
      handle === "bend"
        ? connectorBendPoint(element)
        : connectorEndPoint(element, handle);
    const destination = { x: original.x + x, y: original.y + y };
    if (handle === "bend") {
      const midpoint = connectorBendPoint({ ...element, bend: undefined });
      const straight =
        Math.hypot(destination.x - midpoint.x, destination.y - midpoint.y) *
          zoom <
        3;
      const bent = setConnectorBend(
        element,
        straight ? undefined : destination
      );
      edit.draft =
        bent === element ? element : resolveConnector(bent, this.liveElement);
      this.updateConnectorPath(edit.draft);
      this.updateConnectorHandles();
      return;
    }
    const end = handle;
    const opposite = end === "start" ? "end" : "start";
    const other = element.bend
      ? connectorBendPoint(element)
      : connectorEndPoint(element, opposite);
    const snap =
      event.ctrlKey || event.metaKey
        ? undefined
        : findBinding(
            this.document.elements,
            destination,
            other,
            bindingSnapDistance / zoom,
            element[bindingKey[opposite]]?.elementId
          );
    const target = snap?.point ?? destination;
    edit.draft = resolveConnector(
      setConnectorEnds(
        { ...element, [bindingKey[end]]: snap?.binding },
        end === "start" ? target : undefined,
        end === "end" ? target : undefined
      ),
      this.liveElement
    );
    this.updateConnectorPath(edit.draft);
    this.updateConnectorHandles();
    this.showBindingHint(
      end,
      edit.draft[bindingKey[end]] ? connectorEndPoint(edit.draft, end) : undefined
    );
  }

  private pointerUp(event: PointerEvent): void {
    this.activePointers.delete(event.pointerId);
    if (this.pinch) {
      if (this.activePointers.size < 2) {
        this.pinch = undefined;
      }
      return;
    }
    if (event.pointerId !== this.pointerId) return;
    this.pointerMove(event);
    this.releasePointer();
    for (const end of connectorEnds) this.showBindingHint(end);
    if (this.pan) {
      this.pan = undefined;
      this.updateInteraction();
      return;
    }
    if (this.connectorEdit) {
      const { draft, element } = this.connectorEdit;
      this.connectorEdit = undefined;
      if (draft && draft !== element) {
        this.commit(
          this.document.elements.map((el) =>
            el.id === draft.id ? draft : el
          )
        );
      }
      return;
    }
    if (this.move) {
      const { started } = this.move;
      this.move = undefined;
      if (started) {
        this.lastMoveEnd = event.timeStamp;
        this.commitTransforms();
      }
      return;
    }
    if (!this.start) return;
    if (this.tool === "select") {
      const bounds = this.marquee.getClientRect({ skipStroke: true });
      if (Math.max(bounds.width, bounds.height) > 3) {
        const hitIds: string[] = [];
        for (const [id, node] of this.nodes) {
          if (
            !this.elements.get(id)?.locked &&
            node.isVisible() &&
            Konva.Util.haveIntersection(bounds, node.getClientRect())
          ) {
            hitIds.push(id);
          }
        }
        const expanded = this.expandIdsWithGroups(hitIds);
        expanded.forEach((id) => this.selection.add(id));
      }
      this.marquee.hide();
      this.start = undefined;
      this.updateInteraction();
      this.emitSelection();
      return;
    }
    const start = this.start;
    this.start = undefined;
    if (this.tool === "text" || this.tool === "note") {
      const point = this.stage.getRelativePointerPosition();
      if (
        point &&
        Math.hypot(point.x - start.x, point.y - start.y) * this.viewport.zoom < 3
      ) {
        this.callbacks.editText({ point: start, type: this.tool });
      }
      return;
    }
    if (this.tool === "eraser") {
      if (this.erased.size) {
        this.commit(
          this.document.elements.filter((e) => !this.erased.has(e.id))
        );
      }
      this.erased.clear();
      this.lastErasePoint = undefined;
      return;
    }
    const draft = this.draft;
    this.draft = undefined;
    this.draftNode?.destroy();
    this.draftNode = undefined;
    if (draft) {
      const { width, height, type } = draft;
      const minSize = 3 / this.viewport.zoom;
      const end = this.stage.getRelativePointerPosition();
      const largeEnough = isConnector(draft)
        ? !!end &&
          Math.hypot(end.x - start.x, end.y - start.y) >= minSize &&
          Math.hypot(width, height) >= minSize
        : Math.min(width, height) >= minSize;
      if (type === "pencil") {
        const capturedRaw = this.rawInkPoints;
        this.rawInkPoints = [];
        if (capturedRaw.length >= 3) {
          const tsStroke = buildTimestampedStroke(
            draft.id,
            capturedRaw,
            this.stage.width() || 1200
          );
          const elementBoxes: InkElementBox[] = this.document.elements.map((el) => ({
            id: el.id,
            x: el.x,
            y: el.y,
            width: Math.max(8, el.width),
            height: Math.max(8, el.height),
          }));
          // Native editing gesture detection BEFORE handwriting OCR
          const gesture = detectNativeGesture(tsStroke, elementBoxes);
          if (gesture.kind === "scribble" || gesture.kind === "strikethrough") {
            if (gesture.targetIds.length > 0 && gesture.confidence >= 0.78) {
              const eraseSet = new Set(gesture.targetIds);
              this.commit(
                this.document.elements.filter((el) => !eraseSet.has(el.id))
              );
              this.callbacks.nativeGesture?.(gesture);
              return;
            }
          } else if (gesture.kind === "lasso_circle" && gesture.targetIds.length > 0) {
            this.selection = new Set(gesture.targetIds);
            this.updateInteraction();
            this.emitSelection();
            this.callbacks.nativeGesture?.(gesture);
            return;
          } else if (gesture.kind === "brace" && gesture.targetIds.length >= 2) {
            const grpId = createId();
            const targetSet = new Set(gesture.targetIds);
            this.commit(
              this.document.elements.map((el) =>
                targetSet.has(el.id) ? { ...el, groupId: grpId } : el
              )
            );
            this.selection = targetSet;
            this.emitSelection();
            this.callbacks.nativeGesture?.(gesture);
            return;
          }

          // Store smoothed spline coordinates (relative to start) + 1-to-1 resampled pressures
          const smoothedRel: number[] = [];
          const smoothedPressures: number[] = [];
          for (const p of tsStroke.points) {
            smoothedRel.push(p.x - start.x, p.y - start.y);
            smoothedPressures.push(
              Number.isFinite(p.pressure) ? Math.max(0.08, Math.min(1, p.pressure)) : 0.55
            );
          }
          const finalDraft: WhiteboardElement = {
            ...draft,
            points: smoothedRel.length >= 4 ? smoothedRel : draft.points,
            pressures:
              draft.pressures && smoothedRel.length >= 4
                ? smoothedPressures
                : draft.pressures,
          };
          this.completeDrawing(finalDraft);
          this.inkGroupManager.pushStroke(tsStroke);
          return;
        }
        this.completeDrawing(draft);
      } else if (largeEnough) {
        this.completeDrawing(draft);
      }
    }
  }

  private completeDrawing(element: WhiteboardElement): void {
    const cleanElement: WhiteboardElement = {
      ...element,
      groupId: undefined,
      zoneId: undefined,
    };
    const returnToSelection = !this.toolLocked && cleanElement.type !== "pencil";
    if (returnToSelection) this.tool = "select";
    // Avoid flashing a blue bounding box around every handwritten letter
    this.selection =
      cleanElement.type === "pencil" ? new Set() : new Set([cleanElement.id]);
    this.commit([...this.document.elements, cleanElement]);
    if (returnToSelection) this.callbacks.drawComplete?.();
  }

  private eraseTo(point: Point): void {
    const previous = this.eraserTrailPoints.at(-1)?.point;
    if (
      !previous ||
      Math.hypot(point.x - previous.x, point.y - previous.y) >= 1
    ) {
      this.eraserTrailPoints.push({ point, time: performance.now() });
      if (
        this.eraserTrailPoints.length > 1 &&
        !this.eraserTrailAnimation.isRunning()
      ) {
        this.eraserTrailAnimation.start();
      }
    }
    const start = this.lastErasePoint ?? point;
    this.lastErasePoint = point;
    const x = point.x - start.x,
      y = point.y - start.y;
    const steps = Math.max(1, Math.ceil(Math.hypot(x, y) / 2));
    for (let i = 1; i <= steps; i++) {
      const sample = {
        x: start.x + (x * i) / steps,
        y: start.y + (y * i) / steps,
      };
      for (
        let hit = this.layer.getIntersection(sample);
        hit;
        hit = this.layer.getIntersection(sample)
      ) {
        const element = this.elementFromNode(hit);
        const node = element && this.nodes.get(element.id);
        if (!element || !node || this.erased.has(element.id)) break;
        this.erased.add(element.id);
        node.opacity(0.15).listening(false);
        this.layer.drawHit();
      }
    }
  }

  private drawEraserTrail(): void {
    const now = performance.now();
    while (
      this.eraserTrailPoints.length &&
      now - this.eraserTrailPoints[0].time >= eraserTrailDuration
    ) {
      this.eraserTrailPoints.shift();
    }
    if (this.eraserTrailPoints.length < 2) {
      this.eraserTrail.hide();
      if (!this.eraserTrailPoints.length) this.eraserTrailAnimation.stop();
      return;
    }
    const first = this.eraserTrailPoints[0].point;
    const last = this.eraserTrailPoints.at(-1)!.point;
    const outline = [first.x, first.y];
    const farSide: Point[] = [];
    for (let i = 1; i < this.eraserTrailPoints.length; i++) {
      const { point: a, time: start } = this.eraserTrailPoints[i - 1];
      const { point: b, time: end } = this.eraserTrailPoints[i];
      const radius =
        eraserTrailRadius *
        (1 - (now - (start + end) / 2) / eraserTrailDuration);
      const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const dx = ((b.y - a.y) / length) * radius,
        dy = ((b.x - a.x) / length) * radius;
      const x = (a.x + b.x) / 2,
        y = (a.y + b.y) / 2;
      outline.push(x - dx, y + dy);
      farSide.push({ x: x + dx, y: y - dy });
    }
    outline.push(last.x, last.y);
    for (const { x, y } of farSide.reverse()) outline.push(x, y);
    this.eraserTrail.points(outline).show();
  }

  private clearEraserTrail(): void {
    this.eraserTrailAnimation.stop();
    this.eraserTrailPoints = [];
    this.eraserTrail.hide();
  }

  private cancelGesture(): void {
    this.clearEraserTrail();
    this.releasePointer();
    this.pan = undefined;
    this.start = undefined;
    if (this.move) {
      for (const [id, origin] of this.move.origins) {
        this.nodes.get(id)?.position(origin);
      }
      this.move = undefined;
      this.refreshConnections();
    }
    if (this.connectorEdit) {
      this.updateConnectorPath(this.connectorEdit.element);
      this.connectorEdit = undefined;
    }
    for (const end of connectorEnds) this.showBindingHint(end);
    this.draft = undefined;
    this.draftNode?.destroy();
    this.draftNode = undefined;
    this.marquee.hide();
    this.lastErasePoint = undefined;
    for (const id of this.erased) {
      const element = this.elements.get(id);
      if (element) {
        this.nodes.get(id)?.opacity(element.opacity).listening(true);
      }
    }
    this.erased.clear();
    this.updateInteraction();
  }

  private commitTransforms(): void {
    let changed = false;
    const elements = this.document.elements.map((element) => {
      const node = this.selection.has(element.id)
        ? this.nodes.get(element.id)
        : undefined;
      if (!node) return element;
      const { x, y } = node.position();
      const rotation = node.rotation(),
        scaleX = node.scaleX(),
        scaleY = node.scaleY();
      if (
        x === element.x &&
        y === element.y &&
        rotation === (element.rotation ?? 0) &&
        scaleX === (element.scaleX ?? 1) &&
        scaleY === (element.scaleY ?? 1)
      ) {
        return element;
      }
      changed = true;
      return { ...element, x, y, rotation, scaleX, scaleY };
    });
    if (changed) this.commit(elements);
  }

  private commit(elements: readonly WhiteboardElement[]): void {
    if (this.readonlyMode) return;
    this.history.commit(resolveBindings(elements));
    this.changed();
  }

  private changed(): void {
    this.render();
    this.emitSelection();
    this.callbacks.change(
      this.document,
      this.history.canUndo,
      this.history.canRedo
    );
  }

  private emitSelection(): void {
    this.callbacks.selection(
      this.document.elements.filter((e) => this.selection.has(e.id))
    );
  }
}
