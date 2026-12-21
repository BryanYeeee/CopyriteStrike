// Which way a dodge goes, read against the camera (docs/characters/m-man.md §6.5). Pure.

export type DodgeDirection = 'forward' | 'back' | 'left' | 'right';

/** Within 45° of the camera's forward (or no input) is forward; beyond 135° is back. */
export function dodgeDirection(
  wishX: number, wishZ: number, wishMag: number, cameraYaw: number,
): DodgeDirection {
  if (wishMag === 0) return 'forward';
  const sin = Math.sin(cameraYaw);
  const cos = Math.cos(cameraYaw);
  const ahead = -wishX * sin - wishZ * cos;
  const right = wishX * cos - wishZ * sin;
  if (ahead >= Math.abs(right) - 1e-6) return 'forward';
  if (-ahead >= Math.abs(right) - 1e-6) return 'back';
  return right > 0 ? 'right' : 'left';
}
