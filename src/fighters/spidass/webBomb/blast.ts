// The bomb's arithmetic: how damage falls off, and where the shards fly. Pure and repeatable.
import type { Vector3 } from 'three';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
/** Shards leave between these, degrees above horizontal. */
const LOW = 15;
const HIGH = 60;

/** Full at the centre, `edgeFactor` of it at the rim. */
export function blastDamage(
  distance: number, radius: number, centre: number, edgeFactor: number,
): number {
  const t = radius > 0 ? Math.min(1, Math.max(0, distance / radius)) : 0;
  return centre * (1 + (edgeFactor - 1) * t);
}

/** Unit direction of shard `i` of `count`. */
export function shardDirection(i: number, count: number, out: Vector3): Vector3 {
  const azimuth = i * GOLDEN_ANGLE;
  const elevation = ((LOW + ((HIGH - LOW) * (i + 0.5)) / count) * Math.PI) / 180;
  const flat = Math.cos(elevation);
  return out.set(Math.sin(azimuth) * flat, Math.sin(elevation), Math.cos(azimuth) * flat);
}
