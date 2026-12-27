// What J's three big attacks share (§7.4). They always come out on their beat: with nobody there he
// swings at the air, and whoever steps in before it lands still gets hit.
import type { Vector3 } from 'three';
import type { Combatant } from '../../../../combat/types';
import type { AbilityContext } from '../../../types';
import type { Duo } from '../../duo/Duo';
import type { HeavyMove } from '../../heavy/HeavyMove';
import type { Setup } from './Setup';

/** Everything a big attack needs for one tick. Reused. */
export interface BigFrame {
  ctx: AbilityContext;
  duo: Duo;
  heavy: HeavyMove;
  setup: Setup;
  /** The leader's aim. */
  forward: Readonly<Vector3>;
  /** The attack speed; `dt` is already scaled by it. */
  rate: number;
  dt: number;
}

export interface Big {
  /** Winding up or on its way: the swap and F's next stroke wait for it. */
  readonly pending: boolean;
  /** J's hands are full. */
  readonly active: boolean;
  target: Combatant | null;
  begin(f: BigFrame): void;
  /** True on the tick it lands, on someone or not. */
  update(f: BigFrame): boolean;
  stop(): void;
}
