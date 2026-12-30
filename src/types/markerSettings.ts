import { useEffect, useState } from "react";
import type { MarkType } from "../components/ui/kokonut-marker-text";

export type MarkerRoleKey =
  | "definitions"
  | "steps"
  | "criticalTerms"
  | "conclusions"
  | "mistakes";

export type MarkerRoleAction = MarkType | "none";

export type MarkerPresetId =
  | "general"
  | "step_by_step"
  | "minimal"
  | "review"
  | "custom";

export interface MarkerStyleOption {
  enabled: boolean;
  color: string;
}

export interface MarkerSettingsConfig {
  enabled: boolean;
  presetId: MarkerPresetId;
  styles: Record<MarkType, MarkerStyleOption>;
  roles: Record<MarkerRoleKey, MarkerRoleAction>;
}

export const MARKER_SETTINGS_STORAGE_KEY = "xelup_marker_settings_v1";
export const MARKER_SETTINGS_UPDATED_EVENT = "xelup-marker-settings-updated";

export const MARK_TYPE_META: Record<
  MarkType,
  {
    label: string;
    shortDesc: string;
    defaultColor: string;
    swatches: string[];
  }
> = {
  highlight: {
    label: "Surligner",
    shortDesc: "Met en valeur les notions clés dans un halo fluide.",
    defaultColor: "#facc15",
    swatches: ["#facc15", "#38bdf8", "#a3e635", "#f472b6", "#fb923c"],
  },
  underline: {
    label: "Souligner",
    shortDesc: "Souligne d'un trait manuscrit les étapes et théorèmes.",
    defaultColor: "#f97316",
    swatches: ["#f97316", "#eab308", "#3b82f6", "#ec4899", "#14b8a6"],
  },
  circle: {
    label: "Entourer",
    shortDesc: "Entoure à la main les valeurs ou mots décisifs.",
    defaultColor: "#2563eb",
    swatches: ["#2563eb", "#8b5cf6", "#06b6d4", "#f97316", "#10b981"],
  },
  box: {
    label: "Encadrer",
    shortDesc: "Encadre les formules finales et conclusions à retenir.",
    defaultColor: "#16a34a",
    swatches: ["#16a34a", "#0ea5e9", "#8b5cf6", "#f59e0b", "#ef4444"],
  },
  strike: {
    label: "Barrer",
    shortDesc: "Barre proprement les erreurs fréquentes ou termes annulés.",
    defaultColor: "#dc2626",
    swatches: ["#dc2626", "#e11d48", "#f97316", "#64748b", "#9333ea"],
  },
};

export const MARKER_ROLE_HIGHLIGHT_COLORS: Record<MarkerRoleKey, string> = {
  definitions: "#38bdf8",
  steps: "#facc15",
  criticalTerms: "#c084fc",
  conclusions: "#34d399",
  mistakes: "#fb7185",
};

export const MARKER_ROLE_META: Record<
  MarkerRoleKey,
  {
    label: string;
    description: string;
  }
> = {
  definitions: {
    label: "Formules & notions associées",
    description: "Formules de cours, définitions et propriétés associées.",
  },
  steps: {
    label: "Démarche & étapes clés",
    description: "Méthode, étapes de calcul et raisonnement pas à pas.",
  },
  criticalTerms: {
    label: "Valeurs, signes & conditions clés",
    description: "Données critiques, unités et hypothèses d'application.",
  },
  conclusions: {
    label: "Résultats & réponses finales",
    description: "Résultat numérique, formule finale ou réponse exacte.",
  },
  mistakes: {
    label: "Erreurs à éviter & termes annulés",
    description: "Pièges fréquents, contre-exemples ou simplifications.",
  },
};

export const DEFAULT_MARKER_SETTINGS: MarkerSettingsConfig = {
  enabled: true,
  presetId: "general",
  styles: {
    highlight: { enabled: true, color: "#facc15" },
    underline: { enabled: true, color: "#f97316" },
    circle: { enabled: true, color: "#a855f7" },
    box: { enabled: true, color: "#16a34a" },
    strike: { enabled: true, color: "#dc2626" },
  },
  roles: {
    definitions: "highlight",
    steps: "highlight",
    criticalTerms: "circle",
    conclusions: "box",
    mistakes: "strike",
  },
};

export const MARKER_PRESETS: Record<
  Exclude<MarkerPresetId, "custom">,
  {
    label: string;
    description: string;
    config: Omit<MarkerSettingsConfig, "presetId" | "styles"> & {
      enabledStyles: Record<MarkType, boolean>;
    };
  }
> = {
  general: {
    label: "Explication générale",
    description:
      "Couleurs pédagogiques distinctes : formules en bleu, démarche en jaune, données en violet et résultat encadré en vert.",
    config: {
      enabled: true,
      enabledStyles: {
        highlight: true,
        underline: true,
        circle: true,
        box: true,
        strike: true,
      },
      roles: {
        definitions: "highlight",
        steps: "highlight",
        criticalTerms: "circle",
        conclusions: "box",
        mistakes: "strike",
      },
    },
  },
  step_by_step: {
    label: "Résolution pas à pas",
    description:
      "Idéal pour les exercices : formule surlignée en bleu, chaque étape en jaune/doré, résultat encadré et surligné en vert.",
    config: {
      enabled: true,
      enabledStyles: {
        highlight: true,
        underline: true,
        circle: true,
        box: true,
        strike: true,
      },
      roles: {
        definitions: "highlight",
        steps: "highlight",
        criticalTerms: "circle",
        conclusions: "box",
        mistakes: "strike",
      },
    },
  },
  minimal: {
    label: "Essentiel (Surligner & Encadrer)",
    description:
      "Style sobre limité au surlignage des points clés et à l'encadrement des réponses finales.",
    config: {
      enabled: true,
      enabledStyles: {
        highlight: true,
        underline: false,
        circle: false,
        box: true,
        strike: false,
      },
      roles: {
        definitions: "highlight",
        steps: "none",
        criticalTerms: "highlight",
        conclusions: "box",
        mistakes: "none",
      },
    },
  },
  review: {
    label: "Correction & Pièges",
    description:
      "Met l'accent sur les erreurs barrées, la correction soulignée et la règle encadrée.",
    config: {
      enabled: true,
      enabledStyles: {
        highlight: false,
        underline: true,
        circle: true,
        box: true,
        strike: true,
      },
      roles: {
        definitions: "underline",
        steps: "underline",
        criticalTerms: "circle",
        conclusions: "box",
        mistakes: "strike",
      },
    },
  },
};

const VALID_HEX_RE = /^#[0-9a-fA-F]{6}$/;
const VALID_MARK_TYPES = new Set<MarkType>([
  "highlight",
  "underline",
  "circle",
  "box",
  "strike",
]);
const VALID_ROLE_ACTIONS = new Set<MarkerRoleAction>([
  "highlight",
  "underline",
  "circle",
  "box",
  "strike",
  "none",
]);

export function sanitizeMarkerSettings(
  raw: Partial<MarkerSettingsConfig> | null | undefined
): MarkerSettingsConfig {
  if (!raw || typeof raw !== "object") {
    return DEFAULT_MARKER_SETTINGS;
  }

  const presetId: MarkerPresetId =
    raw.presetId &&
    ["general", "step_by_step", "minimal", "review", "custom"].includes(
      raw.presetId
    )
      ? raw.presetId
      : "general";

  const styles: Record<MarkType, MarkerStyleOption> = {
    highlight: { ...DEFAULT_MARKER_SETTINGS.styles.highlight },
    underline: { ...DEFAULT_MARKER_SETTINGS.styles.underline },
    circle: { ...DEFAULT_MARKER_SETTINGS.styles.circle },
    box: { ...DEFAULT_MARKER_SETTINGS.styles.box },
    strike: { ...DEFAULT_MARKER_SETTINGS.styles.strike },
  };

  if (raw.styles && typeof raw.styles === "object") {
    for (const key of VALID_MARK_TYPES) {
      const entry = raw.styles[key];
      if (entry && typeof entry === "object") {
        styles[key] = {
          enabled:
            typeof entry.enabled === "boolean"
              ? entry.enabled
              : DEFAULT_MARKER_SETTINGS.styles[key].enabled,
          color:
            typeof entry.color === "string" && VALID_HEX_RE.test(entry.color)
              ? entry.color
              : DEFAULT_MARKER_SETTINGS.styles[key].color,
        };
      }
    }
  }

  const roles: Record<MarkerRoleKey, MarkerRoleAction> = {
    ...DEFAULT_MARKER_SETTINGS.roles,
  };
  if (raw.roles && typeof raw.roles === "object") {
    (Object.keys(DEFAULT_MARKER_SETTINGS.roles) as MarkerRoleKey[]).forEach(
      (roleKey) => {
        const val = raw.roles?.[roleKey];
        if (val && VALID_ROLE_ACTIONS.has(val)) {
          roles[roleKey] = val;
        }
      }
    );
  }

  return {
    enabled:
      typeof raw.enabled === "boolean"
        ? raw.enabled
        : DEFAULT_MARKER_SETTINGS.enabled,
    presetId,
    styles,
    roles,
  };
}

export function loadMarkerSettings(): MarkerSettingsConfig {
  if (typeof window === "undefined") {
    return DEFAULT_MARKER_SETTINGS;
  }
  try {
    const raw = window.localStorage.getItem(MARKER_SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_MARKER_SETTINGS;
    return sanitizeMarkerSettings(
      JSON.parse(raw) as Partial<MarkerSettingsConfig>
    );
  } catch {
    return DEFAULT_MARKER_SETTINGS;
  }
}

export function saveMarkerSettings(
  next: MarkerSettingsConfig
): MarkerSettingsConfig {
  const clean = sanitizeMarkerSettings(next);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        MARKER_SETTINGS_STORAGE_KEY,
        JSON.stringify(clean)
      );
      window.dispatchEvent(new CustomEvent(MARKER_SETTINGS_UPDATED_EVENT));
    } catch {
      // ignore storage errors
    }
  }
  return clean;
}

export function applyMarkerPreset(
  current: MarkerSettingsConfig,
  presetId: Exclude<MarkerPresetId, "custom">
): MarkerSettingsConfig {
  const preset = MARKER_PRESETS[presetId];
  return {
    enabled: preset.config.enabled,
    presetId,
    styles: {
      highlight: {
        ...current.styles.highlight,
        enabled: preset.config.enabledStyles.highlight,
      },
      underline: {
        ...current.styles.underline,
        enabled: preset.config.enabledStyles.underline,
      },
      circle: {
        ...current.styles.circle,
        enabled: preset.config.enabledStyles.circle,
      },
      box: {
        ...current.styles.box,
        enabled: preset.config.enabledStyles.box,
      },
      strike: {
        ...current.styles.strike,
        enabled: preset.config.enabledStyles.strike,
      },
    },
    roles: { ...preset.config.roles },
  };
}

export function useMarkerSettings(): MarkerSettingsConfig {
  const [settings, setSettings] = useState<MarkerSettingsConfig>(() =>
    loadMarkerSettings()
  );

  useEffect(() => {
    const sync = () => setSettings(loadMarkerSettings());
    window.addEventListener(MARKER_SETTINGS_UPDATED_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(MARKER_SETTINGS_UPDATED_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  return settings;
}
