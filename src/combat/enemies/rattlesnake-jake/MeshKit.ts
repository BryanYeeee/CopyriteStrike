// Gathers vertices for Rattlesnake Jake's meshes. Each carries `part`: glow, which belt it belongs to + 1 (or
// 1 for the hide of his head), and how metallic it is. Those on the body also say how far back.
import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from 'three';

export type P = readonly [x: number, y: number, z: number];

export interface Stuff {
  color: Color;
  glow?: number;
  /** Belt + 1 on the body; 1 for hide on the head. */
  of?: number;
  metal?: number;
}

const _u = new Vector3(), _v = new Vector3();

export class MeshKit {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly color: number[] = [];
  private readonly back: number[] = [];
  private readonly part: number[] = [];
  private readonly index: number[] = [];

  /** `scale`: how many metres a unit across is, for normals on the bent body. */
  constructor(private readonly scale = 1) {}

  vertex(p: P, n: P, { color, glow = 0, of = 0, metal = 0 }: Stuff, back = 0, shade = 1): number {
    this.position.push(...p);
    this.normal.push(...n);
    this.color.push(color.r * shade, color.g * shade, color.b * shade);
    this.back.push(back);
    this.part.push(glow, of, metal);
    return this.back.length - 1;
  }

  face(...corners: number[]): void { this.index.push(...corners); }

  /** A flat triangle, counter-clockwise from outside. */
  triangle(a: P, b: P, c: P, stuff: Stuff, back = 0): void {
    const { scale } = this;
    _u.set((b[0] - a[0]) * scale, (b[1] - a[1]) * scale, b[2] - a[2]);
    _v.set((c[0] - a[0]) * scale, (c[1] - a[1]) * scale, c[2] - a[2]);
    const n = _u.cross(_v).normalize();
    const normal: P = [n.x, n.y, n.z];
    this.face(this.vertex(a, normal, stuff, back), this.vertex(b, normal, stuff, back), this.vertex(c, normal, stuff, back));
  }

  quad(a: P, b: P, c: P, d: P, stuff: Stuff, back = 0): void {
    this.triangle(a, b, c, stuff, back);
    this.triangle(a, c, d, stuff, back);
  }

  /** Joins rings of points into a skin, facing out where they run counter-clockwise seen from the last. */
  skin(rings: readonly (readonly P[])[], stuff: Stuff, back = 0): void {
    for (let i = 1; i < rings.length; i++) {
      const a = rings[i - 1]!, b = rings[i]!;
      for (let k = 0; k < a.length; k++) {
        const j = (k + 1) % a.length;
        this.quad(a[k]!, a[j]!, b[j]!, b[k]!, stuff, back);
      }
    }
  }

  /** Closes a ring with a fan, facing the way it runs counter-clockwise. */
  cap(ring: readonly P[], stuff: Stuff, back = 0): void {
    for (let k = 1; k < ring.length - 1; k++) this.triangle(ring[0]!, ring[k]!, ring[k + 1]!, stuff, back);
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.position, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normal, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.color, 3));
    geometry.setAttribute('back', new Float32BufferAttribute(this.back, 1));
    geometry.setAttribute('part', new Float32BufferAttribute(this.part, 3));
    geometry.setIndex(this.index);
    return geometry;
  }
}

/** A circle round the z axis, counter-clockwise seen from +z. */
export function circle(radius: number, z: number, sides: number, turn = 0, x = 0, y = 0): P[] {
  return Array.from({ length: sides }, (_, k) => {
    const a = turn + (k / sides) * Math.PI * 2;
    return [x + Math.cos(a) * radius, y + Math.sin(a) * radius, z] as const;
  });
}
