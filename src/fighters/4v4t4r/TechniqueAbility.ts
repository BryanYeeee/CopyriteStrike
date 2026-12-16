import type { AbilityContext } from '../types';
import { GlideMove } from './air/GlideMove';
import { airSection } from './air/tuning';
import { ElementDispatcher, inertMove, type ElementMoves } from './elementMove';

export class TechniqueAbility extends ElementDispatcher {
  readonly id = '4v4t4r.technique';

  protected createMoves(ctx: AbilityContext): ElementMoves {
    const air = ctx.tuning.register(airSection, { owner: ctx.def.id });
    return {
      air: new GlideMove(ctx, air),
      water: inertMove('water'), earth: inertMove('earth'), fire: inertMove('fire'),
    };
  }
}
