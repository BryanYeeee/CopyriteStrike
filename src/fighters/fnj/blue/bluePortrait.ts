import { Vector3 } from 'three';
import type { PortraitSubject } from '../../types';
import { makeBlueJ } from './body';
import { clear } from './parts';

/** Blue J at rest, turned a little, for his card. */
export function bluePortrait(): PortraitSubject {
  const { rig, pieces } = makeBlueJ();
  rig.root.scale.setScalar(1);
  rig.root.rotation.y = -0.45;
  for (const s of [-1, 1]) rig.aim(s < 0 ? 'upperArmL' : 'upperArmR', new Vector3(s * 0.4, -1, 0), 1);
  return { root: rig.root, dispose() { for (const piece of pieces) clear(piece); rig.dispose(); } };
}
