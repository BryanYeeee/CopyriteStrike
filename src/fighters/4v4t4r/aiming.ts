import { Vector3 } from 'three';
import { chestOf } from '../../combat/hitTests';
import type { Combatant } from '../../combat/types';
import { SOLIDS } from '../../physics/collisionGroups';
import { createHit } from '../../physics/PhysicsWorld';
import { yawFromDirection } from '../../movement/states/common';
import type { AbilityContext } from '../types';

const ray = new Vector3();
const hit = createHit();

/** `side`: 1 from her right hand, -1 from her left. */
export function shotDirection(ctx: AbilityContext, from: Vector3, out: Vector3, side: 1 | -1 = 1): Vector3 {
  const yaw = yawFromDirection(ctx.aim.dir.x, ctx.aim.dir.z);
  ctx.motor.face(yaw);
  from.copy(ctx.self.position);
  from.y += ctx.self.height * 0.76;
  const handOffset = side * ctx.self.radius * 0.7;
  from.x += Math.cos(yaw) * handOffset;
  from.z -= Math.sin(yaw) * handOffset;
  out.copy(ctx.aim.point).sub(from);
  return out.dot(ctx.aim.dir) > 0 ? out.normalize() : out.copy(ctx.aim.dir);
}

export function visible(ctx: AbilityContext, from: Vector3, target: Combatant, sight = true): boolean {
  chestOf(target, ray).sub(from);
  const distance = ray.length();
  if (distance < 1e-5) return true;
  ray.divideScalar(distance);
  return (!sight || ctx.combat.sightDistance(from, ray, distance) >= distance)
    && !ctx.physics.raycast(from, ray, distance, SOLIDS, hit);
}

export function aimingAtGround(ctx: AbilityContext): boolean {
  const { origin, dir, collider, distance } = ctx.aim;
  return dir.y < 0 && collider !== null
    && ctx.physics.raycast(origin, dir, distance + 0.01, SOLIDS, hit)
    && hit.normal.y >= 0.6;
}
