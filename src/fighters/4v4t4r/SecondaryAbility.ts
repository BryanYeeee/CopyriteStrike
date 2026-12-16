import type { AbilityContext } from '../types';
import { ClapMove } from './fire/ClapMove';
import { ElementDispatcher, inertMove, type ElementMoves } from './elementMove';

export class SecondaryAbility extends ElementDispatcher {
  readonly id = '4v4t4r.secondary';

  protected createMoves(ctx: AbilityContext): ElementMoves {
    return { air: inertMove('air'), water: inertMove('water'), earth: inertMove('earth'), fire: new ClapMove(ctx) };
  }
}
