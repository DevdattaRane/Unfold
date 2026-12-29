import type { Monaco } from "@monaco-editor/react";

/** The editor cannot use CSS variables, so read the same colors from index.css. */
export function defineEditorThemes(monaco: Monaco) {
  for (const theme of ["light", "dark"] as const) {
    const probe = document.createElement("div");
    probe.dataset.theme = theme;
    document.body.append(probe);
    const style = getComputedStyle(probe);
    // The build shortens #FFFFFF to #fff, which the editor rejects.
    const color = (name: string) => style.getPropertyValue(name).trim().replace(/^#(.)(.)(.)$/, "#$1$1$2$2$3$3");
    monaco.editor.defineTheme(`unfold-${theme}`, {
      base: theme === "dark" ? "vs-dark" : "vs",
      inherit: true,
      rules: [],
      colors: {
        "editor.background": color("--surface"),
        "editor.foreground": color("--text"),
        "editor.lineHighlightBackground": color("--surface-raised"),
        "editor.selectionBackground": color("--accent-soft"),
        "editorCursor.foreground": color("--accent"),
        "editorIndentGuide.background1": color("--border"),
        "editorIndentGuide.activeBackground1": color("--border-strong"),
        "editorLineNumber.foreground": color("--text-muted"),
        "editorLineNumber.activeForeground": color("--text"),
        focusBorder: color("--focus-ring"),
        // The colors of the editor for nested brackets are too pale on the marked line.
        "editorBracketHighlight.foreground1": color("--text"),
        "editorBracketHighlight.foreground2": color("--accent"),
        "editorBracketHighlight.foreground3": color("--info"),
      },
    });
    probe.remove();
  }
}
