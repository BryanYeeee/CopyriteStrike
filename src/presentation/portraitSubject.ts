import { MODEL_HEIGHT, ProceduralRig, type RigPart } from './ProceduralRig';
import { createPose } from './pose';
import { POSES } from './poses';

export function createPortraitSubject(
  parts: RigPart[],
  glowColor: number,
  height: number,
): ProceduralRig {
  const rig = new ProceduralRig(parts, glowColor);
  const pose = createPose();
  POSES.idle(pose, { phase: 0, speed: 0, time: 0 });
  rig.apply(pose, 1, 1);
  rig.root.scale.setScalar(height / MODEL_HEIGHT);
  return rig;
}
