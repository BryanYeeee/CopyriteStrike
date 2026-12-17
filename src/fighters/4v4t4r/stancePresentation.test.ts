import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createPose, JOINTS, type JointName, type Pose } from '../../presentation/pose';
import { ProceduralRig } from '../../presentation/ProceduralRig';
import { ElementStance, STANCE_POSES } from './elementStances';
import { avatarParts, GOLD } from './look';
import { ELEMENTS, type Element } from './movementProfiles';

const still = { phase: 0, speed: 0, time: 0 };
const angle = (pose: Pose, joint: JointName, axis = 0) => pose.angles[JOINTS.indexOf(joint) * 3 + axis]!;

function idle(element: Element): Pose {
  const pose = createPose();
  STANCE_POSES[element].idle(pose, still);
  return pose;
}

describe('element stances', () => {
  it('gives every element an idle of its own in the arms, legs and torso', () => {
    const joints: JointName[] = ['upperArmL', 'upperArmR', 'foreArmL', 'foreArmR', 'thighL', 'thighR', 'spine'];
    for (const a of ELEMENTS) {
      for (const b of ELEMENTS) {
        if (a >= b) continue;
        let apart = 0;
        for (const joint of joints) {
          for (let k = 0; k < 3; k++) apart += Math.abs(angle(idle(a), joint, k) - angle(idle(b), joint, k));
        }
        expect(apart, `${a} and ${b}`).toBeGreaterThan(1);
      }
    }
  });

  it('turns Earth\'s torso with the stride and swings the opposite fist across the midline', () => {
    const rig = new ProceduralRig(avatarParts(), GOLD);
    const pose = createPose();
    for (const [phase, hand, sign] of [[Math.PI / 2, 'handR', -1], [3 * Math.PI / 2, 'handL', 1]] as const) {
      STANCE_POSES.earth.run(pose, { phase, speed: 6.8, time: 0 });
      // The left leg leads on the first half of the stride, with the right shoulder forward.
      expect(Math.sign(angle(pose, 'spine', 1))).toBe(-sign);
      rig.apply(pose, 1, 1);
      const at = rig.root.worldToLocal(rig.socket(hand, new Vector3()));
      expect(at.x * sign, hand).toBeGreaterThan(0);
      expect(at.z).toBeLessThan(-0.2);
    }
    rig.dispose();
  });

  it('eases from the old stance to the new over a quarter of a second', () => {
    const stance = new ElementStance();
    const pose = createPose();
    const knee = () => angle(pose, 'shinL');
    stance.apply(pose, 'air', 'idle', still, 0, 0.1);
    const air = knee();
    stance.apply(pose, 'earth', 'idle', still, 0, 0.125);
    const earth = angle(idle('earth'), 'shinL');
    expect(knee()).toBeCloseTo((air + earth) / 2);
    stance.apply(pose, 'earth', 'idle', still, 0, 0.125);
    expect(knee()).toBeCloseTo(earth);
  });
});
