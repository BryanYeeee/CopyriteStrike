// The three rings' ammunition: LMB volleys spend it, holding RMB rebuilds it.
import type { AvatarTuning } from './tuning';

export const RINGS = 3;

export class AvatarRings {
  readonly left = [0, 0, 0];
  /** RMB is drawing the elements back in. */
  rebuilding = false;
  private wait = 0;

  constructor(private readonly tuning: AvatarTuning) {}

  get empty(): boolean { return this.left.every((n) => n <= 1e-6); }

  fill(): void {
    this.left.fill(Math.round(this.tuning.segments));
    this.rebuilding = false;
    this.wait = 0;
  }

  /** True on the ticks a volley leaves; `fired` names each ring that fired. */
  tick(fire: boolean, rebuild: boolean, dt: number, fired: (ring: number) => void): boolean {
    const full = Math.round(this.tuning.segments);
    this.wait = Math.max(0, this.wait - dt);
    this.rebuilding = rebuild && this.left.some((n) => n < full);
    if (this.rebuilding) {
      for (let ring = 0; ring < RINGS; ring++) {
        const next = this.left[ring]! + this.tuning.rebuildRate * dt;
        this.left[ring] = next >= full - 1e-6 ? full : next;
      }
      return false;
    }
    if (!fire || this.empty || this.wait > 1e-9) return false;
    this.wait = 1 / this.tuning.volleyRate;
    for (let ring = 0; ring < RINGS; ring++) {
      if (this.left[ring]! <= 1e-6) continue;
      this.left[ring] = Math.max(0, this.left[ring]! - 1 / Math.round(this.tuning.shotsPerSegment));
      fired(ring);
    }
    return true;
  }
}
