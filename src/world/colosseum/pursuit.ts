import type { Vector3 } from 'three';
import { columns, GATE, TOWER } from './layout';

const obstacles = [
  ...columns.map(({ x, z, r }) => ({ x, z, margin: r * 2 + 3 })),
  { ...TOWER, margin: TOWER.r + 4 },
];

/** Funnel combatants through the doors, then steer around the nearest plinth. */
export function closeDistance(from: Vector3, target: Vector3, out: Vector3) {
  const leaving = Math.abs(from.z) > GATE - 7;
  const entering = Math.abs(target.z) > GATE;
  const x = leaving ? Math.max(-7, Math.min(7, from.x)) : entering ? 0 : target.x;
  const z = leaving ? Math.sign(from.z) * (GATE - 12) : entering ? Math.sign(target.z) * GATE : target.z;
  out.set(x - from.x, 0, z - from.z);
  if (leaving) return;
  let closest = Math.min(32, out.length());
  out.normalize();
  let turn = 0;
  for (const pillar of obstacles) {
    const dx = pillar.x - from.x,
      dz = pillar.z - from.z;
    const along = dx * out.x + dz * out.z;
    if (along < 0 || along >= closest) continue;
    const lateral = dx * out.z - dz * out.x;
    const margin = pillar.margin;
    if (Math.abs(lateral) > margin) continue;
    closest = along;
    turn = ((lateral > 0 ? -1 : 1) * (margin - Math.abs(lateral))) / Math.max(1, along - 4);
  }
  out.set(out.x + turn * out.z, 0, out.z - turn * out.x);
}
