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
} satisfies Record<string, ActionDef>;
