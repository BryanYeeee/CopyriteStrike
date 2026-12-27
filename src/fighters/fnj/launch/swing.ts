// How a giant J holds F out to his side and slings him round (docs/characters/f-and-j.md §13). Pure.
// Angles run from dead ahead toward J's left; everything scales with how big he is.
import { MathUtils, type Vector3 } from 'three';
import { SIZE } from '../duo/formation';

const HELD = { angle: 1.7, up: 0.72 * SIZE };
const WOUND = { angle: 2.7, up: 0.5 * SIZE };
const THROWN = { angle: 0.3, up: 1.08 * SIZE };
/** From J's middle line to the grip. */
const OUT = 0.6 * SIZE;
/** This much of the swing winds up. */
const WIND = 0.38;
/** F's middle past the grip (m), and how far he tips up out of it. */
export const LOADED = 1.05 * SIZE;
const TILT = 0.45;

/** `q`: 0 held, 1 let go. `middle`: F's, `way`: where his head points. */
export function swingAt(feet: Readonly<Vector3>, yaw: number, size: number, q: number, middle: Vector3, way: Vector3): void {
  const wind = MathUtils.smoothstep(q, 0, WIND), whip = Math.max(0, (q - WIND) / (1 - WIND)) ** 2;
  const angle = yaw + MathUtils.lerp(MathUtils.lerp(HELD.angle, WOUND.angle, wind), THROWN.angle, whip);
  const up = size * MathUtils.lerp(MathUtils.lerp(HELD.up, WOUND.up, wind), THROWN.up, whip);
  outward(-Math.sin(angle), -Math.cos(angle), way);
  middle.copy(feet).addScaledVector(way, LOADED);
  middle.x -= Math.sin(angle) * OUT * size;
  middle.z -= Math.cos(angle) * OUT * size;
  middle.y += up;
}

/** Which way F points when he is held out toward (x, z), a flat direction. */
export function outward(x: number, z: number, out: Vector3): Vector3 {
  return out.set(x, TILT, z).normalize();
}
