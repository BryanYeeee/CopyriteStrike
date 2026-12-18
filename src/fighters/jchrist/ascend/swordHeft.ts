// What makes the sword feel heavy (presentation only): the whole body coils back and rises on
// the windup, then crashes forward and down at contact, and drags out of it. Pure, so tested.
import { clamp } from '../../../core/math';

/** Body offsets for a stroke: whole-body pitch (negative = forward), sink in m, spine bend (rad). */
export interface Heft {
  pitch: number;
  drop: number;
  bend: number;
}

/** Per stroke: how far back the coil goes, how far forward the crash, how deep he sinks. */
const BACK = [0.28, 0.28, 0.5, 0.2] as const;
const FORWARD = [0.34, 0.34, 0.72, 0.5] as const;
const SINK = [0.12, 0.12, 0.42, 0.3] as const;
/** Up on the toes before the slam. */
const RISE = [0, 0, 0.1, 0] as const;

function ease(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

/**
 * The stroke's clock, bent so the windup is slow and the cut arrives fast, and the body hangs a
 * moment at contact before it lets go. Contact stays at 0.5 and the end stays at 1.
 */
export function heavyPhase(stroke: number, p: number): number {
  const slam = stroke === 3;
  const k = clamp(p, 0, 1);
  if (k <= 0.5) return 0.5 * Math.pow(k / 0.5, slam ? 2.1 : 1.5);
  const hold = slam ? 0.1 : 0.05;
  const stuck = slam ? 0.12 : 0.15;
  if (k <= 0.5 + hold) return 0.5 + stuck * (k - 0.5);
  const at = 0.5 + stuck * hold;
  return at + ((k - 0.5 - hold) / (0.5 - hold)) * (1 - at);
}

export function heft(out: Heft, stroke: number, phase: number, recovery: number): Heft {
  const i = clamp(stroke, 1, 4) - 1;
  const wind = ease(phase / 0.42) * (1 - ease((phase - 0.4) / 0.12));
  // The crash lands at contact and fades only slowly through the drag back to guard.
  const crash = ease((phase - 0.4) / 0.14) * (1 - ease(recovery));
  out.pitch = BACK[i]! * wind - FORWARD[i]! * crash;
  out.drop = SINK[i]! * crash - RISE[i]! * wind;
  out.bend = 0.5 * crash + 0.15 * wind;
  return out;
}
