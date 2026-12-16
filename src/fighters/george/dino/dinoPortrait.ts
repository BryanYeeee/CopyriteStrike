// The dinosaur's portrait for the HUD: the dinosaur rig in its idle pose.
import { createPose } from '../../../presentation/pose';
import { MODEL_HEIGHT, ProceduralRig } from '../../../presentation/ProceduralRig';
import type { PortraitSubject } from '../../types';
import { DINO_COLORS, DINO_SKELETON, dinoParts } from './dinoLook';
import { GEORGE_DINO_POSES } from './dinoPoses';

export function createDinoPortraitSubject(height: number): PortraitSubject {
  const rig = new ProceduralRig(dinoParts(), DINO_COLORS.plate, DINO_SKELETON);
  const pose = createPose();
  GEORGE_DINO_POSES.idle!(pose, { phase: 0, speed: 0, time: 0 });
  rig.apply(pose, 1, 1);
  rig.root.scale.setScalar(height / MODEL_HEIGHT);
  return rig;
}
