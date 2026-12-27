// What the Suit can do, and which of it at a time: two fists, both together, and Space held.
import type { ButtonState } from '../../../input/actions';
import type { AbilityContext, AbilitySlot, AbilityStatus } from '../../types';
import { ATTACK_STATES } from '../actionRules';
import { CLAP, FIST } from '../icons';
import { ElbowDrop } from './ElbowDrop';
import { Punches } from './Punches';
import { Thunderclap } from './Thunderclap';
import type { SuitTuning } from './tuning';

const TINT = '#ffcb39';

export class SuitMoves {
  private readonly punches = new Punches();
  private readonly clap = new Thunderclap();
  private readonly elbow = new ElbowDrop();
  private readonly left: AbilityStatus = { label: 'Left', icon: FIST, tint: TINT, active: false, cooldown: 0 };
  private readonly right: AbilityStatus = { label: 'Right', icon: FIST, tint: TINT, active: false, cooldown: 0 };
  /** Of his usual running speed. */
  pace = 1;

  init(ctx: AbilityContext, t: SuitTuning): () => void { return this.elbow.init(ctx, t); }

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
    this.take(lmb, rmb, 'l');
    this.take(rmb, lmb, 'r');
    if (!able) punches.drop();
    punches.update(ctx, t, free, dt);
    elbow.update(ctx, t, free && !punches.active, dt);
    const charging = clap.charging;
    for (const [state, hand, label] of [[this.left, 'l', 'Left'], [this.right, 'r', 'Right']] as const) {
      state.label = charging ? 'Clap' : label;
      state.icon = charging ? CLAP : FIST;
      state.active = charging || punches.active === hand;
      state.progress = charging ? clap.power(t) : undefined;
    }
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
    this.pace = 1;
  }
}
