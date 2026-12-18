// Hand offsets use the turning shoulder frame. Bearing stays relative to the attack direction.
import { clamp, lerp } from '../../../core/math';
import { addJoint, setJoint, type Pose } from '../../../presentation/pose';
import { chopStride } from './HolySword';

export class SwordPose {
  stride = 0;
  knee = 0;

  constructor(
    public bearing = -2.24, public lift = 0.93, public roll = 0.55,
    public x = -0.085, public y = -0.08, public z = -0.41,
    public twist = 0, public pitch = 0, public bend = 0, public stance = 0,
  ) {}

  blend(a: SwordPose, b: SwordPose, t: number): void {
    this.bearing = lerp(a.bearing, b.bearing, t);
    this.lift = lerp(a.lift, b.lift, t);
    this.roll = lerp(a.roll, b.roll, t);
    this.x = lerp(a.x, b.x, t);
    this.y = lerp(a.y, b.y, t);
    this.z = lerp(a.z, b.z, t);
    this.twist = lerp(a.twist, b.twist, t);
    this.pitch = lerp(a.pitch, b.pitch, t);
    this.bend = lerp(a.bend, b.bend, t);
    this.stride = lerp(a.stride, b.stride, t);
    this.knee = lerp(a.knee, b.knee, t);
    this.stance = lerp(a.stance, b.stance, t);
  }
}

export const GUARD = new SwordPose();
/** Sprint carry: both hands at the right hip, the blade back and down on his right, leaning forward and twisted right. */
export const CARRY = new SwordPose(2.5, -0.95, 0.35, 0.42, -0.62, -0.12, -0.4, -0.55, 0.12, 0);
/** Air charge: both hands up behind his head, the sword fully behind his back pointing down, back arched. */
export const CHARGE = new SwordPose(Math.PI, -1.25, 0.99, 0.02, 0.72, 0.3, 0, 0.5, 0, 0);
/** Holy Slam dive: the sword held vertical in front of him, point down, head down. */
export const SLAM_DIVE = new SwordPose(0, -1.4, 0.2, 0, 0.25, -0.55, 0, -0.5, 0.1, 0);
/** Holy Slam kneel: the point driven into the ground in front, both hands on the hilt, head bowed. */
export const SLAM_KNEEL = new SwordPose(0, -1.45, 0.2, 0, -0.1, -0.5, 0, -0.5, 0.2, 0);
/** Throw windup: both hands cock the sword back over the right shoulder like a javelin. */
export const THROW = new SwordPose(2.9, 0.55, 0.2, 0.25, 0.3, 0.1, -0.7, 0.2, 0.1, 0);
export const SPIN = new SwordPose(0, 0, 0, 0, 0, -0.47, 0, -0.13, 0.36, 0);
// Coil, then catch the weight on the opposite side. The reverse cut starts low.
const LOAD = [
  new SwordPose(-2.38, 0.74, 0.51, -0.11, 0.3, -0.42, 1.78, 0.1, 0.6, 1),
  new SwordPose(2.36, -0.19, 0.34, 0.12, -0.16, -0.42, -1.67, -0.28, 0.56, 1),
  new SwordPose(-0.48, 2.4, 1.23, 0.05, 0.7, -0.28, 0.76, 0.3, 0.12, 1),
  // 4, the sprint uppercut: from the low carry behind his right, deep into a lunge...
  new SwordPose(2.45, -1.0, 0.35, 0.4, -0.55, -0.15, -0.55, -0.6, 0.65, 1),
];
const FINISH = [
  new SwordPose(2.21, -0.3, 0.32, 0.14, -0.2, -0.43, -1.7, -0.4, 0.72, 1),
  new SwordPose(-2.18, 0.72, 0.52, -0.13, 0.23, -0.44, 1.54, 0.04, 0.35, 1),
  new SwordPose(0.23, -0.31, 1.22, -0.09, -0.16, -0.49, -0.52, -0.65, 0.88, 1),
  // ... and up and through in front of him, the body unwound and rising.
  new SwordPose(0.35, 1.3, 0.5, 0.05, 0.15, -0.5, 0.85, 0.35, 0.3, 1),
];
/** The LMB air strike is the ground combo's third stroke: loaded overhead, then slammed flat in front. */
export const STRIKE_FINISH = FINISH[2]!;

/**
 * The air strike: the blade swings in one vertical plane, from behind his back up over his head and
 * down in front, never out to the side. `u` 0 is the charge pose, 1 the third stroke's finish.
 * The pose is `from` with the blade direction replaced by the arc and everything else eased to the finish.
 */
export function overTheTop(out: SwordPose, from: SwordPose, u: number): void {
  const e = ease(u);
  out.blend(from, STRIKE_FINISH, e);
  const start = Math.PI - from.lift; // behind and below: past the horizontal on the back side
  const end = STRIKE_FINISH.lift;
  const phi = lerp(start, end, e);
  out.lift = Math.asin(clamp(Math.sin(phi), -1, 1));
  out.bearing = Math.cos(phi) >= 0 ? STRIKE_FINISH.bearing : Math.PI;
}

function ease(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

/** Phase 0.5 is contact in HolySword. Recovery is interruptible from the current pose. */
export function sampleSwing(out: SwordPose, from: SwordPose, stroke: number, phase: number, recovery: number): void {
  const load = LOAD[stroke - 1]!;
  const finish = FINISH[stroke - 1]!;
  const slam = stroke === 3;
  const windup = ease(phase / (slam ? 0.29 : 0.235));
  out.blend(from, load, windup);
  // Alternate the lead leg. The foot lands as the body reaches the end of the step.
  const lead = stroke === 2 ? 1 : -1;
  const stride = chopStride(phase);
  out.stride = lerp(from.stride, lead, stride);
  out.knee = stride > 0 && stride < 1 ? lead * 4 * stride * (1 - stride) : 0;
  // Lift over the shoulder when starting a new sequence from the opposite side.
  if (Math.abs(from.bearing - load.bearing) > Math.PI) out.lift += 1.1 * Math.sin(Math.PI * windup);

  // The shoulders unwind first. Extend the arms through contact, then draw them in to brake.
  const body = ease((phase - 0.16) / 0.51);
  const hands = ease((phase - 0.20) / 0.48);
  const blade = slam ? ease((phase - 0.29) / 0.265) : ease((phase - 0.19) / 0.62);
  out.twist = lerp(out.twist, finish.twist, body);
  out.pitch = lerp(out.pitch, finish.pitch, body);
  out.bend = lerp(out.bend, finish.bend, ease((phase - 0.29) / 0.36));
  out.x = lerp(out.x, finish.x, hands);
  out.y = lerp(out.y, finish.y, hands);
  out.z = lerp(out.z, finish.z, hands) - (slam ? 0.12 : 0.15) * Math.sin(Math.PI * hands);
  out.bearing = lerp(out.bearing, finish.bearing, blade);
  out.lift = lerp(out.lift, finish.lift, blade);
  out.roll = lerp(out.roll, finish.roll, blade);
  if (slam) {
    // A short recoil after the downward stop, then let the point settle near the ground.
    out.lift += 0.075 * Math.sin(Math.PI * ease((phase - 0.555) / 0.25));
    out.bearing -= 0.15 * Math.sin(Math.PI * blade);
    out.bend += 0.08 * Math.sin(Math.PI * ease((phase - 0.43) / 0.51));
  } else {
    out.lift -= (stroke === 1 ? 0.265 : 0.26) * Math.sin(Math.PI * blade);
    // Let the tip travel a little farther than the hands before the next windup.
    out.bearing += (stroke === 1 ? 0.13 : -0.13) * Math.sin(Math.PI * ease((phase - 0.64) / 0.36));
  }
  if (recovery > 0) {
    const t = ease(recovery);
    out.blend(finish, GUARD, t);
    out.stride = lead * (1 - t);
    // Bring a low right finish up and over, clear of the target.
    if (stroke === 1) out.lift += 1.09 * Math.sin(Math.PI * t);
  }
}

/** Keep the gaze on the target while the torso turns. Only plant the legs at rest. */
export function brace(pose: Pose, sword: SwordPose, planted: boolean): void {
  const { pitch, twist, bend, stance } = sword;
  // Pivot through the pelvis. Preserve the locomotion cycle when moving.
  const pivot = planted ? twist * 0.52 : 0;
  const upper = twist - pivot;
  if (planted) setJoint(pose, 'hips', 0, pivot);
  setJoint(pose, 'spine', pitch * 0.55, upper * 0.4);
  setJoint(pose, 'chest', pitch * 0.45, upper * 0.6, -0.12 * twist);
  setJoint(pose, 'head', -pitch * 0.75, -twist * 0.56, 0.1 * twist);
  addJoint(pose, 'scarf1', -0.55 * bend);
  if (!planted) return;
  // Counter the hip turn so the feet stay wide and the knees track over them.
  const step = 0.23 * sword.stride + 0.33 * pivot;
  const left = bend + 0.38 * Math.max(0, sword.knee);
  const right = bend + 0.38 * Math.max(0, -sword.knee);
  const spread = 0.05 + 0.22 * stance;
  pose.drop += 0.88 * (1 - Math.cos(bend) * Math.cos(step) * Math.cos(spread));
  setJoint(pose, 'thighL', left + step, 0, -spread);
  setJoint(pose, 'thighR', right - step, 0, spread);
  setJoint(pose, 'shinL', -2 * left);
  setJoint(pose, 'shinR', -2 * right);
  setJoint(pose, 'footL', left - step, 0, spread);
  setJoint(pose, 'footR', right + step, 0, -spread);
}
