import { Vector3 } from 'three';
import { angleDelta } from '../core/math';
import type { MotorSnapshot } from './types';

export function createSnapshot(): MotorSnapshot {
  return {
    position: new Vector3(),
    velocity: new Vector3(),
    groundCollider: null, groundNormal: new Vector3(0, 1, 0),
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
    airRollsLeft: 0,
    wallTouching: false,
    wallNormal: new Vector3(0, 0, 1),
    aimDir: new Vector3(0, 0, -1),
    sprintHeld: false,
    sprintConfirmed: false,
    attachPoint: null,
    carried: new Vector3(),
    lag: new Vector3(),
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
  to.airRollsLeft = from.airRollsLeft;
  to.wallTouching = from.wallTouching;
  to.wallNormal.copy(from.wallNormal);
  to.aimDir.copy(from.aimDir);
  to.sprintHeld = from.sprintHeld;
  to.sprintConfirmed = from.sprintConfirmed;
  to.attachPoint = from.attachPoint;
  to.carried.copy(from.carried);
}

/** Position and facing interpolate; everything else is the latest tick's. */
export function interpolateSnapshot(
  previous: MotorSnapshot, current: MotorSnapshot, alpha: number, out: MotorSnapshot,
): MotorSnapshot {
  copySnapshot(current, out);
  out.position.lerpVectors(previous.position, current.position, alpha);
  out.lag.subVectors(current.position, out.position);
  out.facingYaw = previous.facingYaw + angleDelta(previous.facingYaw, current.facingYaw) * alpha;
  return out;
}
