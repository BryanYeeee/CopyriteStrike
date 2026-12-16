import type { ActionDef } from '../../../presentation/ActionLayer';
import { clearPose, setJoint, type Pose } from '../../../presentation/pose';
import { arms, legs } from '../../../presentation/poses';

/** A loose cross-legged float, arms open low. `lean` follows her speed, `look` her climb. */
export function floatPose(pose: Pose, time: number, lean: number, look: number): void {
  clearPose(pose);
  const sway = Math.sin(time * 2) * 0.05;
  pose.pitch = -lean;
  setJoint(pose, 'spine', -0.05 + sway);
  setJoint(pose, 'head', 0.1 + look + lean * 0.6);
  legs(pose, 1.25 + sway, -2.1, 1.05 - sway, -1.9, false, 0.5);
  arms(pose, 0.35 + sway, 0.35 - sway, 1.05, 0.25);
  setJoint(pose, 'handL', -0.5);
  setJoint(pose, 'handR', -0.5);
}

const push = (side: 'L' | 'R'): ActionDef => ({
  mask: 'upper', blendIn: 0.03, blendOut: 0.12,
  pose(pose, t) {
    const k = t < 0.3 ? t / 0.3 : Math.max(0, 1 - (t - 0.3) / 0.7);
    setJoint(pose, 'spine', -0.08, (side === 'L' ? -0.3 : 0.3) * k);
    arms(pose, 0.35, 0.35, 0.9, 0.4);
    setJoint(pose, `upperArm${side}`, 0.35 + 1.2 * k, 0, 0);
    setJoint(pose, `foreArm${side}`, 0.4 * (1 - k));
    setJoint(pose, `hand${side}`, 1.1 * k);
  },
});
export const pushLeft = push('L');
export const pushRight = push('R');

/** Both arms sweeping great circles to call the elements back. */
export function sweepArms(pose: Pose, time: number): void {
  const a = time * 7;
  setJoint(pose, 'upperArmL', 1.4 + Math.sin(a) * 1.1, 0, -0.6 + Math.cos(a) * 0.5);
  setJoint(pose, 'upperArmR', 1.4 - Math.sin(a) * 1.1, 0, 0.6 + Math.cos(a) * 0.5);
  setJoint(pose, 'foreArmL', 0.5);
  setJoint(pose, 'foreArmR', 0.5);
  setJoint(pose, 'spine', -0.05, Math.sin(a) * 0.2);
}
