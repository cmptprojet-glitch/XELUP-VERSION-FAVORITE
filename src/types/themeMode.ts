export type ColorThemeMode = "light" | "dark";

export const THEME_MODE_STORAGE_KEY = "xelup_theme_mode_v1";

export function loadStoredThemeMode(): ColorThemeMode {
  try {
    const raw = localStorage.getItem(THEME_MODE_STORAGE_KEY);
    if (raw === "light" || raw === "dark") {
      return raw;
    }
  } catch {}
  return "dark";
}
