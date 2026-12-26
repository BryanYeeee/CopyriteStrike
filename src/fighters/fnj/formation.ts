import { MathUtils, Vector3 } from 'three';
import type { Combatant } from '../../combat/types';
import { SOLIDS } from '../../physics/collisionGroups';
import { createHit } from '../../physics/PhysicsWorld';
import type { AbilityContext } from '../types';

export const F_HEIGHT = 2;
export const J_BODY = { standingHeight: 1.24, radius: 0.35, lowHeight: 0.8 };

const _back = new Vector3();
const _right = new Vector3();
const _origin = new Vector3();
const _dir = new Vector3();
const _hit = createHit();
const DOWN = new Vector3(0, -1, 0);

export function follow(feet: Vector3, yaw: number, out: Vector3): Vector3 {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return out.set(c + 0.72 * s, 0, -s + 0.72 * c).add(feet);
}

/** Sweep from the follow position around the target's right side. Recompute the
 * axis as either player moves so the endpoint always opposes the leader. */
export function circle(feet: Vector3, target: Combatant, progress: number, out: Vector3): void {
  _back.subVectors(feet, target.position).setY(0);
  if (_back.lengthSq() < 1e-6) _back.set(0, 0, 1);
  _back.normalize();
  _right.set(_back.z, 0, -_back.x);
  _dir.subVectors(out, target.position).setY(0);
  const start = Math.atan2(_dir.dot(_right), _dir.dot(_back));
  const p = MathUtils.smoothstep(progress, 0, 1);
  const angle = MathUtils.lerp(start, Math.PI, p);
  const radius = MathUtils.lerp(_dir.length(), target.radius + 1.15, p);
  out.copy(target.position).addScaledVector(_back, radius * Math.cos(angle))
    .addScaledVector(_right, radius * Math.sin(angle));
  out.y = feet.y;
}

/** Keep the partner on this side of cover and plant their feet on nearby slopes. */
export function constrain(ctx: AbilityContext, out: Vector3): boolean {
  const feet = ctx.self.position;
  _origin.copy(feet).y += 0.65;
  _dir.subVectors(out, feet);
  const distance = _dir.length();
  const blocked = distance > 0 && ctx.physics.castSphere(_origin, 0.32, _dir.normalize(), distance, SOLIDS, _hit);
  if (blocked) {
    out.copy(feet).addScaledVector(_dir, _hit.distance);
  }
  if (!ctx.motor.snapshot.grounded) return blocked;
  _origin.copy(out).y += 0.65;
  if (ctx.physics.raycast(_origin, DOWN, 1.65, SOLIDS, _hit)) out.y = _origin.y - _hit.distance;
  return blocked || Math.abs(out.y - feet.y) > 0.05;
}
