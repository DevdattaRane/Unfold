import { useLayoutEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { parsePreference, resolveTheme, THEME_STORAGE_KEY, type ThemePreference } from "./theme";
import { ThemeContext } from "./ThemeContext";

const systemDark = window.matchMedia("(prefers-color-scheme: dark)");

function onSystemChange(notify: () => void) {
  systemDark.addEventListener("change", notify);
  return () => systemDark.removeEventListener("change", notify);
}

function savedPreference(): ThemePreference {
  try {
    return parsePreference(localStorage.getItem(THEME_STORAGE_KEY));
  } catch (error) {
    console.warn("Could not read theme preference from localStorage.", error);
    return "system";
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState(savedPreference);
  const theme = resolveTheme(preference, useSyncExternalStore(onSystemChange, () => systemDark.matches));

  useLayoutEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  const setPreference = (next: ThemePreference) => {
    setPreferenceState(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch (error) {
      console.warn("Could not save theme preference to localStorage.", error);
    }
  };

  return (
    <ThemeContext.Provider value={{ theme, preference, setPreference }}>
      {children}
    </ThemeContext.Provider>
  );
}
