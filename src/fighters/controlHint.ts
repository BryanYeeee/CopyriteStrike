// What the HUD says Shift and Ctrl do (docs/gui.md §12): a module's word, else the movement
// state's, else the usual. Pure.
import type { AbilityModule, HintAction } from './types';

const USUAL: Record<HintAction, string> = { sprintDodge: 'Sprint / Roll', slide: 'Slide', jump: '' };

export function resolveHint(
  action: HintAction,
  modules: readonly Pick<AbilityModule, 'hint'>[],
  stateHints?: Partial<Record<HintAction, string>>,
): string {
  for (const module of modules) {
    const text = module.hint?.(action);
    if (text) return text;
  }
  return stateHints?.[action] ?? USUAL[action];
}
