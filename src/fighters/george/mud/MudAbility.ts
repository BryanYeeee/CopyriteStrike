// LMB: scoop mud and throw it (docs/characters/george-pig.md §5). A mud ball leaves a puddle
// where it lands, on whatever it hits. Held, it keeps throwing every `mudThrowInterval`.
import * as THREE from 'three';
import type { Projectile, ProjectileKind } from '../../../combat/Projectiles';
import type { HitSpec } from '../../../combat/types';
import type { ButtonState } from '../../../input/actions';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import type { AbilityContext, AbilityModule, AbilityStatus, PresentContext } from '../../types';
import { towardAim } from '../aiming';
import { GEORGE_ICONS } from '../icons';
import { GEORGE_BODY_ID, type GeorgeBody } from '../GeorgeBody';
import { BunnyHopAbility, HOP_TARGET_TAG } from '../hop/BunnyHopAbility';
import { HOP_ABILITY, HOP_STATE, type HopState } from '../hop/HopState';
import { GroundPatchesAbility, MUD_ID, PATCHES_ID } from './GroundPatchesAbility';
import { leadVelocity, turnToward } from './mudHop';
import { mudSection, type MudHopTuning, type MudTuning } from './tuning';

/** What the presenter offers the mud ability. */
export interface ScoopHost {
  beginScoop(): void;
}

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
const _delta = new THREE.Vector3();
const _heading = new THREE.Vector3();
const _ray = new THREE.Vector3();
/** Lead-thrown balls in flight, by serial, so their puddles are tagged as hop targets. */
const LEAD_SLOTS = 8;

export class MudAbility implements AbilityModule {
  readonly id = MUD_ID;
  readonly icon = GEORGE_ICONS.shovel;
  private ctx!: AbilityContext;
  private tuning!: MudTuning;
  private kind!: ProjectileKind;
  private scooping = false;
  private windupLeft = 0;
  private cooldown = 0;
  private mudHop: MudHopTuning | null = null;
  private readonly leadSerials = new Array<number>(LEAD_SLOTS).fill(0);
  private leadCursor = 0;
  /** Hop count at the last throw, and at the last tick (a change is a takeoff). */
  private lastThrowHops = -Infinity;
  private seenHops = 0;
  /** True during the hop before a scheduled takeoff throw (the presenter scoops then). */
  throwScheduled = false;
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
    this.mudHop ??= ctx.tuning.sections({ owner: ctx.def.id })
      .find((x) => x.key === `${ctx.def.id}.mudHop`)!.values as unknown as MudHopTuning;
    const hop = ctx.motor.snapshot.stateId === HOP_STATE
      ? ctx.module<BunnyHopAbility>(HOP_ABILITY)?.state ?? null : null;
    this.throwScheduled = false;
    // As a dinosaur LMB is his; the scoop stops and nothing starts.
    const pig = ctx.module<GeorgeBody>(GEORGE_BODY_ID)?.form !== 'dino';
    if (this.scooping) {
      this.windupLeft -= dt;
      if (this.windupLeft <= 0) this.release(ctx);
    } else if (!pig) {
      this.lastThrowHops = -Infinity;
    } else if (hop) {
      this.hopCadence(ctx, button, hop);
    } else {
      this.lastThrowHops = -Infinity;
      if (button.held && this.cooldown <= 0 && ctx.gate.allows(MUD_ACTION)) this.start(ctx);
    }
    this.seenHops = hop ? hop.hops : 0;
    const interval = this.tuning.mudThrowInterval;
    this.shown.cooldown = interval > 0 ? this.cooldown / interval : 0;
    this.shown.active = this.scooping;
  }

  /**
   * While hopping: a fresh press throws at once. Held, later throws leave exactly at hop
   * takeoffs, every `mudHopEvery` hops, skipping the windup.
   */
  private hopCadence(ctx: AbilityContext, button: Readonly<ButtonState>, hop: HopState): void {
    const every = this.mudHop!.mudHopEvery;
    this.throwScheduled = button.held && hop.hops + 1 - this.lastThrowHops >= every;
    if (!ctx.gate.allows(MUD_ACTION)) return;
    const takeoff = hop.hops !== this.seenHops;
    if (button.pressed && this.cooldown <= 0) this.start(ctx);
    else if (button.held && takeoff && hop.hops - this.lastThrowHops >= every) {
      ctx.gate.begin(MUD_ACTION);
      ctx.events.emit('ability:used', { ability: MUD_ID, variant: 'scoop', hand: 'R' });
      this.release(ctx);
    }
  }

  present({ presenter }: PresentContext): void {
    // The hop before a scheduled takeoff throw: the scoop plays then, the fling at the takeoff.
    if (this.throwScheduled && !this.scooping) {
      (presenter as Partial<ScoopHost>).beginScoop?.();
    }
  }

  status(): Readonly<AbilityStatus> {
    return this.shown;
  }

  reset(): void {
    this.scooping = false;
    this.windupLeft = 0;
    this.cooldown = 0;
    this.lastThrowHops = -Infinity;
    this.leadSerials.fill(0);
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
    const hop = ctx.motor.snapshot.stateId === HOP_STATE
      ? ctx.module<BunnyHopAbility>(HOP_ABILITY)?.state : undefined;
    const lead = hop ? this.leadVelocity(ctx, hop) : false;
    if (!lead) _velocity.copy(_dir).multiplyScalar(this.tuning.mudSpeed);
    const ball = ctx.projectiles.spawn(this.kind, _from, _velocity, ctx.self.id);
    if (lead && hop) {
      this.leadSerials[this.leadCursor++ % LEAD_SLOTS] = ball.serial;
      this.lastThrowHops = hop.hops;
    }
    ctx.events.emit('ability:used', { ability: MUD_ID, variant: 'throw', hand: 'R' });
  }

  /**
   * Where the next hop lands: his velocity's heading, bent toward the crosshair by up to
   * `mudLeadAim`, carried for the rest of this hop plus one. Writes the ballistic velocity that
   * puts a ball there to `_velocity`; false if there is no floor to aim at.
   */
  private leadVelocity(ctx: AbilityContext, hop: HopState): boolean {
    const m = this.mudHop!;
    const { position, velocity } = ctx.motor.snapshot;
    const speed = Math.hypot(velocity.x, velocity.z);
    const aim = ctx.aim.dir;
    const aimLen = Math.hypot(aim.x, aim.z);
    if (speed < 1 || aimLen < 1e-4) return false;
    _heading.set(0, 0, 0);
    turnToward(velocity.x / speed, velocity.z / speed, aim.x / aimLen, aim.z / aimLen,
      m.mudLeadAim * (Math.PI / 180), _heading);
    const lead = hop.nominalRemaining + hop.hopTime;
    _ray.set(position.x + _heading.x * speed * lead, position.y + 3, position.z + _heading.z * speed * lead);
    if (!ctx.physics.raycast(_ray, DOWN, 6, SOLIDS, _hit)) return false;
    _point.set(_ray.x, _ray.y - _hit.distance, _ray.z);
    const flight = m.mudLeadFlight * lead;
    _delta.copy(_point).sub(_from);
    leadVelocity(_delta, flight, this.tuning.mudGravity, _velocity);
    return true;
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
      patches.spawnPuddle(_point, normal, this.leadSerials.includes(p.serial) ? HOP_TARGET_TAG : 0);
    } else if (hitEnemy && this.ctx.physics.raycast(point, DOWN, this.tuning.mudDropReach, SOLIDS, _hit)) {
      if (_hit.normal.y < FLOOR_NORMAL_Y) return;
      _point.copy(point).addScaledVector(DOWN, _hit.distance);
      patches.spawnPuddle(_point, _hit.normal);
    }
  }
}
