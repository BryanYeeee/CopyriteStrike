// LMB: the leader's combo, with the partner answering from their own spot (§7).
import { MathUtils, Vector3 } from 'three';
import type { Combatant, HitSpec } from '../../../combat/types';
import { angleDelta, clamp } from '../../../core/math';
import type { ButtonState } from '../../../input/actions';
import { facingDirection, yawFromDirection } from '../../../movement/states/common';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import type { AbilityContext, AbilityModule, AbilityStatus } from '../../types';
import { ATTACK_STATES } from '../actionRules';
import type { Arsenal } from '../arsenal/Arsenal';
import type { Curse } from '../arsenal/Curse';
import type { PairId } from '../arsenal/pairs';
import type { Duo } from '../duo/Duo';
import { SIZE } from '../duo/formation';
import type { HeavyMove } from '../heavy/HeavyMove';
import { FIST, SLASH } from '../icons';
import { comboSection, type ComboTuning, type DemonTuning, type NightTuning } from '../tuning';
import { ANSWER_WINDUP, Beat } from './beat';
import { Hammer } from './bigs/Hammer';
import { Setup } from './bigs/Setup';
import { contactAt, F_STROKES, J_STROKES, lengthOf, POKE, type Stroke } from './strokes';
import { Swings } from './swings';
import { bodyPoint, reachTo, SHOULDER_HEIGHT, sweep } from './targeting';

const _origin = new Vector3();
const _point = new Vector3();
const _toward = new Vector3();
const _dir = new Vector3();
const _wall = createHit();
const _hits: Combatant[] = [];
const SWORD_HEIGHT = 1.15 * SIZE;
const FIST_SPARK = 0xff9a22;
const ANSWER_RECOVERY = 0.14;
/** A lunge stops this far short of touching (m). */
const STANDOFF = 0.7;

export class Combo implements AbilityModule {
  readonly id = 'fnj.combo';
  /** Attack speed: haste raises it, and the partner's answers with it. */
  private rate = 1;
  private readonly beat = new Beat();
  private readonly swings = new Swings();
  private tuning!: ComboTuning;
  private night!: NightTuning;
  private demon!: DemonTuning;
  private readonly setup = new Setup();
  private readonly hammer = new Hammer();
  private offReset!: () => void;
  private readonly forward = new Vector3(0, 0, -1);
  /** The last enemy the leader hit; the partner goes for it. */
  private mark: Combatant | null = null;
  private markLeft = 0;
  private lunge = 0;
  private lungeSpan = 0;
  /** Who led when this stroke began. */
  private jLed = false;
  private pairId: PairId = 'grass';
  private buffered = false;
  private readonly state: AbilityStatus = { label: 'Slash', icon: SLASH, active: false, cooldown: 0 };
  private readonly hit: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0 };

  init(ctx: AbilityContext): void {
    this.tuning = ctx.tuning.register(comboSection, { owner: ctx.def.id });
    this.offReset = ctx.events.on('combat:reset', ({ target }) => {
      if (this.mark?.id === target) this.mark = null;
    });
  }

  get attacking(): boolean { return this.state.active; }

  /** The leader hasn't hit yet, so a swap has to wait. Not on a placed enemy: that swap is the point. */
  get contactPending(): boolean { return this.beat.pending && !this.setup.placed; }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    const { beat, state, tuning: t } = this;
    const duo = ctx.module<Duo>('fnj.duo')!;
    const arsenal = ctx.module<Arsenal>('fnj.arsenal')!;
    const heavy = ctx.module<HeavyMove>('fnj.heavy')!;
    this.night = heavy.night;
    this.demon = heavy.demon;
    this.setup.update(ctx.combat, dt);
    this.rate = heavy.attackRate;
    if (this.mark) {
      this.markLeft -= dt;
      if (this.markLeft <= 0 || ctx.combat.get(this.mark.id) !== this.mark) this.mark = null;
    }
    if (arsenal.pair.id !== this.pairId) {
      // A new sword cuts the old one's recovery and gets its full run-up.
      this.pairId = arsenal.pair.id;
      if (this.setup.placed) beat.cut();
      else beat.cutRecovery();
      beat.restart();
      this.swings.restart();
    }
    const canAttack = ATTACK_STATES.includes(ctx.motor.snapshot.stateId) && ctx.gate.allows('combo');
    if (!canAttack) {
      this.buffered = false;
      this.cancel(ctx);
    } else if (button.pressed) this.buffered = true;
    // Taking F back mid-swing, that swing finishes first: a swap can't hurry a sword.
    const free = !beat.stroke && (duo.jLeads || !this.swings.busy) && !arsenal.swapping && !heavy.busy;
    if (canAttack && free && (button.held || this.buffered)) this.begin(ctx, duo);
    if (state.active && this.jLed && beat.stroke && !this.swings.busy && !arsenal.swapping) this.swing();
    // The stroke's last tick counts too, or the facing would drop a tick between strokes.
    const swinging = !!beat.stroke;
    beat.advance(dt * this.rate, t.comboGap * this.rate);
    this.swings.advance(dt * this.rate);
    if (state.active) this.advance(ctx, duo, swinging, dt);

    state.label = duo.jLeads ? 'Punch' : 'Slash';
    state.icon = duo.jLeads ? FIST : SLASH;
    const every = this.bigEvery;
    state.progress = beat.count ? ((beat.count - 1) % every + 1) / every : undefined;
  }

  private get bigEvery(): number {
    const t = this.tuning;
    return this.pairId === 'grass' ? t.bigEveryGrass : this.pairId === 'night' ? t.bigEveryNight : t.bigEveryDemon;
  }

  private begin(ctx: AbilityContext, duo: Duo): void {
    const { beat, state } = this;
    this.buffered = false;
    this.jLed = duo.jLeads;
    const hammers = !this.jLed && this.pairId === 'night';
    const gap = !this.jLed && this.pairId === 'demon' ? this.demon.punchGap : 0;
    beat.begin(this.jLed ? J_STROKES : F_STROKES[this.pairId], this.tuning.partnerDelay, hammers ? this.bigEvery : 0, !this.jLed, gap);
    this.lunge = this.lungeSpan = this.setup.placed ? this.tuning.chaseLunge : this.tuning.lunge;
    if (!state.active) {
      // Mid-combo, `track` turns it instead: a snap here would show as a jerk.
      this.forward.copy(ctx.intents.cameraForward).setY(0).normalize();
      state.active = true;
      ctx.gate.begin('combo', () => this.cancel(ctx));
    }
    const s = beat.stroke!;
    this.show(ctx, duo, this.jLed, contactAt(s) / this.rate, lengthOf(s) / this.rate, true);
  }

  /** F joins J's combo half a beat in, then swings back to back for as long as it runs. */
  private swing(): void {
    const { beat } = this;
    const first = beat.count === 1;
    if (first) this.swings.restart();
    const s = beat.stroke!;
    this.swings.begin(F_STROKES[this.pairId], first ? contactAt(s) + this.tuning.partnerDelay * lengthOf(s) : 0);
  }

  private advance(ctx: AbilityContext, duo: Duo, swinging: boolean, dt: number): void {
    const { beat, state } = this;
    const yaw = this.track(ctx, dt);
    if (swinging) {
      if (duo.jLeads === this.jLed) ctx.motor.face(yaw);
      if (beat.pending) this.step(ctx, dt);
      this.float(ctx, dt);
    }
    if (beat.contact) this.land(ctx, duo, this.jLed, this.leadStroke(), true);
    for (const a of beat.answers) {
      // J's hands are full, or about to be.
      if (a.cue && (this.hammer.active || (a.big && this.startBig(ctx, duo)))) a.live = a.cue = a.contact = false;
      if (a.cue) this.show(ctx, duo, true, ANSWER_WINDUP / this.rate, (ANSWER_WINDUP + ANSWER_RECOVERY) / this.rate, false);
      if (a.contact) this.land(ctx, duo, true, null, false);
    }
    const { swings } = this;
    if (swings.cue) this.show(ctx, duo, false, contactAt(swings.stroke!) / this.rate, lengthOf(swings.stroke!) / this.rate, false);
    if (swings.contact) this.land(ctx, duo, false, swings.stroke, false);
    swings.settle();
    this.hammer.update(ctx, duo, this.night, this.setup, this.forward, this.rate, dt * this.rate);
    if (beat.busy || swings.busy || this.hammer.active) return;
    state.active = false;
    ctx.gate.end('combo');
  }

  /** False with nobody to grab: he throws an ordinary punch instead. */
  private startBig(ctx: AbilityContext, duo: Duo): boolean {
    const target = this.aim(ctx, duo, true, this.night.hammerRange, false);
    if (!target || target.reel) return false;
    this.setup.begin(target, this.pairId);
    this.hammer.begin(ctx, this.night, target, this.rate);
    return true;
  }

  private leadStroke(): Stroke {
    const table = this.jLed ? J_STROKES : F_STROKES[this.pairId];
    return table[this.beat.index % table.length]!;
  }

  /** Strikes follow the camera round, so holding LMB never locks the facing. */
  private track(ctx: AbilityContext, dt: number): number {
    const look = ctx.intents.cameraForward;
    const yaw = yawFromDirection(this.forward.x, this.forward.z);
    const limit = MathUtils.degToRad(this.tuning.turnRate) * dt;
    const next = yaw + clamp(angleDelta(yaw, yawFromDirection(look.x, look.z)), -limit, limit);
    facingDirection(next, this.forward);
    return next;
  }

  /** Closes in on an enemy in or just out of reach. With nobody ahead he holds his ground. */
  private step(ctx: AbilityContext, dt: number): void {
    if (this.lunge <= 0) return;
    const { self } = ctx;
    this.origin(ctx, null, this.jLed);
    const reach = this.reachOf(this.jLed);
    const near = sweep(ctx, _origin, this.forward, reach + this.lungeSpan, this.leadArc, _hits)[0];
    if (!near) return;
    _toward.subVectors(near.position, self.position).setY(0);
    const gap = _toward.length();
    // Spread evenly over what is left of the windup, so even a long chase glides.
    const share = dt * this.rate / (this.beat.toContact + dt * this.rate);
    const step = Math.min(this.lunge, gap - near.radius - self.radius - STANDOFF) * share;
    if (step <= 0) return;
    this.lunge -= step;
    _toward.multiplyScalar(step / gap);
    ctx.motor.addGroundMove(_toward.x, _toward.z);
  }

  /** Strokes in the air hold the pair up a little. */
  private float(ctx: AbilityContext, dt: number): void {
    const { snapshot, tuning } = ctx.motor;
    if (snapshot.stateId !== 'air' || snapshot.velocity.y >= 0) return;
    const pull = tuning.air.gravity * tuning.air.fallGravityMultiplier;
    ctx.motor.addVelocity(_toward.set(0, pull * (1 - this.tuning.airGravity) * dt, 0));
  }

  private reachOf(byJ: boolean): number {
    if (byJ) return this.tuning.punchReach;
    return this.pairId === 'night' ? this.night.reach : this.pairId === 'demon' ? this.demon.reach : this.tuning.swordReach;
  }

  private get leadArc(): number {
    return !this.jLed && this.pairId === 'demon' ? this.demon.arc : this.tuning.leadArc;
  }

  /** The striker's shoulder. Null `duo`: the leader's. */
  private origin(ctx: AbilityContext, duo: Duo | null, byJ: boolean): boolean {
    const led = !duo || byJ === duo.jLeads;
    _origin.copy(led ? ctx.self.position : duo.partner.position).y += byJ ? SHOULDER_HEIGHT : SWORD_HEIGHT;
    return led;
  }

  /**
   * Which way a strike goes: the leader's stroke ahead; an answer at the mark, the lane's
   * nearest, or along it. An answer stays one even if its striker was swapped into the lead.
   */
  private aim(ctx: AbilityContext, duo: Duo, byJ: boolean, reach: number, leading: boolean): Combatant | null {
    const led = this.origin(ctx, duo, byJ);
    if (led) _dir.copy(this.forward);
    else facingDirection(duo.partner.yaw, _dir);
    if (leading) return sweep(ctx, _origin, _dir, reach, this.leadArc, _hits)[0] ?? null;
    const marked = this.mark && reachTo(ctx, this.mark, _origin, reach) < Infinity ? this.mark : null;
    const found = marked ?? sweep(ctx, _origin, _dir, reach, this.tuning.laneArc, _hits)[0] ?? null;
    if (!found) return null;
    _toward.subVectors(found.position, _origin).setY(0);
    if (_toward.lengthSq() > 1e-6) _dir.copy(_toward).normalize();
    return found;
  }

  /** Tells the presenters a strike has begun, and where it is going. */
  private show(
    ctx: AbilityContext, duo: Duo, byJ: boolean, contact: number, duration: number, leading: boolean,
  ): void {
    const reach = this.reachOf(byJ);
    const found = this.aim(ctx, duo, byJ, reach, leading);
    if (found) bodyPoint(found, _origin.y, _point);
    else _point.copy(_origin).addScaledVector(_dir, ctx.physics.raycast(_origin, _dir, reach, SOLIDS, _wall) ? _wall.distance : reach);
    ctx.events.emit('ability:used', {
      ability: byJ ? 'fnj.punch' : 'fnj.slash', variant: found ? undefined : 'free',
      x: _point.x, y: _point.y, z: _point.z, duration, charge: contact / duration,
    });
  }

  /** Everyone in the arc is struck, from the striker's own spot. No stroke: J's tuned punch. */
  private land(ctx: AbilityContext, duo: Duo, byJ: boolean, s: Stroke | null, leading: boolean): void {
    const { hit, tuning: t } = this;
    const reach = this.reachOf(byJ);
    const first = this.aim(ctx, duo, byJ, reach, leading);
    if (!first) return;
    sweep(ctx, _origin, _dir, reach, leading ? this.leadArc : t.laneArc, _hits);
    if (leading) {
      this.mark = first;
      this.markLeft = t.markTime;
    }
    hit.damage = s?.damage ?? t.punchDamage;
    hit.baseKnockback = s?.base ?? POKE[0];
    hit.knockbackGrowth = s?.growth ?? POKE[1];
    hit.launchAngle = s?.angle ?? POKE[2];
    hit.sparkColor = byJ ? FIST_SPARK : ctx.module<Arsenal>('fnj.arsenal')!.pair.spark;
    const ability = byJ ? 'fnj.punch' : 'fnj.slash';
    for (const c of _hits) {
      bodyPoint(c, _origin.y, _point);
      // Nothing spoils a set-up but the sword it was made for.
      if (this.setup.protects(c, this.pairId, leading)) ctx.combat.damagePercent(c, hit.damage, ctx.self.id, ability);
      else {
        if (c === this.setup.target) this.setup.end();
        ctx.combat.dealHit(c, hit, _toward.subVectors(_point, _origin), ctx.self.id, ability, _point);
      }
      if (!byJ && this.pairId === 'night') ctx.module<Curse>('fnj.curse')!.add(ctx, c);
    }
    _hits.length = 0;
  }

  private cancel(ctx: AbilityContext): void {
    if (!this.state.active) return;
    this.beat.cancel();
    this.swings.restart();
    this.hammer.stop(this.setup);
    this.state.active = false;
    ctx.gate.end('combo');
    ctx.events.emit('ability:used', { ability: 'fnj.cancel' });
  }

  status(): AbilityStatus { return this.state; }

  reset(): void {
    this.beat.cancel();
    this.swings.restart();
    this.hammer.stop(this.setup);
    this.setup.end();
    this.mark = null;
    this.pairId = 'grass';
    this.state.active = this.buffered = false;
    this.state.progress = undefined;
  }

  dispose(): void { this.offReset(); }
}
