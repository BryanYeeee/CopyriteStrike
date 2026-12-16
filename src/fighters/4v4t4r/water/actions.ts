import type { ActionDef } from '../../../presentation/ActionLayer';
import { setJoint, type Pose } from '../../../presentation/pose';
import { arms, legs } from '../../../presentation/poses';

const ease = (t: number): number => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

/**
 * *An*: the arms are already loaded at the ribs, both palms snap out within a few frames as the
 * weight drives forward, then they circle up and back like a returning tide.
 */
function push(pose: Pose, t: number): number {
  const out = ease(t / 0.14);
  const back = ease((t - 0.55) / 0.45);
  const reach = -0.35 + 2.0 * out - 0.5 * back;
  arms(pose, reach, reach, 0.12 + 0.9 * back, 1.6 - 1.55 * out + 0.9 * back);
  setJoint(pose, 'handL', -1.1 * out + 0.6 * back);
  setJoint(pose, 'handR', -1.1 * out + 0.6 * back);
  setJoint(pose, 'spine', -0.4 * out + 0.45 * back);
  setJoint(pose, 'head', 0.3 * out - 0.25 * back);
  return out * (1 - back * 0.7);
}

export const wavePush: ActionDef = {
  mask: 'full', blendIn: 0.02, blendOut: 0.14,
  pose(pose, t) {
    const out = push(pose, t);
    pose.drop = 0.08 + 0.2 * out;
    legs(pose, 0.15 + 0.95 * out, -0.4 - 0.8 * out, -0.1 - 0.7 * out, -0.5 + 0.4 * out, true, 0.18);
  },
};

export const wavePushAir: ActionDef = {
  mask: 'upper', blendIn: 0.02, blendOut: 0.14,
  pose(pose, t) { push(pose, t); },
};

/** Cloud hands: one palm sweeps over while the other scoops under, the weight following. */
function cloudHands(side: number, planted: boolean): ActionDef {
  return {
    mask: planted ? 'full' : 'upper', blendIn: 0.05, blendOut: 0.14,
    pose(pose, t) {
      const angle = t * Math.PI;
      const lift = Math.sin(angle) * side;
      const sweep = Math.cos(angle) * side;
      setJoint(pose, 'upperArmL', 1.25 + 0.95 * lift, 0, -0.3 + 0.7 * sweep);
      setJoint(pose, 'foreArmL', 0.75 - 0.4 * lift);
      setJoint(pose, 'handL', -0.8 * lift);
      setJoint(pose, 'upperArmR', 1.25 - 0.95 * lift, 0, 0.3 + 0.7 * sweep);
      setJoint(pose, 'foreArmR', 0.75 + 0.4 * lift);
      setJoint(pose, 'handR', 0.8 * lift);
      setJoint(pose, 'spine', -0.1, 0.55 * sweep);
      setJoint(pose, 'head', 0.05, -0.2 * sweep);
      if (!planted) return;
      // A wide stance, rocking from one foot to the other.
      pose.drop = 0.17;
      legs(pose, 0.5 + 0.25 * sweep, -0.95 - 0.3 * sweep, 0.5 - 0.25 * sweep, -0.95 + 0.3 * sweep, true, 0.4);
    },
  };
}

export const cloudLeft = cloudHands(1, true);
export const cloudRight = cloudHands(-1, true);
export const cloudLeftMoving = cloudHands(1, false);
export const cloudRightMoving = cloudHands(-1, false);

/** *Peng*: wrists cross high in front, then slash down and apart, clenching the water still. */
function ward(pose: Pose, t: number): number {
  const lift = ease(t / 0.12);
  const cut = ease((t - 0.2) / 0.16);
  arms(pose, 1.9 * lift - 1.15 * cut, 1.9 * lift - 1.15 * cut, -0.35 + 1.45 * cut, 1.5 * lift - 1.3 * cut);
  setJoint(pose, 'handL', -1.0 * cut);
  setJoint(pose, 'handR', -1.0 * cut);
  setJoint(pose, 'spine', 0.15 * lift - 0.45 * cut);
  setJoint(pose, 'head', -0.05 * lift + 0.25 * cut);
  return cut;
}

export const freezeWard: ActionDef = {
  mask: 'full', blendIn: 0.02, blendOut: 0.2,
  pose(pose, t) {
    const cut = ward(pose, t);
    pose.drop = 0.04 + 0.24 * cut;
    legs(pose, 0.2 + 0.6 * cut, -0.4 - 0.8 * cut, 0.2 + 0.6 * cut, -0.4 - 0.8 * cut, true, 0.12 + 0.34 * cut);
  },
};

export const freezeWardAir: ActionDef = {
  mask: 'upper', blendIn: 0.02, blendOut: 0.2,
  pose(pose, t) { ward(pose, t); },
};

/** Thawing is the reverse: palms turn up and float from the hips to the shoulders. */
export const thawRise: ActionDef = {
  mask: 'upper', blendIn: 0.08, blendOut: 0.2,
  pose(pose, t) {
    const up = ease(t / 0.7);
    arms(pose, 0.2 + 1.5 * up, 0.2 + 1.5 * up, 0.35 + 0.5 * up, 0.9 - 0.4 * up);
    setJoint(pose, 'handL', 1.0);
    setJoint(pose, 'handR', 1.0);
    setJoint(pose, 'spine', 0.14 * up);
    setJoint(pose, 'head', 0.2 * up);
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
