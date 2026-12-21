// 2: Meteor Dive (docs/characters/m-man.md §10). Everything round the impact goes up; one carried
// down with him is slammed into the floor instead.
import { Vector3 } from 'three';
import type { Combatant, HitSpec, Reel } from '../../../combat/types';
import type { ButtonState } from '../../../input/actions';
import { Cooldown } from '../../Cooldown';
import { MMAN_ICONS } from '../icons';
import type { AbilityContext, AbilityModule, AbilityStatus } from '../../types';
import { FLIGHT } from '../flight';
import { lookDown } from '../lookDown';
import { carryOf } from '../zoom/Carry';
import { FLANK } from '../zoom/FlankState';
import { ZOOM } from '../zoom/ZoomState';
import { METEOR, MeteorState } from './MeteorState';
import { meteorSection, type MeteorTuning } from './tuning';

const STATES = ['ground', 'air', 'slide', FLIGHT, ZOOM, FLANK];
const _dir = new Vector3();
const _at = new Vector3();

export class MeteorAbility implements AbilityModule {
  readonly icon = MMAN_ICONS.meteor;
  readonly id = METEOR;
  private readonly shown: AbilityStatus = { label: 'Meteor', cooldown: 0, active: false };
  private readonly cooldown = new Cooldown();
  private tuning!: MeteorTuning;
  private state!: MeteorState;
  private ctx!: AbilityContext;
  private running = false;
  private entered = false;
  private dragged: Combatant | null = null;
  private readonly reel: Reel = {
    point: new Vector3(), speed: 0, popUp: 0, stun: 0, timeLeft: 0,
    follow: true, velocity: new Vector3(),
  };
  private readonly spec: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0 };

  init(ctx: AbilityContext): void {
    this.ctx = ctx;
    this.tuning = ctx.tuning.register(meteorSection, { owner: ctx.def.id });
    this.state = new MeteorState(this.tuning);
    ctx.motor.registerState(this.state);
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    this.cooldown.tick(dt);
    const stateId = ctx.motor.snapshot.stateId;
    if (this.running) {
      if (stateId === METEOR) this.entered = true;
      else if (this.entered) this.stop();
    }
    if (!this.running && button.pressed && this.cooldown.ready && STATES.includes(stateId) &&
      ctx.gate.allows('meteor')) this.start(ctx);
    if (this.running) this.run(ctx, dt);
    this.shown.active = this.running;
    this.shown.cooldown = this.cooldown.share;
  }

  status(): Readonly<AbilityStatus> { return this.shown; }

  reset(): void {
    this.stop();
    this.cooldown.start(0);
  }

  dispose(): void {}

  private start(ctx: AbilityContext): void {
    const carry = carryOf(ctx.self);
    const held = carry?.held ?? null;
    carry?.drop();
    this.running = true;
    this.entered = false;
    this.dragged = held;
    if (held) {
      this.reel.hold = Infinity;
      this.reel.pinned = true;
      held.reel = this.reel;
      this.place(ctx, held);
    }
    ctx.gate.begin('meteor', () => this.stop());
    ctx.motor.requestState(METEOR);
    lookDown(ctx, this.tuning.diveLook, this.tuning.diveLookTime);
  }

  private stop(): void {
    if (!this.running) return;
    this.release();
    this.running = false;
    this.ctx.gate.end('meteor');
  }

  private release(): void {
    if (this.dragged?.reel === this.reel) this.dragged.reel = null;
    this.dragged = null;
  }

  private run(ctx: AbilityContext, dt: number): void {
    const state = this.state;
    if (!this.entered) return;
    if (this.dragged && this.dragged.reel !== this.reel) this.dragged = null;
    if (this.dragged) this.place(ctx, this.dragged, dt);
    if (state.impacted) {
      state.impacted = false;
      this.impact(ctx);
    }
    // LMB and RMB cut the kneel short, so he can chase.
    if (state.phase === 'kneel' && state.time >= this.tuning.cancelAfter &&
      (ctx.buttons.raw('primary').pressed || ctx.buttons.raw('secondary').pressed)) {
      state.cancelled = true;
      this.stop();
    }
  }

  /** Under his fists. */
  private place(ctx: AbilityContext, target: Combatant, dt = 0): void {
    this.reel.point.copy(ctx.self.position);
    this.reel.point.y -= target.height * 0.8 + Math.max(0, -ctx.motor.snapshot.velocity.y) * dt;
  }

  private impact(ctx: AbilityContext): void {
    const t = this.tuning;
    const fall = this.state.fall;
    const radius = Math.min(t.radiusMax, t.radius + t.radiusPerM * fall);
    this.cooldown.start(t.cooldown);
    const held = this.dragged;
    this.release();
    if (held) this.slam(ctx, held);
    ctx.combat.forEachInRadius(ctx.self.position, radius, ctx.self.id, (target) => {
      if (target === held) return;
      const spec = this.spec;
      spec.damage = Math.min(t.damageMax, t.damage + t.damagePerM * fall);
      spec.baseKnockback = t.upBase;
      spec.knockbackGrowth = t.upGrowth;
      spec.fixedLaunch = spec.stun = spec.landing = undefined;
      spec.launchAngle = t.upAngle;
      this.hit(ctx, target);
    });
    const { x, y, z } = ctx.self.position;
    ctx.events.emit('ability:used', { ability: METEOR, variant: 'impact', x, y, z, radius });
  }

  private slam(ctx: AbilityContext, target: Combatant): void {
    const t = this.tuning;
    const spec = this.spec;
    spec.damage = t.dragDamage;
    spec.baseKnockback = spec.knockbackGrowth = 0;
    spec.fixedLaunch = t.dragSlamSpeed;
    spec.launchAngle = -90;
    spec.stun = ctx.combat.stunFor(t.dragDownTime, t.dragSlamSpeed);
    spec.landing = 'stick';
    this.hit(ctx, target);
  }

  private hit(ctx: AbilityContext, target: Combatant): void {
    _dir.copy(target.position).sub(ctx.self.position).setY(0);
    if (_dir.lengthSq() < 1e-6) _dir.set(-Math.sin(ctx.self.facingYaw), 0, -Math.cos(ctx.self.facingYaw));
    _at.copy(target.position).y += target.height / 2;
    ctx.combat.dealHit(target, this.spec, _dir.normalize(), ctx.self.id, METEOR, _at);
  }
}
