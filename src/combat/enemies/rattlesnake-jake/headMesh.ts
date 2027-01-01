// Rattlesnake Jake's head: a rattlesnake's, as deep as a box, with a scowl for a mouth and fangs that fold away.
// It faces +Z and is one unit from its middle to its cheek.
import { BufferGeometry, Color, Float32BufferAttribute, MathUtils, MeshStandardMaterial } from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { type Ring, Sculpt } from '../gnasher/giant/Sculpt';
import { reshape, shape, widen } from './faceShape';

const HIDE = 0xa98d62, PALE = 0xd6c194, BROW = 0x7d6442, LIP = 0x2a1c13, TOOTH = 0xf2e6c4;
const GUM = 0xb9655c, MAW = 0x4a1214, TONGUE = 0x1c1013, SOCKET = 0x0b0605, EYE = 0xff4a08, IRIS = 0xffb01e;
/** How big his head is drawn (in `HEAD`s). Everything here is carved first, then `faceShape.ts` gives it his proportions. */
export const SKULL = 0.86;
/** The jaw's hinge. */
export const HINGE = shape(0, -0.18, -0.75);
/** What the fangs swing on. */
export const ROOTS = shape(0, -0.16, 1.34);
/** The middle of each eye. */
export const EYES = [shape(-0.6, 0.68, 1.3), shape(0.6, 0.68, 1.3)] as const;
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

/** A squared-off tube down the z axis through these slices, closed at both ends. Paler below. `lip`: the side with his lips, 1 up or -1 down, which is square enough for them to meet. */
function loft(slices: readonly Slice[], pale: number, lip: number): BufferGeometry {
  const sides = 28, points: number[] = [], colors: number[] = [], index: number[] = [];
  const top = new Color(HIDE), under = new Color(PALE), color = new Color();
  const square = (v: number, n: number): number => Math.sign(v) * Math.abs(v) ** (2 / n);
  slices.forEach(([z, wide, high, low], i) => {
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2, n = Math.sin(a) * lip > 0 ? 8 : 3.1;
      const y = (high + low) / 2 + ((high - low) / 2) * square(Math.sin(a), n);
      points.push(wide * square(Math.cos(a), n), y, z);
      color.copy(top).lerp(under, Math.min(1, Math.max(0, (pale - y) / 0.3)));
      colors.push(color.r, color.g, color.b);
      if (!i) continue;
      const p = i * sides + k, q = i * sides + ((k + 1) % sides);
      index.push(p, p - sides, q, q, p - sides, q - sides);
    }
  });
  const last = (slices.length - 1) * sides;
  for (let k = 1; k < sides - 1; k++) index.push(last, last + k, last + k + 1, 0, k + 1, k);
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
/** From the corner of the mouth round to the middle of the snout: how wide it is at each z. */
const MOUTH = [[-0.62, 1.05], [-0.25, 1.06], [0.15, 1.04], [0.5, 1.0], [0.85, 0.93], [1.15, 0.86], [1.4, 0.81], [1.6, 0.74], [1.75, 0.62], [1.84, 0.46], [1.88, 0.3], [1.9, 0.15], [1.9, 0.01]] as const;
/** How deep the line of his mouth is pressed into him, so it reads as a crease. */
const crease = (z: number): number => 0.905 + 0.065 * MathUtils.smoothstep(z, 0.5, 1.6);
/** His mouth turns down: it peaks under the nose, and his lips and chin are drawn up with it. */
function scowl(geometry: BufferGeometry): BufferGeometry {
  const at = geometry.attributes.position!;
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), y = at.getY(i), z = at.getZ(i);
    const near = Math.exp(-(((y + 0.2) / 0.34) ** 2)) * MathUtils.smoothstep(z, 0.9, 1.6);
    at.setY(i, y + near * (0.15 * Math.exp(-((x / 0.42) ** 2)) - 0.05 * Math.exp(-(((Math.abs(x) - 0.72) / 0.22) ** 2))));
  }
  return geometry;
}

export function headGeometry(): BufferGeometry {
  return reshape(mergeGeometries([
    scowl(loft([
      [-2.1, 0.74, 0.56, -0.6], [-1.65, 0.84, 0.7, -0.56], [-1.15, 0.97, 0.84, -0.36], [-0.6, 1.02, 0.93, -0.2], [0, 1, 0.96, -0.18],
      [0.5, 0.96, 0.95, -0.18], [0.85, 0.92, 0.9, -0.18], [1.1, 0.9, 0.91, -0.18], [1.27, 0.86, 0.86, -0.18], [1.42, 0.82, 0.68, -0.18], [1.58, 0.76, 0.58, -0.18], [1.74, 0.66, 0.52, -0.18],
      [1.84, 0.52, 0.43, -0.16], [1.9, 0.34, 0.3, -0.1], [1.92, 0.16, 0.18, -0.02],
    ], 0.16, -1)),
    // Heavy lids slanting in over his eyes, a fold below, the glands that swell his cheeks, and the rims of his nostrils.
    part(0, 1, 0, (s) => {
      both(s, BROW, [[0.9, 0.86, 0.6, 0.03, 0.03], [0.86, 0.87, 0.95, 0.12, 0.07], [0.75, 0.88, 1.24, 0.17, 0.07], [0.56, 0.84, 1.47, 0.15, 0.075], [0.32, 0.69, 1.6, 0.05, 0.035]], 10);
      both(s, BROW, [[0.88, 0.8, 0.9, 0.02, 0.03], [0.88, 0.84, 1.12, 0.06, 0.08], [0.79, 0.84, 1.34, 0.07, 0.08], [0.63, 0.79, 1.48, 0.07, 0.075], [0.46, 0.71, 1.56, 0.06, 0.06], [0.32, 0.62, 1.6, 0.02, 0.02]], 10);
      both(s, BROW, [[0.86, 0.52, 0.92, 0.02, 0.02], [0.86, 0.5, 1.14, 0.07, 0.07], [0.77, 0.48, 1.36, 0.07, 0.07], [0.6, 0.5, 1.51, 0.055, 0.055], [0.44, 0.55, 1.58, 0.01, 0.01]], 9);
      both(s, HIDE, [[0.8, 0.2, -1.5, 0.06, 0.08], [0.91, 0.2, -1.05, 0.12, 0.22], [0.95, 0.2, -0.5, 0.12, 0.24], [0.93, 0.18, 0.05, 0.1, 0.18], [0.92, 0.16, 0.5, 0.03, 0.06]], 12);
      both(s, HIDE, [[0.3, 0.28, 1.6, 0.06, 0.06], [0.33, 0.27, 1.78, 0.13, 0.12], [0.35, 0.26, 1.87, 0.1, 0.1]], 10);
    }),
    // The roll of his upper lip, which hides the gums.
    scowl(part(0, 1, 0, (s) => both(s, HIDE, [[0.88, -0.2, -0.74, 0.02, 0.03], ...MOUTH.map(([z, x]): Ring => [x * (crease(z) - 0.02), -0.14, z, 0.03, 0.045])], 8))),
    scowl(part(0, 0, 0, (s) => {
      // The line of his mouth, nostrils, and the pit between nostril and eye that only vipers have.
      both(s, LIP, [[0.9, -0.24, -0.74, 0.01, 0.01], ...MOUTH.map(([z, x]): Ring => [x * crease(z), -0.2, z, 0.022, 0.022])], 6);
      both(s, SOCKET, [[0.34, 0.27, 1.78, 0.05, 0.05], [0.37, 0.27, 1.885, 0.04, 0.06]], 8);
      both(s, SOCKET, [[0.66, 0.3, 1.5, 0.08, 0.05], [0.765, 0.3, 1.56, 0.04, 0.035]], 8);
      both(s, SOCKET, [[0.58, 0.68, 0.98, 0.06, 0.05], [0.62, 0.68, 1.12, 0.21, 0.16], [0.62, 0.68, 1.33, 0.23, 0.175], [0.58, 0.67, 1.44, 0.12, 0.1]], 12);
      // The roof of his mouth and the dark of his throat.
      s.sweep(0x1d0608, [[0, -0.3, -1.5, 0.3, 0.12], [0, -0.28, -1, 0.64, 0.24], [0, -0.28, -0.72, 0.76, 0.26]], 12);
      s.sweep(MAW, [[0, -0.14, -0.9, 0.84, 0.1], [0, -0.14, 0.1, 0.9, 0.1], [0, -0.14, 0.7, 0.84, 0.1]], 16);
      s.sweep(GUM, [[0, -0.14, 0.5, 0.84, 0.1], [0, -0.14, 1.1, 0.76, 0.1], [0, -0.14, 1.5, 0.62, 0.1], [0, -0.13, 1.74, 0.36, 0.07]], 16);
      both(s, GUM, [[0.3, -0.16, 0.5, 0.05, 0.05], [0.4, -0.2, 0.9, 0.13, 0.1], [0.42, -0.2, 1.3, 0.16, 0.12], [0.36, -0.15, 1.5, 0.05, 0.05]], 10);
    })),
    // Burning eyes with a slit of a pupil.
    part(1, 0, 0, (s) => both(s, EYE, [[0.64, 0.68, 1.2, 0.05, 0.05], [0.65, 0.68, 1.26, 0.16, 0.14], [0.64, 0.68, 1.36, 0.215, 0.165], [0.6, 0.675, 1.48, 0.165, 0.13], [0.58, 0.67, 1.55, 0.03, 0.02]], 16)),
    part(1, 0, 0, (s) => both(s, IRIS, [[0.64, 0.68, 1.4, 0.165, 0.135], [0.61, 0.68, 1.5, 0.115, 0.1], [0.58, 0.675, 1.57, 0.02, 0.02]], 14)),
    part(0, 0, 0, (s) => both(s, 0x010101, [[0.62, 0.82, 1.44, 0.01, 0.02], [0.61, 0.76, 1.53, 0.026, 0.04], [0.6, 0.675, 1.57, 0.036, 0.04], [0.61, 0.59, 1.53, 0.026, 0.04], [0.62, 0.53, 1.44, 0.01, 0.02]], 6)),
  ])!);
}

/** Long and curved, out of a fleshy sheath. They hang from `ROOTS`, which is the origin. */
export function fangGeometry(): BufferGeometry {
  return mergeGeometries([
    part(0.16, 0, 0.5, (s) => both(s, TOOTH, [[0.42, 0.02, -0.06, 0.13], [0.44, -0.42, 0.13, 0.115], [0.44, -0.9, 0.14, 0.08], [0.43, -1.3, 0, 0.042], [0.42, -1.56, -0.16, 0.003]], 12)),
    part(0, 0, 0.2, (s) => both(s, GUM, [[0.42, 0.06, -0.12, 0.2], [0.43, -0.12, 0, 0.2], [0.44, -0.3, 0.08, 0.15], [0.44, -0.36, 0.1, 0.118]], 12)),
  ])!.scale(widen(-0.16, 1.34), 1, 1);
}

export function jawGeometry(): BufferGeometry {
  return reshape(mergeGeometries([
    scowl(loft([
      [-1.6, 0.5, -0.28, -0.46], [-1.3, 0.72, -0.22, -0.58], [-0.75, 0.94, -0.2, -0.67], [0, 0.97, -0.2, -0.7], [0.5, 0.93, -0.2, -0.69],
      [0.95, 0.86, -0.2, -0.66], [1.3, 0.79, -0.2, -0.63], [1.55, 0.71, -0.2, -0.6], [1.7, 0.6, -0.2, -0.56], [1.8, 0.45, -0.2, -0.5], [1.84, 0.26, -0.22, -0.42],
    ], -0.2, 1)),
    scowl(part(0, 0, 0, (s) => {
      s.sweep(MAW, [[0, -0.21, -0.7, 0.7, 0.05], [0, -0.21, 0.2, 0.76, 0.05], [0, -0.21, 0.6, 0.7, 0.05]], 10);
      s.sweep(GUM, [[0, -0.2, 0.4, 0.74, 0.06], [0, -0.2, 1, 0.64, 0.06], [0, -0.2, 1.4, 0.48, 0.055], [0, -0.21, 1.62, 0.24, 0.04]], 12);
      // Where his tongue comes out.
      s.sweep(MAW, [[0, -0.15, 0.3, 0.12, 0.04], [0, -0.13, 0.9, 0.14, 0.05], [0, -0.14, 1.15, 0.05, 0.03]], 8);
    })),
    part(0, 0, 0.5, (s) => both(s, TOOTH, [[0.26, -0.18, 1.44, 0.05], [0.28, 0.02, 1.48, 0.035], [0.29, 0.18, 1.44, 0.003]], 7)),
  ])!).translate(-HINGE[0], -HINGE[1], -HINGE[2]);
}

/** Its root is at the origin, so it can flick in and out. */
export function tongueGeometry(): BufferGeometry {
  return part(0, 0, 0.4, (s) => {
    s.sweep(TONGUE, [[0, 0, 0, 0.13, 0.05], [0, 0.04, 0.9, 0.11, 0.04], [0, 0, 1.6, 0.07, 0.03]], 6);
    both(s, TONGUE, [[0.02, 0, 1.55, 0.05, 0.03], [0.16, 0.05, 2, 0.03, 0.02], [0.32, 0, 2.45, 0.002, 0.002]], 5);
  });
}
