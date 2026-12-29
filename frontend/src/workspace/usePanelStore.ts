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
  graphDirection: "right" | "down";
  /** The first graph view of a project. "auto" goes by its size. */
  startView: GraphMode | "auto";
  lessMotion: boolean;
  /** The graph view last chosen in each project. */
  graphViews: Record<string, GraphMode>;
  fontSize: number;
  wrapLines: boolean;
  /** Per project: the open source tabs in their order, and the files opened last, newest first. */
  tabs: Record<string, string[]>;
  recent: Record<string, string[]>;
  /** The first-time hint above the graph was closed or followed. */
  hintSeen: boolean;
  /** When each project was last opened in this browser. */
  opened: Record<string, number>;
  noteOpened: (repoId: string) => void;
  /** Drops what was kept about a deleted project. */
  forget: (repoId: string) => void;
  openTab: (repoId: string, fileId: string) => void;
  closeTab: (repoId: string, fileId: string) => void;
  noteFile: (repoId: string, fileId: string) => void;
  /** Puts everything back as in a new browser. */
  reset: () => void;
  set: (change: Partial<Omit<PanelState, "set" | "reset" | "openTab" | "closeTab" | "noteFile" | "noteOpened" | "forget">>) => void;
}

function without<T>(record: Record<string, T>, key: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([name]) => name !== key));
}

export const DEFAULTS = {
  explorerWidth: 260,
  inspectorWidth: 380,
  minimap: true,
  graphDirection: "right",
  startView: "auto",
  lessMotion: false,
  graphViews: {},
  fontSize: 12,
  wrapLines: false,
  tabs: {},
  recent: {},
  hintSeen: false,
  opened: {},
} satisfies Partial<PanelState>;

/** Panel choices, kept in this browser. */
export const usePanelStore = create<PanelState>()(
  persist(
    (set) => ({
      explorerOpen: window.innerWidth >= 1280,
      ...DEFAULTS,
      noteOpened: (repoId) => set(({ opened }) => ({ opened: { ...opened, [repoId]: Date.now() } })),
      forget: (repoId) => set(({ tabs, recent, opened, graphViews }) => ({
        tabs: without(tabs, repoId),
        recent: without(recent, repoId),
        opened: without(opened, repoId),
        graphViews: without(graphViews, repoId),
      })),
      openTab: (repoId, fileId) => set(({ tabs }) => {
        const open = tabs[repoId] ?? [];
        return open.includes(fileId) ? {} : { tabs: { ...tabs, [repoId]: [...open, fileId].slice(-TABS_MAX) } };
      }),
      closeTab: (repoId, fileId) => set(({ tabs }) => ({ tabs: { ...tabs, [repoId]: (tabs[repoId] ?? []).filter((id) => id !== fileId) } })),
      noteFile: (repoId, fileId) => set(({ recent }) => ({ recent: { ...recent, [repoId]: [fileId, ...(recent[repoId] ?? []).filter((id) => id !== fileId)].slice(0, 12) } })),
      reset: () => set({ explorerOpen: window.innerWidth >= 1280, ...DEFAULTS }),
      set: (change) => set(change),
    }),
    { name: "unfold:panels" },
  ),
);
