// Night's RMB: F readies the sword, and for a while every sword is faster (§9.2).
import type { AbilityContext } from '../../types';
import type { NightTuning } from '../tuning';

export class Haste {
  /** Seconds until the cast takes effect; 0 when not casting. */
  private cast = 0;
  /** Seconds of haste left. */
  left = 0;

  get casting(): boolean { return this.cast > 0; }

  begin(ctx: AbilityContext, t: NightTuning): void {
    if (this.casting || this.left > 0) return;
    this.cast = Math.max(t.hasteCast, 1e-6);
    ctx.gate.begin('heavy', () => this.drop(ctx));
    this.emit(ctx, 'cast', t.hasteCast);
  }

  update(ctx: AbilityContext, t: NightTuning, dt: number): void {
    if (this.casting) {
      this.cast -= dt;
      if (this.cast > 1e-9) return;
      this.cast = 0;
      ctx.gate.end('heavy');
      this.start(ctx, t);
    } else if (this.left > 0) {
      this.left -= dt;
      if (this.left > 1e-9) return;
      this.left = 0;
      this.emit(ctx, 'end', 0);
    }
  }

  start(ctx: AbilityContext, t: NightTuning): void {
    this.left = t.hasteTime;
    this.emit(ctx, 'on', t.hasteTime);
  }

  /** Interrupted before it took effect. Haste already running is kept. */
  drop(ctx: AbilityContext): void {
    if (!this.casting) return;
    this.cast = 0;
    ctx.gate.end('heavy');
    this.emit(ctx, 'end', 0);
  }

  reset(ctx: AbilityContext): void {
    if (this.casting || this.left > 0) this.emit(ctx, 'end', 0);
    this.cast = this.left = 0;
  }

  private emit(ctx: AbilityContext, variant: 'cast' | 'on' | 'end', duration: number): void {
    ctx.events.emit('ability:used', { ability: 'fnj.haste', variant, duration });
  }
}
