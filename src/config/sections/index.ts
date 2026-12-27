import { combatSection } from '../../combat/tuning';
import { uiSection } from '../../ui/tuning';
import { vfxSection } from '../../vfx/tuning';
import type { TuningStore } from '../TuningStore';
import { cameraSection } from './camera';
import { debugSection } from './debug';
import { graphicsSection, type GraphicsTuning } from './graphics';
import { inputSection } from './input';

export const COMMON_SECTIONS = [
  cameraSection, inputSection, graphicsSection, combatSection, vfxSection, uiSection,
  debugSection,
];

/** Registers the common sections and returns their live value objects. */
export function registerCommonSections(store: TuningStore, options: {
  debugUrl: boolean;
  graphics?: Partial<GraphicsTuning>;
  colosseum?: boolean;
}) {
  return {
    camera: store.register(cameraSection),
    input: store.register(inputSection),
    graphics: store.register(graphicsSection, { defaults: options.graphics }),
    combat: store.register(combatSection, {
      defaults: options.colosseum ? { enemies: true, arenaEnemies: 'Horde' } : undefined,
    }),
    vfx: store.register(vfxSection),
    ui: store.register(uiSection),
    debug: store.register(debugSection, { defaults: { showHud: options.debugUrl } }),
  };
}

export type CommonTuning = ReturnType<typeof registerCommonSections>;
