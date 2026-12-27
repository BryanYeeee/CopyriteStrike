import type { FighterDefinition } from '../types';
import { FNJ_RULES } from './actionRules';
import { Arsenal } from './arsenal/Arsenal';
import { Curse } from './arsenal/Curse';
import { Combo } from './combo/Combo';
import { Duo } from './duo/Duo';
import { BLUE_J_BODY, F_BODY, SIZE } from './duo/formation';
import { HandVault } from './duo/HandVault';
import { Forms } from './forms/Forms';
import { HeavyMove } from './heavy/HeavyMove';
import { Special } from './special/Special';
import { suitPortrait } from './suit/suitPortrait';
import { DuoPresenter } from './view/DuoPresenter';
import { duoPortrait } from './view/portrait';

export const fnj: FighterDefinition = {
  id: 'fnj', displayName: 'F&J',
  body: { ...F_BODY, tetherOrigin: 1.5 * SIZE },
  capabilities: { sprint: true, slide: true, roll: true, airRoll: true },
  ui: {
    accent: '#49dbff', accent2: '#ffcb39', decor: null,
    selectionHeight: BLUE_J_BODY.standingHeight * 1.05,
    portrait: { height: 1.54, distance: 2.48, background: '#146c90', customPose: true },
  },
  forms: {
    suit: {
      ui: { accent: '#ffcb39', accent2: '#ff8a3d', decor: null, portrait: { height: 1.5, distance: 3.1, background: '#8a4a0c' } },
      createPortraitSubject: suitPortrait,
    },
  },
  // The shared air jump is only a soft catch; HandVault does the lifting.
  tuning: { air: { airJumpVelocity: 3 } },
  // Order matters: earlier modules claim later slots.
  abilities: {
    d1: () => new Duo(),
    d4: () => new Forms(),
    d3: () => new Special(),
    d2: () => new Arsenal(),
    secondary: () => new HeavyMove(),
    primary: () => new Combo(),
  },
  passives: [() => new HandVault(), () => new Curse()],
  actions: { rules: FNJ_RULES, busy: ['roll', 'airRoll'] },
  createPortraitSubject: duoPortrait,
  createPresenter: (ctx) => new DuoPresenter(ctx),
};
