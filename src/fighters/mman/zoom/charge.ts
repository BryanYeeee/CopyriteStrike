// The accel phase's curves (docs/characters/m-man.md §8.5). Pure.

/** Speed `time` seconds into the accel phase: from cruise toward `max`. */
export const speedAt = (time: number, cruise: number, max: number, tau: number): number =>
  cruise + Math.max(0, max - cruise) * (1 - Math.exp(-Math.max(0, time) / tau));

/** How big the charged punch is: grows for ever, ever more slowly. */
export const chargeAt = (time: number, gain: number, half: number): number =>
  1 + gain * Math.log1p(Math.max(0, time) / half);

export const endlagFor = (m: number, base: number, max: number): number =>
  Math.min(base * Math.sqrt(m), max);

export const hitstopFor = (m: number, base: number, max: number): number => Math.min(base * m, max);

/** How long he drifts out of a zoom: longer the faster he was going. */
export const driftFor = (
  speed: number, cruise: number, drift: number, perSpeed: number, max: number,
): number => Math.min(drift + perSpeed * Math.max(0, speed - cruise), Math.max(drift, max));
