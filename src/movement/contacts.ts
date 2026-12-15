// What the last move ran into (docs/movement-system.md §5, step 6).
import { Vector3 } from 'three';
import type { CharacterBody } from '../physics/CharacterBody';
import type { WallInfo } from './types';

/** Normals flatter than this count as walls. */
const WALL_NORMAL_Y = 0.7;
const BLOCKED_EPSILON = 1e-4;
/** Walls are vertical; a contact tilted up more than this is an edge or a slope. */
const EDGE_NORMAL_Y = 0.05;

const _horizontal = new Vector3();

/**
 * Records the wall most opposed to the move and, when `project` is set, removes the velocity
 * that walls and ceilings really stopped.
 */
export function readContacts(
  velocity: Vector3, body: CharacterBody, desired: Vector3, wall: WallInfo,
  project: boolean, dt: number,
): void {
  const { normals, normalCount, applied } = body;
  const climbed = applied.y > Math.max(0, desired.y) + BLOCKED_EPSILON;
  let opposition = Infinity;
  wall.touching = false;
  for (let i = 0; i < normalCount; i++) {
    const n = normals[i]!;
    if (project && n.y < -WALL_NORMAL_Y && velocity.y > 0) velocity.y = 0; // ceiling bonk
    if (Math.abs(n.y) >= WALL_NORMAL_Y) continue;
    // A tilted contact we rode up over is a step edge, not a wall.
    if (climbed && n.y > EDGE_NORMAL_Y) continue;
    _horizontal.set(n.x, 0, n.z).normalize();
    const against = desired.dot(_horizontal);
    if (against < opposition) {
      opposition = against;
      wall.normal.copy(_horizontal);
      wall.touching = true;
    }
    // Only remove velocity the wall really stopped: a curb that was stepped over stays.
    if (!project || applied.dot(_horizontal) <= against + BLOCKED_EPSILON) continue;
    const into = velocity.dot(n);
    if (into < 0) velocity.addScaledVector(n, -into);
  }
  wall.timeSinceTouch = wall.touching ? 0 : wall.timeSinceTouch + dt;
}
