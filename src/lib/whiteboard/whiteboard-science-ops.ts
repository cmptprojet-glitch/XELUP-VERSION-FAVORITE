import { snapCoordToGrid } from "./whiteboard-math";
import type {
  WhiteboardDocument,
  WhiteboardElement,
  WhiteboardLineStyle,
  WhiteboardZoneInfo,
} from "./whiteboard.models";
import type { CompiledWhiteboardBoard } from "./whiteboard-compiler";

interface ScienceOpContext {
  cmd: Record<string, unknown>;
  cmdIndex: number;
  isLight: boolean;
  color: string;
  neutralStroke: string;
  pid: (sub: number) => string;
  nextSub: () => number;
  str: (v: unknown, fallback?: string) => string;
  num: (v: unknown, fallback: number) => number;
  lineStyleOf: (cmd: Record<string, unknown>) => WhiteboardLineStyle;
  softTintFill: (strokeHex: string, alpha?: number) => string;
  makeTextEl: (
    id: string,
    x: number,
    y: number,
    text: string,
    stroke: string,
    opts?: {
      fontSize?: number;
      fontWeight?: number;
      textAlign?: "left" | "center" | "right";
      width?: number;
      groupId?: string;
      groupLabel?: string;
    }
  ) => WhiteboardElement;
  makeLineEl: (
    id: string,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    stroke: string,
    opts?: {
      strokeWidth?: number;
      lineStyle?: WhiteboardLineStyle;
      arrow?: boolean;
      bend?: [number, number];
      groupId?: string;
      groupLabel?: string;
    }
  ) => WhiteboardElement;
}

function makeRect(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  stroke: string,
  opts?: {
    fill?: string;
    strokeWidth?: number;
    cornerRadius?: number;
    lineStyle?: WhiteboardLineStyle;
    opacity?: number;
    groupId?: string;
    groupLabel?: string;
    text?: string;
    fontSize?: number;
    fontWeight?: number;
    textAlign?: "left" | "center" | "right";
    locked?: boolean;
    zoneId?: string;
  }
): WhiteboardElement {
  return {
    id,
    type: "rectangle",
    x,
    y,
    width,
    height,
    stroke,
    fill: opts?.fill ?? "transparent",
    strokeWidth: opts?.strokeWidth ?? 1.8,
    cornerRadius: opts?.cornerRadius ?? 8,
    opacity: opts?.opacity ?? 1,
    lineStyle: opts?.lineStyle ?? "solid",
    fontSize: opts?.fontSize ?? 13,
    fontWeight: opts?.fontWeight ?? 600,
    textAlign: opts?.textAlign ?? "center",
    ...(opts?.text ? { text: opts.text } : {}),
    ...(opts?.groupId ? { groupId: opts.groupId } : {}),
    ...(opts?.groupLabel ? { groupLabel: opts.groupLabel } : {}),
    ...(opts?.locked ? { locked: true } : {}),
    ...(opts?.zoneId ? { zoneId: opts.zoneId } : {}),
  };
}

function makeEllipse(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  stroke: string,
  opts?: {
    fill?: string;
    strokeWidth?: number;
    lineStyle?: WhiteboardLineStyle;
    groupId?: string;
    groupLabel?: string;
  }
): WhiteboardElement {
  return {
    id,
    type: "ellipse",
    x,
    y,
    width,
    height,
    stroke,
    fill: opts?.fill ?? "transparent",
    strokeWidth: opts?.strokeWidth ?? 1.8,
    opacity: 1,
    lineStyle: opts?.lineStyle ?? "solid",
    fontSize: 13,
    ...(opts?.groupId ? { groupId: opts.groupId } : {}),
    ...(opts?.groupLabel ? { groupLabel: opts.groupLabel } : {}),
  };
}

function drawBond(
  out: WhiteboardElement[],
  ctx: ScienceOpContext,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  order: number,
  stroke: string,
  grp: string,
  grpLabel: string,
  lineStyle: WhiteboardLineStyle = "solid"
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * 3.6;
  const ny = (dx / len) * 3.6;

  if (order === 2) {
    out.push(
      ctx.makeLineEl(
        ctx.pid(ctx.nextSub()),
        x1 + nx * 0.75,
        y1 + ny * 0.75,
        x2 + nx * 0.75,
        y2 + ny * 0.75,
        stroke,
        { strokeWidth: 2, lineStyle, groupId: grp, groupLabel: grpLabel }
      ),
      ctx.makeLineEl(
        ctx.pid(ctx.nextSub()),
        x1 - nx * 0.75,
        y1 - ny * 0.75,
        x2 - nx * 0.75,
        y2 - ny * 0.75,
        stroke,
        { strokeWidth: 2, lineStyle, groupId: grp, groupLabel: grpLabel }
      )
    );
  } else if (order >= 3) {
    out.push(
      ctx.makeLineEl(ctx.pid(ctx.nextSub()), x1, y1, x2, y2, stroke, {
        strokeWidth: 1.9,
        lineStyle,
        groupId: grp,
        groupLabel: grpLabel,
      }),
      ctx.makeLineEl(
        ctx.pid(ctx.nextSub()),
        x1 + nx * 1.15,
        y1 + ny * 1.15,
        x2 + nx * 1.15,
        y2 + ny * 1.15,
        stroke,
        { strokeWidth: 1.9, lineStyle, groupId: grp, groupLabel: grpLabel }
      ),
      ctx.makeLineEl(
        ctx.pid(ctx.nextSub()),
        x1 - nx * 1.15,
        y1 - ny * 1.15,
        x2 - nx * 1.15,
        y2 - ny * 1.15,
        stroke,
        { strokeWidth: 1.9, lineStyle, groupId: grp, groupLabel: grpLabel }
      )
    );
  } else {
    out.push(
      ctx.makeLineEl(ctx.pid(ctx.nextSub()), x1, y1, x2, y2, stroke, {
        strokeWidth: 2.2,
        lineStyle,
        groupId: grp,
        groupLabel: grpLabel,
      })
    );
  }
}

function bondOrderFromRaw(raw: unknown): number {
  if (raw === 2 || raw === "double" || raw === "=") return 2;
  if (raw === 3 || raw === "triple" || raw === "≡" || raw === "#") return 3;
  return 1;
}

/**
 * Compiles specialized Physique-Chimie ops directly onto the Konva whiteboard.
 * Returns null if `op` is not a science op so the main compiler handles it.
 */
export function compileScienceOp(
  op: string,
  ctx: ScienceOpContext
): WhiteboardElement[] | null {
  const { cmd, cmdIndex, isLight, color, neutralStroke } = ctx;
  const out: WhiteboardElement[] = [];

  // 1) Native SMILES topological formula or chemical reaction rendered via smiles-drawer
  if (
    op === "molecule" ||
    op === "smiles" ||
    op === "topologique" ||
    op === "reaction" ||
    op === "reac"
  ) {
    const rawSmiles = String(
      cmd.smiles ?? cmd.reaction ?? cmd.code ?? ""
    ).trim();
    if (!rawSmiles) return out;
    const isReaction =
      op === "reaction" || op === "reac" || rawSmiles.includes(">>");
    const x = snapCoordToGrid(ctx.num(cmd.x, 60));
    const y = snapCoordToGrid(ctx.num(cmd.y, 40));
    const w = Math.max(
      220,
      ctx.num(cmd.w ?? cmd.width, isReaction ? 380 : 280)
    );
    const h = Math.max(
      150,
      ctx.num(cmd.h ?? cmd.height, isReaction ? 190 : 200)
    );
    const title = ctx.str(cmd.title ?? cmd.name);
    const formula = ctx.str(cmd.formula ?? cmd.brute);
    const condensed =
      cmd.condensed === true ||
      cmd.showCarbons === true ||
      cmd.terminalCarbons === true;
    const explicitHydrogens = cmd.explicitHydrogens === true;

    out.push({
      id: ctx.pid(ctx.nextSub()),
      type: "molecule",
      x,
      y,
      width: w,
      height: h,
      cornerRadius: 14,
      stroke: isLight ? "rgba(15,23,42,0.14)" : "rgba(255,255,255,0.16)",
      fill: isLight ? "rgba(255,255,255,0.95)" : "rgba(15,18,26,0.92)",
      strokeWidth: 1.4,
      opacity: 1,
      lineStyle: "solid",
      fontSize: 13,
      groupId: `mol-${cmdIndex}`,
      groupLabel: title || (isReaction ? "Réaction chimique" : "Molécule 2D"),
      moleculeSpec: {
        smiles: rawSmiles,
        title: title || undefined,
        formula: formula || undefined,
        isReaction,
        terminalCarbons: condensed,
        explicitHydrogens,
        style: isReaction
          ? "reaction"
          : condensed
            ? "condensed"
            : "topological",
      },
    });
    const molCaption = ctx.str(cmd.caption ?? cmd.note ?? "");
    if (molCaption) {
      out.push(
        ctx.makeTextEl(
          ctx.pid(ctx.nextSub()),
          x + 6,
          y + h + 6,
          molCaption,
          isLight ? "#475569" : "#cbd5e1",
          {
            fontSize: 11.5,
            fontWeight: 500,
            textAlign: "center",
            width: Math.max(160, w - 12),
            groupId: `mol-${cmdIndex}`,
            groupLabel: title || (isReaction ? "Réaction chimique" : "Molécule 2D"),
          }
        )
      );
    }
    return out;
  }

  // 2) Formule semi-développée vectorielle (chaîne linéaire + ramifications haut/bas)
  if (
    op === "semi-developed" ||
    op === "semi-developpee" ||
    op === "semideveloppee" ||
    op === "condensed" ||
    op === "formule-semi"
  ) {
    const x = snapCoordToGrid(ctx.num(cmd.x, 60));
    const y = snapCoordToGrid(ctx.num(cmd.y, 40));
    const title = ctx.str(cmd.title ?? cmd.name, "Formule semi-développée");
    const grp = `semi-${cmdIndex}`;
    const rawGroups = Array.isArray(cmd.groups) ? cmd.groups : null;
    const rawFormula = String(cmd.formula ?? cmd.chain ?? cmd.text ?? "").trim();

    // Parse compact string like "CH3 - CH2 - OH" or "CH3 - C(=O) - O - CH2 - CH3"
    let nodes: Array<{
      label: string;
      bondAfter?: number;
      up?: string;
      upBond?: number;
      down?: string;
      downBond?: number;
    }> = [];

    if (rawGroups && rawGroups.length > 0) {
      nodes = rawGroups.map((g) => {
        if (typeof g === "string") return { label: ctx.str(g) };
        const obj = g as Record<string, unknown>;
        return {
          label: ctx.str(obj.label ?? obj.text ?? obj.atom, "CH₂"),
          bondAfter: bondOrderFromRaw(obj.bond ?? obj.bondAfter),
          up: obj.up ? ctx.str(obj.up) : undefined,
          upBond: bondOrderFromRaw(obj.upBond),
          down: obj.down ? ctx.str(obj.down) : undefined,
          downBond: bondOrderFromRaw(obj.downBond),
        };
      });
    } else if (rawFormula) {
      const normalized = rawFormula
        .replace(/—|–/g, "-")
        .replace(/\s*≡\s*/g, " ≡ ")
        .replace(/\s*=\s*/g, " = ")
        .replace(/\s*-\s*/g, " - ");
      const tokens = normalized.split(/\s+/).filter(Boolean);
      for (let i = 0; i < tokens.length; i++) {
        const tok = tokens[i];
        if (tok === "-" || tok === "=" || tok === "≡") {
          if (nodes.length > 0) {
            nodes[nodes.length - 1].bondAfter =
              tok === "=" ? 2 : tok === "≡" ? 3 : 1;
          }
        } else {
          nodes.push({ label: ctx.str(tok), bondAfter: 1 });
        }
      }
    }

    if (nodes.length === 0) {
      nodes = [
        { label: "CH₃", bondAfter: 1 },
        { label: "CH₂", bondAfter: 1 },
        { label: "OH" },
      ];
    }

    const hasUp = nodes.some((n) => n.up);
    const hasDown = nodes.some((n) => n.down);
    const stepX = 76;
    const panelW = Math.max(260, nodes.length * stepX + 36);
    const centerY = y + 36 + (hasUp ? 54 : 26);
    const panelH = (hasUp ? 54 : 26) + (hasDown ? 58 : 34) + 52;

    out.push(
      makeRect(ctx.pid(ctx.nextSub()), x, y, panelW, panelH, color, {
        fill: ctx.softTintFill(color, isLight ? 0.05 : 0.08),
        cornerRadius: 14,
        strokeWidth: 1.5,
        groupId: grp,
        groupLabel: title,
      }),
      ctx.makeTextEl(ctx.pid(ctx.nextSub()), x + 14, y + 10, title, color, {
        fontSize: 12,
        fontWeight: 700,
        width: panelW - 28,
        groupId: grp,
        groupLabel: title,
      })
    );

    const startX = x + 38;
    nodes.forEach((node, i) => {
      const cx = startX + i * stepX;
      const boxW = Math.max(40, Math.min(62, node.label.length * 10 + 12));
      out.push(
        ctx.makeTextEl(
          ctx.pid(ctx.nextSub()),
          cx - boxW / 2,
          centerY - 11,
          node.label,
          /[ONFClBrS]/i.test(node.label) && node.label !== "CH₃" && node.label !== "CH₂" && node.label !== "CH"
            ? isLight
              ? "#dc2626"
              : "#fb7185"
            : neutralStroke,
          {
            fontSize: 16,
            fontWeight: 700,
            textAlign: "center",
            width: boxW,
            groupId: grp,
            groupLabel: title,
          }
        )
      );

      if (i < nodes.length - 1) {
        const nextCx = startX + (i + 1) * stepX;
        const nextW = Math.max(
          40,
          Math.min(62, nodes[i + 1].label.length * 10 + 12)
        );
        drawBond(
          out,
          ctx,
          cx + boxW / 2 - 2,
          centerY,
          nextCx - nextW / 2 + 2,
          centerY,
          node.bondAfter ?? 1,
          neutralStroke,
          grp,
          title
        );
      }

      if (node.up) {
        drawBond(
          out,
          ctx,
          cx,
          centerY - 14,
          cx,
          centerY - 40,
          node.upBond ?? 1,
          neutralStroke,
          grp,
          title
        );
        out.push(
          ctx.makeTextEl(
            ctx.pid(ctx.nextSub()),
            cx - 26,
            centerY - 62,
            node.up,
            isLight ? "#dc2626" : "#fb7185",
            {
              fontSize: 15,
              fontWeight: 700,
              textAlign: "center",
              width: 52,
              groupId: grp,
              groupLabel: title,
            }
          )
        );
      }

      if (node.down) {
        drawBond(
          out,
          ctx,
          cx,
          centerY + 12,
          cx,
          centerY + 38,
          node.downBond ?? 1,
          neutralStroke,
          grp,
          title
        );
        out.push(
          ctx.makeTextEl(
            ctx.pid(ctx.nextSub()),
            cx - 26,
            centerY + 42,
            node.down,
            isLight ? "#0284c7" : "#38bdf8",
            {
              fontSize: 15,
              fontWeight: 700,
              textAlign: "center",
              width: 52,
              groupId: grp,
              groupLabel: title,
            }
          )
        );
      }
    });

    if (cmd.formula && rawGroups) {
      out.push(
        ctx.makeTextEl(
          ctx.pid(ctx.nextSub()),
          x + 12,
          y + panelH - 22,
          ctx.str(cmd.formula),
          isLight ? "#475569" : "#94a3b8",
          {
            fontSize: 11,
            fontWeight: 500,
            textAlign: "center",
            width: panelW - 24,
            groupId: grp,
            groupLabel: title,
          }
        )
      );
    }
    return out;
  }

  // 3) Squelette carboné en zigzag (angles ~120°) avec liaisons doubles/triples & substituants
  if (op === "zigzag" || op === "squelette" || op === "skeleton") {
    const x = snapCoordToGrid(ctx.num(cmd.x, 60));
    const y = snapCoordToGrid(ctx.num(cmd.y, 60));
    const chain = Math.max(2, Math.min(10, Math.round(ctx.num(cmd.chain, 4))));
    const title = ctx.str(cmd.title ?? cmd.name, "Squelette en zigzag");
    const grp = `zig-${cmdIndex}`;
    const bondLen = 46;
    const stepX = Math.round(bondLen * Math.cos(Math.PI / 6));
    const stepY = Math.round(bondLen * Math.sin(Math.PI / 6));

    const doubleAt = new Set<number>(
      Array.isArray(cmd.doubles) ? cmd.doubles.map((d) => Number(d)) : []
    );
    const tripleAt = new Set<number>(
      Array.isArray(cmd.triples) ? cmd.triples.map((d) => Number(d)) : []
    );
    const subs = Array.isArray(cmd.substituents)
      ? (cmd.substituents as Array<Record<string, unknown>>)
      : [];
    const showCarbonDots = cmd.showCarbons === true;

    const panelW = Math.max(220, (chain - 1) * stepX + 100);
    const panelH = 164;
    const baseX = x + 48;
    const baseY = y + 96;

    out.push(
      makeRect(ctx.pid(ctx.nextSub()), x, y, panelW, panelH, color, {
        fill: ctx.softTintFill(color, isLight ? 0.05 : 0.08),
        cornerRadius: 14,
        strokeWidth: 1.5,
        groupId: grp,
        groupLabel: title,
      }),
      ctx.makeTextEl(ctx.pid(ctx.nextSub()), x + 14, y + 10, title, color, {
        fontSize: 12,
        fontWeight: 700,
        width: panelW - 28,
        groupId: grp,
        groupLabel: title,
      })
    );

    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < chain; i++) {
      pts.push({
        x: baseX + i * stepX,
        y: baseY - (i % 2 === 1 ? stepY : 0),
      });
    }

    for (let i = 0; i < pts.length - 1; i++) {
      const order = tripleAt.has(i) ? 3 : doubleAt.has(i) ? 2 : 1;
      drawBond(
        out,
        ctx,
        pts[i].x,
        pts[i].y,
        pts[i + 1].x,
        pts[i + 1].y,
        order,
        neutralStroke,
        grp,
        title
      );
    }

    if (showCarbonDots) {
      pts.forEach((p, idx) => {
        out.push(
          makeEllipse(ctx.pid(ctx.nextSub()), p.x - 4, p.y - 4, 8, 8, color, {
            fill: color,
            strokeWidth: 1,
            groupId: grp,
            groupLabel: title,
          }),
          ctx.makeTextEl(
            ctx.pid(ctx.nextSub()),
            p.x - 10,
            p.y + (idx % 2 === 1 ? -22 : 8),
            `C${idx + 1}`,
            isLight ? "#475569" : "#94a3b8",
            {
              fontSize: 10,
              fontWeight: 600,
              textAlign: "center",
              width: 22,
              groupId: grp,
              groupLabel: title,
            }
          )
        );
      });
    }

    subs.forEach((sub) => {
      const at = Math.max(0, Math.min(pts.length - 1, Math.round(ctx.num(sub.at, 0))));
      const p = pts[at];
      const up = sub.dir === "up" ? true : sub.dir === "down" ? false : at % 2 === 1;
      const ty = p.y + (up ? -34 : 34);
      const order = bondOrderFromRaw(sub.bond);
      const lbl = ctx.str(sub.label, "OH");
      const subColor = lbl.includes("O")
        ? isLight
          ? "#dc2626"
          : "#fb7185"
        : lbl.includes("N")
          ? isLight
            ? "#2563eb"
            : "#60a5fa"
          : color;
      drawBond(out, ctx, p.x, p.y, p.x, ty, order, subColor, grp, title);
      out.push(
        ctx.makeTextEl(
          ctx.pid(ctx.nextSub()),
          p.x - 24,
          up ? ty - 20 : ty + 2,
          lbl,
          subColor,
          {
            fontSize: 13,
            fontWeight: 700,
            textAlign: "center",
            width: 48,
            groupId: grp,
            groupLabel: title,
          }
        )
      );
    });

    if (cmd.formula) {
      out.push(
        ctx.makeTextEl(
          ctx.pid(ctx.nextSub()),
          x + 12,
          y + panelH - 22,
          ctx.str(cmd.formula),
          isLight ? "#475569" : "#94a3b8",
          {
            fontSize: 11,
            fontWeight: 500,
            textAlign: "center",
            width: panelW - 24,
            groupId: grp,
            groupLabel: title,
          }
        )
      );
    }
    return out;
  }

  // 4) Réseau topologique (graphe moléculaire, cristallin ou électrique)
  if (op === "network" || op === "reseau" || op === "graph") {
    const ox = snapCoordToGrid(ctx.num(cmd.x, 60));
    const oy = snapCoordToGrid(ctx.num(cmd.y, 60));
    const title = ctx.str(cmd.title ?? cmd.name, "Réseau topologique");
    const grp = `net-${cmdIndex}`;
    const rawNodes = Array.isArray(cmd.nodes) ? cmd.nodes : [];
    const rawEdges = Array.isArray(cmd.edges) ? cmd.edges : [];

    const nodes = rawNodes.map((n, idx) => {
      const obj = (n && typeof n === "object" ? n : { label: String(n) }) as Record<string, unknown>;
      return {
        id: String(obj.id ?? idx),
        x: ox + ctx.num(obj.x, 48 + (idx % 3) * 90),
        y: oy + ctx.num(obj.y, 64 + Math.floor(idx / 3) * 76),
        label: ctx.str(obj.label ?? obj.text, String(idx)),
        color: obj.color ? String(obj.color) : color,
      };
    });
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));

    let maxX = ox + 260;
    let maxY = oy + 180;
    for (const n of nodes) {
      maxX = Math.max(maxX, n.x + 56);
      maxY = Math.max(maxY, n.y + 44);
    }

    out.push(
      makeRect(
        ctx.pid(ctx.nextSub()),
        ox,
        oy,
        maxX - ox,
        maxY - oy,
        color,
        {
          fill: ctx.softTintFill(color, isLight ? 0.04 : 0.07),
          cornerRadius: 14,
          strokeWidth: 1.5,
          groupId: grp,
          groupLabel: title,
        }
      ),
      ctx.makeTextEl(ctx.pid(ctx.nextSub()), ox + 14, oy + 10, title, color, {
        fontSize: 12,
        fontWeight: 700,
        width: maxX - ox - 28,
        groupId: grp,
        groupLabel: title,
      })
    );

    rawEdges.forEach((ed) => {
      if (!ed || typeof ed !== "object") return;
      const obj = ed as Record<string, unknown>;
      const a = nodeMap.get(String(obj.from));
      const b = nodeMap.get(String(obj.to));
      if (!a || !b) return;
      const order = bondOrderFromRaw(obj.bond ?? obj.order);
      drawBond(
        out,
        ctx,
        a.x,
        a.y,
        b.x,
        b.y,
        order,
        neutralStroke,
        grp,
        title,
        ctx.lineStyleOf(obj)
      );
      if (obj.label) {
        out.push(
          ctx.makeTextEl(
            ctx.pid(ctx.nextSub()),
            (a.x + b.x) / 2 - 20,
            (a.y + b.y) / 2 - 18,
            ctx.str(obj.label),
            color,
            {
              fontSize: 11,
              fontWeight: 600,
              textAlign: "center",
              width: 44,
              groupId: grp,
              groupLabel: title,
            }
          )
        );
      }
    });

    nodes.forEach((n) => {
      out.push(
        makeEllipse(
          ctx.pid(ctx.nextSub()),
          n.x - 19,
          n.y - 19,
          38,
          38,
          n.color,
          {
            fill: isLight ? "#ffffff" : "#111827",
            strokeWidth: 2,
            groupId: grp,
            groupLabel: title,
          }
        ),
        ctx.makeTextEl(
          ctx.pid(ctx.nextSub()),
          n.x - 18,
          n.y - 8,
          n.label,
          n.color,
          {
            fontSize: 12,
            fontWeight: 700,
            textAlign: "center",
            width: 36,
            groupId: grp,
            groupLabel: title,
          }
        )
      );
    });
    return out;
  }

  // 5) Schémas d'expérience & physique vectoriels prêts à l'emploi
  if (
    op === "experiment" ||
    op === "montage" ||
    op === "schema" ||
    op === "lab" ||
    op === "circuit" ||
    op === "optics" ||
    op === "forces" ||
    op === "beaker"
  ) {
    const kind =
      op === "circuit" || op === "optics" || op === "forces" || op === "beaker"
        ? op
        : String(cmd.kind ?? cmd.type ?? "titration")
            .toLowerCase()
            .trim();
    const ox = snapCoordToGrid(ctx.num(cmd.x, 60));
    const oy = snapCoordToGrid(ctx.num(cmd.y, 40));
    const grp = `exp-${kind}-${cmdIndex}`;

    if (kind === "titration" || kind === "titrage") {
      const title = ctx.str(cmd.title, "Montage de titrage");
      const titrant = ctx.str(cmd.titrant, "Solution titrante");
      const titrated = ctx.str(cmd.titrated, "Solution titrée");
      const liquidColor = isLight ? "rgba(14,165,233,0.22)" : "rgba(56,189,248,0.22)";
      const titrantColor = isLight ? "rgba(244,63,94,0.24)" : "rgba(251,113,133,0.28)";

      out.push(
        makeRect(ctx.pid(ctx.nextSub()), ox, oy, 330, 290, color, {
          fill: ctx.softTintFill(color, isLight ? 0.04 : 0.06),
          cornerRadius: 16,
          strokeWidth: 1.5,
          groupId: grp,
          groupLabel: title,
        }),
        ctx.makeTextEl(ctx.pid(ctx.nextSub()), ox + 16, oy + 12, title, color, {
          fontSize: 13,
          fontWeight: 700,
          groupId: grp,
          groupLabel: title,
        }),
        // Potence
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), ox + 58, oy + 46, ox + 58, oy + 256, neutralStroke, { strokeWidth: 3, groupId: grp, groupLabel: title }),
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), ox + 36, oy + 256, ox + 216, oy + 256, neutralStroke, { strokeWidth: 3, groupId: grp, groupLabel: title }),
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), ox + 58, oy + 82, ox + 132, oy + 82, neutralStroke, { strokeWidth: 2.2, groupId: grp, groupLabel: title }),
        // Burette graduée
        makeRect(ctx.pid(ctx.nextSub()), ox + 122, oy + 46, 20, 102, neutralStroke, { cornerRadius: 3, strokeWidth: 1.8, groupId: grp, groupLabel: title }),
        makeRect(ctx.pid(ctx.nextSub()), ox + 123, oy + 68, 18, 78, "transparent", { fill: titrantColor, cornerRadius: 2, strokeWidth: 0.5, groupId: grp, groupLabel: title }),
        // Graduations
        ...[0, 1, 2, 3, 4].map((k) =>
          ctx.makeLineEl(ctx.pid(ctx.nextSub()), ox + 123, oy + 62 + k * 17, ox + 132, oy + 62 + k * 17, neutralStroke, { strokeWidth: 1, groupId: grp, groupLabel: title })
        ),
        // Robinet & pointe
        makeRect(ctx.pid(ctx.nextSub()), ox + 114, oy + 150, 36, 8, color, { fill: color, cornerRadius: 3, groupId: grp, groupLabel: title }),
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), ox + 132, oy + 158, ox + 132, oy + 174, neutralStroke, { strokeWidth: 2, groupId: grp, groupLabel: title }),
        // Goutte
        makeEllipse(ctx.pid(ctx.nextSub()), ox + 129, oy + 178, 6, 8, isLight ? "#e11d48" : "#fb7185", { fill: isLight ? "#e11d48" : "#fb7185", strokeWidth: 1, groupId: grp, groupLabel: title }),
        // Bécher
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), ox + 98, oy + 188, ox + 98, oy + 238, neutralStroke, { strokeWidth: 2, groupId: grp, groupLabel: title }),
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), ox + 166, oy + 188, ox + 166, oy + 238, neutralStroke, { strokeWidth: 2, groupId: grp, groupLabel: title }),
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), ox + 98, oy + 238, ox + 166, oy + 238, neutralStroke, { strokeWidth: 2, groupId: grp, groupLabel: title }),
        makeRect(ctx.pid(ctx.nextSub()), ox + 100, oy + 206, 64, 31, "transparent", { fill: liquidColor, cornerRadius: 2, strokeWidth: 0.5, groupId: grp, groupLabel: title }),
        // Barreau aimanté & agitateur
        makeRect(ctx.pid(ctx.nextSub()), ox + 122, oy + 229, 20, 6, neutralStroke, { fill: neutralStroke, cornerRadius: 3, groupId: grp, groupLabel: title }),
        makeRect(ctx.pid(ctx.nextSub()), ox + 90, oy + 240, 84, 16, neutralStroke, { fill: ctx.softTintFill(color, 0.14), cornerRadius: 4, groupId: grp, groupLabel: title }),
        // Légendes fléchées
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), ox + 148, oy + 92, ox + 186, oy + 92, isLight ? "#e11d48" : "#fb7185", { arrow: true, strokeWidth: 1.5, groupId: grp, groupLabel: title }),
        ctx.makeTextEl(ctx.pid(ctx.nextSub()), ox + 190, oy + 82, titrant, isLight ? "#e11d48" : "#fb7185", { fontSize: 12, width: 126, groupId: grp, groupLabel: title }),
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), ox + 168, oy + 218, ox + 190, oy + 206, color, { arrow: true, strokeWidth: 1.5, groupId: grp, groupLabel: title }),
        ctx.makeTextEl(ctx.pid(ctx.nextSub()), ox + 194, oy + 196, titrated, color, { fontSize: 12, width: 126, groupId: grp, groupLabel: title }),
        ctx.makeTextEl(ctx.pid(ctx.nextSub()), ox + 194, oy + 242, "Agitateur magnétique", isLight ? "#475569" : "#94a3b8", { fontSize: 11, fontWeight: 500, width: 126, groupId: grp, groupLabel: title })
      );
      return out;
    }

    if (kind === "distillation") {
      const title = ctx.str(cmd.title, "Montage de distillation");
      out.push(
        makeRect(ctx.pid(ctx.nextSub()), ox, oy, 370, 250, color, {
          fill: ctx.softTintFill(color, isLight ? 0.04 : 0.06),
          cornerRadius: 16,
          strokeWidth: 1.5,
          groupId: grp,
          groupLabel: title,
        }),
        ctx.makeTextEl(ctx.pid(ctx.nextSub()), ox + 16, oy + 12, title, color, { fontSize: 13, fontWeight: 700, groupId: grp, groupLabel: title }),
        // Chauffe-ballon + ballon
        makeRect(ctx.pid(ctx.nextSub()), ox + 46, oy + 168, 72, 34, isLight ? "#d97706" : "#fbbf24", { fill: ctx.softTintFill("#fbbf24", 0.2), cornerRadius: 8, groupId: grp, groupLabel: title }),
        makeEllipse(ctx.pid(ctx.nextSub()), ox + 52, oy + 116, 60, 60, neutralStroke, { fill: ctx.softTintFill("#38bdf8", 0.16), strokeWidth: 2, groupId: grp, groupLabel: title }),
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), ox + 75, oy + 62, ox + 75, oy + 118, neutralStroke, { strokeWidth: 2, groupId: grp, groupLabel: title }),
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), ox + 89, oy + 62, ox + 89, oy + 118, neutralStroke, { strokeWidth: 2, groupId: grp, groupLabel: title }),
        // Thermomètre
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), ox + 82, oy + 42, ox + 82, oy + 88, isLight ? "#e11d48" : "#fb7185", { strokeWidth: 2, groupId: grp, groupLabel: title }),
        // Réfrigérant incliné
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), ox + 89, oy + 76, ox + 258, oy + 132, neutralStroke, { strokeWidth: 2.2, groupId: grp, groupLabel: title }),
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), ox + 122, oy + 74, ox + 236, oy + 112, color, { strokeWidth: 1.8, groupId: grp, groupLabel: title }),
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), ox + 114, oy + 96, ox + 228, oy + 134, color, { strokeWidth: 1.8, groupId: grp, groupLabel: title }),
        // Erlenmeyer distillat
        makeRect(ctx.pid(ctx.nextSub()), ox + 256, oy + 148, 56, 54, neutralStroke, { fill: ctx.softTintFill("#34d399", 0.2), cornerRadius: 8, groupId: grp, groupLabel: title }),
        ctx.makeTextEl(ctx.pid(ctx.nextSub()), ox + 36, oy + 208, "Chauffe-ballon", isLight ? "#475569" : "#94a3b8", { fontSize: 11, width: 96, textAlign: "center", groupId: grp, groupLabel: title }),
        ctx.makeTextEl(ctx.pid(ctx.nextSub()), ox + 132, oy + 52, "Réfrigérant à eau", color, { fontSize: 11, width: 120, textAlign: "center", groupId: grp, groupLabel: title }),
        ctx.makeTextEl(ctx.pid(ctx.nextSub()), ox + 240, oy + 208, "Distillat", isLight ? "#059669" : "#34d399", { fontSize: 11, width: 88, textAlign: "center", groupId: grp, groupLabel: title })
      );
      return out;
    }

    if (kind === "filtration") {
      const title = ctx.str(cmd.title, "Filtration");
      out.push(
        makeRect(ctx.pid(ctx.nextSub()), ox, oy, 290, 240, color, { fill: ctx.softTintFill(color, 0.05), cornerRadius: 16, strokeWidth: 1.5, groupId: grp, groupLabel: title }),
        ctx.makeTextEl(ctx.pid(ctx.nextSub()), ox + 16, oy + 12, title, color, { fontSize: 13, fontWeight: 700, groupId: grp, groupLabel: title }),
        // Entonnoir
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), ox + 78, oy + 62, ox + 142, oy + 62, neutralStroke, { strokeWidth: 2, groupId: grp, groupLabel: title }),
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), ox + 78, oy + 62, ox + 104, oy + 114, neutralStroke, { strokeWidth: 2, groupId: grp, groupLabel: title }),
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), ox + 142, oy + 62, ox + 116, oy + 114, neutralStroke, { strokeWidth: 2, groupId: grp, groupLabel: title }),
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), ox + 104, oy + 114, ox + 104, oy + 142, neutralStroke, { strokeWidth: 2, groupId: grp, groupLabel: title }),
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), ox + 116, oy + 114, ox + 116, oy + 142, neutralStroke, { strokeWidth: 2, groupId: grp, groupLabel: title }),
        // Bécher filtrat
        makeRect(ctx.pid(ctx.nextSub()), ox + 72, oy + 150, 76, 62, neutralStroke, { fill: ctx.softTintFill("#38bdf8", 0.16), cornerRadius: 6, groupId: grp, groupLabel: title }),
        ctx.makeTextEl(ctx.pid(ctx.nextSub()), ox + 162, oy + 76, "Résidu (filtre)", isLight ? "#d97706" : "#fbbf24", { fontSize: 12, width: 112, groupId: grp, groupLabel: title }),
        ctx.makeTextEl(ctx.pid(ctx.nextSub()), ox + 162, oy + 174, "Filtrat limpide", isLight ? "#0284c7" : "#38bdf8", { fontSize: 12, width: 112, groupId: grp, groupLabel: title })
      );
      return out;
    }

    if (kind === "circuit") {
      const title = ctx.str(cmd.title, "Circuit électrique");
      const currentLabel = ctx.str(cmd.current ?? cmd.intensity, "I →");
      const compRight = ctx.str(cmd.load ?? cmd.resistor, "R");
      out.push(
        makeRect(ctx.pid(ctx.nextSub()), ox, oy, 330, 220, color, { fill: ctx.softTintFill(color, 0.04), cornerRadius: 16, strokeWidth: 1.5, groupId: grp, groupLabel: title }),
        ctx.makeTextEl(ctx.pid(ctx.nextSub()), ox + 16, oy + 12, title, color, { fontSize: 13, fontWeight: 700, groupId: grp, groupLabel: title }),
        // Boucle électrique
        makeRect(ctx.pid(ctx.nextSub()), ox + 58, oy + 62, 214, 118, neutralStroke, { fill: "transparent", strokeWidth: 2.2, cornerRadius: 4, groupId: grp, groupLabel: title }),
        // Générateur (gauche)
        makeEllipse(ctx.pid(ctx.nextSub()), ox + 40, oy + 102, 36, 36, isLight ? "#0284c7" : "#38bdf8", { fill: isLight ? "#ffffff" : "#0b0d12", strokeWidth: 2, groupId: grp, groupLabel: title }),
        ctx.makeTextEl(ctx.pid(ctx.nextSub()), ox + 40, oy + 111, "G", isLight ? "#0284c7" : "#38bdf8", { fontSize: 14, fontWeight: 700, textAlign: "center", width: 36, groupId: grp, groupLabel: title }),
        // Résistance (droite)
        makeRect(ctx.pid(ctx.nextSub()), ox + 252, oy + 96, 40, 48, isLight ? "#d97706" : "#fbbf24", { fill: isLight ? "#ffffff" : "#0b0d12", strokeWidth: 2.2, cornerRadius: 4, text: compRight, fontSize: 13, groupId: grp, groupLabel: title }),
        // Flèche courant en haut
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), ox + 130, oy + 62, ox + 188, oy + 62, isLight ? "#e11d48" : "#fb7185", { arrow: true, strokeWidth: 2.6, groupId: grp, groupLabel: title }),
        ctx.makeTextEl(ctx.pid(ctx.nextSub()), ox + 134, oy + 38, currentLabel, isLight ? "#e11d48" : "#fb7185", { fontSize: 13, fontWeight: 700, width: 64, textAlign: "center", groupId: grp, groupLabel: title }),
        // Tension U en bas
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), ox + 100, oy + 196, ox + 230, oy + 196, color, { arrow: true, strokeWidth: 1.8, groupId: grp, groupLabel: title }),
        ctx.makeTextEl(ctx.pid(ctx.nextSub()), ox + 135, oy + 178, ctx.str(cmd.voltage, "U = R · I"), color, { fontSize: 12, fontWeight: 700, width: 70, textAlign: "center", groupId: grp, groupLabel: title })
      );
      return out;
    }

    if (kind === "optics" || kind === "lentille") {
      const title = ctx.str(cmd.title, "Lentille convergente");
      const cx = ox + 175;
      const axisY = oy + 130;
      out.push(
        makeRect(ctx.pid(ctx.nextSub()), ox, oy, 350, 230, color, { fill: ctx.softTintFill(color, 0.04), cornerRadius: 16, strokeWidth: 1.5, groupId: grp, groupLabel: title }),
        ctx.makeTextEl(ctx.pid(ctx.nextSub()), ox + 16, oy + 12, title, color, { fontSize: 13, fontWeight: 700, groupId: grp, groupLabel: title }),
        // Axe optique
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), ox + 22, axisY, ox + 328, axisY, neutralStroke, { strokeWidth: 1.6, lineStyle: "dashed", arrow: true, groupId: grp, groupLabel: title }),
        // Lentille
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), cx, oy + 52, cx, oy + 208, color, { strokeWidth: 2.6, arrow: true, groupId: grp, groupLabel: title }),
        ctx.makeTextEl(ctx.pid(ctx.nextSub()), cx - 10, axisY + 8, "O", color, { fontSize: 12, fontWeight: 700, groupId: grp, groupLabel: title }),
        // Foyers F & F'
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), cx - 64, axisY - 5, cx - 64, axisY + 5, neutralStroke, { strokeWidth: 2, groupId: grp, groupLabel: title }),
        ctx.makeTextEl(ctx.pid(ctx.nextSub()), cx - 70, axisY + 8, "F", neutralStroke, { fontSize: 12, fontWeight: 700, groupId: grp, groupLabel: title }),
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), cx + 64, axisY - 5, cx + 64, axisY + 5, neutralStroke, { strokeWidth: 2, groupId: grp, groupLabel: title }),
        ctx.makeTextEl(ctx.pid(ctx.nextSub()), cx + 58, axisY + 8, "F'", neutralStroke, { fontSize: 12, fontWeight: 700, groupId: grp, groupLabel: title }),
        // Objet AB
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), ox + 58, axisY, ox + 58, axisY - 46, isLight ? "#059669" : "#34d399", { arrow: true, strokeWidth: 2.6, groupId: grp, groupLabel: title }),
        ctx.makeTextEl(ctx.pid(ctx.nextSub()), ox + 46, axisY - 68, "B", isLight ? "#059669" : "#34d399", { fontSize: 12, fontWeight: 700, groupId: grp, groupLabel: title }),
        // Rayons caractéristiques
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), ox + 58, axisY - 46, cx, axisY - 46, isLight ? "#d97706" : "#fbbf24", { strokeWidth: 1.7, groupId: grp, groupLabel: title }),
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), cx, axisY - 46, ox + 308, axisY + 50, isLight ? "#d97706" : "#fbbf24", { arrow: true, strokeWidth: 1.7, groupId: grp, groupLabel: title }),
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), ox + 58, axisY - 46, ox + 304, axisY + 52, isLight ? "#e11d48" : "#fb7185", { arrow: true, strokeWidth: 1.7, groupId: grp, groupLabel: title }),
        // Image A'B'
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), ox + 294, axisY, ox + 294, axisY + 46, isLight ? "#7c3aed" : "#a78bfa", { arrow: true, strokeWidth: 2.6, groupId: grp, groupLabel: title }),
        ctx.makeTextEl(ctx.pid(ctx.nextSub()), ox + 286, axisY + 52, "B'", isLight ? "#7c3aed" : "#a78bfa", { fontSize: 12, fontWeight: 700, groupId: grp, groupLabel: title })
      );
      return out;
    }

    if (kind === "forces" || kind === "mecanique") {
      const title = ctx.str(cmd.title, "Bilan des forces");
      const cx = ox + 150;
      const cy = oy + 126;
      out.push(
        makeRect(ctx.pid(ctx.nextSub()), ox, oy, 300, 240, color, { fill: ctx.softTintFill(color, 0.04), cornerRadius: 16, strokeWidth: 1.5, groupId: grp, groupLabel: title }),
        ctx.makeTextEl(ctx.pid(ctx.nextSub()), ox + 16, oy + 12, title, color, { fontSize: 13, fontWeight: 700, groupId: grp, groupLabel: title }),
        // Sol
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), ox + 34, oy + 152, ox + 266, oy + 152, neutralStroke, { strokeWidth: 2.4, groupId: grp, groupLabel: title }),
        // Solide
        makeRect(ctx.pid(ctx.nextSub()), cx - 34, cy - 26, 68, 52, neutralStroke, { fill: ctx.softTintFill(color, 0.14), strokeWidth: 2, cornerRadius: 6, text: ctx.str(cmd.object, "m"), fontSize: 14, groupId: grp, groupLabel: title }),
        // Poids P
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), cx, cy, cx, cy + 88, isLight ? "#e11d48" : "#fb7185", { arrow: true, strokeWidth: 2.6, groupId: grp, groupLabel: title }),
        ctx.makeTextEl(ctx.pid(ctx.nextSub()), cx + 8, cy + 68, "P⃗ = m·g⃗", isLight ? "#e11d48" : "#fb7185", { fontSize: 12, fontWeight: 700, groupId: grp, groupLabel: title }),
        // Réaction normale R
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), cx, cy, cx, cy - 76, isLight ? "#059669" : "#34d399", { arrow: true, strokeWidth: 2.6, groupId: grp, groupLabel: title }),
        ctx.makeTextEl(ctx.pid(ctx.nextSub()), cx + 8, cy - 80, "R⃗", isLight ? "#059669" : "#34d399", { fontSize: 12, fontWeight: 700, groupId: grp, groupLabel: title }),
        // Force appliquée F
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), cx + 34, cy, cx + 104, cy, isLight ? "#0284c7" : "#38bdf8", { arrow: true, strokeWidth: 2.6, groupId: grp, groupLabel: title }),
        ctx.makeTextEl(ctx.pid(ctx.nextSub()), cx + 82, cy - 22, "F⃗", isLight ? "#0284c7" : "#38bdf8", { fontSize: 12, fontWeight: 700, groupId: grp, groupLabel: title }),
        // Frottement f
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), cx - 34, cy + 16, cx - 96, cy + 16, isLight ? "#d97706" : "#fbbf24", { arrow: true, strokeWidth: 2.4, groupId: grp, groupLabel: title }),
        ctx.makeTextEl(ctx.pid(ctx.nextSub()), cx - 104, cy - 8, "f⃗", isLight ? "#d97706" : "#fbbf24", { fontSize: 12, fontWeight: 700, groupId: grp, groupLabel: title })
      );
      return out;
    }

    // Default beaker / solution experiment
    const title = ctx.str(cmd.title, "Expérience en bécher");
    const caption = ctx.str(cmd.caption ?? cmd.label, "Solution aqueuse");
    out.push(
      makeRect(ctx.pid(ctx.nextSub()), ox, oy, 260, 220, color, { fill: ctx.softTintFill(color, 0.04), cornerRadius: 16, strokeWidth: 1.5, groupId: grp, groupLabel: title }),
      ctx.makeTextEl(ctx.pid(ctx.nextSub()), ox + 16, oy + 12, title, color, { fontSize: 13, fontWeight: 700, groupId: grp, groupLabel: title }),
      ctx.makeLineEl(ctx.pid(ctx.nextSub()), ox + 78, oy + 62, ox + 78, oy + 178, neutralStroke, { strokeWidth: 2.4, groupId: grp, groupLabel: title }),
      ctx.makeLineEl(ctx.pid(ctx.nextSub()), ox + 182, oy + 62, ox + 182, oy + 178, neutralStroke, { strokeWidth: 2.4, groupId: grp, groupLabel: title }),
      ctx.makeLineEl(ctx.pid(ctx.nextSub()), ox + 78, oy + 178, ox + 182, oy + 178, neutralStroke, { strokeWidth: 2.4, groupId: grp, groupLabel: title }),
      makeRect(ctx.pid(ctx.nextSub()), ox + 80, oy + 106, 100, 70, "transparent", { fill: ctx.softTintFill("#38bdf8", 0.22), cornerRadius: 2, strokeWidth: 0.5, groupId: grp, groupLabel: title }),
      ctx.makeTextEl(ctx.pid(ctx.nextSub()), ox + 20, oy + 188, caption, isLight ? "#475569" : "#94a3b8", { fontSize: 12, width: 220, textAlign: "center", groupId: grp, groupLabel: title })
    );
    return out;
  }

  // 6) Universal structured Legend card (op: "legend" / "legende" / "légende" / "caption" / "key")
  if (
    op === "legend" ||
    op === "legende" ||
    op === "légende" ||
    op === "caption" ||
    op === "key"
  ) {
    const rawItems = Array.isArray(cmd.items)
      ? cmd.items
      : Array.isArray(cmd.entries)
        ? cmd.entries
        : [];
    const palette = isLight
      ? ["#0284c7", "#059669", "#7c3aed", "#d97706", "#e11d48", "#0d9488"]
      : ["#38bdf8", "#34d399", "#a78bfa", "#fbbf24", "#fb7185", "#2dd4bf"];

    const parsedItems = rawItems
      .map((entry, idx) => {
        if (typeof entry === "string") {
          const splitIdx = entry.indexOf(":");
          if (splitIdx > 0 && splitIdx < 28) {
            return {
              symbol: entry.slice(0, splitIdx).trim(),
              label: entry.slice(splitIdx + 1).trim(),
              color: palette[idx % palette.length],
            };
          }
          return {
            symbol: "•",
            label: entry.trim(),
            color: palette[idx % palette.length],
          };
        }
        if (entry && typeof entry === "object") {
          const rec = entry as Record<string, unknown>;
          const symbol = ctx.str(rec.symbol ?? rec.key ?? rec.badge ?? rec.term, "•");
          const label = ctx.str(rec.label ?? rec.text ?? rec.meaning ?? rec.desc ?? "");
          const c = ctx.str(rec.color, palette[idx % palette.length]);
          if (!label && !symbol) return null;
          return { symbol, label, color: c };
        }
        return null;
      })
      .filter((x): x is { symbol: string; label: string; color: string } => Boolean(x && (x.label || x.symbol)))
      .slice(0, 10);

    if (parsedItems.length === 0) return out;

    const x = snapCoordToGrid(ctx.num(cmd.x, 380));
    const y = snapCoordToGrid(ctx.num(cmd.y, 40));
    const w = Math.max(275, Math.min(480, ctx.num(cmd.w ?? cmd.width, 355)));
    const title = ctx.str(cmd.title, "Légende & symboles");
    const grp = `legend-${cmdIndex}`;

    // Pre-compute wrapped row heights so long explanations or stacked fractions never clip
    const textColW = Math.max(175, w - 50);
    const charsPerLine = Math.max(20, Math.floor(textColW / 7.2));
    const rowHeights = parsedItems.map((it) => {
      const fullLine = it.symbol && it.symbol !== "•" ? `${it.symbol} : ${it.label}` : it.label;
      const lines = Math.max(1, Math.ceil(fullLine.length / charsPerLine));
      const hasFrac = /(?:^|[^\dA-Za-zÀ-ÿ/])([+-−]?(?:\d+(?:[.,]\d+)?π?|\d*√\d+|\d*π|[a-zA-Zθ]))\/(\d+(?:[.,]\d+)?|√\d+|[a-zA-Zπ])(?![\dA-Za-zÀ-ÿ/])/.test(
        fullLine
      );
      return Math.max(hasFrac ? 36 : 25, lines * (hasFrac ? 24 : 18) + 10);
    });
    const headerH = 40;
    const footerPad = 16;
    const totalH = headerH + rowHeights.reduce((a, b) => a + b, 0) + footerPad;

    out.push(
      makeRect(ctx.pid(ctx.nextSub()), x, y, w, totalH, color, {
        fill: ctx.softTintFill(color, isLight ? 0.05 : 0.07),
        cornerRadius: 14,
        strokeWidth: 1.5,
        groupId: grp,
        groupLabel: title,
      }),
      ctx.makeTextEl(ctx.pid(ctx.nextSub()), x + 16, y + 11, title, color, {
        fontSize: 13,
        fontWeight: 700,
        width: w - 32,
        groupId: grp,
        groupLabel: title,
      }),
      ctx.makeLineEl(
        ctx.pid(ctx.nextSub()),
        x + 14,
        y + 34,
        x + w - 14,
        y + 34,
        isLight ? "rgba(15,23,42,0.12)" : "rgba(255,255,255,0.14)",
        { strokeWidth: 1, groupId: grp, groupLabel: title }
      )
    );

    let cursorY = y + headerH + 2;
    parsedItems.forEach((it, idx) => {
      const rh = rowHeights[idx];
      const textVal =
        it.symbol && it.symbol !== "•"
          ? `${it.symbol} : ${it.label}`
          : it.label;
      out.push(
        makeEllipse(ctx.pid(ctx.nextSub()), x + 16, cursorY + 5, 10, 10, it.color, {
          fill: it.color,
          strokeWidth: 1,
          groupId: grp,
          groupLabel: title,
        }),
        ctx.makeTextEl(
          ctx.pid(ctx.nextSub()),
          x + 34,
          cursorY,
          textVal,
          isLight ? "#1e293b" : "#e2e8f0",
          {
            fontSize: 12,
            fontWeight: 500,
            width: textColW,
            groupId: grp,
            groupLabel: title,
          }
        )
      );
      cursorY += rh;
    });

    return out;
  }

  // 7) Interactive-style Unit Circle & Trigonometry diagram (op: "trig" / "trigo" / "unit-circle")
  if (
    op === "trig" ||
    op === "trigo" ||
    op === "unit-circle" ||
    op === "cercle-trigo" ||
    op === "cercle-trigonometrique"
  ) {
    const x = snapCoordToGrid(ctx.num(cmd.x, 40));
    const y = snapCoordToGrid(ctx.num(cmd.y, 35));
    const r = Math.max(76, Math.min(126, ctx.num(cmd.r ?? cmd.radius, 96)));
    const cx = x + r + 82;
    const cy = y + r + 70;
    const title = ctx.str(cmd.title, "Cercle trigonométrique (R = 1)");
    const grp = `trig-${cmdIndex}`;

    let deg = Number(cmd.angleDeg ?? cmd.deg ?? cmd.angle);
    if (!Number.isFinite(deg)) {
      const rad = Number(cmd.angleRad ?? cmd.rad);
      deg = Number.isFinite(rad) ? (rad * 180) / Math.PI : 30;
    }
    const rad = (deg * Math.PI) / 180;
    const cosV = Math.cos(rad);
    const sinV = Math.sin(rad);
    const tanV = Math.abs(cosV) > 0.14 ? Math.tan(rad) : null;

    const circleColor = isLight ? "#7c3aed" : "#c084fc";
    const angleColor = isLight ? "#e11d48" : "#fb7185";
    const cosColor = isLight ? "#0284c7" : "#38bdf8";
    const sinColor = isLight ? "#059669" : "#34d399";
    const tanColor = isLight ? "#d97706" : "#fbbf24";
    const mutedColor = isLight ? "#64748b" : "#94a3b8";

    const px = cx + r * cosV;
    const py = cy - r * sinV;
    const hx = px;
    const hy = cy;
    const kx = cx;
    const ky = py;

    const notableRadMap: Record<number, string> = {
      0: "0",
      30: "π/6",
      45: "π/4",
      60: "π/3",
      90: "π/2",
      120: "2π/3",
      135: "3π/4",
      150: "5π/6",
      180: "π",
      210: "7π/6",
      225: "5π/4",
      240: "4π/3",
      270: "3π/2",
      300: "5π/3",
      315: "7π/4",
      330: "11π/6",
    };
    const normDeg = ((Math.round(deg) % 360) + 360) % 360;
    const radLabel = notableRadMap[normDeg] ?? `${Math.round(deg)}°`;
    const grpLabel = `${title} · M(${radLabel}) : cos(θ)=${cosV.toFixed(2)}, sin(θ)=${sinV.toFixed(2)}`;

    out.push(
      ctx.makeTextEl(ctx.pid(ctx.nextSub()), x + 8, y + 4, title, circleColor, {
        fontSize: 14,
        fontWeight: 700,
        width: r * 2 + 160,
        groupId: grp,
        groupLabel: grpLabel,
      }),
      // Axes O, x, y
      ctx.makeLineEl(ctx.pid(ctx.nextSub()), cx - r - 48, cy, cx + r + 52, cy, neutralStroke, {
        arrow: true,
        strokeWidth: 1.5,
        groupId: grp,
        groupLabel: grpLabel,
      }),
      ctx.makeLineEl(ctx.pid(ctx.nextSub()), cx, cy + r + 44, cx, cy - r - 50, neutralStroke, {
        arrow: true,
        strokeWidth: 1.5,
        groupId: grp,
        groupLabel: grpLabel,
      }),
      ctx.makeTextEl(ctx.pid(ctx.nextSub()), cx + r + 54, cy - 8, "x", mutedColor, {
        fontSize: 12,
        fontWeight: 700,
        groupId: grp,
        groupLabel: grpLabel,
      }),
      ctx.makeTextEl(ctx.pid(ctx.nextSub()), cx - 16, cy - r - 56, "y", mutedColor, {
        fontSize: 12,
        fontWeight: 700,
        groupId: grp,
        groupLabel: grpLabel,
      }),
      ctx.makeTextEl(ctx.pid(ctx.nextSub()), cx - 16, cy + 5, "O", mutedColor, {
        fontSize: 11,
        fontWeight: 700,
        groupId: grp,
        groupLabel: grpLabel,
      }),
      // Unit Circle
      makeEllipse(ctx.pid(ctx.nextSub()), cx - r, cy - r, r * 2, r * 2, circleColor, {
        fill: ctx.softTintFill(circleColor, isLight ? 0.04 : 0.06),
        strokeWidth: 2.2,
        groupId: grp,
        groupLabel: grpLabel,
      })
    );

    // Key remarkable angle markers radially centered around the unit circle (wide spacing so stacked fractions never touch)
    const ticks: Array<{ deg: number; label: string; rOff?: number; dx?: number; dy?: number }> = [
      { deg: 0, label: "0", dx: r + 14, dy: -18 },
      { deg: 30, label: "π/6", rOff: 32 },
      { deg: 45, label: "π/4", rOff: 35 },
      { deg: 60, label: "π/3", rOff: 34 },
      { deg: 90, label: "π/2", dx: 18, dy: -r - 36 },
      { deg: 120, label: "2π/3", rOff: 34 },
      { deg: 150, label: "5π/6", rOff: 32 },
      { deg: 180, label: "π", dx: -r - 28, dy: -18 },
      { deg: -90, label: "-π/2", dx: 20, dy: r + 14 },
      { deg: -45, label: "-π/4", rOff: 33 },
    ];
    for (const tk of ticks) {
      const tr = (tk.deg * Math.PI) / 180;
      const tx = cx + r * Math.cos(tr);
      const ty = cy - r * Math.sin(tr);
      const radDist = r + (tk.rOff ?? 32);
      const lx = tk.dx !== undefined ? cx + tk.dx : cx + radDist * Math.cos(tr) - 18;
      const ly = tk.dy !== undefined ? cy + tk.dy : cy - radDist * Math.sin(tr) - 15;
      out.push(
        makeEllipse(ctx.pid(ctx.nextSub()), tx - 2.5, ty - 2.5, 5, 5, circleColor, {
          fill: circleColor,
          strokeWidth: 1,
          groupId: grp,
          groupLabel: grpLabel,
        }),
        ctx.makeTextEl(ctx.pid(ctx.nextSub()), lx, ly, tk.label, mutedColor, {
          fontSize: 10.5,
          fontWeight: 600,
          width: 38,
          textAlign: "center",
          groupId: grp,
          groupLabel: grpLabel,
        })
      );
    }

    // Orthogonal dashed projections + right-angle marks + cos θ / sin θ segments
    out.push(
      ctx.makeLineEl(ctx.pid(ctx.nextSub()), px, py, hx, hy, cosColor, {
        lineStyle: "dashed",
        strokeWidth: 1.5,
        groupId: grp,
        groupLabel: grpLabel,
      }),
      ctx.makeLineEl(ctx.pid(ctx.nextSub()), px, py, kx, ky, sinColor, {
        lineStyle: "dashed",
        strokeWidth: 1.5,
        groupId: grp,
        groupLabel: grpLabel,
      }),
      ctx.makeLineEl(ctx.pid(ctx.nextSub()), cx, cy, hx, hy, cosColor, {
        strokeWidth: 3.4,
        groupId: grp,
        groupLabel: grpLabel,
      }),
      ctx.makeLineEl(ctx.pid(ctx.nextSub()), cx, cy, kx, ky, sinColor, {
        strokeWidth: 3.4,
        groupId: grp,
        groupLabel: grpLabel,
      }),
      ctx.makeTextEl(
        ctx.pid(ctx.nextSub()),
        (cx + hx) / 2 - 22,
        cy + (sinV >= 0 ? 8 : -20),
        "cos θ",
        cosColor,
        { fontSize: 11.5, fontWeight: 700, width: 44, textAlign: "center", groupId: grp, groupLabel: grpLabel }
      ),
      ctx.makeTextEl(
        ctx.pid(ctx.nextSub()),
        cosV >= 0 ? cx - 44 : cx + 6,
        (cy + ky) / 2 - 8,
        "sin θ",
        sinColor,
        { fontSize: 11.5, fontWeight: 700, width: 40, textAlign: "center", groupId: grp, groupLabel: grpLabel }
      ),
      // Radius OM + M point
      ctx.makeLineEl(ctx.pid(ctx.nextSub()), cx, cy, px, py, angleColor, {
        strokeWidth: 2.5,
        groupId: grp,
        groupLabel: grpLabel,
      }),
      makeEllipse(ctx.pid(ctx.nextSub()), px - 5, py - 5, 10, 10, angleColor, {
        fill: angleColor,
        strokeWidth: 1.5,
        groupId: grp,
        groupLabel: grpLabel,
      }),
      ctx.makeTextEl(
        ctx.pid(ctx.nextSub()),
        cx + (r * 0.62) * cosV + (cosV >= 0 ? -18 : 10),
        cy - (r * 0.62) * sinV + (sinV >= 0 ? -24 : 10),
        `M(${radLabel})`,
        angleColor,
        { fontSize: 11.5, fontWeight: 700, groupId: grp, groupLabel: grpLabel }
      )
    );

    if (tanV !== null && Math.abs(tanV) <= 1.65) {
      const tx = cx + r;
      const ty = cy - r * tanV;
      out.push(
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), tx, cy - r - 18, tx, cy + r + 18, tanColor, {
          lineStyle: "dashed",
          strokeWidth: 1.2,
          groupId: grp,
          groupLabel: grpLabel,
        }),
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), cx, cy, tx, ty, tanColor, {
          lineStyle: "dotted",
          strokeWidth: 1.5,
          groupId: grp,
          groupLabel: grpLabel,
        }),
        ctx.makeLineEl(ctx.pid(ctx.nextSub()), tx, cy, tx, ty, tanColor, {
          strokeWidth: 3.4,
          groupId: grp,
          groupLabel: grpLabel,
        }),
        makeEllipse(ctx.pid(ctx.nextSub()), tx - 4, ty - 4, 8, 8, tanColor, {
          fill: tanColor,
          strokeWidth: 1,
          groupId: grp,
          groupLabel: grpLabel,
        }),
        ctx.makeTextEl(
          ctx.pid(ctx.nextSub()),
          tx + 12,
          ty + (sinV >= 0 ? -16 : 6),
          "tan θ",
          tanColor,
          { fontSize: 11.5, fontWeight: 700, groupId: grp, groupLabel: grpLabel }
        )
      );
    }

    return out;
  }

  return null;
}

/**
 * Merges 1 or more compiled boards into ONE single large canvas where each section
 * sits inside a dedicated, labeled, non-overlapping Box Zone (Zone 1 · Explication,
 * Zone 2 · Exemple, etc.) connected by a subtle directional arrow.
 */
export function buildUnifiedZonesDocument(
  boards: CompiledWhiteboardBoard[],
  editedDocs: Record<string, WhiteboardDocument>,
  isLight: boolean,
  fallbackTitle?: string
): { document: WhiteboardDocument; zones: WhiteboardZoneInfo[] } {
  const safeBoards = boards.length
    ? boards
    : [
        {
          id: "board-1",
          title: fallbackTitle || "1. Explication & Principe",
          commandCount: 0,
          document: { version: 1 as const, elements: [] },
        },
      ];

  const zoneAccents = isLight
    ? ["#0284c7", "#059669", "#7c3aed", "#d97706"]
    : ["#38bdf8", "#34d399", "#a78bfa", "#fbbf24"];

  const zoneFill = (hex: string) => {
    const m = /^#([0-9a-fA-F]{6})$/.exec(hex);
    if (!m) return isLight ? "rgba(255,255,255,0.6)" : "rgba(15,23,42,0.4)";
    const r = parseInt(m[1].slice(0, 2), 16);
    const g = parseInt(m[1].slice(2, 4), 16);
    const b = parseInt(m[1].slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${isLight ? 0.045 : 0.06})`;
  };

  const combined: WhiteboardElement[] = [];
  const zones: WhiteboardZoneInfo[] = [];

  const GAP_BETWEEN_BOXES = 108;
  const BOX_PAD_X = 48;
  const BOX_PAD_TOP = 68;
  const BOX_PAD_BOTTOM = 48;

  let cursorX = 0;

  // Measure each board first so all zone boxes share a balanced, harmonious top Y & minimum height
  const measured = safeBoards.map((board) => {
    const doc = editedDocs[board.id] ?? board.document;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const el of doc.elements) {
      if (el.locked) continue;
      if (el.points && el.points.length >= 2) {
        for (let i = 0; i < el.points.length; i += 2) {
          const px = el.x + el.points[i];
          const py = el.y + el.points[i + 1];
          minX = Math.min(minX, px);
          maxX = Math.max(maxX, px);
          minY = Math.min(minY, py);
          maxY = Math.max(maxY, py);
        }
      } else {
        minX = Math.min(minX, el.x);
        minY = Math.min(minY, el.y);
        maxX = Math.max(maxX, el.x + Math.max(12, el.width));
        maxY = Math.max(maxY, el.y + Math.max(12, el.height));
      }
    }
    const empty = !Number.isFinite(minX);
    const contentW = empty ? 560 : Math.max(380, maxX - minX);
    const contentH = empty ? 300 : Math.max(240, maxY - minY);
    return {
      board,
      doc,
      minX: empty ? 0 : minX,
      minY: empty ? 0 : minY,
      contentW,
      contentH,
    };
  });

  const maxContentH = measured.reduce((m, item) => Math.max(m, item.contentH), 260);
  const uniformBoxH = maxContentH + BOX_PAD_TOP + BOX_PAD_BOTTOM;

  measured.forEach((item, idx) => {
    const { board, doc, minX, minY, contentW } = item;
    const zoneId = `zone-${idx + 1}`;
    const accent = zoneAccents[idx % zoneAccents.length];
    const boxX = cursorX;
    const boxY = 0;
    const boxW = contentW + BOX_PAD_X * 2;
    const boxH = uniformBoxH;

    const rawTitle =
      board.title ||
      (safeBoards.length > 1
        ? idx === 0
          ? "1. Explication & Principe"
          : idx === 1
            ? "2. Exemple pas à pas"
            : `${idx + 1}. Approfondissement`
        : fallbackTitle || "Explication interactive");

    const shortLabel =
      safeBoards.length > 1
        ? idx === 0
          ? "1. Explication"
          : idx === 1
            ? "2. Exemple"
            : `${idx + 1}. Suite`
        : "Explication";

    const role: WhiteboardZoneInfo["role"] =
      idx === 0 ? "explanation" : idx === 1 ? "example" : "extra";

    // Outer locked architectural zone frame
    combined.push({
      id: `zone-frame-${zoneId}`,
      type: "rectangle",
      x: boxX,
      y: boxY,
      width: boxW,
      height: boxH,
      cornerRadius: 22,
      stroke: accent,
      fill: zoneFill(accent),
      strokeWidth: 1.8,
      opacity: 0.9,
      lineStyle: "solid",
      fontSize: 13,
      locked: true,
      zoneId,
    });

    // Subtle header divider line inside the box
    combined.push({
      id: `zone-divider-${zoneId}`,
      type: "line",
      x: boxX + 20,
      y: boxY + 46,
      width: boxW - 40,
      height: 1,
      stroke: accent,
      fill: "transparent",
      strokeWidth: 1,
      opacity: 0.25,
      lineStyle: "solid",
      fontSize: 12,
      points: [0, 0, boxW - 40, 0],
      locked: true,
      zoneId,
    });

    // Box title label
    combined.push({
      id: `zone-title-${zoneId}`,
      type: "text",
      x: boxX + 24,
      y: boxY + 16,
      width: boxW - 48,
      height: 24,
      stroke: accent,
      fill: "transparent",
      strokeWidth: 1,
      opacity: 1,
      lineStyle: "solid",
      fontSize: 15,
      fontWeight: 700,
      textAlign: "left",
      text: rawTitle,
      locked: true,
      zoneId,
    });

    // Connecting directional arrow between Zone 1 -> Zone 2 (and any subsequent zones)
    if (idx > 0) {
      const arrowX1 = boxX - GAP_BETWEEN_BOXES + 16;
      const arrowX2 = boxX - 16;
      const arrowY = boxY + boxH / 2;
      combined.push({
        id: `zone-arrow-${zoneId}`,
        type: "arrow",
        x: arrowX1,
        y: arrowY,
        width: arrowX2 - arrowX1,
        height: 4,
        stroke: isLight ? "#64748b" : "#94a3b8",
        fill: isLight ? "#64748b" : "#94a3b8",
        strokeWidth: 2.2,
        opacity: 0.75,
        lineStyle: "dashed",
        fontSize: 12,
        points: [0, 0, arrowX2 - arrowX1, 0],
        locked: true,
      });
    }

    // Place inner board elements centered nicely inside the box
    const dx = boxX + BOX_PAD_X - minX;
    const dy = boxY + BOX_PAD_TOP - minY + Math.max(0, (maxContentH - item.contentH) * 0.22);

    for (const el of doc.elements) {
      if (el.locked) continue;
      combined.push({
        ...el,
        id: `${board.id}__${el.id}`,
        x: el.x + dx,
        y: el.y + dy,
        zoneId,
        groupId: el.groupId ? `${board.id}__${el.groupId}` : undefined,
        ...(el.calcSpec
          ? {
              calcSpec: {
                ...el.calcSpec,
                calcGroup: `${board.id}__${el.calcSpec.calcGroup}`,
                ...(el.calcSpec.originX !== undefined
                  ? { originX: el.calcSpec.originX + dx }
                  : {}),
                ...(el.calcSpec.originY !== undefined
                  ? { originY: el.calcSpec.originY + dy }
                  : {}),
              },
            }
          : {}),
      });
    }

    zones.push({
      id: zoneId,
      label: rawTitle,
      shortLabel,
      role,
      accent,
      bounds: { x: boxX, y: boxY, width: boxW, height: boxH },
    });

    cursorX += boxW + GAP_BETWEEN_BOXES;
  });

  return {
    document: { version: 1, elements: combined },
    zones,
  };
}
