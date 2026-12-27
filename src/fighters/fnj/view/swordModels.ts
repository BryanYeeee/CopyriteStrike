// The three blades, cut as flat plates in the XY plane with the grip at the origin and the
// blade along +Y. Deeper plates sit proud on both faces.
import { BufferAttribute, Color, ExtrudeGeometry, Path, Shape, Vector2, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PairId } from '../arsenal/pairs';

type Outline = [number, number][];
/** The reach of every blade from the grip (m, model size). */
export const BLADE_LENGTH = 1.42;

function paint(geometry: BufferGeometry, hex: number): void {
  const color = new Color(hex);
  const colors = new Float32Array(geometry.getAttribute('position').count * 3);
  for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
}

const path = (outline: Outline) => outline.map(([x, y]) => new Vector2(x, y));

function bar(x0: number, x1: number, y0: number, y1: number): Outline {
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
}

export function buildBlade(id: PairId): BufferGeometry {
  const plates: ExtrudeGeometry[] = [];
  const plate = (color: number, depth: number, outline: Outline, hole?: Outline) => {
    const shape = new Shape(path(outline));
    if (hole) shape.holes.push(new Path(path(hole)));
    const geometry = new ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
    paint(geometry, color);
    plates.push(geometry);
  };
  if (id === 'grass') whip(plate);
  else if (id === 'night') sabre(plate);
  else cleaver(plate);
  const merged = mergeGeometries(plates);
  for (const p of plates) p.dispose();
  return merged;
}

type Plate = (color: number, depth: number, outline: Outline, hole?: Outline) => void;

/** Seven jointed cane segments with ivory hooks, over a woven knuckle basket. */
function whip(plate: Plate): void {
  plate(0x6d4a2a, 0.054, bar(-0.028, 0.028, -0.2, 0.16));
  for (let i = 0; i < 4; i++) plate(0xc9a56a, 0.062, bar(-0.032, 0.032, -0.15 + i * 0.075, -0.12 + i * 0.075));
  plate(0x9a6b38, 0.05, [[0.03, 0.17], [0.15, 0.1], [0.15, -0.12], [0.03, -0.2], [0.03, -0.165], [0.115, -0.1], [0.115, 0.08], [0.03, 0.13]]);
  for (let i = 0; i < 7; i++) {
    const y = 0.16 + i * 0.18;
    const w = 0.062 - i * 0.006;
    const x = 0.035 * Math.sin(i * 1.1);
    plate(i % 2 ? 0x3f9c74 : 0x5cc48c, 0.06 - i * 0.004, [[x - w * 0.6, y], [x + w * 0.6, y], [x + w, y + 0.12], [x, y + 0.19], [x - w, y + 0.12]]);
    const s = i % 2 ? -1 : 1;
    if (i) plate(0xf1e6c8, 0.022, s > 0
      ? [[x + w * 0.7, y + 0.03], [x + w + 0.07, y - 0.035], [x + w, y + 0.1]]
      : [[x - w, y + 0.1], [x - w - 0.07, y - 0.035], [x - w * 0.7, y + 0.03]]);
  }
}

/** A deep-indigo crescent with a pale edge, a comma of moon for a guard. */
function sabre(plate: Plate): void {
  plate(0x20213f, 0.05, bar(-0.026, 0.026, -0.2, 0.17));
  for (let i = 0; i < 5; i++) plate(0xb9bfe2, 0.057, [[-0.029, -0.16 + i * 0.06], [0.029, -0.14 + i * 0.06], [0.029, -0.125 + i * 0.06], [-0.029, -0.145 + i * 0.06]]);
  const spine: Outline = [[-0.05, 0.18], [-0.1, 0.5], [-0.09, 0.85], [-0.01, 1.18], [0.15, 1.42]];
  const middle: Outline = [[0.09, 1.12], [0.005, 0.8], [-0.012, 0.5], [0.022, 0.18]];
  const edge: Outline = [[0.05, 0.18], [0.045, 0.5], [0.066, 0.8], [0.13, 1.12]];
  plate(0x3a3f86, 0.05, [...spine, ...middle]);
  plate(0xd5dcff, 0.03, [...edge, [0.15, 1.42], ...middle]);
  // The crescent guard opens toward the hand.
  plate(0xe9ddb0, 0.09, [[-0.2, 0.06], [-0.155, 0.17], [-0.06, 0.235], [0.06, 0.235], [0.155, 0.17], [0.2, 0.06], [0.1, 0.135], [0, 0.155], [-0.1, 0.135]]);
  plate(0x3a3f86, 0.075, [[0, -0.27], [0.045, -0.22], [0, -0.17], [-0.045, -0.22]]);
}

/** A basalt slab, broken along its back, with molten seams. */
function cleaver(plate: Plate): void {
  plate(0x3b2a26, 0.06, bar(-0.03, 0.03, -0.24, 0.18));
  for (let i = 0; i < 3; i++) plate(0xa86f45, 0.068, bar(-0.035, 0.035, -0.19 + i * 0.12, -0.13 + i * 0.12));
  plate(0x5a5560, 0.1, bar(-0.13, 0.17, 0.17, 0.235));
  plate(0x37343e, 0.075, [[-0.11, 0.23], [0.15, 0.23], [0.2, 0.75], [0.2, 1.3], [0.04, 1.42], [-0.1, 1.3], [-0.06, 1.16], [-0.13, 1.06], [-0.1, 0.82], [-0.14, 0.7], [-0.11, 0.5]],
    bar(0.0, 0.07, 1.1, 1.22));
  plate(0x77727f, 0.05, [[0.15, 0.23], [0.19, 0.23], [0.25, 0.75], [0.24, 1.31], [0.04, 1.42], [0.2, 1.3], [0.2, 0.75]]);
  plate(0xff6a26, 0.082, [[0.0, 0.26], [0.03, 0.26], [0.075, 0.45], [0.0, 0.62], [0.085, 0.84], [0.05, 1.02], [0.035, 1.02], [0.05, 0.84], [-0.035, 0.62], [0.035, 0.45]]);
  plate(0xffb347, 0.083, [[0.03, 0.6], [0.13, 0.68], [0.125, 0.7], [0.015, 0.63]]);
}
