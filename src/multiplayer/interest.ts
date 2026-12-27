import type { FighterState } from './protocol';

function distanceSq(a: FighterState, b: FighterState): number {
  const [x, y, z] = a.position;
  return (x - b.position[0]) ** 2 + (y - b.position[1]) ** 2 + (z - b.position[2]) ** 2;
}

/** Zero skips this packet. Otherwise the stride tells the viewer how long to blend. */
export function movementStride(
  previous: FighterState | null, current: FighterState, viewer: FighterState | null, tick: number,
): 0 | 1 | 2 | 4 {
  if (!previous || !viewer) return 1;
  const distance = distanceSq(current, viewer);
  if (distance <= 120 ** 2) return 1;
  // The client suppresses identical snapshots. Always deliver the final resting pose.
  if (current.velocity.every(v => v === 0) || previous.velocity.every(v => v === 0)
    || current.fighter !== previous.fighter || current.form !== previous.form
    || current.state !== previous.state || current.pose !== previous.pose
    || current.grounded !== previous.grounded || !!current.attach !== !!previous.attach
    || current.radius !== previous.radius || current.height !== previous.height
    || distanceSq(current, previous) > 10 ** 2) return 1;
  const stride = distance > 220 ** 2 ? 4 : 2;
  return tick % stride === 0 ? stride : 0;
}
