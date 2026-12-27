// The partner's big attacks, one per sword, the set-up they leave, and the pause after
// (§7.4, §10): for 2 after J's, for RMB after F's.
import { Vector3 } from 'three';
import type { Combatant } from '../../../../combat/types';
import type { PairId } from '../../arsenal/pairs';
import type { HeavyMove } from '../../heavy/HeavyMove';
import { aheadOfF } from './aheadOfF';
import { Bat } from './Bat';
import type { Big, BigFrame } from './Big';
import { Cast } from './Cast';
import { Fetch } from './Fetch';
import { Flail } from './Flail';
import { Hammer } from './Hammer';
import { Setup } from './Setup';

const _spot = new Vector3();

export class Bigs {
  readonly setup = new Setup();
  private readonly flail = new Flail();
  private readonly all: Readonly<Record<PairId, Big>> = { grass: this.flail, night: new Hammer(), demon: new Bat() };
  private readonly fs: Readonly<Record<PairId, Big>> = { grass: new Fetch(false), night: new Cast(), demon: new Fetch(true) };
  /** It is F's, while J leads. */
  byF = false;
  /** The one last begun. */
  private big: Big = this.flail;
  private pair: PairId = 'grass';
  /** Seconds left to swap before F carries on. */
  private window = 0;

  /** On its way: everything else waits for it. */
  get pending(): boolean { return this.big.pending; }
  get active(): boolean { return this.big.active || this.setup.sending; }
  /** It has just landed: this is the moment to press 2, or RMB as J. */
  get cue(): boolean { return this.window > 0; }

  /** 0: it needs nobody. */
  range(pair: PairId, heavy: HeavyMove, byF: boolean): number {
    if (byF) return pair === 'grass' ? heavy.grass.snareRange : pair === 'demon' ? heavy.flurry.popRange : 0;
    return pair === 'grass' ? heavy.grass.flailRange : pair === 'night' ? heavy.night.hammerRange : heavy.demon.batRange;
  }

  /** It is wound up with nobody to hit yet. */
  get seeking(): PairId | null { return this.pending && !this.big.target && this.flail.drags ? this.pair : null; }

  begin(f: BigFrame, pair: PairId, target: Combatant | null, byF: boolean): void {
    this.byF = byF;
    this.big = (byF ? this.fs : this.all)[pair];
    this.pair = pair;
    this.window = 0;
    this.flail.drags = true;
    this.offer(target);
    this.big.begin(f);
  }

  /** Someone stepped in while it was winding up. */
  offer(target: Combatant | null): void {
    this.big.target = target && !target.reel ? target : null;
    if (this.big.target) this.setup.begin(this.big.target, this.pair);
  }

  /** J alone, on someone F has pinned: the ball hits them and leaves them there. */
  pelt(f: BigFrame, target: Combatant): void {
    this.big = this.flail;
    this.byF = false;
    this.window = 0;
    this.flail.drags = false;
    this.flail.target = target;
    this.flail.begin(f);
  }

  /** `seconds`: real time, for the pause. */
  update(f: BigFrame, pause: number, seconds: number): void {
    this.window = Math.max(0, this.window - seconds);
    if (!this.big.update(f) || !this.flail.drags) return;
    this.window = pause;
    if (this.byF) return; // J needs no telling (the user's call)
    aheadOfF(f.ctx, f.duo, f.forward, 0, _spot);
    f.ctx.events.emit('ability:used', { ability: 'fnj.cue', variant: this.pair, x: _spot.x, y: _spot.y, z: _spot.z, duration: pause });
  }

  /** The swap has been made, or the moment is over. */
  answer(): void { this.window = 0; }

  /** Interrupted. Someone already on their way flies on. */
  stop(): void {
    if (this.big.pending || this.setup.sending) this.setup.end();
    this.big.stop();
    this.window = 0;
  }
}
