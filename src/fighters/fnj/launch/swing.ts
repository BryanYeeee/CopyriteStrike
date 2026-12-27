// How a giant J holds F out to his side and slings him round (docs/characters/f-and-j.md §13). Pure.
// Angles run from dead ahead toward J's left, so these are on his right, where the camera looks past
// him: F is in the middle of the view. Everything scales with how big he is.
import { MathUtils, type Vector3 } from 'three';
import { angleDelta } from '../../../core/math';
import { SIZE } from '../duo/formation';

const HELD = { angle: -1.7, up: 0.72 * SIZE };
const WOUND = { angle: -2.7, up: 0.5 * SIZE };
const THROWN = { angle: -0.3, up: 1.08 * SIZE };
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

/** Round J's middle line from one place to another, never through him. */
export function carry(feet: Readonly<Vector3>, from: Readonly<Vector3>, to: Vector3, share: number): void {
  const ax = from.x - feet.x, az = from.z - feet.z, bx = to.x - feet.x, bz = to.z - feet.z;
  const start = Math.atan2(-ax, -az);
  const angle = start + angleDelta(start, Math.atan2(-bx, -bz)) * share;
  const out = MathUtils.lerp(Math.hypot(ax, az), Math.hypot(bx, bz), share);
  to.set(feet.x - Math.sin(angle) * out, MathUtils.lerp(from.y, to.y, share), feet.z - Math.cos(angle) * out);
}
