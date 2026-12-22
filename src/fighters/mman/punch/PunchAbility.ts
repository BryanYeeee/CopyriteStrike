// LMB punch combo (docs/characters/m-man.md §7): a tap jabs, a hold loops the six strokes.
import { MathUtils, Vector3 } from 'three';
import type { Combatant, HitSpec } from '../../../combat/types';
import type { ButtonState } from '../../../input/actions';
import { yawFromDirection } from '../../../movement/states/common';
import { MMAN_ICONS } from '../icons';
import type { AbilityContext, AbilityModule, AbilityStatus } from '../../types';
import { FLIGHT, type Flight } from '../flight';
import { BIG_UPPERCUT, FINISHER, STROKES } from './strokes';
import { punchSection, strokeSections, type PunchTuning, type StrokeTuning } from './tuning';

export const PUNCH = 'mman.punch';

/** Degrees either side of the aim where the lunge homes in on someone. */
const ASSIST_CONE = 30;
/** How much longer the big uppercut freezes him on contact. */
const BIG_FREEZE = 1.6;
const STATES = ['ground', 'air', 'slide', FLIGHT];

const _chest = new Vector3();
const _aim = new Vector3();
const _at = new Vector3();
const _dir = new Vector3();
const _move = new Vector3();
const _want = new Vector3();
const _held = new Vector3();

export class PunchAbility implements AbilityModule {
  readonly icon = MMAN_ICONS.punch;
  readonly id = PUNCH;
  private readonly shown: AbilityStatus = { label: 'Punch', cooldown: 0, active: false };
  private tuning!: PunchTuning;
  private strokes!: StrokeTuning[];
  private ctx!: AbilityContext;
  /** The stroke running, or -1. */
  private index = -1;
  private time = 0;
  private struck = false;
  /** Seconds of his own hitstop left, and the velocity to give back after it. */
  private freeze = 0;
  private readonly kept = new Vector3();
  /** The button has not been let go since this stroke began. */
  private through = false;
  private queued = false;
  private fallSpeed = 0;
  private rising = false;
  private percent = 0;
  /** Whoever the combo last hit: he stays on them while it goes on. */
  private chased: Combatant | null = null;
  private landed = false;
  private readonly spec: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0 };

  init(ctx: AbilityContext): void {
    this.ctx = ctx;
    this.tuning = ctx.tuning.register(punchSection, { owner: ctx.def.id });
    this.strokes = strokeSections.map((s) => ctx.tuning.register(s, { owner: ctx.def.id }));
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    const hurt = ctx.self.percent > this.percent;
    this.percent = ctx.self.percent;
    const able = STATES.includes(ctx.motor.snapshot.stateId) && ctx.gate.allows('punch');
    if (this.index >= 0 && (hurt || !able)) this.cancel();
    if (button.pressed) this.queued = true;
    if (!button.held) this.through = false;
    if (this.index < 0) {
      // A press while something blocks him is dropped, not saved for later.
      if (!able) this.queued = false;
      else if (this.queued) this.start(ctx, 0, button.held);
      if (this.index < 0) return;
    }

    if (this.freeze > 0) {
      this.freeze -= dt;
      const v = ctx.motor.snapshot.velocity;
      if (this.freeze > 0) ctx.motor.addVelocity(_move.copy(v).negate());
      else ctx.motor.addVelocity(_move.copy(this.kept).sub(v));
      return;
    }

    const t = this.strokes[this.index]!;
    const contact = t.windup + t.strike;
    const total = contact + t.recovery;
    this.time += dt;
    this.drive(ctx, t, dt);
    if (!this.struck && this.time >= contact - 1e-9) this.hit(ctx, t);

    const chain = this.time >= total - this.tuning.chainOverlap - 1e-9;
    if (chain && this.through && button.held) this.start(ctx, (this.index + 1) % STROKES.length, true);
    else if (chain && this.queued) this.start(ctx, 0, button.held);
    else if (this.time >= total - 1e-9) this.stop();
  }

  status(): Readonly<AbilityStatus> { return this.shown; }

  reset(): void {
    this.cancel();
    this.percent = 0;
  }

  dispose(): void {}

  private start(ctx: AbilityContext, index: number, held: boolean): void {
    this.index = index;
    this.time = 0;
    this.struck = this.queued = this.landed = false;
    this.through = held;
    this.shown.active = true;
    const snap = ctx.motor.snapshot;
    this.fallSpeed = Math.max(0, snap.velocity.y);
    ctx.gate.begin('punch', () => this.cancel());
    const t = this.strokes[index]!;
    ctx.events.emit('ability:used', {
      ability: PUNCH, variant: `s${index}`, hand: STROKES[index]!.hand,
      duration: t.windup + t.strike + t.recovery,
    });
  }

  private stop(): void {
    this.index = -1;
    this.freeze = 0;
    this.chased = null;
    this.queued = this.through = this.rising = this.shown.active = false;
    this.ctx.gate.end('punch');
    const flight = this.ctx.module<Flight>(FLIGHT);
    if (flight) flight.speedCap = null;
  }

  private cancel(): void {
    if (this.index >= 0) this.ctx.events.emit('ability:used', { ability: PUNCH, variant: 'stop' });
    this.stop();
  }

  /** The direction he punches: at what the crosshair rests on, flat while he is on his feet. */
  private aim(ctx: AbilityContext, out: Vector3): Vector3 {
    _chest.copy(ctx.self.position).y += ctx.self.height * 0.65;
    const chased = this.near(ctx);
    if (chased) out.copy(chased.position).setY(chased.position.y + chased.height * 0.5).sub(_chest);
    else out.copy(ctx.aim.point).sub(_chest);
    if (ctx.motor.snapshot.grounded) out.y = 0;
    if (out.lengthSq() < 1e-6) out.copy(ctx.intents.cameraForward);
    return out.normalize();
  }

  private near(ctx: AbilityContext): Combatant | null {
    const c = this.chased;
    return c && c.position.distanceTo(ctx.self.position) <= this.tuning.chaseRange ? c : null;
  }

  /** Keeps level with them, a punch's length short, wherever the last hit sent them. */
  private chase(ctx: AbilityContext, target: Combatant, want: Vector3): void {
    const snap = ctx.motor.snapshot;
    const tune = this.tuning;
    _dir.copy(target.position).sub(ctx.self.position);
    if (snap.grounded && _dir.y > 1) ctx.motor.requestState('air', { powered: true });
    else if (snap.grounded) _dir.y = 0;
    const gap = _dir.length() - tune.punchReach;
    // Closes the gap over a few ticks, never faster than the chase.
    _dir.setLength(MathUtils.clamp(gap * 10, 0, tune.chaseSpeed));
    want.x = _dir.x;
    want.z = _dir.z;
    if (!snap.grounded || _dir.y > 0) want.y = _dir.y;
    this.fallSpeed = 0;
    this.rising = false;
  }

  /** Facing, lunge, the uppercut's rise and the slow fall that keeps him up. */
  private drive(ctx: AbilityContext, t: StrokeTuning, dt: number): void {
    const snap = ctx.motor.snapshot;
    const tune = this.tuning;
    const aim = this.aim(ctx, _aim);
    ctx.motor.face(yawFromDirection(aim.x, aim.z));
    const flight = ctx.module<Flight>(FLIGHT);
    if (flight) flight.speedCap = tune.flightPunchSpeed;
    const flying = snap.stateId === FLIGHT;
    const striking = this.time > t.windup && this.time <= t.windup + t.strike + 1e-9;

    // Every change to his velocity goes into one target, applied once.
    const want = _want.copy(snap.velocity);
    const chased = this.near(ctx);
    const up = !chased && this.index === BIG_UPPERCUT && striking && !flying && tune.uppercutRise > 0;
    if (chased) this.chase(ctx, chased, want);
    else if (up) {
      if (snap.stateId !== 'air') ctx.motor.requestState('air', { powered: true });
      this.rising = true;
      want.y = tune.uppercutRise / t.strike;
      this.fallSpeed = 0;
    } else if (this.rising) {
      // The rise ends with the strike; he hangs there.
      this.rising = false;
      want.y = 0;
    } else if (!flying && !snap.grounded) {
      want.y = this.fallSpeed;
      this.fallSpeed -= ctx.movement.air.gravity * tune.airGravity * dt;
    }
    if (!chased && striking && tune.lunge > 0) this.lunge(ctx, aim, want, up);
    ctx.motor.addVelocity(want.sub(snap.velocity));
  }

  private lunge(ctx: AbilityContext, aim: Vector3, want: Vector3, up: boolean): void {
    const snap = ctx.motor.snapshot;
    const tune = this.tuning;
    const flying = snap.stateId === FLIGHT;
    const chest = _chest.copy(ctx.self.position);
    chest.y += ctx.self.height * 0.65;
    const near = ctx.combat.findInCone(chest, aim, ASSIST_CONE, tune.lungeAssist, ctx.self.id, () => true);
    _dir.copy(aim);
    if (near) {
      _dir.copy(near.position).sub(ctx.self.position);
      if (snap.grounded) _dir.y = 0;
      // Close enough to hit: hold ground instead of running through them.
      if (_dir.length() <= tune.punchReach) return;
      _dir.normalize();
    }
    want.x = _dir.x * tune.lunge;
    want.z = _dir.z * tune.lunge;
    if (up || snap.grounded) return;
    if (!flying) this.fallSpeed = _dir.y * tune.lunge;
    want.y = _dir.y * tune.lunge;
  }

  private hit(ctx: AbilityContext, t: StrokeTuning): void {
    this.struck = true;
    const stroke = STROKES[this.index]!;
    const tune = this.tuning;
    const aim = this.aim(ctx, _aim);
    _chest.copy(ctx.self.position).y += ctx.self.height * 0.65;
    _at.copy(_chest).addScaledVector(aim, tune.punchReach);
    const pitch = ctx.motor.snapshot.grounded ? 0 : MathUtils.radToDeg(Math.asin(MathUtils.clamp(aim.y, -1, 1)));
    const spec = this.spec;
    spec.damage = t.damage;
    spec.baseKnockback = t.base;
    spec.knockbackGrowth = t.growth;
    spec.launchAngle = this.index === FINISHER && !ctx.motor.snapshot.grounded
      ? tune.spikeAngle : MathUtils.clamp(t.angle + pitch, -90, 90);
    spec.landing = 'bounce';
    spec.stun = this.index < BIG_UPPERCUT ? tune.jabStun : 0;
    const turn = MathUtils.degToRad(stroke.turn);
    _dir.set(
      aim.x * Math.cos(turn) - aim.z * Math.sin(turn), 0, aim.x * Math.sin(turn) + aim.z * Math.cos(turn),
    ).normalize();
    ctx.combat.forEachInRadius(_at, tune.punchRadius, ctx.self.id, this.strike);
  }

  private readonly strike = (target: Combatant): void => {
    const ctx = this.ctx;
    _held.copy(target.position).y += target.height * 0.6;
    ctx.combat.dealHit(target, this.spec, _dir, ctx.self.id, PUNCH, _held);
    this.chased = target;
    if (this.landed) return;
    this.landed = true;
    this.freeze = this.tuning.selfHitstop * (this.index === BIG_UPPERCUT ? BIG_FREEZE : 1);
    this.kept.copy(ctx.motor.snapshot.velocity);
    ctx.events.emit('ability:used', {
      ability: PUNCH, variant: 'hit', duration: this.freeze, x: _held.x, y: _held.y, z: _held.z,
    });
  };
}
