import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { GraphMode } from "./address";

export const FONT_SIZES = [11, 12, 13, 14, 16, 18, 20];
const TABS_MAX = 20;

interface PanelState {
  explorerOpen: boolean;
  explorerWidth: number;
  inspectorWidth: number;
  minimap: boolean;
  /** The graph view last chosen in each project. */
  graphViews: Record<string, GraphMode>;
  fontSize: number;
  wrapLines: boolean;
  /** Per project: the open source tabs in their order, and the files opened last, newest first. */
  tabs: Record<string, string[]>;
  recent: Record<string, string[]>;
  openTab: (repoId: string, fileId: string) => void;
  closeTab: (repoId: string, fileId: string) => void;
  noteFile: (repoId: string, fileId: string) => void;
  set: (change: Partial<Omit<PanelState, "set" | "openTab" | "closeTab" | "noteFile">>) => void;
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
      fontSize: 12,
      wrapLines: false,
      tabs: {},
      recent: {},
      openTab: (repoId, fileId) => set(({ tabs }) => {
        const open = tabs[repoId] ?? [];
        return open.includes(fileId) ? {} : { tabs: { ...tabs, [repoId]: [...open, fileId].slice(-TABS_MAX) } };
      }),
      closeTab: (repoId, fileId) => set(({ tabs }) => ({ tabs: { ...tabs, [repoId]: (tabs[repoId] ?? []).filter((id) => id !== fileId) } })),
      noteFile: (repoId, fileId) => set(({ recent }) => ({ recent: { ...recent, [repoId]: [fileId, ...(recent[repoId] ?? []).filter((id) => id !== fileId)].slice(0, 12) } })),
      set: (change) => set(change),
    }),
    { name: "unfold:panels" },
  ),
);
