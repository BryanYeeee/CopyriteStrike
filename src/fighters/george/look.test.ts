import { Box3, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { createPose } from '../../presentation/pose';
import { createGeorgeRig, PIG_CONTACTS } from './look';
import { GEORGE_POSES } from './poses';

it('keeps George’s original leg lengths', () => {
  const rig = createGeorgeRig();
  try {
    const hip = rig.jointPosition('thighL', new Vector3());
    const knee = rig.jointPosition('shinL', new Vector3());
    const ankle = rig.jointPosition('footL', new Vector3());
    expect(hip.distanceTo(knee)).toBeCloseTo(0.45);
    expect(knee.distanceTo(ankle)).toBeCloseTo(0.43);
  } finally {
    rig.dispose();
  }
});

it('keeps the pig on the floor in grounded poses', () => {
  const rig = createGeorgeRig();
  try {
    for (const name of ['idle', 'slide', 'crouch', 'roll']) {
      const pose = createPose();
      GEORGE_POSES[name]!(pose, { phase: 0, speed: 0, time: 0 });
      const steps = name === 'roll' ? 24 : 1;
      for (let i = 0; i < steps; i++) {
        rig.spin.setFromAxisAngle(new Vector3(-1, 0, 0), 2 * Math.PI * i / steps);
        rig.apply(pose, 1, 1);
        if (name === 'roll') rig.settle(PIG_CONTACTS, true);
        rig.root.updateMatrixWorld(true);
        const bounds = new Box3().setFromObject(rig.root, true);
        // The roll uses a few contact points to approximate the full skinned mesh.
        expect(Math.abs(bounds.min.y), `${name} frame ${i}`).toBeLessThan(0.025);
      }
    }
  } finally {
    rig.dispose();
  }
});
