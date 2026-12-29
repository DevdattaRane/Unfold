import { Box, Boxes, FileCode, FileJson, Layout, Puzzle, Server, Settings, SquareFunction, Workflow, type LucideIcon } from "lucide-react";
import { createElement } from "react";
import { categoryColor } from "./categoryColor";

const ICONS: Record<string, LucideIcon> = {
  Component: Puzzle,
  Page: Layout,
  Store: Boxes,
  API: Server,
  Utility: Workflow,
  Schema: FileJson,
  Config: Settings,
  class: Box,
  function: SquareFunction,
  method: SquareFunction,
};

export function CategoryIcon({ category, size = 14 }: { category: string; size?: number }) {
  return createElement(ICONS[category] ?? FileCode, { size, color: categoryColor(category), className: "file-icon shrink-0", "aria-hidden": true });
}
