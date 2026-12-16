// RMB as a dinosaur: a sustained roar (docs/characters/george-pig.md §11.5). An onset hit, then a
// wind that pushes everyone in the cone for as long as RMB is held.
import * as THREE from 'three';
import { angleToPoint, chestOf } from '../../../../combat/hitTests';
import type { Combatant, HitSpec } from '../../../../combat/types';
import type { ButtonState } from '../../../../input/actions';
import { Cooldown } from '../../../Cooldown';
import type { AbilityContext } from '../../../types';
import type { GeorgeBody } from '../../GeorgeBody';
import { clampedForward } from '../../dash/dashMath';
import { DINO_ABILITY } from './ComboAttack';
import type { DinoAttackTuning } from './tuning';

export const ROAR_ACTION = 'dinoRoar';
const DEG = Math.PI / 180;
/** The aim's pitch is clamped to this either way. */
const PITCH_LIMIT = 20 * DEG;
const _dir = new THREE.Vector3();
const _mouth = new THREE.Vector3();
const _chest = new THREE.Vector3();
const _push = new THREE.Vector3();
const _out = new THREE.Vector3();

type Phase = 'idle' | 'startup' | 'roaring';

export class RoarAttack {
  phase: Phase = 'idle';
  readonly cooldown = new Cooldown();
  private time = 0;
  private readonly spec: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0 };

  constructor(
    private readonly t: DinoAttackTuning,
    private readonly body: () => GeorgeBody,
    private readonly scale: () => number,
  ) {}

  /** The cone's axis and origin, for sim and for the debug view. */
  aim(ctx: AbilityContext, dir: THREE.Vector3, mouth: THREE.Vector3): void {
    const flat = Math.hypot(ctx.aim.dir.x, ctx.aim.dir.z);
    if (flat < 1e-6) {
      const yaw = ctx.motor.snapshot.facingYaw;
      dir.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    } else {
      clampedForward(ctx.aim.dir, -PITCH_LIMIT, PITCH_LIMIT, dir);
    }
    mouth.copy(ctx.motor.snapshot.position);
    mouth.y += this.body().chestHeight();
  }

  tick(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number, allowed: boolean): void {
    this.cooldown.tick(dt);
    if (!allowed) {
      this.end(ctx);
      return;
    }
    this.time += dt;
    if (this.phase === 'idle') {
      if (button.held && this.cooldown.ready && ctx.gate.allows(ROAR_ACTION)) this.begin(ctx);
      return;
    }
    if (!button.held || (this.phase === 'roaring' && this.time >= this.t.roarMaxTime + this.t.roarStartup)) {
      this.end(ctx);
      return;
    }
    if (this.phase === 'startup' && this.time >= this.t.roarStartup) {
      this.phase = 'roaring';
      this.onset(ctx);
    } else if (this.phase === 'roaring') {
      this.wind(ctx, dt);
    }
  }

  end(ctx: AbilityContext): void {
    if (this.phase === 'idle') return;
    this.phase = 'idle';
    this.cooldown.start(this.t.roarCooldown);
    this.body().actionScale = 1;
    ctx.gate.end(ROAR_ACTION);
    ctx.events.emit('ability:used', { ability: DINO_ABILITY, variant: 'roarEnd' });
  }

  private begin(ctx: AbilityContext): void {
    this.phase = 'startup';
    this.time = 0;
    ctx.gate.begin(ROAR_ACTION);
    this.body().actionScale = this.t.roarMoveScale;
    ctx.events.emit('ability:used', { ability: DINO_ABILITY, variant: 'roar', duration: this.t.roarStartup });
  }

  private inCone(ctx: AbilityContext, fn: (c: Combatant, distance: number) => void): void {
    const range = this.t.roarRange * this.scale();
    this.aim(ctx, _dir, _mouth);
    ctx.combat.forEachInRadius(_mouth, range, ctx.self.id, (c, distance) => {
      chestOf(c, _chest);
      if (angleToPoint(_mouth, _dir, _chest) > this.t.roarHalfAngle * DEG) return;
      fn(c, distance);
    });
  }

  /** The onset: damage and a knockback along the direction, well above Big Oink. */
  private onset(ctx: AbilityContext): void {
    const { t, spec } = this;
    ctx.events.emit('ability:used', { ability: DINO_ABILITY, variant: 'roarOnset' });
    this.inCone(ctx, (c) => {
      spec.damage = t.roarDamage;
      spec.baseKnockback = t.roarBaseKnockback;
      spec.knockbackGrowth = t.roarKnockbackGrowth;
      spec.launchAngle = t.roarLaunchAngle;
      ctx.combat.dealHit(c, spec, _dir, ctx.self.id, `${DINO_ABILITY}.roar`, chestOf(c, _out));
    });
  }

  /** Each tick: a push down the cone, strongest at the mouth. No damage, no hitstun. */
  private wind(ctx: AbilityContext, dt: number): void {
    const { t } = this;
    const range = t.roarRange * this.scale();
    this.inCone(ctx, (c, distance) => {
      const f = 1 + (t.roarEdge - 1) * Math.min(1, distance / range);
      _push.copy(_dir).multiplyScalar(t.roarStrength * f * dt);
      _push.y = t.roarLift * dt;
      c.push(_push);
    });
  }
}
