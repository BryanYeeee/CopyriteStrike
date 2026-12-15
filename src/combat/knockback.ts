// Platform-fighter knockback: percent makes hits launch further (docs/combat.md §4). Pure.
import type { Vector3 } from 'three';
import type { HitSpec } from './types';

export const MAX_PERCENT = 999;

/** `percent` already includes this hit's damage. */
export function launchSpeed(hit: HitSpec, percent: number, weight: number, scale: number): number {
  if (hit.fixedLaunch !== undefined && hit.fixedLaunch > 0) return hit.fixedLaunch;
  const p = Math.min(percent, MAX_PERCENT) / 100;
  const power = hit.baseKnockback + hit.knockbackGrowth * p * (0.6 + hit.damage / 25);
  return scale * power * (200 / (100 + weight));
}

/** `(dirX, dirZ)` is the horizontal hit direction, unit length. */
export function launchVelocity(
  dirX: number, dirZ: number, angleDeg: number, speed: number, out: Vector3,
): Vector3 {
  const angle = (angleDeg * Math.PI) / 180;
  const flat = Math.cos(angle) * speed;
  return out.set(dirX * flat, Math.sin(angle) * speed, dirZ * flat);
}

export function hitstun(speed: number, perSpeed: number, stun = 0): number {
  return speed * perSpeed + stun;
}

export function hitstop(damage: number, base: number, perDamage: number): number {
  return base + damage * perDamage;
}
