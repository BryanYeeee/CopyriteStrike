import { Vector3, type Quaternion } from 'three';
import type { CorePoseId, MotorSnapshot } from '../../movement/types';
import { ProceduralRig, MODEL_HEIGHT, type Socket } from '../../presentation/ProceduralRig';
import { ActionLayer } from '../../presentation/ActionLayer';
import { clearPose, createPose } from '../../presentation/pose';
import { arms, legs, POSES, streamMantle } from '../../presentation/poses';
import { animationSection } from '../../presentation/tuning';
import type { CharacterPresenter, PresenterContext } from '../types';
import type { Element } from './movementProfiles';
import { ElementMovementView } from './vfx/ElementMovementView';
import { airSeat, flightPitch, glidePose, windPalm, windStrike } from './airPoses';
import { bloodGrip, waterSweep } from './waterActions';
import { fireActions, gather } from './fireActions';
import { avatarParts, GOLD } from './look';

const poseStep = Math.PI / 24;
const axis = new Vector3(1, 0, 0);

export class FourAvatarPresenter implements CharacterPresenter {
  private readonly rig = new ProceduralRig(avatarParts(), GOLD);
  readonly root = this.rig.root;
  private readonly anim;
  private readonly pose = createPose();
  private readonly actions = new ActionLayer();
  private charging = false;
  private readonly effects = new ElementMovementView();
  private readonly off: (() => void)[];
  element: Element = 'air';
  private readonly motion = { phase: 0, speed: 0, time: 0, progress: 0 };

  constructor(ctx: PresenterContext) {
    const { poseSharpness, scarfLift, scarfFullSpeed } = animationSection.params;
    this.anim = ctx.store.register({
      ...animationSection, params: { poseSharpness, scarfLift, scarfFullSpeed },
    }, { owner: ctx.def.id });
    this.root.scale.setScalar(ctx.def.body.standingHeight / MODEL_HEIGHT);
    this.root.add(this.effects.root);
    this.off = [
      ctx.events.on('ability:used', ({ ability, variant }) => {
        if (ability === '4v4t4r.element' && variant) {
          this.effects.clearCast();
          this.element = variant as Element;
          this.effects.electric = false;
          this.charging = false;
          this.actions.stop();
        } else if (ability === '4v4t4r.technique') {
          this.effects.clearCast();
          this.effects.electric = variant === 'lightning';
        } else if (ability === '4v4t4r.primary') {
          if (variant === 'water' || variant === 'blood') this.effects.cast(variant);
          else if (variant === 'air') this.actions.play(windStrike, 0.28);
          else if (variant === 'fire' || variant === 'chargedFire') {
            this.actions.play(fireActions.strike, variant === 'fire' ? 0.29 : 0.42);
          } else if (variant === 'lightning' || variant === 'chargedLightning') {
            this.actions.play(fireActions.discharge, variant === 'lightning' ? 0.32 : 0.46);
          }
        } else if (ability === '4v4t4r.secondary' && variant === 'heal') {
          this.effects.cast('water');
        } else if (ability === '4v4t4r.secondary' && variant === 'airDodge') {
          this.effects.dodge();
        } else if (ability === '4v4t4r.gang' && variant === 'air') {
          this.effects.gust();
        } else if (ability === '4v4t4r.secondary' && (variant === 'fireRing' || variant === 'shockRing')) {
          this.actions.play(fireActions.sweep, 0.55);
        }
      }),
      ctx.events.on('ability:charging', ({ ability, active }) => {
        if (ability === '4v4t4r.primary') this.charging = active;
      }),
      ctx.events.on('movement:jumped', () => this.effects.jump(this.element)),
      ctx.events.on('movement:airJumped', () => this.effects.jump(this.element)),
      ctx.events.on('movement:slideStarted', () => this.effects.slide(this.element)),
    ];
  }

  update(snap: MotorSnapshot, dt: number): void {
    this.root.position.copy(snap.position);
    this.root.rotation.y = snap.facingYaw;
    const motion = this.motion;
    motion.speed = Math.hypot(snap.velocity.x, snap.velocity.z);
    motion.phase += motion.speed * dt * 4;
    motion.time += dt;
    motion.progress = snap.stateProgress;
    clearPose(this.pose);
    (POSES[snap.pose as CorePoseId] ?? POSES.fall)(this.pose, motion);
    const sprinting = snap.pose === 'sprint';
    if (sprinting && this.element === 'air') {
      airSeat(this.pose, motion.time);
    } else if (snap.pose === 'run' && this.element === 'air') {
      this.root.position.y += 0.15 * Math.abs(Math.sin(motion.phase));
    } else if (sprinting && this.element === 'water') {
      legs(this.pose, 0.46, -0.74, 0.74, -1.08, true, 0.12);
      arms(this.pose, 0.25, -0.28, 0.45, 0.5);
    } else if (sprinting && this.element === 'earth') {
      this.root.rotation.y += 0.75;
      legs(this.pose, 0.55, -1.1, 0.42, -0.86, true, 0.42);
      arms(this.pose, 0.48, -0.44, 0.8, 0.4);
    } else if (snap.pose === '4v4t4r.glide') {
      glidePose(this.pose, motion.time, flightPitch(snap.velocity));
    }
    const rolling = snap.pose === 'roll' || snap.pose === 'airRoll' || snap.pose === 'doubleJump';
    this.rig.spin.setFromAxisAngle(axis, rolling ? -Math.PI * 2 * snap.stateProgress : 0);
    if (rolling || snap.pose === '4v4t4r.glide') this.actions.stop();
    else {
      if (this.charging && this.element === 'water') this.effects.cast('blood');
      if (this.effects.casting === 'blood') bloodGrip(this.pose, motion.time);
      else if (this.effects.casting === 'water') waterSweep(this.pose, this.effects.castPhase);
      else if (this.element === 'water' && snap.pose === 'jump') {
        arms(this.pose, -0.32, -0.32, 1.15, 0.24);
      } else if (this.charging && this.element === 'air') windPalm(this.pose);
      else if (this.charging && this.element === 'fire') gather(this.pose, motion.time);
      this.actions.apply(this.pose, this.rig.spin, snap.facingYaw, dt);
    }
    streamMantle(this.pose, motion, snap.velocity.y, this.anim);
    // Snap the authored joint targets, leaving root motion, aim and the wing pitch continuous.
    const angles = this.pose.angles;
    for (let i = 0; i < angles.length; i++) angles[i] = Math.round(angles[i]! / poseStep) * poseStep;
    this.rig.apply(this.pose, 1 - Math.exp(-this.anim.poseSharpness * dt), 1 - Math.exp(-22 * dt));
    if (snap.pose === 'roll') this.rig.settle();
    this.effects.update(snap, this.element, dt, this.rig);
  }

  getSocket(name: Socket, out: Vector3): Vector3 { return this.rig.socket(name, out); }
  getSocketFrame(name: Socket, pos: Vector3, quat: Quaternion): boolean {
    this.rig.socketFrame(name, pos, quat);
    return true;
  }
  dispose(): void {
    for (const off of this.off) off();
    this.effects.dispose();
    this.rig.dispose();
  }
}
