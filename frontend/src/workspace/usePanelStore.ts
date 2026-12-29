import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { GraphMode } from "./address";

interface PanelState {
  explorerOpen: boolean;
  explorerWidth: number;
  inspectorWidth: number;
  minimap: boolean;
  /** The graph view last chosen in each project. */
  graphViews: Record<string, GraphMode>;
  set: (change: Partial<Omit<PanelState, "set">>) => void;
}

/** Panel choices, kept in this browser. */
export const usePanelStore = create<PanelState>()(
  persist(
    (set) => ({
      explorerOpen: window.innerWidth >= 1280,
      explorerWidth: 260,
      inspectorWidth: 380,
      minimap: true,
      graphViews: {},
      set: (change) => set(change),
    }),
    { name: "unfold:panels" },
  ),
);
