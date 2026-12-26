"use client";

import React, { useMemo, useState } from "react";

interface LewisAtom {
  id: string;
  symbol: string;
  x: number;
  y: number;
  /** Number of lone pairs (doublets non-liants) around this atom */
  lonePairs?: number;
  /** Explicit placement sides for lone pairs: top | right | bottom | left */
  lpSides?: Array<"top" | "right" | "bottom" | "left">;
  /** Explicit radial angles in radians for auto-laid-out lone pairs */
  lpAngles?: number[];
  /** Formal charge label e.g. "+", "-", "2-", "δ+", "δ-" */
  charge?: string;
  color?: string;
}

interface LewisBond {
  from: string;
  to: string;
  order?: 1 | 2 | 3;
}

interface LewisSpec {
  title?: string;
  formula?: string;
  geometry?: string;
  caption?: string;
  atoms: LewisAtom[];
  bonds: LewisBond[];
}

const ATOM_COLORS: Record<string, string> = {
  C: "#e4e4e7",
  H: "#cbd5e1",
  N: "#60a5fa",
  O: "#fb7185",
  F: "#34d399",
  Cl: "#4ade80",
  Br: "#fb923c",
  I: "#c084fc",
  S: "#fbbf24",
  P: "#f59e0b",
  B: "#f472b6",
};

const LEWIS_PRESETS: Record<string, LewisSpec> = {
  n2: {
    title: "Diazote (N₂)",
    formula: "N₂",
    geometry: "Linéaire (180°) · Triple liaison",
    caption:
      "Chaque atome d'azote partage 3 doublets liants et conserve 1 doublet non-liant (règle de l'octet respectée).",
    atoms: [
      { id: "n1", symbol: "N", x: 185, y: 110, lpSides: ["left"] },
      { id: "n2", symbol: "N", x: 315, y: 110, lpSides: ["right"] },
    ],
    bonds: [{ from: "n1", to: "n2", order: 3 }],
  },
  o2: {
    title: "Dioxygène (O₂)",
    formula: "O₂",
    geometry: "Linéaire (180°) · Double liaison",
    caption:
      "Chaque atome d'oxygène possède 2 doublets liants et 2 doublets non-liants.",
    atoms: [
      { id: "o1", symbol: "O", x: 185, y: 110, lpSides: ["top", "bottom"] },
      { id: "o2", symbol: "O", x: 315, y: 110, lpSides: ["top", "bottom"] },
    ],
    bonds: [{ from: "o1", to: "o2", order: 2 }],
  },
  h2: {
    title: "Dihydrogène (H₂)",
    formula: "H₂",
    geometry: "Linéaire · Liaison simple",
    caption: "Règle du duet : chaque atome H partage 1 doublet liant.",
    atoms: [
      { id: "h1", symbol: "H", x: 195, y: 110 },
      { id: "h2", symbol: "H", x: 305, y: 110 },
    ],
    bonds: [{ from: "h1", to: "h2", order: 1 }],
  },
  h2o: {
    title: "Eau (H₂O)",
    formula: "H₂O",
    geometry: "Coudée (~104,5°)",
    caption:
      "L'oxygène porte 2 doublets non-liants qui repoussent les 2 liaisons O–H (molécule polaire).",
    atoms: [
      { id: "o", symbol: "O", x: 250, y: 98, lpSides: ["top", "left"] },
      { id: "h1", symbol: "H", x: 182, y: 158 },
      { id: "h2", symbol: "H", x: 318, y: 158 },
    ],
    bonds: [
      { from: "o", to: "h1", order: 1 },
      { from: "o", to: "h2", order: 1 },
    ],
  },
  co2: {
    title: "Dioxyde de carbone (CO₂)",
    formula: "CO₂",
    geometry: "Linéaire (180°)",
    caption:
      "Le carbone forme 2 doubles liaisons (C=O) : molécule symétrique et apolaire.",
    atoms: [
      { id: "o1", symbol: "O", x: 135, y: 110, lpSides: ["top", "bottom"] },
      { id: "c", symbol: "C", x: 250, y: 110 },
      { id: "o2", symbol: "O", x: 365, y: 110, lpSides: ["top", "bottom"] },
    ],
    bonds: [
      { from: "o1", to: "c", order: 2 },
      { from: "c", to: "o2", order: 2 },
    ],
  },
  nh3: {
    title: "Ammoniac (NH₃)",
    formula: "NH₃",
    geometry: "Pyramide à base triangulaire (~107°)",
    caption:
      "L'atome d'azote forme 3 liaisons simples N–H et porte 1 doublet non-liant.",
    atoms: [
      { id: "n", symbol: "N", x: 250, y: 96, lpSides: ["top"] },
      { id: "h1", symbol: "H", x: 170, y: 148 },
      { id: "h2", symbol: "H", x: 250, y: 172 },
      { id: "h3", symbol: "H", x: 330, y: 148 },
    ],
    bonds: [
      { from: "n", to: "h1", order: 1 },
      { from: "n", to: "h2", order: 1 },
      { from: "n", to: "h3", order: 1 },
    ],
  },
  ch4: {
    title: "Méthane (CH₄)",
    formula: "CH₄",
    geometry: "Tétraédrique (109,5°)",
    caption:
      "4 liaisons simples C–H réparties autour du carbone central (octet complet, 0 doublet non-liant).",
    atoms: [
      { id: "c", symbol: "C", x: 250, y: 110 },
      { id: "h1", symbol: "H", x: 250, y: 40 },
      { id: "h2", symbol: "H", x: 250, y: 180 },
      { id: "h3", symbol: "H", x: 165, y: 110 },
      { id: "h4", symbol: "H", x: 335, y: 110 },
    ],
    bonds: [
      { from: "c", to: "h1", order: 1 },
      { from: "c", to: "h2", order: 1 },
      { from: "c", to: "h3", order: 1 },
      { from: "c", to: "h4", order: 1 },
    ],
  },
  c2h4: {
    title: "Éthène / Éthylène (C₂H₄)",
    formula: "C₂H₄",
    geometry: "Plane trigonale (120°) · Alcène",
    caption: "Double liaison C=C caractéristique de la famille des alcènes.",
    atoms: [
      { id: "c1", symbol: "C", x: 195, y: 110 },
      { id: "c2", symbol: "C", x: 305, y: 110 },
      { id: "h1", symbol: "H", x: 138, y: 58 },
      { id: "h2", symbol: "H", x: 138, y: 162 },
      { id: "h3", symbol: "H", x: 362, y: 58 },
      { id: "h4", symbol: "H", x: 362, y: 162 },
    ],
    bonds: [
      { from: "c1", to: "c2", order: 2 },
      { from: "c1", to: "h1", order: 1 },
      { from: "c1", to: "h2", order: 1 },
      { from: "c2", to: "h3", order: 1 },
      { from: "c2", to: "h4", order: 1 },
    ],
  },
  c2h2: {
    title: "Éthyne / Acétylène (C₂H₂)",
    formula: "C₂H₂",
    geometry: "Linéaire (180°) · Alcyne",
    caption: "Triple liaison C≡C caractéristique de la famille des alcynes.",
    atoms: [
      { id: "h1", symbol: "H", x: 110, y: 110 },
      { id: "c1", symbol: "C", x: 200, y: 110 },
      { id: "c2", symbol: "C", x: 300, y: 110 },
      { id: "h2", symbol: "H", x: 390, y: 110 },
    ],
    bonds: [
      { from: "h1", to: "c1", order: 1 },
      { from: "c1", to: "c2", order: 3 },
      { from: "c2", to: "h2", order: 1 },
    ],
  },
  hcn: {
    title: "Acide cyanhydrique (HCN)",
    formula: "HCN",
    geometry: "Linéaire (180°)",
    caption: "Triple liaison C≡N et 1 doublet non-liant sur l'azote.",
    atoms: [
      { id: "h", symbol: "H", x: 125, y: 110 },
      { id: "c", symbol: "C", x: 230, y: 110 },
      { id: "n", symbol: "N", x: 350, y: 110, lpSides: ["right"] },
    ],
    bonds: [
      { from: "h", to: "c", order: 1 },
      { from: "c", to: "n", order: 3 },
    ],
  },
  ch2o: {
    title: "Méthanal / Formaldéhyde (CH₂O)",
    formula: "CH₂O",
    geometry: "Plane trigonale (120°) · Aldéhyde",
    caption:
      "Groupe carbonyle C=O polaire avec 2 doublets non-liants sur l'oxygène.",
    atoms: [
      { id: "c", symbol: "C", x: 225, y: 115 },
      { id: "o", symbol: "O", x: 335, y: 115, lpSides: ["top", "bottom"] },
      { id: "h1", symbol: "H", x: 165, y: 60 },
      { id: "h2", symbol: "H", x: 165, y: 170 },
    ],
    bonds: [
      { from: "c", to: "o", order: 2 },
      { from: "c", to: "h1", order: 1 },
      { from: "c", to: "h2", order: 1 },
    ],
  },
  ch3cooh: {
    title: "Acide éthanoïque (CH₃COOH)",
    formula: "CH₃COOH",
    geometry: "Groupe carboxyle –COOH",
    caption:
      "Fonction acide carboxylique : carbone fonctionnel relié à =O (2 doublets) et –O–H (2 doublets).",
    atoms: [
      { id: "h1", symbol: "H", x: 75, y: 120 },
      { id: "h2", symbol: "H", x: 145, y: 52 },
      { id: "h3", symbol: "H", x: 145, y: 185 },
      { id: "c1", symbol: "C", x: 145, y: 120 },
      { id: "c2", symbol: "C", x: 255, y: 120 },
      { id: "o1", symbol: "O", x: 255, y: 46, lpSides: ["left", "right"] },
      { id: "o2", symbol: "O", x: 348, y: 145, lpSides: ["top", "bottom"] },
      { id: "h4", symbol: "H", x: 428, y: 112 },
    ],
    bonds: [
      { from: "h1", to: "c1", order: 1 },
      { from: "h2", to: "c1", order: 1 },
      { from: "h3", to: "c1", order: 1 },
      { from: "c1", to: "c2", order: 1 },
      { from: "c2", to: "o1", order: 2 },
      { from: "c2", to: "o2", order: 1 },
      { from: "o2", to: "h4", order: 1 },
    ],
  },
  c2h5oh: {
    title: "Éthanol (C₂H₅OH)",
    formula: "CH₃CH₂OH",
    geometry: "Groupe hydroxyle –OH · Alcool",
    caption:
      "L'oxygène du groupe hydroxyle porte 2 doublets non-liants permettant les liaisons hydrogène.",
    atoms: [
      { id: "h1", symbol: "H", x: 65, y: 118 },
      { id: "h2", symbol: "H", x: 132, y: 50 },
      { id: "h3", symbol: "H", x: 132, y: 182 },
      { id: "c1", symbol: "C", x: 132, y: 118 },
      { id: "c2", symbol: "C", x: 235, y: 118 },
      { id: "h4", symbol: "H", x: 235, y: 50 },
      { id: "h5", symbol: "H", x: 235, y: 182 },
      { id: "o", symbol: "O", x: 332, y: 118, lpSides: ["top", "bottom"] },
      { id: "h6", symbol: "H", x: 412, y: 118 },
    ],
    bonds: [
      { from: "h1", to: "c1", order: 1 },
      { from: "h2", to: "c1", order: 1 },
      { from: "h3", to: "c1", order: 1 },
      { from: "c1", to: "c2", order: 1 },
      { from: "c2", to: "h4", order: 1 },
      { from: "c2", to: "h5", order: 1 },
      { from: "c2", to: "o", order: 1 },
      { from: "o", to: "h6", order: 1 },
    ],
  },
  hcl: {
    title: "Chlorure d'hydrogène (HCl)",
    formula: "HCl",
    geometry: "Linéaire · Liaison polarisée",
    caption:
      "Le chlore conserve 3 doublets non-liants et porte une charge partielle négative (δ−).",
    atoms: [
      { id: "h", symbol: "H", x: 180, y: 110, charge: "δ+" },
      {
        id: "cl",
        symbol: "Cl",
        x: 315,
        y: 110,
        lpSides: ["top", "right", "bottom"],
        charge: "δ-",
      },
    ],
    bonds: [{ from: "h", to: "cl", order: 1 }],
  },
  h3o: {
    title: "Ion oxonium (H₃O⁺)",
    formula: "H₃O⁺",
    geometry: "Pyramide à base triangulaire",
    caption:
      "L'oxygène forme 3 liaisons O–H, porte 1 doublet non-liant et une charge formelle +1.",
    atoms: [
      { id: "o", symbol: "O", x: 250, y: 98, lpSides: ["top"], charge: "+" },
      { id: "h1", symbol: "H", x: 170, y: 150 },
      { id: "h2", symbol: "H", x: 250, y: 175 },
      { id: "h3", symbol: "H", x: 330, y: 150 },
    ],
    bonds: [
      { from: "o", to: "h1", order: 1 },
      { from: "o", to: "h2", order: 1 },
      { from: "o", to: "h3", order: 1 },
    ],
  },
  oh: {
    title: "Ion hydroxyde (HO⁻)",
    formula: "HO⁻",
    geometry: "Linéaire · Ion basique",
    caption: "L'oxygène porte 3 doublets non-liants et une charge formelle −1.",
    atoms: [
      { id: "h", symbol: "H", x: 185, y: 110 },
      {
        id: "o",
        symbol: "O",
        x: 315,
        y: 110,
        lpSides: ["top", "right", "bottom"],
        charge: "-",
      },
    ],
    bonds: [{ from: "h", to: "o", order: 1 }],
  },
  nh4: {
    title: "Ion ammonium (NH₄⁺)",
    formula: "NH₄⁺",
    geometry: "Tétraédrique (109,5°)",
    caption:
      "L'azote forme 4 liaisons simples N–H et porte une charge formelle +1 (0 doublet non-liant).",
    atoms: [
      { id: "n", symbol: "N", x: 250, y: 110, charge: "+" },
      { id: "h1", symbol: "H", x: 250, y: 40 },
      { id: "h2", symbol: "H", x: 250, y: 180 },
      { id: "h3", symbol: "H", x: 165, y: 110 },
      { id: "h4", symbol: "H", x: 335, y: 110 },
    ],
    bonds: [
      { from: "n", to: "h1", order: 1 },
      { from: "n", to: "h2", order: 1 },
      { from: "n", to: "h3", order: 1 },
      { from: "n", to: "h4", order: 1 },
    ],
  },
  co3: {
    title: "Ion carbonate (CO₃²⁻)",
    formula: "CO₃²⁻",
    geometry: "Plane trigonale (120°) · Mésomérie",
    caption: "Forme de résonance : 1 double liaison C=O et 2 liaisons simples C–O⁻.",
    atoms: [
      { id: "c", symbol: "C", x: 250, y: 118 },
      { id: "o1", symbol: "O", x: 250, y: 44, lpSides: ["left", "right"] },
      {
        id: "o2",
        symbol: "O",
        x: 162,
        y: 168,
        lpSides: ["left", "bottom", "top"],
        charge: "-",
      },
      {
        id: "o3",
        symbol: "O",
        x: 338,
        y: 168,
        lpSides: ["right", "bottom", "top"],
        charge: "-",
      },
    ],
    bonds: [
      { from: "c", to: "o1", order: 2 },
      { from: "c", to: "o2", order: 1 },
      { from: "c", to: "o3", order: 1 },
    ],
  },
  no3: {
    title: "Ion nitrate (NO₃⁻)",
    formula: "NO₃⁻",
    geometry: "Plane trigonale (120°) · Mésomérie",
    caption:
      "L'azote porte une charge formelle +1 et deux oxygènes portent chacun −1.",
    atoms: [
      { id: "n", symbol: "N", x: 250, y: 118, charge: "+" },
      { id: "o1", symbol: "O", x: 250, y: 44, lpSides: ["left", "right"] },
      { id: "o2", symbol: "O", x: 162, y: 168, lpSides: ["left", "bottom"], charge: "-" },
      { id: "o3", symbol: "O", x: 338, y: 168, lpSides: ["right", "bottom"], charge: "-" },
    ],
    bonds: [
      { from: "n", to: "o1", order: 2 },
      { from: "n", to: "o2", order: 1 },
      { from: "n", to: "o3", order: 1 },
    ],
  },
  so2: {
    title: "Dioxyde de soufre (SO₂)",
    formula: "SO₂",
    geometry: "Coudée (~119°)",
    caption: "Le soufre porte 1 doublet non-liant et forme 2 liaisons S=O.",
    atoms: [
      { id: "s", symbol: "S", x: 250, y: 98, lpSides: ["top"] },
      { id: "o1", symbol: "O", x: 155, y: 152, lpSides: ["left", "bottom"] },
      { id: "o2", symbol: "O", x: 345, y: 152, lpSides: ["right", "bottom"] },
    ],
    bonds: [
      { from: "s", to: "o1", order: 2 },
      { from: "s", to: "o2", order: 2 },
    ],
  },
};

/**
 * Common organic French/IUPAC/formula name -> SMILES mapping so ANY asked
 * organic compound renders automatically as a full 2D Lewis structure with H & lone pairs.
 */
const ORGANIC_NAME_TO_SMILES: Array<{
  keys: string[];
  smiles: string;
  title: string;
  geometry: string;
}> = [
  { keys: ["methanol", "ch3oh"], smiles: "CO", title: "Méthanol (CH₃OH)", geometry: "Alcool · Tétraédrique (C) / Coudée (O)" },
  { keys: ["ethanal", "acetaldehyde", "ch3cho"], smiles: "CC=O", title: "Éthanal (CH₃CHO)", geometry: "Aldéhyde · Plane trigonale (C=O)" },
  { keys: ["propanal", "c2h5cho", "ch3ch2cho"], smiles: "CCC=O", title: "Propanal (CH₃CH₂CHO)", geometry: "Aldéhyde · C=O terminal" },
  { keys: ["acetone", "propanone", "ch3coch3"], smiles: "CC(=O)C", title: "Propanone / Acétone (CH₃COCH₃)", geometry: "Cétone · Carbonyle central (120°)" },
  { keys: ["methanoique", "formique", "hcooh"], smiles: "C(=O)O", title: "Acide méthanoïque (HCOOH)", geometry: "Acide carboxylique · –COOH" },
  { keys: ["propanoique", "c2h5cooh", "ch3ch2cooh"], smiles: "CCC(=O)O", title: "Acide propanoïque (CH₃CH₂COOH)", geometry: "Acide carboxylique · –COOH" },
  { keys: ["butanoique", "c3h7cooh", "ch3ch2ch2cooh"], smiles: "CCCC(=O)O", title: "Acide butanoïque", geometry: "Acide carboxylique · –COOH" },
  { keys: ["ethanoatedemethyle", "acetatedemethyle", "ch3cooch3"], smiles: "CC(=O)OC", title: "Éthanoate de méthyle (CH₃COOCH₃)", geometry: "Ester · –COO–" },
  { keys: ["ethanoatedeethyle", "acetatedeethyle", "ch3cooc2h5"], smiles: "CC(=O)OCC", title: "Éthanoate d'éthyle", geometry: "Ester · –COO–" },
  { keys: ["methylamine", "methanamine", "ch3nh2"], smiles: "CN", title: "Méthylamine (CH₃NH₂)", geometry: "Amine · 1 doublet non-liant sur N" },
  { keys: ["ethylamine", "ethanamine", "c2h5nh2", "ch3ch2nh2"], smiles: "CCN", title: "Éthylamine (CH₃CH₂NH₂)", geometry: "Amine primaire" },
  { keys: ["ethanamide", "acetamide", "ch3conh2"], smiles: "CC(=O)N", title: "Éthanamide (CH₃CONH₂)", geometry: "Amide · Mésomérie N–C=O" },
  { keys: ["glycine", "nh2ch2cooh"], smiles: "NCC(=O)O", title: "Glycine (NH₂–CH₂–COOH)", geometry: "Acide α-aminé" },
  { keys: ["ethane", "c2h6"], smiles: "CC", title: "Éthane (C₂H₆)", geometry: "Alcane · Tétraédrique (109,5°)" },
  { keys: ["propane", "c3h8"], smiles: "CCC", title: "Propane (C₃H₈)", geometry: "Alcane saturé" },
  { keys: ["propene", "c3h6"], smiles: "C=CC", title: "Propène (CH₂=CH–CH₃)", geometry: "Alcène · C=C plan (120°)" },
  { keys: ["propyne", "c3h4"], smiles: "C#CC", title: "Propyne (HC≡C–CH₃)", geometry: "Alcyne · Linéaire sur C≡C" },
  { keys: ["butane", "c4h10"], smiles: "CCCC", title: "Butane (C₄H₁₀)", geometry: "Alcane linéaire" },
  { keys: ["isobutane", "methylpropane"], smiles: "CC(C)C", title: "2-Méthylpropane (isobutane)", geometry: "Alcane ramifié" },
  { keys: ["butan1ol", "butanol"], smiles: "CCCCO", title: "Butan-1-ol", geometry: "Alcool primaire" },
  { keys: ["butan2ol"], smiles: "CCC(O)C", title: "Butan-2-ol", geometry: "Alcool secondaire (carbone asymétrique C*)" },
  { keys: ["propan1ol", "propanol"], smiles: "CCCO", title: "Propan-1-ol", geometry: "Alcool primaire" },
  { keys: ["propan2ol", "isopropanol"], smiles: "CC(O)C", title: "Propan-2-ol", geometry: "Alcool secondaire" },
  { keys: ["diethylether", "ethoxyethane"], smiles: "CCOCC", title: "Éthoxyéthane (diéthyléther)", geometry: "Éther-oxyde · R–O–R'" },
  { keys: ["benzene", "c6h6"], smiles: "C1=CC=CC=C1", title: "Benzène (C₆H₆)", geometry: "Cycle aromatique plan (120°)" },
  { keys: ["cyclohexane", "c6h12"], smiles: "C1CCCCC1", title: "Cyclohexane (C₆H₁₂)", geometry: "Cycloalcane" },
  { keys: ["chloromethane", "ch3cl"], smiles: "CCl", title: "Chlorométhane (CH₃Cl)", geometry: "Halogénoalcane · 3 doublets sur Cl" },
  { keys: ["tetrachloromethane", "ccl4"], smiles: "ClC(Cl)(Cl)Cl", title: "Tétrachlorométhane (CCl₄)", geometry: "Tétraédrique" },
];

const VALENCE_TARGET: Record<string, { valence: number; electrons: number }> = {
  C: { valence: 4, electrons: 4 },
  N: { valence: 3, electrons: 5 },
  O: { valence: 2, electrons: 6 },
  S: { valence: 2, electrons: 6 },
  P: { valence: 3, electrons: 5 },
  B: { valence: 3, electrons: 3 },
  F: { valence: 1, electrons: 7 },
  Cl: { valence: 1, electrons: 7 },
  Br: { valence: 1, electrons: 7 },
  I: { valence: 1, electrons: 7 },
  H: { valence: 1, electrons: 1 },
};

interface ParsedAtomNode {
  idx: number;
  symbol: string;
  chargeNum: number;
  explicitH?: number;
}

interface ParsedEdge {
  a: number;
  b: number;
  order: 1 | 2 | 3;
}

/**
 * Normalizes simple condensed organic formulas like CH3-CH2-COOH or CH2=CH-CH3 into SMILES
 */
function condensedToSmiles(raw: string): string {
  const s = raw.trim().replace(/\s+/g, "");
  // Already looks like SMILES (no CH3/CH2 groups, just heavy atoms + bonds/parens/rings)
  if (!/C[H0-9]|[H₂₃]|COOH|CHO|COCH|NH2|OH\b/i.test(s)) {
    return s;
  }
  let out = s
    .replace(/[₂]/g, "2")
    .replace(/[₃]/g, "3")
    .replace(/[₄]/g, "4")
    .replace(/–/g, "-");
  // Common terminal/functional group replacements
  out = out
    .replace(/-?COOH\b/g, "C(=O)O")
    .replace(/-?CHO\b/g, "C=O")
    .replace(/-?CONH2\b/g, "C(=O)N")
    .replace(/-?COO-/g, "C(=O)O")
    .replace(/-?CO-/g, "C(=O)")
    .replace(/-?NH2\b/g, "N")
    .replace(/-?NH-/g, "N")
    .replace(/-?OH\b/g, "O")
    .replace(/CH3/g, "C")
    .replace(/CH2/g, "C")
    .replace(/CH/g, "C")
    .replace(/-/g, "");
  return out;
}

function parseSmilesToLewisSpec(
  smilesInput: string,
  meta?: { title?: string; formula?: string; geometry?: string; caption?: string }
): LewisSpec | null {
  const smiles = condensedToSmiles(smilesInput);
  if (!smiles || smiles.length > 80) return null;

  const nodes: ParsedAtomNode[] = [];
  const edges: ParsedEdge[] = [];
  const branchStack: number[] = [];
  const ringOpens = new Map<string, { atomIdx: number; order: 1 | 2 | 3 }>();

  let currentAtom: number | null = null;
  let pendingOrder: 1 | 2 | 3 = 1;
  let i = 0;

  while (i < smiles.length) {
    const ch = smiles[i];
    if (ch === "(") {
      if (currentAtom !== null) branchStack.push(currentAtom);
      i += 1;
      continue;
    }
    if (ch === ")") {
      currentAtom = branchStack.pop() ?? currentAtom;
      pendingOrder = 1;
      i += 1;
      continue;
    }
    if (ch === "-") {
      pendingOrder = 1;
      i += 1;
      continue;
    }
    if (ch === "=") {
      pendingOrder = 2;
      i += 1;
      continue;
    }
    if (ch === "#") {
      pendingOrder = 3;
      i += 1;
      continue;
    }
    if (ch === "." || ch === "/" || ch === "\\") {
      if (ch === ".") currentAtom = null;
      pendingOrder = 1;
      i += 1;
      continue;
    }
    if (/[0-9]/.test(ch)) {
      if (currentAtom !== null) {
        const prev = ringOpens.get(ch);
        if (prev) {
          edges.push({
            a: prev.atomIdx,
            b: currentAtom,
            order: pendingOrder !== 1 ? pendingOrder : prev.order,
          });
          ringOpens.delete(ch);
        } else {
          ringOpens.set(ch, { atomIdx: currentAtom, order: pendingOrder });
        }
        pendingOrder = 1;
      }
      i += 1;
      continue;
    }

    let symbol = "";
    let chargeNum = 0;
    let explicitH: number | undefined;

    if (ch === "[") {
      const close = smiles.indexOf("]", i + 1);
      if (close === -1) return null;
      const inside = smiles.slice(i + 1, close);
      const m = inside.match(/^([A-Z][a-z]?)(?:H(\d*))?([+-]\d*|[+-]+)?$/);
      if (!m) return null;
      symbol = m[1];
      if (inside.includes("H")) {
        explicitH = m[2] ? Number(m[2]) : 1;
      }
      const chStr = m[3] || "";
      if (chStr.startsWith("+")) {
        chargeNum = chStr.length > 1 && /\d/.test(chStr.slice(1)) ? Number(chStr.slice(1)) : chStr.length;
      } else if (chStr.startsWith("-")) {
        chargeNum = -(chStr.length > 1 && /\d/.test(chStr.slice(1)) ? Number(chStr.slice(1)) : chStr.length);
      }
      i = close + 1;
    } else if (smiles.slice(i, i + 2) === "Cl" || smiles.slice(i, i + 2) === "Br") {
      symbol = smiles.slice(i, i + 2);
      i += 2;
    } else if (/[cnopsb]/.test(ch)) {
      // Aromatic lowercase
      symbol = ch.toUpperCase();
      i += 1;
    } else if (/[CNOPSFIBH]/.test(ch)) {
      symbol = ch;
      i += 1;
    } else {
      return null;
    }

    const newIdx = nodes.length;
    nodes.push({ idx: newIdx, symbol, chargeNum, explicitH });
    if (currentAtom !== null) {
      edges.push({ a: currentAtom, b: newIdx, order: pendingOrder });
    }
    currentAtom = newIdx;
    pendingOrder = 1;
  }

  if (nodes.length === 0) return null;

  // Build adjacency for layout & implicit H / lone pairs calculation
  const adj = new Map<number, Array<{ to: number; order: 1 | 2 | 3 }>>();
  for (const n of nodes) adj.set(n.idx, []);
  for (const e of edges) {
    adj.get(e.a)?.push({ to: e.b, order: e.order });
    adj.get(e.b)?.push({ to: e.a, order: e.order });
  }

  // BFS coordinate layout for heavy atoms (clean 2D zig-zag + branching + rings)
  const coords = new Map<number, { x: number; y: number }>();
  const bondLen = 78;

  // Detect simple cycle (like benzene / cyclohexane)
  const isCyclic = edges.length >= nodes.length && nodes.length >= 3;
  if (isCyclic && nodes.length <= 8) {
    const ringCount = Math.min(nodes.length, 6);
    const radius = 78;
    for (let k = 0; k < ringCount; k++) {
      const ang = -Math.PI / 2 + (k * 2 * Math.PI) / ringCount;
      coords.set(k, { x: Math.cos(ang) * radius, y: Math.sin(ang) * radius });
    }
    // Any remaining substituents attach radially
    for (let k = ringCount; k < nodes.length; k++) {
      const neighbors = adj.get(k) ?? [];
      const parent = neighbors.find((nb) => coords.has(nb.to));
      if (parent) {
        const pc = coords.get(parent.to)!;
        const norm = Math.hypot(pc.x, pc.y) || 1;
        coords.set(k, {
          x: pc.x + (pc.x / norm) * bondLen,
          y: pc.y + (pc.y / norm) * bondLen,
        });
      }
    }
  } else {
    coords.set(0, { x: 0, y: 0 });
    const placed = new Set<number>([0]);
    const dirAngles = new Map<number, number>();
    const queue: number[] = [0];

    while (queue.length > 0) {
      const u = queue.shift()!;
      const uc = coords.get(u)!;
      const neighbors = (adj.get(u) ?? []).filter((nb) => !placed.has(nb.to));
      const parent = (adj.get(u) ?? []).find((nb) => placed.has(nb.to));
      const inAngle = parent
        ? Math.atan2(uc.y - coords.get(parent.to)!.y, uc.x - coords.get(parent.to)!.x)
        : 0;

      neighbors.forEach((nb, nIdx) => {
        let angle = 0;
        if (u === 0 && nIdx === 0) {
          angle = nb.order === 3 ? 0 : -Math.PI / 10;
        } else if (nb.order === 3 || (adj.get(u)?.some((x) => x.order === 3) && neighbors.length === 1)) {
          angle = inAngle;
        } else if (neighbors.length === 1) {
          // Zig-zag backbone
          const prevFlip = dirAngles.get(u) ?? 1;
          const sign = prevFlip >= 0 ? -1 : 1;
          angle = (sign * Math.PI) / 9;
          dirAngles.set(nb.to, sign);
        } else {
          // Branch fan-out
          const spread = nIdx === 0 ? 0 : nIdx % 2 === 1 ? -Math.PI / 2.2 : Math.PI / 2.2;
          angle = spread;
          if (Math.abs(spread) < 0.2) angle = inAngle * 0.4;
        }
        coords.set(nb.to, {
          x: uc.x + Math.cos(angle) * bondLen,
          y: uc.y + Math.sin(angle) * bondLen,
        });
        placed.add(nb.to);
        queue.push(nb.to);
      });
    }
  }

  // Compute implicit H atoms and attach explicit H + exact lone pairs
  const allAtoms: Array<{
    id: string;
    symbol: string;
    x: number;
    y: number;
    lonePairs: number;
    lpAngles: number[];
    charge?: string;
  }> = [];
  const allBonds: LewisBond[] = edges.map((e) => ({
    from: `a${e.a}`,
    to: `a${e.b}`,
    order: e.order,
  }));

  // First push heavy atoms
  for (const n of nodes) {
    const pos = coords.get(n.idx) ?? { x: n.idx * 75, y: 0 };
    const heavyOrderSum = (adj.get(n.idx) ?? []).reduce((s, e) => s + e.order, 0);
    const valInfo = VALENCE_TARGET[n.symbol] ?? { valence: 4, electrons: 4 };
    const adjustedValence = Math.max(0, valInfo.valence + (n.symbol === "N" || n.symbol === "O" ? n.chargeNum : -Math.abs(n.chargeNum)));
    const implicitH =
      n.explicitH !== undefined
        ? n.explicitH
        : n.symbol === "H"
          ? 0
          : Math.max(0, adjustedValence - heavyOrderSum);

    const totalBonds = heavyOrderSum + implicitH;
    const freeElectrons = valInfo.electrons - n.chargeNum - totalBonds;
    const lonePairs = Math.max(0, Math.floor(freeElectrons / 2));

    // Existing bond angles from heavy neighbors
    const usedAngles: number[] = (adj.get(n.idx) ?? []).map((nb) => {
      const nc = coords.get(nb.to)!;
      return Math.atan2(nc.y - pos.y, nc.x - pos.x);
    });

    // Place H atoms at angles maximally distant from existing bonds
    const hDist = 54;
    const candidateAngles = [
      -Math.PI / 2,
      Math.PI / 2,
      0,
      Math.PI,
      -Math.PI / 4,
      (3 * Math.PI) / 4,
      (-3 * Math.PI) / 4,
      Math.PI / 4,
    ];

    const pickBestAngle = (): number => {
      let bestA = -Math.PI / 2;
      let bestMinDist = -1;
      for (const cand of candidateAngles) {
        let minD = Math.PI * 2;
        for (const ua of usedAngles) {
          let diff = Math.abs(cand - ua);
          if (diff > Math.PI) diff = 2 * Math.PI - diff;
          if (diff < minD) minD = diff;
        }
        if (minD > bestMinDist) {
          bestMinDist = minD;
          bestA = cand;
        }
      }
      usedAngles.push(bestA);
      return bestA;
    };

    for (let hIdx = 0; hIdx < implicitH; hIdx++) {
      const ang = pickBestAngle();
      const hid = `a${n.idx}_h${hIdx}`;
      allAtoms.push({
        id: hid,
        symbol: "H",
        x: pos.x + Math.cos(ang) * hDist,
        y: pos.y + Math.sin(ang) * hDist,
        lonePairs: 0,
        lpAngles: [],
      });
      allBonds.push({ from: `a${n.idx}`, to: hid, order: 1 });
    }

    const lpAngles: number[] = [];
    for (let lpIdx = 0; lpIdx < lonePairs; lpIdx++) {
      lpAngles.push(pickBestAngle());
    }

    const chargeLabel =
      n.chargeNum > 0
        ? n.chargeNum === 1
          ? "+"
          : `${n.chargeNum}+`
        : n.chargeNum < 0
          ? n.chargeNum === -1
            ? "-"
            : `${Math.abs(n.chargeNum)}-`
          : undefined;

    allAtoms.push({
      id: `a${n.idx}`,
      symbol: n.symbol,
      x: pos.x,
      y: pos.y,
      lonePairs,
      lpAngles,
      charge: chargeLabel,
    });
  }

  // Fit cleanly into SVG 520x250 canvas with comfortable margin
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const a of allAtoms) {
    if (a.x < minX) minX = a.x;
    if (a.x > maxX) maxX = a.x;
    if (a.y < minY) minY = a.y;
    if (a.y > maxY) maxY = a.y;
  }
  const spanX = Math.max(80, maxX - minX);
  const spanY = Math.max(60, maxY - minY);
  const availW = 420;
  const availH = 185;
  const scale = Math.min(1.05, availW / spanX, availH / spanY);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  const fittedAtoms: LewisAtom[] = allAtoms.map((a) => ({
    id: a.id,
    symbol: a.symbol,
    x: 260 + (a.x - cx) * scale,
    y: 125 + (a.y - cy) * scale,
    lonePairs: a.lonePairs,
    lpAngles: a.lpAngles,
    charge: a.charge,
  }));

  return {
    title: meta?.title || meta?.formula || `Molécule (${smiles})`,
    formula: meta?.formula || smiles,
    geometry: meta?.geometry || "Schéma de Lewis automatique (doublets liants & non-liants)",
    caption:
      meta?.caption ||
      "Les hydrogènes de valence et les doublets non-liants (O : 2, N : 1, halogènes : 3) sont placés automatiquement selon la règle de l'octet/duet.",
    atoms: fittedAtoms,
    bonds: allBonds,
  };
}

function resolvePresetKey(raw: string): string | null {
  const norm = raw
    .toLowerCase()
    .replace(/[₂₃₄₅₆⁺⁻]/g, (ch) => {
      const m: Record<string, string> = {
        "₂": "2",
        "₃": "3",
        "₄": "4",
        "₅": "5",
        "₆": "6",
        "⁺": "+",
        "⁻": "-",
      };
      return m[ch] || ch;
    })
    .replace(/[^a-z0-9]/g, "");
  if (LEWIS_PRESETS[norm]) return norm;
  if (norm.includes("diazote") || norm === "azote" || norm === "nn") return "n2";
  if (norm.includes("dioxygene") || norm === "oxygene" || norm === "oo") return "o2";
  if (norm === "eau" || norm === "water" || norm === "h2o") return "h2o";
  if (norm === "co2" || norm.includes("dioxyde") && norm.includes("carbone")) return "co2";
  if (norm.includes("ammoniac") && !norm.includes("ammonium")) return "nh3";
  if (norm.includes("ammonium")) return "nh4";
  if (norm === "methane" || norm === "ch4") return "ch4";
  if (norm.includes("ethene") || norm.includes("ethylene") || norm === "c2h4") return "c2h4";
  if (norm.includes("ethyne") || norm.includes("acetylene") || norm === "c2h2") return "c2h2";
  if (norm.includes("ethanoique") || norm.includes("acetique") || norm === "ch3cooh") return "ch3cooh";
  if (norm === "ethanol" || norm === "c2h5oh" || norm === "ch3ch2oh") return "c2h5oh";
  if (norm.includes("methanal") || norm.includes("formaldehyde") || norm === "ch2o") return "ch2o";
  if (norm.includes("oxonium") || norm.includes("h3o")) return "h3o";
  if (norm.includes("hydroxyde") || norm === "ho") return "oh";
  if (norm.includes("carbonate") || norm.includes("co3")) return "co3";
  if (norm.includes("nitrate") || norm.includes("no3")) return "no3";
  if (norm === "hcl" || norm.includes("chlorurehydrogene")) return "hcl";
  if (norm === "so2" || norm.includes("dioxydesoufre")) return "so2";
  if (norm === "hcn" || norm.includes("cyanhydrique")) return "hcn";
  if (norm === "h2" || norm === "dihydrogene") return "h2";
  return null;
}

function parseLewisSpec(raw: string): LewisSpec | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let obj: (Partial<LewisSpec> & { smiles?: string; molecule?: string }) | null = null;
  if (trimmed.startsWith("{")) {
    try {
      obj = JSON.parse(trimmed.replace(/,\s*([}\]])/g, "$1")) as Partial<LewisSpec> & {
        smiles?: string;
        molecule?: string;
      };
      if (Array.isArray(obj.atoms) && obj.atoms.length > 0) {
        return {
          title: obj.title,
          formula: obj.formula,
          geometry: obj.geometry,
          caption: obj.caption,
          atoms: obj.atoms,
          bonds: Array.isArray(obj.bonds) ? obj.bonds : [],
        };
      }
    } catch {
      obj = null;
    }
  }

  const query = obj?.formula || obj?.molecule || obj?.title || trimmed;
  const presetKey = resolvePresetKey(query);
  if (presetKey) {
    return obj
      ? {
          ...LEWIS_PRESETS[presetKey],
          ...obj,
          atoms: LEWIS_PRESETS[presetKey].atoms,
          bonds: LEWIS_PRESETS[presetKey].bonds,
        }
      : LEWIS_PRESETS[presetKey];
  }

  // Try matching known organic French/IUPAC compound names
  const normQuery = query
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
  for (const entry of ORGANIC_NAME_TO_SMILES) {
    if (entry.keys.some((k) => normQuery.includes(k))) {
      const generated = parseSmilesToLewisSpec(entry.smiles, {
        title: obj?.title || entry.title,
        geometry: obj?.geometry || entry.geometry,
        caption: obj?.caption,
      });
      if (generated) return generated;
    }
  }

  // Try automatic SMILES / condensed formula parser
  const smilesSource = obj?.smiles || query;
  return parseSmilesToLewisSpec(smilesSource, {
    title: obj?.title,
    formula: obj?.formula,
    geometry: obj?.geometry,
    caption: obj?.caption,
  });
}

export const LewisStructureCard = React.memo(function LewisStructureCard({
  code,
}: {
  code: string;
}) {
  const spec = useMemo(() => parseLewisSpec(code), [code]);
  const [lonePairStyle, setLonePairStyle] = useState<"bar" | "dots">("bar");

  if (!spec) {
    return (
      <pre className="my-3 overflow-x-auto rounded-2xl border border-white/10 bg-[#0d0d10] p-3.5 text-xs text-white/80">
        <code>{code}</code>
      </pre>
    );
  }

  const atomById = new Map(spec.atoms.map((a) => [a.id, a]));
  const isDense = spec.atoms.length > 10;
  const atomRadius = isDense ? 14 : 17;

  const renderLonePairAtAngle = (
    ax: number,
    ay: number,
    angle: number,
    color: string,
    key: string
  ) => {
    const dist = atomRadius + 5;
    const half = isDense ? 7.5 : 9;
    const cx = ax + Math.cos(angle) * dist;
    const cy = ay + Math.sin(angle) * dist;
    // Perpendicular vector tangent to atom circle
    const tx = -Math.sin(angle);
    const ty = Math.cos(angle);

    if (lonePairStyle === "dots") {
      const dotSep = isDense ? 4.2 : 5;
      return (
        <g key={key}>
          <circle cx={cx - tx * dotSep} cy={cy - ty * dotSep} r={isDense ? 2.5 : 3} fill={color} />
          <circle cx={cx + tx * dotSep} cy={cy + ty * dotSep} r={isDense ? 2.5 : 3} fill={color} />
        </g>
      );
    }
    return (
      <line
        key={key}
        x1={cx - tx * half}
        y1={cy - ty * half}
        x2={cx + tx * half}
        y2={cy + ty * half}
        stroke={color}
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    );
  };

  const sideToAngle = (side: "top" | "right" | "bottom" | "left") => {
    if (side === "top") return -Math.PI / 2;
    if (side === "bottom") return Math.PI / 2;
    if (side === "left") return Math.PI;
    return 0;
  };

  return (
    <div className="my-3 overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0c0d10] p-4 shadow-[0_12px_32px_-14px_rgba(0,0,0,0.9)]">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-2">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-[11px] font-medium text-sky-300">
            Structure de Lewis
          </span>
          {spec.title && (
            <>
              <span aria-hidden="true" className="text-white/30">
                ·
              </span>
              <span className="font-semibold text-white">{spec.title}</span>
            </>
          )}
          {spec.geometry && (
            <span className="text-[11px] text-white/50">{spec.geometry}</span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setLonePairStyle("bar")}
            className={`cursor-pointer rounded-md border px-2 py-0.5 text-[10.5px] font-medium transition-colors ${
              lonePairStyle === "bar"
                ? "border-sky-400/50 bg-sky-400/15 text-sky-200"
                : "border-white/10 bg-white/[0.03] text-white/60 hover:text-white"
            }`}
          >
            Tirets
          </button>
          <button
            type="button"
            onClick={() => setLonePairStyle("dots")}
            className={`cursor-pointer rounded-md border px-2 py-0.5 text-[10.5px] font-medium transition-colors ${
              lonePairStyle === "dots"
                ? "border-sky-400/50 bg-sky-400/15 text-sky-200"
                : "border-white/10 bg-white/[0.03] text-white/60 hover:text-white"
            }`}
          >
            Points
          </button>
        </div>
      </div>

      <svg
        width="520"
        height="250"
        viewBox="0 0 520 250"
        className="h-auto w-full rounded-xl border border-white/[0.06] bg-[#08090c]"
        role="img"
        aria-label={spec.title || "Structure de Lewis"}
      >
        {/* Bonds */}
        {spec.bonds.map((b, idx) => {
          const a = atomById.get(b.from);
          const c = atomById.get(b.to);
          if (!a || !c) return null;
          const dx = c.x - a.x;
          const dy = c.y - a.y;
          const len = Math.hypot(dx, dy) || 1;
          const ux = dx / len;
          const uy = dy / len;
          const nx = -uy;
          const ny = ux;
          const trim = Math.min(atomRadius + 4, len * 0.35);
          const x1 = a.x + ux * trim;
          const y1 = a.y + uy * trim;
          const x2 = c.x - ux * trim;
          const y2 = c.y - uy * trim;
          const order = b.order ?? 1;
          const offsets =
            order === 3 ? [-5.5, 0, 5.5] : order === 2 ? [-3.8, 3.8] : [0];

          return (
            <g key={`bond-${idx}`}>
              {offsets.map((off, oi) => (
                <line
                  key={oi}
                  x1={x1 + nx * off}
                  y1={y1 + ny * off}
                  x2={x2 + nx * off}
                  y2={y2 + ny * off}
                  stroke={
                    order === 3
                      ? "#fbbf24"
                      : order === 2
                        ? "#38bdf8"
                        : "#e4e4e7"
                  }
                  strokeWidth="2.3"
                  strokeLinecap="round"
                />
              ))}
            </g>
          );
        })}

        {/* Atoms & lone pairs */}
        {spec.atoms.map((a) => {
          const fill = a.color || ATOM_COLORS[a.symbol] || "#f4f4f5";
          const angles: number[] =
            a.lpAngles && a.lpAngles.length > 0
              ? a.lpAngles
              : (
                  a.lpSides ??
                  (["top", "bottom", "left", "right"] as const).slice(
                    0,
                    a.lonePairs ?? 0
                  )
                ).map(sideToAngle);
          return (
            <g key={a.id}>
              {angles.map((ang, si) =>
                renderLonePairAtAngle(a.x, a.y, ang, "#34d399", `${a.id}-lp-${si}`)
              )}
              <circle
                cx={a.x}
                cy={a.y}
                r={atomRadius}
                fill="#111319"
                stroke={fill}
                strokeWidth="1.2"
                strokeOpacity="0.4"
              />
              <text
                x={a.x}
                y={a.y + (isDense ? 5 : 6)}
                textAnchor="middle"
                fill={fill}
                fontSize={isDense ? "14" : "17"}
                fontWeight="700"
                fontFamily="ui-sans-serif, system-ui, sans-serif"
              >
                {a.symbol}
              </text>
              {a.charge && (
                <text
                  x={a.x + atomRadius}
                  y={a.y - (atomRadius - 7)}
                  fill="#fb7185"
                  fontSize="11.5"
                  fontWeight="700"
                  fontFamily="ui-monospace, monospace"
                >
                  {a.charge}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[10.5px] text-white/55">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-3.5 bg-zinc-200" /> Liaison simple
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-3.5 bg-sky-400" /> Double
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-3.5 bg-amber-400" /> Triple
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-3.5 bg-emerald-400" /> Doublet non-liant
        </span>
      </div>
      {spec.caption && (
        <p className="mt-1.5 text-[11.5px] leading-relaxed text-white/65">
          {spec.caption}
        </p>
      )}
    </div>
  );
});
