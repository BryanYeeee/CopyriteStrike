// The bomb's arithmetic: where the shards fly. Pure and repeatable.
import type { Vector3 } from 'three';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
/** Shards leave between these, degrees above horizontal. */
const LOW = 15;
const HIGH = 60;

/** Unit direction of shard `i` of `count`. */
export function shardDirection(i: number, count: number, out: Vector3): Vector3 {
  const azimuth = i * GOLDEN_ANGLE;
  const elevation = ((LOW + ((HIGH - LOW) * (i + 0.5)) / count) * Math.PI) / 180;
  const flat = Math.cos(elevation);
  return out.set(Math.sin(azimuth) * flat, Math.sin(elevation), Math.cos(azimuth) * flat);
}
