import type { ActionDef } from '../../../presentation/ActionLayer';
import { setJoint, type Pose } from '../../../presentation/pose';
import { arms, legs } from '../../../presentation/poses';

const ease = (t: number): number => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

/** *An*: the palms draw down to the hips, then push out and low as the weight flows forward. */
function push(pose: Pose, t: number): number {
  const draw = ease(t / 0.3);
  const out = ease((t - 0.3) / 0.35);
  arms(pose, 0.5 - 0.6 * draw + 1.15 * out, 0.5 - 0.6 * draw + 1.15 * out, 0.14, 1.1 + 0.6 * draw - 1.5 * out);
  setJoint(pose, 'handL', -0.9 * out);
  setJoint(pose, 'handR', -0.9 * out);
  setJoint(pose, 'spine', 0.1 * draw * (1 - out) - 0.3 * out);
  setJoint(pose, 'head', 0.2 * out);
  return out;
}

export const wavePush: ActionDef = {
  mask: 'full', blendIn: 0.04, blendOut: 0.12,
  pose(pose, t) {
    const out = push(pose, t);
    pose.drop = 0.06 + 0.14 * out;
    legs(pose, 0.15 + 0.75 * out, -0.4 - 0.6 * out, -0.1 - 0.5 * out, -0.5 + 0.35 * out, true, 0.16);
  },
};

export const wavePushAir: ActionDef = {
  mask: 'upper', blendIn: 0.04, blendOut: 0.12,
  pose(pose, t) { push(pose, t); },
};

/** Cloud hands: the arms circle in turn, one rising as the other falls. */
function cloudHands(side: number): ActionDef {
  return {
    mask: 'upper', blendIn: 0.06, blendOut: 0.1,
    pose(pose, t) {
      const angle = t * Math.PI;
      const lift = Math.sin(angle) * side;
      const sweep = Math.cos(angle) * side;
      setJoint(pose, 'upperArmL', 1.0 + 0.55 * lift, 0, -0.25 + 0.45 * sweep);
      setJoint(pose, 'foreArmL', 1.1);
      setJoint(pose, 'upperArmR', 1.0 - 0.55 * lift, 0, 0.25 + 0.45 * sweep);
      setJoint(pose, 'foreArmR', 1.1);
      setJoint(pose, 'spine', -0.08, 0.35 * sweep);
    },
  };
}

export const cloudLeft = cloudHands(1);
export const cloudRight = cloudHands(-1);

/** *Peng*: the arms round in front of the chest, then snap out, palms away. */
export const freezeWard: ActionDef = {
  mask: 'upper', blendIn: 0.03, blendOut: 0.14,
  pose(pose, t) {
    const out = ease((t - 0.3) / 0.25);
    arms(pose, 1.15, 1.15, -0.2 + 1.35 * out, 1.7 - 1.55 * out);
    setJoint(pose, 'handL', -0.9 * out);
    setJoint(pose, 'handR', -0.9 * out);
    setJoint(pose, 'spine', -0.08 * out);
  },
};

/** One clawed hand above the other, reaching for the target. */
export const bloodReach: ActionDef = {
  mask: 'upper', blendIn: 0.08, blendOut: 0.15,
  pose(pose) {
    setJoint(pose, 'upperArmR', 1.9, 0, -0.1);
    setJoint(pose, 'foreArmR', 0.45);
    setJoint(pose, 'handR', -0.8);
    setJoint(pose, 'upperArmL', 1.3, 0, 0.2);
    setJoint(pose, 'foreArmL', 0.7);
    setJoint(pose, 'handL', 0.8);
  },
};

export const bloodLift: ActionDef = {
  mask: 'upper', blendIn: 0.05, blendOut: 0.25,
  pose(pose, t) {
    const up = ease(t / 0.35);
    arms(pose, 1.3 + 0.2 * up, 1.9 + 0.8 * up, 0.25, 0.4 - 0.25 * up);
    setJoint(pose, 'spine', 0.1 * up);
    setJoint(pose, 'head', 0.3 * up);
  },
};

export const bloodSlam: ActionDef = {
  mask: 'upper', blendIn: 0.02, blendOut: 0.18,
  pose(pose, t) {
    const down = ease(t / 0.35);
    arms(pose, 2.5 - 2.75 * down, 2.5 - 2.75 * down, 0.3, 0.3 + 0.9 * down);
    setJoint(pose, 'spine', -0.35 * down);
    setJoint(pose, 'head', -0.1 * down);
  },
};
