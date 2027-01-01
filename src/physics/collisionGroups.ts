/** Collision layers (bit flags). */
export const Layer = {
  WORLD: 0x0001,
  CHARACTER: 0x0002,
  /** Thin props: solid to characters, passed through by the camera and line of sight. */
  CAMERA_IGNORE: 0x0004,
  REMOTE_PLAYER: 0x0008,
  /** A giant's body: stops characters, shots and the camera. Sight lines to its parts pass through. */
  CREATURE: 0x0010,
  /** The same body while the player rides it: nothing is stopped, but it can still be found by asking. */
  RIDDEN: 0x0020,
} as const;

export const SOLIDS = Layer.WORLD | Layer.CAMERA_IGNORE;
/** What a character stands on and runs into. */
export const FOOTING = SOLIDS | Layer.CREATURE;
/** A giant's body, ridden or not. */
export const BACK = Layer.CREATURE | Layer.RIDDEN;

/** Rapier interaction groups: memberships in the high 16 bits, filter in the low 16. */
export function interactionGroups(memberships: number, filter: number): number {
  return ((memberships << 16) | filter) >>> 0;
}
