import type { ActionDef } from '../../presentation/ActionLayer';
import { setJoint, type Pose } from '../../presentation/pose';

/** Draw the fan back and bring the other hand forward to guide the shot. */
export function gather(pose: Pose, time: number): void {
  setJoint(pose, 'spine', -0.12, -0.38);
  setJoint(pose, 'head', 0.08, 0.34);
  setJoint(pose, 'upperArmR', -0.36, 0, 0.64);
  setJoint(pose, 'foreArmR', 1.86 + Math.sin(time * 6) * 0.07);
  setJoint(pose, 'upperArmL', 1.03, 0, -0.48);
  setJoint(pose, 'foreArmL', 0.38);
}

export const fireActions = {
  // Drive through the shoulder, then let the wrist follow through.
  strike: {
    mask: 'upper', blendIn: 0.018, blendOut: 0.15,
    pose(pose, t) {
      const reach = Math.sin(Math.min(1, t * 3) * Math.PI / 2);
      setJoint(pose, 'spine', -0.21, 0.37 * reach);
      setJoint(pose, 'head', 0.16, -0.34 * reach);
      setJoint(pose, 'upperArmR', 1.56 + 0.26 * reach, -0.28, 0.48 * (1 - reach));
      setJoint(pose, 'foreArmR', 0.5 * (1 - reach));
      setJoint(pose, 'handR', -0.36 * reach);
      setJoint(pose, 'upperArmL', -0.6, 0, -0.42);
      setJoint(pose, 'foreArmL', 1.42);
    },
  },
  // A longer, braced two-arm extension for lightning.
  discharge: {
    mask: 'upper', blendIn: 0.015, blendOut: 0.14,
    pose(pose, t) {
      setJoint(pose, 'spine', -0.32 + 0.12 * t, 0.16);
      setJoint(pose, 'head', 0.2, -0.16);
      setJoint(pose, 'upperArmR', 1.88, -0.07);
      setJoint(pose, 'foreArmR', 0.04);
      setJoint(pose, 'upperArmL', 1.22, -0.6, -0.18);
      setJoint(pose, 'foreArmL', 0.97);
    },
  },
  sweep: {
    mask: 'upper', blendIn: 0.055, blendOut: 0.2,
    pose(pose, t) {
      const arc = Math.sin(Math.min(1, t * 1.62) * Math.PI / 2);
      setJoint(pose, 'spine', -0.23 + 0.39 * arc, -0.62 + 1.13 * arc);
      setJoint(pose, 'head', 0.13 - 0.2 * arc, 0.43 - 0.87 * arc);
      setJoint(pose, 'upperArmR', 1.24, 0, -0.32 + 1.94 * arc);
      setJoint(pose, 'upperArmL', 1.24, 0, 0.32 - 1.94 * arc);
      setJoint(pose, 'foreArmR', 1.16 - arc);
      setJoint(pose, 'foreArmL', 1.16 - arc);
    },
  },
} satisfies Record<string, ActionDef>;
