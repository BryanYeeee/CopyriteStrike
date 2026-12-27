// J's big attacks, one per sword, and the set-up they leave (§7.4).
import type { Vector3 } from 'three';
import type { Combatant } from '../../../../combat/types';
import type { AbilityContext } from '../../../types';
import type { PairId } from '../../arsenal/pairs';
import type { Duo } from '../../duo/Duo';
import type { HeavyMove } from '../../heavy/HeavyMove';
import { Bat } from './Bat';
import { Flail } from './Flail';
import { Hammer } from './Hammer';
import { Setup } from './Setup';

export class Bigs {
  readonly setup = new Setup();
  private readonly hammer = new Hammer();
  private readonly bat = new Bat();
  private readonly flail = new Flail();

  get active(): boolean {
    return this.hammer.active || this.bat.active || this.flail.active || this.setup.sending;
  }

  range(pair: PairId, heavy: HeavyMove): number {
    return pair === 'grass' ? heavy.grass.flailRange : pair === 'night' ? heavy.night.hammerRange : heavy.demon.batRange;
  }

  /** False with nobody to hit: J throws an ordinary punch instead. */
  begin(ctx: AbilityContext, heavy: HeavyMove, pair: PairId, target: Combatant | null, rate: number): boolean {
    if (!target || target.reel) return false;
    this.setup.begin(target, pair);
    (pair === 'grass' ? this.flail : pair === 'night' ? this.hammer : this.bat).begin(ctx, heavy, target, rate);
    return true;
  }

  /** J alone, on someone F has pinned: the ball hits them and leaves them there. */
  pelt(ctx: AbilityContext, heavy: HeavyMove, target: Combatant, rate: number): void {
    this.flail.begin(ctx, heavy, target, rate, false);
  }

  /** `forward`: the leader's aim. `dt` is scaled by the attack speed. */
  update(ctx: AbilityContext, duo: Duo, heavy: HeavyMove, forward: Readonly<Vector3>, rate: number, dt: number): void {
    this.hammer.update(ctx, duo, heavy, this.setup, forward, rate, dt);
    this.bat.update(ctx, duo, heavy, this.setup, forward, rate, dt);
    this.flail.update(ctx, duo, heavy, this.setup, forward, rate, dt);
  }

  /** Interrupted. Someone already on their way flies on. */
  stop(): void {
    if (this.setup.sending) this.setup.end();
    this.flail.stop(this.setup);
    this.hammer.stop(this.setup);
    this.bat.stop(this.setup);
  }
}
