// What Rattlesnake Jake wears: the hat, in head units with its brim at the origin; the tail gun, in metres
// along +Z from the end of his tail, and what grows on it in his rage; and what it fires.
import { type BufferGeometry, Color } from 'three';
import { GUN, GUN_RADIUS } from './anatomy';
import { circle, MeshKit, type P, type Stuff } from './MeshKit';

const felt: Stuff = { color: new Color(0x1f1a19) }, worn: Stuff = { color: new Color(0x342b27) };
const band: Stuff = { color: new Color(0x5a3c24) }, lace: Stuff = { color: new Color(0xa98a5c) };
const steel: Stuff = { color: new Color(0x5a5b60), metal: 1 }, bright: Stuff = { color: new Color(0x9a9a98), metal: 1 };
const black: Stuff = { color: new Color(0x17171a), metal: 1 }, rust: Stuff = { color: new Color(0x4d3a2c), metal: 0.6 };
const hot: Stuff = { color: new Color(0xff5a10), glow: 1 }, venom: Stuff = { color: new Color(0x8dff1e), glow: 1 };

/** Flat, black and wide-brimmed, a little battered, with a laced band. */
export function hatGeometry(): BufferGeometry {
  const kit = new MeshKit(), sides = 44;
  // Rings lie flat, counter-clockwise seen from above.
  const ring = (radius: number, y: number, curl = 0): P[] => Array.from({ length: sides }, (_, k) => {
    const a = (k / sides) * Math.PI * 2, x = Math.cos(a), z = -Math.sin(a);
    const ragged = curl ? 1 + 0.022 * Math.sin(k * 5.3) + (k % 11 === 4 ? -0.035 : 0) : 1;
    // The sides turn up, the front dips.
    return [x * radius * ragged, y + curl * (x * x * 0.2 - Math.max(0, z) * 0.13), z * radius * 1.06 * ragged] as const;
  });
  const top = [ring(1.92, 0.02, 1), ring(1.4, 0.03, 0.42), ring(0.86, 0.045)];
  const under = [ring(0.7, -0.05), ring(1.4, -0.035, 0.42), ring(1.92, -0.03, 1)];
  kit.skin(top, felt);
  kit.skin(under, worn);
  kit.skin([under[2]!, top[0]!], worn);
  const crown = [ring(0.88, 0.02), ring(0.84, 0.4), ring(0.85, 0.72), ring(0.8, 0.8), ring(0.66, 0.79), ring(0.55, 0.7)];
  kit.skin(crown, felt);
  kit.cap(crown[5]!, worn);
  kit.skin([ring(0.905, 0.04), ring(0.9, 0.24)], band);
  kit.skin([ring(0.9, 0.24), ring(0.85, 0.25)], band);
  for (let k = 0; k < 26; k++) {
    // Rawhide laced over the band, crossing back and forth.
    const a = (k / 26) * Math.PI * 2, b = a + 0.19;
    const p = (t: number, y: number, out = 0.925): P => [Math.cos(t) * out, y, -Math.sin(t) * out * 1.06];
    const [low, high] = k % 2 ? [0.06, 0.22] : [0.22, 0.06];
    kit.quad(p(a, low - 0.022), p(b, high - 0.022), p(b, high + 0.022), p(a, low + 0.022), lace);
  }
  return kit.build();
}

/** The gun's sections: where each starts, how long and how thick it is, thinning toward the muzzle. */
const SECTIONS = Array.from({ length: 6 }, (_, i) => ({ z: -1 + i * 3.05, long: 3.05, r: GUN_RADIUS * (1.06 - i * 0.085) }));
const COLLAR = SECTIONS.at(-1)!.z + 3.05;

/** The rattle: stacked iron sleeves, each seated in the one below. */
export function gunGeometry(): BufferGeometry {
  const kit = new MeshKit(), sides = 18;
  for (const [i, { z, long, r }] of SECTIONS.entries()) {
    const turn = i * 0.17;
    kit.skin([circle(r * 0.86, z - 0.1, sides, turn), circle(r * 1.05, z + 0.1, sides, turn)], black);
    kit.skin([circle(r * 1.05, z + 0.1, sides, turn), circle(r * 1.05, z + 0.62, sides, turn)], bright);
    kit.skin([circle(r * 1.05, z + 0.62, sides, turn), circle(r * 0.95, z + 0.75, sides, turn)], black);
    kit.skin([circle(r * 0.95, z + 0.75, sides, turn), circle(r * 0.9, z + long, sides, turn)], i % 2 ? steel : rust);
    kit.cap(circle(r * 0.9, z + long, sides, turn), black);
    for (let k = 0; k < 9; k++) {
      // Plates bolted round it, with a slot of heat between.
      const a = turn + (k / 9) * Math.PI * 2, out = r * 0.99;
      const p = (t: number, d: number, at: number): P => [Math.cos(t) * d, Math.sin(t) * d, at];
      kit.quad(p(a - 0.2, out, z + 1.05), p(a + 0.2, out, z + 1.05), p(a + 0.2, out * 0.97, z + long - 0.25), p(a - 0.2, out * 0.97, z + long - 0.25), steel);
      if (i > 0) kit.quad(p(a + 0.31, r * 0.962, z + 1.2), p(a + 0.39, r * 0.962, z + 1.2), p(a + 0.39, r * 0.945, z + long - 0.5), p(a + 0.31, r * 0.945, z + long - 0.5), hot);
      kit.cap(circle(0.13, z + 0.36, 6, 0).map(([x, y]) => [Math.cos(a) * r * 1.07 - Math.sin(a) * x, Math.sin(a) * r * 1.07 + Math.cos(a) * x, z + 0.36 + y] as const), black);
    }
  }
  return kit.build();
}

/** The cluster of barrels, which spins. */
export function barrelGeometry(): BufferGeometry {
  const kit = new MeshKit(), count = 6, ring = 1.02, r = 0.5, end = GUN;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2, x = Math.cos(a) * ring, y = Math.sin(a) * ring;
    const at = (radius: number, z: number): P[] => circle(radius, z, 10, 0, x, y);
    kit.skin([at(r, COLLAR - 0.4), at(r, end - 0.8), at(r * 1.14, end - 0.7), at(r * 1.14, end), at(r * 0.7, end)], steel);
    kit.skin([at(r * 0.7, end), at(r * 0.66, end - 0.9)], black);
    kit.cap(at(r * 0.66, end - 0.9), hot);
  }
  for (const z of [COLLAR + 1.4, end - 1.9]) {
    kit.cap(circle(1.72, z, 18).reverse(), black);
    kit.skin([circle(1.72, z, 18), circle(1.72, z + 0.55, 18)], bright);
    kit.cap(circle(1.72, z + 0.55, 18), black);
  }
  kit.skin([circle(0.42, COLLAR - 0.4, 8), circle(0.42, end - 1, 8)], black);
  return kit.build();
}

/** One shell, a unit in radius, nose along +Z. */
export function shellGeometry(): BufferGeometry {
  const kit = new MeshKit(), sides = 14, brass: Stuff = { color: new Color(0xc98f35), metal: 1 };
  kit.cap(circle(0.8, -1.5, sides).reverse(), hot);
  kit.skin([circle(0.8, -1.5, sides), circle(1, -1.3, sides), circle(1, 0.2, sides)], brass);
  kit.skin([circle(1.05, 0.2, sides), circle(1.05, 0.45, sides)], black);
  kit.skin([circle(0.96, 0.45, sides), circle(0.78, 1.25, sides), circle(0.4, 1.95, sides), circle(0.04, 2.25, sides)], { color: new Color(0xff5a10), glow: 0.8, metal: 1 });
  return kit.build();
}

/** What breaks out of the gun when he is enraged: launch tubes round its middle and fangs round its mouth. */
export function launcherGeometry(): BufferGeometry {
  const kit = new MeshKit(), count = 5;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + 0.3, out: P = [Math.cos(a), Math.sin(a), 0];
    const at = (radius: number, z: number, off: number): P[] => circle(radius, z, 12, a, out[0] * off, out[1] * off);
    // Each tube leans out from the gun and is full of venom.
    kit.skin([at(0.7, 3, 2.9), at(1.25, 4.2, 3.5), at(1.25, 13.4, 3.7), at(1.5, 13.6, 3.7), at(1.5, 15, 3.75), at(1.05, 15, 3.75)], black);
    kit.skin([at(1.05, 15, 3.75), at(0.95, 13.8, 3.75)], black);
    kit.cap(at(0.95, 13.8, 3.75), venom);
    for (const z of [5.4, 8.2, 11]) kit.skin([at(1.3, z, 3.6), at(1.36, z + 0.15, 3.6), at(1.36, z + 0.75, 3.6), at(1.3, z + 0.9, 3.6)], venom);
    // A spine between each pair of tubes, and a fang curling in over the barrels.
    const b = a + Math.PI / count, side: P = [-Math.sin(b), Math.cos(b), 0];
    const p = (d: number, z: number, w: number): P => [Math.cos(b) * d + side[0] * w, Math.sin(b) * d + side[1] * w, z];
    blade(kit, [p(2.3, 1, -0.4), p(2.3, 1, 0.4), p(5.2, 7.5, 0), p(2.1, 9, 0)], steel);
    blade(kit, [p(1.9, GUN - 6.5, -0.5), p(1.9, GUN - 6.5, 0.5), p(3.9, GUN - 2.2, 0), p(1.7, GUN - 3, 0)], bright);
    blade(kit, [p(3.0, GUN - 3.6, -0.3), p(3.0, GUN - 3.6, 0.3), p(2.1, GUN + 3.4, 0), p(2.6, GUN - 1.6, 0)], bright);
  }
  kit.skin([circle(1.9, GUN - 1.2, 20), circle(2.1, GUN - 1, 20), circle(2.1, GUN - 0.4, 20), circle(1.9, GUN - 0.2, 20)], venom);
  return kit.build();
}

/** A tetrahedron, drawn from both sides. */
function blade(kit: MeshKit, [a, b, c, d]: [P, P, P, P], stuff: Stuff): void {
  kit.triangle(a, b, c, stuff);
  kit.triangle(b, d, c, stuff);
  kit.triangle(d, a, c, stuff);
}

/** A homing rocket, a unit in radius, nose along +Z: a viper's head on a finned iron body. */
export function rocketGeometry(): BufferGeometry {
  const kit = new MeshKit(), sides = 12, bone: Stuff = { color: new Color(0xf2e6c4) };
  const oval = (r: number, z: number, flat: number): P[] => circle(r, z, sides).map(([x, y]) => [x, y * flat, z] as const);
  kit.cap(circle(0.62, -2.3, sides).reverse(), venom);
  kit.skin([circle(0.62, -2.3, sides), circle(0.74, -1.9, sides), circle(0.52, -1.5, sides), circle(0.56, 0.1, sides)], black);
  for (const z of [-1.1, -0.5]) kit.skin([circle(0.58, z, sides), circle(0.64, z + 0.05, sides), circle(0.64, z + 0.25, sides), circle(0.58, z + 0.3, sides)], venom);
  // The head: wide at the jaw, blunt at the snout.
  kit.skin([oval(0.56, 0.1, 1), oval(0.98, 0.5, 0.72), oval(1, 0.9, 0.7), oval(0.78, 1.6, 0.66), oval(0.5, 2.05, 0.6), oval(0.06, 2.2, 0.6)], { color: new Color(0x26201a), metal: 0.5 });
  for (const s of [-1, 1]) {
    kit.cap(circle(0.19, 0, 8).map(([x, y]) => [s * (0.74 + y * 0.3), 0.42 - y * 0.22, 1.3 + x * s] as const), venom);
    kit.cap(circle(0.19, 0, 8).map(([x, y]) => [s * (0.76 + y * 0.3), 0.42 - y * 0.22, 1.3 - x * s] as const), venom);
    blade(kit, [[s * 0.3, -0.3, 1.9], [s * 0.52, -0.3, 1.8], [s * 0.4, -1.25, 1.55], [s * 0.4, -0.3, 1.55]], bone);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4, c = Math.cos(a), d = Math.sin(a);
    const p = (r: number, z: number, w = 0): P => [c * r - d * w, d * r + c * w, z];
    blade(kit, [p(0.5, -0.9, 0.07), p(0.5, -0.9, -0.07), p(1.5, -2.6), p(0.5, -2.2)], steel);
  }
  return kit.build();
}
