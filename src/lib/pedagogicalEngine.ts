"use client";

import { useEffect, useSyncExternalStore } from "react";

export type AcademicTier = "lycee" | "prepa" | "licence" | "grandes_ecoles";
export type ChatPedagogicalIntent = "deep" | "method" | "critique";

export interface AcademicTierMeta {
  id: AcademicTier;
  label: string;
  shortLabel: string;
  summary: string;
  promptDirective: string;
}

export const ACADEMIC_TIER_META: Record<AcademicTier, AcademicTierMeta> = {
  lycee: {
    id: "lycee",
    label: "Lycée / Bac",
    shortLabel: "Lycée",
    summary:
      "Intuition concrète, formules canoniques, démonstrations guidées et réflexes d'épreuve.",
    promptDirective:
      "Palier LYCÉE / BAC : privilégie une progression limpide du concret vers l'abstrait, explique chaque étape de calcul sans rien sauter, rappelle les unités et les attentes exactes d'une copie de baccalauréat.",
  },
  prepa: {
    id: "prepa",
    label: "Prépas / CPGE",
    shortLabel: "Prépas",
    summary:
      "Hypothèses explicites, analyse dimensionnelle, efficacité de calcul et pièges de concours.",
    promptDirective:
      "Palier PRÉPAS / CPGE : énonce rigoureusement toutes les hypothèses et domaines de validité avant toute formule, pratique le contrôle dimensionnel et les ordres de grandeur, donne les réflexes de rapidité et les pièges classiques d'écrits et de colles.",
  },
  licence: {
    id: "licence",
    label: "Université / Licence",
    shortLabel: "Université",
    summary:
      "Cadre théorique général, structures conceptuelles, contre-exemples et méthodologie universitaire.",
    promptDirective:
      "Palier UNIVERSITÉ / LICENCE : replace la notion dans son cadre théorique général, montre le lien structurel entre hypothèses et conclusion, fournis un contre-exemple pertinent aux limites et adopte la rigueur de rédaction universitaire.",
  },
  grandes_ecoles: {
    id: "grandes_ecoles",
    label: "Grandes Écoles",
    shortLabel: "Grandes Écoles",
    summary:
      "Généralisation, cas limites, critique de modèle, transversalité et exigences de jury.",
    promptDirective:
      "Palier GRANDES ÉCOLES / CONCOURS : adopte la hauteur de vue d'un jury (ENS, Polytechnique, HEC, Sciences Po) — examine les généralisations, cas dégénérés/limites, la validité et la critique des modèles, et les ponts entre domaines.",
  },
};

export const ACADEMIC_TIER_ORDER: AcademicTier[] = [
  "lycee",
  "prepa",
  "licence",
  "grandes_ecoles",
];

export const CHAT_INTENT_META: Record<
  ChatPedagogicalIntent,
  { id: ChatPedagogicalIntent; label: string; directive: string }
> = {
  deep: {
    id: "deep",
    label: "Comprendre à fond",
    directive:
      "Intention pédagogique : COMPRÉHENSION EN PROFONDEUR — explicite l'intuition, le mécanisme interne étape par étape, un schéma mental ou visuel et une analogie juste.",
  },
  method: {
    id: "method",
    label: "Méthode d'exercice",
    directive:
      "Intention pédagogique : MÉTHODE DE RÉSOLUTION — donne l'algorithme de décision, comment reconnaître ce type de question, les étapes numérotées et comment vérifier le résultat.",
  },
  critique: {
    id: "critique",
    label: "Critique & Jury",
    directive:
      "Intention pédagogique : REGARD CRITIQUE & JURY — mets en lumière les hypothèses cachées, cas limites, contre-exemples, erreurs fréquentes et critères d'exigence maximale.",
  },
};

export interface DisciplineMethodProfile {
  key: string;
  label: string;
  methodTitle: string;
  referenceFrame: string;
  pillars: string[];
  extractLabel: string;
}

const DISCIPLINE_PROFILES: DisciplineMethodProfile[] = [
  {
    key: "physics_chem",
    label: "Physique & Chimie",
    methodTitle: "Triple lecture & Contrôle dimensionnel",
    referenceFrame: "Physique & Chimie",
    pillars: [
      "Niveau macroscopique (observation, montage, grandeurs mesurées)",
      "Niveau microscopique (atomes, électrons, vecteurs forces, rayons)",
      "Niveau symbolique (équation bilan, unité SI, homogénéité)",
    ],
    extractLabel: "Hypothèses, bilan & unités",
  },
  {
    key: "math",
    label: "Mathématiques",
    methodTitle: "Hypothèses · Lemme · Preuve · Contre-exemple",
    referenceFrame: "Mathématiques",
    pillars: [
      "Domaine de validité et quantificateurs explicites",
      "Idée directrice avant le calcul formel",
      "Cas limites et contre-exemple si une hypothèse tombe",
    ],
    extractLabel: "Hypothèses, théorème & cas limites",
  },
  {
    key: "bio",
    label: "SVT & Biologie",
    methodTitle: "Structure · Fonction · Régulation",
    referenceFrame: "Sciences du vivant",
    pillars: [
      "Organisation structurale à l'échelle pertinente",
      "Mécanisme cellulaire ou physiologique pas à pas",
      "Boucle de régulation et bilan énergétique",
    ],
    extractLabel: "Structure, mécanisme & régulation",
  },
  {
    key: "philo",
    label: "Philosophie & Lettres",
    methodTitle: "Problématisation · Concept · Exemple · Objectivation",
    referenceFrame: "Philosophie & Lettres",
    pillars: [
      "Définition conceptuelle et distinctions de sens",
      "Paradoxe fondateur et thèse + objection",
      "Appui sur une référence précise analysée en contexte",
    ],
    extractLabel: "Thèse, concepts & présupposés",
  },
  {
    key: "hist_eco",
    label: "Histoire-Géo & Économie",
    methodTitle: "Analyse multi-scalaire · Acteurs · Causalité",
    referenceFrame: "Histoire-Géo & Économie",
    pillars: [
      "Bornage chronologique, spatial ou macroéconomique",
      "Jeu d'acteurs, rapports de force et mécanismes causaux",
      "Nuance, limites du modèle et mise en perspective",
    ],
    extractLabel: "Acteurs, causalités & repères",
  },
  {
    key: "law",
    label: "Droit",
    methodTitle: "Syllogisme juridique (IRAC)",
    referenceFrame: "Droit",
    pillars: [
      "Qualification juridique des faits",
      "Règle de droit applicable et jurisprudence",
      "Application stricte au cas d'espèce et conclusion",
    ],
    extractLabel: "Faits, règle de droit & solution",
  },
  {
    key: "cs",
    label: "Informatique",
    methodTitle: "Spécification · Invariant · Complexité",
    referenceFrame: "Algorithmique & Ingénierie",
    pillars: [
      "Préconditions, postconditions et cas de base",
      "Invariant de boucle / récurrence prouvant la correction",
      "Complexité temporelle et spatiale O(...) et cas limites",
    ],
    extractLabel: "Complexité, invariant & cas limites",
  },
  {
    key: "lang",
    label: "Langues vivantes",
    methodTitle: "Pragmatique · Registre · Grammaire contrastive",
    referenceFrame: "Langues vivantes",
    pillars: [
      "Nuance sémantique et registre de langue",
      "Structure grammaticale comparée au français",
      "Idiomes authentiques et faux-amis à éviter",
    ],
    extractLabel: "Grammaire, registre & nuances",
  },
  {
    key: "general",
    label: "Méthodologie générale",
    methodTitle: "Compréhension active & Structuration Cornell",
    referenceFrame: "Méthodologie générale",
    pillars: [
      "Définition claire et périmètre exact",
      "Mécanisme étape par étape + schéma légendé",
      "Vérification active (Feynman) et pièges fréquents",
    ],
    extractLabel: "Notions clés, mécanisme & pièges",
  },
];

export function resolveDisciplineProfile(
  subject?: string | null
): DisciplineMethodProfile {
  const s = (subject || "").toLowerCase();
  if (
    /phys|chim|mécaniq|optiq|électr|thermo|quant|atom|moléc|réact|titrage/.test(s)
  ) {
    return DISCIPLINE_PROFILES[0];
  }
  if (
    /math|algèb|analy|géom|prob|stat|intégr|dériv|matrice|suite|arithm/.test(s)
  ) {
    return DISCIPLINE_PROFILES[1];
  }
  if (
    /svt|bio|méd|génét|cellul|anat|physio|écol|immun|neuro/.test(s)
  ) {
    return DISCIPLINE_PROFILES[2];
  }
  if (
    /philo|litt|fran|dissert|commentaire|rhétor|poés|théâtr/.test(s)
  ) {
    return DISCIPLINE_PROFILES[3];
  }
  if (
    /hist|géo|éco|ses|socio|géopol|hggsp|monnaie|marché/.test(s)
  ) {
    return DISCIPLINE_PROFILES[4];
  }
  if (/droit|jurid|constit|pénal|civil|contrat/.test(s)) {
    return DISCIPLINE_PROFILES[5];
  }
  if (
    /info|nsi|algo|code|python|prog|syst|réseau|base de données|sql/.test(s)
  ) {
    return DISCIPLINE_PROFILES[6];
  }
  if (/angl|espag|allem|ital|lang|lv1|lv2|toeic|toefl/.test(s)) {
    return DISCIPLINE_PROFILES[7];
  }
  return DISCIPLINE_PROFILES[8];
}

// ============================================================================
// Academic Preferences Store (memorized in localStorage)
// ============================================================================

const ACADEMIC_PREFS_STORAGE_KEY = "edulia_academic_profile_v1";

export interface AcademicPreferencesSnapshot {
  academicTier: AcademicTier;
  chatIntent: ChatPedagogicalIntent;
  sanctuaryAutoEnabled: boolean;
}

const DEFAULT_PREFS: AcademicPreferencesSnapshot = {
  academicTier: "lycee",
  chatIntent: "deep",
  sanctuaryAutoEnabled: false,
};

function readInitialPrefs(): AcademicPreferencesSnapshot {
  if (typeof window === "undefined") return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(ACADEMIC_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<AcademicPreferencesSnapshot>;
    const tier: AcademicTier =
      parsed.academicTier && parsed.academicTier in ACADEMIC_TIER_META
        ? parsed.academicTier
        : "lycee";
    const intent: ChatPedagogicalIntent =
      parsed.chatIntent && parsed.chatIntent in CHAT_INTENT_META
        ? parsed.chatIntent
        : "deep";
    return {
      academicTier: tier,
      chatIntent: intent,
      sanctuaryAutoEnabled: false,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

let prefsSnapshot: AcademicPreferencesSnapshot = readInitialPrefs();
const prefsListeners = new Set<() => void>();

function notifyPrefs() {
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(
        ACADEMIC_PREFS_STORAGE_KEY,
        JSON.stringify(prefsSnapshot)
      );
    }
  } catch {
    // ignore storage quota errors
  }
  prefsListeners.forEach((fn) => fn());
}

export function getAcademicPrefsSnapshot(): AcademicPreferencesSnapshot {
  return prefsSnapshot;
}

export function subscribeAcademicPrefs(listener: () => void): () => void {
  prefsListeners.add(listener);
  return () => prefsListeners.delete(listener);
}

export function useAcademicPreferences(): AcademicPreferencesSnapshot {
  return useSyncExternalStore(
    subscribeAcademicPrefs,
    getAcademicPrefsSnapshot,
    () => DEFAULT_PREFS
  );
}

export function setAcademicTierPreference(tier: AcademicTier): void {
  if (prefsSnapshot.academicTier === tier) return;
  prefsSnapshot = { ...prefsSnapshot, academicTier: tier };
  notifyPrefs();
}

export function setChatIntentPreference(intent: ChatPedagogicalIntent): void {
  if (prefsSnapshot.chatIntent === intent) return;
  prefsSnapshot = { ...prefsSnapshot, chatIntent: intent };
  notifyPrefs();
}

export function setSanctuaryAutoEnabled(enabled: boolean): void {
  if (prefsSnapshot.sanctuaryAutoEnabled === enabled) return;
  prefsSnapshot = { ...prefsSnapshot, sanctuaryAutoEnabled: enabled };
  notifyPrefs();
}

// ============================================================================
// Mode Sanctuaire Store (auto focus mode during active study sessions)
// ============================================================================

export type SanctuarySourceKind =
  | "fiche"
  | "quiz"
  | "flashcards"
  | "pdf"
  | "document"
  | "annale"
  | "tableau";

export interface SanctuarySession {
  id: string;
  source: SanctuarySourceKind;
  title: string;
  subject?: string;
  subtitle?: string;
  startedAt: number;
}

export interface SanctuarySnapshot {
  activeSession: SanctuarySession | null;
  suppressedByUser: boolean;
}

let sanctuaryState: SanctuarySnapshot = {
  activeSession: null,
  suppressedByUser: false,
};

const sanctuaryListeners = new Set<() => void>();

function notifySanctuary() {
  sanctuaryListeners.forEach((fn) => fn());
}

export function getSanctuarySnapshot(): SanctuarySnapshot {
  return sanctuaryState;
}

export function subscribeSanctuary(listener: () => void): () => void {
  sanctuaryListeners.add(listener);
  return () => sanctuaryListeners.delete(listener);
}

export function useSanctuaryState(): SanctuarySnapshot {
  return useSyncExternalStore(
    subscribeSanctuary,
    getSanctuarySnapshot,
    () => ({ activeSession: null, suppressedByUser: false })
  );
}

export function enterSanctuary(
  session: Omit<SanctuarySession, "startedAt">
): void {
  if (!prefsSnapshot.sanctuaryAutoEnabled) return;
  const current = sanctuaryState.activeSession;
  if (
    current &&
    current.id === session.id &&
    current.source === session.source &&
    current.title === session.title
  ) {
    return;
  }
  sanctuaryState = {
    activeSession: { ...session, startedAt: Date.now() },
    suppressedByUser: false,
  };
  notifySanctuary();
}

export function exitSanctuary(sessionId?: string): void {
  if (!sanctuaryState.activeSession) return;
  if (sessionId && sanctuaryState.activeSession.id !== sessionId) return;
  sanctuaryState = { activeSession: null, suppressedByUser: false };
  notifySanctuary();
}

export function dismissSanctuaryTemporarily(): void {
  if (!sanctuaryState.activeSession) return;
  sanctuaryState = {
    ...sanctuaryState,
    suppressedByUser: true,
  };
  notifySanctuary();
}

export function useAutoSanctuary(
  active: boolean,
  session: {
    id: string;
    source: SanctuarySourceKind;
    title: string;
    subject?: string;
    subtitle?: string;
  } | null
): void {
  const prefs = useAcademicPreferences();
  const id = session?.id ?? "";
  const source = session?.source ?? "fiche";
  const title = session?.title ?? "";
  const subject = session?.subject;
  const subtitle = session?.subtitle;

  useEffect(() => {
    if (!active || !id || !prefs.sanctuaryAutoEnabled) {
      if (id) exitSanctuary(id);
      return;
    }
    enterSanctuary({ id, source, title, subject, subtitle });
    return () => {
      exitSanctuary(id);
    };
  }, [active, id, source, title, subject, subtitle, prefs.sanctuaryAutoEnabled]);
}

// ============================================================================
// Inter-module Bridge: Open any notion / excerpt directly in Tableau Interactif
// ============================================================================

export const OPEN_IN_TABLEAU_EVENT = "edulia-open-in-tableau";

export type ExplainMode = "explain" | "dissect" | "schema" | "hypotheses";

export interface OpenInTableauDetail {
  prompt: string;
  title?: string;
  topic?: string;
  subject?: string;
  responseText?: string;
  sourceModule?: SanctuarySourceKind | "chat" | "selection";
}

export function dispatchOpenInTableau(detail: OpenInTableauDetail): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<OpenInTableauDetail>(OPEN_IN_TABLEAU_EVENT, { detail })
  );
}
