import type { AbilityContext } from '../types';
import { GlideMove } from './air/GlideMove';
import { LightningMove } from './fire/LightningMove';
import { ElementDispatcher, inertMove, type ElementMoves } from './elementMove';
import { selection } from './ElementSelection';

export class TechniqueAbility extends ElementDispatcher {
  readonly id = '4v4t4r.technique';

  protected createMoves(ctx: AbilityContext): ElementMoves {
    return {
      air: new GlideMove(ctx, selection(ctx).air),
      water: inertMove('water'), earth: inertMove('earth'), fire: new LightningMove(ctx),
    };
  }
}
