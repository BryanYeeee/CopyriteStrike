// A part of Rattlesnake Jake that can be hit: an ammunition belt, the head or the tail gun. Sim only.
import { Vector3 } from 'three';
import type { Combatant, Reel, Tethered } from '../../types';

export class RattlesnakeJakePart implements Combatant {
  readonly teamId = 'practice-opposition';
  /** The bottom of its ball, or of its post. */
  readonly position = new Vector3();
  readonly velocity = new Vector3();
  readonly weight = 1000;
  readonly immovable = true;
  readonly grounded = true;
  radius = 1;
  height = 2;
  facingYaw = 0;
  percent = 0;
  health = 1;
  shielded = false;
  /** Seconds since it was last hurt. */
  sinceHit = Infinity;
  tether: Tethered | null = null;
  private felt = 0;

  constructor(readonly id: string, readonly displayName: string, private readonly onBlock?: (at: Vector3) => void) {}

  get defeated(): boolean { return this.percent >= this.health; }
  /** What it has left, 0–1. */
  get left(): number { return Math.max(0, 1 - this.percent / this.health); }
  /** Nothing can haul it anywhere, so a grab ends as soon as it starts. */
  get reel(): Reel | null { return null; }
  set reel(_: Reel | null) { /* let go */ }

  blocked(at: Vector3): void { this.onBlock?.(at); }
  launch(): void { /* too heavy */ }
  push(): void { /* too heavy */ }

  /** Whole again. */
  mend(): void {
    this.percent = this.felt = 0;
    this.sinceHit = Infinity;
  }

  /** Centres it on `(x, y, z)`, reaching down to `foot` if that is lower. */
  place(x: number, y: number, z: number, radius: number, yaw: number, foot = Infinity): void {
    const bottom = Math.min(foot, y - radius);
    this.radius = radius;
    this.height = y + radius - bottom;
    this.position.set(x, bottom, z);
    this.facingYaw = yaw;
  }

  tick(dt: number): void {
    this.sinceHit += dt;
    if (this.percent > this.felt) this.sinceHit = 0;
    this.felt = this.percent;
  }
}
