// Where the two stand (docs/characters/f-and-j.md §4). Pure: yaw 0 faces -Z, +X is right.
import type { Vector3 } from 'three';
import { clamp } from '../../../core/math';

/** The same as Spidass (a test keeps them level). */
export const F_HEIGHT = 2.05;
/** How much bigger the pair is than the 2 m body their art was measured on. Resize them with F_HEIGHT. */
export const SIZE = F_HEIGHT / 2;
export const F_BODY = { standingHeight: F_HEIGHT, radius: 0.4 * SIZE, lowHeight: SIZE };
export const J_BODY = { standingHeight: 1.27 * SIZE, radius: 0.36 * SIZE, lowHeight: 0.8 * SIZE };
export const BLUE_J_BODY = { standingHeight: 2.15 * SIZE, radius: 0.35 * SIZE, lowHeight: 1.08 * SIZE };

/** Used before the sim has published a slot (character select, the first frame). */
export const REST = { spacing: 1.7, lane: Math.PI / 4 };

/** Leader speeds (m/s) between which the partner's outward angle closes. */
const FAN_FROM = 1;
const FAN_TO = 4;

/** Which side of the leader the partner stands on: J is on F's right, F on J's left. */
export function sideOf(jLeads: boolean): 1 | -1 {
  return jLeads ? -1 : 1;
}

/**
 * The partner's feet. The offset is the same seen from either of them, so taking the lane yaw
 * and the other side from here leads straight back to `feet`.
 */
export function slot(
  feet: Readonly<Vector3>, yaw: number, side: number, spacing: number, lane: number, out: Vector3,
): Vector3 {
  const across = side * spacing * Math.cos(lane / 2);
  const back = spacing * Math.sin(lane / 2);
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return out.set(feet.x + c * across + s * back, feet.y, feet.z - s * across + c * back);
}

/** Where the partner faces: `fan` 1 is the full lane, 0 is the leader's own way. */
export function laneYaw(yaw: number, side: number, lane: number, fan = 1): number {
  return yaw - side * lane * fan;
}

/** How far the lane is open at this speed. */
export function fanAt(speed: number): number {
  return 1 - clamp((speed - FAN_FROM) / (FAN_TO - FAN_FROM), 0, 1);
}
