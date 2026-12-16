import { ElementDispatcher, inertMove, type ElementMoves } from './elementMove';

export class PrimaryAbility extends ElementDispatcher {
  readonly id = '4v4t4r.primary';

  protected createMoves(): ElementMoves {
    return { air: inertMove('air'), water: inertMove('water'), earth: inertMove('earth'), fire: inertMove('fire') };
  }
}
