// One enemy being placed for the next sword (docs/characters/f-and-j.md §7.4).
import type { CombatWorld } from '../../../../combat/CombatWorld';
import { Vector3 } from 'three';
import type { Combatant, Reel } from '../../../../combat/types';
import type { PairId } from '../../arsenal/pairs';

/** The placing hit's hitstop delays the stun; outlast both, or the last stroke would launch them (s). */
const HITSTOP = 0.1;
/** Extra time for a flight before it gives up on a blocked way (s). */
const LATE = 0.2;

export class Setup {
  target: Combatant | null = null;
  /** They have been put down, and the stun is running. */
  placed = false;
  /** The big attack has landed: from here on, 2 is the follow-up. */
  struck = false;
  private pair: PairId = 'grass';
  private left = 0;
  private sent = false;
  private readonly reel: Reel = { point: new Vector3(), speed: 0, popUp: 0, stun: 0, timeLeft: 0 };

  /** Where `send` takes them; it may move until they arrive. */
  get point(): Vector3 { return this.reel.point; }
  /** They are on their way. */
  get sending(): boolean { return this.sent; }

  begin(target: Combatant, pair: PairId): void {
    this.target = target;
    this.pair = pair;
    this.placed = this.struck = false;
  }

  /**
   * Flies them to `point`, however hurt or heavy, and stuns them there. Call it after the hit,
   * which clears any reel.
   */
  send(speed: number, stun: number, popUp = 0): void {
    const { target, reel } = this;
    if (!target) return;
    reel.speed = speed;
    reel.stun = stun;
    reel.popUp = popUp;
    reel.timeLeft = reel.point.distanceTo(target.position) / speed + LATE;
    target.tether = null;
    target.reel = reel;
    this.struck = this.sent = true;
  }

  place(stun: number): void {
    this.placed = this.struck = true;
    this.left = stun + HITSTOP;
  }

  update(combat: CombatWorld, dt: number): void {
    if (!this.target) return;
    if (this.sent && this.target.reel !== this.reel) {
      this.sent = false;
      this.place(this.reel.stun);
    } else if (this.placed) this.left -= dt;
    if ((this.placed && this.left <= 0) || combat.get(this.target.id) !== this.target) this.end();
  }

  /** Whether a strike may only hurt `c`. The new sword's own stroke is what the set-up was for. */
  protects(c: Combatant, pair: PairId, leading: boolean): boolean {
    return c === this.target && !(this.placed && leading && pair !== this.pair);
  }

  end(): void {
    this.target = null;
    this.placed = this.struck = this.sent = false;
  }
}
