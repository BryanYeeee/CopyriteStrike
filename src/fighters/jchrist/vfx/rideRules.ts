// When the nimbus ride is on (docs/characters/j-christ.md §4.2). Pure, so it can be tested.
export interface RideState {
  /** The core pose id the motor reports. */
  pose: string;
  speed: number;
  minSpeed: number;
  /** 0..1: how far into the surf stance he is. */
  surfStance: number;
  /** The sword is drawn, or on its way back. */
  swordOut: boolean;
}

/** 1 while he sprints on the ground, fast enough, and nothing else owns his feet. */
export function rideGoal(s: RideState): number {
  if (s.pose !== 'sprint') return 0; // only a real sprint, not just holding forward
  if (s.speed < s.minSpeed || s.surfStance > 0.1 || s.swordOut) return 0;
  return 1;
}

/** Whether a cloud jump grows wings: not on the board, not with the sword. */
export function wingsOnAirJump(riding: boolean, swordOut: boolean): boolean {
  return !riding && !swordOut;
}
