"use client";

import React, { useId, useMemo } from "react";

interface ElementData {
  z: number;
  symbol: string;
  name: string;
  mass: number;
  shells: number[];
  config: string;
  category: string;
  accent: string;
  electronegativity?: number;
}

const ELEMENTS: ElementData[] = [
  { z: 1, symbol: "H", name: "Hydrogène", mass: 1, shells: [1], config: "1s¹", category: "Non-métal", accent: "#38bdf8", electronegativity: 2.2 },
  { z: 2, symbol: "He", name: "Hélium", mass: 4, shells: [2], config: "1s²", category: "Gaz noble", accent: "#c084fc" },
  { z: 3, symbol: "Li", name: "Lithium", mass: 7, shells: [2, 1], config: "[He] 2s¹", category: "Métal alcalin", accent: "#f87171", electronegativity: 0.98 },
  { z: 4, symbol: "Be", name: "Béryllium", mass: 9, shells: [2, 2], config: "[He] 2s²", category: "Alcalino-terreux", accent: "#fb923c", electronegativity: 1.57 },
  { z: 5, symbol: "B", name: "Bore", mass: 11, shells: [2, 3], config: "[He] 2s² 2p¹", category: "Métalloïde", accent: "#facc15", electronegativity: 2.04 },
  { z: 6, symbol: "C", name: "Carbone", mass: 12, shells: [2, 4], config: "[He] 2s² 2p²", category: "Non-métal", accent: "#34d399", electronegativity: 2.55 },
  { z: 7, symbol: "N", name: "Azote", mass: 14, shells: [2, 5], config: "[He] 2s² 2p³", category: "Non-métal", accent: "#60a5fa", electronegativity: 3.04 },
  { z: 8, symbol: "O", name: "Oxygène", mass: 16, shells: [2, 6], config: "[He] 2s² 2p⁴", category: "Non-métal", accent: "#fb7185", electronegativity: 3.44 },
  { z: 9, symbol: "F", name: "Fluor", mass: 19, shells: [2, 7], config: "[He] 2s² 2p⁵", category: "Halogène", accent: "#4ade80", electronegativity: 3.98 },
  { z: 10, symbol: "Ne", name: "Néon", mass: 20, shells: [2, 8], config: "[He] 2s² 2p⁶", category: "Gaz noble", accent: "#c084fc" },
  { z: 11, symbol: "Na", name: "Sodium", mass: 23, shells: [2, 8, 1], config: "[Ne] 3s¹", category: "Métal alcalin", accent: "#f87171", electronegativity: 0.93 },
  { z: 12, symbol: "Mg", name: "Magnésium", mass: 24, shells: [2, 8, 2], config: "[Ne] 3s²", category: "Alcalino-terreux", accent: "#fb923c", electronegativity: 1.31 },
  { z: 13, symbol: "Al", name: "Aluminium", mass: 27, shells: [2, 8, 3], config: "[Ne] 3s² 3p¹", category: "Métal pauvre", accent: "#94a3b8", electronegativity: 1.61 },
  { z: 14, symbol: "Si", name: "Silicium", mass: 28, shells: [2, 8, 4], config: "[Ne] 3s² 3p²", category: "Métalloïde", accent: "#facc15", electronegativity: 1.9 },
  { z: 15, symbol: "P", name: "Phosphore", mass: 31, shells: [2, 8, 5], config: "[Ne] 3s² 3p³", category: "Non-métal", accent: "#fb923c", electronegativity: 2.19 },
  { z: 16, symbol: "S", name: "Soufre", mass: 32, shells: [2, 8, 6], config: "[Ne] 3s² 3p⁴", category: "Non-métal", accent: "#fde047", electronegativity: 2.58 },
  { z: 17, symbol: "Cl", name: "Chlore", mass: 35, shells: [2, 8, 7], config: "[Ne] 3s² 3p⁵", category: "Halogène", accent: "#4ade80", electronegativity: 3.16 },
  { z: 18, symbol: "Ar", name: "Argon", mass: 40, shells: [2, 8, 8], config: "[Ne] 3s² 3p⁶", category: "Gaz noble", accent: "#c084fc" },
  { z: 19, symbol: "K", name: "Potassium", mass: 39, shells: [2, 8, 8, 1], config: "[Ar] 4s¹", category: "Métal alcalin", accent: "#f87171", electronegativity: 0.82 },
  { z: 20, symbol: "Ca", name: "Calcium", mass: 40, shells: [2, 8, 8, 2], config: "[Ar] 4s²", category: "Alcalino-terreux", accent: "#fb923c", electronegativity: 1.0 },
  { z: 21, symbol: "Sc", name: "Scandium", mass: 45, shells: [2, 8, 9, 2], config: "[Ar] 3d¹ 4s²", category: "Métal de transition", accent: "#94a3b8", electronegativity: 1.36 },
  { z: 22, symbol: "Ti", name: "Titane", mass: 48, shells: [2, 8, 10, 2], config: "[Ar] 3d² 4s²", category: "Métal de transition", accent: "#94a3b8", electronegativity: 1.54 },
  { z: 23, symbol: "V", name: "Vanadium", mass: 51, shells: [2, 8, 11, 2], config: "[Ar] 3d³ 4s²", category: "Métal de transition", accent: "#a78bfa", electronegativity: 1.63 },
  { z: 24, symbol: "Cr", name: "Chrome", mass: 52, shells: [2, 8, 13, 1], config: "[Ar] 3d⁵ 4s¹", category: "Métal de transition", accent: "#60a5fa", electronegativity: 1.66 },
  { z: 25, symbol: "Mn", name: "Manganèse", mass: 55, shells: [2, 8, 13, 2], config: "[Ar] 3d⁵ 4s²", category: "Métal de transition", accent: "#c084fc", electronegativity: 1.55 },
  { z: 26, symbol: "Fe", name: "Fer", mass: 56, shells: [2, 8, 14, 2], config: "[Ar] 3d⁶ 4s²", category: "Métal de transition", accent: "#fb923c", electronegativity: 1.83 },
  { z: 27, symbol: "Co", name: "Cobalt", mass: 59, shells: [2, 8, 15, 2], config: "[Ar] 3d⁷ 4s²", category: "Métal de transition", accent: "#60a5fa", electronegativity: 1.88 },
  { z: 28, symbol: "Ni", name: "Nickel", mass: 59, shells: [2, 8, 16, 2], config: "[Ar] 3d⁸ 4s²", category: "Métal de transition", accent: "#34d399", electronegativity: 1.91 },
  { z: 29, symbol: "Cu", name: "Cuivre", mass: 64, shells: [2, 8, 18, 1], config: "[Ar] 3d¹⁰ 4s¹", category: "Métal de transition", accent: "#f59e0b", electronegativity: 1.9 },
  { z: 30, symbol: "Zn", name: "Zinc", mass: 65, shells: [2, 8, 18, 2], config: "[Ar] 3d¹⁰ 4s²", category: "Métal de transition", accent: "#94a3b8", electronegativity: 1.65 },
  { z: 31, symbol: "Ga", name: "Gallium", mass: 70, shells: [2, 8, 18, 3], config: "[Ar] 3d¹⁰ 4s² 4p¹", category: "Métal pauvre", accent: "#94a3b8", electronegativity: 1.81 },
  { z: 32, symbol: "Ge", name: "Germanium", mass: 73, shells: [2, 8, 18, 4], config: "[Ar] 3d¹⁰ 4s² 4p²", category: "Métalloïde", accent: "#facc15", electronegativity: 2.01 },
  { z: 33, symbol: "As", name: "Arsenic", mass: 75, shells: [2, 8, 18, 5], config: "[Ar] 3d¹⁰ 4s² 4p³", category: "Métalloïde", accent: "#a78bfa", electronegativity: 2.18 },
  { z: 34, symbol: "Se", name: "Sélénium", mass: 79, shells: [2, 8, 18, 6], config: "[Ar] 3d¹⁰ 4s² 4p⁴", category: "Non-métal", accent: "#fb923c", electronegativity: 2.55 },
  { z: 35, symbol: "Br", name: "Brome", mass: 80, shells: [2, 8, 18, 7], config: "[Ar] 3d¹⁰ 4s² 4p⁵", category: "Halogène", accent: "#fb7185", electronegativity: 2.96 },
  { z: 36, symbol: "Kr", name: "Krypton", mass: 84, shells: [2, 8, 18, 8], config: "[Ar] 3d¹⁰ 4s² 4p⁶", category: "Gaz noble", accent: "#c084fc", electronegativity: 3.0 },
  { z: 37, symbol: "Rb", name: "Rubidium", mass: 85, shells: [2, 8, 18, 8, 1], config: "[Kr] 5s¹", category: "Métal alcalin", accent: "#f87171", electronegativity: 0.82 },
  { z: 38, symbol: "Sr", name: "Strontium", mass: 88, shells: [2, 8, 18, 8, 2], config: "[Kr] 5s²", category: "Alcalino-terreux", accent: "#fb923c", electronegativity: 0.95 },
  { z: 39, symbol: "Y", name: "Yttrium", mass: 89, shells: [2, 8, 18, 9, 2], config: "[Kr] 4d¹ 5s²", category: "Métal de transition", accent: "#94a3b8", electronegativity: 1.22 },
  { z: 40, symbol: "Zr", name: "Zirconium", mass: 91, shells: [2, 8, 18, 10, 2], config: "[Kr] 4d² 5s²", category: "Métal de transition", accent: "#94a3b8", electronegativity: 1.33 },
  { z: 42, symbol: "Mo", name: "Molybdène", mass: 96, shells: [2, 8, 18, 13, 1], config: "[Kr] 4d⁵ 5s¹", category: "Métal de transition", accent: "#60a5fa", electronegativity: 2.16 },
  { z: 46, symbol: "Pd", name: "Palladium", mass: 106, shells: [2, 8, 18, 18], config: "[Kr] 4d¹⁰", category: "Métal de transition", accent: "#cbd5e1", electronegativity: 2.2 },
  { z: 47, symbol: "Ag", name: "Argent", mass: 108, shells: [2, 8, 18, 18, 1], config: "[Kr] 4d¹⁰ 5s¹", category: "Métal de transition", accent: "#e2e8f0", electronegativity: 1.93 },
  { z: 48, symbol: "Cd", name: "Cadmium", mass: 112, shells: [2, 8, 18, 18, 2], config: "[Kr] 4d¹⁰ 5s²", category: "Métal de transition", accent: "#fbbf24", electronegativity: 1.69 },
  { z: 50, symbol: "Sn", name: "Étain", mass: 119, shells: [2, 8, 18, 18, 4], config: "[Kr] 4d¹⁰ 5s² 5p²", category: "Métal pauvre", accent: "#94a3b8", electronegativity: 1.96 },
  { z: 53, symbol: "I", name: "Iode", mass: 127, shells: [2, 8, 18, 18, 7], config: "[Kr] 4d¹⁰ 5s² 5p⁵", category: "Halogène", accent: "#a855f7", electronegativity: 2.66 },
  { z: 54, symbol: "Xe", name: "Xénon", mass: 131, shells: [2, 8, 18, 18, 8], config: "[Kr] 4d¹⁰ 5s² 5p⁶", category: "Gaz noble", accent: "#c084fc", electronegativity: 2.6 },
  { z: 55, symbol: "Cs", name: "Césium", mass: 133, shells: [2, 8, 18, 18, 8, 1], config: "[Xe] 6s¹", category: "Métal alcalin", accent: "#f87171", electronegativity: 0.79 },
  { z: 56, symbol: "Ba", name: "Baryum", mass: 137, shells: [2, 8, 18, 18, 8, 2], config: "[Xe] 6s²", category: "Alcalino-terreux", accent: "#fb923c", electronegativity: 0.89 },
  { z: 74, symbol: "W", name: "Tungstène", mass: 184, shells: [2, 8, 18, 32, 12, 2], config: "[Xe] 4f¹⁴ 5d⁴ 6s²", category: "Métal de transition", accent: "#94a3b8", electronegativity: 2.36 },
  { z: 78, symbol: "Pt", name: "Platine", mass: 195, shells: [2, 8, 18, 32, 17, 1], config: "[Xe] 4f¹⁴ 5d⁹ 6s¹", category: "Métal de transition", accent: "#e2e8f0", electronegativity: 2.28 },
  { z: 79, symbol: "Au", name: "Or", mass: 197, shells: [2, 8, 18, 32, 18, 1], config: "[Xe] 4f¹⁴ 5d¹⁰ 6s¹", category: "Métal de transition", accent: "#facc15", electronegativity: 2.54 },
  { z: 80, symbol: "Hg", name: "Mercure", mass: 201, shells: [2, 8, 18, 32, 18, 2], config: "[Xe] 4f¹⁴ 5d¹⁰ 6s²", category: "Métal de transition", accent: "#cbd5e1", electronegativity: 2.0 },
  { z: 82, symbol: "Pb", name: "Plomb", mass: 207, shells: [2, 8, 18, 32, 18, 4], config: "[Xe] 4f¹⁴ 5d¹⁰ 6s² 6p²", category: "Métal pauvre", accent: "#94a3b8", electronegativity: 2.33 },
  { z: 86, symbol: "Rn", name: "Radon", mass: 222, shells: [2, 8, 18, 32, 18, 8], config: "[Xe] 4f¹⁴ 5d¹⁰ 6s² 6p⁶", category: "Gaz noble", accent: "#c084fc" },
  { z: 88, symbol: "Ra", name: "Radium", mass: 226, shells: [2, 8, 18, 32, 18, 8, 2], config: "[Rn] 7s²", category: "Alcalino-terreux", accent: "#4ade80", electronegativity: 0.9 },
  { z: 92, symbol: "U", name: "Uranium", mass: 238, shells: [2, 8, 18, 32, 21, 9, 2], config: "[Rn] 5f³ 6d¹ 7s²", category: "Actinide", accent: "#4ade80", electronegativity: 1.38 },
  { z: 94, symbol: "Pu", name: "Plutonium", mass: 244, shells: [2, 8, 18, 32, 24, 8, 2], config: "[Rn] 5f⁶ 7s²", category: "Actinide", accent: "#4ade80", electronegativity: 1.28 },
];

const SHELL_LETTERS = ["K", "L", "M", "N", "O", "P", "Q"];

// Accurate Aufbau order for any Z=1..118 not in curated table
const AUFBAU_SUBSHELLS: Array<{ n: number; label: string; cap: number }> = [
  { n: 1, label: "1s", cap: 2 },
  { n: 2, label: "2s", cap: 2 },
  { n: 2, label: "2p", cap: 6 },
  { n: 3, label: "3s", cap: 2 },
  { n: 3, label: "3p", cap: 6 },
  { n: 4, label: "4s", cap: 2 },
  { n: 3, label: "3d", cap: 10 },
  { n: 4, label: "4p", cap: 6 },
  { n: 5, label: "5s", cap: 2 },
  { n: 4, label: "4d", cap: 10 },
  { n: 5, label: "5p", cap: 6 },
  { n: 6, label: "6s", cap: 2 },
  { n: 4, label: "4f", cap: 14 },
  { n: 5, label: "5d", cap: 10 },
  { n: 6, label: "6p", cap: 6 },
  { n: 7, label: "7s", cap: 2 },
  { n: 5, label: "5f", cap: 14 },
  { n: 6, label: "6d", cap: 10 },
  { n: 7, label: "7p", cap: 6 },
];

const SUPERSCRIPTS = ["⁰", "¹", "²", "³", "⁴", "⁵", "⁶", "⁷", "⁸", "⁹"];
function toSup(num: number): string {
  return String(num)
    .split("")
    .map((d) => SUPERSCRIPTS[Number(d)] ?? d)
    .join("");
}

function computeAufbau(z: number): { shells: number[]; config: string } {
  const shellsMap = new Map<number, number>();
  const parts: string[] = [];
  let rem = Math.max(1, Math.min(118, z));
  for (const sub of AUFBAU_SUBSHELLS) {
    if (rem <= 0) break;
    const take = Math.min(rem, sub.cap);
    shellsMap.set(sub.n, (shellsMap.get(sub.n) ?? 0) + take);
    parts.push(`${sub.label}${toSup(take)}`);
    rem -= take;
  }
  const maxN = Math.max(...shellsMap.keys());
  const shells: number[] = [];
  for (let n = 1; n <= maxN; n++) {
    shells.push(shellsMap.get(n) ?? 0);
  }
  return { shells, config: parts.join(" ") };
}

function parseChargeNumber(charge?: string | number): number {
  if (typeof charge === "number" && !Number.isNaN(charge)) return charge;
  if (typeof charge !== "string") return 0;
  const clean = charge.trim().replace(/[{}^]/g, "");
  if (!clean) return 0;
  if (clean === "+" || clean === "⁺") return 1;
  if (clean === "-" || clean === "−" || clean === "⁻") return -1;
  const trailing = clean.match(/^(\d+)\s*([+-−])$/);
  if (trailing) {
    return (trailing[2] === "+" ? 1 : -1) * parseInt(trailing[1], 10);
  }
  const leading = clean.match(/^([+-−])\s*(\d+)$/);
  if (leading) {
    return (leading[1] === "+" ? 1 : -1) * parseInt(leading[2], 10);
  }
  const num = parseInt(clean, 10);
  return Number.isNaN(num) ? 0 : num;
}

interface ParsedAtomSpec {
  z: number;
  a: number;
  symbol: string;
  name: string;
  shells: number[];
  config: string;
  category: string;
  accent: string;
  charge: number;
  title?: string;
  electronegativity?: number;
}

function resolveAtomSpec(raw: string): ParsedAtomSpec | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let symbolInput = "";
  let zInput: number | undefined;
  let aInput: number | undefined;
  let chargeInput: string | number | undefined;
  let titleInput: string | undefined;
  let shellsInput: number[] | undefined;

  if (trimmed.startsWith("{")) {
    try {
      const cleanedJson = trimmed.replace(/,\s*([}\]])/g, "$1");
      const obj = JSON.parse(cleanedJson) as {
        symbol?: string;
        element?: string;
        name?: string;
        Z?: number;
        z?: number;
        A?: number;
        a?: number;
        mass?: number;
        charge?: string | number;
        title?: string;
        shells?: number[];
      };
      symbolInput = (obj.symbol || obj.element || obj.name || "").trim();
      zInput = obj.Z ?? obj.z;
      aInput = obj.A ?? obj.a ?? obj.mass;
      chargeInput = obj.charge;
      titleInput = obj.title;
      if (Array.isArray(obj.shells)) {
        shellsInput = obj.shells.filter((n) => typeof n === "number" && n > 0);
      }
    } catch {
      return null;
    }
  } else {
    const lines = trimmed
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    for (const line of lines) {
      if (line.startsWith("#") || line.startsWith("//")) {
        titleInput = line.replace(/^(#|\/\/)\s*/, "").trim();
        continue;
      }
      const zMatch = line.match(/\bZ\s*=\s*(\d+)/i);
      const aMatch = line.match(/\bA\s*=\s*(\d+)/i);
      if (zMatch) zInput = parseInt(zMatch[1], 10);
      if (aMatch) aInput = parseInt(aMatch[1], 10);

      const symCharge = line.match(/^([A-Z][a-z]?)(?:\s*([0-9]*[+-]))?$/);
      if (symCharge && !zMatch) {
        symbolInput = symCharge[1];
        if (symCharge[2]) chargeInput = symCharge[2];
      } else if (!symbolInput && !zMatch) {
        const paren = line.match(/\(([A-Z][a-z]?)\)/);
        if (paren) {
          symbolInput = paren[1];
        } else {
          const numeric = Number(line);
          if (!Number.isNaN(numeric) && numeric > 0) {
            zInput = Math.round(numeric);
          } else {
            symbolInput = line.split(/[\s,;()]+/)[0];
          }
        }
      }
    }
  }

  // Extract charge embedded in symbol like "Fe2+" or "Cl-"
  const embeddedCharge = symbolInput.match(/^([A-Z][a-z]?)\s*\{?\^?([0-9]*[+-])\}?$/);
  if (embeddedCharge) {
    symbolInput = embeddedCharge[1];
    if (chargeInput === undefined) chargeInput = embeddedCharge[2];
  }

  const found =
    ELEMENTS.find((e) => (zInput ? e.z === zInput : false)) ||
    ELEMENTS.find(
      (e) =>
        e.symbol.toLowerCase() === symbolInput.toLowerCase() ||
        e.name.toLowerCase() === symbolInput.toLowerCase()
    );

  const z = Math.max(1, Math.min(118, zInput ?? found?.z ?? 6));
  const a = aInput ?? found?.mass ?? Math.round(z * 2.1);
  const charge = parseChargeNumber(chargeInput);

  const aufbau = computeAufbau(z);
  let shells = shellsInput ?? (found ? [...found.shells] : aufbau.shells);
  if (!shellsInput && charge !== 0) {
    let delta = -charge;
    shells = [...shells];
    while (delta > 0) {
      const lastIdx = shells.length - 1;
      const cap = lastIdx === 0 ? 2 : 8;
      if (shells[lastIdx] < cap) {
        const add = Math.min(delta, cap - shells[lastIdx]);
        shells[lastIdx] += add;
        delta -= add;
      } else {
        const add = Math.min(delta, 8);
        shells.push(add);
        delta -= add;
      }
    }
    while (delta < 0 && shells.length > 0) {
      const lastIdx = shells.length - 1;
      const remove = Math.min(-delta, shells[lastIdx]);
      shells[lastIdx] -= remove;
      delta += remove;
      if (shells[lastIdx] <= 0) shells.pop();
    }
  }

  const totalElectrons = shells.reduce((s, n) => s + n, 0);
  const config =
    charge === 0
      ? (found?.config ?? aufbau.config)
      : `${computeAufbau(totalElectrons).config} (ion)`;

  return {
    z,
    a,
    symbol: found?.symbol ?? (symbolInput.slice(0, 2) || `E${z}`),
    name: found?.name ?? (symbolInput || `Élément Z=${z}`),
    shells,
    config,
    category: found?.category ?? "Élément chimique",
    accent: found?.accent ?? "#38bdf8",
    charge,
    title: titleInput,
    electronegativity: found?.electronegativity,
  };
}

function LewisDots({
  symbol,
  valence,
  accent,
}: {
  symbol: string;
  valence: number;
  accent: string;
}) {
  const capped = Math.max(0, Math.min(8, valence));
  // Distribute up to 4 pairs across Top, Right, Bottom, Left (Hund's rule first)
  const sides = [0, 0, 0, 0];
  for (let i = 0; i < capped; i++) {
    sides[i % 4] += 1;
  }

  const renderSide = (count: number, pos: "top" | "right" | "bottom" | "left") => {
    if (count === 0) return null;
    const isHorizontal = pos === "top" || pos === "bottom";
    const isPair = count === 2;
    const coords =
      pos === "top"
        ? { x: 24, y: 7 }
        : pos === "bottom"
          ? { x: 24, y: 41 }
          : pos === "left"
            ? { x: 7, y: 24 }
            : { x: 41, y: 24 };

    if (isPair) {
      return isHorizontal ? (
        <line
          x1={coords.x - 5}
          y1={coords.y}
          x2={coords.x + 5}
          y2={coords.y}
          stroke={accent}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      ) : (
        <line
          x1={coords.x}
          y1={coords.y - 5}
          x2={coords.x}
          y2={coords.y + 5}
          stroke={accent}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      );
    }

    return <circle cx={coords.x} cy={coords.y} r={2.3} fill={accent} />;
  };

  return (
    <svg width={48} height={48} viewBox="0 0 48 48" aria-label={`Schéma de Lewis de ${symbol}`}>
      <text
        x="24"
        y="28"
        textAnchor="middle"
        fill="#f4f4f5"
        fontSize="14"
        fontWeight="700"
        fontFamily="ui-monospace, monospace"
      >
        {symbol}
      </text>
      {renderSide(sides[0], "top")}
      {renderSide(sides[1], "right")}
      {renderSide(sides[2], "bottom")}
      {renderSide(sides[3], "left")}
    </svg>
  );
}

export const AtomBohrCard = React.memo(function AtomBohrCard({
  code,
}: {
  code: string;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const atom = useMemo(() => resolveAtomSpec(code), [code]);

  if (!atom) {
    return (
      <pre className="my-3 overflow-x-auto rounded-2xl border border-white/10 bg-[#0d0d10] p-3.5 text-xs text-white/80">
        <code>{code}</code>
      </pre>
    );
  }

  const neutrons = Math.max(0, atom.a - atom.z);
  const totalElectrons = atom.shells.reduce((sum, n) => sum + n, 0);
  const valence = atom.shells[atom.shells.length - 1] ?? 0;

  const size = 248;
  const cx = size / 2;
  const cy = size / 2;
  const shellCount = atom.shells.length;
  const minR = 34;
  const maxR = 108;
  const stepR = shellCount > 1 ? (maxR - minR) / (shellCount - 1) : 0;

  const chargeLabel =
    atom.charge === 0
      ? ""
      : `${Math.abs(atom.charge) > 1 ? Math.abs(atom.charge) : ""}${atom.charge > 0 ? "+" : "−"}`;

  const gradId = `nuc-${uid}`;

  return (
    <div className="my-3 overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0c0d10] p-4 shadow-[0_12px_32px_-14px_rgba(0,0,0,0.9)]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-2.5">
        <div className="flex items-center gap-3">
          <div
            style={{
              borderColor: `${atom.accent}44`,
              backgroundColor: `${atom.accent}18`,
              color: atom.accent,
            }}
            className="inline-flex h-10 min-w-10 items-center justify-center gap-0.5 rounded-xl border px-2 font-mono font-bold"
          >
            <span className="flex flex-col items-end text-[9px] leading-none opacity-85">
              <span>{atom.a}</span>
              <span className="mt-0.5">{atom.z}</span>
            </span>
            <span className="text-base leading-none">{atom.symbol}</span>
            {chargeLabel && (
              <sup className="self-start text-[10px] leading-none">
                {chargeLabel}
              </sup>
            )}
          </div>
          <div>
            <div className="text-sm font-semibold text-white">
              {atom.title || `Modèle de Bohr — ${atom.name}`}
            </div>
            <div className="text-[11px] text-white/55 tabular-nums">
              {atom.category} · Z = {atom.z} · A = {atom.a}
            </div>
          </div>
        </div>
        <span className="font-mono text-[11px] text-white/75">
          {atom.config}
        </span>
      </div>

      <div className="flex flex-col items-center gap-4 sm:flex-row">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="shrink-0"
          role="img"
          aria-label={`Structure atomique de ${atom.name}`}
        >
          <defs>
            <radialGradient id={gradId} cx="40%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.92" />
              <stop offset="42%" stopColor={atom.accent} stopOpacity="0.95" />
              <stop offset="100%" stopColor={atom.accent} stopOpacity="0.32" />
            </radialGradient>
          </defs>

          {atom.shells.map((count, sIdx) => {
            const r = shellCount === 1 ? 66 : minR + sIdx * stepR;
            const isValence = sIdx === shellCount - 1;
            const electrons = Array.from({ length: count }, (_, eIdx) => {
              const angle = (eIdx / count) * Math.PI * 2 - Math.PI / 2 + sIdx * 0.35;
              return {
                x: cx + r * Math.cos(angle),
                y: cy + r * Math.sin(angle),
              };
            });

            return (
              <g key={sIdx}>
                <circle
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill="none"
                  stroke={isValence ? atom.accent : "rgba(255,255,255,0.22)"}
                  strokeOpacity={isValence ? 0.6 : 0.7}
                  strokeWidth={isValence ? 1.3 : 0.9}
                  strokeDasharray={isValence ? undefined : "3 3"}
                />
                {electrons.map((pt, eIdx) => (
                  <g key={eIdx}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isValence ? 5.2 : 4}
                      fill={isValence ? atom.accent : "#e4e4e7"}
                      fillOpacity={0.22}
                    />
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isValence ? 2.8 : 2.2}
                      fill={isValence ? atom.accent : "#f4f4f5"}
                    />
                  </g>
                ))}
              </g>
            );
          })}

          <circle
            cx={cx}
            cy={cy}
            r={16}
            fill={`url(#${gradId})`}
            stroke="rgba(255,255,255,0.3)"
            strokeWidth="1"
          />
          <text
            x={cx}
            y={cy + 3.5}
            textAnchor="middle"
            fill="#09090b"
            fontSize="10"
            fontWeight="700"
            fontFamily="ui-monospace, monospace"
          >
            {atom.z}p⁺
          </text>
        </svg>

        <div className="grid w-full grid-cols-2 gap-2 text-xs">
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-2.5">
            <div className="text-[11px] text-white/45">Noyau</div>
            <div className="mt-1 font-mono text-white/90 tabular-nums">
              {atom.z} p⁺ · {neutrons} n⁰
            </div>
          </div>
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-2.5">
            <div className="text-[11px] text-white/45">Électrons</div>
            <div className="mt-1 font-mono text-white/90 tabular-nums">
              {totalElectrons} e⁻ ({valence} val.)
            </div>
          </div>
          <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.025] p-2.5">
            <div>
              <div className="text-[11px] text-white/45">Schéma de Lewis</div>
              <div className="mt-0.5 text-[11px] text-white/75 tabular-nums">
                {valence} e⁻ de valence
              </div>
              {atom.electronegativity !== undefined && (
                <div className="mt-0.5 font-mono text-[11px] text-white/55 tabular-nums">
                  χ = {atom.electronegativity}
                </div>
              )}
            </div>
            <LewisDots symbol={atom.symbol} valence={valence} accent={atom.accent} />
          </div>
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-2.5">
            <div className="text-[11px] text-white/45">Couches</div>
            <div className="mt-1.5 flex flex-wrap gap-x-2 gap-y-1 font-mono text-[11px] text-white/85 tabular-nums">
              {atom.shells.map((cnt, idx) => (
                <span key={idx}>
                  {SHELL_LETTERS[idx] ?? `n${idx + 1}`}:{cnt}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
