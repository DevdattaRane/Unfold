import { usePanelStore } from "./usePanelStore";

/** How long the graph may move, in ms. 0 for people who asked for less motion, here or in their system. */
export const motion = () => (usePanelStore.getState().lessMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 300);
