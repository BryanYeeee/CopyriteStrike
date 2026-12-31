// The saved Basilisk's head and tail blade. The head faces +Z and is one unit across from its middle to
// its cheek; the blade points along +Z and is one unit long.
import { BufferGeometry, Color, Float32BufferAttribute, MeshStandardMaterial } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { type Ring, Sculpt } from '../gnasher/giant/Sculpt';
import { VENOM } from './bodyMesh';

const HIDE = 0x18332b, BROW = 0x0e1a18, HORN = 0x17181b, TIP = 0x6b5637, TOOTH = 0xe9dcb4, ROOT = 0xa5854e;
const GUM = 0x7c1420, MAW = 0x3a0710, TONGUE = 0xc71c34, EYE = 0xff2a04, IRON = 0x3a3944;
/** The jaw's hinge. */
export const HINGE = [0, -0.16, -0.8] as const;
const spare = new MeshStandardMaterial();

function part(glow: number, metal: number, draw: (s: Sculpt) => void): BufferGeometry {
  const sculpt = new Sculpt();
  draw(sculpt);
  const { geometry } = sculpt.mesh('', [0, 0, 0], spare);
  const count = geometry.attributes.position!.count;
  const data = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) data.set([glow, 0, metal], i * 3);
  geometry.setAttribute('part', new Float32BufferAttribute(data, 3));
  return geometry;
}

const flip = (rings: Ring[], side: number): Ring[] => rings.map(([x, y, z, ...w]) => [x * side, y, z, ...w] as Ring);
function both(s: Sculpt, hex: number, rings: Ring[], sides = 6): void {
  for (const side of [-1, 1]) s.sweep(hex, flip(rings, side), sides);
}
/** A curved tooth from its root to its point. */
const tooth = (x: number, y: number, z: number, length: number, thick: number, lean: number): Ring[] => [
  [x, y, z, thick], [x, y - length * 0.45, z + lean * 0.35, thick * 0.78],
  [x, y - length * 0.8, z + lean * 0.1, thick * 0.4], [x, y - length, z - lean * 0.5, 0.004],
];

export function headGeometry(): BufferGeometry {
  return mergeGeometries([
    part(0, 0, (s) => {
      s.sweep(HIDE, [
        [0, 0.02, -1.7, 0.45, 0.42], [0, 0.14, -1.15, 0.8, 0.52], [0, 0.18, -0.55, 1, 0.56], [0, 0.17, 0.05, 0.93, 0.52],
        [0, 0.14, 0.65, 0.68, 0.42], [0, 0.1, 1.25, 0.5, 0.31], [0, 0.07, 1.75, 0.38, 0.23], [0, 0.03, 2.02, 0.2, 0.13],
      ], 12);
      // A ridge down the snout, and brows that come down hard over the eyes.
      s.sweep(BROW, [[0, 0.68, -1, 0.2, 0.1], [0, 0.66, -0.1, 0.17, 0.12], [0, 0.47, 0.9, 0.11, 0.09], [0, 0.3, 1.75, 0.05, 0.05]]);
      both(s, BROW, [[0.86, 0.72, -0.55, 0.1, 0.1], [0.8, 0.68, -0.05, 0.22, 0.14], [0.62, 0.49, 0.5, 0.2, 0.12], [0.34, 0.31, 1.05, 0.08, 0.06]], 7);
      both(s, HIDE, [[0.72, -0.1, -1, 0.34, 0.3], [0.93, -0.06, -0.6, 0.3, 0.3], [0.8, -0.02, 0.1, 0.18, 0.2], [0.5, 0, 0.9, 0.08, 0.1]], 7);
      both(s, 0x050506, [[0.17, 0.24, 1.72, 0.07, 0.04], [0.22, 0.17, 1.9, 0.05, 0.03]], 5);
    }),
    part(0, 1, (s) => {
      // A king's crown of horns.
      both(s, HORN, [[0.5, 0.56, -0.75, 0.25], [0.82, 1, -1.35, 0.2], [1.12, 1.42, -2.1, 0.13], [1.18, 1.95, -2.85, 0.006]], 6);
      both(s, HORN, [[0.92, 0.24, -0.8, 0.2], [1.3, 0.34, -1.35, 0.14], [1.62, 0.3, -2.1, 0.006]], 5);
      both(s, HORN, [[0.88, -0.14, -0.85, 0.16], [1.16, -0.32, -1.35, 0.11], [1.32, -0.5, -1.95, 0.005]], 5);
      both(s, HORN, [[0.8, 0.76, -0.35, 0.1], [0.98, 1.0, -0.62, 0.07], [1.08, 1.28, -1.02, 0.004]], 5);
      for (const [z, up] of [[-1.2, 0.95], [-0.72, 0.74], [-0.26, 0.52]] as const) {
        s.sweep(HORN, [[0, 0.6, z, 0.12], [0, 0.6 + up * 0.55, z - 0.22, 0.085], [0, 0.6 + up, z - 0.62, 0.004]], 4);
      }
    }),
    part(0, 0, (s) => {
      s.sweep(MAW, [[0, -0.1, -0.9, 0.66, 0.2], [0, -0.13, 0.1, 0.72, 0.2], [0, -0.08, 1, 0.45, 0.16], [0, -0.04, 1.85, 0.22, 0.1]], 8);
      both(s, GUM, [[0.42, -0.15, 1.05, 0.14, 0.12], [0.36, -0.16, 1.42, 0.19, 0.16], [0.24, -0.1, 1.8, 0.1, 0.09]], 6);
    }),
    part(0, 0.5, (s) => {
      // The fangs hang past its chin even with its mouth shut.
      both(s, TOOTH, [[0.36, -0.14, 1.42, 0.15], [0.38, -0.62, 1.53, 0.125], [0.37, -1.12, 1.46, 0.08], [0.35, -1.62, 1.18, 0.004]], 8);
      both(s, TOOTH, tooth(0.19, -0.1, 1.82, 0.42, 0.06, 0.1), 5);
      for (const [x, z, long] of [[0.5, 1.05, 0.5], [0.6, 0.76, 0.36], [0.68, 0.48, 0.42], [0.75, 0.2, 0.3], [0.8, -0.08, 0.34]] as const) {
        both(s, x === 0.5 ? TOOTH : ROOT, tooth(x, -0.12, z, long, 0.068, 0.12), 5);
      }
    }),
    part(1, 0, (s) => both(s, EYE, [[0.75, 0.33, 0.12, 0.02, 0.02], [0.735, 0.36, 0.36, 0.12, 0.115], [0.6, 0.3, 0.7, 0.02, 0.02]], 8)),
    part(0, 0, (s) => both(s, 0x020202, [[0.835, 0.46, 0.36, 0.016, 0.03], [0.85, 0.36, 0.38, 0.03, 0.03], [0.82, 0.25, 0.4, 0.014, 0.03]], 4)),
  ])!;
}

export function jawGeometry(): BufferGeometry {
  return mergeGeometries([
    part(0, 0, (s) => {
      s.sweep(HIDE, [
        [0, -0.24, -1.05, 0.55, 0.2], [0, -0.32, -0.5, 0.8, 0.22], [0, -0.34, 0.15, 0.74, 0.2], [0, -0.3, 0.85, 0.5, 0.17],
        [0, -0.25, 1.45, 0.32, 0.13], [0, -0.21, 1.78, 0.16, 0.08],
      ], 10);
      s.sweep(MAW, [[0, -0.2, -0.7, 0.56, 0.12], [0, -0.21, 0.2, 0.58, 0.12], [0, -0.2, 1, 0.36, 0.1], [0, -0.17, 1.6, 0.16, 0.07]], 8);
    }),
    part(0, 1, (s) => {
      for (const [z, down] of [[1.4, 0.3], [0.9, 0.42], [0.35, 0.5]] as const) {
        s.sweep(HORN, [[0, -0.4, z, 0.09], [0, -0.4 - down, z - 0.3, 0.004]], 4);
      }
    }),
    part(0, 0.5, (s) => {
      both(s, TOOTH, [[0.2, -0.2, 1.52, 0.085], [0.23, 0.16, 1.62, 0.062], [0.25, 0.52, 1.6, 0.003]], 6);
      for (const [x, z, up] of [[0.36, 1.12, 0.34], [0.46, 0.8, 0.28], [0.55, 0.48, 0.32], [0.62, 0.16, 0.25]] as const) {
        both(s, ROOT, [[x, -0.2, z, 0.055], [x + 0.02, -0.2 + up, z + 0.04, 0.003]], 5);
      }
    }),
  ])!.translate(-HINGE[0], -HINGE[1], -HINGE[2]);
}

/** Its root is at the origin, so it can flick in and out. */
export function tongueGeometry(): BufferGeometry {
  return part(0.12, 0.4, (s) => {
    s.sweep(TONGUE, [[0, 0, 0, 0.13, 0.05], [0, 0.04, 0.9, 0.11, 0.04], [0, 0, 1.6, 0.07, 0.03]], 6);
    both(s, TONGUE, [[0.02, 0, 1.55, 0.05, 0.03], [0.16, 0.05, 2, 0.03, 0.02], [0.32, 0, 2.45, 0.002, 0.002]], 5);
  });
}

/** Flat and double-edged, hooked like a scythe on both sides, with a hot line down each edge. */
export function bladeGeometry(): BufferGeometry {
  // Along it, how wide it is there, and how thick at the ridge.
  const outline = [
    [-0.06, 0.03, 0.035], [0.04, 0.075, 0.04], [0.13, 0.3, 0.036], [0.2, 0.17, 0.034], [0.42, 0.19, 0.028],
    [0.55, 0.3, 0.024], [0.62, 0.17, 0.02], [0.82, 0.12, 0.012], [1, 0.001, 0.001],
  ] as const;
  const blade = (inset: number, thick: number, hex: number, glow: number): BufferGeometry => {
    const points: number[] = [], colors: number[] = [], parts: number[] = [];
    const color = new Color(hex);
    const add = (...corners: [number, number, number][]): void => {
      for (const c of corners) {
        points.push(...c);
        colors.push(color.r, color.g, color.b);
        parts.push(glow, 0, 1);
      }
    };
    for (let i = 1; i < outline.length; i++) {
      const [z0, w0, t0] = outline[i - 1]!, [z1, w1, t1] = outline[i]!;
      for (const x of [-1, 1]) for (const y of [-1, 1]) {
        const a: [number, number, number] = [0, y * t0 * thick, z0], b: [number, number, number] = [0, y * t1 * thick, z1];
        const c: [number, number, number] = [x * w0 * inset, 0, z0], d: [number, number, number] = [x * w1 * inset, 0, z1];
        if (x * y > 0) add(a, b, c, c, b, d);
        else add(a, c, b, c, d, b);
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    geometry.setAttribute('part', new Float32BufferAttribute(parts, 3));
    geometry.computeVertexNormals();
    return geometry;
  };
  return mergeGeometries([blade(0.86, 1, IRON, 0), blade(1, 0.45, VENOM, 0.9), blade(0.16, 1.25, TIP, 0)])!;
}
