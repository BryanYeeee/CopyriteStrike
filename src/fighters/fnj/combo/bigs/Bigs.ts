// J's big attacks, one per sword, and the set-up they leave (§7.4).
import type { Vector3 } from 'three';
import type { Combatant } from '../../../../combat/types';
import type { AbilityContext } from '../../../types';
import type { PairId } from '../../arsenal/pairs';
import type { Duo } from '../../duo/Duo';
import type { HeavyMove } from '../../heavy/HeavyMove';
import { Bat } from './Bat';
import { Hammer } from './Hammer';
import { Setup } from './Setup';

export class Bigs {
  readonly setup = new Setup();
  private readonly hammer = new Hammer();
  private readonly bat = new Bat();

  get active(): boolean { return this.hammer.active || this.bat.active; }

  /** Grass has none until T133. */
  has(pair: PairId): boolean { return pair !== 'grass'; }

  range(pair: PairId, heavy: HeavyMove): number {
    return pair === 'night' ? heavy.night.hammerRange : heavy.demon.batRange;
  }

  /** False with nobody to hit: J throws an ordinary punch instead. */
  begin(ctx: AbilityContext, heavy: HeavyMove, pair: PairId, target: Combatant | null, rate: number): boolean {
    if (!target || target.reel) return false;
    this.setup.begin(target, pair);
    (pair === 'night' ? this.hammer : this.bat).begin(ctx, heavy, target, rate);
    return true;
  }

  /** `forward`: the leader's aim. `dt` is scaled by the attack speed. */
  update(ctx: AbilityContext, duo: Duo, heavy: HeavyMove, forward: Readonly<Vector3>, rate: number, dt: number): void {
    this.hammer.update(ctx, duo, heavy, this.setup, forward, rate, dt);
    this.bat.update(ctx, duo, heavy, this.setup, forward, rate, dt);
  }

  stop(): void {
    this.hammer.stop(this.setup);
    this.bat.stop(this.setup);
  }
}
