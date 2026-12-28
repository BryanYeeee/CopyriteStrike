import type { Vector3 } from 'three';
import { RZ } from '../../world/colosseum/layout';
import { BASE_RADIUS, clearSpawn } from './arenaFloor';
import type { Mannequin } from './Mannequin';

const DIRECTIONS = 18;
const STEP = 2;

/**
 * The nearest open sand to a point `distance` ahead: straight on first, then fanning out to
 * either side, then farther away. From the gate tunnel that reaches the edge of the arena.
 */
export function spawnAhead(
  from: Vector3, yaw: number, distance: number, scale: number,
  members: readonly Mannequin[], out: Vector3,
): boolean {
  const pad = BASE_RADIUS * (scale - 1);
  for (let r = distance; r < distance + 2 * RZ; r += STEP) {
    for (let i = 0; i < DIRECTIONS; i++) {
      const turn = Math.ceil(i / 2) * (i % 2 ? 1 : -1) * (2 * Math.PI / DIRECTIONS);
      out.set(from.x - Math.sin(yaw + turn) * r, 0, from.z - Math.cos(yaw + turn) * r);
      if (clearSpawn(out.x, out.z, pad) && !occupied(out, scale, members)) return true;
    }
  }
  return false;
}

function occupied(p: Vector3, scale: number, members: readonly Mannequin[]): boolean {
  for (const m of members) {
    if (m.retired) continue;
    const spacing = 0.475 * (scale + m.scale); // as the crowd keeps between bodies
    if ((p.x - m.position.x) ** 2 + (p.z - m.position.z) ** 2 < spacing ** 2) return true;
  }
  return false;
}
