// The flank's half circle round the target (docs/characters/m-man.md §8.3). Pure.
import { MathUtils, Vector3 } from 'three';

/** Within this of straight up or down, the circle leans to the camera's right instead. */
const VERTICAL = Math.cos(MathUtils.degToRad(20));
const UP = new Vector3(0, 1, 0);

/** The unit side the path bulges to: over the top, or aside when he comes from above or below. */
export function flankNormal(d: Vector3, cameraYaw: number, out: Vector3): Vector3 {
  if (Math.abs(d.y) > VERTICAL) out.set(Math.cos(cameraYaw), 0, -Math.sin(cameraYaw));
  else out.copy(UP);
  return out.addScaledVector(d, -out.dot(d)).normalize();
}

/**
 * Where he is, from the target's chest, a share `t` of the way round: from `from` metres on his
 * own side (−d) to `gap` metres past it (+d). The radius closes in early, so a long flank does
 * not swing high into the sky.
 */
export function flankOffset(
  d: Vector3, n: Vector3, from: number, gap: number, t: number, out: Vector3,
): Vector3 {
  const angle = Math.PI * MathUtils.smoothstep(t, 0, 1);
  const radius = gap + (from - gap) * (1 - t) ** 3;
  return out.copy(d).multiplyScalar(-Math.cos(angle) * radius)
    .addScaledVector(n, Math.sin(angle) * radius);
}
