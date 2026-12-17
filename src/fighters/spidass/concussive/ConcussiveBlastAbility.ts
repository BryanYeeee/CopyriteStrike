// 2: a spin that shoves everyone near and throws webs all round (docs/spidass-kit.md §7).
import { Vector3 } from 'three';
import { chestOf } from '../../../combat/hitTests';
import type { ProjectileKind } from '../../../combat/Projectiles';
import type { Combatant, HitSpec } from '../../../combat/types';
import type { ButtonState } from '../../../input/actions';
import { Shockwave } from '../../../vfx/Shockwave';
import type { AbilityContext, AbilityModule, AbilityStatus, PresentContext } from '../../types';
import { SPIDASS_ICONS } from '../icons';
import { aimYaw } from '../aiming';
import { isBusy } from '../busy';
import { Cooldown } from '../cooldown';
import { handPoint } from '../hands';
import { concussiveSection, type ConcussiveTuning } from './tuning';

export const CONCUSSIVE_ID = 'spidass.concussiveBlast';

const _from = new Vector3();
const _dir = new Vector3();
const _at = new Vector3();
const _center = new Vector3();

export class ConcussiveBlastAbility implements AbilityModule {
  readonly id = CONCUSSIVE_ID;
  private tuning!: ConcussiveTuning;
  private context!: AbilityContext;
  private wave!: Shockwave;
  private web!: ProjectileKind;
  private readonly cooldown = new Cooldown();
  readonly icon = SPIDASS_ICONS.concussive;
  private readonly shown: AbilityStatus = { label: 'Blast', cooldown: 0, active: false };
  /** The spin in progress: time into it, webs out so far, and where it began. */
  private time = 0;
  private fired = 0;
  private count = 0;
  private startYaw = 0;
  private readonly shock: HitSpec = {
    damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0,
  };

  get visual() {
    return this.wave.mesh;
  }

  init(ctx: AbilityContext): void {
    this.context = ctx;
    const t = ctx.tuning.register(concussiveSection, { owner: ctx.def.id });
    this.tuning = t;
    this.wave = new Shockwave(ctx.vfx);
    const hit: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0 };
    this.web = {
      id: 'concussive', gravity: 0, splat: true, strand: true,
      get radius() { return t.ringWebRadius; },
      get straightTime() { return t.ringWebLifetime; },
      get lifetime() { return t.ringWebLifetime; },
      get hit() {
        hit.damage = t.ringWebDamage;
        hit.baseKnockback = t.ringWebBaseKnockback;
        hit.knockbackGrowth = t.ringWebKnockbackGrowth;
        hit.launchAngle = t.ringWebLaunchAngle;
        return hit;
      },
    };
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    this.cooldown.tick(dt);
    if (button.pressed && this.cooldown.ready && !isBusy(ctx.motor.snapshot.stateId)) {
      this.start(ctx);
    }
    if (this.fired < this.count) this.spin(ctx, dt);
    this.shown.cooldown = this.cooldown.share;
    this.shown.active = this.fired < this.count;
  }

  status(): Readonly<AbilityStatus> {
    return this.shown;
  }

  present(_: PresentContext, frameDt: number): void {
    this.wave.update(frameDt);
  }

  dispose(): void {
    this.wave.dispose();
  }

  private start(ctx: AbilityContext): void {
    const t = this.tuning;
    this.cooldown.start(t.cooldown);
    this.time = 0;
    this.fired = 0;
    this.count = t.ringWebCount;
    this.startYaw = aimYaw(ctx);
    _center.copy(ctx.motor.snapshot.position).y += ctx.def.body.tetherOrigin;
    ctx.combat.forEachInRadius(_center, t.shockRadius, ctx.self.id, this.shove);
    this.wave.burst(_center, t.shockRadius);
    const { x, y, z } = _center;
    ctx.events.emit('ability:used', {
      ability: CONCUSSIVE_ID, x, y, z, radius: t.shockRadius, duration: t.spinDuration,
    });
  }

  private readonly shove = (target: Combatant): void => {
    const t = this.tuning;
    const ctx = this.context;
    this.shock.damage = t.shockDamage;
    this.shock.baseKnockback = t.shockBaseKnockback;
    this.shock.knockbackGrowth = t.shockKnockbackGrowth;
    this.shock.launchAngle = t.shockLaunchAngle;
    _dir.copy(target.position).sub(ctx.motor.snapshot.position);
    ctx.combat.dealHit(target, this.shock, _dir, ctx.self.id, CONCUSSIVE_ID, chestOf(target, _at));
  };

  /** Releases the webs that have come due as he turns. */
  private spin(ctx: AbilityContext, dt: number): void {
    const t = this.tuning;
    const due = Math.min(this.count, Math.floor((this.time / t.spinDuration) * this.count) + 1);
    const { position } = ctx.motor.snapshot;
    for (; this.fired < due; this.fired++) {
      const yaw = this.startYaw + (Math.PI * 2 * this.fired) / this.count;
      const hand = this.fired % 2 === 0 ? 'R' : 'L';
      handPoint(position, yaw, ctx.def.body.standingHeight, hand, _from);
      _from.y = position.y + ctx.def.body.tetherOrigin;
      _dir.set(-Math.sin(yaw), 0, -Math.cos(yaw)).multiplyScalar(t.ringWebSpeed);
      ctx.projectiles.spawn(this.web, _from, _dir, ctx.self.id);
    }
    this.time += dt;
  }
}
