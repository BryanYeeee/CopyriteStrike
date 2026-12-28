import { Vector3 } from 'three';
import type { Combatant } from '../../types';
import type { GnasherTuning } from './tuning';
import { KnockbackBody } from './KnockbackBody';

export type GnasherPhase =
  | 'emerge' | 'hunt' | 'crouch' | 'leap' | 'cling' | 'skid' | 'stun' | 'rise' | 'dead';

export class Gnasher extends KnockbackBody implements Combatant {
  readonly teamId = 'practice-opposition';
  readonly displayName = 'Gnasher';
  readonly weight = 100;
  facingYaw = 0;
  previousYaw = 0;
  phase: GnasherPhase = 'emerge';
  /** Seconds in the phase so far, and to go. */
  clock = 0;
  remaining = 0;
  cooldown = 0;
  /** Seconds since it was last hurt. */
  sinceHit = Infinity;
  /** Percent already reacted to. */
  felt = 0;
  /** Tumbling, about the horizontal axis (spinX, spinZ). */
  spin = 0;
  previousSpin = 0;
  spinX = 1;
  spinZ = 0;
  /** Its place on the player while clinging. */
  slot = 0;
  untilBite = 0;
  /** Its own bearing around the player, and which way it circles. */
  bearing = 0;
  /** The last body that bowled it over, so one body hits it once. */
  bowledBy = '';

  constructor(
    readonly id: string,
    /** Stable while it exists; the view keeps its feet by it. */
    readonly body: number,
    /** 0..1, its individual quirks. */
    readonly seed: number,
    tuning: GnasherTuning,
  ) { super(new Vector3(), tuning); }

  get radius(): number { return 0.45 * this.tuning.size; }
  get height(): number { return 1.5 * this.tuning.size; }
  /** Its scale against the model: they aren't all quite alike. */
  get size(): number { return this.tuning.size * (0.94 + 0.14 * this.seed); }
  /** How far it keeps from walls, past the arena's own margin (m). */
  get pad(): number { return Math.max(0, this.radius - 0.35); }
  get defeated(): boolean { return this.percent >= this.tuning.health; }
  get flying(): boolean { return this.phase === 'stun' || this.phase === 'dead'; }

  begin(phase: GnasherPhase, seconds = 0): void {
    this.phase = phase;
    this.clock = 0;
    this.remaining = seconds;
  }

  protected stun(seconds: number, push: boolean): void {
    if (this.phase === 'dead') return;
    this.begin('stun', push && this.flying ? Math.max(seconds, this.remaining) : seconds);
  }

  /** Sets it spinning head over heels along its flight. */
  tumble(): void {
    const { x, z } = this.velocity;
    const flat = Math.hypot(x, z);
    if (flat > 0.5) {
      this.spinX = z / flat;
      this.spinZ = -x / flat;
    }
    this.spinRate = Math.min(17, 5 + flat * 0.55) * (0.8 + 0.4 * this.seed);
  }

  /** Turns in the air; settles on its back or belly once it is down. */
  roll(dt: number): void {
    if (!this.grounded) {
      this.spin += this.spinRate * dt;
      return;
    }
    const rest = Math.PI * (this.phase === 'rise' ? 2 * Math.round(this.spin / (2 * Math.PI)) : Math.round(this.spin / Math.PI));
    this.spin = rest + (this.spin - rest) * Math.exp(-14 * dt);
  }
}
