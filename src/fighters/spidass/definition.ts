import type { FighterDefinition } from '../types';
import { SpidassPresenter } from './SpidassPresenter';
import { WebSwingAbility } from './webSwing/WebSwingAbility';

export const spidass: FighterDefinition = {
  id: 'spidass',
  displayName: 'Spidass',
  body: { radius: 0.35, standingHeight: 1.8, lowHeight: 0.9, tetherOrigin: 1.35 },
  capabilities: { sprint: true, slide: true, roll: true },
  tuning: {
    ground: {
      runSpeed: 9, sprintSpeed: 16, groundAccel: 70, sprintAccel: 25, groundDecel: 50,
      groundTurnGrip: 90, rotationSpeed: 900,
    },
    air: { jumpVelocity: 15, airJumpVelocity: 13, airJumpBoost: 3 },
    slide: { slideEntryBoost: 5, slideBoostMaxSpeed: 22, slideJumpVelocity: 13 },
    roll: { rollSpeed: 14, rollDuration: 0.38 },
  },
  abilities: { secondary: () => new WebSwingAbility() },
  createPresenter: (ctx) => new SpidassPresenter(ctx),
};
