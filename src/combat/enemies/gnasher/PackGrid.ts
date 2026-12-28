// Which Gnashers are near a point, by square cell, so a big pack stays cheap. Sim only.
import type { Vector3 } from 'three';
import { cell, STRIDE } from '../arenaFloor';
import type { Gnasher } from './Gnasher';

export class PackGrid {
  /** The last `gather`; reused. */
  private readonly found: Gnasher[] = [];
  private readonly cells = new Int32Array(STRIDE * STRIDE).fill(-1);
  private members: readonly Gnasher[] = [];
  /** How wide a cell is (m); about the usual reach, so a look round is nine of them. */
  private width = 1;
  // Flat copies, because thousands of them each read a dozen neighbours every tick.
  private readonly x: Float32Array;
  private readonly z: Float32Array;
  private readonly next: Int32Array;
  private readonly key: Int32Array;

  constructor(most: number) {
    this.x = new Float32Array(most);
    this.z = new Float32Array(most);
    this.next = new Int32Array(most);
    this.key = new Int32Array(most);
  }

  /** Files everyone standing free by where they start the tick. */
  fill(members: readonly Gnasher[], width: number): void {
    this.members = members;
    this.width = Math.max(1, width);
    for (let i = 0; i < members.length; i++) {
      const g = members[i], p = g.previous;
      const key = this.key[i] = cell(p.x, p.z, this.width);
      if (g.phase === 'dead' || g.phase === 'cling') continue;
      this.x[i] = p.x;
      this.z[i] = p.z;
      this.next[i] = this.cells[key];
      this.cells[key] = i;
    }
  }

  empty(): void {
    for (let i = 0; i < this.members.length; i++) this.cells[this.key[i]] = -1;
  }

  /** Everyone in the cells within `reach` of a point: a superset, so check the distance. */
  gather(p: Vector3, reach: number): readonly Gnasher[] {
    this.found.length = 0;
    const first = cell(p.x - reach, p.z - reach, this.width), last = cell(p.x + reach, p.z + reach, this.width);
    const width = (last - first) % STRIDE;
    for (let row = first; row <= last; row += STRIDE) {
      for (let j = row; j <= row + width; j++) {
        for (let k = this.cells[j]; k >= 0; k = this.next[k]) this.found.push(this.members[k]);
      }
    }
    return this.found;
  }

  /** Adds to `wish` a push away from everyone nearer than `spacing`, harder the closer they are. */
  spread({ x, z }: Vector3, spacing: number, strength: number, wish: Vector3): void {
    const first = cell(x - spacing, z - spacing, this.width), last = cell(x + spacing, z + spacing, this.width);
    const width = (last - first) % STRIDE, most = spacing * spacing;
    for (let row = first; row <= last; row += STRIDE) {
      for (let j = row; j <= row + width; j++) {
        for (let k = this.cells[j]; k >= 0; k = this.next[k]) {
          const dx = x - this.x[k], dz = z - this.z[k], d2 = dx * dx + dz * dz;
          // Itself is at zero, give or take single precision.
          if (d2 >= most || d2 < 1e-8) continue;
          const push = strength * (spacing / Math.sqrt(d2 + 1e-4) - 1);
          wish.x += dx * push;
          wish.z += dz * push;
        }
      }
    }
  }
}
