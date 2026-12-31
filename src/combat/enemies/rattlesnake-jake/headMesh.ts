// Rattlesnake Jake's head: a broad, blunt viper's under heavy brows. It faces +Z and is one unit from its
// middle to its cheek.
import { BufferGeometry, Color, Float32BufferAttribute, MeshStandardMaterial } from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { type Ring, Sculpt } from '../gnasher/giant/Sculpt';

const HIDE = 0xa98d62, PALE = 0xd6c194, BROW = 0x6e5638, LIP = 0x3b2a1c, TOOTH = 0xf2e6c4, ROOT = 0xb8965c;
const GUM = 0x8c2028, MAW = 0x420a10, TONGUE = 0x1c1013, SOCKET = 0x0b0605, EYE = 0xff4a08, IRIS = 0xffb01e;
/** The jaw's hinge. */
export const HINGE = [0, -0.18, -0.75] as const;
/** The middle of each eye. */
export const EYES = [[-0.62, 0.56, 1.0], [0.62, 0.56, 1.0]] as const;
const spare = new MeshStandardMaterial();

function tag(geometry: BufferGeometry, glow: number, hide: number, metal: number): BufferGeometry {
  const { count } = geometry.attributes.position!;
  const data = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) data.set([glow, hide, metal], i * 3);
  geometry.setAttribute('part', new Float32BufferAttribute(data, 3));
  return geometry;
}

/** `hide`: 1 for scaly skin, smoothed over. */
function part(glow: number, hide: number, metal: number, draw: (s: Sculpt) => void): BufferGeometry {
  const sculpt = new Sculpt();
  draw(sculpt);
  return tag(hide ? smooth(sculpt.mesh('', [0, 0, 0], spare).geometry) : sculpt.mesh('', [0, 0, 0], spare).geometry, glow, hide, metal);
}

function smooth(geometry: BufferGeometry): BufferGeometry {
  geometry.deleteAttribute('normal');
  geometry.deleteAttribute('color');
  const joined = mergeVertices(geometry, 1e-4);
  joined.computeVertexNormals();
  const flat = joined.toNonIndexed();
  const color = new Color(BROW), data = new Float32Array(flat.attributes.position!.count * 3);
  for (let i = 0; i < data.length; i += 3) data.set([color.r, color.g, color.b], i);
  return flat.setAttribute('color', new Float32BufferAttribute(data, 3));
}

type Slice = readonly [z: number, wide: number, top: number, bottom: number];

/** A squared-off tube down the z axis through these slices, closed at the front. Paler below. */
function loft(slices: readonly Slice[], pale: number): BufferGeometry {
  const sides = 28, points: number[] = [], colors: number[] = [], index: number[] = [];
  const top = new Color(HIDE), under = new Color(PALE), color = new Color();
  const square = (v: number): number => Math.sign(v) * Math.abs(v) ** (2 / 2.7);
  slices.forEach(([z, wide, high, low], i) => {
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const y = (high + low) / 2 + ((high - low) / 2) * square(Math.sin(a));
      points.push(wide * square(Math.cos(a)), y, z);
      color.copy(top).lerp(under, Math.min(1, Math.max(0, (pale - y) / 0.3)));
      colors.push(color.r, color.g, color.b);
      if (!i) continue;
      const p = i * sides + k, q = i * sides + ((k + 1) % sides);
      index.push(p, p - sides, q, q, p - sides, q - sides);
    }
  });
  const last = (slices.length - 1) * sides;
  for (let k = 1; k < sides - 1; k++) index.push(last, last + k, last + k + 1);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return tag(geometry.toNonIndexed(), 0, 1, 0);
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
    loft([
      [-2.1, 0.5, 0.42, -0.5], [-1.6, 0.62, 0.52, -0.42], [-1.1, 0.86, 0.74, -0.3], [-0.6, 1, 0.88, -0.22], [0, 0.99, 0.9, -0.18],
      [0.5, 0.9, 0.7, -0.16], [0.9, 0.76, 0.46, -0.15], [1.35, 0.68, 0.36, -0.14], [1.62, 0.6, 0.29, -0.12], [1.78, 0.46, 0.21, -0.06], [1.84, 0.26, 0.13, 0.0],
    ], 0.02),
    // Brows like a shelf, coming down hard to the middle, and the muscle of the jaw behind them.
    part(0, 1, 0, (s) => {
      both(s, BROW, [[0.9, 0.74, -0.1, 0.14, 0.1], [0.98, 0.86, 0.4, 0.2, 0.1], [0.96, 0.87, 0.8, 0.2, 0.09], [0.68, 0.76, 1.12, 0.17, 0.085], [0.34, 0.56, 1.24, 0.12, 0.09], [0.1, 0.44, 1.32, 0.05, 0.05]], 9);
      both(s, BROW, [[0.82, 0.06, -1.15, 0.2, 0.22], [1.0, 0.06, -0.75, 0.24, 0.3], [0.98, 0.04, -0.2, 0.17, 0.22], [0.86, 0.02, 0.35, 0.07, 0.09]], 9);
      both(s, BROW, [[0.92, 0.36, 0.45, 0.08, 0.07], [0.84, 0.33, 0.85, 0.1, 0.07], [0.6, 0.35, 1.1, 0.09, 0.06], [0.36, 0.38, 1.16, 0.04, 0.04]], 7);
      s.sweep(BROW, [[0, 0.78, -0.2, 0.16, 0.05], [0, 0.7, 0.5, 0.15, 0.07], [0, 0.45, 0.95, 0.13, 0.07], [0, 0.29, 1.5, 0.09, 0.05]], 8);
    }),
    part(0, 0, 0, (s) => {
      // The dark lip that droops past the corners of his mouth like a moustache, nostrils and heat pits.
      both(s, LIP, [[0.02, -0.02, 1.8, 0.07, 0.05], [0.36, -0.04, 1.71, 0.09, 0.07], [0.62, -0.08, 1.4, 0.1, 0.07], [0.74, -0.1, 0.8, 0.1, 0.07], [0.93, -0.12, 0.05, 0.11, 0.08], [1.03, -0.3, -0.42, 0.1, 0.06], [1.0, -0.62, -0.6, 0.012, 0.012]], 6);
      both(s, SOCKET, [[0.2, 0.16, 1.72, 0.08, 0.05], [0.26, 0.12, 1.84, 0.05, 0.03]], 6);
      both(s, SOCKET, [[0.6, 0.2, 1.4, 0.05, 0.06], [0.69, 0.18, 1.42, 0.03, 0.04]], 6);
      both(s, SOCKET, [[0.76, 0.52, 0.3, 0.12, 0.12], [0.74, 0.56, 0.6, 0.26, 0.24], [0.64, 0.56, 0.86, 0.29, 0.24], [0.6, 0.56, 0.95, 0.2, 0.18]], 10);
      s.sweep(MAW, [[0, -0.12, -0.9, 0.7, 0.16], [0, -0.14, 0.1, 0.78, 0.16], [0, -0.1, 1, 0.58, 0.13], [0, -0.08, 1.68, 0.4, 0.09]], 8);
      both(s, GUM, [[0.5, -0.15, 1.0, 0.14, 0.12], [0.44, -0.17, 1.36, 0.2, 0.16], [0.32, -0.12, 1.66, 0.1, 0.09]], 6);
    }),
    part(0.16, 0, 0.5, (s) => {
      // The fangs hang past his chin even with his mouth shut.
      both(s, TOOTH, [[0.44, -0.08, 1.4, 0.17], [0.46, -0.64, 1.56, 0.14], [0.45, -1.18, 1.5, 0.09], [0.42, -1.74, 1.2, 0.004]], 9);
      both(s, TOOTH, tooth(0.2, -0.1, 1.7, 0.4, 0.06, 0.1), 5);
      for (const [x, z, long] of [[0.62, 1.05, 0.46], [0.7, 0.74, 0.34], [0.76, 0.44, 0.4], [0.81, 0.14, 0.28], [0.84, -0.14, 0.32]] as const) {
        both(s, x === 0.62 ? TOOTH : ROOT, tooth(x, -0.14, z, long, 0.068, 0.12), 5);
      }
    }),
    // Burning eyes with a slit of a pupil.
    part(1, 0, 0, (s) => both(s, EYE, [[0.76, 0.56, 0.56, 0.05, 0.05], [0.74, 0.56, 0.7, 0.21, 0.18], [0.66, 0.56, 0.95, 0.235, 0.19], [0.62, 0.55, 1.09, 0.17, 0.14], [0.6, 0.54, 1.15, 0.03, 0.03]], 14)),
    part(1, 0, 0, (s) => both(s, IRIS, [[0.67, 0.56, 1.0, 0.16, 0.14], [0.65, 0.55, 1.12, 0.12, 0.115], [0.63, 0.545, 1.165, 0.02, 0.03]], 12)),
    part(0, 0, 0, (s) => both(s, 0x010101, [[0.66, 0.72, 1.06, 0.01, 0.01], [0.66, 0.64, 1.135, 0.026, 0.03], [0.655, 0.55, 1.165, 0.036, 0.03], [0.65, 0.46, 1.135, 0.026, 0.03], [0.65, 0.39, 1.07, 0.01, 0.01]], 6)),
  ])!;
}

export function jawGeometry(): BufferGeometry {
  return mergeGeometries([
    loft([
      [-1.25, 0.62, -0.2, -0.5], [-0.7, 0.92, -0.2, -0.62], [0, 0.94, -0.2, -0.64], [0.6, 0.8, -0.2, -0.58],
      [1.1, 0.64, -0.2, -0.5], [1.45, 0.52, -0.2, -0.42], [1.62, 0.36, -0.2, -0.34], [1.68, 0.2, -0.22, -0.3],
    ], 0.2),
    part(0, 0, 0, (s) => {
      s.sweep(MAW, [[0, -0.21, -0.7, 0.7, 0.05], [0, -0.21, 0.2, 0.74, 0.05], [0, -0.21, 1, 0.52, 0.05], [0, -0.21, 1.5, 0.3, 0.04]], 8);
    }),
    part(0, 0, 0.5, (s) => {
      both(s, TOOTH, [[0.24, -0.2, 1.46, 0.085], [0.27, 0.14, 1.56, 0.062], [0.29, 0.46, 1.54, 0.003]], 6);
      for (const [x, z, up] of [[0.46, 1.1, 0.32], [0.56, 0.78, 0.26], [0.65, 0.46, 0.3], [0.72, 0.14, 0.23]] as const) {
        both(s, ROOT, [[x, -0.2, z, 0.055], [x + 0.02, -0.2 + up, z + 0.04, 0.003]], 5);
      }
    }),
  ])!.translate(-HINGE[0], -HINGE[1], -HINGE[2]);
}

/** Its root is at the origin, so it can flick in and out. */
export function tongueGeometry(): BufferGeometry {
  return part(0, 0, 0.4, (s) => {
    s.sweep(TONGUE, [[0, 0, 0, 0.13, 0.05], [0, 0.04, 0.9, 0.11, 0.04], [0, 0, 1.6, 0.07, 0.03]], 6);
    both(s, TONGUE, [[0.02, 0, 1.55, 0.05, 0.03], [0.16, 0.05, 2, 0.03, 0.02], [0.32, 0, 2.45, 0.002, 0.002]], 5);
  });
}
