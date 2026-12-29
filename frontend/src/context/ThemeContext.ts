import { createContext, useContext } from "react";
import type { Theme, ThemePreference } from "./theme";

export interface ThemeContextValue {
  /** The theme on screen. */
  theme: Theme;
  /** What the user chose. */
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
}

export const ThemeContext = createContext<ThemeContextValue | null>(null);

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}
