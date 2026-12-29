import { create } from "zustand";
import type { MapPlace, Repository } from "../types";

export interface GraphFilters {
  hiddenTypes: string[];
  hiddenRelations: string[];
  /** Only files whose path contains this text. */
  path: string;
  hideHubs: boolean;
  /** null follows the view: functions without connections are shown, files are not. */
  unconnected: boolean | null;
}

export const NO_FILTERS: GraphFilters = { hiddenTypes: [], hiddenRelations: [], path: "", hideHubs: false, unconnected: null };

interface AppState {
  repo: Repository | null;
  filters: GraphFilters;
  mapPlace: MapPlace;
  /** The text the search window starts with, or null when it is closed. */
  palette: string | null;
  setPalette: (query: string | null) => void;
  setRepo: (repo: Repository) => void;
  setFilters: (change: Partial<GraphFilters>) => void;
  setMapPlace: (place: MapPlace) => void;
}

export const useAppStore = create<AppState>((set) => ({
  repo: null,
  filters: NO_FILTERS,
  mapPlace: { projectKey: "", group: "", steps: [] },
  palette: null,
  setPalette: (palette) => set({ palette }),
  // Filters belong to one project, so another project starts without them.
  setRepo: (repo) => set((state) => (state.repo?.id === repo.id ? { repo } : { repo, filters: NO_FILTERS })),
  setFilters: (change) => set((state) => ({ filters: { ...state.filters, ...change } })),
  setMapPlace: (mapPlace) => set({ mapPlace }),
}));
