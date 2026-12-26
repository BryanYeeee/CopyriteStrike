// 4: lob a wrapped bomb that bursts into a blast and a spray of webs (docs/spidass-kit.md §9).
import { Vector3 } from 'three';
import { blastDamage } from '../../../combat/blast';
import { chestOf } from '../../../combat/hitTests';
import type { Projectile, ProjectileKind } from '../../../combat/Projectiles';
import type { Combatant, HitSpec } from '../../../combat/types';
import type { ButtonState } from '../../../input/actions';
import type { AbilityContext, AbilityModule, AbilityStatus } from '../../types';
import { SPIDASS_ICONS } from '../icons';
import { faceAim, shotYaw, towardAim } from '../aiming';
import { isBusy } from '../busy';
import { Cooldown } from '../cooldown';
import { handPoint } from '../hands';
import { shardDirection } from './blast';
import { webBombSection, type WebBombTuning } from './tuning';

export const BOMB_ID = 'spidass.webBomb';

/** How long the body stays turned to the throw (s). */
const FACE_TIME = 0.3;
/** Closer than this to straight below, the blast sends them straight up (m). */
const OVERHEAD = 0.05;
const _from = new Vector3();
const _velocity = new Vector3();
const _centre = new Vector3();
const _dir = new Vector3();
const _chest = new Vector3();

export class WebBombAbility implements AbilityModule {
  readonly id = BOMB_ID;
  private tuning!: WebBombTuning;
  private context!: AbilityContext;
  private bomb!: ProjectileKind;
  private shard!: ProjectileKind;
  private readonly cooldown = new Cooldown();
  readonly icon = SPIDASS_ICONS.webBomb;
  private readonly shown: AbilityStatus = { label: 'Bomb', cooldown: 0, active: false };
  private facing = 0;
  /** Who the latest blast caught: its shards pass them by, or they would cancel the launch. */
  private readonly caught = new Set<string>();
  private readonly blastHit: HitSpec = {
    damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0,
  };

  init(ctx: AbilityContext): void {
    this.context = ctx;
    const t = ctx.tuning.register(webBombSection, { owner: ctx.def.id });
    this.tuning = t;
    const small: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0 };
    const burst = (p: Projectile) => this.explode(p.position);
    this.bomb = {
      coverDamage: () => t.blastDamage,
      id: 'webBomb', straightTime: 0, hit: null, splat: false, blink: true,
      get radius() { return t.bombRadius; },
      get gravity() { return t.bombGravity; },
      get lifetime() { return t.fuseTime; },
      onImpact: burst,
      onExpire: burst,
    };
    this.shard = {
      id: 'webShard', straightTime: 0, splat: true, strand: true,
      spares: (c) => this.caught.has(c.id),
      get radius() { return 0.15; },
      get gravity() { return t.bombGravity; },
      get lifetime() { return t.shardLifetime; },
      get hit() {
        small.damage = t.shardDamage;
        small.baseKnockback = t.shardBaseKnockback;
        small.knockbackGrowth = t.shardKnockbackGrowth;
        small.launchAngle = t.shardLaunchAngle;
        return small;
      },
    };
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    this.cooldown.tick(dt);
    this.facing = Math.max(0, this.facing - dt);
    if (button.pressed && this.cooldown.ready && !isBusy(ctx.motor.snapshot.stateId)) {
      this.throwBomb(ctx);
    }
    if (this.facing > 0) faceAim(ctx);
    this.shown.cooldown = this.cooldown.share;
    this.shown.active = this.facing > 0;
  }

  status(): Readonly<AbilityStatus> {
    return this.shown;
  }

  dispose(): void {}

  private throwBomb(ctx: AbilityContext): void {
    const t = this.tuning;
    this.cooldown.start(t.cooldown);
    this.facing = FACE_TIME;
    const { position } = ctx.motor.snapshot;
    handPoint(position, shotYaw(ctx), ctx.def.body.standingHeight, 'R', _from);
    towardAim(ctx, _from, _velocity).multiplyScalar(t.throwSpeed);
    _velocity.y += t.throwUp;
    ctx.projectiles.spawn(this.bomb, _from, _velocity, ctx.self.id);
    ctx.events.emit('ability:used', { ability: BOMB_ID, hand: 'R' });
  }

  private explode(at: Vector3): void {
    const ctx = this.context;
    const t = this.tuning;
    _centre.copy(at);
    this.caught.clear();
    ctx.combat.forEachInRadius(_centre, t.blastRadius, ctx.self.id, this.catch);
    ctx.events.emit('combat:explosion', {
      x: _centre.x, y: _centre.y, z: _centre.z, radius: t.blastRadius, lightColor: 0x94dfff,
    });
    for (let i = 0; i < t.shardCount; i++) {
      shardDirection(i, t.shardCount, _velocity).multiplyScalar(t.shardSpeed);
      ctx.projectiles.spawn(this.shard, _centre, _velocity, ctx.self.id);
    }
  }

  private readonly catch = (target: Combatant, distance: number): void => {
    const t = this.tuning;
    const hit = this.blastHit;
    this.caught.add(target.id);
    chestOf(target, _chest);
    _dir.copy(_chest).sub(_centre);
    hit.damage = blastDamage(distance, t.blastRadius, t.blastDamage, t.blastEdgeFactor);
    hit.baseKnockback = t.blastBaseKnockback;
    hit.knockbackGrowth = t.blastKnockbackGrowth;
    const overhead = _dir.y > 0 && Math.hypot(_dir.x, _dir.z) < OVERHEAD;
    hit.launchAngle = overhead ? 90 : t.blastLaunchAngle;
    this.context.combat.dealHit(target, hit, _dir, this.context.self.id, BOMB_ID, _chest);
  };
}
