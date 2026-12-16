// Owns George's surface patches (docs/characters/george-pig.md §13): the store, the puddles'
// landing detection and the splash. Passive. Other modules reach it with ctx.module at use time.
import * as THREE from 'three';
import { blastDamage } from '../../../combat/blast';
import { chestOf } from '../../../combat/hitTests';
import type { Combatant, HitSpec } from '../../../combat/types';
import type { ButtonState } from '../../../input/actions';
import { SurfacePatches, type Patch, type PatchKind } from '../../../world/SurfacePatches';
import type { AbilityContext, AbilityModule, PresentContext } from '../../types';
import { GEORGE_BODY_ID, type GeorgeBody } from '../GeorgeBody';
import { crySection, type CryTuning } from '../cry/tuning';
import { WaterView } from '../vfx/WaterView';
import { MudSplash } from '../vfx/MudSplash';
import { PuddleView } from '../vfx/PuddleView';
import { puddleSection, type PuddleTuning } from './tuning';

export const PATCHES_ID = 'george.patches';
export const MUD_ID = 'george.mud';
export const MUD_PUDDLE = 'george.mudPuddle';
export const WATER_PATCH = 'george.waterPatch';
/** Mud puddles lie on the surface by this much (m) along its normal. */
const LIFT = 0.02;
const _chest = new THREE.Vector3();
const _centre = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _lift = new THREE.Vector3();

export class GroundPatchesAbility implements AbilityModule {
  readonly id = PATCHES_ID;
  readonly patches = new SurfacePatches();
  private tuning!: PuddleTuning;
  private kind!: PatchKind;
  private waterKind!: PatchKind;
  /** Cry's section, registered here because the boost is detected here. */
  cry!: CryTuning;
  private waterView!: WaterView;
  private boostLeft = 0;
  private ctx!: AbilityContext;
  private view!: PuddleView;
  private splashView = new MudSplash();
  private readonly root = new THREE.Group();
  private readonly offs: (() => void)[] = [];
  /** A landing waiting for the next tick: from `movement:landed` (feet unknown) or a hop landing. */
  private landed = false;
  private readonly landPoint = new THREE.Vector3();
  private landKnown = false;
  /** How fast he came down onto the landing (m/s); 0 for a hop. */
  private impact = 0;
  private standLeft = 0;
  private readonly hit: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0 };

  get visual(): THREE.Object3D {
    return this.root;
  }

  init(ctx: AbilityContext): void {
    this.ctx = ctx;
    const t = (this.tuning = ctx.tuning.register(puddleSection, { owner: ctx.def.id }));
    this.kind = {
      id: MUD_PUDDLE,
      get radius() { return t.puddleRadius; },
      get lifetime() { return t.puddleLifetime; },
      get max() { return t.puddleMax; },
    };
    const cry = (this.cry = ctx.tuning.register(crySection, { owner: ctx.def.id }));
    this.waterKind = {
      id: WATER_PATCH,
      get radius() { return cry.cryPatchRadius; },
      get lifetime() { return cry.cryPatchLifetime; },
      max: 24,
    };
    this.view = new PuddleView(this.patches, MUD_PUDDLE, t);
    this.waterView = new WaterView(this.patches, WATER_PATCH);
    this.root.add(this.view.root, this.waterView.root, this.splashView.root);
    this.offs.push(
      ctx.events.on('movement:landed', ({ impactSpeed }) => {
        this.landed = true;
        this.landKnown = false;
        this.impact = impactSpeed;
      }),
      ctx.events.on('ability:used', ({ ability, variant, x, y, z }) => {
        if (ability === 'george.hop' && variant === 'land' && x !== undefined) {
          this.landed = true;
          this.landKnown = true;
          this.impact = 0;
          this.landPoint.set(x, y!, z!);
        }
      }),
    );
  }

  /** A puddle on a surface: 2 cm up its normal. `tag` is free for the caller (1: a hop target). */
  spawnPuddle(point: THREE.Vector3, normal: THREE.Vector3, tag = 0): Patch {
    _lift.copy(point).addScaledVector(normal, LIFT);
    return this.patches.spawn(this.kind, _lift, normal, this.ctx.def.id, 1, tag);
  }

  /** A water patch on a surface (Cry). */
  spawnWater(point: THREE.Vector3, normal: THREE.Vector3, scale = 1): Patch {
    _lift.copy(point).addScaledVector(normal, LIFT);
    return this.patches.spawn(this.waterKind, _lift, normal, this.ctx.def.id, scale, 0);
  }

  /** Standing in a water patch keeps the boost up; leaving it lets it drain. */
  private tickBoost(ctx: AbilityContext, dt: number): void {
    const body = ctx.module<GeorgeBody>(GEORGE_BODY_ID);
    if (!body) return;
    const snap = ctx.motor.snapshot;
    const inWater = snap.grounded && this.patches.nearestFloor(
      snap.position, WATER_PATCH, ctx.def.id, this.cry.cryActivationRadius, 0.6) !== null;
    this.boostLeft = inWater ? this.cry.cryBoostDuration : Math.max(0, this.boostLeft - dt);
    body.waterBoost = this.boostLeft > 0 ? this.cry.cryBoostMultiplier : 1;
  }

  statusTag(): string | null {
    return this.boostLeft > 0 ? 'BOOST' : null;
  }

  fixedUpdate(ctx: AbilityContext, _button: Readonly<ButtonState>, dt: number): void {
    this.patches.tick(dt);
    this.tickBoost(ctx, dt);
    this.tickStanding(ctx, dt);
    if (!this.landed) return;
    this.landed = false;
    if (!this.landKnown) this.landPoint.copy(ctx.motor.snapshot.position);
    const body = ctx.module<GeorgeBody>(GEORGE_BODY_ID);
    const reach = ctx.def.body.radius * (body?.scale ?? 1) * 0.5;
    // One puddle per landing: the nearest, so overlapping puddles never double up.
    const puddle = this.patches.nearestFloor(this.landPoint, MUD_PUDDLE, ctx.def.id, reach, 0.6);
    if (puddle) this.splash(puddle, this.impact);
  }

  /** Enemies standing in a mud puddle take a little damage every tick. */
  private tickStanding(ctx: AbilityContext, dt: number): void {
    const t = this.tuning;
    this.standLeft -= dt;
    if (this.standLeft > 0) return;
    this.standLeft = t.puddleDamageInterval;
    if (t.puddleDamage <= 0) return;
    const { hit } = this;
    hit.damage = t.puddleDamage;
    hit.baseKnockback = 0;
    hit.knockbackGrowth = 0;
    hit.launchAngle = 0;
    for (const p of this.patches.all) {
      if (!p.alive || p.spent || !p.floor || p.kind.id !== MUD_PUDDLE || p.ownerId !== ctx.def.id) continue;
      const radius = this.patches.radiusOf(p);
      _centre.copy(p.position).y += 0.5;
      ctx.combat.forEachInRadius(_centre, radius, ctx.self.id, (c: Combatant) => {
        if (Math.abs(c.position.y - p.position.y) > 1.5) return; // standing in it, not flying over it
        _dir.set(0, 0, 0);
        chestOf(c, _chest);
        ctx.combat.dealHit(c, hit, _dir, ctx.self.id, `${MUD_ID}.puddle`, _chest);
      });
    }
  }

  present(_ctx: PresentContext, frameDt: number): void {
    this.view.update();
    this.waterView.update();
    this.splashView.update(frameDt);
  }

  reset(): void {
    this.patches.clear(this.ctx.def.id);
    this.landed = false;
    this.boostLeft = 0;
  }

  dispose(): void {
    for (const off of this.offs) off();
    this.view.dispose();
    this.waterView.dispose();
    this.splashView.dispose();
  }

  /** Spends the puddle and hits everyone near it once. */
  private splash(puddle: Patch, impact: number): void {
    const { ctx, tuning: t, hit } = this;
    puddle.spent = true;
    // The harder he comes down, the bigger and stronger it is.
    const fall = Math.min(1, Math.max(0, (impact - t.splashFallMin) / Math.max(1, t.splashFallFull - t.splashFallMin)));
    const boost = 1 + (t.splashFallMax - 1) * fall;
    const radius = t.splashRadius * puddle.scale * boost;
    this.splashView.burst(puddle.position.x, puddle.position.y, puddle.position.z, radius);
    _centre.copy(puddle.position).y += 0.4;
    ctx.combat.forEachInRadius(_centre, radius, ctx.self.id, (c: Combatant, distance) => {
      chestOf(c, _chest);
      _dir.copy(_chest).sub(puddle.position); // outward from the puddle
      hit.damage = blastDamage(distance, radius, t.splashDamage * boost, t.splashEdge);
      hit.baseKnockback = t.splashBaseKnockback * boost;
      hit.knockbackGrowth = t.splashKnockbackGrowth;
      hit.launchAngle = t.splashLaunchAngle;
      ctx.combat.dealHit(c, hit, _dir, ctx.self.id, MUD_ID, _chest);
    });
    ctx.events.emit('ability:used', {
      ability: MUD_ID, variant: 'splash', x: puddle.position.x, y: puddle.position.y, z: puddle.position.z,
    });
  }
}
