// J Christ's one-shot animations (docs/characters/j-christ.md §11). One entry each.
import * as THREE from 'three';
import type { ActionDef } from '../../presentation/ActionLayer';
import { setJoint } from '../../presentation/pose';
import { arms, legs } from '../../presentation/poses';

/** Head toward his back: a backflip. */
const FLIP_AXIS = new THREE.Vector3(1, 0, 0);

export const JCHRIST_ACTIONS = {
  /** The cloud jump: knees up and arms spread, then a stretch upward. */
  cloudLift: {
    mask: 'full', blendIn: 0.04, blendOut: 0.14,
    pose: (pose, t) => {
      if (t < 0.4) {
        const k = Math.sin((Math.PI / 2) * (t / 0.4));
        legs(pose, 1.6 * k, -2.0 * k, 1.5 * k, -1.9 * k, false, 0.1);
        arms(pose, 0.2, 0.2, 1.3 * k, 0.4);
        setJoint(pose, 'spine', -0.2 * k);
      } else {
        const k = Math.sin((Math.PI / 2) * ((t - 0.4) / 0.6));
        legs(pose, 1.6 - 1.9 * k, -2.0 + 1.7 * k, 1.5 - 1.8 * k, -1.9 + 1.5 * k, false, 0.05);
        arms(pose, 1.3 + 1.6 * k, 1.3 + 1.7 * k, 1.3 - 1.1 * k, 0.4 - 0.3 * k);
        setJoint(pose, 'spine', -0.2 + 0.25 * k);
        setJoint(pose, 'head', -0.25 * k);
      }
    },
  },
  /** Left-arm backhand frisbee whip: across the body, then out wide. */
  throwBook: {
    mask: 'upper', blendIn: 0.04, blendOut: 0.15,
    pose: (pose, t) => {
      const wind = Math.min(1, t / 0.35);
      const whip = t < 0.35 ? 0 : Math.min(1, (t - 0.35) / 0.2);
      setJoint(pose, 'upperArmL', 0.4 + 0.9 * whip, 0, 0.7 * wind - 2.2 * whip);
      setJoint(pose, 'foreArmL', 1.3 * wind * (1 - whip));
      setJoint(pose, 'spine', -0.1, 0.5 * wind - 0.9 * whip);
    },
  },
  /** A one-handed catch, absorbing: the arm reaches, then gives. */
  catchBook: {
    mask: 'upper', blendIn: 0.05, blendOut: 0.12,
    pose: (pose, t) => {
      const give = Math.min(1, Math.max(0, (t - 0.3) / 0.7));
      setJoint(pose, 'upperArmL', 1.3 - 0.5 * give, 0, -0.6);
      setJoint(pose, 'foreArmL', 0.4 + 0.8 * give);
      setJoint(pose, 'spine', -0.05, -0.2);
    },
  },
  /** A right overhand lob. */
  throwFlask: {
    mask: 'upper', blendIn: 0.04, blendOut: 0.15,
    pose: (pose, t) => {
      const wind = Math.min(1, t / 0.3);
      const lob = t < 0.3 ? 0 : Math.min(1, (t - 0.3) / 0.25);
      setJoint(pose, 'upperArmR', 2.6 * wind - 1.0 * lob, 0, 0.5);
      setJoint(pose, 'foreArmR', 1.6 * wind * (1 - lob));
      setJoint(pose, 'spine', -0.1 * lob, -0.3 * wind + 0.4 * lob);
    },
  },
  /** Water to Wine: flick the bottle up, clap overhead at 45 %, catch it in the right hand at 85 %. */
  tossBottle: {
    mask: 'upper', blendIn: 0.05, blendOut: 0.15,
    pose: (pose, t) => {
      const ease = (a: number, b: number) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
      const flick = ease(0, 0.12) * (1 - ease(0.12, 0.3));
      // Both arms rise to meet overhead, hold through the clap, then the left comes down.
      const up = ease(0.1, 0.4) * (1 - ease(0.5, 0.75));
      const rightUp = Math.max(up, flick) * (1 - ease(0.7, 0.85)) + 0.55 * ease(0.7, 0.85) * (1 - ease(0.88, 1));
      setJoint(pose, 'upperArmR', 3.0 * rightUp, 0, 0.35 - 0.3 * up);
      setJoint(pose, 'foreArmR', 0.3 + 0.7 * flick + 0.3 * ease(0.7, 0.85) * (1 - ease(0.88, 1)));
      setJoint(pose, 'upperArmL', 3.0 * up, 0, -(0.35 - 0.3 * up));
      setJoint(pose, 'foreArmL', 0.3 * up);
      setJoint(pose, 'spine', -0.08 * up);
      setJoint(pose, 'head', 0.25 * up * (1 - ease(0.5, 0.75)));
    },
  },
  /** Mounting the board: reach back, pull the cross, swing it overhead, drop it, hop on. */
  surfMount: {
    mask: 'upper', blendIn: 0.05, blendOut: 0.15,
    pose: (pose, t) => {
      const reach = Math.min(1, t / 0.25);
      const pull = t < 0.25 ? 0 : Math.min(1, (t - 0.25) / 0.15);
      const over = t < 0.4 ? 0 : Math.min(1, (t - 0.4) / 0.3);
      const drop = t < 0.7 ? 0 : Math.min(1, (t - 0.7) / 0.2);
      const arm = -1.6 * reach * (1 - pull) + 3.0 * over * (1 - drop) + 0.3 * pull * (1 - over);
      setJoint(pose, 'upperArmR', arm + 0.5 * drop, 0, 0.35);
      setJoint(pose, 'foreArmR', 0.9 * reach * (1 - pull) + 0.4 * pull);
      setJoint(pose, 'spine', 0.2 * reach * (1 - pull) - 0.15 * over * (1 - drop), 0.3 * reach * (1 - pull));
      setJoint(pose, 'head', -0.2 * over * (1 - drop));
    },
  },
  /** A trick on the board: the legs tuck under him. */
  surfTrick: {
    mask: 'full', blendIn: 0.04, blendOut: 0.16,
    pose: (pose, t) => {
      const k = Math.sin(Math.PI * Math.min(1, t));
      legs(pose, 1.1 * k, -1.7 * k, 0.9 * k, -1.5 * k, false, 0.08);
      arms(pose, 0.4, 0.3, 0.9 * k, 0.3);
      setJoint(pose, 'spine', 0.15 * k);
    },
  },
  /** The sprint-jump backflip on the board: tucked, one turn backward about his own side axis. */
  surfBackflip: {
    mask: 'full', blendIn: 0.03, blendOut: 0.12,
    pose: (pose, t) => {
      const k = Math.sin(Math.PI * Math.min(1, t));
      legs(pose, 1.7 * k, -2.2 * k, 1.6 * k, -2.1 * k, false, 0.1);
      arms(pose, 1.0 * k, 1.0 * k, 0.35, 1.4 * k);
      setJoint(pose, 'spine', 0.3 * k);
      setJoint(pose, 'head', 0.3 * k);
    },
    spin: (out, t) => {
      const k = Math.min(1, Math.max(0, t));
      out.setFromAxisAngle(FLIP_AXIS, Math.PI * 2 * k * k * (3 - 2 * k));
    },
  },
  /** Stepping off: the right arm reaches out to catch the cross. */
  surfDismount: {
    mask: 'upper', blendIn: 0.05, blendOut: 0.2,
    pose: (pose, t) => {
      const k = Math.sin(Math.PI * Math.min(1, t));
      setJoint(pose, 'upperArmR', 1.0 * k, 0, 0.4);
      setJoint(pose, 'foreArmR', 0.7 * k);
    },
  },
} satisfies Record<string, ActionDef>;
