/** Collision layers (bit flags). */
export const Layer = {
  WORLD: 0x0001,
  CHARACTER: 0x0002,
  /** Thin props: solid to characters, passed through by the camera and line of sight. */
  CAMERA_IGNORE: 0x0004,
  REMOTE_PLAYER: 0x0008,
} as const;

export const SOLIDS = Layer.WORLD | Layer.CAMERA_IGNORE;

/** Rapier interaction groups: memberships in the high 16 bits, filter in the low 16. */
export function interactionGroups(memberships: number, filter: number): number {
  return ((memberships << 16) | filter) >>> 0;
}
