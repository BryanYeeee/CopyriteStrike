import type { AbilityContext } from '../types';
import { InhaleMove } from './air/InhaleMove';
import { selection } from './ElementSelection';
import { ClapMove } from './fire/ClapMove';
import { FreezeMove } from './water/FreezeMove';
import { LaunchMove } from './earth/LaunchMove';
import { ElementDispatcher, type ElementMoves } from './elementMove';

export class SecondaryAbility extends ElementDispatcher {
  readonly id = '4v4t4r.secondary';

  protected createMoves(ctx: AbilityContext): ElementMoves {
    return { air: new InhaleMove(ctx, selection(ctx).air), water: new FreezeMove(), earth: new LaunchMove(), fire: new ClapMove(ctx) };
  }
}
