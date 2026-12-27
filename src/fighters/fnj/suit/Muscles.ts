// Three springs: two pecs and a belly. Everything heavy he does sets them off.
export class Muscles {
  /** Left pec, right pec, belly: about -1..1. */
  readonly at = [0, 0, 0];
  private readonly speed = [0, 0, 0];

  /** Every muscle, or just one. */
  kick(strength: number, only = -1): void {
    for (let i = 0; i < 3; i++) if (only < 0 || only === i) this.speed[i]! += strength * (i === 2 ? 0.7 : 1);
  }

  update(dt: number): void {
    // Fixed small steps, so a slow frame can't blow the springs up.
    for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 1 / 120) {
      const step = Math.min(left, 1 / 120);
      for (let i = 0; i < 3; i++) {
        const stiff = i === 2 ? 260 : 420;
        this.speed[i]! += (-stiff * this.at[i]! - 9 * this.speed[i]!) * step;
        this.at[i]! += this.speed[i]! * step;
      }
    }
  }

  reset(): void {
    this.at.fill(0);
    this.speed.fill(0);
  }
}
