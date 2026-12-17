import { clearPose, setJoint, type Pose } from '../../../presentation/pose';
import { arms, legs, type PoseInput } from '../../../presentation/poses';

/** Wuji: knees soft, hands floating at the waist, palms down, on a slow breath. */
export function waterIdle(pose: Pose, { time }: PoseInput): void {
  clearPose(pose);
  const breath = Math.sin(time * Math.PI / 2);
  pose.drop = 0.02;
  legs(pose, 0.18, -0.36, 0.18, -0.36, true, 0.1);
  arms(pose, 0.3, 0.3, 0.3, 0.95 + 0.17 * breath);
  setJoint(pose, 'handL', -0.5);
  setJoint(pose, 'handR', -0.5);
  setJoint(pose, 'head', 0.02);
}

/** A soft walk that rolls heel to toe, arms low and loose. */
export function waterRun(pose: Pose, { phase, speed }: PoseInput): void {
  clearPose(pose);
  const a = Math.min(1, speed / 8);
  const s = Math.sin(phase);
  const c = Math.cos(phase);
  legs(
    pose,
    a * 0.65 * s + 0.1, -0.2 - a * 0.85 * Math.max(0, c),
    a * -0.65 * s + 0.1, -0.2 - a * 0.85 * Math.max(0, -c),
  );
  setJoint(pose, 'footL', 0.4 * a * c);
  setJoint(pose, 'footR', -0.4 * a * c);
  arms(pose, -0.45 * a * s, 0.45 * a * s, 0.36, 0.4);
  setJoint(pose, 'spine', -0.06, 0.16 * a * s);
  setJoint(pose, 'head', 0.03, -0.1 * a * s);
  pose.drop = 0.02 + 0.02 * a * Math.abs(c);
}
