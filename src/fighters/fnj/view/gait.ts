// How F and J get about (§6.2): a jolly run, leaning back with their knees and elbows up and a bounce in
// every step, and a sneaky crouch. Pure: writes into a pose.
import { MathUtils } from 'three';
import { defineSection, num, type SectionValues } from '../../../config/params';
import { setJoint, type Pose } from '../../../presentation/pose';
import { arms, type PoseInput } from '../../../presentation/poses';
import { stance, type LegLengths } from './body';

export const gaitSection = defineSection({
  id: 'gait', label: 'Jolly run', scope: 'fighter', order: 62, collapsed: true,
  params: {
    bounce: num('Bounce', 0.13, 0, 0.5, 0.01, 'm', { hint: 'Twice a stride' }),
    squash: num('Squash', 0.07, 0, 0.3, 0.01, '×', { hint: 'As each foot lands' }),
    lean: num('Leans back', 11, -20, 40, 1, '°', { hint: 'At full speed' }),
  },
});
export type GaitTuning = SectionValues<typeof gaitSection>;

/** Flat out by this speed (m/s). */
const FULL = 8;

/** Off the ground (m) and stretched (+) or squashed (-) at this point of the stride. */
export interface Bounce { hop: number; squash: number }

export function jollyRun(pose: Pose, { phase, speed }: PoseInput, leg: LegLengths, t: GaitTuning, out: Bounce): void {
  const a = Math.min(1, speed / FULL);
  const s = Math.sin(phase), c = Math.cos(phase);
  // Each knee comes up high in front as it passes under him, and the leg reaches out from there.
  const right = 0.2 * a - 0.85 * a * s, left = 0.2 * a + 0.85 * a * s;
  const up = 0.75 * a * Math.max(0, c), other = 0.75 * a * Math.max(0, -c);
  stance(pose, leg, left + up, -0.15 - 1.75 * a * Math.max(0, c), right + other, -0.15 - 1.75 * a * Math.max(0, -c), 0.09);
  // Toes up in front, pushing off behind.
  pose.pitch = MathUtils.degToRad(t.lean) * a;
  // Elbows bent, fists swinging up in front of him, never swept back.
  arms(pose, 0.5 * a - 0.75 * a * s, 0.5 * a + 0.75 * a * s, 0.3, 0.3 + 1.35 * a);
  setJoint(pose, 'spine', 0, 0.2 * a * s, 0.07 * a * s);
  setJoint(pose, 'chest', 0.05 * a, 0.12 * a * s);
  setJoint(pose, 'neck', -0.5 * pose.pitch, -0.2 * a * s);
  setJoint(pose, 'head', -0.35 * pose.pitch, -0.1 * a * s, -0.12 * a * s);
  const high = Math.abs(c);
  out.hop = t.bounce * a * high;
  out.squash = t.squash * a * (1.7 * high - 1);
}

/** Low on bent knees with both hands up in front, tiptoeing. */
export function sneak(pose: Pose, { phase, speed, time }: PoseInput, leg: LegLengths): void {
  const a = Math.min(1, speed / 3), s = Math.sin(phase) * a, breath = 0.03 * Math.sin(3 * time);
  const left = 1 + 0.35 * s, right = 1 - 0.35 * s;
  stance(pose, leg, left, -2.05 + 0.2 * s, right, -2.05 - 0.2 * s, 0.2);
  setJoint(pose, 'spine', -0.22 + breath, 0.1 * s, 0.05 * s);
  setJoint(pose, 'chest', -0.16);
  setJoint(pose, 'neck', 0.16);
  setJoint(pose, 'head', 0.2, 0, -0.05 * s);
  arms(pose, 0.55 + 0.25 * s, 0.55 - 0.25 * s, 0.4, 1.75);
}
