import type { FighterDefinition } from '../types';
import { MMAN_RULES } from './actionRules';
import { Dodge } from './dodge/Dodge';
import { Flight } from './flight';
import { LaserAbility } from './laser/LaserAbility';
import { MeteorAbility } from './meteor/MeteorAbility';
import { createMManPortrait, MManPresenter } from './MManPresenter';
import { MusicAbility } from './music/MusicAbility';
import { PunchAbility } from './punch/PunchAbility';
import { SkyBreakerAbility } from './skyBreaker/SkyBreakerAbility';
import { ZoomAbility } from './zoom/ZoomAbility';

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
  // The directional dodge replaces both rolls.
  capabilities: { sprint: true, slide: true, roll: false, airRoll: false },
  tuning: { ground: { runSpeed: 8, sprintSpeed: 11 }, air: { maxAirJumps: 0 } },
  // Order matters: zoom claims LMB while zooming, carrying or primed.
  abilities: {
    secondary: () => new ZoomAbility(),
    d1: () => new LaserAbility(),
    d2: () => new MeteorAbility(),
    d3: () => new SkyBreakerAbility(),
    d4: () => new MusicAbility(),
    primary: () => new PunchAbility(),
  },
  passives: [() => new Flight(), () => new Dodge()],
  actions: { rules: MMAN_RULES, busy: ['mman.dodge'] },
  createPortraitSubject: createMManPortrait,
  createPresenter: (ctx) => new MManPresenter(ctx),
};
