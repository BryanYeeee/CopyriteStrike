// Temporary (T3): live action states as one line of text. T7's movement lines replace it.
import { ACTION_IDS, type ActionId, type InputFrame } from '../input/actions';
import { resolveTapHold } from '../input/TapHoldResolver';

export class InputReadout {
  private readonly sprint = { held: false, confirmed: false, tapped: false };
  private frame: InputFrame | null = null;
  private lastPress: ActionId | '–' = '–';
  private presses = 0;
  private dodges = 0;

  /** Per tick: only counts. The text is built when the HUD asks for it. */
  sample(frame: InputFrame, tapThreshold: number): void {
    this.frame = frame;
    for (const action of ACTION_IDS) {
      if (!frame.button(action).pressed) continue;
      this.lastPress = action;
      this.presses++;
    }
    if (resolveTapHold(frame.button('sprintDodge'), tapThreshold, this.sprint).tapped) this.dodges++;
  }

  text(): string {
    const { frame } = this;
    const held = ACTION_IDS.filter((action) => frame?.button(action).held)
      .map((action) => `${action} ${frame!.button(action).heldTime.toFixed(2)}`)
      .join(', ');
    const sprint = this.sprint.confirmed ? 'confirmed' : this.sprint.held ? 'held' : '–';
    return (
      `held ${held || '–'} · last ${this.lastPress} #${this.presses}` +
      ` · sprint ${sprint} · dodge taps ${this.dodges}`
    );
  }
}
