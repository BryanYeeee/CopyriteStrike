// Pure helpers. Hot paths reuse module-scope scratch objects instead of allocating:
//   const _wish = new Vector3();  // then _wish.set(...) inside the tick

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Frame-rate independent exponential smoothing toward a target. */
export function damp(current: number, target: number, sharpness: number, dt: number): number {
  return target + (current - target) * Math.exp(-sharpness * dt);
}

export function moveToward(current: number, target: number, maxDelta: number): number {
  if (Math.abs(target - current) <= maxDelta) return target;
  return current + Math.sign(target - current) * maxDelta;
}

/** Wraps an angle in radians to (-PI, PI]. */
export function wrapAngle(angle: number): number {
  const tau = Math.PI * 2;
  const wrapped = angle - tau * Math.floor((angle + Math.PI) / tau);
  return wrapped === -Math.PI ? Math.PI : wrapped;
}

/** Shortest signed rotation (radians) that takes `from` to `to`. */
export function angleDelta(from: number, to: number): number {
  return wrapAngle(to - from);
}
