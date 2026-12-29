// The file types the backend assigns. Symbols (class, function, method) use the last color.
const COLORS: Record<string, string> = {
  Component: "var(--file-component)",
  Page: "var(--file-page)",
  API: "var(--file-api)",
  Config: "var(--file-config)",
  Store: "var(--file-data)",
  Schema: "var(--file-data)",
};

export function categoryColor(category: string) {
  return COLORS[category] ?? "var(--file-other)";
}
