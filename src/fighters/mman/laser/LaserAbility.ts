// 1: laser eyes, held (docs/characters/m-man.md §9): a hitscan beam from his eyes on a fuel
// gauge. Zooming with it on is plain flight, which ZoomState sees to.
import { MathUtils, Vector3 } from 'three';
import { createCombatHit } from '../../../combat/CombatWorld';
import type { HitSpec } from '../../../combat/types';
import type { ButtonState } from '../../../input/actions';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import { MMAN_ICONS } from '../icons';
import type { AbilityContext, AbilityModule, AbilityStatus, AbilitySlot } from '../../types';
import { FLIGHT } from '../flight';
import { ZOOM } from '../zoom/ZoomState';
import { HOVER, HoverState } from './HoverState';
import { laserSection, type LaserTuning } from './tuning';

export const LASER = 'mman.laser';
/** His eyes, as a share of his height, and how far in front of him (m). */
const EYES = 0.84;
/** Seconds between telling the view where the beam ends. */
const SHOW_EVERY = 0.05;
const STATES = ['ground', 'air', 'slide', FLIGHT, ZOOM, HOVER];

const level = createHit();
const body = createCombatHit();
const _eye = new Vector3();
const _dir = new Vector3();
const _flat = new Vector3();

export class LaserAbility implements AbilityModule {
  readonly icon = MMAN_ICONS.laser;
  readonly id = LASER;
  private readonly shown: AbilityStatus = { label: 'Laser', cooldown: 0, active: false, hold: true, progress: 1 };
  private tuning!: LaserTuning;
  private state!: HoverState;
  private ctx!: AbilityContext;
  private firing = false;
  private fuel = 0;
  private sinceFired = 0;
  private hitIn = 0;
  private showIn = 0;
  /** Ran dry: nothing until the key is let go. */
  private spent = false;
  private readonly spec: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0 };

  init(ctx: AbilityContext): void {
    this.ctx = ctx;
    this.tuning = ctx.tuning.register(laserSection, { owner: ctx.def.id });
    this.state = new HoverState(this.tuning);
    ctx.motor.registerState(this.state);
    this.fuel = this.tuning.laserFuel;
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    const t = this.tuning;
    const stateId = ctx.motor.snapshot.stateId;
    if (!button.held) this.spent = false;
    if (this.firing && (!button.held || !STATES.includes(stateId))) this.stop();
    if (!this.firing && button.held && !this.spent && STATES.includes(stateId) &&
      this.fuel >= Math.min(t.restartFuel, t.laserFuel) && this.fuel > 0 && ctx.gate.allows('laser') &&
      !ctx.gate.isRunning('carry')) { // carrying, 1 is heat vision (T116)
      this.firing = true;
      this.hitIn = this.showIn = 0;
      ctx.gate.begin('laser', () => this.stop());
    }
    if (this.firing) {
      if (stateId !== ZOOM && stateId !== HOVER) ctx.motor.requestState(HOVER);
      this.state.done = false;
      this.fire(ctx, dt);
      this.sinceFired = 0;
      this.fuel = Math.max(0, this.fuel - dt);
      if (this.fuel <= 1e-9) {
        this.spent = true;
        this.stop();
      }
    } else {
      this.sinceFired += dt;
      if (this.sinceFired >= t.regenDelay) this.fuel = Math.min(t.laserFuel, this.fuel + t.laserRegen * dt);
    }
    this.shown.active = this.firing;
    this.shown.progress = Math.min(1, this.fuel / t.laserFuel);
    this.shown.cooldown = this.firing ? 0 : 1 - this.shown.progress;
  }

  status(): Readonly<AbilityStatus> { return this.shown; }
  statusTag(): string | null { return this.firing ? 'LASER' : null; }
  /** Rooted or flying, he can't punch with the beam on. */
  slotLabel(slot: AbilitySlot): string | null { return this.firing && slot === 'primary' ? '—' : null; }

  reset(): void {
    this.stop();
    this.fuel = this.tuning.laserFuel;
    this.spent = false;
  }

  dispose(): void {}

  private stop(): void {
    if (!this.firing) return;
    this.firing = false;
    this.state.done = true;
    this.ctx.gate.end('laser');
    this.ctx.events.emit('ability:used', { ability: LASER, variant: 'off' });
  }

  private fire(ctx: AbilityContext, dt: number): void {
    const t = this.tuning;
    _eye.copy(ctx.self.position).y += ctx.self.height * EYES;
    _dir.copy(ctx.aim.point).sub(_eye);
    if (_dir.lengthSq() < 1) _dir.copy(ctx.intents.cameraForward);
    _dir.normalize();
    let distance = t.laserRange;
    if (ctx.physics.raycast(_eye, _dir, distance, SOLIDS, level)) distance = level.distance;
    distance = ctx.combat.sightDistance(_eye, _dir, distance, ctx.self.id);
    const struck = ctx.combat.raycast(_eye, _dir, distance, ctx.self.id, body) ? body.combatant : null;
    if (struck) distance = body.distance;
    this.hitIn -= dt;
    this.showIn -= dt;
    _eye.addScaledVector(_dir, distance); // now the far end
    if (struck && this.hitIn <= 1e-9) {
      this.hitIn = t.laserTick;
      const spec = this.spec;
      spec.damage = t.tickDamage;
      spec.fixedLaunch = t.laserPush;
      spec.launchAngle = MathUtils.radToDeg(Math.asin(MathUtils.clamp(_dir.y, -1, 1)));
      spec.stun = t.laserStun;
      spec.sparkColor = 0xff4030;
      _flat.set(_dir.x, 0, _dir.z).normalize();
      ctx.combat.dealHit(struck, spec, _flat, ctx.self.id, LASER, _eye);
    }
    if (this.showIn <= 1e-9) {
      this.showIn = SHOW_EVERY;
      ctx.events.emit('ability:used', { ability: LASER, variant: 'beam', x: _eye.x, y: _eye.y, z: _eye.z });
    }
  }
}
