// Where Gnashers hang on whoever they have jumped. Pure.
import type { Vector3 } from 'three';
import type { Combatant } from '../../types';

/** Bearing from the victim's facing (rad), and how far up its body the feet go. Back first. */
const SLOTS = [
  { turn: Math.PI, up: 0.42 },
  { turn: 1.7, up: 0.2 },
  { turn: -1.7, up: 0.28 },
  { turn: 0.75, up: 0.02 },
  { turn: -0.7, up: 0.06 },
  { turn: 2.6, up: 0.02 },
  { turn: -2.5, up: 0.5 },
  { turn: 2.3, up: 0.62 },
] as const;
export const PILE_SLOTS = SLOTS.length;
/** How far from the victim's surface a body hangs (m). */
const HANG = 0.26;

/** Puts the clinger's feet for `slot` in `out` and returns the yaw that faces the victim. */
export function clingAt(victim: Combatant, slot: number, out: Vector3): number {
  const { turn, up } = SLOTS[slot]!;
  const yaw = victim.facingYaw + turn;
  const reach = victim.radius + HANG;
  out.set(
    victim.position.x - Math.sin(yaw) * reach,
    victim.position.y + victim.height * up,
    victim.position.z - Math.cos(yaw) * reach,
  );
  return yaw + Math.PI;
}
