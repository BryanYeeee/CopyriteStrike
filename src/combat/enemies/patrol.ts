import { Vector3 } from 'three';
import { zoneAt } from '../../world/colosseum/zones';
import { BASE_RADIUS, clearSpawn } from './arenaFloor';
import type { Mannequin } from './Mannequin';

export interface Patrol {
  end: Vector3;
  outbound: boolean;
  range: number;
}

// Use a separate deterministic sequence so choosing a route never moves another
// enemy's post or changes an attack roll. Try shorter paths near obstacles.
export function patrolRoute(m: Mannequin): Patrol | undefined {
  const end = new Vector3();
  const length = 10 + (m.index * 7 % 11);
  for (let i = 0; i < 24; i++) {
    const angle = m.index * 1.73 + i * 2.39996323;
    const r = i < 12 ? length : length / 2;
    end.set(m.post.x + r * Math.sin(angle), 0, m.post.z + r * Math.cos(angle));
    if (zoneAt(end) === m.homeZone && clearSpawn(end.x, end.z, m.radius - BASE_RADIUS)) {
      return { end, outbound: true, range: 36 + (m.index * 13 % 17) };
    }
  }
}

export function onPatrol(m: Mannequin, player: Vector3): m is Mannequin & { patrol: Patrol } {
  if (!m.patrol || (m.phase !== 'patrol' && m.phase !== 'return' && m.phase !== 'chase')) return false;
  // A little extra range once engaged stops repeated turnarounds near the alert radius.
  // Measure from home so the fighter can't tow the whole sector away from its posts.
  const range = m.patrol.range + (m.phase === 'chase' ? 16 : 0);
  return (m.post.x - player.x) ** 2 + (m.post.z - player.z) ** 2 > range ** 2;
}
