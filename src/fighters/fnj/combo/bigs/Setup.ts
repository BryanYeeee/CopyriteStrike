// One enemy being placed for the next sword (docs/characters/f-and-j.md §7.4).
import type { CombatWorld } from '../../../../combat/CombatWorld';
import type { Combatant } from '../../../../combat/types';
import type { PairId } from '../../arsenal/pairs';

/** The placing hit's hitstop delays the stun; outlast both, or the last stroke would launch them (s). */
const HITSTOP = 0.1;

export class Setup {
  target: Combatant | null = null;
  /** They have been put down, and the stun is running. */
  placed = false;
  /** The big attack has landed: from here on, 2 is the follow-up. */
  struck = false;
  private pair: PairId = 'grass';
  private left = 0;

  begin(target: Combatant, pair: PairId): void {
    this.target = target;
    this.pair = pair;
    this.placed = this.struck = false;
  }

  strike(): void { this.struck = true; }

  place(stun: number): void {
    this.placed = this.struck = true;
    this.left = stun + HITSTOP;
  }

  update(combat: CombatWorld, dt: number): void {
    if (!this.target) return;
    if (this.placed) this.left -= dt;
    if ((this.placed && this.left <= 0) || combat.get(this.target.id) !== this.target) this.end();
  }

  /** Whether a strike may only hurt `c`. The new sword's own stroke is what the set-up was for. */
  protects(c: Combatant, pair: PairId, leading: boolean): boolean {
    return c === this.target && !(this.placed && leading && pair !== this.pair);
  }

  end(): void {
    this.target = null;
    this.placed = this.struck = false;
  }
}
