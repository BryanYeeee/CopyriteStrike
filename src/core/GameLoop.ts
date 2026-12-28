import { MAX_FRAME_DT, MAX_STEPS, SIM_DT } from './constants';

export interface LoopCallbacks {
  /** Keep the last frame on screen while a solo match is suspended. */
  suspended?(): boolean;
  /** Once per processed frame, before any tick. */
  beginFrame?(frameDt: number): void;
  fixedUpdate(dt: number): void;
  /** `alpha` is how far the frame sits between the previous and current tick. */
  render(alpha: number, frameDt: number): void;
}

/** Read live every frame (the common `debug` section). */
export interface LoopSettings {
  readonly timeScale: number;
  readonly fpsCap: string;
}

/** Fixed-step accumulator with render interpolation (docs/architecture.md §2). */
export class GameLoop {
  paused = false;
  /** Updated every processed frame; `dropped` is a running total. */
  readonly stats = { frameDt: 0, ticks: 0, dropped: 0 };

  private accumulator = 0;
  /** Display seconds the sim still stands still for. */
  private frozen = 0;
  private pendingSteps = 0;
  private lastTime: number | null = null;
  private nextDue = 0;
  private rafId = 0;

  constructor(
    private readonly settings: LoopSettings,
    private readonly callbacks: LoopCallbacks,
  ) {}

  start(): void {
    const tick = (now: number): void => {
      this.rafId = requestAnimationFrame(tick);
      this.frame(now);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop(): void {
    cancelAnimationFrame(this.rafId);
    this.lastTime = null;
  }

  togglePause(): void {
    this.paused = !this.paused;
    this.pendingSteps = 0;
  }

  /** Queues one tick to run on the next frame while paused. */
  stepOnce(): void {
    if (this.paused) this.pendingSteps++;
  }

  /** Holds the sim for a few display frames, to land a blow. The longest request wins. */
  freeze(seconds: number): void {
    this.frozen = Math.max(this.frozen, seconds);
  }

  /** Processes one display frame at time `now` (ms). */
  frame(now: number): void {
    const cap = Number(this.settings.fpsCap) || 0; // 'off' → 0
    if (cap > 0) {
      if (now < this.nextDue - 1) return; // 1 ms tolerance for vsync jitter
      this.nextDue = Math.max(this.nextDue + 1000 / cap, now);
    } else {
      this.nextDue = now;
    }

    const elapsed = this.lastTime === null ? 0 : (now - this.lastTime) / 1000;
    this.lastTime = now;
    if (this.callbacks.suspended?.()) return;
    const frameDt = Math.min(Math.max(elapsed, 0), MAX_FRAME_DT);

    this.callbacks.beginFrame?.(frameDt);

    let ticks = 0;
    if (this.paused) {
      for (; this.pendingSteps > 0; this.pendingSteps--, ticks++) this.callbacks.fixedUpdate(SIM_DT);
    } else {
      const held = Math.min(this.frozen, frameDt);
      this.frozen -= held;
      this.accumulator += (frameDt - held) * this.settings.timeScale;
      // The epsilon stops float error from deferring a tick by a whole frame.
      while (this.accumulator >= SIM_DT - 1e-9 && ticks < MAX_STEPS) {
        this.callbacks.fixedUpdate(SIM_DT);
        this.accumulator -= SIM_DT;
        ticks++;
      }
      if (ticks === MAX_STEPS && this.accumulator >= SIM_DT) {
        this.accumulator = 0;
        this.stats.dropped++;
      }
    }

    this.stats.frameDt = frameDt;
    this.stats.ticks = ticks;
    const alpha = Math.min(Math.max(this.accumulator / SIM_DT, 0), 1);
    this.callbacks.render(alpha, frameDt);
  }
}
