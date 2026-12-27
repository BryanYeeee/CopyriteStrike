import { MathUtils } from 'three';
import { JOINTS, setJoint, type Pose } from '../../../presentation/pose';

const SPINE = JOINTS.indexOf('spine') * 3;
const CHEST = JOINTS.indexOf('chest') * 3;

/** F's sword arm: blade upright at `weight` 0, cutting across the body with `swing` at 1. */
export function swordArm(pose: Pose, swing: number, weight: number): void {
  // Counter the torso lean, bend the elbow and turn the wrist back by
  // the shoulder's outward angle so the blade points straight up.
  const lean = pose.pitch + pose.angles[SPINE]! + pose.angles[CHEST]!;
  const spread = 0.3;
  const sweep = MathUtils.lerp(spread, 1.35 - 2.95 * swing, weight);
  setJoint(pose, 'upperArmR', MathUtils.lerp(-lean, 1.46, weight), 0, sweep);
  setJoint(pose, 'foreArmR', Math.PI / 2 * (1 - weight));
  setJoint(pose, 'handR', -1.49 * weight, -spread * (1 - weight));
  if (weight > 0) {
    setJoint(pose, 'chest', -0.06 * weight, (swing - 0.5) * weight, 0.22 * weight);
    setJoint(pose, 'upperArmL', -0.38, 0, -0.58);
  }
}
