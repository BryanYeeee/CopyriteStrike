import type { ButtonState } from './actions';

export interface TapHoldState {
  /** True from the first held tick, so sprint has no activation delay. */
  held: boolean;
  /** Held for at least the threshold. Presentation only. */
  confirmed: boolean;
  /** One tick: released before the threshold. */
  tapped: boolean;
}

const EPSILON = 1e-9; // heldTime is a sum of ticks

/** Splits one button into "tap" and "hold" (Shift: dodge / sprint). Writes into `out`. */
export function resolveTapHold(
  button: Readonly<ButtonState>,
  threshold: number,
  out: TapHoldState,
): TapHoldState {
  out.held = button.held;
  out.confirmed = button.held && button.heldTime >= threshold - EPSILON;
  // `!held`: a release and re-press inside one tick is not a tap.
  out.tapped = button.released && !button.held && button.heldTime < threshold - EPSILON;
  return out;
}
