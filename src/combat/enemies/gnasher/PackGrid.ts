// Which Gnashers are near a point, by arena cell, so a big pack stays cheap. Sim only.
import type { Vector3 } from 'three';
import { cell, STRIDE } from '../arenaFloor';
import type { Gnasher } from './Gnasher';

export class PackGrid {
  /** The last `gather`; reused. */
  readonly found: Gnasher[] = [];
  private readonly cells = new Int32Array(STRIDE * STRIDE).fill(-1);
  private members: readonly Gnasher[] = [];

  /** Files everyone standing free by where they start the tick. */
  fill(members: readonly Gnasher[]): void {
    this.members = members;
    for (let i = 0; i < members.length; i++) {
      const g = members[i];
      if (g.phase === 'dead' || g.phase === 'cling') continue;
      const key = cell(g.previous.x, g.previous.z);
      g.next = this.cells[key];
      this.cells[key] = i;
    }
  }

  empty(): void {
    for (const g of this.members) this.cells[cell(g.previous.x, g.previous.z)] = -1;
  }

  /** Everyone in the cells within `reach` of a point: a superset, so check the distance. */
  gather(p: Vector3, reach: number): readonly Gnasher[] {
    this.found.length = 0;
    const first = cell(p.x - reach, p.z - reach), last = cell(p.x + reach, p.z + reach);
    const width = (last - first) % STRIDE;
    for (let row = first; row <= last; row += STRIDE) {
      for (let j = row; j <= row + width; j++) {
        for (let k = this.cells[j]; k >= 0; k = this.members[k].next) this.found.push(this.members[k]);
      }
    }
    return this.found;
  }
}
