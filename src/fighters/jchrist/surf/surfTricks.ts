// Which trick a jump is, and how each moves the board (docs/j-christ-kit.md §10). Pure.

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
