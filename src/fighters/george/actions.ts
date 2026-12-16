// George's one-shot animations (docs/characters/george-pig.md §14). One entry each.
import type { ActionDef } from '../../presentation/ActionLayer';
import { setJoint } from '../../presentation/pose';

export const GEORGE_ACTIONS = {
  /** Hands to the belly, a slap, then the arms fling up. */
  bellySlap: {
    mask: 'upper', blendIn: 0.02, blendOut: 0.06,
    pose: (pose, t) => {
      const slap = Math.min(1, t / 0.45);
      const fling = t < 0.45 ? 0 : Math.min(1, (t - 0.45) / 0.55);
      const reach = slap * (1 - fling);
      setJoint(pose, 'upperArmL', 0.8 * reach + 2.6 * fling, 0, 0.55 * reach - 0.5 * fling);
      setJoint(pose, 'upperArmR', 0.8 * reach + 2.6 * fling, 0, -0.55 * reach + 0.5 * fling);
      setJoint(pose, 'foreArmL', 1.4 * reach + 0.25 * fling);
      setJoint(pose, 'foreArmR', 1.4 * reach + 0.25 * fling);
      setJoint(pose, 'spine', -0.2 * slap * (1 - fling), 0);
    },
  },
  /** The scoop: the right arm dips the blade into the bucket, held low in the left hand. */
  scoopMud: {
    mask: 'upper', blendIn: 0.04, blendOut: 0.05,
    pose: (pose, t) => {
      const k = Math.sin(Math.PI * Math.min(1, t));
      setJoint(pose, 'upperArmR', 0.9 * k, 0, -0.15);
      setJoint(pose, 'foreArmR', 0.9 * k);
      setJoint(pose, 'upperArmL', 0.5 * k, 0, 0.2);
      setJoint(pose, 'foreArmL', 0.7 * k);
      setJoint(pose, 'spine', -0.2 * k);
    },
  },
  /** An overhand fling: wind back, then the arm comes forward and the blob leaves. */
  throwMud: {
    mask: 'upper', blendIn: 0.03, blendOut: 0.12,
    pose: (pose, t) => {
      const wind = Math.min(1, t / 0.3);
      const fling = t < 0.3 ? 0 : Math.min(1, (t - 0.3) / 0.25);
      setJoint(pose, 'upperArmR', 2.6 * wind - 1.5 * fling, 0, 0.3);
      setJoint(pose, 'foreArmR', 1.4 * wind * (1 - fling));
      setJoint(pose, 'spine', 0.1 * wind - 0.25 * fling, -0.4 * wind + 0.5 * fling);
    },
  },
  /** The oink: the head thrusts forward, the arms come back. */
  oink: {
    mask: 'upper', blendIn: 0.02, blendOut: 0.1,
    pose: (pose, t) => {
      const k = Math.sin(Math.PI * Math.min(1, t * 1.3));
      setJoint(pose, 'neck', 0.4 * k);
      setJoint(pose, 'head', 0.3 * k);
      setJoint(pose, 'upperArmL', -0.5 * k, 0, -0.5 * k);
      setJoint(pose, 'upperArmR', -0.5 * k, 0, 0.5 * k);
      setJoint(pose, 'spine', -0.2 * k);
    },
  },
  /** The cry: head thrown back, mouth wide, arms down and out. */
  cry: {
    mask: 'upper', blendIn: 0.08, blendOut: 0.15,
    pose: (pose, t) => {
      const k = Math.sin(Math.PI * Math.min(1, t));
      setJoint(pose, 'neck', -0.5 * k);
      setJoint(pose, 'head', -0.4 * k);
      setJoint(pose, 'upperArmL', 0.1, 0, -0.9 * k);
      setJoint(pose, 'upperArmR', 0.1, 0, 0.9 * k);
      setJoint(pose, 'spine', 0.15 * k);
    },
  },
  /** The meteor: both hands up, then slammed down. */
  meteor: {
    mask: 'upper', blendIn: 0.08, blendOut: 0.12,
    pose: (pose, t) => {
      const up = t < 0.6 ? t / 0.6 : 1 - Math.min(1, (t - 0.6) / 0.15);
      setJoint(pose, 'upperArmL', -2.8 * up, 0, -0.3);
      setJoint(pose, 'upperArmR', -2.8 * up, 0, 0.3);
      setJoint(pose, 'spine', -0.3 * up);
      setJoint(pose, 'head', -0.3 * up);
    },
  },
} satisfies Record<string, ActionDef>;
