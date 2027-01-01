// Turns Rattlesnake Jake's head as it was carved into the one he wears: a broad wedge seen from the front,
// with a blunt snout, cheeks that flare behind it and a low brow for his hat to sit on. Pure.
import { type BufferGeometry, MathUtils, Vector3 } from 'three';

const { smoothstep } = MathUtils;
/** How much flatter and longer he is than he was carved. */
export const LOW = 0.85, LONG = 1.1;
/** How wide he is at his snout, his cheeks and the back of his skull, as a share of the carving. */
const SNOUT = 0.76, CHEEK = 1.36, BACK = 0.84;

/** How much wider than carved he is at this height and depth: widest low on his cheeks. */
export function widen(y: number, z: number): number {
  const wide = BACK + (CHEEK - BACK) * smoothstep(z, -1.9, -0.5) + (SNOUT - CHEEK) * smoothstep(z, 0.55, 1.95);
  const cheek = smoothstep(z, -1.7, -0.5) * (1 - smoothstep(z, 0.5, 1.5));
  return wide * (1 + cheek * (0.09 * Math.exp(-(((y + 0.2) / 0.3) ** 2)) - 0.16 * smoothstep(y, 0.3, 0.95)));
}

/** Where a point of the carving ends up. */
export function shape(x: number, y: number, z: number): [number, number, number] {
  const over = Math.max(0, y - 0.4);
  return [x * widen(y, z), (y - (0.42 * over * over) / (over + 0.1)) * LOW, z * LONG];
}

const _p = new Vector3(), _n = new Vector3(), _u = new Vector3(), _v = new Vector3(), _q = new Vector3();
const STEP = 1e-3;

/** Shapes a whole mesh, and turns its normals with it. */
export function reshape(geometry: BufferGeometry): BufferGeometry {
  const at = geometry.attributes.position!, normal = geometry.attributes.normal!;
  const moved = (along: Vector3): Vector3 => {
    _q.copy(_p).addScaledVector(along, STEP);
    return along.set(...shape(_q.x, _q.y, _q.z));
  };
  for (let i = 0; i < at.count; i++) {
    _p.fromBufferAttribute(at, i);
    _n.fromBufferAttribute(normal, i);
    _u.set(Math.abs(_n.x) < 0.7 ? 1 : 0, Math.abs(_n.x) < 0.7 ? 0 : 1, 0).cross(_n).normalize();
    _v.crossVectors(_n, _u);
    moved(_u);
    moved(_v);
    _p.set(...shape(_p.x, _p.y, _p.z));
    at.setXYZ(i, _p.x, _p.y, _p.z);
    _n.crossVectors(_u.sub(_p), _v.sub(_p)).normalize();
    normal.setXYZ(i, _n.x, _n.y, _n.z);
  }
  return geometry;
}
