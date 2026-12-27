// The Aww Yeah punch's body (§11), one pose for both of them: J's is F's in a mirror. They bump fists, coil,
// throw themselves into the punch, hold it, then jump for joy. Pure: writes into a pose.
import { MathUtils } from 'three';
import { setJoint, type Pose } from '../../../presentation/pose';
import { legs } from '../../../presentation/poses';
import { stance, torso, type LegLengths } from './body';
import { bump } from './moves';

/** The arms are out from here to `OUT_BY`, as shares of the time to contact. */
export const OUT_FROM = 0.68;
const OUT_BY = 0.97;
/** They come back in over this share of what follows contact, round `cheerAt`. */
export const BACK = [-0.05, 0.05] as const;
/** The jump lasts this share of it, and goes this high (m). */
const JUMP = 0.36;
const HEIGHT = 0.95;

export interface HeroBeat {
  /** How much of each beat he is in, 0..1. */
  bump: number;
  coil: number;
  out: number;
  cheer: number;
  /** For the whole body, as an actor's. */
  hop: number;
  step: number;
  squash: number;
}
export const createHeroBeat = (): HeroBeat => ({ bump: 0, coil: 0, out: 0, cheer: 0, hop: 0, step: 0, squash: 0 });

/** `up` and `down`: progress to contact, and from it to the end. */
export function heroBeat(up: number, down: number, cheerAt: number, b: HeroBeat): void {
  b.bump = bump(up, 0, 0.24, 0.5);
  b.coil = bump(up, 0.34, 0.62, 0.9);
  b.out = MathUtils.smoothstep(up, OUT_FROM, OUT_BY) * (1 - MathUtils.smoothstep(down, cheerAt + BACK[0], cheerAt + BACK[1]));
  b.cheer = MathUtils.smoothstep(down, cheerAt, cheerAt + 0.07) * (1 - MathUtils.smoothstep(down, 0.94, 1));
  const jump = MathUtils.clamp((down - cheerAt - 0.03) / JUMP, 0, 1);
  b.hop = HEIGHT * 4 * jump * (1 - jump);
  b.step = 0.12 * b.bump - 0.3 * b.coil + 0.85 * b.out;
  b.squash = 0.16 * bump(up, 0.7, 0.92, 1.2) * (down > 0 ? 0 : 1) - 0.2 * b.coil - 0.12 * bump(down, 0, 0.05, 0.14)
    - 0.16 * bump(down, cheerAt - 0.05, cheerAt + 0.02, cheerAt + 0.08) + 0.1 * bump(jump, 0, 0.2, 0.6)
    - 0.14 * bump(down, cheerAt + JUMP, cheerAt + JUMP + 0.05, cheerAt + JUMP + 0.12);
}

/** How far the fists fly past where they stop, then ring. */
export function lash(down: number): number {
  return down > 0 && down < 0.3 ? 1 + 0.16 * Math.cos(down * 75) * Math.exp(-down * 17) : 1;
}

/** `s`: 1 punches with the right arm, -1 with the left. The punching arm is aimed by its owner. */
export function heroPose(pose: Pose, b: HeroBeat, s: number, leg: LegLengths, grounded: boolean): void {
  const { bump: meet, coil, out, cheer } = b;
  torso(pose, 0.3 * coil - 0.55 * out + 0.42 * cheer, s * (out - 1.25 * coil - 0.55 * meet), -s * (0.12 * out - 0.16 * meet));
  const arm = s > 0 ? 'R' : 'L', other = s > 0 ? 'L' : 'R';
  setJoint(pose, `upperArm${arm}`, 3 * cheer - 1.05 * coil, 0, s * (0.35 + 0.35 * coil - 0.2 * cheer));
  setJoint(pose, `foreArm${arm}`, 2.1 * coil + 0.3 * (1 - cheer));
  setJoint(pose, `upperArm${other}`, 0.95 * coil - 1.15 * out + 0.55 * cheer, 0, -s * (0.35 + 0.55 * out + 0.75 * cheer));
  setJoint(pose, `foreArm${other}`, 0.5 + 0.8 * coil + 1.1 * out + 1.5 * cheer);
  setJoint(pose, 'head', 0.4 * out + 0.35 * cheer - 0.15 * coil, s * (0.5 * coil - 0.55 * out - 0.45 * meet), 0);
  // The far leg leads the lunge, and its knee comes up in the jump.
  const front = 0.35 * meet + 0.95 * coil + 1.2 * out + 1.7 * cheer, frontKnee = -0.6 * meet - 1.6 * coil - 1.05 * out - 2.1 * cheer;
  const back = 0.35 * meet + 0.85 * coil - 0.95 * out - 0.25 * cheer, backKnee = -0.6 * meet - 1.6 * coil - 0.12 * out - 0.5 * cheer;
  const left = s > 0;
  const thighL = left ? front : back, shinL = left ? frontKnee : backKnee, thighR = left ? back : front, shinR = left ? backKnee : frontKnee;
  if (grounded && cheer < 0.5) stance(pose, leg, thighL, shinL, thighR, shinR, 0.14 + 0.1 * out);
  else legs(pose, thighL, shinL, thighR, shinR);
}
