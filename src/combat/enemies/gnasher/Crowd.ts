// How far back each Gnasher stands. The ones already closer fill the ground in front, so a big
// pack becomes a deep crowd that presses in as its front rows die. Sim only.
import type { Vector3 } from 'three';
import type { Gnasher } from './Gnasher';

/** Ground each one takes up at size 1 (m²). */
const ROOM = 1.75;
/** Distances are counted in metre-wide bands; everyone past the last is in it. */
const BANDS = 160;

export class Crowd {
  private readonly inside = new Uint16Array(BANDS + 1);

  /** Counts who is how close. Once per tick, before `hold`. */
  muster(members: readonly Gnasher[], { x, z }: Vector3): void {
    const { inside } = this;
    inside.fill(0);
    for (const g of members) {
      if (g.phase === 'dead' || g.phase === 'cling') continue;
      inside[Math.min(BANDS - 1, Math.floor(Math.hypot(g.position.x - x, g.position.z - z))) + 1]++;
    }
    for (let i = 1; i <= BANDS; i++) inside[i] += inside[i - 1];
  }

  /** The distance (m) at which everyone nearer than this one just fits outside `front`. */
  hold(distance: number, front: number, size: number): number {
    const band = Math.min(BANDS - 1, Math.floor(distance));
    const part = Math.min(1, distance - band);
    const ahead = this.inside[band] + part * (this.inside[band + 1] - this.inside[band]);
    return Math.sqrt(front * front + (ahead * ROOM * size * size) / Math.PI);
  }
}
