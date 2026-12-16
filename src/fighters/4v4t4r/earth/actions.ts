import type { ActionDef } from '../../../presentation/ActionLayer';
import { setJoint, type Pose } from '../../../presentation/pose';
import { arms, legs } from '../../../presentation/poses';

const ease = (t: number): number => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

/** *Du li bu* into *zhen jiao*: the knee lifts, then the foot and both fists drive down. */
export const raiseStomp: ActionDef = {
  mask: 'full', blendIn: 0.03, blendOut: 0.12,
  pose(pose, t) {
    const lift = ease(t / 0.4);
    const down = ease((t - 0.4) / 0.12);
    pose.drop = 0.24 * down;
    // The right knee to the hip, then both into a horse stance.
    legs(pose, 0.62 * down, -1.18 * down, 1.6 * lift * (1 - down) + 0.62 * down,
      -1.9 * lift * (1 - down) - 1.18 * down, true, 0.34 * down);
    arms(pose, 1.1 * lift * (1 - down) + 0.35 * down, 1.1 * lift * (1 - down) + 0.35 * down,
      0.25, 1.8 - 1.6 * down);
    setJoint(pose, 'spine', -0.25 * down);
  },
};

/** A jump spin hook kick: the body comes all the way round with the leg out. */
export const wallKick: ActionDef = {
  mask: 'full', blendIn: 0.03, blendOut: 0.1,
  pose(pose, t) {
    const out = Math.sin(Math.PI * Math.min(1, t / 0.75));
    setJoint(pose, 'hips', 0, Math.PI * 2 * ease(t / 0.75), 0);
    legs(pose, 0.2, -0.5 * out, 1.5 * out, -0.15, false, 0.1);
    setJoint(pose, 'thighR', 1.5 * out, 0, 0.7 * out);
    arms(pose, -0.4, 0.3, 0.9 * out, 0.7);
    setJoint(pose, 'spine', 0.25 * out);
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

/** Both arms straight up under the slab. */
export function carryArms(pose: Pose): void {
  arms(pose, 3.0, 3.0, 0.22, 0.12);
  setJoint(pose, 'spine', 0.04);
}
