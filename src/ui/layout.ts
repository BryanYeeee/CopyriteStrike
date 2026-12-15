// How big the HUD is drawn for a window (docs/gui.md §1). Pure.

/** The window size the HUD is laid out for at 1× (CSS px). */
const DESIGN_WIDTH = 1600;
const DESIGN_HEIGHT = 900;
const MIN_SCALE = 0.6;
const MAX_SCALE = 1.4;

export function hudScale(width: number, height: number, userScale: number): number {
  const fit = Math.min(width / DESIGN_WIDTH, height / DESIGN_HEIGHT);
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, fit * userScale));
}
