import { Vector3 } from 'three';
import { angleDelta } from '../core/math';
import type { MotorSnapshot } from './types';

export function createSnapshot(): MotorSnapshot {
  return {
    position: new Vector3(),
    velocity: new Vector3(),
    groundNormal: new Vector3(0, 1, 0),
    facingYaw: 0,
    stateId: '',
    pose: 'idle',
    stateProgress: 0,
    timeInState: 0,
    grounded: false,
    slopeDeg: 0,
    profile: 'standing',
    headBlocked: false,
    airJumpsLeft: 0,
    sprintHeld: false,
    sprintConfirmed: false,
    attachPoint: null,
  };
}

export function copySnapshot(from: MotorSnapshot, to: MotorSnapshot): void {
  to.position.copy(from.position);
  to.velocity.copy(from.velocity);
  to.groundNormal.copy(from.groundNormal);
  to.facingYaw = from.facingYaw;
  to.stateId = from.stateId;
  to.pose = from.pose;
  to.stateProgress = from.stateProgress;
  to.timeInState = from.timeInState;
  to.grounded = from.grounded;
  to.slopeDeg = from.slopeDeg;
  to.profile = from.profile;
  to.headBlocked = from.headBlocked;
  to.airJumpsLeft = from.airJumpsLeft;
  to.sprintHeld = from.sprintHeld;
  to.sprintConfirmed = from.sprintConfirmed;
  to.attachPoint = from.attachPoint;
}

/** Position and facing interpolate; everything else is the latest tick's. */
export function interpolateSnapshot(
  previous: MotorSnapshot, current: MotorSnapshot, alpha: number, out: MotorSnapshot,
): MotorSnapshot {
  copySnapshot(current, out);
  out.position.lerpVectors(previous.position, current.position, alpha);
  out.facingYaw = previous.facingYaw + angleDelta(previous.facingYaw, current.facingYaw) * alpha;
  return out;
}
