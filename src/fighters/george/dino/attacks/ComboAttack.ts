// LMB as a dinosaur: chomp → tail L → tail R → chomp … (docs/characters/george-pig.md §11.4).
// Each step is startup → active → recovery. A press after the startup queues the next step.
import * as THREE from 'three';
import type { Combatant, HitSpec } from '../../../../combat/types';
import type { ButtonState } from '../../../../input/actions';
import type { AbilityContext } from '../../../types';
import type { GeorgeBody } from '../../GeorgeBody';
import { COMBO_STEPS, inSweptSector, tailAngle, type ComboStep } from './tailAngle';
import type { DinoAttackTuning } from './tuning';

export const ATTACK_ACTION = 'dinoAttack';
export const DINO_ABILITY = 'george.dino';
/** The hit distances are metres at this size. */
export const REFERENCE_SCALE = 2.8;
// Holding the button keeps the combo going; a press still queues the next step.
const MAX_HITS = 8;
const _facing = new THREE.Vector3();
const _centre = new THREE.Vector3();
const _hips = new THREE.Vector3();
const _chest = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _hit = new THREE.Vector3();

type Phase = 'idle' | 'startup' | 'active' | 'recovery';

export class ComboAttack {
  phase: Phase = 'idle';
  /** The step running, or the one a press would start next. */
  step = 0;
  private time = 0;
  private queued = false;
  private window = 0;
  private lastTail = 0;
  private readonly hits: string[] = [];
  private readonly spec: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0 };

  constructor(
    private readonly t: DinoAttackTuning,
    private readonly body: () => GeorgeBody,
  ) {}

  get name(): ComboStep {
    return COMBO_STEPS[this.step]!;
  }

  /** Progress through the active time, 0..1. */
  get progress(): number {
    return this.phase === 'active' ? Math.min(1, this.time / this.activeTime()) : 0;
  }

  /** The distances' scale: they follow the body if it is retuned. */
  scale(): number {
    return this.body().dino.dinoScale / REFERENCE_SCALE;
  }

  tick(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number, allowed: boolean): void {
    if (!allowed) {
      this.cancel(ctx);
      return;
    }
    this.time += dt;
    switch (this.phase) {
      case 'idle':
        if (this.window > 0) {
          this.window -= dt;
          if (this.window <= 0) this.step = 0; // no press in time: back to the chomp
        }
        if ((button.pressed || button.held) && ctx.gate.allows(ATTACK_ACTION)) this.begin(ctx);
        break;
      case 'startup':
        if (this.time >= this.startup()) this.activate(ctx);
        break;
      case 'active':
        if (button.pressed || button.held) this.queued = true;
        this.activeTick(ctx);
        if (this.time >= this.activeTime()) this.recover(ctx);
        break;
      default:
        if (button.pressed || button.held) this.queued = true;
        if (this.time >= this.recovery()) this.finish(ctx);
    }
  }

  /** An ended form or a respawn: the step stops cleanly. */
  cancel(ctx: AbilityContext): void {
    if (this.phase === 'idle') return;
    this.phase = 'idle';
    this.queued = false;
    this.step = 0;
    this.body().actionScale = 1;
    ctx.gate.end(ATTACK_ACTION);
  }

  private startup(): number {
    return this.name === 'chomp' ? this.t.chompStartup : this.t.tailStartup;
  }

  private activeTime(): number {
    return this.name === 'chomp' ? this.t.chompActive : this.t.tailActive;
  }

  private recovery(): number {
    return this.name === 'chomp' ? this.t.chompRecovery : this.t.tailRecovery;
  }

  private begin(ctx: AbilityContext): void {
    this.phase = 'startup';
    this.time = 0;
    this.queued = false;
    this.hits.length = 0;
    ctx.events.emit('ability:used', { ability: DINO_ABILITY, variant: `${this.name}Start`, duration: this.startup() });
    ctx.gate.begin(ATTACK_ACTION);
    this.body().actionScale = this.t.attackMoveScale;
  }

  private activate(ctx: AbilityContext): void {
    this.phase = 'active';
    this.time = 0;
    this.lastTail = this.tailNow();
    if (this.name === 'chomp') {
      const yaw = ctx.motor.snapshot.facingYaw;
      _facing.set(-Math.sin(yaw), 0, -Math.cos(yaw));
      ctx.motor.addVelocity(_dir.copy(_facing).multiplyScalar(this.t.chompLunge));
    }
    ctx.events.emit('ability:used', { ability: DINO_ABILITY, variant: this.name, duration: this.activeTime() });
  }

  private recover(ctx: AbilityContext): void {
    this.phase = 'recovery';
    this.time = 0;
    ctx.gate.end(ATTACK_ACTION); // the recovery is cancellable, so it isn't gated
    this.body().actionScale = 1;
  }

  private finish(ctx: AbilityContext): void {
    const next = (this.step + 1) % COMBO_STEPS.length;
    this.step = next;
    if (this.queued && ctx.gate.allows(ATTACK_ACTION)) {
      this.begin(ctx);
    } else {
      this.phase = 'idle';
      this.window = this.t.comboWindow;
    }
  }

  private tailNow(): number {
    return tailAngle(this.name, this.progress, (this.t.tailArc * Math.PI) / 180);
  }

  private activeTick(ctx: AbilityContext): void {
    if (this.name === 'chomp') this.chomp(ctx);
    else this.tail(ctx);
  }

  private alreadyHit(id: string): boolean {
    if (this.hits.includes(id)) return true;
    if (this.hits.length < MAX_HITS) this.hits.push(id);
    return false;
  }

  private chomp(ctx: AbilityContext): void {
    const { t, spec } = this;
    const k = this.scale();
    const yaw = ctx.motor.snapshot.facingYaw;
    _facing.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    _centre.copy(ctx.motor.snapshot.position).addScaledVector(_facing, t.chompReach * k);
    _centre.y += t.chompHeight * k;
    ctx.combat.forEachInRadius(_centre, t.chompRadius * k, ctx.self.id, (c: Combatant) => {
      if (this.alreadyHit(c.id)) return;
      spec.damage = t.chompDamage;
      spec.baseKnockback = t.chompBaseKnockback;
      spec.knockbackGrowth = t.chompKnockbackGrowth;
      spec.launchAngle = t.chompLaunchAngle;
      _hit.copy(c.position).y += c.height * 0.6;
      ctx.combat.dealHit(c, spec, _facing, ctx.self.id, `${DINO_ABILITY}.chomp`, _hit);
    });
  }

  /** The ring sector swept this tick: distance from the hips, height, and angle from his front. */
  private tail(ctx: AbilityContext): void {
    const { t, spec } = this;
    const k = this.scale();
    const snap = ctx.motor.snapshot;
    const yaw = snap.facingYaw;
    const now = this.tailNow();
    const sign = this.name === 'tailL' ? 1 : -1;
    _hips.copy(snap.position);
    _hips.y += ctx.motor.body.standingHeight * 0.4;
    for (const c of ctx.combat.all) {
      if (c.id === ctx.self.id) continue;
      _chest.copy(c.position).y += c.height * 0.5;
      const dx = _chest.x - _hips.x;
      const dz = _chest.z - _hips.z;
      const distance = Math.hypot(dx, dz);
      if (distance < t.tailInner * k || distance > t.tailReach * k) continue;
      if (Math.abs(_chest.y - _hips.y) > t.tailHeight * k) continue;
      // His own frame: forward is (−sin yaw, −cos yaw), left is (−cos yaw, sin yaw).
      const forward = dx * -Math.sin(yaw) + dz * -Math.cos(yaw);
      const left = dx * -Math.cos(yaw) + dz * Math.sin(yaw);
      const angle = Math.atan2(left, forward);
      if (!inSweptSector(angle, this.lastTail, now) || this.alreadyHit(c.id)) continue;
      // The swing's tangent plus half the way out.
      const tx = (-Math.sin(angle) * -Math.sin(yaw) + Math.cos(angle) * -Math.cos(yaw)) * sign;
      const tz = (-Math.sin(angle) * -Math.cos(yaw) + Math.cos(angle) * Math.sin(yaw)) * sign;
      _dir.set(tx + (dx / distance) * 0.5, 0, tz + (dz / distance) * 0.5).normalize();
      spec.damage = t.tailDamage;
      spec.baseKnockback = t.tailBaseKnockback;
      spec.knockbackGrowth = t.tailKnockbackGrowth;
      spec.launchAngle = t.tailLaunchAngle;
      ctx.combat.dealHit(c, spec, _dir, ctx.self.id, `${DINO_ABILITY}.${this.name}`, _chest);
    }
    this.lastTail = now;
  }
}
