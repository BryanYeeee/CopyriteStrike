// Ability buttons with claims: one module can take a press so that later ones never see it.
import type { ActionId, ButtonState, InputFrame } from '../input/actions';
import type { AbilityButtons, AbilitySlot } from './types';

export const IDLE_BUTTON: Readonly<ButtonState> = {
  held: false, pressed: false, released: false, heldTime: 0,
};

export class ButtonClaims implements AbilityButtons {
  private frame: InputFrame | null = null;
  private readonly claimed = new Set<AbilitySlot>();

  /** Call once per tick, before any module runs. */
  begin(frame: InputFrame | null): void {
    this.frame = frame;
    if (!frame) return;
    for (const slot of this.claimed) {
      const b = frame.button(action(slot));
      // A claim lasts until the release has passed, or a new press begins.
      if (b.pressed || (!b.held && !b.released)) this.claimed.delete(slot);
    }
  }

  get(slot: AbilitySlot): Readonly<ButtonState> {
    if (!this.frame || this.claimed.has(slot)) return IDLE_BUTTON;
    return this.frame.button(action(slot));
  }

  raw(slot: AbilitySlot): Readonly<ButtonState> {
    return this.frame ? this.frame.button(action(slot)) : IDLE_BUTTON;
  }

  claim(slot: AbilitySlot): void {
    this.claimed.add(slot);
  }

  clear(): void {
    this.claimed.clear();
  }
}

const action = (slot: AbilitySlot): ActionId => `ability.${slot}`;
