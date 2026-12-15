export type BufferedAction = 'jump' | 'slide' | 'dodge';

/** Remembers the latest press of each action, in sim time, for one consumption. */
export class ActionBuffer {
  private readonly pressedAt: Record<BufferedAction, number> = {
    jump: -Infinity,
    slide: -Infinity,
    dodge: -Infinity,
  };

  press(action: BufferedAction, time: number): void {
    this.pressedAt[action] = time;
  }

  peek(action: BufferedAction, now: number, window: number): boolean {
    return now - this.pressedAt[action] <= window + 1e-9;
  }

  /** True once if the action was pressed within the last `window` seconds. */
  consume(action: BufferedAction, now: number, window: number): boolean {
    if (!this.peek(action, now, window)) return false;
    this.pressedAt[action] = -Infinity;
    return true;
  }

  clear(): void {
    this.pressedAt.jump = this.pressedAt.slide = this.pressedAt.dodge = -Infinity;
  }
}
