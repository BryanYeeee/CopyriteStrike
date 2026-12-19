import { Vector3 } from 'three';
import type { CorePoseId, MotorSnapshot } from '../../movement/types';
import { clearPose, createPose, setJoint, type Pose } from '../../presentation/pose';
import { legs, POSES, streamMantle } from '../../presentation/poses';
import type { FloorContact, Socket } from '../../presentation/ProceduralRig';
import { animationSection, type AnimationTuning } from '../../presentation/tuning';
import type { CharacterPresenter, PresenterContext } from '../types';
import { FLIGHT } from './flight';
import { createMManRig } from './look';

const tumbleAxis = new Vector3(-1, 0, 0);
// The raised emblem and folded cape both extend beyond the shared rig's roll contacts.
const contacts: FloorContact[] = [
  ['head', 0.32, 0.04, -0.12], ['head', 0.24, 0.04, 0.11],
  ['chest', 0.22, 0.07, -0.28], ['chest', 0.07, 0.065, -0.31], ['hips', 0, 0.14],
  ['scarf1', 0, 0.03], ['scarf2', 0, 0.03], ['scarf3', 0, 0.03], ['scarf3', -0.36, 0.03],
  ['handL', -0.04, 0.07], ['handR', -0.04, 0.07], ['shinL', 0, 0.09], ['shinR', 0, 0.09],
  ['footL', 0, 0.055], ['footR', 0, 0.055], ['footL', 0, 0.055, -0.18], ['footR', 0, 0.055, -0.18],
];

function heroPose(pose: Pose, time: number): void {
  const breath = 0.02 * Math.sin(time * 2);
  setJoint(pose, 'spine', 0.045 + breath);
  setJoint(pose, 'head', -0.04 - breath);
  legs(pose, 0.03, -0.06, 0.03, -0.06, true, 0.09);
  // Elbows out, knuckles on the belt, leaving the emblem clear.
  setJoint(pose, 'upperArmL', 0.04, 0, -0.67 - breath);
  setJoint(pose, 'upperArmR', 0.04, 0, 0.67 + breath);
  setJoint(pose, 'foreArmL', 0.08, 0.36, 1.57);
  setJoint(pose, 'foreArmR', 0.08, -0.36, -1.57);
  setJoint(pose, 'scarf1', -0.14);
}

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
  private readonly pose = createPose();
  private readonly input = { time: 0, phase: 0, speed: 0 };

  constructor(private readonly ctx: PresenterContext) {
    this.rig = createMManPortrait(ctx.def.body.standingHeight);
    this.anim = ctx.store.register(animationSection, { owner: ctx.def.id });
  }

  get root() { return this.rig.root; }

  update(snap: MotorSnapshot, dt: number): void {
    const { pose, rig, input, anim } = this;
    rig.root.position.copy(snap.position);
    rig.root.rotation.y = snap.facingYaw;
    input.time += dt;
    input.speed = Math.hypot(snap.velocity.x, snap.velocity.z);
    input.phase += 2 * Math.PI * dt * input.speed / anim.strideLength;
    const rolling = snap.pose === 'roll' || snap.pose === 'airRoll';
    clearPose(pose);
    if (snap.pose === 'idle' || (snap.pose === 'fall' && snap.timeInState === 0)) heroPose(pose, input.time);
    else if (snap.pose === FLIGHT) flightPose(pose, snap, input.time);
    else {
      const shape = POSES[snap.pose as CorePoseId] ?? POSES.idle;
      shape(pose, input);
      streamMantle(pose, input, snap.velocity.y, anim);
      if (rolling) {
        setJoint(pose, 'scarf1', 0.18);
        setJoint(pose, 'scarf2', 0.86);
        setJoint(pose, 'scarf3', 1.3);
      }
    }
    const alpha = 1 - Math.exp(-anim.poseSharpness * dt);
    const blend = this.ctx.tuning.slide.slideTransitionTime;
    rig.spin.setFromAxisAngle(tumbleAxis, rolling ? 2 * Math.PI * snap.stateProgress : 0);
    rig.apply(pose, alpha, blend > 0 ? 1 - Math.exp(-4 * dt / blend) : 1);
    if (rolling || snap.pose === 'slide' || snap.pose === 'crouch') rig.settle(contacts, snap.pose === 'roll');
  }

  getSocket(name: Socket, out: Vector3): Vector3 { return this.rig.socket(name, out); }

  dispose(): void {
    this.rig.dispose();
  }
}
