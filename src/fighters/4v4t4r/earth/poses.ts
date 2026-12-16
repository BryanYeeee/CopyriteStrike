import { clearPose, setJoint, type Pose } from '../../../presentation/pose';
import { arms, legs, type PoseInput } from '../../../presentation/poses';

/** Ma bu: a low horse stance, knees pushed out, fists chambered at the hips. */
export function earthIdle(pose: Pose, { time }: PoseInput): void {
  clearPose(pose);
  const breath = Math.sin(time * 1.4);
  pose.drop = 0.18 + 0.012 * breath;
  legs(pose, 0.62, -1.18, 0.62, -1.18, true, 0.34);
  arms(pose, -0.45, -0.45, 0.24, 1.95);
  setJoint(pose, 'spine', -0.04 + 0.03 * breath);
}

/** Low and heavy: the torso squares to each step and the opposite fist crosses the chest. */
export function earthRun(pose: Pose, { phase, speed }: PoseInput): void {
  clearPose(pose);
  const a = Math.min(1, speed / 6.8);
  const s = Math.sin(phase);
  const c = Math.cos(phase);
  legs(
    pose,
    0.45 + a * 0.7 * s, -0.75 - a * 0.9 * Math.max(0, c),
    0.45 - a * 0.7 * s, -0.75 - a * 0.9 * Math.max(0, -c),
    false, 0.12,
  );
  // `lead` is positive while the left leg is forward, when the right fist crosses.
  for (const [side, sign, lead] of [['R', 1, a * s], ['L', -1, -a * s]] as const) {
    const cross = Math.max(0, lead);
    setJoint(pose, `upperArm${side}`, 0.1 + 0.95 * lead, sign * 0.75 * cross, sign * (0.25 - 0.6 * cross));
    setJoint(pose, `foreArm${side}`, 1.57);
  }
  setJoint(pose, 'spine', -0.16, 0.5 * a * s);
  setJoint(pose, 'head', 0.1, -0.45 * a * s);
  pose.drop = 0.06 + 0.02 * a * Math.abs(c);
}
