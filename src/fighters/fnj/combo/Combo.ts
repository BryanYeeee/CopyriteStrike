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
import { comboSection, type ComboTuning, type NightTuning } from '../tuning';
import { ANSWER_WINDUP, Beat, type Answer } from './beat';
import { contactAt, F_STROKES, J_STROKES, lengthOf, POKE, type Stroke } from './strokes';
import { bodyPoint, reachTo, sweep } from './targeting';

const _origin = new Vector3();
const _point = new Vector3();
const _toward = new Vector3();
const _dir = new Vector3();
const _wall = createHit();
const _hits: Combatant[] = [];
const SWORD_HEIGHT = 1.15 * SIZE;
const SHOULDER_HEIGHT = 0.8 * SIZE;
const FIST_SPARK = 0xff9a22;
const ANSWER_RECOVERY = 0.14;
/** A lunge stops this far short of touching (m). */
const STANDOFF = 0.7;

export class Combo implements AbilityModule {
  readonly id = 'fnj.combo';
  /** Attack speed: haste raises it, and the partner's answers with it. */
  private rate = 1;
  private readonly beat = new Beat();
  private tuning!: ComboTuning;
  private night!: NightTuning;
  private offReset!: () => void;
  private readonly forward = new Vector3(0, 0, -1);
  /** The last enemy the leader hit; the partner goes for it. */
  private mark: Combatant | null = null;
  private markLeft = 0;
  private lunge = 0;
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

  /** The leader hasn't hit yet, so a swap has to wait. */
  get contactPending(): boolean { return this.beat.pending; }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    const { beat, state, tuning: t } = this;
    const duo = ctx.module<Duo>('fnj.duo')!;
    const arsenal = ctx.module<Arsenal>('fnj.arsenal')!;
    const heavy = ctx.module<HeavyMove>('fnj.heavy')!;
    this.night = heavy.night;
    this.rate = heavy.attackRate;
    if (this.mark) {
      this.markLeft -= dt;
      if (this.markLeft <= 0 || ctx.combat.get(this.mark.id) !== this.mark) this.mark = null;
    }
    if (arsenal.pair.id !== this.pairId) {
      // A new sword cuts the old one's recovery and gets its full run-up.
      this.pairId = arsenal.pair.id;
      beat.cutRecovery();
      beat.restart();
    }
    const canAttack = ATTACK_STATES.includes(ctx.motor.snapshot.stateId) && ctx.gate.allows('combo');
    if (!canAttack) {
      this.buffered = false;
      this.cancel(ctx);
    } else if (button.pressed) this.buffered = true;
    if (canAttack && !beat.stroke && !arsenal.swapping && !heavy.casting && (button.held || this.buffered)) this.begin(ctx, duo);
    // The stroke's last tick counts too, or the facing would drop a tick between strokes.
    const swinging = !!beat.stroke;
    beat.advance(dt * this.rate, t.comboGap * this.rate);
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
    beat.begin(this.jLed ? J_STROKES : F_STROKES[this.pairId], this.tuning.partnerDelay, this.bigEvery, !this.jLed);
    this.lunge = this.tuning.lunge;
    if (!state.active) {
      // Mid-combo, `track` turns it instead: a snap here would show as a jerk.
      this.forward.copy(ctx.intents.cameraForward).setY(0).normalize();
      state.active = true;
      ctx.gate.begin('combo', () => this.cancel(ctx));
    }
    const s = beat.stroke!;
    this.show(ctx, duo, this.jLed, contactAt(s) / this.rate, lengthOf(s) / this.rate, true);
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
      if (a.cue) this.show(ctx, duo, a.byJ, ANSWER_WINDUP / this.rate, (ANSWER_WINDUP + ANSWER_RECOVERY) / this.rate, false);
      if (a.contact) this.land(ctx, duo, a.byJ, this.answerStroke(a), false);
    }
    if (beat.busy) return;
    state.active = false;
    ctx.gate.end('combo');
  }

  private leadStroke(): Stroke {
    const table = this.jLed ? J_STROKES : F_STROKES[this.pairId];
    return table[this.beat.index % table.length]!;
  }

  /** F answers with his own sword's strokes, in order; J's punches use the tuned values. */
  private answerStroke(a: Readonly<Answer>): Stroke | null {
    if (a.byJ) return null;
    const table = F_STROKES[this.pairId];
    return table[a.index % table.length]!;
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
    const near = sweep(ctx, _origin, this.forward, reach + this.tuning.lunge, this.tuning.leadArc, _hits)[0];
    if (!near) return;
    _toward.subVectors(near.position, self.position).setY(0);
    const gap = _toward.length();
    const s = this.leadStroke();
    const step = Math.min(this.lunge, this.tuning.lunge * this.rate * dt / contactAt(s), gap - near.radius - self.radius - STANDOFF);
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
    return byJ ? this.tuning.punchReach : this.pairId === 'night' ? this.night.reach : this.tuning.swordReach;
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
    if (leading) return sweep(ctx, _origin, _dir, reach, this.tuning.leadArc, _hits)[0] ?? null;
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

  /** Everyone in the arc is struck, from the striker's own spot. */
  private land(ctx: AbilityContext, duo: Duo, byJ: boolean, s: Stroke | null, leading: boolean): void {
    const { hit, tuning: t } = this;
    const reach = this.reachOf(byJ);
    const first = this.aim(ctx, duo, byJ, reach, leading);
    if (!first) return;
    sweep(ctx, _origin, _dir, reach, leading ? t.leadArc : t.laneArc, _hits);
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
      ctx.combat.dealHit(c, hit, _toward.subVectors(_point, _origin), ctx.self.id, ability, _point);
      if (!byJ && this.pairId === 'night') ctx.module<Curse>('fnj.curse')!.add(ctx, c);
    }
    _hits.length = 0;
  }

  private cancel(ctx: AbilityContext): void {
    if (!this.state.active) return;
    this.beat.cancel();
    this.state.active = false;
    ctx.gate.end('combo');
    ctx.events.emit('ability:used', { ability: 'fnj.cancel' });
  }

  status(): AbilityStatus { return this.state; }

  reset(): void {
    this.beat.cancel();
    this.mark = null;
    this.pairId = 'grass';
    this.state.active = this.buffered = false;
    this.state.progress = undefined;
  }

  dispose(): void { this.offReset(); }
}
