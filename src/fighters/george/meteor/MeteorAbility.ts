// 3: Cookie Meteor (docs/characters/george-pig.md §10). A cast that picks a target, then a cookie
// that falls from the sky onto it. The projectile is the sim; the cookie is only its view.
import * as THREE from 'three';
import { blastDamage } from '../../../combat/blast';
import type { Projectile, ProjectileKind } from '../../../combat/Projectiles';
import { chestOf } from '../../../combat/hitTests';
import type { Combatant, HitSpec } from '../../../combat/types';
import type { ButtonState } from '../../../input/actions';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import { Cooldown } from '../../Cooldown';
import type { AbilityContext, AbilityModule, AbilityStatus, PresentContext } from '../../types';
import { GEORGE_ICONS } from '../icons';
import { GEORGE_BODY_ID, type GeorgeBody } from '../GeorgeBody';
import { MeteorView } from '../vfx/MeteorView';
import { meteorSection, type MeteorTuning } from './tuning';

export const METEOR_ID = 'george.meteor';
/** The dinosaur's cookie: a second kind, so one in flight keeps the size it was cast with. */
export const DINO_METEOR_ID = 'george.dinoMeteor';
export const METEOR_ACTION = 'meteor';
const DOWN = new THREE.Vector3(0, -1, 0);
const _hit = createHit();
const _chest = new THREE.Vector3();
const _flat = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _velocity = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _centre = new THREE.Vector3();

export class MeteorAbility implements AbilityModule {
  readonly id = METEOR_ID;
  readonly icon = GEORGE_ICONS.cookie;
  private tuning!: MeteorTuning;
  private ctx!: AbilityContext;
  private readonly cooldown = new Cooldown();
  private readonly view = new MeteorView();
  private pigKind!: ProjectileKind;
  private dinoKind!: ProjectileKind;
  /** The kind of the cast or flight in progress. */
  private active!: ProjectileKind;
  private casting = false;
  private castTime = 0;
  private target: Combatant | null = null;
  private readonly impact = new THREE.Vector3();
  private readonly spawn = new THREE.Vector3();
  private noFloor = false;
  /** The meteor in flight: valid only while `alive` and the serial match (the pool recycles). */
  private proj: Projectile | null = null;
  private projSerial = 0;
  private readonly hit: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0 };
  private readonly shown: AbilityStatus = { label: 'Cookie', cooldown: 0, active: false, tint: '#d99a45' };
  private readonly offs: (() => void)[] = [];

  get visual(): THREE.Object3D {
    return this.view.root;
  }

  init(ctx: AbilityContext): void {
    this.ctx = ctx;
    const t = (this.tuning = ctx.tuning.register(meteorSection, { owner: ctx.def.id }));
    const make = (id: string, size: () => number): ProjectileKind => ({
      id, straightTime: 1e9, gravity: 0, splat: false, look: 'hidden', hit: null,
      get radius() { return (t.meteorSize / 2) * size(); },
      get lifetime() { return 8; },
      onImpact: (p, point) => this.land(p.kind, point),
    });
    this.pigKind = make(METEOR_ID, () => 1);
    this.dinoKind = make(DINO_METEOR_ID, () => this.dinoScale('dinoMeteorSizeScale'));
    this.active = this.pigKind;
    this.offs.push(ctx.events.on('ability:used', ({ ability, variant, x, y, z }) => {
      if (ability === METEOR_ID && variant === 'impact') {
        const size = this.sizeOf(this.active);
        this.view.burst(_a.set(x!, y!, z!), t.meteorBlastRadius * size, Math.round(t.meteorFragments * size));
      }
    }));
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    this.cooldown.tick(dt);
    const t = this.tuning;
    if (this.casting) {
      this.castTime += dt;
      if (this.castTime >= t.meteorCastTime) this.slam(ctx);
    } else if (button.pressed && this.cooldown.ready && ctx.gate.allows(METEOR_ACTION)) {
      this.begin(ctx);
    }
    this.guide();
    this.shown.cooldown = this.cooldown.share;
    this.shown.active = this.casting;
    this.shown.icon = ctx.module<GeorgeBody>(GEORGE_BODY_ID)?.form === 'dino' ? GEORGE_ICONS.bigCookie : undefined;
  }

  present(_ctx: PresentContext, frameDt: number): void {
    const t = this.tuning;
    const falling = this.flying();
    this.view.update(
      frameDt, t.meteorSize * this.sizeOf(this.active), this.casting ? Math.min(1, this.castTime / t.meteorCastTime) : 0,
      falling, this.spawn, falling ? this.proj!.position : this.spawn,
    );
  }

  status(): Readonly<AbilityStatus> {
    return this.shown;
  }

  reset(): void {
    this.casting = false;
    this.proj = null;
  }

  dispose(): void {
    for (const off of this.offs) off();
    this.view.dispose();
  }

  /** The dinosaur's multiplier, read now. */
  private dinoScale(key: 'dinoMeteorSizeScale' | 'dinoMeteorDamageScale'): number {
    return this.ctx.module<GeorgeBody>(GEORGE_BODY_ID)!.dino[key];
  }

  private sizeOf(kind: ProjectileKind): number {
    return kind === this.dinoKind ? this.dinoScale('dinoMeteorSizeScale') : 1;
  }

  private flying(): boolean {
    const p = this.proj;
    return p !== null && p.alive && p.serial === this.projSerial;
  }

  /** The target and the impact point, chosen at the press. */
  private begin(ctx: AbilityContext): void {
    const t = this.tuning;
    const body = ctx.module<GeorgeBody>(GEORGE_BODY_ID);
    const pos = ctx.motor.snapshot.position;
    _chest.copy(pos).y += body?.chestHeight() ?? 1;
    _flat.set(ctx.aim.dir.x, 0, ctx.aim.dir.z);
    if (_flat.lengthSq() < 1e-6) _flat.set(-Math.sin(ctx.motor.snapshot.facingYaw), 0, -Math.cos(ctx.motor.snapshot.facingYaw));
    _flat.normalize();

    this.target = ctx.combat.findInCone(_chest, _flat, t.meteorTargetAngle, t.meteorTargetRange, ctx.self.id,
      (c) => this.visibleFrom(ctx, c));
    this.noFloor = false;
    if (this.target) {
      this.impact.copy(this.target.position);
    } else {
      _a.copy(_chest).addScaledVector(_flat, t.meteorDefaultDistance);
      _a.y += 10;
      if (ctx.physics.raycast(_a, DOWN, 30, SOLIDS, _hit)) {
        this.impact.set(_a.x, _a.y - _hit.distance, _a.z);
      } else {
        this.noFloor = true;
        this.impact.set(_a.x, _chest.y, _a.z);
      }
    }
    // It starts high, and slanted back toward him, so it falls on a slant away from him.
    _b.set(pos.x - this.impact.x, 0, pos.z - this.impact.z);
    if (_b.lengthSq() > 1e-6) _b.normalize();
    this.spawn.copy(this.impact).addScaledVector(_b, t.meteorSlant);
    this.spawn.y += t.meteorHeight;

    this.active = body?.form === 'dino' ? this.dinoKind : this.pigKind;
    this.casting = true;
    this.castTime = 0;
    this.cooldown.start(t.meteorCooldown);
    ctx.gate.begin(METEOR_ACTION);
    ctx.events.emit('ability:used', {
      ability: METEOR_ID, variant: 'cast', duration: t.meteorCastTime,
      x: this.impact.x, y: this.impact.y, z: this.impact.z,
    });
  }

  private visibleFrom(ctx: AbilityContext, c: Combatant): boolean {
    chestOf(c, _centre);
    _dir.copy(_centre).sub(_chest);
    const length = _dir.length();
    if (length < 1e-4) return true;
    _dir.divideScalar(length);
    return !(ctx.physics.raycast(_chest, _dir, length, SOLIDS, _hit) && _hit.distance < length - 0.2);
  }

  /** The slam: the cookie leaves its start point toward the impact. */
  private slam(ctx: AbilityContext): void {
    this.casting = false;
    ctx.gate.end(METEOR_ACTION);
    this.aim(_velocity, this.impact, this.spawn);
    const p = ctx.projectiles.spawn(this.active, this.spawn, _velocity, ctx.self.id);
    this.proj = p;
    this.projSerial = p.serial;
    ctx.events.emit('ability:used', { ability: METEOR_ID, variant: 'slam' });
  }

  private aim(out: THREE.Vector3, to: THREE.Vector3, from: THREE.Vector3): THREE.Vector3 {
    return out.copy(to).sub(from).normalize().multiplyScalar(this.tuning.meteorFallSpeed);
  }

  /** With a target it re-aims at the target's feet each tick, until `meteorLockTime` before it arrives. */
  private guide(): void {
    if (!this.flying() || !this.target || this.noFloor) return;
    const t = this.tuning;
    const p = this.proj!;
    const remaining = p.position.distanceTo(this.target.position) / t.meteorFallSpeed;
    if (remaining <= t.meteorLockTime) return;
    this.impact.copy(this.target.position);
    this.aim(p.velocity, this.impact, p.position);
  }

  private land(kind: ProjectileKind, point: THREE.Vector3): void {
    const { ctx, tuning: t, hit } = this;
    this.proj = null;
    const radius = t.meteorBlastRadius * this.sizeOf(kind);
    const damage = t.meteorDamage * (kind === this.dinoKind ? this.dinoScale('dinoMeteorDamageScale') : 1);
    ctx.combat.forEachInRadius(point, radius, ctx.self.id, (c, distance) => {
      chestOf(c, _centre);
      _dir.copy(_centre).sub(point);
      hit.damage = blastDamage(distance, radius, damage, t.meteorEdge);
      hit.baseKnockback = t.meteorBaseKnockback;
      hit.knockbackGrowth = t.meteorKnockbackGrowth;
      hit.launchAngle = t.meteorLaunchAngle;
      ctx.combat.dealHit(c, hit, _dir, ctx.self.id, METEOR_ID, _centre);
    });
    ctx.events.emit('ability:used', {
      ability: METEOR_ID, variant: 'impact', x: point.x, y: point.y, z: point.z, radius,
    });
    ctx.events.emit('combat:explosion', { x: point.x, y: point.y, z: point.z, radius, lightColor: 0xffce93 });
  }
}
