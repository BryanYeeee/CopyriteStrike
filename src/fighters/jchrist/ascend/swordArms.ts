// Both hands on the sword: arm reach and elbow placement. Pure presentation; scratch vectors only.
import * as THREE from 'three';
import { clamp } from '../../../core/math';
import type { ProceduralRig } from '../../../presentation/ProceduralRig';

const _arm = new THREE.Vector3();
const _pole = new THREE.Vector3();
const _shoulder = new THREE.Vector3();
const _toHand = new THREE.Vector3();
const PALM = 0.125;

/** Keep a hand target within arm's reach as the shoulders rotate into the cut. */
export function constrainGrip(rig: ProceduralRig, side: 'L' | 'R', grip: THREE.Vector3, axis: THREE.Vector3): void {
  rig.jointPosition(`upperArm${side}`, _shoulder);
  _toHand.copy(grip).addScaledVector(axis, side === 'R' ? PALM : -PALM).sub(_shoulder);
  const reach = 0.67 * rig.root.scale.x;
  const distance = _toHand.length();
  if (distance > reach) grip.addScaledVector(_toHand, reach / distance - 1);
}

/** Elbows bend down and out. The two segments run shoulder to elbow, then elbow to palm. */
export function gripHand(
  rig: ProceduralRig, side: 'L' | 'R', weight: number, grip: THREE.Vector3, axis: THREE.Vector3, chest: THREE.Quaternion,
): void {
  const sign = side === 'R' ? 1 : -1;
  const upper = 0.32 * rig.root.scale.x;
  const lower = 0.36 * rig.root.scale.x;
  rig.jointPosition(`upperArm${side}`, _shoulder);
  _toHand.copy(grip).addScaledVector(axis, sign * PALM).sub(_shoulder);
  const d = clamp(_toHand.length(), 0.06, upper + lower);
  const along = (d * d + upper * upper - lower * lower) / (2 * d);
  _arm.copy(_toHand).normalize();
  _pole.set(sign, -1, 0.4).applyQuaternion(chest);
  _pole.addScaledVector(_arm, -_pole.dot(_arm)).normalize();
  _arm.multiplyScalar(along).addScaledVector(_pole, Math.sqrt(Math.max(0, upper * upper - along * along)));
  rig.aim(`upperArm${side}`, _arm, weight);
  rig.aim(`foreArm${side}`, _toHand.sub(_arm), weight);
  rig.straighten(`hand${side}`, weight);
}
