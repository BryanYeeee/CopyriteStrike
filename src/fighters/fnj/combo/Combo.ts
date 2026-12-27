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
import { comboSection, type ComboTuning } from '../tuning';
import { ANSWER_WINDUP, Beat } from './beat';
import type { BigFrame } from './bigs/Big';
import { Bigs } from './bigs/Bigs';
import { Footwork } from './Footwork';
import { Orbit } from './Orbit';
import { contactAt, F_STROKES, J_STROKES, lengthOf, POKE, strokeCue, type Stroke } from './strokes';
import { Swings } from './swings';
import { atTip, bodyPoint, reachTo, SHOULDER_HEIGHT, sweep } from './targeting';

const _origin = new Vector3();
const _point = new Vector3();
const _toward = new Vector3();
const _dir = new Vector3();
const _wall = createHit();
const _hits: Combatant[] = [];
const SWORD_HEIGHT = 1.15 * SIZE;
/** The whip runs on past whoever it cuts (m). */
const WHIP_PAST = 2;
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
  /** Owns the swords' values. */
  private heavy!: HeavyMove;
  private readonly bigs = new Bigs();
  private frame: BigFrame | null = null;
  private readonly footwork = new Footwork();
  private readonly orbit = new Orbit();
  private offReset!: () => void;
  private readonly forward = new Vector3(0, 0, -1);
  /** The last enemy the leader hit; the partner goes for it. */
  private mark: Combatant | null = null;
  private markLeft = 0;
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

  /**
   * The leader or J's big attack hasn't hit yet, so a swap waits for it. Pressed early, it goes off
   * as the big attack lands; after that, at once: that swap is the point.
   */
  get contactPending(): boolean { return this.bigs.pending || (this.beat.pending && !this.bigs.setup.struck); }

  /** The moment to press 2. */
  get swapCue(): boolean { return this.bigs.cue; }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    const { beat, state, tuning: t } = this;
    const duo = ctx.module<Duo>('fnj.duo')!;
    const arsenal = ctx.module<Arsenal>('fnj.arsenal')!;
    const heavy = this.heavy = ctx.module<HeavyMove>('fnj.heavy')!;
    this.bigs.setup.update(ctx.combat, dt);
    this.rate = heavy.attackRate;
    const frame = this.frame ??= { ctx, duo, heavy, setup: this.bigs.setup, forward: this.forward, rate: 1, dt: 0 };
    frame.rate = this.rate;
    frame.dt = dt * this.rate;
    if (this.mark) {
      this.markLeft -= dt;
      if (this.markLeft <= 0 || ctx.combat.get(this.mark.id) !== this.mark) this.mark = null;
    }
    if (arsenal.pair.id !== this.pairId) {
      // A new sword cuts the old one's recovery and gets its full run-up.
      this.pairId = arsenal.pair.id;
      if (this.bigs.setup.struck) beat.cut();
      else beat.cutRecovery();
      beat.restart();
      this.swings.restart();
      this.bigs.answer();
    }
    const canAttack = ATTACK_STATES.includes(ctx.motor.snapshot.stateId) && ctx.gate.allows('combo');
    if (!canAttack) {
      this.buffered = false;
      this.cancel(ctx);
    } else if (button.pressed) this.buffered = true;
    // Taking F back mid-swing, that swing finishes first: a swap can't hurry a sword.
    // J's big attack has the stage to itself, and a moment after.
    const free = !beat.stroke && !this.bigs.pending && !this.bigs.cue && (duo.jLeads || !this.swings.busy) && !arsenal.swapping && !heavy.busy;
    if (canAttack && free && (button.held || this.buffered)) this.begin(ctx, duo);
    if (state.active && this.jLed && beat.stroke && !this.swings.busy && !arsenal.swapping) this.swing();
    if (canAttack && heavy.pinned && button.held && !this.bigs.active) this.pelt(ctx, heavy.pinned);
    // The stroke's last tick counts too, or the facing would drop a tick between strokes.
    const swinging = !!beat.stroke;
    beat.advance(dt * this.rate, this.bigs.active || this.bigs.cue ? Infinity : t.comboGap * this.rate);
    this.swings.advance(dt * this.rate);
    if (state.active) this.advance(ctx, duo, swinging, button.held, dt);
    const whirls = state.active && this.pairId === 'grass' && !duo.jLeads && !this.bigs.active;
    this.orbit.update(ctx, duo, heavy.grass, this.bigs.setup, whirls, dt * this.rate);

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
    const { beat } = this;
    this.buffered = false;
    this.jLed = duo.jLeads;
    const gap = !this.jLed && this.pairId === 'demon' ? this.heavy.demon.punchGap : 0;
    beat.begin(this.jLed ? J_STROKES : F_STROKES[this.pairId], this.tuning.partnerDelay, this.jLed ? 0 : this.bigEvery, !this.jLed, gap);
    // He goes after whoever he is already fighting, so one launch doesn't end the combo.
    this.footwork.begin(this.mark || this.bigs.setup.struck ? this.tuning.chaseLunge : this.tuning.lunge);
    this.engage(ctx);
    const s = beat.stroke!;
    this.show(ctx, duo, this.jLed, contactAt(s) / this.rate, lengthOf(s) / this.rate, true, beat.index);
  }

  private engage(ctx: AbilityContext): void {
    if (this.state.active) return; // mid-combo, `track` turns it: a snap here would show as a jerk
    this.forward.copy(ctx.intents.cameraForward).setY(0).normalize();
    this.state.active = true;
    ctx.gate.begin('combo', () => this.cancel(ctx));
  }

  /** F's hands are full with the snare: J attacks alone. */
  private pelt(ctx: AbilityContext, pinned: Combatant): void {
    this.buffered = false;
    this.engage(ctx);
    this.bigs.pelt(this.frame!, pinned);
  }

  /** F joins J's combo half a beat in, then swings back to back for as long as it runs. */
  private swing(): void {
    const { beat } = this;
    const first = beat.count === 1;
    if (first) this.swings.restart();
    const s = beat.stroke!;
    this.swings.begin(F_STROKES[this.pairId], first ? contactAt(s) + this.tuning.partnerDelay * lengthOf(s) : 0);
  }

  private advance(ctx: AbilityContext, duo: Duo, swinging: boolean, held: boolean, dt: number): void {
    const { beat, state } = this;
    const yaw = this.track(ctx, dt);
    if ((swinging || held || this.bigs.pending) && !this.heavy.busy && duo.jLeads === this.jLed) ctx.motor.face(yaw);
    if (swinging) {
      if (beat.pending) this.step(ctx, dt);
      this.footwork.float(ctx, this.tuning.airGravity, dt);
    }
    if (beat.contact) this.land(ctx, duo, this.jLed, this.leadStroke(), true);
    for (const a of beat.answers) {
      // J's hands are full, or about to be. With the ball he never punches.
      if (a.cue && (this.bigs.active || (a.big && this.startBig(ctx, duo)) || this.pairId === 'grass')) a.live = a.cue = a.contact = false;
      if (a.cue) this.show(ctx, duo, true, ANSWER_WINDUP / this.rate, (ANSWER_WINDUP + ANSWER_RECOVERY) / this.rate, false, 0);
      if (a.contact) this.land(ctx, duo, true, null, false);
    }
    const { swings } = this;
    if (swings.cue) this.show(ctx, duo, false, contactAt(swings.stroke!) / this.rate, lengthOf(swings.stroke!) / this.rate, false, swings.index);
    if (swings.contact) this.land(ctx, duo, false, swings.stroke, false);
    swings.settle();
    const seeking = this.bigs.seeking;
    if (seeking) this.bigs.offer(this.findBig(ctx, duo, seeking));
    this.bigs.update(this.frame!, this.tuning.swapPause, dt);
    // Held, the next stroke follows at once: ending here would drop the facing and the ball for a tick.
    if (held || beat.busy || swings.busy || this.bigs.active || this.bigs.cue) return;
    state.active = false;
    ctx.gate.end('combo');
  }

  private startBig(ctx: AbilityContext, duo: Duo): boolean {
    this.bigs.begin(this.frame!, this.pairId, this.findBig(ctx, duo, this.pairId));
    return true;
  }

  /** The mark, or the nearest on any side: he picks for himself. */
  private findBig(ctx: AbilityContext, duo: Duo, pair: PairId): Combatant | null {
    return this.aim(ctx, duo, true, this.bigs.range(pair, this.heavy), false, 180);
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
    const { footwork } = this;
    this.origin(ctx, null, this.jLed);
    const reach = this.reachOf(this.jLed);
    const near = sweep(ctx, _origin, this.forward, reach + footwork.span, this.leadArc, _hits)[0];
    if (!near) return;
    // The whip wants its tip on them, so he never steps inside that.
    const keep = !this.jLed && this.pairId === 'grass' ? reach - this.heavy.grass.tipZone / 2 : near.radius + ctx.self.radius + STANDOFF;
    footwork.step(ctx, near, keep, dt * this.rate / (this.beat.toContact + dt * this.rate));
  }

  private reachOf(byJ: boolean): number {
    return byJ ? this.tuning.punchReach : this.heavy[this.pairId].reach;
  }

  private get leadArc(): number {
    if (this.jLed || this.pairId === 'night') return this.tuning.leadArc;
    return this.heavy[this.pairId].arc;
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
  private aim(
    ctx: AbilityContext, duo: Duo, byJ: boolean, reach: number, leading: boolean, arc = this.tuning.laneArc,
  ): Combatant | null {
    const led = this.origin(ctx, duo, byJ);
    if (led) _dir.copy(this.forward);
    else facingDirection(duo.partner.yaw, _dir);
    if (leading) return sweep(ctx, _origin, _dir, reach, this.leadArc, _hits)[0] ?? null;
    const marked = this.mark && reachTo(ctx, this.mark, _origin, reach) < Infinity ? this.mark : null;
    const found = marked ?? sweep(ctx, _origin, _dir, reach, arc, _hits)[0] ?? null;
    if (!found) return null;
    _toward.subVectors(found.position, _origin).setY(0);
    if (_toward.lengthSq() > 1e-6) _dir.copy(_toward).normalize();
    return found;
  }

  /** Tells the presenters a strike has begun, and where it is going. */
  private show(
    ctx: AbilityContext, duo: Duo, byJ: boolean, contact: number, duration: number, leading: boolean, index: number,
  ): void {
    const reach = this.reachOf(byJ);
    const found = this.aim(ctx, duo, byJ, reach, leading);
    if (found) {
      bodyPoint(found, _origin.y, _point);
      if (!byJ && this.pairId === 'grass') this.stretch(ctx, reach);
    } else _point.copy(_origin).addScaledVector(_dir, ctx.physics.raycast(_origin, _dir, reach, SOLIDS, _wall) ? _wall.distance : reach);
    ctx.events.emit('ability:used', {
      ability: byJ ? 'fnj.punch' : 'fnj.slash', variant: strokeCue(byJ ? 'jab' : this.pairId, index, !found),
      x: _point.x, y: _point.y, z: _point.z, duration, charge: contact / duration,
    });
  }

  /** The blade runs on past the nearest, to the farthest it will cut or a wall. `_point`: its tip. */
  private stretch(ctx: AbilityContext, reach: number): void {
    let far = 0;
    for (const c of _hits) far = Math.max(far, c.position.distanceTo(_origin));
    _toward.subVectors(_point, _origin).normalize();
    far = Math.min(reach, far + WHIP_PAST);
    if (ctx.physics.raycast(_origin, _toward, far, SOLIDS, _wall)) far = _wall.distance;
    _point.copy(_origin).addScaledVector(_toward, far);
  }

  /** Everyone in the arc is struck, from the striker's own spot. No stroke: J's tuned punch. */
  private land(ctx: AbilityContext, duo: Duo, byJ: boolean, s: Stroke | null, leading: boolean): void {
    const { hit, tuning: t } = this;
    const { setup } = this.bigs;
    const reach = this.reachOf(byJ);
    const first = this.aim(ctx, duo, byJ, reach, leading);
    if (!first) return;
    sweep(ctx, _origin, _dir, reach, leading ? this.leadArc : t.laneArc, _hits);
    if (leading) {
      this.mark = first;
      this.markLeft = t.markTime;
    }
    const ability = byJ ? 'fnj.punch' : 'fnj.slash';
    for (const c of _hits) {
      const tip = !byJ && this.pairId === 'grass' && atTip(c, _origin, reach, this.heavy.grass.tipZone);
      if (tip) this.crack(ctx, c);
      else {
        hit.damage = s?.damage ?? t.punchDamage;
        hit.baseKnockback = s?.base ?? POKE[0];
        hit.knockbackGrowth = s?.growth ?? POKE[1];
        hit.launchAngle = s?.angle ?? POKE[2];
        hit.sparkColor = byJ ? FIST_SPARK : ctx.module<Arsenal>('fnj.arsenal')!.pair.spark;
      }
      bodyPoint(c, _origin.y, _point);
      // Nothing spoils a set-up but the sword it was made for.
      if (setup.protects(c, this.pairId, leading)) ctx.combat.damagePercent(c, hit.damage, ctx.self.id, ability);
      else {
        if (c === setup.target) setup.end();
        ctx.combat.dealHit(c, hit, _toward.subVectors(_point, _origin), ctx.self.id, ability, _point);
      }
      if (!byJ && this.pairId === 'night') ctx.module<Curse>('fnj.curse')!.add(ctx, c);
    }
    _hits.length = 0;
  }

  /** The whip's end snaps: a harder hit that launches. */
  private crack(ctx: AbilityContext, c: Combatant): void {
    const { hit } = this;
    const t = this.heavy.grass;
    hit.damage = t.tipDamage;
    hit.baseKnockback = t.tipBase;
    hit.knockbackGrowth = t.tipGrowth;
    hit.launchAngle = t.tipAngle;
    hit.sparkColor = 0xffffff;
    bodyPoint(c, _origin.y, _point);
    ctx.events.emit('ability:used', { ability: 'fnj.tip', x: _point.x, y: _point.y, z: _point.z });
  }

  private cancel(ctx: AbilityContext): void {
    if (!this.state.active) return;
    this.beat.cancel();
    this.swings.restart();
    this.bigs.stop();
    this.orbit.stop(ctx);
    this.state.active = false;
    ctx.gate.end('combo');
    ctx.events.emit('ability:used', { ability: 'fnj.cancel' });
  }

  status(): AbilityStatus { return this.state; }

  reset(): void {
    this.beat.cancel();
    this.swings.restart();
    this.bigs.stop();
    this.bigs.setup.end();
    this.orbit.reset();
    this.mark = null;
    this.pairId = 'grass';
    this.state.active = this.buffered = false;
    this.state.progress = undefined;
  }

  dispose(): void { this.offReset(); }
}
