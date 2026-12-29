export type Theme = "light" | "dark";
export type ThemePreference = "system" | Theme;

// index.html reads the same key before the app starts, so the first paint has the right theme.
export const THEME_STORAGE_KEY = "unfold-theme";

export function parsePreference(saved: string | null): ThemePreference {
  return saved === "light" || saved === "dark" ? saved : "system";
}

export function resolveTheme(preference: ThemePreference, systemIsDark: boolean): Theme {
  if (preference !== "system") return preference;
  return systemIsDark ? "dark" : "light";
}
