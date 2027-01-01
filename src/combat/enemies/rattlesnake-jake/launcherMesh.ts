// What is bolted onto the tail gun in Rattlesnake Jake's rage, and the rockets it fires: brass, copper
// and dark iron, driven by steam. In metres along +Z from the end of his tail.
import { type BufferGeometry, Color } from 'three';
import { GUN } from './anatomy';
import { circle, MeshKit, type P, type Stuff } from './MeshKit';

const brass: Stuff = { color: new Color(0x9a6a28), metal: 1 }, copper: Stuff = { color: new Color(0x8a4322), metal: 1 };
const iron: Stuff = { color: new Color(0x2b2a2c), metal: 1 }, bright: Stuff = { color: new Color(0xb5b2a8), metal: 1 };
const dial: Stuff = { color: new Color(0xe9dcb8) }, hand: Stuff = { color: new Color(0x8a1208) };
/** The same burn as his eyes. */
const fire: Stuff = { color: new Color(0xff4a08), glow: 1 };

/** How many mortar tubes stand round the gun; the pistons stand between them. */
const TUBES = 4;
/** Where the steam comes out. */
export const STACKS: readonly P[] = [0, 1, 2, 3].map((i) => {
  const a = between(i);
  return [Math.cos(a) * 6.1, Math.sin(a) * 6.1, 1.2] as const;
});
/** The two cogs: where each sits, how big it is, how many teeth it has. */
export const COGS = [{ z: 6.9, r: 4.5, teeth: 22 }, { z: 16.1, r: 2.9, teeth: 14 }] as const;

function between(i: number): number { return ((i + 0.5) / TUBES) * Math.PI * 2; }

/** A point `out` from the gun's middle at angle `a`, `side` m round from there. */
function around(a: number, out: number, z: number, side = 0): P {
  return [Math.cos(a) * out - Math.sin(a) * side, Math.sin(a) * out + Math.cos(a) * side, z];
}

/** A pipe through points in the plane that runs out from the gun at angle `a`. */
function pipe(kit: MeshKit, a: number, path: readonly (readonly [out: number, z: number, r: number])[], stuff: Stuff, sides = 8): void {
  kit.skin(path.map(([out, z, r], i) => {
    const p = path[Math.max(0, i - 1)]!, q = path[Math.min(path.length - 1, i + 1)]!;
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, o = (q[0] - p[0]) / long, f = (q[1] - p[1]) / long;
    return circle(r, 0, sides).map(([x, y]) => around(a, out - y * f, z + y * o, -x));
  }), stuff);
}

/** A band of rivets round the gun. */
function rivets(kit: MeshKit, r: number, z: number, count: number, stuff: Stuff, size = 0.15): void {
  for (let k = 0; k < count; k++) {
    const a = (k / count) * Math.PI * 2;
    const base = [0, 1, 2, 3].map((i) => around(a, r, z + Math.sin(i * Math.PI / 2) * size, Math.cos(i * Math.PI / 2) * size));
    for (let i = 0; i < 4; i++) kit.triangle(base[i]!, base[(i + 1) % 4]!, around(a, r + size, z), stuff);
  }
}

/** A strap round the gun, `long` m wide. */
function strap(kit: MeshKit, r: number, z: number, long: number, stuff: Stuff): void {
  kit.skin([circle(r - 0.15, z, 24), circle(r, z + 0.06, 24), circle(r, z + long - 0.06, 24), circle(r - 0.15, z + long, 24)], stuff);
}

/** A toothed wheel round the gun, hollow. */
function cog(kit: MeshKit, r: number, hole: number, z: number, thick: number, teeth: number, stuff: Stuff): void {
  const count = teeth * 4;
  const rim = (at: number): P[] => Array.from({ length: count }, (_, k) => {
    const a = (k / count) * Math.PI * 2, d = k % 4 < 2 ? r : r * 0.88;
    return [Math.cos(a) * d, Math.sin(a) * d, at] as const;
  });
  const inner = (at: number): P[] => circle(hole, at, count);
  kit.skin([inner(z), rim(z), rim(z + thick), inner(z + thick), inner(z)], stuff);
}

/** Boiler, firebox, pipes, gauges, mortar tubes and the bell round the muzzle. */
export function launcherGeometry(): BufferGeometry {
  const kit = new MeshKit();
  // The boiler: a riveted copper drum with the fire showing through its grates.
  kit.skin([circle(2.5, 0.4, 24), circle(3.3, 1, 24), circle(3.65, 2.2, 24), circle(3.65, 5, 24), circle(3.3, 6.2, 24), circle(2.3, 6.7, 24)], copper);
  for (const z of [1.1, 3.25, 5.3]) {
    strap(kit, z === 3.25 ? 3.8 : 3.72, z, 0.75, brass);
    rivets(kit, z === 3.25 ? 3.8 : 3.72, z + 0.37, 20, iron);
  }
  for (let i = 0; i < TUBES; i++) {
    const a = (i / TUBES) * Math.PI * 2, b = between(i);
    for (const side of [-0.66, -0.22, 0.22, 0.66]) {
      for (const [z, long] of [[2.0, 1.1], [4.15, 1]] as const) {
        kit.quad(around(a, 3.69, z, side - 0.13), around(a, 3.69, z, side + 0.13), around(a, 3.69, z + long, side + 0.13), around(a, 3.69, z + long, side - 0.13), fire);
      }
    }
    // A mortar tube: an iron breech, a brass barrel strapped with iron, flaring at the mouth.
    const at = (r: number, z: number): P[] => circle(r, z, 14, a, Math.cos(a) * 3.55, Math.sin(a) * 3.55);
    kit.cap(at(0.8, 7.9).reverse(), iron);
    kit.skin([at(0.8, 7.9), at(1.18, 8.3), at(1.18, 9.5), at(0.95, 9.7)], iron);
    kit.skin([at(0.95, 9.7), at(0.9, 13.6), at(1.02, 14.8), at(1.28, 15.6), at(1.34, 15.9), at(1.12, 15.9), at(0.8, 14.6)], brass);
    kit.cap(at(0.8, 14.6), fire);
    for (const z of [10.6, 12.6]) kit.skin([at(0.95, z), at(1.06, z + 0.05), at(1.06, z + 0.5), at(0.95, z + 0.55)], copper);
    // A pipe feeds it from the boiler.
    pipe(kit, a, [[3.3, 5.8, 0.3], [4.6, 5.8, 0.3], [5.15, 6.1, 0.3], [5.35, 6.8, 0.3], [5.35, 8.2, 0.3], [5.1, 8.8, 0.3], [4.4, 9, 0.3]], copper);
    pipe(kit, a, [[5.35, 7, 0.44], [5.35, 7.5, 0.44]], brass);
    // Between the tubes: a piston's cylinder, a chimney, and a gauge on the boiler.
    const barrel = (r: number, z: number): P[] => circle(r, z, 12, 0, Math.cos(b) * 3.15, Math.sin(b) * 3.15);
    kit.skin([barrel(0.3, 7.9), barrel(0.62, 8), barrel(0.62, 10.6), barrel(0.72, 10.65), barrel(0.72, 11), barrel(0.26, 11.05)], i % 2 ? copper : brass);
    pipe(kit, b, [[3.4, 4.4, 0.36], [4.3, 4.3, 0.36], [4.9, 3.8, 0.36], [5.3, 3, 0.36], [5.9, 1.8, 0.38]], copper);
    pipe(kit, b, [[5.8, 2, 0.5], [6.1, 1.4, 0.5], [6.3, 0.95, 0.78], [6.35, 0.8, 0.78], [6.1, 1.4, 0.4]], iron);
    pipe(kit, b, [[5.0, 3.6, 0.48], [5.2, 3.2, 0.48]], brass);
    gauge(kit, b, 1.9, 0.62, 0.4 + i * 0.9);
  }
  // A brass bell round the barrels, and the iron collar that holds it on.
  kit.skin([circle(1.95, GUN - 4.4, 24), circle(2.15, GUN - 4.2, 24), circle(2.15, GUN - 3.6, 24), circle(1.95, GUN - 3.4, 24)], iron);
  rivets(kit, 2.13, GUN - 3.9, 14, brass, 0.13);
  kit.skin([circle(1.95, GUN - 3.4, 24), circle(2, GUN - 1.6, 24), circle(2.2, GUN - 0.5, 24), circle(2.55, GUN + 0.2, 24), circle(2.62, GUN + 0.5, 24), circle(2.35, GUN + 0.5, 24), circle(1.95, GUN - 0.6, 24)], brass);
  rivets(kit, 2.08, GUN - 1.1, 16, iron, 0.14);
  return kit.build();
}

/** A pressure gauge standing off the boiler, its hand at `turn`. */
function gauge(kit: MeshKit, a: number, z: number, r: number, turn: number): void {
  const ring = (radius: number, out: number): P[] => circle(radius, 0, 14).map(([x, y]) => around(a, out, z + y, x));
  kit.skin([ring(r, 3.4), ring(r, 4), ring(r * 0.84, 4.06), ring(r * 0.8, 3.95)], brass);
  kit.cap(ring(r * 0.82, 3.96), dial);
  const tip = (t: number, d: number): P => around(a, 4, z + Math.sin(t) * d, Math.cos(t) * d);
  kit.triangle(tip(turn - 1.57, r * 0.1), tip(turn, r * 0.72), tip(turn + 1.57, r * 0.1), hand);
  kit.triangle(tip(turn + 1.57, r * 0.1), tip(turn, r * 0.72), tip(turn - 1.57, r * 0.1), hand);
}

/** One of `COGS`, about the gun's axis. */
export function cogGeometry(i: number): BufferGeometry {
  const kit = new MeshKit(), { z, r, teeth } = COGS[i]!;
  cog(kit, r, r * 0.66, z, 0.7, teeth, i ? bright : brass);
  cog(kit, r * 0.8, r * 0.6, z - 0.14, 0.98, teeth, iron);
  return kit.build();
}

/** Two rods across from each other, which pump in and out of their cylinders. */
export function rodGeometry(): BufferGeometry {
  const kit = new MeshKit();
  for (const i of [0, 2]) {
    const a = between(i), at = (r: number, z: number): P[] => circle(r, z, 10, 0, Math.cos(a) * 3.15, Math.sin(a) * 3.15);
    kit.skin([at(0.24, 9.5), at(0.24, 13)], bright);
    kit.skin([at(0.24, 12.7), at(0.5, 12.75), at(0.5, 13.3), at(0.2, 13.4)], iron);
    kit.cap(at(0.2, 13.4), iron);
  }
  return kit.build();
}

/** A tetrahedron. */
function blade(kit: MeshKit, [a, b, c, d]: [P, P, P, P], stuff: Stuff): void {
  kit.triangle(a, b, c, stuff);
  kit.triangle(b, d, c, stuff);
  kit.triangle(d, a, c, stuff);
}

/** A homing rocket, a unit in radius, nose along +Z: a copper viper's head on a riveted brass boiler. */
export function rocketGeometry(): BufferGeometry {
  const kit = new MeshKit(), sides = 12, bone: Stuff = { color: new Color(0xf2e6c4) };
  const oval = (r: number, z: number, flat: number): P[] => circle(r, z, sides).map(([x, y]) => [x, y * flat, z] as const);
  kit.cap(circle(0.6, -2.35, sides).reverse(), fire);
  kit.skin([circle(0.8, -2.5, sides), circle(0.5, -1.8, sides)], iron);
  kit.skin([circle(0.5, -1.8, sides), circle(0.7, -1.5, sides), circle(0.72, -0.1, sides), circle(0.56, 0.1, sides)], brass);
  for (const z of [-1.35, -0.45]) {
    kit.skin([circle(0.7, z, sides), circle(0.79, z + 0.04, sides), circle(0.79, z + 0.24, sides), circle(0.7, z + 0.28, sides)], iron);
    rivets(kit, 0.77, z + 0.14, 8, copper, 0.07);
  }
  // The head: wide at the jaw, blunt at the snout.
  kit.skin([oval(0.56, 0.1, 1), oval(0.98, 0.5, 0.78), oval(1, 0.9, 0.78), oval(0.8, 1.6, 0.74), oval(0.56, 2.05, 0.7), oval(0.06, 2.2, 0.7)], copper);
  for (const s of [-1, 1]) {
    for (const way of [-1, 1]) kit.cap(circle(0.2, 0, 8).map(([x, y]) => [s * (0.74 + y * 0.3), 0.46 - y * 0.22, 1.3 + x * way] as const), fire);
    blade(kit, [[s * 0.3, -0.3, 1.9], [s * 0.52, -0.3, 1.8], [s * 0.4, -1.25, 1.55], [s * 0.4, -0.3, 1.55]], bone);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    blade(kit, [around(a, 0.6, -0.9, 0.07), around(a, 0.6, -0.9, -0.07), around(a, 1.5, -2.7), around(a, 0.5, -2.2)], copper);
  }
  return kit.build();
}
