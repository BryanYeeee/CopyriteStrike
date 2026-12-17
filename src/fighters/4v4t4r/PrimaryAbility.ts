import type { AbilityContext } from '../types';
import { SlashMove } from './air/SlashMove';
import { selection } from './ElementSelection';
import { PunchMove } from './fire/PunchMove';
import { WaveMove } from './water/WaveMove';
import { RaiseMove } from './earth/RaiseMove';
import { ElementDispatcher, type ElementMoves } from './elementMove';

export class PrimaryAbility extends ElementDispatcher {
  readonly id = '4v4t4r.primary';

  protected createMoves(ctx: AbilityContext): ElementMoves {
    return { air: new SlashMove(ctx, selection(ctx).air), water: new WaveMove(), earth: new RaiseMove(), fire: new PunchMove(ctx) };
  }
}
