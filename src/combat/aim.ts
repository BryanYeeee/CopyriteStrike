// The crosshair ray and what it rests on (docs/combat.md §6). Sim.
import { Vector3 } from 'three';
import { FOOTING } from '../physics/collisionGroups';
import { createHit, type PhysicsQueries } from '../physics/PhysicsWorld';
import { createCombatHit, type CombatWorld } from './CombatWorld';
import type { AimResult } from './types';

const level = createHit();
const body = createCombatHit();

export function createAim(): AimResult {
  return {
    origin: new Vector3(), dir: new Vector3(0, 0, -1), point: new Vector3(),
    distance: 0, target: null, collider: null,
  };
}

/**
 * Casts from the camera along the look direction, starting level with the player: whatever is
 * between the camera and them doesn't count.
 */
export function computeAim(
  camera: Vector3, forward: Vector3, chest: Vector3, range: number, selfId: string,
  physics: PhysicsQueries, combat: CombatWorld, out: AimResult,
): AimResult {
  const skip = Math.max(0, out.point.copy(chest).sub(camera).dot(forward));
  out.dir.copy(forward);
  out.origin.copy(camera).addScaledVector(forward, skip);
  out.distance = range;
  out.target = null;
  out.collider = null;
  if (physics.raycast(out.origin, out.dir, range, FOOTING, level)) {
    out.distance = level.distance;
    out.collider = level.collider;
  }
  const sight = combat.sightDistance(out.origin, out.dir, out.distance, selfId);
  if (sight < out.distance) out.collider = null;
  out.distance = sight;
  if (combat.raycast(out.origin, out.dir, out.distance, selfId, body)) {
    out.distance = body.distance;
    out.target = body.combatant;
    out.collider = null;
  }
  out.point.copy(out.origin).addScaledVector(out.dir, out.distance);
  return out;
}
