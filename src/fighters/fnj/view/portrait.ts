import { Group } from 'three';
import { createPose } from '../../../presentation/pose';
import { POSES } from '../../../presentation/poses';
import type { PortraitSubject } from '../../types';
import { SIZE } from '../duo/formation';
import { makeF, makeJ } from './look';
import { swordArm } from './poses';
import { SwordView } from './SwordView';

/** Both faces in one frame: J leans in beside F's free arm. */
export function duoPortrait(): PortraitSubject {
  const root = new Group(), f = makeF(), j = makeJ();
  const blade = new SwordView();
  f.mount('handR', blade);
  const pose = createPose();
  POSES.idle(pose, { phase: 0, speed: 0, time: 0 });
  j.apply(pose, 1, 1);
  swordArm(pose, 0, 0);
  f.apply(pose, 1, 1);
  f.root.position.x = 0.255 * SIZE;
  f.root.rotation.y = -0.22;
  j.root.position.set(-0.09, 0.43, -0.21).multiplyScalar(SIZE);
  j.root.rotation.y = -0.38;
  root.add(f.root, j.root);
  root.scale.setScalar(1 / SIZE); // the frame was composed at that size
  return { root, dispose() { blade.dispose(); f.dispose(); j.dispose(); } };
}
