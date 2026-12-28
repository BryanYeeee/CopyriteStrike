// Both fists held: he spreads his arms and sucks the air in; letting go of either claps (§12).
import { MathUtils, Vector3 } from 'three';
import type { HitSpec } from '../../../combat/types';
import type { AbilityContext } from '../../types';
import { bodyPoint, reachTo } from '../combo/targeting';
import type { SuitTuning } from './tuning';

/** How fast a charge kills his run (1/s). */
const BRAKE = 6;
const _chest = new Vector3();
const _way = new Vector3();
const _at = new Vector3();

export class Thunderclap {
  /** How long both have been held (s). */
  private together = 0;
  private time = -1;
  private left = 0;
  /** The buttons have to be let go of before the next one. */
  private spent = false;
  private readonly hit: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0, sparkColor: 0xfff0b0 };

  get charging(): boolean { return this.time >= 0; }
  /** Charging, or still clapping. */
  get busy(): boolean { return this.charging || this.left > 0; }
  power(t: SuitTuning): number { return this.charging ? Math.min(1, this.time / t.clapCharge) : 0; }

  /** `free`: he could start one. `finish`: it can't be held any longer. True on the tick it starts. */
  update(ctx: AbilityContext, t: SuitTuning, both: boolean, free: boolean, finish: boolean, dt: number): boolean {
    this.left = Math.max(0, this.left - dt);
    if (this.charging) {
      this.time += dt;
      this.brake(ctx, t, dt);
      if ((!both || finish) && this.time >= t.clapMin - 1e-9) this.clap(ctx, t);
      return false;
    }
    if (!both) this.spent = false;
    this.together = both && free && !this.spent ? this.together + dt : 0;
    if (this.together < t.clapHold - 1e-9) return false;
    this.together = this.time = 0;
    ctx.events.emit('ability:used', { ability: 'fnj.clap', variant: 'charge', duration: t.clapCharge });
    return true;
  }

  /** Out of a sprint he digs his heels in; in the air the wind he draws holds him up. */
  private brake(ctx: AbilityContext, t: SuitTuning, dt: number): void {
    const { velocity: v, grounded } = ctx.motor.snapshot;
    const speed = Math.hypot(v.x, v.z), most = t.runSpeed * t.clapPace;
    if (!grounded && v.y < -t.clapFall) ctx.motor.addVelocity(_way.set(0, -t.clapFall - v.y, 0));
    if (!grounded || speed <= most) return;
    const lose = (1 - most / speed) * (1 - Math.exp(-BRAKE * dt));
    ctx.motor.addVelocity(_way.set(-v.x * lose, 0, -v.z * lose));
  }

  private clap(ctx: AbilityContext, t: SuitTuning): void {
    const { hit } = this;
    const power = MathUtils.clamp((this.time - t.clapMin) / Math.max(0.01, t.clapCharge - t.clapMin), 0, 1);
    const radius = MathUtils.lerp(t.clapRadius, t.clapRadiusFull, power);
    hit.damage = MathUtils.lerp(t.clapDamage, t.clapDamageFull, power);
    hit.baseKnockback = MathUtils.lerp(t.clapBase, t.clapBaseFull, power);
    hit.knockbackGrowth = MathUtils.lerp(t.clapGrowth, t.clapGrowthFull, power);
    hit.launchAngle = t.clapAngle;
    this.time = -1;
    this.left = t.clapRecovery;
    this.spent = true;
    const feet = ctx.self.position, yaw = ctx.self.facingYaw;
    _chest.copy(feet).y += t.height * 0.55;
    const { x, y, z } = _chest;
    ctx.events.emit('ability:used', { ability: 'fnj.clap', variant: 'clap', x, y, z, radius, charge: power, duration: t.clapRecovery });
    for (const c of ctx.combat.all) {
      if (reachTo(ctx, c, _chest, radius) === Infinity) continue;
      _way.subVectors(c.position, feet).setY(0);
      if (_way.lengthSq() < 1e-6) _way.set(-Math.sin(yaw), 0, -Math.cos(yaw));
      ctx.combat.dealHit(c, hit, _way.normalize(), ctx.self.id, 'fnj.clap', bodyPoint(c, y, _at));
    }
    ctx.events.emit('camera:shake', { damage: hit.damage });
    if (ctx.motor.snapshot.grounded) return;
    // Nothing to brace against: it throws him back.
    const { velocity: v } = ctx.motor.snapshot, back = t.clapRecoil * (0.5 + 0.5 * power);
    ctx.motor.addVelocity(_way.set(Math.sin(yaw) * back - v.x, t.clapRise - v.y, Math.cos(yaw) * back - v.z));
  }

  drop(): void {
    this.time = -1;
    this.together = this.left = 0;
    this.spent = true;
  }
}
