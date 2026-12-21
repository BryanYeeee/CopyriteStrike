// 3: Sky Breaker (docs/characters/m-man.md §11): he stops dead with a burst sized by how fast he
// was going. Carrying, he hammers them down first.
import { MathUtils, Vector3 } from 'three';
import type { Combatant, HitSpec, Reel } from '../../../combat/types';
import type { ButtonState } from '../../../input/actions';
import { yawFromDirection } from '../../../movement/states/common';
import { Cooldown } from '../../Cooldown';
import type { AbilityContext, AbilityModule, AbilityStatus } from '../../types';
import { FLIGHT } from '../flight';
import { carryOf } from '../zoom/Carry';
import { FLANK } from '../zoom/FlankState';
import { ZOOM } from '../zoom/ZoomState';
import { SKY_BREAKER, SkyBreakerState } from './SkyBreakerState';
import { skyBreakerSection, type SkyBreakerTuning } from './tuning';

const STATES = ['air', FLIGHT, ZOOM, FLANK];
const _dir = new Vector3();
const _flat = new Vector3();
const _chest = new Vector3();
const _at = new Vector3();

export class SkyBreakerAbility implements AbilityModule {
  readonly id = SKY_BREAKER;
  private readonly shown: AbilityStatus = { label: 'Sky Breaker', cooldown: 0, active: false };
  private readonly cooldown = new Cooldown();
  private tuning!: SkyBreakerTuning;
  private state!: SkyBreakerState;
  private ctx!: AbilityContext;
  private running = false;
  private entered = false;
  private speed = 0;
  private scale = 1;
  private held: Combatant | null = null;
  private readonly reel: Reel = {
    point: new Vector3(), speed: 0, popUp: 0, stun: 0, timeLeft: 0,
    follow: true, velocity: new Vector3(),
  };
  private readonly spec: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0 };

  init(ctx: AbilityContext): void {
    this.ctx = ctx;
    this.tuning = ctx.tuning.register(skyBreakerSection, { owner: ctx.def.id });
    this.state = new SkyBreakerState(this.tuning);
    ctx.motor.registerState(this.state);
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    this.cooldown.tick(dt);
    const snap = ctx.motor.snapshot;
    if (this.running) {
      if (snap.stateId === SKY_BREAKER) this.entered = true;
      else if (this.entered) this.stop();
    }
    if (!this.running && button.pressed && this.cooldown.ready && !snap.grounded &&
      STATES.includes(snap.stateId) && ctx.gate.allows('skyBreaker')) this.start(ctx);
    if (this.running && this.entered) this.run(ctx);
    const carrying = !!carryOf(ctx.self)?.held;
    this.shown.label = carrying ? 'Spike' : snap.grounded ? '—' : 'Sky Breaker';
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
    const snap = ctx.motor.snapshot;
    const carry = carryOf(ctx.self);
    this.held = carry?.held ?? null;
    carry?.drop();
    this.speed = snap.velocity.length();
    this.scale = snap.stateId === ZOOM ? 1 : this.tuning.airScale;
    this.running = true;
    this.entered = false;
    this.state.spiking = !!this.held;
    if (this.held) {
      this.reel.hold = Infinity;
      this.reel.pinned = true;
      this.held.reel = this.reel;
      this.raise(ctx, this.held);
    }
    ctx.gate.begin('skyBreaker', () => this.stop());
    ctx.motor.requestState(SKY_BREAKER);
    const { x, y, z } = ctx.self.position;
    ctx.events.emit('ability:used', {
      ability: SKY_BREAKER, variant: 'start', x, y: y + ctx.self.height / 2, z, radius: 2.5,
    });
  }

  private stop(): void {
    if (!this.running) return;
    this.release();
    this.running = false;
    this.ctx.gate.end('skyBreaker');
  }

  private release(): void {
    if (this.held?.reel === this.reel) this.held.reel = null;
    this.held = null;
  }

  private run(ctx: AbilityContext): void {
    if (this.held && this.held.reel !== this.reel) this.held = null;
    if (this.held) this.raise(ctx, this.held);
    if (!this.state.struck) return;
    this.state.struck = false;
    this.cooldown.start(this.tuning.cooldown);
    const held = this.held;
    this.release();
    if (held) {
      this.spike(ctx, held);
      this.watch(ctx);
    }
    this.burst(ctx, held);
  }

  /** The camera tips down after them, keeping its heading. */
  private watch(ctx: AbilityContext): void {
    const look = ctx.intents.cameraForward;
    const down = -MathUtils.degToRad(this.tuning.spikeLook);
    ctx.events.emit('camera:lookTurn', {
      yaw: yawFromDirection(look.x, look.z),
      pitch: Math.min(Math.asin(MathUtils.clamp(look.y, -1, 1)), down),
      delay: 0, time: this.tuning.spikeLookTime,
    });
  }

  /** Overhead in both hands. */
  private raise(ctx: AbilityContext, target: Combatant): void {
    this.reel.point.copy(ctx.self.position).y += ctx.self.height + 0.3 - target.height * 0.25;
  }

  private spike(ctx: AbilityContext, target: Combatant): void {
    const t = this.tuning;
    const spec = this.spec;
    spec.damage = t.spikeDamage;
    spec.baseKnockback = spec.knockbackGrowth = 0;
    spec.fixedLaunch = t.spikeSpeed + t.spikeSpeedGain * this.speed;
    spec.launchAngle = -90;
    spec.landing = 'bounce';
    _flat.set(-Math.sin(ctx.self.facingYaw), 0, -Math.cos(ctx.self.facingYaw));
    _at.copy(target.position).y += target.height / 2;
    ctx.combat.dealHit(target, spec, _flat, ctx.self.id, SKY_BREAKER, _at);
  }

  private burst(ctx: AbilityContext, spiked: Combatant | null): void {
    const t = this.tuning;
    const s = this.speed;
    const k = this.scale;
    const radius = k * Math.min(t.radiusMax, t.radius + t.radiusPerSpeed * s);
    const push = k * Math.min(t.pushMax, t.push + t.pushPerSpeed * s);
    const damage = k * Math.min(t.damageMax, t.damage + t.damagePerSpeed * s);
    _chest.copy(ctx.self.position).y += ctx.self.height / 2;
    ctx.combat.forEachInRadius(_chest, radius, ctx.self.id, (target) => {
      if (target === spiked) return;
      _at.copy(target.position).y += target.height / 2;
      _dir.copy(_at).sub(_chest).normalize();
      const spec = this.spec;
      spec.damage = damage;
      // The push grows with their percent too.
      spec.baseKnockback = spec.knockbackGrowth = push;
      spec.fixedLaunch = undefined;
      spec.launchAngle = MathUtils.radToDeg(Math.asin(MathUtils.clamp(_dir.y, -1, 1)));
      spec.landing = 'bounce';
      _flat.set(_dir.x, 0, _dir.z).normalize();
      ctx.combat.dealHit(target, spec, _flat, ctx.self.id, SKY_BREAKER, _at);
    });
    const { x, y, z } = _chest;
    ctx.events.emit('ability:used', { ability: SKY_BREAKER, variant: 'burst', x, y, z, radius });
  }
}
