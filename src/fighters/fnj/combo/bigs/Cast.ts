// F's big attack for the night sword, while J leads (§10): he hastes both of them.
import type { Combatant } from '../../../../combat/types';
import type { Big, BigFrame } from './Big';

export class Cast implements Big {
  target: Combatant | null = null;
  private left = 0;

  get pending(): boolean { return this.left > 0; }
  get active(): boolean { return this.pending; }

  begin(f: BigFrame): void {
    this.left = Math.max(1e-6, f.heavy.night.hasteCast);
    f.ctx.events.emit('ability:used', { ability: 'fnj.haste', variant: 'cast', duration: this.left / f.rate });
  }

  update(f: BigFrame): boolean {
    if (!this.pending) return false;
    this.left -= f.dt;
    if (this.left > 1e-9) return false;
    this.left = 0;
    f.heavy.hasten(f.ctx);
    return true;
  }

  stop(): void { this.left = 0; }
}
