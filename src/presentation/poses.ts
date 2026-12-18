// The movement poses (docs/visual-direction.md §10). Joint angles are art, not tuning.
import { MathUtils } from 'three';
import type { AnimationTuning } from './tuning';
import type { CorePoseId } from '../movement/types';
import { setJoint, type Pose } from './pose';

export interface PoseInput {
  /** Stride phase (rad), driven by distance travelled. */
  phase: number;
  /** Horizontal speed (m/s). */
  speed: number;
  /** Seconds, for breathing and flailing. */
  time: number;
  /** How far through a timed move's phase (0..1), for poses that need it. */
  progress?: number;
  /** A repeating move's cycle (0..1), for poses that follow one: J Christ's windmill. */
  cycle?: number;
  /** The book is out of his hand, so both hands are free. */
  bookOut?: boolean;
}

export type PoseFn = (pose: Pose, input: PoseInput) => void;

/** Legs, with the feet kept level when `flat`. */
export function legs(
  pose: Pose, thighL: number, shinL: number, thighR: number, shinR: number,
  flat = false, spread = 0,
): void {
  setJoint(pose, 'thighL', thighL, 0, -spread);
  setJoint(pose, 'shinL', shinL);
  setJoint(pose, 'footL', flat ? -(thighL + shinL) : 0.2);
  setJoint(pose, 'thighR', thighR, 0, spread);
  setJoint(pose, 'shinR', shinR);
  setJoint(pose, 'footR', flat ? -(thighR + shinR) : 0.2);
}

export function arms(
  pose: Pose, left: number, right: number, spread: number, elbow: number,
): void {
  setJoint(pose, 'upperArmL', left, 0, -spread);
  setJoint(pose, 'foreArmL', elbow);
  setJoint(pose, 'upperArmR', right, 0, spread);
  setJoint(pose, 'foreArmR', elbow);
}

const idle: PoseFn = (pose, { time }) => {
  const breath = Math.sin(time * 2) * 0.025;
  setJoint(pose, 'spine', -0.04 + breath);
  setJoint(pose, 'head', 0.03 - breath);
  arms(pose, 0.05, 0.05, 0.13 + breath, 0.25);
  legs(pose, 0.02, -0.05, 0.02, -0.05, true, 0.05);
};

const run: PoseFn = (pose, { phase, speed }) => {
  const a = Math.min(1, speed / 8);
  const s = Math.sin(phase);
  const c = Math.cos(phase);
  legs(
    pose,
    a * (0.85 * s + 0.1), -0.12 - a * 1.2 * Math.max(0, c),
    a * (-0.85 * s + 0.1), -0.12 - a * 1.2 * Math.max(0, -c),
  );
  arms(pose, -a * 0.85 * s, a * 0.85 * s, 0.14, 0.3 + a * 0.9);
  setJoint(pose, 'spine', -0.2 * a, 0.12 * a * s);
  setJoint(pose, 'head', 0.14 * a);
  pose.drop = 0.04 * a * Math.abs(s);
};

/** A ninja run: torso pitched forward, arms swept back and held. */
const sprint: PoseFn = (pose, { phase }) => {
  const s = Math.sin(phase);
  const c = Math.cos(phase);
  legs(
    pose,
    1.05 * s + 0.25, -0.2 - 1.6 * Math.max(0, c),
    -1.05 * s + 0.25, -0.2 - 1.6 * Math.max(0, -c),
  );
  arms(pose, -1.25 + 0.08 * s, -1.25 - 0.08 * s, 0.32, 0.15);
  setJoint(pose, 'spine', -0.45);
  setJoint(pose, 'chest', -0.18);
  setJoint(pose, 'neck', 0.3);
  setJoint(pose, 'head', 0.25);
  pose.drop = 0.01 + 0.02 * Math.abs(s);
};

const crouch: PoseFn = (pose, { phase, speed }) => {
  const a = Math.min(1, speed / 3.5);
  const s = Math.sin(phase) * a;
  legs(pose, 1.32 + 0.25 * s, -2.4, 1.32 - 0.25 * s, -2.4, true, 0.12);
  arms(pose, 0.5 + 0.2 * s, 0.5 - 0.2 * s, 0.3, 0.9);
  setJoint(pose, 'spine', -0.82);
  setJoint(pose, 'chest', -0.4);
  setJoint(pose, 'neck', 0.45);
  setJoint(pose, 'head', 0.45);
  pose.drop = 0.6;
};

const jump: PoseFn = (pose) => {
  legs(pose, 1.25, -1.75, 0.6, -1.3);
  arms(pose, 2.3, 2.55, 0.35, 0.5);
  setJoint(pose, 'spine', -0.12);
};

const tuck: PoseFn = (pose) => {
  legs(pose, 1.9, -2.3, 1.9, -2.3);
  arms(pose, 1.1, 1.1, 0.22, 1.8);
  setJoint(pose, 'spine', -0.55);
  setJoint(pose, 'chest', -0.35);
  setJoint(pose, 'neck', -0.4);
};

const roll: PoseFn = (pose, input) => {
  tuck(pose, input);
  pose.drop = 0.36;
};

const fall: PoseFn = (pose, { time }) => {
  const flail = Math.sin(time * 9) * 0.14;
  arms(pose, 0.3 + flail, 0.3 - flail, 1.25, 0.35);
  legs(pose, 0.35 + flail, -0.7, -0.1 - flail, -0.5, false, 0.16);
  setJoint(pose, 'spine', 0.06);
  setJoint(pose, 'head', -0.12);
};

/** Leaning back, lead leg out, rear leg tucked, one hand trailing near the ground. */
const slide: PoseFn = (pose) => {
  pose.pitch = 0.9;
  pose.drop = 0.69;
  legs(pose, 0.85, -2.6, 0.75, -0.12);
  setJoint(pose, 'footL', 0.9); // the tucked foot lies along the ground
  setJoint(pose, 'upperArmL', -0.5, 0, -0.65);
  setJoint(pose, 'foreArmL', 0.2);
  setJoint(pose, 'upperArmR', 0.25, 0, 0.35);
  setJoint(pose, 'foreArmR', 0.9);
  setJoint(pose, 'spine', -0.35);
  setJoint(pose, 'neck', -0.35);
  setJoint(pose, 'head', -0.2);
};

/** The starting point for the swing; the presenter shapes it from the rope. */
const swing: PoseFn = (pose) => {
  arms(pose, 0.6, 3, 0.15, 0.2);
  legs(pose, 0.1, -0.5, -0.1, -0.7);
};

/** Both arms thrown at the anchor, legs trailing; the presenter points the body. */
const zip: PoseFn = (pose) => {
  arms(pose, 3, 3, 0.16, 0.1);
  legs(pose, -0.1, -0.35, -0.3, -0.7);
  setJoint(pose, 'head', 0.2);
};

/** Flat to a wall ahead, limbs splayed; the left arm moves with the right leg. */
const wallCrawl: PoseFn = (pose, { phase, speed }) => {
  const step = Math.sin(phase) * Math.min(1, speed / 3);
  setJoint(pose, 'upperArmL', 2.45 + 0.4 * step, 0, -0.65);
  setJoint(pose, 'foreArmL', 0.55 - 0.35 * step);
  setJoint(pose, 'upperArmR', 2.45 - 0.4 * step, 0, 0.65);
  setJoint(pose, 'foreArmR', 0.55 + 0.35 * step);
  legs(pose, 0.75 - 0.4 * step, -1.6, 0.75 + 0.4 * step, -1.6, false, 0.75);
  setJoint(pose, 'spine', -0.1);
  setJoint(pose, 'neck', 0.3);
  setJoint(pose, 'head', 0.4);
};

/** Legs straight out, arms swept back; the presenter lays the body along the flight. */
const dropKick: PoseFn = (pose) => {
  legs(pose, 0.05, -0.05, 0.12, -0.08);
  arms(pose, -0.9, -0.9, 0.4, 0.2);
  setJoint(pose, 'neck', -0.45);
  setJoint(pose, 'head', -0.35);
};

export const POSES: Record<CorePoseId, PoseFn> = {
  idle, run, sprint, crouch, jump, doubleJump: tuck, fall, slide, roll, airRoll: tuck, swing,
  zip, wallCrawl, dropKick,
};

/** Lift the trailing stole with speed, compensating for the body's lean in a slide. */
export function streamMantle(
  pose: Pose, input: PoseInput, verticalSpeed: number,
  tuning: Pick<AnimationTuning, 'scarfFullSpeed' | 'scarfLift'>,
): void {
  const flow = Math.min(1, Math.hypot(input.speed, verticalSpeed) / tuning.scarfFullSpeed);
  const lift = -0.12 - MathUtils.degToRad(tuning.scarfLift) * flow - pose.pitch;
  const phase = input.time * 9;
  const amplitude = 0.18 * flow;
  setJoint(pose, 'scarf1', lift * 0.75 + Math.sin(phase) * amplitude);
  setJoint(pose, 'scarf2', lift * 0.15 + Math.sin(phase - 1.4) * amplitude);
  setJoint(pose, 'scarf3', lift * 0.1 + Math.sin(phase - 2.8) * amplitude);
}
