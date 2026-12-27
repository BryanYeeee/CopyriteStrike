import { createPose } from '../../../presentation/pose';
import type { PortraitSubject } from '../../types';
import { makeSuit } from './suitLook';
import { doubleBiceps } from './suitPoses';

/** Flexing, for his card. */
export function suitPortrait(): PortraitSubject {
  const rig = makeSuit(), pose = createPose();
  doubleBiceps(pose, 0);
  rig.apply(pose, 1, 1);
  rig.root.scale.setScalar(1);
  return rig;
}
