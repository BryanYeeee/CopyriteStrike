import { BufferGeometry, Color, Float32BufferAttribute } from 'three';

type Ring = [height: number, width: number, depth: number, z?: number, x?: number, slope?: number];

/** Faceted plate profiles in each joint's local space. The core and eye lenses emit light. */
export class Armor {
  constructor(private readonly emission: ReadonlyMap<number, number> = new Map()) {}
  private positions: number[] = [];
  private indices: number[] = [];
  private colors: number[] = [];
  private color = new Color();

  plate(color: number, rings: Ring[], sides = 8, x = 0, front = false, y = 0): void {
    this.color.setHex(color);
    this.color.multiplyScalar(this.emission.get(color) ?? 1);
    const profiles = rings.map(([h, w, d, z = 0, dx = 0, slope = 0]) => Array.from({ length: sides }, (_, i) => {
      const angle = (i + 0.5) * 2 * Math.PI / sides;
      const a = w * Math.sin(angle), b = d * Math.cos(angle);
      if (front) this.positions.push(x + a, y - b, h);
      else this.positions.push(x + dx + a, h + slope * a, z + b);
      this.colors.push(this.color.r, this.color.g, this.color.b);
      return this.positions.length / 3 - 1;
    }));
    for (let r = 1; r < profiles.length; r++) {
      const a = profiles[r - 1], b = profiles[r];
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        this.indices.push(a[i], b[i], a[j]);
        this.indices.push(a[j], b[i], b[j]);
      }
    }
    const top = profiles[0], bottom = profiles[profiles.length - 1];
    for (let i = 1; i < sides - 1; i++) {
      this.indices.push(top[0], top[i], top[i + 1]);
      this.indices.push(bottom[0], bottom[i + 1], bottom[i]);
    }
  }

  lens(color: number, y: number, z: number, r: number, x = 0, sides = 12): void {
    this.plate(color, [[z + r * 0.28, r * 0.84, r * 0.84], [z, r, r], [z - r * 0.4, r, r]], sides, x, true, y);
  }

  geometry(flat = true): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    g.setAttribute('color', new Float32BufferAttribute(this.colors, 3));
    g.setIndex(this.indices);
    const result = flat ? g.toNonIndexed() : g;
    result.computeVertexNormals();
    return result;
  }
}
