import type { ActionDef } from '../../../presentation/ActionLayer';
import { setJoint, type Pose } from '../../../presentation/pose';
import { arms, legs } from '../../../presentation/poses';

const ease = (t: number): number => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

/** *Du li bu* into *zhen jiao*: up on one leg with both fists high, then everything crashes down. */
export const raiseStomp: ActionDef = {
  mask: 'full', blendIn: 0.03, blendOut: 0.14,
  pose(pose, t) {
    const lift = ease(t / 0.3);
    const down = ease((t - 0.3) / 0.1);
    const up = lift * (1 - down);
    // A small leap, then a deep horse stance that shudders.
    pose.drop = -0.3 * up + 0.34 * down + 0.03 * down * (1 - t) * Math.sin(t * 90);
    legs(pose, -0.25 * up + 0.95 * down, -0.2 * up - 1.6 * down,
      2.1 * up + 0.95 * down, -2.3 * up - 1.6 * down, true, 0.5 * down);
    arms(pose, 3.0 * up + 0.55 * down, 3.0 * up + 0.55 * down, 0.45 * up + 0.3 * down, 0.5 * up + 0.1 * down);
    setJoint(pose, 'spine', 0.35 * up - 0.55 * down);
    setJoint(pose, 'head', -0.2 * up + 0.3 * down);
  },
};

/** A flying hook kick: the body lies over and the leg sweeps round level with the hips. */
export const wallKick: ActionDef = {
  mask: 'full', blendIn: 0.03, blendOut: 0.1,
  pose(pose, t) {
    const out = ease(t / 0.22) * (1 - ease((t - 0.72) / 0.2));
    // Fast into the contact, slow through it so the leg can be seen, then round.
    const turn = 2.5 * ease(t / 0.3) + 0.6 * ease((t - 0.3) / 0.4) + (Math.PI * 2 - 3.1) * ease((t - 0.7) / 0.28);
    setJoint(pose, 'hips', 0, turn, 0.8 * out);
    pose.drop = -0.4 * out;
    setJoint(pose, 'thighR', 0.1 * out, 0, 0.8 * out);
    setJoint(pose, 'shinR', -0.05);
    setJoint(pose, 'thighL', 0.7 * out, 0, -0.5 * out);
    setJoint(pose, 'shinL', -1.9 * out);
    arms(pose, -0.5 * out, 0.3 * out, 1.3 * out, 0.4);
    setJoint(pose, 'spine', 0, 0, 0.15 * out);
  },
};

/** Horse stance into bow stance, the right fist driving straight out. */
export const wallPunch: ActionDef = {
  mask: 'full', blendIn: 0.03, blendOut: 0.12,
  pose(pose, t) {
    const out = ease((t - 0.3) / 0.12);
    pose.drop = 0.2;
    legs(pose, 0.62 + 0.4 * out, -1.18 + 0.05 * out, 0.62 - 1.1 * out, -1.18 + 1.05 * out, true, 0.3);
    setJoint(pose, 'upperArmR', -0.4 + 1.95 * out, 0, 0.2);
    setJoint(pose, 'foreArmR', 1.9 - 1.85 * out);
    setJoint(pose, 'upperArmL', 0.9 - 1.35 * out, 0, -0.2);
    setJoint(pose, 'foreArmL', 0.6 + 1.3 * out);
    setJoint(pose, 'spine', -0.12, -0.4 + 0.8 * out);
  },
};

/** A two-hand overhead heave. */
export const wallThrow: ActionDef = {
  mask: 'full', blendIn: 0.02, blendOut: 0.12,
  pose(pose, t) {
    const go = ease((t - 0.2) / 0.3);
    pose.drop = 0.06 + 0.16 * go;
    legs(pose, 0.2 + 0.8 * go, -0.4 - 0.7 * go, -0.1 - 0.5 * go, -0.4 + 0.3 * go, true, 0.18);
    arms(pose, 3.0 - 2.0 * go, 3.0 - 2.0 * go, 0.2, 0.2);
    setJoint(pose, 'spine', 0.35 * (1 - go) - 0.4 * go);
  },
};

/** *Qiao shou*: forearms out with the palms up, drawing in. */
export function pullArms(pose: Pose, time: number): void {
  const draw = 0.5 + 0.5 * Math.sin(time * 9);
  arms(pose, 1.45 - 0.35 * draw, 1.45 - 0.35 * draw, 0.2, 0.25 + 0.9 * draw);
}

/** One arm holds the slab while the other works. */
export function carryOneArm(pose: Pose): void {
  setJoint(pose, 'upperArmL', 3.0, 0, -0.22);
  setJoint(pose, 'foreArmL', 0.12);
}

/** Both arms straight up under the slab. */
export function carryArms(pose: Pose): void {
  arms(pose, 3.0, 3.0, 0.22, 0.12);
  setJoint(pose, 'spine', 0.04);
}
