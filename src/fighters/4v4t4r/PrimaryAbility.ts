import type { AbilityContext } from '../types';
import { PunchMove } from './fire/PunchMove';
import { WaveMove } from './water/WaveMove';
import { ElementDispatcher, inertMove, type ElementMoves } from './elementMove';

export class PrimaryAbility extends ElementDispatcher {
  readonly id = '4v4t4r.primary';

  protected createMoves(ctx: AbilityContext): ElementMoves {
    return { air: inertMove('air'), water: new WaveMove(), earth: inertMove('earth'), fire: new PunchMove(ctx) };
  }
}
