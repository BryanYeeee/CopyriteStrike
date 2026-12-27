import { RX, RZ } from './layout';

export const ZONE_COUNT = 10;
export const ZONE_ANGLE = 2 * Math.PI / ZONE_COUNT;

// Measure angle in the unit disk so all ten sectors cover equal areas of the oval.
// Zone zero straddles the spawn tunnel. Numbering proceeds towards +X.
export function zoneAt(p: { x: number; z: number }): number {
  const angle = Math.atan2(p.x / RX, p.z / RZ);
  return (Math.floor(angle / ZONE_ANGLE + 0.5) + ZONE_COUNT) % ZONE_COUNT;
}

export function canPursue(home: number, zone: number): boolean {
  const gap = Math.abs(home - zone);
  return gap <= 1 || gap === ZONE_COUNT - 1;
}
