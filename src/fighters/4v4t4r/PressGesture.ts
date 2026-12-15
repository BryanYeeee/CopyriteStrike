import type { ButtonState } from '../../input/actions';

export type GesturePhase = 'idle' | 'tap' | 'holdStart' | 'held' | 'holdRelease' | 'cancel';

export class PressGesture {
  private armed = false;
  private holding = false;
  private revision = -1;

  update(button: Readonly<ButtonState>, threshold: number, revision: number): GesturePhase {
    const changed = revision !== this.revision;
    this.revision = revision;
    if (button.pressed) {
      this.armed = true;
      this.holding = false;
    } else if (changed && this.armed) {
      this.reset();
      return 'cancel';
    }
    if (!this.armed) return 'idle';
    if (!button.held) {
      const wasHold = this.holding || button.heldTime + 1e-8 >= threshold;
      this.reset();
      if (!button.released) return 'cancel';
      return wasHold ? 'holdRelease' : 'tap';
    }
    if (this.holding) return 'held';
    if (button.heldTime + 1e-8 < threshold) return 'idle';
    this.holding = true;
    return 'holdStart';
  }

  reset(): void {
    this.armed = this.holding = false;
  }
}
