// The sword's air charge and the sprint-jump orbs (docs/characters/j-christ.md §9.3). Sim state
// only; the presenter reads it. Pure, so it can be tested without a world.
import type { SwordTuning } from './swordTuning';

/** The id of the orbs' presentation events (`orbs` goes up, `orbsPop` lands). */
export const ORBS_ID = 'jchrist.swordOrbs';
/** Airborne this long (s) with nothing running before he blends into the overhead charge. */
export const CHARGE_DELAY = 0.1;
/** A landing this soon after the jump is still the jump (s). */
const TAKEOFF = 0.15;
/** A sprint jump needs this share of sprint speed. */
export const SPRINT_SHARE = 0.8;

export class SwordCharge {
  /** 0..1 over `slamChargeTime` in the charge pose. */
  airCharge = 0;
  /** In the overhead charge pose now. */
  charging = false;
  /** The sprint-jump orbs are up. */
  orbs = false;
  private airTime = 0;
  private sinceJump = Infinity;

  constructor(private readonly t: SwordTuning) {}

  reset(): void {
    this.airCharge = this.airTime = 0;
    this.charging = this.orbs = false;
    this.sinceJump = Infinity;
  }

  /**
   * Each tick while the sword is drawn. `free` is false while he is chopping, spinning, rising or
   * in a special: nothing charges then, and a chop or a spin loses what was stored.
   */
  tick(dt: number, airborne: boolean, free: boolean, attacking: boolean): void {
    this.sinceJump += dt;
    if (!airborne || attacking) this.airCharge = 0;
    if (!airborne || !free) {
      this.airTime = 0;
      this.charging = false;
      return;
    }
    this.airTime += dt;
    this.charging = this.airTime >= CHARGE_DELAY;
    if (this.charging) this.airCharge = Math.min(1, this.airCharge + dt / Math.max(this.t.slamChargeTime, 1e-3));
  }

  /** Straight into the charge pose, as when a toss ends with the sword overhead. */
  prime(): void {
    this.airTime = CHARGE_DELAY;
    this.charging = true;
  }

  /** A ground jump with sprint held at near sprint speed: the orbs go up. True if they did. */
  jumped(sprinting: boolean, speed: number, sprintSpeed: number): boolean {
    this.sinceJump = 0;
    if (!sprinting || speed < SPRINT_SHARE * sprintSpeed) return false;
    this.orbs = true;
    return true;
  }

  /** Touched the ground. True if the orbs popped (a landing, not the takeoff). */
  landed(): boolean {
    this.airCharge = 0;
    if (!this.orbs || this.sinceJump < TAKEOFF) return false;
    this.orbs = false;
    return true;
  }

  /** The charge as it stands, emptied: for a Slam that is about to use it. */
  spend(): number {
    const had = this.airCharge;
    this.airCharge = 0;
    return had;
  }

  /** A Slam or a Pound takes the orbs for a bigger hit. True if there were any. */
  consumeOrbs(): boolean {
    const had = this.orbs;
    this.orbs = false;
    return had;
  }
}
