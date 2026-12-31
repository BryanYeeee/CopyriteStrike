// Carrying an enemy (docs/characters/m-man.md §8.4): held out ahead of him while he zooms, then
// launch-punched or thrown. ZoomAbility owns the buttons and calls in here.
import { MathUtils, Vector3 } from 'three';
import type { Combatant, HitSpec, Reel } from '../../../combat/types';
import { Cooldown } from '../../Cooldown';
import type { AbilityContext } from '../../types';
import { carrySection, type CarryTuning } from './carryTuning';
import type { ZoomTuning } from './tuning';

export const CARRY = 'mman.carry';
/** The launch punch, in step with the right cross that draws it: the hit, then the whole. */
export const LAUNCH_CONTACT = 0.24;
export const LAUNCH_TIME = 0.46;
export const THROW_TIME = 0.4;
/** After a hit or a release, how long flying into them doesn't pick them up (s). */
const REGRAB = 0.4;
const LAUNCH_STOP = 0.1;

const _dir = new Vector3();
const _flat = new Vector3();
const _at = new Vector3();

const carries = new WeakMap<object, Carry>();
/** The fighter's carry, for the moves that take the carried one over. */
export const carryOf = (self: object): Carry | undefined => carries.get(self);

export class Carry {
  private tuning!: CarryTuning;
  private zoom!: ZoomTuning;
  private ctx!: AbilityContext;
  private target: Combatant | null = null;
  /** Seconds into the launch punch, or null. */
  private punching: number | null = null;
  private readonly regrab = new Cooldown();
  private readonly velocity = new Vector3();
  private readonly reel: Reel = {
    point: new Vector3(), speed: 0, popUp: 0, stun: 0, timeLeft: 0,
    follow: true, velocity: this.velocity,
  };
  private readonly spec: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0 };

  get holding(): boolean { return this.target !== null; }
  get held(): Combatant | null { return this.target; }

  /** Out in front of his chest in both hands, level with where he faces. */
  holdOut(ctx: AbilityContext, dt: number): void {
    const target = this.target;
    if (!target) return;
    if (target.reel !== this.reel) {
      this.drop();
      return;
    }
    this.velocity.copy(ctx.motor.snapshot.velocity);
    _dir.set(-Math.sin(ctx.self.facingYaw), 0, -Math.cos(ctx.self.facingYaw));
    const point = this.reel.point;
    point.copy(ctx.self.position).addScaledVector(this.velocity, dt)
      .addScaledVector(_dir, this.tuning.carryReach + target.radius);
    point.y += ctx.self.height * 0.55 - target.height / 2;
  }

  init(ctx: AbilityContext, zoom: ZoomTuning): void {
    this.zoom = zoom;
    this.ctx = ctx;
    carries.set(ctx.self, this);
    this.tuning = ctx.tuning.register(carrySection, { owner: ctx.def.id });
  }

  tick(dt: number): void { this.regrab.tick(dt); }

  /** Don't pick anyone up for a moment: he has just sent them off. */
  letBe(): void { this.regrab.start(REGRAB); }

  pick(ctx: AbilityContext, target: Combatant, dt: number): void {
    if (!this.regrab.ready || target.reel || target.immovable || !ctx.gate.allows('carry')) return;
    this.target = target;
    this.punching = null;
    this.reel.hold = Infinity;
    this.reel.pinned = true;
    target.reel = this.reel;
    ctx.gate.begin('carry', () => this.drop());
    this.place(ctx, target, dt);
  }

  drop(): void {
    const target = this.target;
    if (!target) return;
    if (target.reel === this.reel) target.reel = null;
    this.target = null;
    this.punching = null;
    this.letBe();
    this.ctx.gate.end('carry');
  }

  update(ctx: AbilityContext, dt: number, pressed: boolean): void {
    const target = this.target;
    if (!target) return;
    // Their reset, or something else took them.
    if (target.reel !== this.reel) {
      this.drop();
      return;
    }
    this.place(ctx, target, dt);
    if (this.punching === null) {
      if (!pressed) return;
      this.punching = 0;
      ctx.events.emit('ability:used', { ability: CARRY, variant: 'launch', hand: 'R', duration: LAUNCH_TIME });
      return;
    }
    this.punching += dt;
    if (this.punching >= LAUNCH_CONTACT - 1e-9) this.launch(ctx, target);
  }

  /** RMB let go: heaved up and ahead. */
  throwAway(ctx: AbilityContext): void {
    const target = this.target;
    if (!target) return;
    const t = this.tuning;
    _flat.set(-Math.sin(ctx.self.facingYaw), 0, -Math.cos(ctx.self.facingYaw));
    this.drop();
    const spec = this.spec;
    spec.damage = t.throwDamage;
    spec.baseKnockback = spec.knockbackGrowth = 0;
    spec.fixedLaunch = t.throwSpeed;
    spec.launchAngle = t.throwAngle;
    spec.landing = undefined;
    this.hit(ctx, target, _flat);
    ctx.events.emit('ability:used', { ability: CARRY, variant: 'throw', duration: THROW_TIME });
  }

  private launch(ctx: AbilityContext, target: Combatant): void {
    const t = this.tuning;
    // Always a little faster than he flies, whatever their percent, so he can stay with them.
    const flying = Math.max(this.zoom.zoomSpeed, ctx.motor.snapshot.velocity.length());
    _dir.copy(ctx.intents.cameraForward).normalize().multiplyScalar(flying * t.launchLead);
    _dir.y += t.launchLift;
    const speed = _dir.length();
    _dir.divideScalar(speed);
    this.drop();
    const spec = this.spec;
    spec.damage = t.launchDamage;
    spec.baseKnockback = spec.knockbackGrowth = 0;
    spec.fixedLaunch = speed;
    spec.launchAngle = MathUtils.radToDeg(Math.asin(MathUtils.clamp(_dir.y, -1, 1)));
    spec.landing = 'bounce';
    _flat.set(_dir.x, 0, _dir.z);
    if (_flat.lengthSq() < 1e-6) _flat.set(-Math.sin(ctx.self.facingYaw), 0, -Math.cos(ctx.self.facingYaw));
    this.hit(ctx, target, _flat.normalize());
    ctx.events.emit('ability:used', {
      ability: CARRY, variant: 'hit', duration: LAUNCH_STOP, x: _at.x, y: _at.y, z: _at.z,
    });
  }

  private hit(ctx: AbilityContext, target: Combatant, dir: Vector3): void {
    _at.copy(target.position).y += target.height * 0.6;
    ctx.combat.dealHit(target, this.spec, dir, ctx.self.id, CARRY, _at);
  }

  /** In front of his chest along the way he flies, where he will be after this tick. */
  private place(ctx: AbilityContext, target: Combatant, dt: number): void {
    this.velocity.copy(ctx.motor.snapshot.velocity);
    if (this.velocity.lengthSq() > 1) _dir.copy(this.velocity).normalize();
    else _dir.copy(ctx.intents.cameraForward).normalize();
    const point = this.reel.point;
    point.copy(ctx.self.position).addScaledVector(this.velocity, dt)
      .addScaledVector(_dir, this.tuning.carryReach + target.radius);
    point.y += (ctx.self.height - target.height) / 2;
  }
}
