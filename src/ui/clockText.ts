/** Seconds as minutes and two-digit seconds, "6:42". Pure. */
export function clockText(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds + 1e-6)); // summed tick times fall a hair short
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
