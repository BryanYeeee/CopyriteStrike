import type { FighterDefinition } from '../types';
import { FNJ_RULES } from './actionRules';
import { Arsenal } from './arsenal/Arsenal';
import { Combo } from './combo/Combo';
import { Duo } from './duo/Duo';
import { F_HEIGHT } from './duo/formation';
import { Forms } from './forms/Forms';
import { HeavyMove } from './heavy/HeavyMove';
import { Special } from './special/Special';
import { DuoPresenter } from './view/DuoPresenter';
import { duoPortrait } from './view/portrait';

export const fnj: FighterDefinition = {
  id: 'fnj', displayName: 'F&J',
  body: { radius: 0.4, standingHeight: F_HEIGHT, lowHeight: 1, tetherOrigin: 1.5 },
  capabilities: { sprint: true, slide: true, roll: true, airRoll: true },
  ui: {
    accent: '#ff8a4c', accent2: '#63e6be', decor: null,
    selectionHeight: F_HEIGHT * 1.15,
    portrait: { height: 1.56, distance: 2.85, background: '#3b3565', customPose: true },
  },
  // Order matters: earlier modules claim later slots.
  abilities: {
    d1: () => new Duo(),
    d4: () => new Forms(),
    d3: () => new Special(),
    d2: () => new Arsenal(),
    secondary: () => new HeavyMove(),
    primary: () => new Combo(),
  },
  actions: { rules: FNJ_RULES, busy: ['roll', 'airRoll'] },
  createPortraitSubject: duoPortrait,
  createPresenter: (ctx) => new DuoPresenter(ctx),
};
