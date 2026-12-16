// The dash's pure math (docs/characters/george-pig.md §9).
import type { Vector3 } from 'three';
import { clamp } from '../../../core/math';

/** The camera's forward with its pitch clamped to [min, max] radians. */
export function clampedForward(forward: Vector3, minPitch: number, maxPitch: number, out: Vector3): Vector3 {
  const flat = Math.hypot(forward.x, forward.z);
  if (flat < 1e-6) return out.set(0, clamp(Math.sign(forward.y) * Math.PI / 2, minPitch, maxPitch) > 0 ? 1 : -1, 0);
  const pitch = clamp(Math.atan2(forward.y, flat), minPitch, maxPitch);
  const c = Math.cos(pitch);
  return out.set((forward.x / flat) * c, Math.sin(pitch), (forward.z / flat) * c);
}

/** Turns unit `dir` toward unit `target` by at most `maxRad`, staying unit. */
export function steerToward(dir: Vector3, target: Vector3, maxRad: number): Vector3 {
  const dot = clamp(dir.dot(target), -1, 1);
  const angle = Math.acos(dot);
  if (angle <= maxRad || angle < 1e-6) return dir.copy(target);
  const k = maxRad / angle;
  // Slerp by k: a rotation of exactly maxRad.
  const s = Math.sin(angle);
  const a = Math.sin((1 - k) * angle) / s;
  const b = Math.sin(k * angle) / s;
  return dir.set(
    dir.x * a + target.x * b, dir.y * a + target.y * b, dir.z * a + target.z * b,
  ).normalize();
}

/** The jet's speed: linear from start to end over the duration. */
export function jetSpeed(start: number, end: number, t: number, duration: number): number {
  return start + (end - start) * clamp(duration > 0 ? t / duration : 1, 0, 1);
}
