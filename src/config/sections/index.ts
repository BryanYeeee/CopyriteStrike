import { combatSection } from '../../combat/tuning';
import { vfxSection } from '../../vfx/tuning';
import type { TuningStore } from '../TuningStore';
import { cameraSection } from './camera';
import { debugSection } from './debug';
import { graphicsSection } from './graphics';
import { inputSection } from './input';

export const COMMON_SECTIONS = [
  cameraSection, inputSection, graphicsSection, combatSection, vfxSection, debugSection,
];

/** Registers the common sections and returns their live value objects. */
export function registerCommonSections(store: TuningStore, options: { debugUrl: boolean }) {
  return {
    camera: store.register(cameraSection),
    input: store.register(inputSection),
    graphics: store.register(graphicsSection),
    combat: store.register(combatSection),
    vfx: store.register(vfxSection),
    debug: store.register(debugSection, { defaults: { showHud: options.debugUrl } }),
  };
}

export type CommonTuning = ReturnType<typeof registerCommonSections>;
