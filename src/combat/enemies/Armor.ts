import { BufferGeometry, Color, Float32BufferAttribute, InstancedBufferGeometry } from 'three';

const faces = [[4,5,7,6], [1,0,2,3], [0,4,6,2], [5,1,3,7], [6,7,3,2], [0,1,5,4]];

type Ring = [height: number, width: number, depth: number, z?: number, x?: number, slope?: number];

/** Faceted plate profiles in each joint's local space. The core and eye lenses emit light. */
export class Armor {
  constructor(private readonly emission: ReadonlyMap<number, number> = new Map(), private readonly compact = false) {}
  private positions: number[] = [];
  private indices: number[] = [];
  private colors: number[] = [];
  private color = new Color();

  /** Keep sharp per-face normals up close. Distant boxes reuse the same eight corners. */
  block(color: number, x: number, y: number, z: number, w: number, h: number, d: number, angle = 0): void {
    const c = Math.cos(angle), s = Math.sin(angle);
    this.color.setHex(color).multiplyScalar(this.emission.get(color) ?? 1);
    const base = this.positions.length / 3;
    const corner = (key: number) => {
      const dx = key & 1 ? w/2 : -w/2, dy = key & 2 ? h/2 : -h/2;
      this.positions.push(x+c*dx-s*dy, y+s*dx+c*dy, z+(key & 4 ? d/2 : -d/2));
      this.colors.push(this.color.r, this.color.g, this.color.b);
    };
    if (this.compact) {
      for (let i = 0; i < 8; i++) corner(i);
      for (const [a,b,c,d] of faces) this.indices.push(base+a,base+b,base+c,base+a,base+c,base+d);
    } else {
      for (const face of faces) {
        const i = this.positions.length / 3;
        face.forEach(corner);
        this.indices.push(i,i+1,i+2,i,i+2,i+3);
      }
    }
  }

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

/** Pack all joints into one indexed draw, sharing vertices within each plate. */
export function armorMesh(parts: ReadonlyMap<number, Armor>): InstancedBufferGeometry {
  const geometry = new InstancedBufferGeometry();
  const pos: number[] = [], normals: number[] = [], colors: number[] = [], joints: number[] = [];
  const indices: number[] = [];
  for (const [joint, armor] of parts) {
    const g = armor.geometry(false);
    for (const index of g.index!.array) indices.push(index + joints.length);
    pos.push(...g.getAttribute('position').array);
    normals.push(...g.getAttribute('normal').array);
    colors.push(...g.getAttribute('color').array);
    for (let i = 0; i < g.getAttribute('position').count; i++) joints.push(joint);
    g.dispose();
  }
  geometry.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setAttribute('joint', new Float32BufferAttribute(joints, 1));
  geometry.setIndex(indices);
  return geometry;
}
