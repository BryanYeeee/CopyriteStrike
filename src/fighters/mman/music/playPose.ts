// Playing (docs/characters/m-man.md §12): upright, swaying and bouncing on the beat, the left hand
// up the neck and the right strumming, with a windmill every fourth beat. Presentation only.
import { MathUtils } from 'three';
import { clearPose, setJoint, type Pose } from '../../../presentation/pose';

/** `beats` since he started; `moving` adds a little shuffle. */
export function playPose(pose: Pose, beats: number, moving: boolean): void {
  clearPose(pose);
  const sway = Math.sin(beats * Math.PI);
  const bounce = Math.abs(Math.sin(beats * Math.PI));
  const bar = beats % 4;
  setJoint(pose, 'hips', 0, 0.1 * sway, 0.08 * sway);
  setJoint(pose, 'spine', 0.05, 0, -0.14 * sway);
  setJoint(pose, 'chest', 0.08, -0.12 * sway, -0.1 * sway);
  setJoint(pose, 'head', -0.25 * bounce + 0.1, 0, 0.18 * sway);
  // Fingering up the neck.
  setJoint(pose, 'upperArmL', 0.7, 0, -0.75);
  setJoint(pose, 'foreArmL', 1.15 + 0.12 * Math.sin(beats * Math.PI * 4), 0, -0.3);
  if (bar >= 3) {
    // The windmill: one whole turn of the right arm over the beat.
    const turn = MathUtils.smoothstep(bar - 3, 0, 1);
    setJoint(pose, 'upperArmR', 0.5 + turn * Math.PI * 2, 0, 0.35);
    setJoint(pose, 'foreArmR', 0.3);
  } else {
    setJoint(pose, 'upperArmR', 0.35, 0, 0.3);
    setJoint(pose, 'foreArmR', 1.25 + 0.35 * Math.sin(beats * Math.PI * 4), 0, 0.5);
  }
  const step = moving ? 0.35 * sway : 0;
  setJoint(pose, 'thighL', 0.12 * bounce + step, 0, -0.14);
  setJoint(pose, 'thighR', 0.12 * bounce - step, 0, 0.14);
  setJoint(pose, 'shinL', -0.25 * bounce - Math.max(0, step));
  setJoint(pose, 'shinR', -0.25 * bounce - Math.max(0, -step));
  pose.drop = 0.07 * bounce;
}
