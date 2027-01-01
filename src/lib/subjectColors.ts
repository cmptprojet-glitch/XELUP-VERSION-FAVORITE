/**
 * Shared persistent subject color palette.
 * Keeps every subject visually distinct across Tableaux, Flashcards, Quiz,
 * Schedule, and Overview widgets regardless of the active platform theme
 * (including Monochrome).
 */

export interface SubjectColorToken {
  label: string;
  hex: string;
  lightHex: string;
  rgb: string;
  softBg: string;
  border: string;
}

const KNOWN_SUBJECT_COLORS: Array<{
  pattern: RegExp;
  token: SubjectColorToken;
}> = [
  {
    pattern: /^épingl|epingle/i,
    token: {
      label: "Épinglés",
      hex: "#fbbf24",
      lightHex: "#b45309",
      rgb: "251, 191, 36",
      softBg: "rgba(251, 191, 36, 0.14)",
      border: "rgba(251, 191, 36, 0.36)",
    },
  },
  {
    pattern: /math|alg[èe]br|g[ée]om|analys|probab|stat|calcul|fonction|int[ée]gr|d[ée]riv/i,
    token: {
      label: "Mathématiques",
      hex: "#38bdf8",
      lightHex: "#0369a1",
      rgb: "56, 189, 248",
      softBg: "rgba(56, 189, 248, 0.14)",
      border: "rgba(56, 189, 248, 0.36)",
    },
  },
  {
    pattern: /physique[- ]chimi|pc\b/i,
    token: {
      label: "Physique-Chimie",
      hex: "#a78bfa",
      lightHex: "#6d28d9",
      rgb: "167, 139, 250",
      softBg: "rgba(167, 139, 250, 0.14)",
      border: "rgba(167, 139, 250, 0.36)",
    },
  },
  {
    pattern: /physiq|m[ée]caniq|optiq|[ée]lectri|thermodyn|onde|quant|newton|force/i,
    token: {
      label: "Physique",
      hex: "#a78bfa",
      lightHex: "#6d28d9",
      rgb: "167, 139, 250",
      softBg: "rgba(167, 139, 250, 0.14)",
      border: "rgba(167, 139, 250, 0.36)",
    },
  },
  {
    pattern: /chimi|mol[ée]cul|smiles|titrage|acido[- ]basiq|est[ée]r|alcane|alcool|r[ée]action|atome/i,
    token: {
      label: "Chimie",
      hex: "#a78bfa",
      lightHex: "#6d28d9",
      rgb: "167, 139, 250",
      softBg: "rgba(167, 139, 250, 0.14)",
      border: "rgba(167, 139, 250, 0.36)",
    },
  },
  {
    pattern: /\bsvt\b|biolog|g[ée]olog|cellul|g[ée]n[ée]tiq|adn|immun|neuro|écolog/i,
    token: {
      label: "SVT",
      hex: "#4ade80",
      lightHex: "#15803d",
      rgb: "74, 222, 128",
      softBg: "rgba(74, 222, 128, 0.14)",
      border: "rgba(74, 222, 128, 0.36)",
    },
  },
  {
    pattern: /philosoph|philo|kant|platon|aristote|descartes|nietzsche|moral|conscienc/i,
    token: {
      label: "Philosophie",
      hex: "#c084fc",
      lightHex: "#7e22ce",
      rgb: "192, 132, 252",
      softBg: "rgba(192, 132, 252, 0.14)",
      border: "rgba(192, 132, 252, 0.36)",
    },
  },
  {
    pattern: /histoire[- ]g[ée]o|hg\b/i,
    token: {
      label: "Histoire-Géographie",
      hex: "#fb923c",
      lightHex: "#c2410c",
      rgb: "251, 146, 60",
      softBg: "rgba(251, 146, 60, 0.14)",
      border: "rgba(251, 146, 60, 0.36)",
    },
  },
  {
    pattern: /histoire|guerre|si[èe]cle|r[ée]volution|antiquit/i,
    token: {
      label: "Histoire",
      hex: "#f97316",
      lightHex: "#c2410c",
      rgb: "249, 115, 22",
      softBg: "rgba(249, 115, 22, 0.14)",
      border: "rgba(249, 115, 22, 0.36)",
    },
  },
  {
    pattern: /g[ée]ograph|carte|climat|mondialis|territoire/i,
    token: {
      label: "Géographie",
      hex: "#eab308",
      lightHex: "#a16207",
      rgb: "234, 179, 8",
      softBg: "rgba(234, 179, 8, 0.14)",
      border: "rgba(234, 179, 8, 0.36)",
    },
  },
  {
    pattern: /fran[çc]ais|litt[ée]rat|roman|po[ée]sie|dissert|commentair|lettres/i,
    token: {
      label: "Français",
      hex: "#fb7185",
      lightHex: "#be123c",
      rgb: "251, 113, 133",
      softBg: "rgba(251, 113, 133, 0.14)",
      border: "rgba(251, 113, 133, 0.36)",
    },
  },
  {
    pattern: /anglais|english/i,
    token: {
      label: "Anglais",
      hex: "#f472b6",
      lightHex: "#be185d",
      rgb: "244, 114, 182",
      softBg: "rgba(244, 114, 182, 0.14)",
      border: "rgba(244, 114, 182, 0.36)",
    },
  },
  {
    pattern: /espagnol|deutsch|allemand|italien|langue/i,
    token: {
      label: "Langues",
      hex: "#a78bfa",
      lightHex: "#6d28d9",
      rgb: "167, 139, 250",
      softBg: "rgba(167, 139, 250, 0.14)",
      border: "rgba(167, 139, 250, 0.36)",
    },
  },
  {
    pattern: /\bnsi\b|info|algo|python|code|num[ée]riq|prog/i,
    token: {
      label: "NSI / Informatique",
      hex: "#22d3ee",
      lightHex: "#0e7490",
      rgb: "34, 211, 238",
      softBg: "rgba(34, 211, 238, 0.14)",
      border: "rgba(34, 211, 238, 0.36)",
    },
  },
  {
    pattern: /\bses\b|[ée]conom|sociolog/i,
    token: {
      label: "SES",
      hex: "#f59e0b",
      lightHex: "#b45309",
      rgb: "245, 158, 11",
      softBg: "rgba(245, 158, 11, 0.14)",
      border: "rgba(245, 158, 11, 0.36)",
    },
  },
];

const FALLBACK_PALETTES: SubjectColorToken[] = [
  {
    label: "Général",
    hex: "#38bdf8",
    lightHex: "#0369a1",
    rgb: "56, 189, 248",
    softBg: "rgba(56, 189, 248, 0.14)",
    border: "rgba(56, 189, 248, 0.36)",
  },
  {
    label: "Général",
    hex: "#a78bfa",
    lightHex: "#6d28d9",
    rgb: "167, 139, 250",
    softBg: "rgba(167, 139, 250, 0.14)",
    border: "rgba(167, 139, 250, 0.36)",
  },
  {
    label: "Général",
    hex: "#34d399",
    lightHex: "#047857",
    rgb: "52, 211, 153",
    softBg: "rgba(52, 211, 153, 0.14)",
    border: "rgba(52, 211, 153, 0.36)",
  },
  {
    label: "Général",
    hex: "#fb923c",
    lightHex: "#c2410c",
    rgb: "251, 146, 60",
    softBg: "rgba(251, 146, 60, 0.14)",
    border: "rgba(251, 146, 60, 0.36)",
  },
  {
    label: "Général",
    hex: "#f472b6",
    lightHex: "#be185d",
    rgb: "244, 114, 182",
    softBg: "rgba(244, 114, 182, 0.14)",
    border: "rgba(244, 114, 182, 0.36)",
  },
  {
    label: "Général",
    hex: "#22d3ee",
    lightHex: "#0e7490",
    rgb: "34, 211, 238",
    softBg: "rgba(34, 211, 238, 0.14)",
    border: "rgba(34, 211, 238, 0.36)",
  },
];

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** Returns a stable, theme-independent color token for any subject name. */
export function getSubjectColor(subjectName: string): SubjectColorToken {
  const clean = (subjectName || "").trim();
  if (!clean) return FALLBACK_PALETTES[0];
  for (const entry of KNOWN_SUBJECT_COLORS) {
    if (entry.pattern.test(clean)) {
      return { ...entry.token, label: clean };
    }
  }
  const pick = FALLBACK_PALETTES[hashString(clean.toLowerCase()) % FALLBACK_PALETTES.length];
  return { ...pick, label: clean };
}

/** Infers a clean subject rubrique name from a tableau category/prompt/response. */
export function inferTableauSubject(
  category: string,
  prompt = "",
  text = ""
): string {
  const cat = (category || "").trim();
  const combined = `${cat} ${prompt} ${text}`.toLowerCase();

  if (/math|alg[èe]br|g[ée]om|analys|probab|stat|calcul|int[ée]gr|d[ée]riv|fonction|suite|vecteur/.test(combined)) {
    return "Mathématiques";
  }
  if (/chimi|mol[ée]cul|smiles|titrage|acido[- ]basiq|acide\s+carboxyl|couple\s+acide|est[ée]r|alcane|alcool|r[ée]action|enthalp/.test(combined)) {
    return "Chimie";
  }
  if (/physiq|m[ée]caniq|optiq|[ée]lectri|thermodyn|onde|quant|newton|force|circuit|cin[ée]matiq/.test(combined)) {
    return "Physique";
  }
  if (/\bsvt\b|biolog|g[ée]olog|cellul|g[ée]n[ée]tiq|adn|immun|neuro/.test(combined)) {
    return "SVT";
  }
  if (/philosoph|philo|kant|platon|aristote|descartes|nietzsche|moral|conscienc/.test(combined)) {
    return "Philosophie";
  }
  if (/histoire[- ]g[ée]o/.test(combined)) {
    return "Histoire-Géographie";
  }
  if (/histoire|guerre|si[èe]cle|r[ée]volution/.test(combined)) {
    return "Histoire";
  }
  if (/g[ée]ograph|climat|mondialis|territoire/.test(combined)) {
    return "Géographie";
  }
  if (/fran[çc]ais|litt[ée]rat|roman|po[ée]sie|lettres|humanit/.test(combined)) {
    return "Français";
  }
  if (/anglais|english/.test(combined)) {
    return "Anglais";
  }
  if (/\bnsi\b|info|algo|python|code|num[ée]riq/.test(combined)) {
    return "NSI";
  }
  if (/\bses\b|[ée]conom|sociolog/.test(combined)) {
    return "SES";
  }
  // If user or AI assigned a custom meaningful category, preserve it cleanly as its own rubrique!
  if (cat && !/^(g[ée]n[ée]ral|tableau|sciences?|autre|note)$/i.test(cat)) {
    return cat.charAt(0).toUpperCase() + cat.slice(1);
  }
  return "Physique";
}
