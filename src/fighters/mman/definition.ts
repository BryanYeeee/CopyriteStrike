import type { FighterDefinition } from '../types';
import { Flight } from './flight';
import { createMManPortrait, MManPresenter } from './MManPresenter';

// The rig scales uniformly from standingHeight.
const SCALE = 1.2;

export const mman: FighterDefinition = {
  id: 'mman',
  displayName: 'M-Man',
  ui: {
    accent: '#f3bd50', accent2: '#fff5da',
    portrait: { height: 1.94 * SCALE, distance: 1.94 * SCALE, background: '#8445cf' },
    decor: {
      corner: '<path class="b" d="M8 200V8H200M17 120V17H120M17 68L68 17M17 88L88 17"/>',
      edge: '<path class="b" d="M0 2H43L50 7L57 2H100M46 0L50 3L54 0"/>',
      node: '<path class="b" d="M1 12V2L7 8L13 2V12"/>',
      panel: '<path class="b" d="M4 65V4H65M4 38L38 4M4 49L49 4"/>',
      portraitFrame: '<path class="b" d="M2 24V2H24M76 2H98V24M2 76V98H24M76 98H98V76"/>',
      meterCap: '<path class="b" d="M0 5H40L55 20L40 35H0M30 5L45 20L30 35"/>',
    },
  },
  body: {
    radius: 0.46 * SCALE, standingHeight: 2.15 * SCALE,
    lowHeight: 1.05 * SCALE, tetherOrigin: 1.55 * SCALE,
  },
  capabilities: { sprint: true, slide: true, roll: true, airRoll: true },
  tuning: { air: { maxAirJumps: 0 } },
  abilities: {},
  passives: [() => new Flight()],
  createPortraitSubject: createMManPortrait,
  createPresenter: (ctx) => new MManPresenter(ctx),
};
