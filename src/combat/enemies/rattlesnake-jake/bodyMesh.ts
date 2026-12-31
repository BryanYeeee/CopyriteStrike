// Rattlesnake Jake's body in one mesh: hide and ammunition belts, straight as a rod. The shader bends it along
// the spine. Across it is in radii, along it in metres (+z toward the head), `back` from the head.
import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { BELTS, BODY, LENGTH } from './anatomy';
import { MeshKit, type P, type Stuff } from './MeshKit';

const HIDE = new Color(0xb89a68), LEATHER = new Color(0x33200f), EDGE = new Color(0x4a2d18);
const BRASS = new Color(0x8c5f2a), RIM = new Color(0x5e3d18), EMBER = new Color(0xff6a14), BUCKLE = new Color(0x8f8b84);
const SIDES = 32;
/** The slice is |x|^n + |y|^n = 1: the shape his colliders have, flat on top. */
const SQUARE = 2.8, SKIN = 0.98;

/** A point on the slice at `angle` from the top, `out` radii of the way out. */
export function slice(angle: number, out = 1): [number, number] {
  const s = Math.sin(angle), c = Math.cos(angle);
  const p = (v: number): number => Math.sign(v) * Math.abs(v) ** (2 / SQUARE) * out;
  return [p(s), p(c)];
}

function hide(kit: MeshKit): void {
  const rows = Math.ceil(LENGTH / 2.2), stuff: Stuff = { color: HIDE };
  for (let i = 0; i <= rows; i++) {
    for (let k = 0; k <= SIDES; k++) {
      const a = ((k / SIDES) * 2 - 1) * Math.PI * 0.99999;
      const [x, y] = slice(a, SKIN);
      const nx = Math.sign(x) * Math.abs(x) ** (SQUARE - 1), ny = Math.sign(y) * Math.abs(y) ** (SQUARE - 1);
      const n = Math.hypot(nx, ny) || 1;
      const at = kit.vertex([x, y, 0], [nx / n, ny / n, 0], stuff, (i / rows) * LENGTH);
      if (!i || !k) continue;
      const over = at - SIDES - 1;
      kit.face(at, at - 1, over, at - 1, over - 1, over);
    }
  }
}

/** How a belt winds: turns round him, metres of him a turn takes, and how far it slants (m). */
const TURNS = 2.6, PITCH = 5.4, SLANT = 2.6, ROUNDS = 34;

function belt(kit: MeshKit, middle: number, of: number): void {
  const steps = Math.round(TURNS * ROUNDS);
  const at = (step: number): { a: number; z: number } => {
    const a = (step / ROUNDS) * Math.PI * 2;
    return { a, z: (step / steps - 0.5) * TURNS * PITCH + SLANT * Math.cos(a) };
  };
  const point = (a: number, out: number, z: number): P => [...slice(a, out), z];
  const leather: Stuff = { color: LEATHER, of }, edge: Stuff = { color: EDGE, of };
  for (let i = 0; i < steps; i++) {
    const p = at(i), q = at(i + 1), m = at(i + 0.5);
    // The strap, and a rolled edge down each side of it.
    kit.quad(point(p.a, 1.045, p.z + 2.1), point(q.a, 1.045, q.z + 2.1), point(q.a, 1.045, q.z - 2.1), point(p.a, 1.045, p.z - 2.1), leather, middle);
    for (const side of [-1, 1]) {
      const strip = [[0.98, 2.35], [1.1, 2.3], [1.1, 1.9], [1.04, 1.85]] as const;
      for (let k = 1; k < strip.length; k++) {
        const [r0, z0] = strip[k - 1]!, [r1, z1] = strip[k]!;
        const corners = [point(p.a, r0, p.z + z0 * side), point(q.a, r0, q.z + z0 * side), point(q.a, r1, q.z + z1 * side), point(p.a, r1, p.z + z1 * side)] as const;
        if (side < 0) kit.quad(corners[3], corners[2], corners[1], corners[0], edge, middle);
        else kit.quad(...corners, edge, middle);
      }
    }
    round(kit, m.a, m.z, of, middle);
  }
  // A buckle on top, where it meets itself.
  const top = at(ROUNDS);
  for (const [w, r, long, color] of [[0.13, 1.2, 2.9, BUCKLE], [0.075, 1.23, 1.9, LEATHER]] as const) {
    const ring: P[] = [[-w, r, top.z - long / 2], [w, r, top.z - long / 2], [w, r, top.z + long / 2], [-w, r, top.z + long / 2]];
    kit.quad(ring[3]!, ring[2]!, ring[1]!, ring[0]!, { color, of, metal: 1 }, middle);
    for (let k = 0; k < 4; k++) {
      const a = ring[k]!, b = ring[(k + 1) % 4]!;
      kit.quad(a, b, [b[0], 1, b[2]], [a[0], 1, a[2]], { color, of, metal: 1 }, middle);
    }
  }
}

/** One cartridge, lying along him under its loop: a brass case with a hot tip. */
function round(kit: MeshKit, a: number, z: number, of: number, back: number): void {
  const [cx, cy] = slice(a, 1.1);
  const s = Math.sin(a), c = Math.cos(a), sides = 6;
  const ring = (r: number, along: number): P[] => Array.from({ length: sides }, (_, k) => {
    const t = (k / sides) * Math.PI * 2, u = Math.cos(t) * r, v = Math.sin(t) * r;
    return [cx + c * u + s * v, cy - s * u + c * v, z + along] as const;
  });
  const wide = 0.075;
  kit.skin([ring(wide * 1.12, -2.75), ring(wide * 1.12, -2.45)], { color: RIM, of, metal: 1 }, back);
  kit.cap(ring(wide * 1.12, -2.75).reverse(), { color: RIM, of, metal: 1 }, back);
  kit.skin([ring(wide, -2.45), ring(wide, 1.7)], { color: BRASS, of, metal: 1 }, back);
  kit.skin([ring(wide * 0.8, 1.7), ring(wide * 0.62, 2.7), ring(0.004, 3.5)], { color: EMBER, glow: 0.85, of, metal: 1 }, back);
  // The loop that holds it.
  kit.skin([ring(wide * 1.22, -0.55), ring(wide * 1.22, 0.55)], { color: EDGE, of }, back);
}

export function bodyGeometry(): BufferGeometry {
  const kit = new MeshKit(BODY);
  hide(kit);
  BELTS.forEach((back, i) => belt(kit, back, i + 1));
  return kit.build();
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
