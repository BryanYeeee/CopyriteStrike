// What Rattlesnake Jake wears: the hat, in head units with its brim at the origin; the tail gun, in metres
// along +Z from the end of his tail; and the shells it fires. What his rage bolts on is in `launcherMesh`.
import { type BufferGeometry, Color } from 'three';
import { GUN, GUN_RADIUS } from './anatomy';
import { circle, MeshKit, type P, type Stuff } from './MeshKit';

const felt: Stuff = { color: new Color(0x1f1a19) }, worn: Stuff = { color: new Color(0x342b27) };
const band: Stuff = { color: new Color(0x2e2019) }, wire: Stuff = { color: new Color(0x8a8580), metal: 1 };
const steel: Stuff = { color: new Color(0x5a5b60), metal: 1 }, bright: Stuff = { color: new Color(0x9a9a98), metal: 1 };
const black: Stuff = { color: new Color(0x17171a), metal: 1 }, rust: Stuff = { color: new Color(0x4d3a2c), metal: 0.6 };
const hot: Stuff = { color: new Color(0xff5a10), glow: 1 };

/** How much wider than it is long his hat is. */
const BROAD = 1.28;

/** Flat, black and wide-brimmed, a little battered, with barbed wire for a band. */
export function hatGeometry(): BufferGeometry {
  const kit = new MeshKit(), sides = 44;
  // Rings lie flat, counter-clockwise seen from above.
  const ring = (radius: number, y: number, curl = 0): P[] => Array.from({ length: sides }, (_, k) => {
    const a = (k / sides) * Math.PI * 2, x = Math.cos(a), z = -Math.sin(a);
    const ragged = curl ? 1 + 0.022 * Math.sin(k * 5.3) + (k % 11 === 4 ? -0.035 : 0) : 1;
    // The sides turn up a touch, the front dips.
    return [x * radius * ragged * BROAD, y + curl * (x * x * 0.07 - Math.max(0, z) * 0.05), z * radius * 1.06 * ragged] as const;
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
  // Two strands of wire twisted round the band, with a barb at every other crossing.
  const p = (a: number, y: number, out: number): P => [Math.cos(a) * out * BROAD, y, -Math.sin(a) * out * 1.06];
  const turns = 30, steps = turns * 4, wave = (k: number, side: number): number => 0.13 + side * 0.035 * Math.sin((k / 4) * Math.PI);
  for (let k = 0; k < steps; k++) {
    const a = (k / steps) * Math.PI * 2, b = ((k + 1) / steps) * Math.PI * 2;
    for (const side of [-1, 1]) {
      const y = wave(k, side), to = wave(k + 1, side);
      kit.quad(p(a, y - 0.016, 0.935), p(b, to - 0.016, 0.935), p(b, to, 0.96), p(a, y, 0.96), wire);
      kit.quad(p(a, y, 0.96), p(b, to, 0.96), p(b, to + 0.016, 0.935), p(a, y + 0.016, 0.935), wire);
    }
    if (k % 8) continue;
    for (const [lean, high] of [[0.035, 0.11], [-0.035, 0.11], [0.03, -0.1], [-0.03, -0.1]] as const) {
      kit.quad(p(a - 0.012, 0.13, 0.95), p(a + 0.012, 0.13, 0.95), p(a + lean, 0.13 + high, 1.02), p(a + lean, 0.13 + high, 1.02), wire);
    }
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
