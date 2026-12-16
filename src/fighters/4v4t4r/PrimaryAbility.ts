import type { AbilityContext } from '../types';
import { PunchMove } from './fire/PunchMove';
import { ElementDispatcher, inertMove, type ElementMoves } from './elementMove';

export class PrimaryAbility extends ElementDispatcher {
  readonly id = '4v4t4r.primary';

  protected createMoves(ctx: AbilityContext): ElementMoves {
    return { air: inertMove('air'), water: inertMove('water'), earth: inertMove('earth'), fire: new PunchMove(ctx) };
  }
}
