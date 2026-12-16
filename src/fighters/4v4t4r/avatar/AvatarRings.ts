// The three rings' ammunition: volleys until empty, then a held rebuild.
import type { AvatarTuning } from './tuning';

export const RINGS = 3;

export class AvatarRings {
  readonly left = [0, 0, 0];
  /** All ran out; nothing fires until they are whole again. */
  rebuilding = false;
  private wait = 0;
  private armed = false;

  constructor(private readonly tuning: AvatarTuning) {}

  get empty(): boolean { return this.left.every((n) => n < 1); }

  fill(): void {
    this.left.fill(Math.round(this.tuning.segments));
    this.rebuilding = this.armed = false;
    this.wait = 0;
  }

  /** True on the ticks a volley leaves; `fired` names each ring that spent a segment. */
  tick(pressed: boolean, held: boolean, dt: number, fired: (ring: number, segment: number) => void): boolean {
    const t = this.tuning;
    this.wait = Math.max(0, this.wait - dt);
    if (pressed) this.armed = true;
    if (!held) this.armed = false;
    if (this.empty) this.rebuilding = true;
    if (this.rebuilding) {
      if (held) this.rebuild(dt);
      return false;
    }
    if (!this.armed || this.wait > 1e-9) return false;
    this.wait = 1 / t.volleyRate;
    for (let ring = 0; ring < RINGS; ring++) {
      if (this.left[ring]! < 1) continue;
      this.left[ring]!--;
      fired(ring, this.left[ring]!);
    }
    return true;
  }

  private rebuild(dt: number): void {
    const full = Math.round(this.tuning.segments);
    let done = true;
    for (let ring = 0; ring < RINGS; ring++) {
      this.left[ring] = Math.min(full, this.left[ring]! + this.tuning.rebuildRate * dt);
      if (this.left[ring]! < full - 1e-6) done = false;
      else this.left[ring] = full;
    }
    if (!done) return;
    this.rebuilding = false;
    // The hold that rebuilt them does not fire them.
    this.armed = false;
  }
}
