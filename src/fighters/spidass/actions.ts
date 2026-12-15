// Spidass's one-shot animations (docs/spidass-kit.md §11). One entry each.
import { Quaternion, Vector3 } from 'three';
import type { ActionDef } from '../../presentation/ActionLayer';
import { arms, legs } from '../../presentation/poses';
import { setJoint } from '../../presentation/pose';

const UP = new Vector3(0, 1, 0);
const X_AXIS = new Vector3(1, 0, 0);
const _axis = new Vector3();
const _pitch = new Quaternion();

/** Ease in and out, 0..1. */
const smooth = (t: number) => t * t * (3 - 2 * t);

/** A full turn about up × dir: head goes first the way `dir` points. */
function flipSpin(out: Quaternion, t: number, dir: Vector3): void {
  out.setFromAxisAngle(_axis.crossVectors(UP, dir).normalize(), Math.PI * 2 * smooth(t));
}

const tucked: ActionDef['pose'] = (pose, t) => {
  const k = Math.sin(Math.PI * t);
  legs(pose, 0.5 + 1.4 * k, -0.6 - 1.7 * k, 0.5 + 1.4 * k, -0.6 - 1.7 * k);
  arms(pose, 1.1, 1.1, 0.25, 0.6 + 1.2 * k);
  setJoint(pose, 'spine', -0.55 * k);
  setJoint(pose, 'neck', -0.35 * k);
};

export const SPIDASS_ACTIONS = {
  /** Double jump, and the flourish out of a fast release. */
  flip: { mask: 'full', blendIn: 0.06, blendOut: 0.12, pose: tucked, spin: flipSpin },
  /** Air roll. */
  somersault: { mask: 'full', blendIn: 0.04, blendOut: 0.08, pose: tucked, spin: flipSpin },
  /** Letting a webbed enemy go: the line arm hauls back hard. */
  yank: {
    mask: 'upper', blendIn: 0.03, blendOut: 0.2,
    pose: (pose) => {
      arms(pose, 0.9, -1.1, 0.3, 0.4);
      setJoint(pose, 'foreArmR', 2);
      setJoint(pose, 'spine', 0.15, -0.5);
    },
  },
  /** A flat sidearm fling: the right arm whips across from out wide. */
  throwBomb: {
    mask: 'upper', blendIn: 0.04, blendOut: 0.15,
    pose: (pose, t) => {
      const swing = smooth(Math.min(1, t * 2));
      setJoint(pose, 'upperArmR', 0.2 + 1.3 * swing, 0, 1.5 - 1.7 * swing);
      setJoint(pose, 'foreArmR', 0.9 * (1 - swing));
      setJoint(pose, 'upperArmL', 0.7 - 0.9 * swing, 0, -0.5);
      setJoint(pose, 'spine', -0.15 * swing, -0.75 + 1.4 * swing);
    },
  },
  /** Sending the drone off, or calling it. */
  signal: {
    mask: 'upper', blendIn: 0.08, blendOut: 0.2,
    pose: (pose) => {
      arms(pose, 2.7, 0.1, 0.25, 0.3);
      setJoint(pose, 'head', 0.3);
    },
  },
  /** Concussive 360: one whole turn, both arms straight out. */
  spin: {
    mask: 'full', blendIn: 0.05, blendOut: 0.08,
    pose: (pose) => {
      arms(pose, 0, 0, 1.55, 0.05);
      legs(pose, 0.25, -0.5, -0.15, -0.35, false, 0.2);
    },
    spin: (out, t) => {
      out.setFromAxisAngle(UP, Math.PI * 2 * t);
    },
  },
  /** Slide jump: a twist about the way of travel, stretched out. */
  corkscrew: {
    mask: 'full', blendIn: 0.08, blendOut: 0.12,
    pose: (pose) => {
      legs(pose, 0.05, -0.15, 0.05, -0.15);
      arms(pose, 0.15, 0.15, 0.1, 1.9);
    },
    spin: (out, t, dir) => {
      const lean = Math.min(1, t * 4, (1 - t) * 4);
      out.setFromAxisAngle(dir, Math.PI * 2 * smooth(t));
      out.multiply(_pitch.setFromAxisAngle(X_AXIS, -1.1 * lean));
    },
  },
} satisfies Record<string, ActionDef>;
