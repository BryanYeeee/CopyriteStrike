// Thin dispatcher: picks a pose, floats the figure and drives its extras. Presentation only.
import { Vector3 } from 'three';
import type { MotorSnapshot } from '../../movement/types';
import { clearPose, createPose, setJoint, type Pose } from '../../presentation/pose';
import { legs } from '../../presentation/poses';
import { MODEL_HEIGHT, type FloorContact, type Socket } from '../../presentation/ProceduralRig';
import { animationSection, type AnimationTuning } from '../../presentation/tuning';
import type { CharacterPresenter, PresenterContext } from '../types';
import { faceSection, Sparkle, type FaceTuning } from './face';
import { floatSection, FloatMotion, type FloatTuning } from './floatMotion';
import { FLIGHT } from './flight';
import { createMManRig } from './look';
import { heroPose, movementPose } from './poses';

// The raised emblem and folded cape both extend beyond the shared rig's roll contacts.
const contacts: FloorContact[] = [
  ['head', 0.32, 0.04, -0.12], ['head', 0.24, 0.04, 0.11],
  ['chest', 0.22, 0.07, -0.19], ['chest', 0.07, 0.065, -0.21], ['hips', 0, 0.14],
  ['scarf1', 0, 0.03], ['scarf2', 0, 0.03], ['scarf3', 0, 0.03], ['scarf3', -0.36, 0.03],
  ['handL', -0.04, 0.07], ['handR', -0.04, 0.07], ['shinL', 0, 0.09], ['shinR', 0, 0.09],
  ['footL', 0, 0.055], ['footR', 0, 0.055], ['footL', 0, 0.055, -0.18], ['footR', 0, 0.055, -0.18],
];

function flightPose(pose: Pose, snap: MotorSnapshot, time: number): void {
  const pitch = Math.atan2(snap.velocity.y, Math.hypot(snap.velocity.x, snap.velocity.z));
  pose.pitch = Math.min(0, pitch - 1.05);
  setJoint(pose, 'neck', -pose.pitch * 0.32);
  setJoint(pose, 'head', -pose.pitch * 0.38);
  setJoint(pose, 'upperArmR', 2.96, 0, 0.18);
  setJoint(pose, 'upperArmL', -0.35, 0, -0.45);
  setJoint(pose, 'foreArmL', 0.28);
  legs(pose, 0.32, -0.58, 0.03, -0.09, false, 0.08);
  setJoint(pose, 'scarf1', -0.14);
  setJoint(pose, 'scarf2', 0.13 * Math.sin(time * 8));
  setJoint(pose, 'scarf3', 0.18 * Math.sin(time * 8 - 1.4));
}

export function createMManPortrait(height: number) {
  const rig = createMManRig(height);
  const pose = createPose();
  heroPose(pose, 0);
  rig.apply(pose, 1, 1);
  return rig;
}

export class MManPresenter implements CharacterPresenter {
  private readonly rig;
  private readonly anim: AnimationTuning;
  private readonly float: FloatTuning;
  private readonly face: FaceTuning;
  private readonly pose = createPose();
  private readonly motion = new FloatMotion();
  private readonly sparkle = new Sparkle();
  private time = 0;

  constructor(private readonly ctx: PresenterContext) {
    this.rig = createMManPortrait(ctx.def.body.standingHeight);
    this.rig.mount('head', this.sparkle.object);
    const owner = ctx.def.id;
    this.anim = ctx.store.register(animationSection, { owner });
    this.float = ctx.store.register(floatSection, { owner });
    this.face = ctx.store.register(faceSection, { owner });
  }

  get root() { return this.rig.root; }

  update(snap: MotorSnapshot, dt: number): void {
    const { pose, rig, motion, anim } = this;
    rig.root.position.copy(snap.position);
    rig.root.rotation.y = snap.facingYaw;
    this.time += dt;
    motion.update(snap, dt, this.float, anim.poseSharpness);
    clearPose(pose);
    if (snap.pose === FLIGHT) flightPose(pose, snap, this.time);
    else movementPose(pose, snap, this.time, motion.side, motion.ahead);
    // The float rides on the pose's drop, so the root and its floor stay at the capsule's feet.
    pose.drop -= motion.lift / (this.ctx.def.body.standingHeight / MODEL_HEIGHT);
    pose.pitch *= 1 - Math.min(1, Math.abs(motion.side));
    this.sparkle.update(dt, snap.pose === 'idle', this.face);
    const alpha = 1 - Math.exp(-anim.poseSharpness * dt);
    const blend = this.ctx.tuning.slide.slideTransitionTime;
    motion.tilt(rig.tilt);
    rig.apply(pose, alpha, blend > 0 ? 1 - Math.exp(-4 * dt / blend) : 1);
    if (snap.pose === 'slide') rig.settle(contacts);
  }

  getSocket(name: Socket, out: Vector3): Vector3 { return this.rig.socket(name, out); }

  dispose(): void {
    this.sparkle.dispose();
    this.rig.dispose();
  }
}
