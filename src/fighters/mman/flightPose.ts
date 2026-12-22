// The casual flight and its take-off (docs/characters/m-man.md §6.4): pitched toward where he's
// going, one soft fist leading, one knee bent. Not the two-fist line, which is the zoom's.
import { MathUtils } from 'three';
import { defineSection, num, type SectionValues } from '../../config/params';
import type { MotorSnapshot } from '../../movement/types';
import { setJoint, type Pose } from '../../presentation/pose';

export const flightLookSection = defineSection({
  id: 'flightLook', label: 'Flight look', scope: 'fighter', order: 66, collapsed: true,
  params: {
    takeoffDip: num('Take-off dip', 0.08, 0, 0.25, 0.01, 's'),
    takeoffBlend: num('Take-off blend', 0.25, 0.05, 0.75, 0.01, 's'),
    flightPitch: num('Flight pitch', 65, 0, 90, 1, 'deg'),
    landingBlend: num('Blend out', 0.2, 0.05, 0.6, 0.01, 's'),
    bankMax: num('Max bank', 35, 0, 60, 1, 'deg'),
  },
});
export type FlightLookTuning = SectionValues<typeof flightLookSection>;

/** At this speed he is fully stretched out (m/s). */
const FULL_SPEED = 14;
const BOOST_FLATTER = MathUtils.degToRad(10);

/**
 * `time` since take-off drives the dip and the rotation into the flight pitch. `full` holds the
 * stretched-out level flight whatever the velocity, for moves made while flying.
 */
export function flightPose(
  pose: Pose, snap: MotorSnapshot, time: number, clock: number, tuning: FlightLookTuning,
  full = false,
): void {
  const { x, y, z } = snap.velocity;
  const flat = Math.hypot(x, z);
  const fast = full ? 1 : Math.min(1, Math.hypot(flat, y) / FULL_SPEED);
  const climb = !full && flat + Math.abs(y) > 0.1 ? Math.atan2(y, flat) : 0;
  const rise = MathUtils.smoothstep(time, tuning.takeoffDip, tuning.takeoffDip + tuning.takeoffBlend);
  const boost = snap.sprintHeld ? 1 : 0;
  const lean = MathUtils.clamp(
    MathUtils.degToRad(tuning.flightPitch) + boost * BOOST_FLATTER - climb, 0, 2.4,
  );
  pose.pitch = -lean * fast * rise;
  pose.drop = 0;

  setJoint(pose, 'chest', 0.08);
  setJoint(pose, 'neck', -pose.pitch * 0.35);
  setJoint(pose, 'head', -pose.pitch * 0.4 + 0.08);
  // Right fist leading, soft.
  setJoint(pose, 'upperArmR', MathUtils.lerp(1.3, 2.75, fast), 0, 0.2);
  setJoint(pose, 'foreArmR', MathUtils.lerp(0.8, 0.3, fast));
  // Left hand on the hip when slow, trailing along his side when fast.
  setJoint(pose, 'upperArmL', MathUtils.lerp(0.04, -0.2, fast), 0, -MathUtils.lerp(0.67, 0.22, fast));
  setJoint(pose, 'foreArmL', 0.1, 0.36 * (1 - fast), 1.57 * (1 - fast));
  const paddle = Math.sin(clock * 2.6) * 0.07;
  setJoint(pose, 'thighL', 0.5 + paddle);
  setJoint(pose, 'shinL', -1.05 - paddle);
  setJoint(pose, 'footL', -0.7);
  setJoint(pose, 'thighR', -0.04 - 0.2 * boost);
  setJoint(pose, 'shinR', -0.1 + 0.08 * boost);
  setJoint(pose, 'footR', -0.9);

  // Before he rotates: knees tuck and arms dip.
  if (time >= tuning.takeoffDip) return;
  for (const side of ['L', 'R'] as const) {
    setJoint(pose, `thigh${side}`, 0.9);
    setJoint(pose, `shin${side}`, -1.5);
    setJoint(pose, `upperArm${side}`, -0.35, 0, side === 'L' ? -0.4 : 0.4);
    setJoint(pose, `foreArm${side}`, 0.4);
  }
}
