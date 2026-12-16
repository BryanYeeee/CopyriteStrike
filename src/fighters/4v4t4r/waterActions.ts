import { setJoint, type Pose } from '../../presentation/pose';
import { arms } from '../../presentation/poses';

export function waterSweep(pose: Pose, phase: number): void {
  const reach = 0.5 + 0.5 * Math.cos(phase);
  const turn = Math.sin(phase);
  setJoint(pose, 'spine', -0.18, 0.55 * turn, -0.1 * turn);
  setJoint(pose, 'head', 0.12, -0.45 * turn);
  arms(pose, 0.72 + reach * 0.82 + turn * 0.42, 0.72 + reach * 0.82 - turn * 0.42,
    1.46 - 1.32 * reach, 0.38 - 0.24 * reach);
}

export function bloodGrip(pose: Pose, time: number): void {
  const pulse = Math.sin(time * 6);
  setJoint(pose, 'spine', -0.1, 0.24);
  setJoint(pose, 'head', -0.04, -0.2);
  setJoint(pose, 'upperArmL', 2.3 + pulse * 0.08, 0, -0.42);
  setJoint(pose, 'foreArmL', 0.57, -0.35, 0.28);
  setJoint(pose, 'upperArmR', 1.38, 0, 0.29);
  setJoint(pose, 'foreArmR', 0.26 + 0.15 * pulse, 0.24);
}
