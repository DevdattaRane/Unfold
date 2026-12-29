import { create } from "zustand";
import { persist } from "zustand/middleware";

interface PanelState {
  explorerOpen: boolean;
  explorerWidth: number;
  inspectorWidth: number;
  set: (change: Partial<Omit<PanelState, "set">>) => void;
}

/** Panel choices, kept in this browser. */
export const usePanelStore = create<PanelState>()(
  persist(
    (set) => ({
      explorerOpen: window.innerWidth >= 1280,
      explorerWidth: 260,
      inspectorWidth: 380,
      set: (change) => set(change),
    }),
    { name: "unfold:panels" },
  ),
);
