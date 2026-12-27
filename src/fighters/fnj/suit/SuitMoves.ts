// What the Suit can do, and which of it at a time: two fists, both together, Space held, and a fist in the air.
import type { ButtonState } from '../../../input/actions';
import type { AbilityContext, AbilitySlot, AbilityStatus } from '../../types';
import { ATTACK_STATES } from '../actionRules';
import { CLAP, FIST } from '../icons';
import { ElbowDrop } from './ElbowDrop';
import { Punches, type Hand } from './Punches';
import { Thunderclap } from './Thunderclap';
import type { SuitTuning } from './tuning';

const TINT = '#ffcb39';
/** A dive waits this long for the other button: both together are a clap (s). */
const PAIRING = 0.05;

export class SuitMoves {
  private readonly punches = new Punches();
  private readonly clap = new Thunderclap();
  private readonly elbow = new ElbowDrop();
  private readonly left: AbilityStatus = { label: 'Left', icon: FIST, tint: TINT, active: false, cooldown: 0 };
  private readonly right: AbilityStatus = { label: 'Right', icon: FIST, tint: TINT, active: false, cooldown: 0 };
  /** Pressed in the air, and how long ago (s). */
  private diving: Hand | null = null;
  private since = 0;
  /** Of his usual running speed. */
  pace = 1;

  init(ctx: AbilityContext, t: SuitTuning): () => void { return this.elbow.init(ctx, t); }

  climbing(t: SuitTuning): boolean { return this.elbow.climbing(t); }

  /** Something is still under way. */
  busy(ctx: AbilityContext): boolean {
    return !!this.punches.active || this.clap.busy || this.elbow.busy(ctx);
  }

  /** `finish`: time is up, so a clap can't be held any longer. */
  update(ctx: AbilityContext, t: SuitTuning, finish: boolean, dt: number): void {
    const { punches, clap, elbow } = this;
    const lmb = ctx.buttons.get('primary'), rmb = ctx.buttons.get('secondary');
    const able = ATTACK_STATES.includes(ctx.motor.snapshot.stateId);
    if (!able && clap.charging) this.stop(ctx);
    if (clap.update(ctx, t, lmb.held && rmb.held, able && !finish, finish, dt)) punches.drop();
    this.pace = clap.charging ? t.clapPace : 1;
    // One press each: with both down it is a clap in the making, so the second doesn't punch.
    const free = able && !clap.busy && !finish;
    if (elbow.high(ctx) && !clap.busy && !finish) this.air(ctx, t, lmb, rmb, dt);
    else {
      this.diving = null;
      this.take(lmb, rmb, 'l');
      this.take(rmb, lmb, 'r');
    }
    if (!able) punches.drop();
    punches.update(ctx, t, free, dt);
    elbow.update(ctx, t, free && !punches.active, dt);
    const charging = clap.charging;
    for (const [state, hand, label] of [[this.left, 'l', 'Left'], [this.right, 'r', 'Right']] as const) {
      state.label = charging ? 'Clap' : elbow.high(ctx) ? 'Smash' : label;
      state.icon = charging ? CLAP : FIST;
      state.active = charging || punches.active === hand;
      state.progress = charging ? clap.power(t) : undefined;
    }
  }

  /** One button dives onto that fist; both let go of the leap for a clap. */
  private air(ctx: AbilityContext, t: SuitTuning, lmb: Readonly<ButtonState>, rmb: Readonly<ButtonState>, dt: number): void {
    this.since += dt;
    if (lmb.held && rmb.held) {
      this.diving = null;
      if (this.elbow.leaping(ctx)) ctx.motor.requestState('air');
    } else if (lmb.pressed || rmb.pressed) {
      this.diving = lmb.pressed ? 'l' : 'r';
      this.since = 0;
    }
    if (!this.diving || this.since < PAIRING - 1e-9) return;
    this.elbow.dive(ctx, t, this.diving);
    this.diving = null;
  }

  private take(button: Readonly<ButtonState>, other: Readonly<ButtonState>, hand: 'l' | 'r'): void {
    if (button.pressed && !(other.pressed && hand === 'r')) this.punches.press(hand);
  }

  status(slot: AbilitySlot): Readonly<AbilityStatus> | null {
    return slot === 'primary' ? this.left : slot === 'secondary' ? this.right : null;
  }

  /** Dropped, with nothing to show for it. */
  stop(ctx: AbilityContext): void {
    const showing = !!this.punches.active || this.clap.busy;
    this.reset();
    if (showing) ctx.events.emit('ability:used', { ability: 'fnj.clap', variant: 'drop' });
  }

  reset(): void {
    this.punches.drop();
    this.clap.drop();
    this.elbow.reset();
    this.diving = null;
    this.pace = 1;
  }
}
