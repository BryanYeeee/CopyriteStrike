// Rattlesnake Jake's head: a rattlesnake's, broad and blunt, with a flat mouth and fangs that fold away.
// It faces +Z and is one unit from its middle to its cheek.
import { BufferGeometry, Color, Float32BufferAttribute, MeshStandardMaterial } from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { type Ring, Sculpt } from '../gnasher/giant/Sculpt';

const HIDE = 0xa98d62, PALE = 0xd6c194, BROW = 0x7d6442, LIP = 0x2a1c13, TOOTH = 0xf2e6c4;
const GUM = 0xb9655c, MAW = 0x4a1214, TONGUE = 0x1c1013, SOCKET = 0x0b0605, EYE = 0xff4a08, IRIS = 0xffb01e;
/** The jaw's hinge. */
export const HINGE = [0, -0.18, -0.75] as const;
/** What the fangs swing on. */
export const ROOTS = [0, -0.16, 1.34] as const;
/** The middle of each eye. */
export const EYES = [[-0.7, 0.4, 1.06], [0.7, 0.4, 1.06]] as const;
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
/** From the corner of the mouth round to the middle of the snout. */
const MOUTH = [[-0.55, 1.03], [-0.2, 1.02], [0.15, 0.99], [0.48, 0.94], [0.8, 0.86], [1.1, 0.76], [1.37, 0.69], [1.6, 0.6], [1.76, 0.45], [1.84, 0.23], [1.86, 0.02]] as const;

export function headGeometry(): BufferGeometry {
  return mergeGeometries([
    loft([
      [-2.1, 0.55, 0.46, -0.5], [-1.6, 0.68, 0.52, -0.42], [-1.1, 0.94, 0.58, -0.3], [-0.6, 1.05, 0.63, -0.2], [0, 1.03, 0.66, -0.17],
      [0.5, 0.95, 0.66, -0.16], [0.9, 0.87, 0.61, -0.15], [1.15, 0.77, 0.52, -0.145], [1.4, 0.7, 0.46, -0.14], [1.6, 0.63, 0.42, -0.13], [1.74, 0.54, 0.38, -0.12], [1.83, 0.42, 0.31, -0.08], [1.87, 0.25, 0.22, 0],
    ], 0.06),
    // Heavy lids slanting in over his eyes, a fold below, and the glands that swell his cheeks.
    part(0, 1, 0, (s) => {
      both(s, BROW, [[0.84, 0.57, 0.42, 0.03, 0.03], [0.85, 0.61, 0.66, 0.11, 0.05], [0.83, 0.62, 1.02, 0.18, 0.06], [0.7, 0.55, 1.22, 0.14, 0.055], [0.5, 0.46, 1.4, 0.04, 0.03]], 10);
      both(s, BROW, [[0.94, 0.62, 0.66, 0.02, 0.03], [1.0, 0.6, 0.92, 0.06, 0.08], [0.94, 0.56, 1.16, 0.07, 0.09], [0.8, 0.5, 1.3, 0.07, 0.085], [0.66, 0.43, 1.37, 0.06, 0.07], [0.54, 0.36, 1.42, 0.02, 0.02]], 10);
      both(s, BROW, [[0.92, 0.24, 0.72, 0.02, 0.02], [0.95, 0.22, 0.95, 0.06, 0.06], [0.86, 0.2, 1.18, 0.06, 0.06], [0.7, 0.24, 1.33, 0.04, 0.04], [0.58, 0.3, 1.4, 0.01, 0.01]], 9);
      both(s, HIDE, [[0.72, 0.05, -1.45, 0.1, 0.1], [0.9, 0.06, -1.05, 0.22, 0.27], [0.96, 0.08, -0.55, 0.22, 0.3], [0.94, 0.08, 0, 0.16, 0.24], [0.88, 0.06, 0.45, 0.06, 0.1]], 12);
    }),
    part(0, 0, 0, (s) => {
      // The line of his mouth, nostrils, and the pit between nostril and eye that only vipers have.
      both(s, LIP, [[0.98, -0.24, -0.68, 0.02, 0.02], ...MOUTH.map(([z, x]): Ring => [x * 0.96, -0.12, z, 0.03, 0.04])], 6);
      both(s, SOCKET, [[0.28, 0.2, 1.68, 0.06, 0.045], [0.34, 0.2, 1.84, 0.035, 0.03]], 8);
      both(s, SOCKET, [[0.55, 0.16, 1.4, 0.08, 0.05], [0.69, 0.16, 1.5, 0.045, 0.04]], 8);
      both(s, SOCKET, [[0.7, 0.4, 0.68, 0.06, 0.05], [0.76, 0.4, 0.82, 0.19, 0.16], [0.76, 0.4, 1.04, 0.21, 0.165], [0.72, 0.39, 1.14, 0.12, 0.1]], 12);
      // The roof of his mouth.
      s.sweep(0x1d0608, [[0, -0.3, -1.5, 0.3, 0.2], [0, -0.3, -1, 0.72, 0.36], [0, -0.3, -0.72, 0.8, 0.3]], 12);
      s.sweep(MAW, [[0, -0.1, -0.9, 0.66, 0.1], [0, -0.1, 0.1, 0.74, 0.1], [0, -0.1, 0.7, 0.68, 0.09]], 10);
      s.sweep(GUM, [[0, -0.1, 0.5, 0.7, 0.1], [0, -0.1, 1.1, 0.56, 0.1], [0, -0.09, 1.5, 0.42, 0.09], [0, -0.08, 1.7, 0.22, 0.05]], 12);
      both(s, GUM, [[0.3, -0.16, 0.5, 0.05, 0.05], [0.4, -0.2, 0.9, 0.13, 0.1], [0.42, -0.2, 1.3, 0.16, 0.12], [0.36, -0.15, 1.5, 0.05, 0.05]], 10);
    }),
    // Burning eyes with a slit of a pupil.
    part(1, 0, 0, (s) => both(s, EYE, [[0.8, 0.4, 0.74, 0.05, 0.04], [0.8, 0.4, 0.86, 0.18, 0.135], [0.78, 0.4, 1.06, 0.21, 0.155], [0.745, 0.395, 1.2, 0.16, 0.12], [0.72, 0.39, 1.27, 0.03, 0.02]], 16)),
    part(1, 0, 0, (s) => both(s, IRIS, [[0.8, 0.4, 1.1, 0.16, 0.125], [0.775, 0.4, 1.215, 0.115, 0.095], [0.75, 0.395, 1.285, 0.02, 0.02]], 14)),
    part(0, 0, 0, (s) => both(s, 0x010101, [[0.8, 0.54, 1.16, 0.01, 0.02], [0.79, 0.48, 1.25, 0.026, 0.04], [0.785, 0.395, 1.285, 0.036, 0.04], [0.79, 0.31, 1.25, 0.026, 0.04], [0.8, 0.25, 1.16, 0.01, 0.02]], 6)),
  ])!;
}

/** Long and curved, out of a fleshy sheath. They hang from `ROOTS`, which is the origin. */
export function fangGeometry(): BufferGeometry {
  return mergeGeometries([
    part(0.16, 0, 0.5, (s) => both(s, TOOTH, [[0.42, 0.02, -0.06, 0.13], [0.44, -0.42, 0.13, 0.115], [0.44, -0.9, 0.14, 0.08], [0.43, -1.3, 0, 0.042], [0.42, -1.56, -0.16, 0.003]], 12)),
    part(0, 0, 0.2, (s) => both(s, GUM, [[0.42, 0.06, -0.12, 0.2], [0.43, -0.12, 0, 0.2], [0.44, -0.3, 0.08, 0.15], [0.44, -0.36, 0.1, 0.118]], 12)),
  ])!;
}

export function jawGeometry(): BufferGeometry {
  return mergeGeometries([
    loft([
      [-1.3, 0.6, -0.2, -0.5], [-0.7, 0.94, -0.2, -0.62], [0, 0.97, -0.2, -0.64], [0.5, 0.89, -0.2, -0.61],
      [0.95, 0.79, -0.2, -0.57], [1.3, 0.67, -0.2, -0.54], [1.56, 0.57, -0.2, -0.5], [1.7, 0.45, -0.2, -0.45], [1.78, 0.26, -0.22, -0.38],
    ], 0.3),
    part(0, 0, 0, (s) => {
      s.sweep(MAW, [[0, -0.21, -0.7, 0.7, 0.05], [0, -0.21, 0.2, 0.76, 0.05], [0, -0.21, 0.6, 0.7, 0.05]], 10);
      s.sweep(GUM, [[0, -0.2, 0.4, 0.74, 0.06], [0, -0.2, 1, 0.64, 0.06], [0, -0.2, 1.4, 0.48, 0.055], [0, -0.21, 1.62, 0.24, 0.04]], 12);
      // Where his tongue comes out.
      s.sweep(MAW, [[0, -0.15, 0.3, 0.12, 0.04], [0, -0.13, 0.9, 0.14, 0.05], [0, -0.14, 1.15, 0.05, 0.03]], 8);
    }),
    part(0, 0, 0.5, (s) => both(s, TOOTH, [[0.26, -0.18, 1.44, 0.05], [0.28, 0.02, 1.48, 0.035], [0.29, 0.18, 1.44, 0.003]], 7)),
  ])!.translate(-HINGE[0], -HINGE[1], -HINGE[2]);
}

/** Its root is at the origin, so it can flick in and out. */
export function tongueGeometry(): BufferGeometry {
  return part(0, 0, 0.4, (s) => {
    s.sweep(TONGUE, [[0, 0, 0, 0.13, 0.05], [0, 0.04, 0.9, 0.11, 0.04], [0, 0, 1.6, 0.07, 0.03]], 6);
    both(s, TONGUE, [[0.02, 0, 1.55, 0.05, 0.03], [0.16, 0.05, 2, 0.03, 0.02], [0.32, 0, 2.45, 0.002, 0.002]], 5);
  });
}
