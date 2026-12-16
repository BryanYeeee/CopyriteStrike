import type { ActionDef } from '../../../presentation/ActionLayer';
import { setJoint } from '../../../presentation/pose';
import { arms } from '../../../presentation/poses';

const ease = (t: number): number => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

/** A bagua palm change: coil, unwind through the cut, settle. `side` 1 cuts from high right. */
function palmChange(side: 1 | -1): ActionDef {
  return {
    mask: 'upper', blendIn: 0.02, blendOut: 0.08,
    pose(pose, t) {
      const cut = ease((t - 0.2) / 0.4);
      const waist = side * (-0.7 + 1.4 * cut);
      setJoint(pose, 'spine', -0.1 * cut, waist);
      // The fan sweeps down and across; the rear palm passes it the other way.
      const high = 2.5 - 1.9 * cut;
      setJoint(pose, 'upperArmR', side === 1 ? high : 0.6 + 1.9 * cut, 0, 0.7 - 1.3 * cut);
      setJoint(pose, 'foreArmR', 0.3);
      setJoint(pose, 'upperArmL', side === 1 ? 0.3 + 1.0 * cut : 1.4 - 1.0 * cut, 0, 0.5 - 1.1 * (1 - cut));
      setJoint(pose, 'foreArmL', 0.7);
    },
  };
}

export const slashDown = palmChange(1);
export const slashUp = palmChange(-1);

/** *Shuang zhuang zhang*: both palms strike forward as she breathes out. */
export const palmPush: ActionDef = {
  mask: 'upper', blendIn: 0.02, blendOut: 0.12,
  pose(pose, t) {
    const out = ease(t / 0.3);
    arms(pose, 0.3 + 1.3 * out, 0.3 + 1.3 * out, 0.12, 1.8 - 1.75 * out);
    setJoint(pose, 'handL', -0.9 * out);
    setJoint(pose, 'handR', -0.9 * out);
    setJoint(pose, 'spine', -0.2 * out);
    setJoint(pose, 'head', -0.2 * out);
  },
};

/** Chest and chin up, palms drawn round to face her mouth. */
export function inhalePose(pose: Parameters<NonNullable<ActionDef['pose']>>[0], time: number): void {
  const draw = 0.08 * Math.sin(time * 6);
  setJoint(pose, 'upperArmL', 1.25 + draw, 0, 0.55);
  setJoint(pose, 'upperArmR', 1.25 + draw, 0, -0.55);
  setJoint(pose, 'foreArmL', 1.9);
  setJoint(pose, 'foreArmR', 1.9);
  setJoint(pose, 'spine', 0.25);
  setJoint(pose, 'head', 0.3);
}
