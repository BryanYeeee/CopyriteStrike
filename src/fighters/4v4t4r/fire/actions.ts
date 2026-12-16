import type { ActionDef } from '../../../presentation/ActionLayer';
import { setJoint, type Pose } from '../../../presentation/pose';
import { arms, legs } from '../../../presentation/poses';

export const PUNCH_TIME = 0.2;
/** Share of the clap animation at which the hands meet. */
export const CLAP_CONTACT = 0.28;

/** 0 in the guard, 1 at full extension (reached a fifth of the way in). */
function thrust(t: number): number {
  return t < 0.2 ? t / 0.2 : Math.max(0, 1 - (t - 0.35) / 0.65);
}

/** The lead fist snaps straight out from the guard. */
export const jab: ActionDef = {
  mask: 'upper', blendIn: 0.02, blendOut: 0.06,
  pose(pose, t) {
    const k = thrust(Math.min(t, 1));
    setJoint(pose, 'spine', -0.14, -0.32 - 0.18 * k);
    setJoint(pose, 'head', 0.02, 0.32 + 0.18 * k);
    arms(pose, 0.75, 0.6, 0.06, 2.3);
    setJoint(pose, 'upperArmL', 0.75 + 0.85 * k, 0, -0.06 + 0.3 * k);
    setJoint(pose, 'foreArmL', 2.3 * (1 - k));
  },
};

/** The rear fist drives through with the waist. */
export const cross: ActionDef = {
  mask: 'upper', blendIn: 0.02, blendOut: 0.06,
  pose(pose, t) {
    const k = thrust(Math.min(t, 1));
    setJoint(pose, 'spine', -0.16, -0.32 + 0.82 * k);
    setJoint(pose, 'head', 0.02, 0.32 - 0.82 * k);
    arms(pose, 0.75, 0.6, 0.06, 2.3);
    setJoint(pose, 'upperArmR', 0.6 + 1.0 * k, 0, 0.06 - 0.35 * k);
    setJoint(pose, 'foreArmR', 2.3 * (1 - k));
  },
};

/** Horse stance, the right fist driven into the left palm, then both arms flung wide. */
export const clap: ActionDef = {
  mask: 'full', blendIn: 0.02, blendOut: 0.08,
  pose(pose, t) {
    pose.drop = 0.17;
    legs(pose, 0.55, -1.05, 0.55, -1.05, true, 0.42);
    const gather = Math.min(1, t / CLAP_CONTACT);
    if (t <= CLAP_CONTACT) {
      const snap = gather * gather * gather;
      arms(pose, 0.9 + 0.3 * snap, 0.9 + 0.3 * snap, 1.0 * (1 - snap) - 0.12 * snap, 1.5);
      setJoint(pose, 'spine', -0.05);
      return;
    }
    const fling = Math.min(1, (t - CLAP_CONTACT) / 0.25);
    arms(pose, 1.2 - 0.3 * fling, 1.2 - 0.3 * fling, -0.12 + 1.45 * fling, 1.5 - 1.4 * fling);
    setJoint(pose, 'spine', -0.2 * fling);
    setJoint(pose, 'head', 0.1 * fling);
  },
};

/** Share of the lightning animation at which the hands shoot forward. */
export const BOLT_CONTACT = 0.36;

/** Both arms straight and swung back, tucked to the hips, then driven forward. */
function boltArms(pose: Pose, t: number): number {
  const load = t / BOLT_CONTACT;
  if (load < 0.55) {
    const k = load / 0.55;
    arms(pose, 0.3 - 1.7 * k, 0.3 - 1.7 * k, 0.25, 0.05);
    setJoint(pose, 'spine', 0.12 * k);
    return 0;
  }
  if (load < 1) {
    arms(pose, -0.45, -0.45, 0.2, 2.1);
    setJoint(pose, 'spine', 0.08);
    return 0;
  }
  const k = Math.min(1, (t - BOLT_CONTACT) / 0.08);
  arms(pose, -0.45 + 2.02 * k, -0.45 + 2.02 * k, 0.2 - 0.3 * k, 2.1 * (1 - k));
  return k;
}

/** On the ground she throws herself into a lunge behind it. */
export const boltLunge: ActionDef = {
  mask: 'full', blendIn: 0.04, blendOut: 0.18,
  pose(pose, t) {
    const k = boltArms(pose, t);
    pose.drop = 0.08 + 0.2 * k;
    legs(pose, 0.2 + 0.95 * k, -0.35 - 0.85 * k, 0.1 - 0.75 * k, -0.35 + 0.2 * k, true, 0.14);
    if (k > 0) {
      setJoint(pose, 'spine', -0.5 * k);
      setJoint(pose, 'head', 0.42 * k);
    }
  },
};

/** In the air it is all arms. */
export const boltThrow: ActionDef = {
  mask: 'upper', blendIn: 0.04, blendOut: 0.18,
  pose(pose, t) {
    const k = boltArms(pose, t);
    if (k > 0) setJoint(pose, 'spine', -0.15 * k);
  },
};
