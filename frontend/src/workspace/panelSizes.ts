export const RAIL_WIDTH = 64;
export const EXPLORER_MIN = 200;
export const EXPLORER_MAX = 480;
export const INSPECTOR_MIN = 320;
const MAIN_MIN = 360;

const clamp = (value: number, min: number, max: number) => Math.round(Math.max(min, Math.min(value, max)));

export interface PanelSizes {
  /** false: there is no room beside the main area, so the panel lies on top of it. */
  explorerBeside: boolean;
  inspectorBeside: boolean;
  explorer: number;
  inspector: number;
  explorerMax: number;
  inspectorMax: number;
}

/** Fits the side panels into the window and always keeps the main area usable. */
export function panelSizes(
  windowWidth: number,
  wanted: { explorerOpen: boolean; explorer: number; inspectorOpen: boolean; inspector: number },
): PanelSizes {
  const explorerBeside = windowWidth >= 1024;
  const inspectorBeside = windowWidth >= 768;
  const room = windowWidth - RAIL_WIDTH - MAIN_MIN;
  const inspectorMax = Math.max(INSPECTOR_MIN, room - (explorerBeside && wanted.explorerOpen ? EXPLORER_MIN : 0));
  const inspector = clamp(wanted.inspector, INSPECTOR_MIN, inspectorMax);
  const explorerMax = clamp(room - (inspectorBeside && wanted.inspectorOpen ? inspector : 0), EXPLORER_MIN, EXPLORER_MAX);
  const explorer = clamp(wanted.explorer, EXPLORER_MIN, explorerMax);
  return { explorerBeside, inspectorBeside, explorer, inspector, explorerMax, inspectorMax };
}
