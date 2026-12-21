// Which way a dodge goes, read against the camera (docs/characters/m-man.md §6.5). Pure.

export type DodgeDirection = 'forward' | 'back' | 'left' | 'right';

/** How far the stick must lean back or aside before it counts, as a share of the move. */
const LEAN = 0.35;

/**
 * S, A and D beat W, so he can keep running forward and still dodge the other ways. Back beats
 * the sides. `keys` are the held keys; the wish direction covers a stick.
 */
export function dodgeDirection(
  wishX: number, wishZ: number, wishMag: number, cameraYaw: number,
  keys: Readonly<{ back: boolean; left: boolean; right: boolean }>,
): DodgeDirection {
  const sin = Math.sin(cameraYaw);
  const cos = Math.cos(cameraYaw);
  const ahead = wishMag === 0 ? 0 : -wishX * sin - wishZ * cos;
  const right = wishMag === 0 ? 0 : wishX * cos - wishZ * sin;
  if (keys.back || ahead < -LEAN) return 'back';
  if ((keys.right && !keys.left) || right > LEAN) return 'right';
  if ((keys.left && !keys.right) || right < -LEAN) return 'left';
  return 'forward';
}
