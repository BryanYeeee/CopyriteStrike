// The opening move of each stance: gather, then burst. Presentation only.
import { Vector3 } from 'three';
import type { ActionDef } from '../../../presentation/ActionLayer';
import { setJoint } from '../../../presentation/pose';
import { arms, legs } from '../../../presentation/poses';
import type { Element } from '../movementProfiles';

export const STANCE_TIME = 0.65;
const UP = new Vector3(0, 1, 0);

const ease = (t: number): number => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

const full = (pose: NonNullable<ActionDef['pose']>): ActionDef => ({ mask: 'full', blendIn: 0.04, blendOut: 0.2, pose });

export const STANCE_ACTIONS: Record<Element, ActionDef> = {
  // Curled up tight, then a whirl on one leg with the arms flung wide.
  air: {
    ...full((pose, t) => {
      const open = ease((t - 0.25) / 0.3);
      arms(pose, 0.9, 0.9, -0.2 + 1.7 * open, 1.9 - 1.8 * open);
      setJoint(pose, 'spine', -0.4 + 0.5 * open);
      setJoint(pose, 'head', 0.2);
      pose.drop = 0.15 * (1 - open);
      legs(pose, 0.3 + 0.9 * open, -0.6 - 1.2 * open, 0.3 - 0.3 * open, -0.6 + 0.5 * open, false, 0.1);
    }),
    spin(out, t) { out.setFromAxisAngle(UP, ease((t - 0.15) / 0.65) * Math.PI * 2); },
  },
  // Both arms draw a great circle from the knees to overhead and settle at the chest.
  water: full((pose, t) => {
    const rise = ease(t / 0.55);
    const settle = ease((t - 0.6) / 0.3);
    const lift = 0.2 + 2.7 * rise - 1.7 * settle;
    arms(pose, lift, lift, 0.2 + 1.3 * Math.sin(Math.PI * rise) + 0.1 * settle, 0.4 + 0.7 * settle);
    setJoint(pose, 'handL', 0.8 - 1.6 * settle);
    setJoint(pose, 'handR', 0.8 - 1.6 * settle);
    setJoint(pose, 'spine', -0.35 + 0.5 * rise - 0.2 * settle);
    setJoint(pose, 'head', 0.3 * rise - 0.2 * settle);
    pose.drop = 0.24 * (1 - rise) + 0.08 * settle;
    legs(pose, 0.8 - 0.55 * rise, -1.3 + 0.9 * rise, 0.8 - 0.55 * rise, -1.3 + 0.9 * rise, true, 0.28);
  }),
  // A foot raised high, stamped into a horse stance, fists wrenched up to the ribs.
  earth: full((pose, t) => {
    const raise = ease(t / 0.25) * (1 - ease((t - 0.3) / 0.08));
    const stamp = ease((t - 0.3) / 0.1);
    const pull = ease((t - 0.45) / 0.2);
    arms(pose, 1.6 * raise + 0.5 * stamp - 0.3 * pull, 1.6 * raise + 0.5 * stamp - 0.3 * pull, 0.5 + 0.3 * pull, 0.3 + 1.8 * pull);
    setJoint(pose, 'spine', 0.15 * raise - 0.2 * stamp);
    setJoint(pose, 'head', 0.15 * stamp);
    pose.drop = 0.3 * stamp;
    legs(pose, 0.85 * stamp, -1.4 * stamp, 1.5 * raise + 0.85 * stamp, -1.7 * raise - 1.4 * stamp, true, 0.5 * stamp + 0.05);
  }),
  // Fists crossed low, swept up and out overhead, then punched down to the sides.
  fire: full((pose, t) => {
    const up = ease((t - 0.15) / 0.3);
    const down = ease((t - 0.55) / 0.12);
    const lift = 0.5 + 2.4 * up - 2.6 * down;
    arms(pose, lift, lift, -0.3 + 1.4 * up - 0.5 * down, 1.5 - 1.4 * up + 0.2 * down);
    setJoint(pose, 'spine', -0.35 + 0.55 * up - 0.3 * down);
    setJoint(pose, 'head', 0.25 * up - 0.1 * down);
    pose.drop = 0.2 * (1 - up) + 0.2 * down;
    legs(pose, 0.5 + 0.3 * down, -0.9 - 0.4 * down, -0.2, -0.3, true, 0.3 + 0.15 * down);
  }),
};
