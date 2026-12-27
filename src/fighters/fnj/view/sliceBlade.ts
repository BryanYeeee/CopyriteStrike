// Cuts a geometry into thin bands along Y, so a stiff blade can bend. Runs once, when it is built.
import { BufferAttribute, BufferGeometry } from 'three';

type Corner = readonly [x: number, y: number, z: number];

function clip(shape: Corner[], y: number, keepAbove: boolean): Corner[] {
  const out: Corner[] = [];
  for (let i = 0; i < shape.length; i++) {
    const a = shape[i]!, b = shape[(i + 1) % shape.length]!;
    const inA = keepAbove ? a[1] >= y : a[1] <= y, inB = keepAbove ? b[1] >= y : b[1] <= y;
    if (inA) out.push(a);
    if (inA === inB || a[1] === b[1]) continue;
    const t = (y - a[1]) / (b[1] - a[1]);
    out.push([a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t]);
  }
  return out;
}

/** Unindexed, with the source's per-vertex colours. */
export function sliceBlade(source: BufferGeometry, bands: number): BufferGeometry {
  const flat = source.index ? source.toNonIndexed() : source;
  const position = flat.getAttribute('position'), color = flat.getAttribute('color');
  flat.computeBoundingBox();
  const { min, max } = flat.boundingBox!;
  const places: number[] = [], colors: number[] = [];
  const height = (max.y - min.y) / bands;
  for (let i = 0; i < position.count; i += 3) {
    const face = [0, 1, 2].map((k): Corner => [position.getX(i + k), position.getY(i + k), position.getZ(i + k)]);
    for (let b = 0; b < bands; b++) {
      const low = min.y + b * height, high = b === bands - 1 ? max.y : low + height;
      if (face.every((p) => p[1] < low) || face.every((p) => p[1] > high)) continue;
      const piece = clip(clip(face, low, true), high, false);
      for (let k = 2; k < piece.length; k++) {
        for (const p of [piece[0]!, piece[k - 1]!, piece[k]!]) {
          places.push(...p);
          colors.push(color.getX(i), color.getY(i), color.getZ(i));
        }
      }
    }
  }
  if (flat !== source) flat.dispose();
  const out = new BufferGeometry();
  out.setAttribute('position', new BufferAttribute(new Float32Array(places), 3));
  out.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  return out;
}
