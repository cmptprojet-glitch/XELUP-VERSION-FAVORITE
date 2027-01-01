"use client";

import * as mathjs from "mathjs";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Atom,
  Binary,
  Check,
  Compass,
  Eraser,
  FunctionSquare,
  GripHorizontal,
  Sigma,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import { MathfieldElement } from "mathlive";
import "mathlive/fonts.css";
import "mathlive/static.css";
import {
  renderSafeKatexHtml,
} from "../../lib/scienceLibraries";

interface MathFormulaModalProps {
  open: boolean;
  initialLatex?: string;
  initialDisplayMode?: boolean;
  editingLabel?: string | null;
  insertButtonLabel?: string;
  accentHex?: string;
  onClose: () => void;
  onInsert: (latex: string, displayMode: boolean) => void;
}

type DomainCategory =
  | "Algèbre"
  | "Analyse"
  | "Géométrie"
  | "Logique"
  | "Chimie";

interface SnippetItem {
  label: string;
  latex: string;
  hint?: string;
}

interface SnippetGroup {
  groupTitle: string;
  items: SnippetItem[];
}

interface CategoryConfig {
  id: DomainCategory;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  groups: SnippetGroup[];
}

const DOMAIN_CONFIGS: CategoryConfig[] = [
  {
    id: "Algèbre",
    subtitle: "Fractions, racines, indices, puissances, matrices",
    icon: Sigma,
    groups: [
      {
        groupTitle: "Opérations, indices & puissances",
        items: [
          { label: "a / b", latex: "\\frac{#0}{#?}", hint: "Fraction" },
          { label: "√x", latex: "\\sqrt{#0}", hint: "Racine carrée" },
          { label: "ⁿ√x", latex: "\\sqrt[n]{#0}", hint: "Racine n-ième" },
          { label: "xⁿ", latex: "^{#0}", hint: "Exposant" },
          { label: "x²", latex: "^{2}", hint: "Au carré" },
          { label: "uₙ", latex: "_{#0}", hint: "Indice" },
          { label: "|x|", latex: "\\left|#0\\right|", hint: "Valeur absolue" },
          { label: "n!", latex: "n!", hint: "Factorielle" },
          { label: "±", latex: "\\pm", hint: "Plus ou moins" },
        ],
      },
      {
        groupTitle: "Équations, matrices & combinatoire",
        items: [
          { label: "Δ", latex: "\\Delta = b^{2} - 4ac", hint: "Discriminant" },
          {
            label: "x₁,₂",
            latex: "\\frac{-b \\pm \\sqrt{\\Delta}}{2a}",
            hint: "Racines du trinôme",
          },
          {
            label: "Matrice 2×2",
            latex: "\\begin{pmatrix} #0 & #? \\\\ #? & #? \\end{pmatrix}",
            hint: "Matrice 2×2",
          },
          {
            label: "Matrice 3×3",
            latex:
              "\\begin{pmatrix} a & b & c \\\\ d & e & f \\\\ g & h & i \\end{pmatrix}",
            hint: "Matrice 3×3",
          },
          {
            label: "Système",
            latex: "\\begin{cases} #0 \\\\ #? \\end{cases}",
            hint: "Système d'équations",
          },
          { label: "(n k)", latex: "\\binom{n}{k}", hint: "Coefficient binomial" },
          { label: "det(A)", latex: "\\det(A)", hint: "Déterminant" },
          { label: "≡ [n]", latex: "\\equiv #0 \\pmod{#?}", hint: "Congruence" },
        ],
      },
    ],
  },
  {
    id: "Analyse",
    subtitle: "Sommes, intégrales, limites, dérivées, exponentielle",
    icon: TrendingUp,
    groups: [
      {
        groupTitle: "Sommes, intégrales & limites",
        items: [
          { label: "∑", latex: "\\sum_{k=0}^{n} #0", hint: "Somme" },
          { label: "∏", latex: "\\prod_{k=1}^{n} #0", hint: "Produit" },
          {
            label: "∫ₐᵇ",
            latex: "\\int_{a}^{b} #0 \\,\\mathrm{d}x",
            hint: "Intégrale définie",
          },
          { label: "∫", latex: "\\int #0 \\,\\mathrm{d}x", hint: "Primitive" },
          {
            label: "[F]ₐᵇ",
            latex: "\\left[ #0 \\right]_{a}^{b}",
            hint: "Variation entre bornes",
          },
          {
            label: "lim",
            latex: "\\lim_{x \\to +\\infty} #0",
            hint: "Limite",
          },
          { label: "+∞", latex: "+\\infty", hint: "Plus l'infini" },
          { label: "-∞", latex: "-\\infty", hint: "Moins l'infini" },
        ],
      },
      {
        groupTitle: "Dérivation & fonctions usuelles",
        items: [
          { label: "f′(x)", latex: "f'(#0)", hint: "Dérivée" },
          { label: "f″(x)", latex: "f''(#0)", hint: "Dérivée seconde" },
          {
            label: "df/dx",
            latex: "\\frac{\\mathrm{d}#0}{\\mathrm{d}x}",
            hint: "Notation différentielle",
          },
          {
            label: "∂f/∂x",
            latex: "\\frac{\\partial #0}{\\partial x}",
            hint: "Dérivée partielle",
          },
          { label: "eˣ", latex: "e^{#0}", hint: "Exponentielle" },
          { label: "ln(x)", latex: "\\ln(#0)", hint: "Logarithme népérien" },
          { label: "→", latex: "\\to", hint: "Tend vers" },
        ],
      },
    ],
  },
  {
    id: "Géométrie",
    subtitle: "Vecteurs, normes, angles, repères, trigonométrie",
    icon: Compass,
    groups: [
      {
        groupTitle: "Vecteurs & orthogonalité",
        items: [
          { label: "AB⃗", latex: "\\overrightarrow{AB}", hint: "Vecteur AB" },
          { label: "u⃗", latex: "\\vec{#0}", hint: "Vecteur" },
          { label: "‖u‖", latex: "\\left\\|#0\\right\\|", hint: "Norme" },
          {
            label: "u · v",
            latex: "\\vec{u} \\cdot \\vec{v}",
            hint: "Produit scalaire",
          },
          {
            label: "u ∧ v",
            latex: "\\vec{u} \\wedge \\vec{v}",
            hint: "Produit vectoriel",
          },
          { label: "⊥", latex: "\\perp", hint: "Perpendiculaire / orthogonal" },
          { label: "∥", latex: "\\parallel", hint: "Parallèle" },
          {
            label: "(O;i⃗,j⃗)",
            latex: "(O;\\vec{\\imath},\\vec{\\jmath})",
            hint: "Repère du plan",
          },
        ],
      },
      {
        groupTitle: "Angles & trigonométrie",
        items: [
          { label: "∠ABC", latex: "\\widehat{ABC}", hint: "Angle géométrique" },
          { label: "π", latex: "\\pi", hint: "Pi" },
          { label: "θ", latex: "\\theta", hint: "Thêta" },
          { label: "α", latex: "\\alpha", hint: "Alpha" },
          { label: "β", latex: "\\beta", hint: "Bêta" },
          { label: "°", latex: "^{\\circ}", hint: "Degrés" },
          { label: "cos", latex: "\\cos(#0)", hint: "Cosinus" },
          { label: "sin", latex: "\\sin(#0)", hint: "Sinus" },
          { label: "tan", latex: "\\tan(#0)", hint: "Tangente" },
        ],
      },
    ],
  },
  {
    id: "Logique",
    subtitle: "Quantificateurs, ensembles, relations et connecteurs",
    icon: Binary,
    groups: [
      {
        groupTitle: "Quantificateurs & implications",
        items: [
          { label: "∀", latex: "\\forall", hint: "Pour tout" },
          { label: "∃", latex: "\\exists", hint: "Il existe au moins un" },
          { label: "∃!", latex: "\\exists!", hint: "Il existe un unique" },
          { label: "⇒", latex: "\\implies", hint: "Implique" },
          { label: "⇔", latex: "\\iff", hint: "Équivaut à" },
          { label: "∧", latex: "\\land", hint: "Et logique" },
          { label: "∨", latex: "\\lor", hint: "Ou logique" },
          { label: "¬", latex: "\\neg", hint: "Négation" },
        ],
      },
      {
        groupTitle: "Ensembles & comparaisons",
        items: [
          { label: "∈", latex: "\\in", hint: "Appartient à" },
          { label: "∉", latex: "\\notin", hint: "N'appartient pas à" },
          { label: "⊂", latex: "\\subset", hint: "Inclus dans" },
          { label: "∪", latex: "\\cup", hint: "Union" },
          { label: "∩", latex: "\\cap", hint: "Intersection" },
          { label: "∅", latex: "\\emptyset", hint: "Ensemble vide" },
          { label: "ℕ", latex: "\\mathbb{N}", hint: "Entiers naturels" },
          { label: "ℤ", latex: "\\mathbb{Z}", hint: "Entiers relatifs" },
          { label: "ℚ", latex: "\\mathbb{Q}", hint: "Rationnels" },
          { label: "ℝ", latex: "\\mathbb{R}", hint: "Réels" },
          { label: "ℂ", latex: "\\mathbb{C}", hint: "Complexes" },
          { label: "≤", latex: "\\leq", hint: "Inférieur ou égal" },
          { label: "≥", latex: "\\geq", hint: "Supérieur ou égal" },
          { label: "≠", latex: "\\neq", hint: "Différent de" },
          { label: "≈", latex: "\\approx", hint: "Environ égal" },
        ],
      },
    ],
  },
  {
    id: "Chimie",
    subtitle: "Indices (₂ dans H₂O), charges d'ions, états, réactions & pH",
    icon: Atom,
    groups: [
      {
        groupTitle: "Indices, exposants & charges d'ions (ex: H₂O, Fe³⁺)",
        items: [
          { label: "₂ (indice)", latex: "_{2}", hint: "Ex: H₂O" },
          { label: "₃ (indice)", latex: "_{3}", hint: "Ex: NH₃, H₃O⁺" },
          { label: "₄ (indice)", latex: "_{4}", hint: "Ex: SO₄²⁻, CH₄" },
          { label: "ₙ (indice)", latex: "_{#0}", hint: "Indice stœchiométrique libre" },
          { label: "⁺ (charge +)", latex: "^{+}", hint: "Ion positif +1" },
          { label: "⁻ (charge -)", latex: "^{-}", hint: "Ion négatif -1" },
          { label: "²⁺", latex: "^{2+}", hint: "Ion divalent 2+" },
          { label: "³⁺", latex: "^{3+}", hint: "Ion trivalent 3+" },
          { label: "²⁻", latex: "^{2-}", hint: "Ion divalent 2-" },
          { label: "ⁿ±", latex: "^{#0}", hint: "Exposant / charge libre" },
          {
            label: "ᴬ_Z X",
            latex: "_{#?}^{#0}\\text{#?}",
            hint: "Symbole isotopique A et Z",
          },
          { label: "e⁻", latex: "\\text{e}^{-}", hint: "Électron" },
        ],
      },
      {
        groupTitle: "États physiques, espèces courantes & notation chimique",
        items: [
          { label: "(s)", latex: "(\\text{s})", hint: "Solide" },
          { label: "(l)", latex: "(\\text{l})", hint: "Liquide" },
          { label: "(g)", latex: "(\\text{g})", hint: "Gaz" },
          { label: "(aq)", latex: "(\\text{aq})", hint: "Solution aqueuse" },
          { label: "H₂O", latex: "\\text{H}_{2}\\text{O}", hint: "Molécule d'eau" },
          { label: "H₃O⁺", latex: "\\text{H}_{3}\\text{O}^{+}", hint: "Ion oxonium" },
          { label: "HO⁻", latex: "\\text{HO}^{-}", hint: "Ion hydroxyde" },
          { label: "CO₂", latex: "\\text{CO}_{2}", hint: "Dioxyde de carbone" },
          { label: "O₂", latex: "\\text{O}_{2}", hint: "Dioxygène" },
          { label: "SO₄²⁻", latex: "\\text{SO}_{4}^{2-}", hint: "Ion sulfate" },
          { label: "\\ce{...}", latex: "\\ce{#0}", hint: "Bloc chimie mhchem" },
        ],
      },
      {
        groupTitle: "Réactions, équilibres & formules",
        items: [
          { label: "→", latex: "\\rightarrow", hint: "Réaction totale" },
          { label: "⇌", latex: "\\rightleftharpoons", hint: "Équilibre chimique" },
          { label: "→ (Δ)", latex: "\\xrightarrow{\\Delta}", hint: "Chauffage" },
          { label: "↑ (gaz)", latex: "\\uparrow", hint: "Dégagement gazeux" },
          { label: "↓ (préc.)", latex: "\\downarrow", hint: "Précipité" },
          { label: "[X]", latex: "[\\text{#0}]", hint: "Concentration molaire" },
          { label: "n = m/M", latex: "n = \\frac{m}{M}", hint: "Quantité de matière" },
          { label: "C = n/V", latex: "C = \\frac{n}{V}", hint: "Concentration molaire" },
          {
            label: "pH",
            latex: "\\text{pH} = -\\log[\\text{H}_{3}\\text{O}^{+}]",
            hint: "Définition du pH",
          },
          {
            label: "pH = pKa + log",
            latex:
              "\\text{pH} = \\text{p}K_{a} + \\log\\left(\\frac{[\\text{A}^{-}]}{[\\text{AH}]}\\right)",
            hint: "Relation d'Henderson-Hasselbalch",
          },
          { label: "ΔrH°", latex: "\\Delta_{r}H^{\\circ}", hint: "Enthalpie de réaction" },
          { label: "pV = nRT", latex: "pV = nRT", hint: "Loi des gaz parfaits" },
        ],
      },
    ],
  },
];

export function MathFormulaModal({
  open,
  initialLatex = "",
  initialDisplayMode = false,
  editingLabel = null,
  insertButtonLabel,
  accentHex = "#ff8a4c",
  onClose,
  onInsert,
}: MathFormulaModalProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const mfRef = useRef<MathfieldElement | null>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const latexRef = useRef(initialLatex);
  const dragStateRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);

  const [latex, setLatex] = useState(initialLatex);
  const [displayMode, setDisplayMode] = useState(initialDisplayMode);
  const [selectedCategory, setSelectedCategory] =
    useState<DomainCategory | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    if (typeof window === "undefined") return { x: 40, y: 110 };
    const width = Math.min(540, window.innerWidth - 32);
    return {
      x: Math.max(16, window.innerWidth - width - 32),
      y: 78,
    };
  });

  useEffect(() => {
    latexRef.current = latex;
  }, [latex]);

  useEffect(() => {
    try {
      MathfieldElement.fontsDirectory = null;
      MathfieldElement.soundsDirectory = null;
    } catch {
      // ignore if already configured
    }
  }, []);

  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    const clampPos = () => {
      const rect = bubbleRef.current?.getBoundingClientRect();
      const w = rect?.width ?? Math.min(540, window.innerWidth - 24);
      const h = rect?.height ?? 500;
      setPos((prev) => ({
        x: Math.max(12, Math.min(prev.x, Math.max(12, window.innerWidth - w - 12))),
        y: Math.max(12, Math.min(prev.y, Math.max(12, window.innerHeight - h - 12))),
      }));
    };
    const id = window.requestAnimationFrame(clampPos);
    window.addEventListener("resize", clampPos);
    return () => {
      window.cancelAnimationFrame(id);
      window.removeEventListener("resize", clampPos);
    };
  }, [open, selectedCategory]);

  useEffect(() => {
    if (!open) return;
    setLatex(initialLatex);
    latexRef.current = initialLatex;
    setDisplayMode(initialDisplayMode);
    setSelectedCategory(null);
  }, [open, initialLatex, initialDisplayMode]);

  // Mount MathLive field on the active category sub-page (preserving current latex across switches)
  useEffect(() => {
    if (!open || !selectedCategory || !hostRef.current) return;
    const host = hostRef.current;
    host.innerHTML = "";

    const mf = new MathfieldElement();
    mf.value = latexRef.current || "";
    mf.mathVirtualKeyboardPolicy = "manual";
    mf.style.width = "100%";
    mf.style.minHeight = "60px";
    mf.style.padding = "10px 14px";
    mf.style.fontSize = "1.18rem";
    mf.style.borderRadius = "14px";
    mf.style.border = "1px solid rgba(18, 20, 26, 0.16)";
    mf.style.background = "#ffffff";
    mf.style.color = "#12141a";
    mf.style.outline = "none";

    const handleInput = () => {
      setLatex(mf.value);
    };
    mf.addEventListener("input", handleInput);
    host.appendChild(mf);
    mfRef.current = mf;

    window.setTimeout(() => {
      mf.focus();
    }, 30);

    return () => {
      mf.removeEventListener("input", handleInput);
      mfRef.current = null;
      host.innerHTML = "";
    };
  }, [open, selectedCategory]);

  useEffect(() => {
    if (!isDragging) return;
    const handleMove = (e: PointerEvent) => {
      const drag = dragStateRef.current;
      if (!drag) return;
      const rect = bubbleRef.current?.getBoundingClientRect();
      const w = rect?.width ?? 520;
      const h = rect?.height ?? 500;
      const nextX = drag.originX + (e.clientX - drag.startX);
      const nextY = drag.originY + (e.clientY - drag.startY);
      setPos({
        x: Math.max(8, Math.min(nextX, Math.max(8, window.innerWidth - w - 8))),
        y: Math.max(8, Math.min(nextY, Math.max(8, window.innerHeight - h - 8))),
      });
    };
    const handleUp = () => {
      dragStateRef.current = null;
      setIsDragging(false);
    };
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
    };
  }, [isDragging]);

  const startDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest("button, input, textarea, math-field")) return;
    e.preventDefault();
    dragStateRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: pos.x,
      originY: pos.y,
    };
    setIsDragging(true);
  };

  const insertSnippet = (snippetLatex: string) => {
    const mf = mfRef.current;
    if (mf) {
      mf.executeCommand(["insert", snippetLatex]);
      mf.focus();
      setLatex(mf.value);
    } else {
      setLatex((prev) => (prev ? `${prev} ${snippetLatex}` : snippetLatex));
    }
  };

  const activeConfig = useMemo(
    () =>
      selectedCategory
        ? DOMAIN_CONFIGS.find((c) => c.id === selectedCategory) ?? null
        : null,
    [selectedCategory]
  );

  const katexPreviewHtml = useMemo(() => {
    const cleaned = latex.trim();
    if (!cleaned) return "";
    try {
      return renderSafeKatexHtml(cleaned, displayMode);
    } catch {
      return "";
    }
  }, [latex, displayMode]);

  const numericEvaluation = useMemo(() => {
    const cleaned = latex.trim();
    if (!cleaned || /[\\{}]/.test(cleaned)) return null;
    if (!/^[0-9+\-*/^().\s]+$/.test(cleaned)) return null;
    try {
      const val = mathjs.evaluate(cleaned);
      if (typeof val === "number" && Number.isFinite(val)) {
        return Number.isInteger(val)
          ? String(val)
          : val.toFixed(4).replace(/\.?0+$/, "");
      }
      return null;
    } catch {
      return null;
    }
  }, [latex]);

  if (!open) return null;

  return (
    <div
      ref={bubbleRef}
      style={{
        left: `${pos.x}px`,
        top: `${pos.y}px`,
      }}
      className={`xelup-white-sheet fixed z-[140] flex max-h-[calc(100vh-24px)] flex-col overflow-hidden rounded-[22px] border border-black/15 bg-white text-[#12141a] shadow-[0_24px_60px_-14px_rgba(18,20,26,0.28)] transition-[width] duration-200 ${
        selectedCategory
          ? "w-[min(560px,calc(100vw-24px))]"
          : "w-[min(470px,calc(100vw-24px))]"
      }`}
    >
      {/* Draggable White Bubble Header */}
      <div
        onPointerDown={startDrag}
        className={`flex shrink-0 items-center justify-between gap-2 border-b border-black/10 bg-[#fafaf8] px-4 py-2.5 select-none ${
          isDragging ? "cursor-grabbing" : "cursor-grab"
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          {selectedCategory ? (
            <button
              type="button"
              onClick={() => setSelectedCategory(null)}
              aria-label="Revenir à l'aperçu"
              className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-lg border border-black/10 bg-white text-[#12141a] transition-colors hover:bg-black/5"
            >
              <ArrowLeft className="size-3.5" />
            </button>
          ) : (
            <div
              className="grid size-7 shrink-0 place-items-center rounded-lg"
              style={{
                backgroundColor: `${accentHex}1f`,
                color: accentHex,
              }}
            >
              <FunctionSquare className="size-3.5" />
            </div>
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="truncate text-xs font-bold text-[#12141a]">
                {selectedCategory
                  ? `Vocabulaire · ${selectedCategory}`
                  : editingLabel || "Vocabulaire & formules scientifiques"}
              </h3>
              <GripHorizontal className="size-3.5 shrink-0 text-[#8b92a1]" />
            </div>
            <p className="truncate text-[10.5px] text-[#525866]">
              {selectedCategory
                ? "Compose ta formule puis valide par OK pour voir l'aperçu"
                : "Choisis un domaine pour composer · déplaçable partout"}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer la bulle mathématique"
          className="cursor-pointer rounded-full p-1 text-[#525866] transition-colors hover:bg-black/6 hover:text-[#12141a]"
        >
          <X className="size-4" />
        </button>
      </div>

      {/* BODY: Main Branch vs Dedicated Domain Sub-Page */}
      {!activeConfig ? (
        <div className="no-scrollbar flex-1 space-y-4 overflow-y-auto bg-white p-4">
          {/* Main Branch: Live KaTeX Preview + Display Mode Toggle */}
          <div className="space-y-2 rounded-xl border border-black/10 bg-[#f8f9fb] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#6b7280]">
                Aperçu mathématique
              </span>
              <div className="flex items-center gap-1.5">
                {latex.trim() && (
                  <button
                    type="button"
                    onClick={() => setLatex("")}
                    title="Effacer la formule"
                    className="cursor-pointer rounded-md border border-black/10 bg-white p-1 text-[#525866] hover:text-[#12141a]"
                  >
                    <Eraser className="size-3" />
                  </button>
                )}
                <div className="flex items-center gap-1 rounded-lg border border-black/10 bg-white p-0.5 text-[10.5px]">
                  <button
                    type="button"
                    onClick={() => setDisplayMode(false)}
                    className={`cursor-pointer rounded-md px-2 py-0.5 font-medium transition-colors ${
                      !displayMode
                        ? "bg-[#12141a] text-white"
                        : "text-[#525866] hover:text-[#12141a]"
                    }`}
                  >
                    Dans le texte
                  </button>
                  <button
                    type="button"
                    onClick={() => setDisplayMode(true)}
                    className={`cursor-pointer rounded-md px-2 py-0.5 font-medium transition-colors ${
                      displayMode
                        ? "bg-[#12141a] text-white"
                        : "text-[#525866] hover:text-[#12141a]"
                    }`}
                  >
                    Bloc centré
                  </button>
                </div>
              </div>
            </div>

            <div className="science-prose flex min-h-[60px] items-center justify-center overflow-x-auto rounded-lg bg-white px-3 py-2 text-base text-[#12141a]">
              {katexPreviewHtml ? (
                <div dangerouslySetInnerHTML={{ __html: katexPreviewHtml }} />
              ) : (
                <span className="text-xs italic text-[#9ca3af]">
                  Sélectionnez une catégorie ci-dessous pour écrire votre formule…
                </span>
              )}
            </div>

            {numericEvaluation && (
              <div className="text-right font-mono text-[11px] text-[#525866]">
                Résultat :{" "}
                <strong className="text-[#12141a]">= {numericEvaluation}</strong>
              </div>
            )}
          </div>

          {/* Domain Vocabulary Picker (5 Dedicated Categories, no "Tout") */}
          <div className="space-y-2">
            <div className="text-[11px] font-semibold text-[#525866]">
              Domaines de vocabulaire scientifique
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {DOMAIN_CONFIGS.map((cat) => {
                const Icon = cat.icon;
                const chipCount = cat.groups.reduce(
                  (acc, g) => acc + g.items.length,
                  0
                );
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`group flex cursor-pointer items-start gap-2.5 rounded-xl border border-black/10 bg-[#fafaf8] p-3 text-left transition-colors hover:border-black/25 hover:bg-[#f2f4f8] ${
                      cat.id === "Chimie" ? "sm:col-span-2" : ""
                    }`}
                  >
                    <div
                      className="grid size-8 shrink-0 place-items-center rounded-lg bg-white text-[#12141a] shadow-xs ring-1 ring-black/8"
                      style={
                        cat.id === "Chimie"
                          ? { color: accentHex }
                          : undefined
                      }
                    >
                      <Icon className="size-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#12141a]">
                          {cat.id}
                        </span>
                        <span className="font-mono text-[10px] text-[#6b7280] tabular-nums">
                          {chipCount} éléments
                        </span>
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-[11px] text-[#525866]">
                        {cat.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        /* Sub-Page: Visual Math Input + Full Expanded Domain Vocabulary */
        <div className="no-scrollbar flex-1 space-y-3.5 overflow-y-auto bg-white p-4">
          {/* Quick Category Switcher (without "Tout") */}
          <div className="no-scrollbar flex items-center gap-1 overflow-x-auto pb-0.5">
            {DOMAIN_CONFIGS.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`shrink-0 cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  selectedCategory === cat.id
                    ? "bg-[#12141a] text-white"
                    : "bg-[#f3f4f6] text-[#525866] hover:bg-[#e5e7eb] hover:text-[#12141a]"
                }`}
              >
                {cat.id}
              </button>
            ))}
          </div>

          {/* Interactive MathLive WYSIWYG Field (Large Workspace) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#525866]">
                Saisie mathématique visuelle
              </span>
              <div className="flex items-center gap-3">
                {latex.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      setLatex("");
                      if (mfRef.current) {
                        mfRef.current.value = "";
                        mfRef.current.focus();
                      }
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-[#525866] hover:text-[#12141a]"
                  >
                    <Eraser className="size-3" />
                    <span>Vider</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const mf = mfRef.current;
                    if (mf) {
                      mf.executeCommand("toggleVirtualKeyboard");
                      mf.focus();
                    }
                  }}
                  style={{ color: accentHex }}
                  className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold hover:underline"
                >
                  <Sparkles className="size-3" />
                  <span>Clavier math</span>
                </button>
              </div>
            </div>
            <div ref={hostRef} className="w-full" />
          </div>

          {/* Expanded Grouped Vocabulary Palette for Active Domain */}
          <div className="space-y-3">
            {activeConfig.groups.map((grp) => (
              <div key={grp.groupTitle} className="space-y-1.5">
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#6b7280]">
                  {grp.groupTitle}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {grp.items.map((item) => (
                    <button
                      key={`${activeConfig.id}-${grp.groupTitle}-${item.label}`}
                      type="button"
                      title={item.hint ? `${item.hint} (${item.latex})` : item.latex}
                      onClick={() => insertSnippet(item.latex)}
                      className="cursor-pointer rounded-lg border border-black/12 bg-[#f8f9fb] px-2.5 py-1.5 font-mono text-[11.5px] font-medium text-[#12141a] transition-colors hover:border-black/30 hover:bg-[#eef1f5]"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Footer Actions */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-t border-black/10 bg-[#fafaf8] px-4 py-2.5">
        {selectedCategory ? (
          <>
            <button
              type="button"
              onClick={() => setSelectedCategory(null)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-black/12 bg-white px-3 py-1.5 text-xs font-medium text-[#12141a] hover:bg-black/5"
            >
              <ArrowLeft className="size-3.5" />
              <span>Retour</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (mfRef.current) {
                  setLatex(mfRef.current.value);
                }
                setSelectedCategory(null);
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#12141a] px-4 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90"
            >
              <Check className="size-3.5" />
              <span>OK · Voir l&apos;aperçu</span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-xl border border-black/12 bg-white px-3 py-1.5 text-xs font-medium text-[#12141a] hover:bg-black/5"
            >
              Fermer
            </button>
            <button
              type="button"
              disabled={!latex.trim()}
              onClick={() => {
                if (!latex.trim()) return;
                onInsert(latex.trim(), displayMode);
                if (!editingLabel) {
                  setLatex("");
                } else {
                  onClose();
                }
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#12141a] px-3.5 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              <Check className="size-3.5" />
              <span>
                {insertButtonLabel ??
                  (editingLabel ? "Mettre à jour" : "Insèrer")}
              </span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
