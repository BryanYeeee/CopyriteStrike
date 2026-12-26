import { MathUtils, Vector3 } from 'three';
import type { Combatant } from '../../combat/types';
import { moveToward } from '../../core/math';
import { SOLIDS } from '../../physics/collisionGroups';
import { createHit } from '../../physics/PhysicsWorld';
import type { AbilityContext } from '../types';
import type { DuoTuning } from './tuning';

export const F_HEIGHT = 2;
export const J_BODY = { standingHeight: 1.24, radius: 0.35, lowHeight: 0.8 };
export const BLUE_J_BODY = { standingHeight: 2.4, radius: 0.39, lowHeight: 1.2 };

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

// The first approach ends directly opposite the leader. Subsequent attacks
// alternate the two rear quarters before returning to the centre.
const STOPS = [0, Math.PI / 3, -Math.PI / 3] as const;

export class Flank {
  active = false;
  private approach = 0;
  private angle = 0;
  private stop = 0;

  reset(): void {
    this.active = false;
    this.approach = this.angle = this.stop = 0;
  }

  afterAttack(): void {
    if (this.active && this.approach === 1) this.stop = (this.stop + 1) % STOPS.length;
  }

  /** Walk the perimeter in metres per second, preserving reach on big targets. */
  update(feet: Vector3, target: Combatant, out: Vector3, t: DuoTuning, dt: number): boolean {
    if (!this.active) return false;
    this.approach = moveToward(this.approach, 1, dt / t.circleTime);
    const radius = target.radius + 1.15;
    this.angle = moveToward(this.angle, STOPS[this.stop]!, dt * t.flankSpeed / radius);
    circle(feet, target, this.approach, this.angle, radius, out);
    return true;
  }
}

function circle(
  feet: Vector3, target: Combatant, progress: number, offset: number, reach: number, out: Vector3,
): void {
  _back.subVectors(feet, target.position).setY(0);
  if (_back.lengthSq() < 1e-6) _back.set(0, 0, 1);
  _back.normalize();
  _right.set(_back.z, 0, -_back.x);
  _dir.subVectors(out, target.position).setY(0);
  const start = Math.atan2(_dir.dot(_right), _dir.dot(_back));
  const p = MathUtils.smoothstep(progress, 0, 1);
  const angle = MathUtils.lerp(start, Math.PI + offset, p);
  const radius = MathUtils.lerp(_dir.length(), reach, p);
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
