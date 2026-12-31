// The saved Basilisk's body in one mesh: skin, spines and armour rings, straight as a rod. The shader
// bends it along the spine. Across it is in radii, along it in metres, `back` from the head.
import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from 'three';
import { LENGTH, RINGS } from './anatomy';

export const VENOM = 0x35ff86;
const HIDE = new Color(0x1a4034), IRON = new Color(0x2b2a33), GOLD = new Color(0x9a6b25), BONE = new Color(0x15191a);
const GLOW = new Color(VENOM);
const SIDES = 28;
type P = readonly [x: number, y: number, z: number];

class Body {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly color: number[] = [];
  private readonly back: number[] = [];
  private readonly part: number[] = [];
  private readonly index: number[] = [];

  vertex(p: P, n: P, back: number, color: Color, glow: number, ring: number, metal: number): number {
    this.position.push(...p);
    this.normal.push(...n);
    this.color.push(color.r, color.g, color.b);
    this.back.push(back);
    this.part.push(glow, ring, metal);
    return this.back.length - 1;
  }

  face(...corners: number[]): void { this.index.push(...corners); }

  /** A flat triangle, its normal worked out as if a radius were `scale` metres. */
  triangle(a: P, b: P, c: P, back: number, color: Color, glow: number, ring: number, metal: number, scale: number): void {
    const u = new Vector3((b[0] - a[0]) * scale, (b[1] - a[1]) * scale, b[2] - a[2]);
    const n = u.cross(new Vector3((c[0] - a[0]) * scale, (c[1] - a[1]) * scale, c[2] - a[2])).normalize().toArray();
    this.face(...[a, b, c].map((p) => this.vertex(p, n, back, color, glow, ring, metal)));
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

function skin(body: Body): void {
  const rows = Math.ceil(LENGTH / 2.2);
  for (let i = 0; i <= rows; i++) {
    for (let k = 0; k <= SIDES; k++) {
      const a = ((k / SIDES) * 2 - 1) * Math.PI * 0.99999;
      const at = body.vertex([Math.sin(a), Math.cos(a), 0], [Math.sin(a), Math.cos(a), 0], (i / rows) * LENGTH, HIDE, 0, 0, 0);
      if (!i || !k) continue;
      const over = at - SIDES - 1;
      body.face(at, at - 1, over, at - 1, over - 1, over);
    }
  }
}

/** A four-sided blade growing out of the body at `angle`, swept back. */
function spike(
  body: Body, back: number, angle: number, foot: number, tip: number, long: number, wide: number, sweep: number,
  color: Color, glow: number, ring: number, scale: number,
): void {
  const s = Math.sin(angle), c = Math.cos(angle);
  const p = (across: number, out: number, z: number): P => [s * out + c * across, c * out - s * across, z];
  const front = p(0, foot, long / 2), rear = p(0, foot, -long / 2), left = p(-wide, foot, 0), right = p(wide, foot, 0);
  const point = p(0, tip, -sweep);
  for (const [a, b] of [[front, left], [left, rear], [rear, right], [right, front]] as const) {
    body.triangle(a, b, point, back, color, glow, ring, 1, scale);
  }
}

function spines(body: Body): void {
  for (let back = 12, i = 0; back < LENGTH - 8; i++) {
    const big = i % 3 === 0, fade = 1 - (back / LENGTH) * 0.35;
    spike(body, back, 0, 0.93, (big ? 1.52 : 1.27) * (0.5 + 0.5 * fade), big ? 5.4 : 3.4, 0.09, big ? 4.4 : 2.4, BONE, 0, 0, 7);
    if (big) for (const side of [-1, 1]) spike(body, back + 2, side * 0.52, 0.93, 1.2, 3.2, 0.07, 2.8, BONE, 0, 0, 7);
    back += 3.6;
  }
}

/** A hoop round the body, through these (metres forward, radius) points. */
function hoop(body: Body, back: number, ring: number, profile: readonly (readonly [number, number])[], color: Color, glow: number): void {
  const sides = 16;
  const at = (k: number, [z, r]: readonly [number, number]): P => {
    const a = ((k + 0.5) / sides) * Math.PI * 2;
    return [Math.sin(a) * r, Math.cos(a) * r, z];
  };
  for (let i = 1; i < profile.length; i++) {
    for (let k = 0; k < sides; k++) {
      const a = at(k, profile[i - 1]!), b = at(k + 1, profile[i - 1]!), c = at(k, profile[i]!), d = at(k + 1, profile[i]!);
      body.triangle(a, c, b, back, color, glow, ring, 1, 7);
      body.triangle(b, c, d, back, color, glow, ring, 1, 7);
    }
  }
}

function armour(body: Body): void {
  RINGS.forEach((back, i) => {
    const ring = i + 1;
    hoop(body, back, ring, [[-5.6, 1.0], [-5.2, 1.17], [-1.5, 1.27], [-1.5, 1.1]], IRON, 0);
    hoop(body, back, ring, [[1.5, 1.1], [1.5, 1.27], [5.2, 1.17], [5.6, 1.0]], IRON, 0);
    hoop(body, back, ring, [[-1.6, 1.19], [0, 1.23], [1.6, 1.19]], GLOW, 1);
    for (const z of [-5.3, 5.3]) hoop(body, back, ring, [[z - 0.45, 1.1], [z, 1.2], [z + 0.45, 1.1]], GOLD, 0);
    for (let k = 0; k < 9; k++) {
      // Thorns over the top and sides, with a shard of light set between each pair.
      const angle = (k - 4) * 0.5;
      spike(body, back - 3, angle, 1.12, k % 2 ? 1.42 : 1.68, 5, 0.17, 5.5, k % 2 ? GOLD : IRON, 0, ring, 7);
      if (k < 8) spike(body, back - 3.2, angle + 0.25, 1.1, 1.29, 2.6, 0.075, 0, GLOW, 1, ring, 7);
    }
  });
}

export function bodyGeometry(): BufferGeometry {
  const body = new Body();
  skin(body);
  spines(body);
  armour(body);
  return body.build();
}

/** A strip under the whole body, from in front of the snout to the tail. */
export function shadowGeometry(): BufferGeometry {
  const points: number[] = [], index: number[] = [];
  const rows = Math.ceil((LENGTH + 26) / 3);
  for (let i = 0; i <= rows; i++) {
    const z = -26 + (i / rows) * (LENGTH + 26);
    for (const x of [-1, 0, 1]) points.push(x, 0, z);
    const k = i * 3;
    if (i) for (const j of [0, 1]) index.push(k + j, k + j - 3, k + j + 1, k + j + 1, k + j - 3, k + j - 2);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.setIndex(index);
  return geometry;
}
