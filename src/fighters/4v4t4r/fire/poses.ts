import { clearPose, setJoint, type Pose } from '../../../presentation/pose';
import { arms } from '../../../presentation/poses';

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
