import { create } from "zustand";
import type { ChatMessage, MapPlace, Repository } from "../types";

interface AppState {
  repo: Repository | null;
  hiddenCategories: string[];
  mapPlace: MapPlace;
  conversations: Record<string, ChatMessage[]>;
  setRepo: (repo: Repository) => void;
  toggleCategory: (category: string) => void;
  resetFilters: () => void;
  setMapPlace: (place: MapPlace) => void;
  setConversation: (repoId: string, messages: ChatMessage[]) => void;
  clearConversation: (repoId: string) => void;
}

export const useAppStore = create<AppState>((set) => ({
  repo: null,
  hiddenCategories: [],
  mapPlace: { projectKey: "", group: "", steps: [] },
  conversations: {},
  // Filters belong to one project, so another project starts without them.
  setRepo: (repo) => set((state) => (state.repo?.id === repo.id ? { repo } : { repo, hiddenCategories: [] })),
  toggleCategory: (category) =>
    set((state) => ({
      hiddenCategories: state.hiddenCategories.includes(category)
        ? state.hiddenCategories.filter((item) => item !== category)
        : [...state.hiddenCategories, category],
    })),
  resetFilters: () => set({ hiddenCategories: [] }),
  setMapPlace: (mapPlace) => set({ mapPlace }),
  setConversation: (repoId, messages) =>
    set((state) => ({ conversations: { ...state.conversations, [repoId]: messages } })),
  clearConversation: (repoId) =>
    set((state) => {
      const conversations = { ...state.conversations };
      delete conversations[repoId];
      return { conversations };
    }),
}));
