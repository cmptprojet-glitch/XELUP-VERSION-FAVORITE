export type SidebarThemePresetId =
  | "orange"
  | "monochrome"
  | "cobalt"
  | "violet"
  | "emerald"
  | "custom";

export interface SidebarThemeConfig {
  presetId: SidebarThemePresetId;
  customHex: string;
}

export interface SidebarThemePalette {
  id: SidebarThemePresetId;
  label: string;
  description: string;
  edgeRgb: string;
  hotRgb: string;
  deepRgb: string;
  hex: string;
  isGlowAnimated: boolean;
}

export const SIDEBAR_THEME_PRESETS: Record<
  Exclude<SidebarThemePresetId, "custom">,
  SidebarThemePalette
> = {
  orange: {
    id: "orange",
    label: "Safelight Orange",
    description: "Lueur ambrée interne, halo animé et transitions fluides",
    edgeRgb: "255 138 76",
    hotRgb: "255 214 150",
    deepRgb: "214 56 40",
    hex: "#ff8a4c",
    isGlowAnimated: true,
  },
  monochrome: {
    id: "monochrome",
    label: "Noir Monochrome",
    description: "Verre fumé neutre noir et blanc haute sobriété",
    edgeRgb: "237 237 239",
    hotRgb: "255 255 255",
    deepRgb: "110 110 118",
    hex: "#ededef",
    isGlowAnimated: false,
  },
  cobalt: {
    id: "cobalt",
    label: "Bleu Cobalt",
    description: "Accentuation bleu ciel et verre sombre",
    edgeRgb: "56 189 248",
    hotRgb: "186 230 253",
    deepRgb: "2 132 199",
    hex: "#38bdf8",
    isGlowAnimated: false,
  },
  violet: {
    id: "violet",
    label: "Violet Améthyste",
    description: "Accentuation violette douce sur fond noir",
    edgeRgb: "167 139 250",
    hotRgb: "221 214 254",
    deepRgb: "109 40 217",
    hex: "#a78bfa",
    isGlowAnimated: false,
  },
  emerald: {
    id: "emerald",
    label: "Émeraude",
    description: "Accentuation vert émeraude et contraste net",
    edgeRgb: "52 211 153",
    hotRgb: "167 243 208",
    deepRgb: "5 150 105",
    hex: "#34d399",
    isGlowAnimated: false,
  },
};

export function hexToSpaceRgb(hex: string): string {
  const clean = hex.trim().replace(/^#/, "");
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return `${r} ${g} ${b}`;
    }
  }
  return "255 138 76";
}

export function resolveSidebarTheme(
  config: SidebarThemeConfig
): SidebarThemePalette {
  if (config.presetId === "custom") {
    const rgb = hexToSpaceRgb(config.customHex);
    return {
      id: "custom",
      label: "Personnalisée",
      description: `Couleur sur mesure (${config.customHex.toUpperCase()})`,
      edgeRgb: rgb,
      hotRgb: rgb,
      deepRgb: rgb,
      hex: config.customHex,
      isGlowAnimated: false,
    };
  }
  return SIDEBAR_THEME_PRESETS[config.presetId];
}

export function getThemeActionColors(
  palette: SidebarThemePalette,
  mode: "light" | "dark"
): {
  accentHex: string;
  buttonBg: string;
  buttonText: string;
  edgeCss: string;
} {
  const isMono = palette.id === "monochrome";
  const isLight = mode === "light";
  const edgeCss = isMono
    ? isLight
      ? "18, 20, 26"
      : "237, 237, 239"
    : palette.edgeRgb.replace(/ /g, ",");

  if (isMono) {
    return {
      accentHex: isLight ? "#12141a" : "#ededef",
      buttonBg: isLight ? "#12141a" : "#ffffff",
      buttonText: isLight ? "#ffffff" : "#111216",
      edgeCss,
    };
  }

  return {
    accentHex: palette.hex,
    buttonBg: palette.hex,
    buttonText: "#ffffff",
    edgeCss,
  };
}

