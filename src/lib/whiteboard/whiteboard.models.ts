export type WhiteboardElementType =
  | "pencil"
  | "rectangle"
  | "triangle"
  | "diamond"
  | "ellipse"
  | "arrow"
  | "line"
  | "text"
  | "note"
  | "molecule";

export type WhiteboardTool = WhiteboardElementType | "select" | "hand" | "eraser";
export type WhiteboardLineStyle = "solid" | "dashed" | "dotted";
export type WhiteboardLocale = "fr" | "en";

export interface WhiteboardMoleculeSpec {
  smiles: string;
  title?: string;
  formula?: string;
  isReaction?: boolean;
  /** True renders explicit terminal carbons & hydrogens; false renders pure topological zigzag. */
  explicitHydrogens?: boolean;
  terminalCarbons?: boolean;
  style?: "topological" | "condensed" | "reaction";
}

export interface WhiteboardZoneInfo {
  id: string;
  label: string;
  shortLabel: string;
  role: "explanation" | "example" | "extra";
  accent: string;
  bounds: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

export interface WhiteboardStyle {
  stroke: string;
  fill: string;
  strokeWidth: number;
  opacity: number;
  lineStyle: WhiteboardLineStyle;
  fontSize: number;
  fontFamily?: string;
  textAlign?: "left" | "center" | "right";
}

/** A point on a block outline, in fractions of its local width and height. */
export interface WhiteboardBinding {
  elementId: string;
  anchor: readonly [x: number, y: number];
}

export interface WhiteboardCalcSpec {
  kind: "pythagore" | "suite-arith";
  calcGroup: string;
  role:
    | "side-a"
    | "side-b"
    | "side-c"
    | "area-a"
    | "area-b"
    | "edge-a"
    | "edge-b"
    | "edge-c"
    | "right-angle-1"
    | "right-angle-2"
    | "box-a"
    | "box-b"
    | "formula"
    | "substitution"
    | "result"
    | "u0"
    | "ratio"
    | "suite-step";
  a?: number;
  b?: number;
  c?: number;
  u0?: number;
  r?: number;
  stepIndex?: number;
  originX?: number;
  originY?: number;
}

/** Coordinates are in canvas space, independent of viewport size, pan and zoom. */
export interface WhiteboardElement extends WhiteboardStyle {
  id: string;
  type: WhiteboardElementType;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Logical block identifier so related shapes/labels move together as one group. */
  groupId?: string;
  /** Optional human-readable label for the group. */
  groupLabel?: string;
  /** Optional zone container metadata for navigable box layout. */
  zoneId?: string;
  /** Non-interactive background frame / container that should not capture drag gestures. */
  locked?: boolean;
  /** Native molecule rendering specification powered by smiles-drawer. */
  moleculeSpec?: WhiteboardMoleculeSpec;
  /** Reactive mathematical metadata so editing a value updates linked calculations & grid geometry. */
  calcSpec?: WhiteboardCalcSpec;
  /** Corner radius in canvas units for rectangles and notes. Clamped to half the shorter side. */
  cornerRadius?: number;
  /** CSS numeric weight for canvas labels and the inline editor. */
  fontWeight?: number;
  rotation?: number;
  scaleX?: number;
  scaleY?: number;
  /** Flat, element-local x/y pairs for pencil strokes, lines and arrows. */
  points?: readonly number[];
  /** Element-local point the curve passes through, halfway between the endpoints in curve time. */
  bend?: readonly [x: number, y: number];
  /** Optional connections for lines and arrows. Points retain their last resolved positions. */
  startBinding?: WhiteboardBinding;
  endBinding?: WhiteboardBinding;
  /** Optional pen-pressure samples, one per x/y point pair. */
  pressures?: readonly number[];
  text?: string;
}

export interface WhiteboardDocument {
  version: 1;
  elements: readonly WhiteboardElement[];
}

export interface WhiteboardViewport {
  x: number;
  y: number;
  zoom: number;
}

export interface WhiteboardExportOptions {
  pixelRatio?: number;
  backgroundColor?: string;
  padding?: number;
}
