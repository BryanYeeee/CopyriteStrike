import { clearPose, setJoint, type Pose } from '../../../presentation/pose';
import { arms, legs, POSES, type PoseInput } from '../../../presentation/poses';

/** The wushu crane: left knee to the hip, right leg straight down, fists chambered. */
export function cranePose(pose: Pose): void {
  clearPose(pose);
  setJoint(pose, 'thighL', 1.57);
  setJoint(pose, 'shinL', -1.7);
  setJoint(pose, 'footL', 0.5);
  setJoint(pose, 'footR', -0.5);
  arms(pose, -0.35, -0.35, 0.2, 1.75);
  setJoint(pose, 'spine', -0.05);
  setJoint(pose, 'head', 0.05);
}

/** A boxer's guard: left foot forward, fists at the chin, elbows in, a light bounce. */
export function fireIdle(pose: Pose, { time }: PoseInput): void {
  clearPose(pose);
  pose.drop = 0.06 + 0.015 * Math.sin(time * Math.PI * 2 * 2.2);
  legs(pose, 0.5, -0.55, -0.15, -0.5, true, 0.12);
  setJoint(pose, 'spine', -0.14, -0.32);
  setJoint(pose, 'head', 0.02, 0.32);
  arms(pose, 0.75, 0.6, 0.06, 2.3);
}

/** Leaning into it, closed fists pumping. */
export function fireRun(pose: Pose, input: PoseInput): void {
  clearPose(pose);
  POSES.run(pose, input);
  const a = Math.min(1, input.speed / 8);
  const s = Math.sin(input.phase);
  arms(pose, 0.3 - a * 0.95 * s, 0.3 + a * 0.95 * s, 0.14, 1.8);
  setJoint(pose, 'spine', -0.35, 0.14 * a * s);
  setJoint(pose, 'head', 0.28, -0.1 * a * s);
}
