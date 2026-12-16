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

/** The dinosaur's moves and the pig's eating, over the legs (docs/characters/george-pig.md §11, §14). */
export const GEORGE_DINO_ACTIONS = {
  /** Pulls the toy off his back, holds it up, gulps it and rubs his belly. */
  eat: {
    mask: 'upper', blendIn: 0.1, blendOut: 0.15,
    pose: (pose, t) => {
      const reach = t < 0.25 ? t / 0.25 : 1;
      const raise = t < 0.25 ? 0 : t < 0.5 ? (t - 0.25) / 0.25 : 1;
      const gulp = t < 0.5 ? 0 : t < 0.75 ? (t - 0.5) / 0.25 : 1;
      const belly = t < 0.75 ? 0 : (t - 0.75) / 0.25;
      setJoint(pose, 'upperArmR', (-2.4 * raise) + (0.6 * (1 - raise) * reach) + 0.9 * gulp, 0, 0.5);
      setJoint(pose, 'foreArmR', -0.3 * raise + 1.0 * gulp);
      setJoint(pose, 'upperArmL', 0.5 * belly, 0, -0.3);
      setJoint(pose, 'head', -0.3 * gulp);
      setJoint(pose, 'spine', 0.1 * Math.sin(belly * 18));
    },
  },
  /** The chomp: the head lunges and snaps. */
  chomp: {
    mask: 'upper', blendIn: 0.03, blendOut: 0.12,
    pose: (pose, t) => {
      // The jaw gapes wide and the head rears back, then slams down and shuts.
      const open = Math.min(1, t / 0.3) * (t < 0.55 ? 1 : 0);
      const snap = t < 0.3 ? 0 : t < 0.55 ? Math.min(1, (t - 0.3) / 0.25) : Math.max(0, 1 - (t - 0.55) / 0.3);
      const rear = t < 0.3 ? t / 0.3 : Math.max(0, 1 - (t - 0.3) / 0.25);
      setJoint(pose, 'head', -1.0 * open * (1 - snap) + 0.6 * snap);
      setJoint(pose, 'neck', -0.5 * rear + 0.9 * snap);
      setJoint(pose, 'spine', -0.3 * rear + 0.5 * snap);
      setJoint(pose, 'chest', 0, 0, 0);
    },
  },
  /** The wind-up of a roar: the head goes back on the inhale. */
  inhale: {
    mask: 'upper', blendIn: 0.05, blendOut: 0.05,
    pose: (pose, t) => {
      setJoint(pose, 'neck', -0.6 * t);
      setJoint(pose, 'head', -0.5 * t);
      setJoint(pose, 'spine', -0.2 * t);
    },
  },
} satisfies Record<string, ActionDef>;
