import { Vector3 } from 'three';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import type { AbilityContext } from '../../types';

export const F_HEIGHT = 2;
export const J_BODY = { standingHeight: 1.24, radius: 0.35, lowHeight: 0.8 };
export const BLUE_J_BODY = { standingHeight: 2.4, radius: 0.39, lowHeight: 1.2 };

const _origin = new Vector3();
const _dir = new Vector3();
const _hit = createHit();
const DOWN = new Vector3(0, -1, 0);

export function follow(feet: Vector3, yaw: number, out: Vector3): Vector3 {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return out.set(c + 0.72 * s, 0, -s + 0.72 * c).add(feet);
}

/** Keep the partner on this side of cover and plant their feet on nearby slopes. */
export function constrain(ctx: AbilityContext, out: Vector3): boolean {
  const feet = ctx.self.position;
  _origin.copy(feet).y += 0.65;
  _dir.subVectors(out, feet);
  const distance = _dir.length();
  const blocked = distance > 0 && ctx.physics.castSphere(_origin, 0.32, _dir.normalize(), distance, SOLIDS, _hit);
  if (blocked) out.copy(feet).addScaledVector(_dir, _hit.distance);
  if (!ctx.motor.snapshot.grounded) return blocked;
  _origin.copy(out).y += 0.65;
  if (ctx.physics.raycast(_origin, DOWN, 1.65, SOLIDS, _hit)) out.y = _origin.y - _hit.distance;
  return blocked || Math.abs(out.y - feet.y) > 0.05;
}
