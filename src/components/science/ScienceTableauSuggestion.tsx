"use client";

import React from "react";
import { ArrowUpRight, Presentation } from "lucide-react";
import { dispatchOpenInTableau } from "../../lib/pedagogicalEngine";

export type ScientificVisualKind =
  | "molecule"
  | "molecule3d"
  | "lewis"
  | "atom"
  | "plot"
  | "plotly"
  | "geometry"
  | "trig"
  | "circuit"
  | "optics"
  | "schema"
  | "dna"
  | "bionetwork"
  | "mermaid"
  | "math";

const KIND_META: Record<
  ScientificVisualKind,
  { badge: string; actionLabel: string; subject: string; promptPrefix: string }
> = {
  molecule: {
    badge: "Chimie · Formule topologique",
    actionLabel: "Expliquer sur le Tableau",
    subject: "Physique-Chimie",
    promptPrefix:
      "Présente et explique en détail sur le tableau interactif cette structure moléculaire / réaction chimique (groupes fonctionnels, liaisons, mécanisme, propriétés et exemple) :\n",
  },
  molecule3d: {
    badge: "Chimie / SVT · Modèle 3D",
    actionLabel: "Expliquer sur le Tableau",
    subject: "Physique-Chimie",
    promptPrefix:
      "Explique en détail sur le tableau interactif la géométrie 3D, les angles de liaison et la réactivité de cette molécule :\n",
  },
  lewis: {
    badge: "Chimie · Structure de Lewis",
    actionLabel: "Expliquer sur le Tableau",
    subject: "Physique-Chimie",
    promptPrefix:
      "Explique étape par étape sur le tableau interactif cette structure de Lewis (électrons de valence, doublets liants/non-liants, octet/duet, charges formelles et polarité) :\n",
  },
  atom: {
    badge: "Physique-Chimie · Atome",
    actionLabel: "Expliquer sur le Tableau",
    subject: "Physique-Chimie",
    promptPrefix:
      "Présente et explique en détail sur le tableau interactif cette structure atomique (modèle de Bohr, schéma de Lewis, couches électroniques, valence et réactivité) :\n",
  },
  plot: {
    badge: "Maths & Physique · Courbe",
    actionLabel: "Expliquer sur le Tableau",
    subject: "Mathématiques",
    promptPrefix:
      "Analyse et explique en détail sur le tableau interactif cette courbe (domaine, variations, tangentes/asymptotes, interprétation physique ou mathématique et exemple chiffré) :\n",
  },
  plotly: {
    badge: "Graphique scientifique",
    actionLabel: "Expliquer sur le Tableau",
    subject: "Physique-Chimie",
    promptPrefix:
      "Interprète et explique étape par étape sur le tableau interactif ce graphique / spectre / titrage scientifique :\n",
  },
  geometry: {
    badge: "Maths · Géométrie 2D & Analyse",
    actionLabel: "Expliquer sur le Tableau",
    subject: "Mathématiques",
    promptPrefix:
      "Reconstruis et démontre pas à pas sur le tableau interactif cette figure géométrique, vectorielle ou analytique :\n",
  },
  trig: {
    badge: "Maths · Trigonométrie & figures",
    actionLabel: "Expliquer sur le Tableau",
    subject: "Mathématiques",
    promptPrefix:
      "Explique étape par étape sur le tableau interactif ce cercle trigonométrique / cette figure géométrique annotée (axes O/x/y, angles remarquables, valeurs exactes et relations) :\n",
  },
  circuit: {
    badge: "Physique · Circuit électrique",
    actionLabel: "Expliquer sur le Tableau",
    subject: "Physique-Chimie",
    promptPrefix:
      "Schématise et explique étape par étape sur le tableau interactif ce circuit électrique (lois des mailles/nœuds, équation différentielle, grandeurs) :\n",
  },
  optics: {
    badge: "Physique · Optique",
    actionLabel: "Expliquer sur le Tableau",
    subject: "Physique-Chimie",
    promptPrefix:
      "Schématise et explique étape par étape sur le tableau interactif cette situation d'optique géométrique (rayons, relation de conjugaison/Snell-Descartes, exemple) :\n",
  },
  schema: {
    badge: "Physique-Chimie · Schéma",
    actionLabel: "Expliquer sur le Tableau",
    subject: "Physique-Chimie",
    promptPrefix:
      "Explique étape par étape sur le tableau interactif ce schéma de physique-chimie (forces, énergie, prédominance, pile, ondes, Fresnel ou montage) :\n",
  },
  dna: {
    badge: "SVT · Génétique",
    actionLabel: "Expliquer sur le Tableau",
    subject: "SVT",
    promptPrefix:
      "Explique et schématise en détail sur le tableau interactif cette séquence génétique (double brin, appariement, transcription en ARNm et traduction en chaîne polypeptidique) :\n",
  },
  bionetwork: {
    badge: "SVT · Réseau biologique",
    actionLabel: "Expliquer sur le Tableau",
    subject: "SVT",
    promptPrefix:
      "Reconstruis et explique étape par étape sur le tableau interactif ce réseau biologique (activations, inhibitions, régulations et conséquences) :\n",
  },
  mermaid: {
    badge: "Schéma scientifique",
    actionLabel: "Expliquer sur le Tableau",
    subject: "Sciences",
    promptPrefix:
      "Reconstruis et explique étape par étape sur le tableau interactif ce schéma scientifique avec légende détaillée et exemple concret :\n",
  },
  math: {
    badge: "Contenu scientifique",
    actionLabel: "Exporter vers le Tableau",
    subject: "Sciences",
    promptPrefix:
      "Explique en détail et schématise sur le tableau interactif la notion scientifique suivante :\n",
  },
};

export interface ScienceTableauSuggestionProps {
  kind: ScientificVisualKind;
  rawCode: string;
  title?: string;
  responseText?: string;
  compact?: boolean;
  className?: string;
}

export const ScienceTableauSuggestion = React.memo(
  function ScienceTableauSuggestion({
    kind,
    rawCode,
    title,
    responseText,
    compact = false,
    className = "",
  }: ScienceTableauSuggestionProps) {
    const meta = KIND_META[kind];

    const handleOpen = () => {
      const cleaned = rawCode.trim();
      const shortSnippet =
        cleaned.length > 900 ? `${cleaned.slice(0, 900)}\n…` : cleaned;
      dispatchOpenInTableau({
        title: title || meta.badge,
        subject: meta.subject,
        prompt: `${meta.promptPrefix}${shortSnippet}`,
        responseText: responseText ?? "",
        sourceModule: "chat",
      });
    };

    return (
      <div
        className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--foreground-muted)] ${
          compact ? "mt-1.5" : "-mt-1 mb-3"
        } ${className}`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--foreground)]">
            <Presentation className="size-3.5" />
          </span>
          <span className="truncate text-[11.5px] leading-snug">
            Optionnel · Exporter et annoter en direct sur le Tableau interactif
          </span>
        </div>
        <button
          type="button"
          onClick={handleOpen}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--foreground)] transition-colors hover:bg-[var(--surface-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--foreground)]"
        >
          <span>{meta.actionLabel}</span>
          <ArrowUpRight className="size-3.5" />
        </button>
      </div>
    );
  }
);
