import type { FighterDefinition } from '../types';
import { DoubleControl } from './DoubleControl';
import { BLUE_J_BODY, F_HEIGHT } from './formation';
import { DuoPresenter, duoPortrait } from './DuoPresenter';

export const fnj: FighterDefinition = {
  id: 'fnj', displayName: 'F&J',
  body: { radius: 0.4, standingHeight: F_HEIGHT, lowHeight: 1, tetherOrigin: 1.5 },
  capabilities: { sprint: true, slide: true, roll: true, airRoll: true },
  ui: {
    accent: '#49dbff', accent2: '#ffcb39', decor: null,
    selectionHeight: BLUE_J_BODY.standingHeight * 1.05,
    portrait: { height: 1.54, distance: 2.48, background: '#146c90', customPose: true },
  },
  abilities: { primary: () => new DoubleControl() },
  createPortraitSubject: duoPortrait,
  createPresenter: ctx => new DuoPresenter(ctx),
};
