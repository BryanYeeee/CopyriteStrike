// Which trick a jump is, and how each moves the board (docs/characters/j-christ.md §10). Pure.

export type TrickKind = 'kickflip' | 'ollie' | 'shoveIt' | 'heavenly';

export interface TrickDef {
  readonly kind: TrickKind;
  /** Seconds. */
  readonly duration: number;
}

export const TRICKS: Record<TrickKind, TrickDef> = {
  kickflip: { kind: 'kickflip', duration: 0.5 },
  ollie: { kind: 'ollie', duration: 0.4 },
  shoveIt: { kind: 'shoveIt', duration: 0.45 },
  heavenly: { kind: 'heavenly', duration: 0.75 },
};

/**
 * `airIndex` is 0 for a jump off the ground, then 1, 2, 3 for each air jump since.
 * Past the third, they repeat: ollie, shove-it, heavenly 360, round and round.
 */
export function trickFor(airIndex: number): TrickKind {
  if (airIndex <= 0) return 'kickflip';
  const n = (airIndex - 1) % 3;
  return n === 0 ? 'ollie' : n === 1 ? 'shoveIt' : 'heavenly';
}

export interface TrickPose {
  /** Nose up (rad), turn about the vertical (rad), roll about the long axis (rad). */
  pitch: number;
  yaw: number;
  roll: number;
}

const smooth = (k: number) => k * k * (3 - 2 * k);

/** The board's extra rotation `t` seconds into a trick; zero once it is over. */
export function trickPose(kind: TrickKind, t: number, out: TrickPose): TrickPose {
  const k = Math.min(1, Math.max(0, t / TRICKS[kind].duration));
  out.pitch = out.yaw = out.roll = 0;
  switch (kind) {
    case 'kickflip': out.roll = Math.PI * 2 * smooth(k); break;
    case 'ollie': out.pitch = 0.7 * Math.sin(Math.PI * k) ** 0.7; break;
    case 'shoveIt': out.yaw = Math.PI * smooth(k); break;
    case 'heavenly':
      out.roll = Math.PI * 2 * smooth(k);
      out.yaw = Math.PI * 2 * smooth(k);
      break;
  }
  return out;
}

/** The board's size: 1 as the cross, `boardScale` as the board, blended by the morph (§8). */
export const boardScaleFor = (morph: number, boardScale: number): number =>
  1 + (boardScale - 1) * Math.min(1, Math.max(0, morph));

/** A sprinting ground jump while riding is a backflip; any other jump is a trick. */
export const isBackflip = (sprinting: boolean, airJump: boolean): boolean => sprinting && !airJump;

/** How far he is lifted off the deck `t` seconds into a backflip: 0 at both ends, the full height mid-flip. */
export function backflipLift(t: number, time: number, height: number): number {
  if (time <= 0) return 0;
  const k = Math.min(1, Math.max(0, t / time));
  return height * Math.sin(Math.PI * k);
}

/** The poses a rider keeps the surf stance through, in the air too: no soaring arm-up fall (§8). */
export const SURF_STANCE_POSES: readonly string[] = ['idle', 'run', 'sprint', 'crouch', 'jump', 'fall', 'doubleJump'];

/** The holy ring only flashes around a board, never a cross. */
export const ringAllowed = (morph: number): boolean => morph >= 0.9;
