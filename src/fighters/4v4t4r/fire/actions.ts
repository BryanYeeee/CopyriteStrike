import type { ActionDef } from '../../../presentation/ActionLayer';
import { setJoint, type Pose } from '../../../presentation/pose';
import { arms, legs } from '../../../presentation/poses';

export const PUNCH_TIME = 0.28;
/** Share of the clap animation at which the fist strikes the floor. */
export const CLAP_CONTACT = 0.4;
/** Share of the big punch at which the fist is fully out. */
export const BIG_CONTACT = 0.6;

const ease = (t: number): number => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

/** 0 chambered, 1 at full extension; out fast and held there a moment. */
function thrust(t: number): number {
  return t < 0.14 ? t / 0.14 : 1 - ease((t - 0.55) / 0.45);
}

/** *Chong quan*: one fist drills straight out as the other is torn back to the hip. */
function chongQuan(pose: Pose, side: 'L' | 'R', k: number): void {
  const other = side === 'L' ? 'R' : 'L';
  const turn = side === 'L' ? -1 : 1;
  setJoint(pose, 'spine', -0.1 - 0.06 * k, turn * 0.45 * k);
  setJoint(pose, 'head', 0.03, -turn * 0.45 * k);
  setJoint(pose, `upperArm${side}`, -0.35 + 1.92 * k, 0, turn * 0.12);
  setJoint(pose, `foreArm${side}`, 2.1 * (1 - k));
  setJoint(pose, `upperArm${other}`, -0.55, 0, -turn * 0.2);
  setJoint(pose, `foreArm${other}`, 2.25);
}

/** A wide horse stance that tips into a bow behind the striking fist. */
function horse(pose: Pose, side: 'L' | 'R', k: number): void {
  const left = side === 'L' ? k : -k;
  pose.drop = 0.22 + 0.04 * k;
  legs(pose, 0.75 + 0.22 * left, -1.35 + 0.2 * left, 0.75 - 0.22 * left, -1.35 - 0.2 * left, true, 0.45);
}

const punch = (side: 'L' | 'R', planted: boolean): ActionDef => ({
  mask: planted ? 'full' : 'upper', blendIn: 0.02, blendOut: 0.16,
  pose(pose, t) {
    const k = thrust(Math.min(t, 1));
    chongQuan(pose, side, k);
    if (planted) horse(pose, side, k);
  },
});

export const jab = punch('L', false);
export const cross = punch('R', false);
export const jabPlanted = punch('L', true);
export const crossPlanted = punch('R', true);

/** The fist sits chambered while the fireball grows, then the whole body goes behind it. */
const bigPunch = (side: 'L' | 'R'): ActionDef => ({
  mask: 'full', blendIn: 0.06, blendOut: 0.2,
  pose(pose, t) {
    const k = ease((t - BIG_CONTACT + 0.1) / 0.1);
    chongQuan(pose, side, k);
    horse(pose, side, k);
    if (k === 0) pose.drop = 0.22 + 0.06 * ease(t / 0.4);
  },
});

export const bigJab = bigPunch('L');
export const bigCross = bigPunch('R');

/**
 * Horse stance, the right fist smacked into the left palm, the fist raised, then driven into
 * the floor as she drops to one knee. The ring leaves as it lands.
 */
export const clap: ActionDef = {
  mask: 'full', blendIn: 0.02, blendOut: 0.2,
  pose(pose, t) {
    const meet = ease(t / 0.12);
    const raise = ease((t - 0.15) / 0.13);
    const slam = ease((t - 0.3) / (CLAP_CONTACT - 0.3));
    if (slam === 0) {
      pose.drop = 0.18;
      legs(pose, 0.6, -1.15, 0.6, -1.15, true, 0.42);
      arms(pose, 0.9 + 0.3 * meet, 0.9 + 0.3 * meet, 1.1 * (1 - meet) - 0.14 * meet, 1.5);
      if (raise > 0) {
        setJoint(pose, 'upperArmR', 1.2 + 1.7 * raise, 0, 0.3 * raise);
        setJoint(pose, 'foreArmR', 1.5 - 0.6 * raise);
        setJoint(pose, 'spine', 0.2 * raise);
      } else setJoint(pose, 'spine', -0.08 * meet);
      return;
    }
    // Right knee to the ground, left foot planted, the right fist between them.
    pose.drop = 0.18 + 0.3 * slam;
    legs(pose, 0.6 + 0.95 * slam, -1.15 - 0.5 * slam, 0.6 - 0.75 * slam, -1.15 - 0.65 * slam, false, 0.42 - 0.3 * slam);
    setJoint(pose, 'upperArmR', 2.9 - 2.2 * slam, 0, 0.3 - 0.35 * slam);
    setJoint(pose, 'foreArmR', 0.9 - 0.85 * slam);
    setJoint(pose, 'upperArmL', 1.2 - 1.8 * slam, 0, -0.5 * slam);
    setJoint(pose, 'foreArmL', 1.5 - 0.9 * slam);
    setJoint(pose, 'spine', 0.2 - 0.85 * slam, -0.2 * slam);
    setJoint(pose, 'head', 0.4 * slam);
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
