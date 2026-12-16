// The dinosaur's poses (docs/characters/george-pig.md §11.3, §14): a stomping walk with the body
// swaying and the tail swinging against it, a stomp-run leaning forward with the tail straight
// out, a heavy jump, and tucked or belly-down versions of the core slide and roll.
import { setJoint } from '../../../presentation/pose';
import { arms, legs, POSES, type PoseFn } from '../../../presentation/poses';

/** Swings the tail chain: `sway` is the base's yaw (rad), the rest follow with a lag. */
function tail(pose: Parameters<PoseFn>[0], sway: number, lift = 0): void {
  setJoint(pose, 'scarf1', lift, sway, 0);
  setJoint(pose, 'scarf2', lift * 0.6, sway * 0.8, 0);
  setJoint(pose, 'scarf3', lift * 0.3, sway * 0.6, 0);
}

/** Arms held in, small and bent: a dinosaur's. */
function smallArms(pose: Parameters<PoseFn>[0]): void {
  arms(pose, -0.4, -0.4, 0.15, 1.2);
}

const idle: PoseFn = (pose, { time }) => {
  POSES.idle(pose, { phase: 0, speed: 0, time });
  smallArms(pose);
  tail(pose, 0.12 * Math.sin(time * 0.9));
  setJoint(pose, 'head', 0.1 + 0.03 * Math.sin(time * 1.6));
};

const run: PoseFn = (pose, input) => {
  POSES.run(pose, input);
  const s = Math.sin(input.phase);
  smallArms(pose);
  setJoint(pose, 'spine', -0.08, 0.14 * s, 0.1 * s);
  setJoint(pose, 'hips', 0, -0.1 * s, -0.06 * s);
  tail(pose, -0.35 * s);
  pose.drop = 0.1 * Math.abs(s);
};

const sprint: PoseFn = (pose, input) => {
  POSES.sprint(pose, input);
  smallArms(pose);
  setJoint(pose, 'spine', -0.35);
  setJoint(pose, 'neck', -0.25);
  setJoint(pose, 'head', 0.2);
  tail(pose, 0, -0.1); // straight out behind
  pose.drop = 0.08;
};

/** A jump is a heavy crouch, then legs hanging. */
const jump: PoseFn = (pose) => {
  legs(pose, 0.7, -1.0, 0.7, -1.0, false, 0.06);
  smallArms(pose);
  tail(pose, 0, 0.3);
  setJoint(pose, 'spine', -0.15);
};

const fall: PoseFn = (pose, { time }) => {
  legs(pose, 0.3, -0.5, 0.3, -0.5, false, 0.08);
  smallArms(pose);
  tail(pose, 0.1 * Math.sin(time * 6), 0.2);
};

/** The dash: a crouch with the tail slammed down, then head first with the tail straight out. */
const dash: PoseFn = (pose, { progress = 0 }) => {
  if (progress < 0.3) {
    const k = Math.sin(Math.PI * Math.min(1, (progress / 0.3) * 1.2));
    legs(pose, 1.0 * k, -1.2 * k, 1.0 * k, -1.2 * k, false, 0.05);
    setJoint(pose, 'spine', 0.25 * k);
    tail(pose, 0, -0.7 * k); // the tail slams the ground
    smallArms(pose);
    pose.drop = 0.2 * k;
  } else if (progress < 0.8) {
    legs(pose, -0.3, -0.1, -0.3, -0.1, false, 0.01);
    smallArms(pose);
    setJoint(pose, 'spine', 1.1);
    setJoint(pose, 'head', -0.4);
    tail(pose, 0, 0.1);
  } else {
    smallArms(pose);
    legs(pose, 0.3, -0.5, 0.3, -0.5, false, 0.08);
    tail(pose, 0, 0.1);
  }
};

/** Charging a smash jump: sinks into a deeper crouch, arms and tail back, shaking at the top. */
const smash: PoseFn = (pose, { progress = 0, time }) => {
  const c = Math.min(1, progress);
  const shake = c > 0.7 ? Math.sin(time * 60) * 0.03 * (c - 0.7) / 0.3 : 0;
  legs(pose, 1.1 * c, -1.5 * c, 1.1 * c, -1.5 * c, false, 0.05);
  arms(pose, 0.9 * c, 0.9 * c, 0.2, 0.6);
  setJoint(pose, 'spine', 0.35 * c + shake);
  setJoint(pose, 'neck', -0.2 * c);
  setJoint(pose, 'head', -0.2 * c);
  tail(pose, shake * 4, 0.5 * c);
  pose.drop = 0.35 * c;
};

/** A stomping hop: a deep crouch at each landing, legs thrown out at the top, tail up. */
const hop: PoseFn = (pose, { progress = 0 }) => {
  const air = Math.sin(Math.PI * Math.min(1, progress));
  const crouch = (1 - air) ** 3;
  legs(pose, 0.9 * crouch + 0.6 * air, -1.4 * crouch - 0.9 * air, 0.9 * crouch + 0.6 * air, -1.4 * crouch - 0.9 * air, false, 0.06);
  smallArms(pose);
  setJoint(pose, 'spine', -0.2 + 0.25 * crouch);
  setJoint(pose, 'head', 0.15 * air);
  tail(pose, 0, 0.5 * air - 0.2 * crouch);
  pose.drop = 0.2 * crouch;
};

export const GEORGE_DINO_POSES: Record<string, PoseFn> = {
  ...POSES, idle, run, sprint, jump, doubleJump: jump, fall, 'george.dash': dash, 'george.smash': smash, 'george.hop': hop,
};
