// What the rest of F does in each stroke: where both feet are planted, how his hips and shoulders wind
// up and uncoil, and what his free arm is for. Three keys a cut, as data. Pure: writes into a pose.
import { MathUtils } from 'three';
import { setJoint, type Pose } from '../../../presentation/pose';
import type { LegLengths } from './body';
import type { Swing } from './moves';

/** Bend (- folds), twist (+ left), roll, sink (m); each foot's place from under its hip: ahead, out and up
 * (m); his left arm: raised ahead, out to the side, and the elbow (rad). */
type Key = readonly [
  bend: number, twist: number, roll: number, sink: number,
  leftZ: number, leftX: number, leftY: number, rightZ: number, rightX: number, rightY: number,
  arm: number, out: number, elbow: number,
];
interface Cut { readonly wind: Key; readonly hit: Key; readonly follow: Key }

const LAST = 13;
const GUARD: Key = [-0.16, -0.3, 0, 0.07, 0.2, 0.12, 0, -0.18, 0.12, 0, 0.55, 0.3, 1.5];

const CUTS = {
  /** From his right: his free hand measures them, then rips back to his ribs as the front foot stamps down. */
  forehand: {
    wind: [0.14, -1.15, -0.12, 0.16, 0.36, 0.08, 0.2, -0.3, 0.16, 0, 1.5, 0.15, 0.2],
    hit: [-0.36, 0.75, 0.06, 0.27, 0.56, 0.12, 0, -0.52, 0.1, 0.03, -0.75, 0.45, 1.8],
    follow: [-0.3, 1.2, 0.12, 0.2, 0.44, 0.12, 0, -0.2, 0.14, 0.09, -0.85, 1.05, 0.4],
  },
  /** From his left: hugged up behind his own arm, then thrown wide open. */
  backhand: {
    wind: [-0.12, 1.2, 0.14, 0.2, -0.3, 0.14, 0, 0.34, 0.06, 0.2, 1.05, -0.4, 1.7],
    hit: [-0.28, -0.7, -0.06, 0.27, -0.52, 0.12, 0.03, 0.56, 0.1, 0, -0.25, 1.3, 0.1],
    follow: [-0.14, -1.15, -0.12, 0.2, -0.22, 0.14, 0.09, 0.44, 0.12, 0, 0.35, 1.55, 0.45],
  },
  /** Arched right back with a knee up, then folded over it with both feet wide. */
  overhead: {
    wind: [0.52, -0.2, 0, 0, 0.16, 0.06, 0.36, -0.14, 0.1, 0, 2.6, 0.3, 0.9],
    hit: [-0.85, 0.15, 0, 0.34, 0.52, 0.16, 0, -0.42, 0.18, 0.04, -0.5, 0.9, 0.6],
    follow: [-0.98, 0.2, 0, 0.38, 0.52, 0.16, 0, -0.38, 0.18, 0, -0.9, 0.8, 0.9],
  },
  /** Right down to the floor, then up onto his toes. */
  rising: {
    wind: [-0.72, -0.75, -0.1, 0.4, 0.32, 0.16, 0, -0.24, 0.2, 0, 0.9, 0.4, 1.2],
    hit: [0.28, 0.35, 0.08, 0, 0.12, 0.08, 0, -0.22, 0.1, 0.05, -0.85, 0.8, 0.3],
    follow: [0.42, 0.6, 0.12, 0, 0.1, 0.06, 0.24, -0.05, 0.1, 0.02, -0.5, 1.3, 0.4],
  },
  /** Low and tight, then round with a leg and an arm flung out. */
  whirl: {
    wind: [-0.32, -0.9, 0, 0.32, 0.12, -0.02, 0, -0.14, 0.12, 0, 1.2, -0.35, 1.5],
    hit: [-0.32, 0.3, 0, 0.3, 0.5, 0.2, 0, -0.45, 0.32, 0.26, 0.1, 1.5, 0.05],
    follow: [-0.2, 0.7, 0, 0.24, 0.42, 0.18, 0, -0.34, 0.2, 0, -0.6, 1.2, 0.3],
  },
  /** Reaching out for whoever he has hold of, then hauling back with his heels dug in. */
  haul: {
    wind: [-0.4, 0.4, 0, 0.18, 0.5, 0.12, 0, -0.3, 0.14, 0, 1.4, 0, 0.3],
    hit: [0.45, -0.6, 0, 0.3, 0.62, 0.16, 0, -0.12, 0.2, 0, 0.9, 0.1, 1.2],
    follow: [0.1, -0.9, 0, 0.26, 0.5, 0.16, 0, -0.2, 0.2, 0, 0.6, 0.2, 1.4],
  },
} satisfies Record<string, Cut>;

export function cutFor(move: Swing): Cut {
  if (move.whirl) return CUTS.whirl;
  if (move.back < 0) return CUTS.haul;
  const clock = MathUtils.degToRad(move.from), up = Math.sin(clock);
  if (up > 0.9) return CUTS.overhead;
  if (up < -0.9) return CUTS.rising;
  return Math.cos(clock) > 0 ? CUTS.forehand : CUTS.backhand;
}

/** His hips and feet lead the blade; his free arm trails it. */
const lead = (channel: number): number => channel >= 10 ? -0.05 : channel >= 3 ? 0.08 : 0.02;

export class FBody {
  private readonly now = new Float32Array(GUARD);
  private readonly from = new Float32Array(GUARD);
  private readonly end = new Float32Array(LAST);

  /** A new stroke goes on from wherever the last one left him. */
  begin(chained: boolean): void {
    if (chained) this.from.set(this.now);
    else this.from.set(GUARD);
  }

  /** The body at `q` of `move`: 0 start, 1 contact, 2 end. `air`: nothing under his feet, so they tuck. */
  lay(pose: Pose, move: Swing, q: number, leg: LegLengths, air: boolean): void {
    const { now, from, end } = this;
    const { wind, hit, follow } = cutFor(move);
    const high = Math.sin(MathUtils.degToRad(move.from));
    for (let i = 0; i < LAST; i++) {
      const t = q + lead(i);
      end[i] = 0.5 * (follow[i]! + GUARD[i]!);
      now[i] = t < 0.5 ? MathUtils.lerp(from[i]!, wind[i]!, MathUtils.smoothstep(t, 0, 0.42))
        : t < 1 ? MathUtils.lerp(wind[i]!, hit[i]!, ((t - 0.5) / 0.5) ** 1.8)
        : t < 1.4 ? MathUtils.lerp(hit[i]!, follow[i]!, 1 - (1 - (t - 1) / 0.4) ** 2.5)
        : MathUtils.lerp(follow[i]!, end[i]!, MathUtils.smoothstep(t, 1.45, 2));
    }
    // Down with a cut that comes from above, up with one from below; and a heavy sword sinks him.
    const cocked = MathUtils.smoothstep(q, 0, 0.45) * (1 - MathUtils.smoothstep(q, 0.6, 1));
    const cut = MathUtils.smoothstep(q, 0.6, 1) * (1 - MathUtils.smoothstep(q, 1.5, 2));
    now[0]! += 0.24 * high * (cocked - cut);
    const sink = Math.min(0.42, now[3]! + (move.sink ?? 0) * cocked);
    // The back foot stays where it was as he lunges off it.
    const lunge = 0.6 * (move.step ?? 0) * cut;
    const left = now[4]! < now[7]! ? lunge : 0;

    const bend = now[0]!, twist = now[1]!, roll = now[2]!;
    setJoint(pose, 'hips', 0, twist * 0.32);
    setJoint(pose, 'spine', bend * 0.55, twist * 0.32, roll);
    setJoint(pose, 'chest', bend * 0.45, twist * 0.36, roll * 0.5);
    setJoint(pose, 'neck', 0, -twist * 0.4);
    setJoint(pose, 'head', -bend * 0.6, -twist * 0.45, -roll);
    setJoint(pose, 'upperArmL', now[10]!, 0, -now[11]!);
    setJoint(pose, 'foreArmL', now[12]!);
    pose.drop = air ? 0 : sink;
    const tuck = air ? sink + 0.14 : sink;
    plant(pose, 'L', leg, tuck, now[4]! - left, now[5]!, now[6]!);
    plant(pose, 'R', leg, tuck, now[7]! - (lunge - left), now[8]!, now[9]!);
  }
}

/** Bends one leg so its foot is that far ahead of its hip, out to its side and off the floor (m). */
export function plant(pose: Pose, side: 'L' | 'R', [upper, lower]: LegLengths, sink: number, ahead: number, out: number, up: number): void {
  const down = Math.max(0.1, upper + lower - sink - up);
  const straight = Math.hypot(down, out);
  const far = MathUtils.clamp(Math.hypot(straight, ahead), 0.16, 0.999 * (upper + lower));
  const hip = Math.acos(MathUtils.clamp((upper * upper + far * far - lower * lower) / (2 * upper * far), -1, 1));
  const knee = Math.PI - Math.acos(MathUtils.clamp((upper * upper + lower * lower - far * far) / (2 * upper * lower), -1, 1));
  const thigh = Math.atan2(ahead, straight) + hip;
  setJoint(pose, `thigh${side}`, thigh, 0, (side === 'L' ? -1 : 1) * Math.atan2(out, down));
  setJoint(pose, `shin${side}`, -knee);
  // Flat on the floor; its toes hang off it.
  setJoint(pose, `foot${side}`, knee - thigh - 2.2 * Math.min(0.3, up));
}
