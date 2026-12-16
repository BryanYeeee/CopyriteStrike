// The air scooter, sent on without her: the projectile and how it looks.
import { Group, Vector3 } from 'three';
import type { Projectiles, ProjectileKind } from '../../../combat/Projectiles';
import type { HitSpec } from '../../../combat/types';
import { yawFromDirection, facingDirection } from '../../../movement/states/common';
import { EnergyParticles } from '../../../vfx/EnergyParticles';
import { windBall, windCoil } from '../../../vfx/wind';
import type { AbilityContext } from '../../types';
import type { AirTuning } from './tuning';

export const BALL_KIND = '4v4t4r.scooterBall';
/** The ball's centre above her feet (m). */
const SEAT_HEIGHT = 0.55;
const PUFF_TIME = 0.25;

const UP = new Vector3(0, 1, 0);
const tilt = new Vector3(0.19, 1, 0.12).normalize();
const origin = new Vector3();
const velocity = new Vector3();
const at = new Vector3();
const back = new Vector3();

export class ScooterBall {
  readonly visual = new Group();
  private readonly particles = new EnergyParticles(1600);
  private readonly kind: ProjectileKind;
  private readonly puffs = Array.from({ length: 3 }, () => ({ point: new Vector3(), age: PUFF_TIME }));
  private next = 0;
  private time = 0;

  constructor(private readonly ctx: AbilityContext, private readonly tuning: AirTuning) {
    this.visual.add(this.particles.mesh);
    const { combat } = ctx;
    const hit: HitSpec = {
      get damage() { return tuning.ballDamage; },
      baseKnockback: 0,
      knockbackGrowth: 0,
      get fixedLaunch() { return tuning.ballLaunch; },
      get launchAngle() { return tuning.ballAngle; },
      get stun() { return combat.stunFor(tuning.ballStun, tuning.ballLaunch); },
    };
    const puff = (point: Vector3) => {
      const slot = this.puffs[this.next]!;
      this.next = (this.next + 1) % this.puffs.length;
      slot.point.copy(point);
      slot.age = 0;
    };
    this.kind = {
      id: BALL_KIND,
      get radius() { return tuning.ballRadius; },
      straightTime: 0,
      gravity: 0,
      get lifetime() { return tuning.ballLife; },
      hit,
      splat: false,
      look: 'hidden',
      onImpact: (_p, point) => puff(point),
      onExpire: (p) => puff(p.position),
    };
  }

  /** Rolls on from under her, with the run's horizontal velocity. */
  launch(): void {
    const { snapshot } = this.ctx.motor;
    velocity.copy(snapshot.velocity).setY(0);
    const speed = velocity.length();
    if (speed < 0.01) facingDirection(snapshot.facingYaw, velocity);
    else velocity.multiplyScalar(1 / speed);
    this.ctx.motor.face(yawFromDirection(velocity.x, velocity.z));
    velocity.multiplyScalar(Math.max(speed, this.tuning.ballSpeedMin));
    origin.copy(snapshot.position).y += SEAT_HEIGHT;
    this.ctx.projectiles.spawn(this.kind, origin, velocity, this.ctx.self.id);
  }

  present(projectiles: Projectiles, alpha: number, dt: number): void {
    this.time += dt;
    const phase = this.time * 11;
    const radius = this.tuning.ballRadius * 0.95;
    this.particles.clear();
    for (const p of projectiles.all) {
      if (!p.alive || p.kind !== this.kind) continue;
      at.lerpVectors(p.previous, p.position, alpha);
      back.copy(p.velocity).normalize().negate();
      windBall(this.particles, at, tilt, radius, phase);
      windCoil(this.particles, at, back, phase, 2.2, radius * 0.7, radius * 0.3, 1.8, 0.09, 0.7);
    }
    for (const puff of this.puffs) {
      if (puff.age >= PUFF_TIME) continue;
      puff.age += dt;
      const t = Math.min(1, puff.age / PUFF_TIME);
      windCoil(this.particles, puff.point, UP, phase, 0.4, 0.2 + t, 0.5 + t, 2.2, 0.16, 1 - t);
    }
    this.particles.flush();
  }

  reset(): void {
    for (const puff of this.puffs) puff.age = PUFF_TIME;
    this.particles.clear();
  }

  dispose(): void { this.particles.dispose(); }
}
