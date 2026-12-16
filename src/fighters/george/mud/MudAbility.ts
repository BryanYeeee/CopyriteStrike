// LMB: scoop mud and throw it (docs/characters/george-pig.md §5). A mud ball leaves a puddle
// where it lands, on whatever it hits. Held, it keeps throwing every `mudThrowInterval`.
import * as THREE from 'three';
import type { Projectile, ProjectileKind } from '../../../combat/Projectiles';
import type { HitSpec } from '../../../combat/types';
import type { ButtonState } from '../../../input/actions';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import type { AbilityContext, AbilityModule, AbilityStatus } from '../../types';
import { towardAim } from '../aiming';
import { GEORGE_BODY_ID, type GeorgeBody } from '../GeorgeBody';
import { GroundPatchesAbility, MUD_ID, PATCHES_ID } from './GroundPatchesAbility';
import { mudSection, type MudTuning } from './tuning';

export const MUD_BALL = 'george.mudBall';
export const MUD_TINT = 0x6b4423;
/** The gate entry, for the scoop. */
export const MUD_ACTION = 'mud';
const FLOOR_NORMAL_Y = Math.cos((50 * Math.PI) / 180);
const DOWN = new THREE.Vector3(0, -1, 0);
const _from = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _velocity = new THREE.Vector3();
const _back = new THREE.Vector3();
const _point = new THREE.Vector3();
const _hit = createHit();

export class MudAbility implements AbilityModule {
  readonly id = MUD_ID;
  private ctx!: AbilityContext;
  private tuning!: MudTuning;
  private kind!: ProjectileKind;
  private scooping = false;
  private windupLeft = 0;
  private cooldown = 0;
  private readonly shown: AbilityStatus = { label: 'Mud', cooldown: 0, active: false, tint: '#8a5a2b' };

  /** True while the scoop runs (the presenter's blob and arm). */
  get isScooping(): boolean {
    return this.scooping;
  }

  init(ctx: AbilityContext): void {
    this.ctx = ctx;
    const t = (this.tuning = ctx.tuning.register(mudSection, { owner: ctx.def.id }));
    const hit: HitSpec = {
      get damage() { return t.mudHitDamage; },
      get baseKnockback() { return t.mudHitKnockback; },
      get knockbackGrowth() { return t.mudHitGrowth; },
      get launchAngle() { return t.mudHitAngle; },
    };
    this.kind = {
      id: MUD_BALL, straightTime: 0, splat: false, tint: MUD_TINT, hit,
      get radius() { return t.mudRadius; },
      get gravity() { return t.mudGravity; },
      get lifetime() { return t.mudLifetime; },
      onImpact: (p, point, normal, target) => this.landed(p, point, normal, target !== null),
    };
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.scooping) {
      this.windupLeft -= dt;
      if (this.windupLeft <= 0) this.release(ctx);
    } else if (button.held && this.cooldown <= 0 && ctx.gate.allows(MUD_ACTION)) {
      this.start(ctx);
    }
    const interval = this.tuning.mudThrowInterval;
    this.shown.cooldown = interval > 0 ? this.cooldown / interval : 0;
    this.shown.active = this.scooping;
  }

  status(): Readonly<AbilityStatus> {
    return this.shown;
  }

  reset(): void {
    this.scooping = false;
    this.windupLeft = 0;
    this.cooldown = 0;
  }

  dispose(): void {}

  private start(ctx: AbilityContext): void {
    ctx.gate.begin(MUD_ACTION, () => {
      this.scooping = false; // cancelled by an oink or a dash: no ball
    });
    this.scooping = true;
    this.windupLeft = this.tuning.mudWindup;
    this.cooldown = this.tuning.mudThrowInterval;
    ctx.events.emit('ability:used', { ability: MUD_ID, variant: 'scoop', hand: 'R' });
    if (this.windupLeft <= 0) this.release(ctx);
  }

  private release(ctx: AbilityContext): void {
    this.scooping = false;
    ctx.gate.end(MUD_ACTION);
    const body = ctx.module<GeorgeBody>(GEORGE_BODY_ID);
    if (!body) return;
    body.handPoint('R', _from);
    towardAim(ctx, _from, _dir);
    // A lob: the aim's pitch plus a few degrees.
    const flat = Math.hypot(_dir.x, _dir.z);
    const pitch = Math.atan2(_dir.y, flat) + THREE.MathUtils.degToRad(this.tuning.mudLob);
    if (flat > 1e-6) {
      _dir.set((_dir.x / flat) * Math.cos(pitch), Math.sin(pitch), (_dir.z / flat) * Math.cos(pitch));
    }
    _velocity.copy(_dir).multiplyScalar(this.tuning.mudSpeed);
    ctx.projectiles.spawn(this.kind, _from, _velocity, ctx.def.id);
    ctx.events.emit('ability:used', { ability: MUD_ID, variant: 'throw', hand: 'R' });
  }

  /** The world: a puddle on that surface. An enemy: one on the ground below, if there is any. */
  private landed(p: Projectile, point: THREE.Vector3, normal: THREE.Vector3 | null, hitEnemy: boolean): void {
    const patches = this.ctx.module<GroundPatchesAbility>(PATCHES_ID);
    if (!patches) return;
    if (normal && !hitEnemy) {
      // The ball stops one radius off the surface; find the surface itself.
      _back.copy(normal).negate();
      const r = p.kind.radius;
      if (this.ctx.physics.raycast(point, _back, r * 2 + 0.05, SOLIDS, _hit)) {
        _point.copy(point).addScaledVector(_back, _hit.distance);
      } else _point.copy(point).addScaledVector(_back, r);
      patches.spawnPuddle(_point, normal);
    } else if (hitEnemy && this.ctx.physics.raycast(point, DOWN, this.tuning.mudDropReach, SOLIDS, _hit)) {
      if (_hit.normal.y < FLOOR_NORMAL_Y) return;
      _point.copy(point).addScaledVector(DOWN, _hit.distance);
      patches.spawnPuddle(_point, _hit.normal);
    }
  }
}
