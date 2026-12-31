// A part of a Basilisk that can be hit: one armour ring, or the head. Sim only.
import { Vector3 } from 'three';
import type { Combatant, Reel, Tethered } from '../../types';

export class BasiliskPart implements Combatant {
  readonly teamId = 'practice-opposition';
  /** The bottom of its ball. */
  readonly position = new Vector3();
  readonly velocity = new Vector3();
  readonly weight = 1000;
  readonly immovable = true;
  readonly grounded = true;
  radius = 1;
  facingYaw = 0;
  percent = 0;
  health = 1;
  shielded = false;
  /** Seconds since it was last hurt. */
  sinceHit = Infinity;
  tether: Tethered | null = null;
  private felt = 0;

  constructor(readonly id: string, readonly displayName: string, private readonly onBlock?: (at: Vector3) => void) {}

  get height(): number { return 2 * this.radius; }
  get defeated(): boolean { return this.percent >= this.health; }
  /** Nothing can haul it anywhere, so a grab ends as soon as it starts. */
  get reel(): Reel | null { return null; }
  set reel(_: Reel | null) { /* let go */ }

  blocked(at: Vector3): void { this.onBlock?.(at); }
  launch(): void { /* too heavy */ }
  push(): void { /* too heavy */ }

  /** Centres it on `(x, y, z)`. */
  place(x: number, y: number, z: number, radius: number, yaw: number): void {
    this.radius = radius;
    this.position.set(x, y - radius, z);
    this.facingYaw = yaw;
  }

  tick(dt: number): void {
    this.sinceHit += dt;
    if (this.percent > this.felt) this.sinceHit = 0;
    this.felt = this.percent;
  }
}
