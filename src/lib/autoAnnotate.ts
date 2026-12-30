import type { MarkType } from "../components/ui/kokonut-marker-text";
import {
  DEFAULT_MARKER_SETTINGS,
  MARKER_PRESETS,
  loadMarkerSettings,
  saveMarkerSettings,
  type MarkerPresetId,
  type MarkerSettingsConfig,
} from "../types/markerSettings";
import type { FlashcardDeck } from "../types/flashcards";
import type { QuizDeck, RevisionSheet } from "../types/learningSpace";

export type AnnotationDensity = "minimal" | "balanced" | "rich";

export interface AnnotationStepConfig {
  enabled: boolean;
  presetId: MarkerPresetId;
  styles: Record<MarkType, boolean>;
  density: AnnotationDensity;
}

export function createAnnotationConfigFromMarkerSettings(
  ms: MarkerSettingsConfig = loadMarkerSettings()
): AnnotationStepConfig {
  return {
    enabled: ms.enabled,
    presetId: ms.presetId,
    styles: {
      highlight: ms.styles.highlight.enabled,
      underline: ms.styles.underline.enabled,
      circle: ms.styles.circle.enabled,
      box: ms.styles.box.enabled,
      strike: ms.styles.strike.enabled,
    },
    density: ms.presetId === "minimal" ? "minimal" : "balanced",
  };
}

export const DEFAULT_ANNOTATION_STEP_CONFIG: AnnotationStepConfig =
  createAnnotationConfigFromMarkerSettings(DEFAULT_MARKER_SETTINGS);

export function applyAnnotationConfigToMarkerSettings(
  cfg: AnnotationStepConfig,
  current: MarkerSettingsConfig = loadMarkerSettings()
): MarkerSettingsConfig {
  const presetRoles =
    cfg.presetId !== "custom" && MARKER_PRESETS[cfg.presetId]
      ? MARKER_PRESETS[cfg.presetId].config.roles
      : current.roles;

  return saveMarkerSettings({
    enabled: cfg.enabled,
    presetId: cfg.presetId,
    styles: {
      highlight: { ...current.styles.highlight, enabled: cfg.styles.highlight },
      underline: { ...current.styles.underline, enabled: cfg.styles.underline },
      circle: { ...current.styles.circle, enabled: cfg.styles.circle },
      box: { ...current.styles.box, enabled: cfg.styles.box },
      strike: { ...current.styles.strike, enabled: cfg.styles.strike },
    },
    roles: presetRoles,
  });
}

export function buildEffectiveMarkerSettings(
  cfg: AnnotationStepConfig,
  base: MarkerSettingsConfig = loadMarkerSettings()
): MarkerSettingsConfig {
  return {
    enabled: cfg.enabled,
    presetId: cfg.presetId,
    styles: {
      highlight: { ...base.styles.highlight, enabled: cfg.styles.highlight },
      underline: { ...base.styles.underline, enabled: cfg.styles.underline },
      circle: { ...base.styles.circle, enabled: cfg.styles.circle },
      box: { ...base.styles.box, enabled: cfg.styles.box },
      strike: { ...base.styles.strike, enabled: cfg.styles.strike },
    },
    roles: base.roles,
  };
}

const STYLE_LABELS: Record<MarkType, string> = {
  highlight: '<mark data-role="definitions" type="highlight" color="#38bdf8"> (formules associées et notions clés en bleu) et <mark data-role="steps" type="highlight" color="#facc15"> (démarche et étapes en jaune)',
  underline: '<mark data-role="steps" type="highlight" color="#facc15"> (démarche, étapes et méthodes)',
  circle: '<mark data-role="criticalTerms" type="circle" color="#c084fc"> (valeurs, conditions et mots décisifs)',
  box: '<mark data-role="conclusions" type="box" color="#34d399"> (résultats finaux et réponses en vert)',
  strike: '<mark data-role="mistakes" type="strike" color="#fb7185"> (erreurs à éviter et contre-exemples)',
};

export function buildAnnotationPromptInstructions(
  cfg: AnnotationStepConfig
): string {
  if (!cfg.enabled) {
    return "N'utilise aucune balise <mark> dans la réponse.";
  }

  const activeTags = (Object.keys(cfg.styles) as MarkType[])
    .filter((k) => cfg.styles[k])
    .map((k) => STYLE_LABELS[k]);

  if (activeTags.length === 0) {
    return "N'utilise aucune balise <mark> dans la réponse.";
  }

  const densityHint =
    cfg.density === "minimal"
      ? "Densité légère : 1 à 2 annotations très ciblées par bloc."
      : cfg.density === "rich"
        ? "Densité riche : 3 à 5 annotations pédagogiques précises par bloc."
        : "Densité équilibrée : 2 à 4 annotations ciblées et naturelles par bloc.";

  return [
    `Annote pédagogiquement le contenu généré en français avec les balises autorisées suivantes : ${activeTags.join(", ")}.`,
    densityHint,
    "Ne place jamais de balise <mark> à l'intérieur des formules LaTeX ($...$ ou $$...$$).",
  ].join(" ");
}

const PROTECTED_TOKEN_RE =
  /(<mark\b[^>]*>[\s\S]*?<\/mark>|```[\s\S]*?```|`[^`\n]+`|\$\$[\s\S]*?\$\$|\$[^$\n]+\$|https?:\/\/[^\s)]+)/gi;

function maskProtectedRegions(input: string): {
  masked: string;
  tokens: string[];
} {
  const tokens: string[] = [];
  const masked = input.replace(PROTECTED_TOKEN_RE, (match) => {
    const idx = tokens.length;
    tokens.push(match);
    return `\uE000XELUP_TOK_${idx}\uE001`;
  });
  return { masked, tokens };
}

function restoreProtectedRegions(masked: string, tokens: string[]): string {
  return masked.replace(/\uE000XELUP_TOK_(\d+)\uE001/g, (_m, idxStr) => {
    const idx = Number(idxStr);
    return tokens[idx] ?? "";
  });
}

function hasMaskPlaceholder(s: string): boolean {
  return s.includes("\uE000XELUP_TOK_");
}

function wrapRule(
  input: string,
  regex: RegExp,
  type: MarkType,
  budget: { remaining: number },
  roleAttr?: string,
  colorAttr?: string
): string {
  if (budget.remaining <= 0) return input;
  const openAttrs = [
    `type="${type}"`,
    roleAttr ? `data-role="${roleAttr}"` : "",
    colorAttr ? `color="${colorAttr}"` : "",
  ]
    .filter(Boolean)
    .join(" ");
  return input.replace(regex, (full, prefix, target) => {
    if (budget.remaining <= 0) return full;
    if (typeof target !== "string") {
      if (hasMaskPlaceholder(full) || full.length < 3 || full.length > 72) {
        return full;
      }
      budget.remaining -= 1;
      return `<mark ${openAttrs}>${full}</mark>`;
    }
    if (hasMaskPlaceholder(target) || target.length < 3 || target.length > 72) {
      return full;
    }
    budget.remaining -= 1;
    return `${prefix}<mark ${openAttrs}>${target}</mark>`;
  });
}

/**
 * Automatically adds sparse, color-coded pedagogical <mark> annotations
 * to plain/Markdown study content without breaking LaTeX, code, links, or existing marks.
 */
export function autoAnnotatePedagogicalContent(
  text: string,
  maxMarks = 4
): string {
  if (!text || typeof text !== "string") return text;
  if (/<mark\b/i.test(text)) return text;

  const lines = text.split("\n");
  const budget = { remaining: Math.max(1, maxMarks) };

  const annotatedLines = lines.map((line) => {
    if (budget.remaining <= 0) return line;
    const trimmed = line.trim();
    if (!trimmed) return line;
    // Skip pure markdown headings or table separator lines
    if (/^#{1,6}\s+/.test(trimmed) || /^\|?[-:\s|]+\|?$/.test(trimmed)) {
      return line;
    }

    let { masked, tokens } = maskProtectedRegions(line);

    // 1. Traps / negations -> strike (coral rose)
    if (budget.remaining > 0) {
      const trapBudget = { remaining: 1 };
      masked = wrapRule(
        masked,
        /(^|[\s(«])((?:ne jamais|jamais|erreur fréquente|piège classique|contre-sens|à proscrire)[^.,;\n]{0,36})/gi,
        "strike",
        trapBudget,
        "mistakes",
        "#fb7185"
      );
      if (trapBudget.remaining === 0) budget.remaining -= 1;
    }

    if (/<mark\b/i.test(masked)) {
      masked = restoreProtectedRegions(masked, tokens);
      const nextMask = maskProtectedRegions(masked);
      masked = nextMask.masked;
      tokens = nextMask.tokens;
    }

    // 2. Final conclusions / results -> emerald green highlight + box
    if (budget.remaining > 0) {
      const boxBudget = { remaining: 1 };
      masked = wrapRule(
        masked,
        /(^|[\s,;:])((?:donc|ainsi|par conséquent|en conclusion|il en résulte que|d'où|résultat|réponse finale)\s+[^.,;\n]{4,52})/gi,
        "box",
        boxBudget,
        "conclusions",
        "#34d399"
      );
      if (boxBudget.remaining === 0) budget.remaining -= 1;
    }

    if (/<mark\b/i.test(masked)) {
      masked = restoreProtectedRegions(masked, tokens);
      const nextMask = maskProtectedRegions(masked);
      masked = nextMask.masked;
      tokens = nextMask.tokens;
    }

    // 3. Method / Démarche / Steps -> amber-yellow highlight
    if (budget.remaining > 0) {
      masked = wrapRule(
        masked,
        /(^|[\s(«])((?:Initialisation|Hérédité|Conclusion|Démarche|Étape\s+\d+|Première étape|Deuxième étape|Troisième étape|Calculons|Déterminons|On applique|méthode des [a-zà-ÿ\s]{4,26}))/gi,
        "highlight",
        budget,
        "steps",
        "#facc15"
      );
    }

    if (/<mark\b/i.test(masked)) {
      masked = restoreProtectedRegions(masked, tokens);
      const nextMask = maskProtectedRegions(masked);
      masked = nextMask.masked;
      tokens = nextMask.tokens;
    }

    // 4. Associated formulas / theorems / laws -> sky-blue highlight
    if (budget.remaining > 0) {
      masked = wrapRule(
        masked,
        /(^|[\s(«])((?:formule\s+(?:de|du|d'|des)\s+[A-ZÀ-ÿa-z'-]+|théorème de [A-ZÀ-ÿa-z'-]+(?:\s+[A-ZÀ-ÿa-z'-]+)?|loi de [A-ZÀ-ÿa-z'-]+|principe de [A-ZÀ-ÿa-z'-]+|relation de [A-ZÀ-ÿa-z'-]+))/gi,
        "highlight",
        budget,
        "definitions",
        "#38bdf8"
      );
    }

    if (/<mark\b/i.test(masked)) {
      masked = restoreProtectedRegions(masked, tokens);
      const nextMask = maskProtectedRegions(masked);
      masked = nextMask.masked;
      tokens = nextMask.tokens;
    }

    // 5. Critical values, years, strict conditions -> purple circle + soft highlight
    if (budget.remaining > 0) {
      masked = wrapRule(
        masked,
        /(^|[\s(«])((?:toujours|uniquement|impérativement|strictement positifs?|si et seulement si|19\d{2}[–-]19\d{2}|1[6-9]\d{2}|20\d{2}|AUG|UAA|UAG|UGA|\d+\s*%))/g,
        "circle",
        budget,
        "criticalTerms",
        "#c084fc"
      );
    }

    if (/<mark\b/i.test(masked)) {
      masked = restoreProtectedRegions(masked, tokens);
      const nextMask = maskProtectedRegions(masked);
      masked = nextMask.masked;
      tokens = nextMask.tokens;
    }

    // 6. Key bolded definitions / concepts -> sky-blue highlight
    if (budget.remaining > 0) {
      masked = masked.replace(/\*\*([^*\n]{3,48})\*\*/g, (full, inner) => {
        if (budget.remaining <= 0 || hasMaskPlaceholder(inner)) return full;
        if (/^(?:Initialisation|Hérédité|Conclusion)$/i.test(inner.trim())) {
          return full;
        }
        budget.remaining -= 1;
        return `**<mark data-role="definitions" type="highlight" color="#38bdf8">${inner}</mark>**`;
      });
    }

    return restoreProtectedRegions(masked, tokens);
  });

  return annotatedLines.join("\n");
}

export function autoAnnotateFlashcardDeck(
  deck: FlashcardDeck,
  enabled = true
): FlashcardDeck {
  if (!enabled) return deck;
  return {
    ...deck,
    cards: deck.cards.map((card) => ({
      ...card,
      front: /<mark\b/i.test(card.front)
        ? card.front
        : autoAnnotatePedagogicalContent(card.front, 2),
      back: /<mark\b/i.test(card.back)
        ? card.back
        : autoAnnotatePedagogicalContent(card.back, 4),
    })),
  };
}

export function autoAnnotateRevisionSheet(
  sheet: RevisionSheet,
  enabled = true
): RevisionSheet {
  if (!enabled) return sheet;
  return {
    ...sheet,
    summary: /<mark\b/i.test(sheet.summary)
      ? sheet.summary
      : autoAnnotatePedagogicalContent(sheet.summary, 3),
    sections: Array.isArray(sheet.sections)
      ? sheet.sections.map((sec) => ({
          ...sec,
          content: /<mark\b/i.test(sec.content)
            ? sec.content
            : autoAnnotatePedagogicalContent(sec.content, 5),
        }))
      : [],
    traps: Array.isArray(sheet.traps)
      ? sheet.traps.map((t) =>
          /<mark\b/i.test(t) ? t : autoAnnotatePedagogicalContent(t, 2)
        )
      : [],
  };
}

export function autoAnnotateQuizDeck(
  quiz: QuizDeck,
  enabled = true
): QuizDeck {
  if (!enabled) return quiz;
  return {
    ...quiz,
    questions: Array.isArray(quiz.questions)
      ? quiz.questions.map((q) => ({
          ...q,
          prompt: /<mark\b/i.test(q.prompt)
            ? q.prompt
            : autoAnnotatePedagogicalContent(q.prompt, 2),
          explanation: /<mark\b/i.test(q.explanation)
            ? q.explanation
            : autoAnnotatePedagogicalContent(q.explanation, 3),
          hint:
            q.hint && !/<mark\b/i.test(q.hint)
              ? autoAnnotatePedagogicalContent(q.hint, 2)
              : q.hint,
          trap:
            q.trap && !/<mark\b/i.test(q.trap)
              ? autoAnnotatePedagogicalContent(q.trap, 2)
              : q.trap,
        }))
      : [],
  };
}
