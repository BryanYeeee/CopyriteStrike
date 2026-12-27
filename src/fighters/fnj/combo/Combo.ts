// LMB: the leader's combo, with the partner answering from their own spot (§7).
import { MathUtils } from 'three';
import type { Combatant } from '../../../combat/types';
import { angleDelta, clamp } from '../../../core/math';
import type { ButtonState } from '../../../input/actions';
import { facingDirection, yawFromDirection } from '../../../movement/states/common';
import type { AbilityContext, AbilityModule, AbilityStatus } from '../../types';
import { ATTACK_STATES } from '../actionRules';
import type { Arsenal } from '../arsenal/Arsenal';
import type { Duo } from '../duo/Duo';
import type { Forms } from '../forms/Forms';
import type { HeavyMove } from '../heavy/HeavyMove';
import type { Special } from '../special/Special';
import { SWINGS } from '../hud';
import { FIST, SLASH } from '../icons';
import { comboSection, type ComboTuning } from '../tuning';
import { Alone } from './Alone';
import { ANSWER_WINDUP, Beat } from './beat';
import type { BigFrame } from './bigs/Big';
import { Bigs } from './bigs/Bigs';
import { Footwork } from './Footwork';
import { Orbit } from './Orbit';
import { Strikes } from './Strikes';
import { contactAt, F_STROKES, J_STROKES, lengthOf } from './strokes';
import { Swings } from './swings';

const ANSWER_RECOVERY = 0.14;
/** A lunge stops this far short of touching (m). */
const STANDOFF = 0.7;

export class Combo implements AbilityModule {
  readonly id = 'fnj.combo';
  /** Attack speed: haste raises it, and the partner's answers with it. */
  private rate = 1;
  private readonly beat = new Beat();
  private readonly swings = new Swings();
  private readonly alone = new Alone();
  private tuning!: ComboTuning;
  /** Owns the swords' values. */
  private heavy!: HeavyMove;
  private readonly bigs = new Bigs();
  private readonly strikes = new Strikes(this.bigs.setup);
  private frame: BigFrame | null = null;
  private readonly footwork = new Footwork();
  private readonly orbit = new Orbit();
  private offReset!: () => void;
  /** Who led when this stroke began. */
  private jLed = false;
  /** F's big attack is next: he only has to finish his swing. */
  private due = false;
  /** Swings F still owes J's hand-aimed attack. */
  private owed = 0;
  /** Swings of his own beside J's hand-aimed attack, since his last big one. */
  private solo = 0;
  private wasByHand = false;
  /** How long LMB has been down (s). */
  private heldFor = 0;
  private buffered = false;
  private readonly state: AbilityStatus = { label: 'Slash', icon: SLASH, active: false, cooldown: 0 };

  init(ctx: AbilityContext): void {
    this.tuning = ctx.tuning.register(comboSection, { owner: ctx.def.id });
    this.offReset = ctx.events.on('combat:reset', ({ target }) => {
      if (this.strikes.mark?.id === target) this.strikes.mark = null;
    });
  }

  /** J has hammered someone by hand: until the stun ends, only 2's follow-up may move them. */
  hammered(target: Combatant, stun: number): void {
    this.bigs.setup.begin(target, 'night');
    this.bigs.setup.place(stun);
  }

  /** The follow-up is on its way, and lands in full. */
  freed(): void { this.bigs.setup.end(); }

  get attacking(): boolean { return this.state.active; }

  /**
   * The leader or a big attack hasn't hit yet, so a swap waits for it. Pressed early, it goes off
   * as the big attack lands; after that, at once: that swap is the point.
   */
  get contactPending(): boolean { return this.bigs.pending || (this.beat.pending && !this.bigs.setup.struck); }

  /** F is setting someone up for J: an early RMB waits for them. */
  get serving(): boolean { return this.bigs.byF && this.bigs.pending; }

  /** The moment to press 2. */
  get swapCue(): boolean { return this.bigs.cue && !this.bigs.byF; }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    const { beat, bigs, state, strikes, swings, tuning: t } = this;
    const duo = ctx.module<Duo>('fnj.duo')!;
    const arsenal = ctx.module<Arsenal>('fnj.arsenal')!;
    const heavy = this.heavy = ctx.module<HeavyMove>('fnj.heavy')!;
    bigs.setup.update(ctx.combat, dt);
    strikes.tick(ctx, duo, heavy, dt);
    this.rate = heavy.attackRate;
    const frame = this.frame ??= { ctx, duo, heavy, setup: bigs.setup, forward: strikes.forward, rate: 1, dt: 0 };
    frame.rate = this.rate;
    frame.dt = dt * this.rate;
    if (arsenal.pair.id !== strikes.pairId) {
      // A new sword cuts the old one's recovery and gets its full run-up.
      strikes.pairId = arsenal.pair.id;
      if (bigs.setup.struck) beat.cut();
      else beat.cutRecovery();
      beat.restart();
      swings.restart();
      bigs.answer();
      this.due = false;
    }
    const { blue } = ctx.module<Forms>('fnj.forms') ?? {};
    // J is busy being a parasol: F's sword alone, where you look.
    if (ctx.module<Special>('fnj.special')?.launch.drifting && !duo.jLeads) {
      strikes.forward.copy(ctx.intents.cameraForward).setY(0).normalize();
      this.alone.update(strikes, t, strikes.pairId, button.held || button.pressed, true, this.rate, dt);
    } else if (blue?.away) {
      // J is away: F turns to whoever comes within reach.
      const near = strikes.aim(t, false, strikes.reachOf(t, false), false, 180);
      if (near && !this.alone.busy) blue.guard.face(near.position);
      this.alone.update(strikes, t, strikes.pairId, !!near, false, this.rate, dt);
    } else this.alone.stop();
    this.heldFor = button.held ? this.heldFor + dt : 0;
    if (heavy.byHand && !this.wasByHand) bigs.setup.end(); // J's own move is what it was for
    this.wasByHand = heavy.byHand;
    if (!heavy.byHand) this.solo = 0;
    const canAttack = ATTACK_STATES.includes(ctx.motor.snapshot.stateId) && ctx.gate.allows('combo');
    if (!canAttack) {
      this.buffered = false;
      this.owed = 0;
      this.cancel(ctx);
    } else if (button.pressed) this.buffered = true;
    // Taking F back mid-swing, that swing finishes first: a swap can't hurry a sword.
    // A big attack has the stage to itself, and a moment after.
    const free = !beat.stroke && !bigs.pending && !bigs.cue && (duo.jLeads || !swings.busy) && !arsenal.swapping && !heavy.busy;
    if (canAttack && free && (button.held || this.buffered)) this.begin(ctx, duo);
    if (this.due) swings.cutRecovery(); // his big attack is worth more
    if (canAttack && !swings.busy && !arsenal.swapping && !bigs.active) this.swing(ctx, heavy, duo.jLeads && button.held);
    if (canAttack && heavy.pinned && button.held && !bigs.active) this.pelt(ctx, heavy.pinned);
    // The stroke's last tick counts too, or the facing would drop a tick between strokes.
    const swinging = !!beat.stroke;
    beat.advance(dt * this.rate, bigs.active || bigs.cue ? Infinity : t.comboGap * this.rate);
    swings.advance(dt * this.rate);
    if (state.active) this.advance(ctx, duo, swinging, button.held, dt);
    const whirls = state.active && strikes.pairId === 'grass' && !duo.jLeads && !bigs.active && !heavy.pinned;
    this.orbit.update(ctx, duo, heavy.grass, bigs.setup, whirls, dt * this.rate);

    // With J's hands full LMB is F's, and with F's hands full it is J's.
    const jSwings = duo.jLeads ? !heavy.byHand : !!heavy.pinned;
    state.label = !jSwings ? SWINGS[strikes.pairId] : duo.jLeads ? 'Punch' : 'Pummel';
    state.icon = jSwings ? FIST : SLASH;
    const every = this.bigEvery(duo.jLeads);
    state.progress = beat.charge ? Math.min(1, beat.charge / every) : undefined;
  }

  private bigEvery(jLeads: boolean): number {
    const { tuning: t, strikes: { pairId } } = this;
    if (jLeads) return t.bigEveryJ;
    return pairId === 'grass' ? t.bigEveryGrass : pairId === 'night' ? t.bigEveryNight : t.bigEveryDemon;
  }

  /** F doesn't cast haste again while it runs: he keeps swinging, and it waits. */
  private get bigReady(): boolean { return this.strikes.pairId !== 'night' || !this.heavy.hasted; }

  private begin(ctx: AbilityContext, duo: Duo): void {
    const { beat, strikes, tuning: t } = this;
    const { pairId } = strikes;
    this.buffered = false;
    const byJ = this.jLed = duo.jLeads;
    const gap = !byJ && pairId === 'demon' ? this.heavy.demon.punchGap : 0;
    beat.begin(byJ ? J_STROKES : F_STROKES[pairId], t.partnerDelay, this.bigEvery(byJ), !byJ, gap, byJ ? this.bigReady : this.heldFor >= t.holdTime);
    // He goes after whoever he is already fighting, so one launch doesn't end the combo.
    this.footwork.begin(strikes.mark || this.bigs.setup.struck ? t.chaseLunge : t.lunge);
    this.engage(ctx);
    const s = beat.stroke!;
    strikes.show(t, byJ, byJ ? 'flurry' : pairId, beat.index, contactAt(s) / this.rate, lengthOf(s) / this.rate, true);
  }

  private engage(ctx: AbilityContext): void {
    if (this.state.active) return; // mid-combo, `track` turns it: a snap here would show as a jerk
    this.strikes.forward.copy(ctx.intents.cameraForward).setY(0).normalize();
    this.state.active = true;
    ctx.gate.begin('combo', () => this.cancel(ctx));
  }

  /** The leader's hands are full with someone pinned: J attacks alone. */
  private pelt(ctx: AbilityContext, pinned: Combatant): void {
    this.buffered = false;
    this.engage(ctx);
    this.bigs.pelt(this.frame!, pinned);
  }

  /** F joins J's combo half a beat in, then swings back to back for as long as it runs. */
  private swing(ctx: AbilityContext, heavy: HeavyMove, wanted: boolean): void {
    const { beat, swings, strikes } = this;
    const table = F_STROKES[strikes.pairId];
    if (this.due) {
      this.due = false;
      this.bigs.begin(this.frame!, strikes.pairId, this.findBig(strikes.pairId, true), true);
      return;
    }
    // J aims by hand: F answers it, and fights on beside him while LMB is held.
    if (heavy.answers) {
      this.owed = heavy.answers;
      heavy.answers = 0;
      if (heavy.struck) strikes.follow(heavy.struck, this.tuning);
    }
    if (this.state.active && this.jLed && beat.stroke) {
      this.owed = 0; // he is swinging anyway
      if (swings.toLand(table) > beat.toBig) return; // too slow a sword to fit one in before it
      const first = beat.count === 1;
      if (first) swings.restart();
      swings.begin(table, first ? contactAt(beat.stroke) + this.tuning.partnerDelay * lengthOf(beat.stroke) : 0);
      return;
    }
    if (!this.owed && !(wanted && heavy.byHand)) return;
    this.jLed = true;
    this.engage(ctx);
    // J keeps his ball or bat going with both buttons held, and F serves him.
    if (heavy.byHand && this.bigReady && ++this.solo > this.tuning.bigEveryHeld) {
      this.solo = 0;
      this.due = true;
      return;
    }
    this.owed = Math.max(0, this.owed - 1);
    swings.begin(table, 0);
  }

  private advance(ctx: AbilityContext, duo: Duo, swinging: boolean, held: boolean, dt: number): void {
    const { beat, bigs, state, strikes, swings, rate, tuning: t } = this;
    const { pairId } = strikes;
    const yaw = this.track(ctx, dt);
    if ((swinging || held || bigs.pending) && !this.heavy.busy && duo.jLeads === this.jLed) ctx.motor.face(yaw);
    if (swinging) {
      if (beat.pending) this.step(ctx, dt);
      this.footwork.float(ctx, t.airGravity, dt);
    }
    if (beat.contact) {
      const table = this.jLed ? J_STROKES : F_STROKES[pairId];
      strikes.land(t, this.jLed, table[beat.index % table.length]!, true);
    }
    for (const a of beat.answers) {
      if (a.cue && a.big && !bigs.active) {
        if (this.jLed) this.due = true;
        else bigs.begin(this.frame!, pairId, this.findBig(pairId, false), false);
      }
      // J's hands are full, or it is F's big attack. With the ball he never punches.
      if (a.cue && (a.big || bigs.active || pairId === 'grass')) a.live = a.cue = a.contact = false;
      if (a.cue) strikes.show(t, true, 'jab', 0, ANSWER_WINDUP / rate, (ANSWER_WINDUP + ANSWER_RECOVERY) / rate, false);
      if (a.contact) strikes.land(t, true, null, false);
    }
    if (swings.cue) strikes.show(t, false, pairId, swings.index, contactAt(swings.stroke!) / rate, lengthOf(swings.stroke!) / rate, false);
    if (swings.contact) strikes.land(t, false, swings.stroke, false);
    swings.settle();
    const { seeking } = bigs;
    if (seeking) bigs.offer(this.findBig(seeking, bigs.byF));
    bigs.update(this.frame!, bigs.byF && pairId === 'demon' ? this.heavy.flurry.popPause : t.swapPause, dt);
    // Held, the next stroke follows at once: ending here would drop the facing and the ball for a tick.
    if (held || this.due || this.owed || beat.busy || swings.busy || bigs.active || bigs.cue) return;
    state.active = false;
    ctx.gate.end('combo');
  }

  /** The mark, or the nearest on any side: they pick for themselves. */
  private findBig(pair: Bigs['seeking'] & string, byF: boolean): Combatant | null {
    const range = this.bigs.range(pair, this.heavy, byF);
    return range > 0 ? this.strikes.aim(this.tuning, !byF, range, false, 180) : null;
  }

  /** Strikes follow the camera round, so holding LMB never locks the facing. */
  private track(ctx: AbilityContext, dt: number): number {
    const { forward } = this.strikes;
    const look = ctx.intents.cameraForward;
    const yaw = yawFromDirection(forward.x, forward.z);
    const limit = MathUtils.degToRad(this.tuning.turnRate) * dt;
    const next = yaw + clamp(angleDelta(yaw, yawFromDirection(look.x, look.z)), -limit, limit);
    facingDirection(next, forward);
    return next;
  }

  /** Closes in on an enemy in or just out of reach. With nobody ahead he holds his ground. */
  private step(ctx: AbilityContext, dt: number): void {
    const { footwork, strikes, tuning: t } = this;
    const near = strikes.ahead(t, this.jLed, footwork.span);
    if (!near) return;
    // The whip wants its tip on them, so he never steps inside that.
    const keep = !this.jLed && strikes.pairId === 'grass' ? strikes.reachOf(t, false) - this.heavy.grass.tipZone / 2
      : near.radius + ctx.self.radius + STANDOFF;
    footwork.step(ctx, near, keep, dt * this.rate / (this.beat.toContact + dt * this.rate));
  }

  private cancel(ctx: AbilityContext): void {
    if (!this.state.active) return;
    this.halt();
    this.orbit.stop(ctx);
    ctx.gate.end('combo');
    ctx.events.emit('ability:used', { ability: 'fnj.cancel' });
  }

  private halt(): void {
    this.beat.cancel();
    this.swings.restart();
    this.bigs.stop();
    this.due = false;
    this.state.active = false;
  }

  status(): AbilityStatus { return this.state; }

  reset(): void {
    this.halt();
    this.bigs.setup.end();
    this.orbit.reset();
    this.strikes.mark = null;
    this.strikes.pairId = 'grass';
    this.owed = this.solo = this.heldFor = 0;
    this.wasByHand = this.buffered = false;
    this.state.progress = undefined;
  }

  dispose(): void { this.offReset(); }
}
