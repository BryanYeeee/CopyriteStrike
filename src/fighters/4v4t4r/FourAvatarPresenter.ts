import { setJoint } from '../../presentation/pose';
import { Vector3, type Quaternion } from 'three';
import type { CorePoseId, MotorSnapshot } from '../../movement/types';
import { angleDelta } from '../../core/math';
import { ProceduralRig, MODEL_HEIGHT, type Socket } from '../../presentation/ProceduralRig';
import { clearPose, createPose } from '../../presentation/pose';
import { arms, legs, POSES, streamMantle } from '../../presentation/poses';
import { ActionLayer } from '../../presentation/ActionLayer';
import { animationSection } from '../../presentation/tuning';
import type { CharacterPresenter, PresenterContext } from '../types';
import type { Element } from './movementProfiles';
import { ElementMovementView, scooterLift } from './vfx/ElementMovementView';
import {
  clap, CLAP_CONTACT, cross, crossPlanted, jab, jabPlanted, bigCross, bigJab, BIG_CONTACT, BOLT_CONTACT, boltLunge,
  boltThrow, PUNCH_TIME,
} from './fire/actions';
import { cranePose, skatePose, divePose } from './fire/poses';
import { ElementStance } from './elementStances';
import { bloodLift, bloodReach, bloodSlam, cloudLeft, cloudRight, freezeWard, freezeWardAir, thawRise, cloudLeftMoving, cloudRightMoving, wavePush, wavePushAir } from './water/actions';
import { carryArms, carryOneArm, pullArms, raiseStomp, wallKick, wallPunch, wallThrow } from './earth/actions';
import { exhale, inhalePose, slashDown, slashUp } from './air/actions';
import { airSeat, ballPush, flightPitch, glidePose, jetLean, jetPose } from './air/poses';
import { AvatarEyes } from './avatar/eyes';
import { FLIGHT_ID } from './avatar/AvatarFlightState';
import { floatPose, pushLeft, pushRight, sweepArms } from './avatar/poses';
import { StanceView } from './stance/StanceView';
import { STANCE_ACTIONS, STANCE_TIME } from './stance/actions';
import { CastFlourish } from './vfx/CastFlourish';
import { avatarParts, GOLD } from './look';

const poseStep = Math.PI / 24;
const axis = new Vector3(1, 0, 0);
const lean = new Vector3();
const up = new Vector3(0, 1, 0);
/** How far the hover leans into its travel (rad). */
const HOVER_LEAN = 0.44;
/** Climbing onto the scooter, and getting off it (s). */
const MOUNT_TIME = 0.28;
const DISMOUNT_TIME = 0.12;
/** The extra hop at the middle of the climb (model m). */
const MOUNT_HOP = 0.35;
/** Reach of the broken ground under a Bloodbend slam (m). */
const BLOOD_CRACK = 4;
const slammed = new Vector3();

export class FourAvatarPresenter implements CharacterPresenter {
  private readonly rig = new ProceduralRig(avatarParts(), GOLD);
  readonly root = this.rig.root;
  private readonly anim;
  private readonly pose = createPose();
  private readonly effects = new ElementMovementView();
  private readonly actions = new ActionLayer();
  private readonly stance = new ElementStance();
  private readonly aura: StanceView;
  private readonly flourish = new CastFlourish();
  /** The stance whose tailwind to draw, and her speed, from the last frame. */
  private windy = false;
  private speed = 0;
  /** Metres of a landing impact waiting to be drawn. */
  private slam = 0;
  private readonly eyes: AvatarEyes;
  /** How large the Avatar State makes her. */
  private giant = 1;
  private readonly baseScale: number;
  /** How large she is drawn now, easing to the Avatar's size. */
  private grown = 1;
  private leftPalm = false;
  private rebuilding = false;
  private flat = false;
  private yaw = 0;
  private bank = 0;
  private grounded = true;
  private cloud = 0;
  private inhaling = false;
  private hauling: 'wallPull' | 'wallCarry' | null = null;
  /** 0 on foot, 1 seated on the scooter. */
  private mount = 0;
  private readonly off: (() => void)[];
  element: Element = 'air';
  private readonly motion = { phase: 0, speed: 0, time: 0, progress: 0 };

  constructor(ctx: PresenterContext) {
    const { poseSharpness, scarfLift, scarfFullSpeed } = animationSection.params;
    this.anim = ctx.store.register({
      ...animationSection, params: { poseSharpness, scarfLift, scarfFullSpeed },
    }, { owner: ctx.def.id });
    this.baseScale = ctx.def.body.standingHeight / MODEL_HEIGHT;
    this.root.scale.setScalar(this.baseScale);
    this.eyes = new AvatarEyes(this.rig);
    this.root.add(this.effects.root);
    this.aura = new StanceView(this.rig);
    this.effects.root.add(this.aura.root);
    this.aura.root.add(this.flourish.root);
    this.off = [
      ctx.events.on('combat:slammed', ({ x, y, z }) => this.aura.slam(slammed.set(x, y, z), BLOOD_CRACK)),
      ctx.events.on('ability:used', ({ ability, variant, hand, duration }) => {
        if (ability === '4v4t4r.avatar') {
          if (variant === 'start') {
            this.eyes.lit = true;
            this.giant = duration ?? 1;
          }
          else if (variant === 'end') this.eyes.lit = this.rebuilding = false;
          else if (variant === 'rebuild' || variant === 'rebuildEnd') this.rebuilding = variant === 'rebuild';
          else if (variant === 'volley') {
            this.leftPalm = !this.leftPalm;
            this.actions.play(this.leftPalm ? pushLeft : pushRight, 0.3);
          }
        } else if (ability === '4v4t4r.stance') {
          if (variant === 'impact' || variant === 'impactFlat') {
            this.slam = duration ?? 0;
            this.flat = variant === 'impactFlat';
          }
          else {
            this.aura.stance = variant === 'air' || variant === 'earth' ? variant : null;
            this.windy = variant === 'air';
            if (variant && variant in STANCE_ACTIONS) {
              this.flourish.cast(variant as Element, this.root.position, this.root.rotation.y);
              this.actions.play(STANCE_ACTIONS[variant as Element], STANCE_TIME);
            }
          }
        } else if (ability === '4v4t4r.element' && variant) {
          this.element = variant as Element;
          this.actions.stop();
        } else if (variant === 'punch') {
          // The left hand may be holding a wall.
          const left = hand === 'L' && !this.hauling;
          // Standing, the whole body sinks into the stance; on the move it is all arms.
          const planted = this.grounded && this.speed < 1.5 && !this.hauling;
          if (duration) this.actions.play(left ? bigJab : bigCross, duration / BIG_CONTACT);
          else this.actions.play(left ? (planted ? jabPlanted : jab) : planted ? crossPlanted : cross, PUNCH_TIME);
        } else if (variant === 'clap') {
          this.actions.play(clap, (duration ?? 0.07) / CLAP_CONTACT);
        } else if (variant === 'slashDown' || variant === 'slashUp') {
          this.actions.play(variant === 'slashDown' ? slashDown : slashUp, 0.25);
        } else if (variant === 'inhale') {
          this.inhaling = true;
        } else if (variant === 'inhaleEnd') {
          this.inhaling = false;
        } else if (variant === 'steam') {
          this.actions.play(exhale, duration ?? 0.4);
        } else if (variant === 'raise') {
          this.actions.play(raiseStomp, (duration ?? 0.2) / 0.34);
        } else if (variant === 'wallKick' || variant === 'wallPunch') {
          // In the air there is nothing to sink into: always the kick.
          const kick = variant === 'wallKick' || !this.grounded;
          this.actions.play(kick ? wallKick : wallPunch, kick ? 0.72 : 0.45);
        } else if (variant === 'wallPull' || variant === 'wallCarry') {
          this.hauling = variant;
        } else if (variant === 'wallDrop' || variant === 'wallThrow') {
          this.hauling = null;
          if (variant === 'wallThrow') this.actions.play(wallThrow, 0.35);
        } else if (variant === 'wave' || variant === 'waterBall') {
          this.cloud = 0;
          this.flourish.cast('wave', this.root.position, this.root.rotation.y);
          this.actions.play(this.grounded ? wavePush : wavePushAir, 0.45);
        } else if (variant === 'waveHold') {
          this.actions.stop();
          const still = this.grounded && this.speed < 1.5;
          const [left, right] = still ? [cloudLeft, cloudRight] : [cloudLeftMoving, cloudRightMoving];
          this.flourish.cast('wave', this.root.position, this.root.rotation.y);
          this.actions.play(this.cloud++ % 2 === 0 ? left : right, duration ?? 0.35);
        } else if (variant === 'freeze' || variant === 'thaw') {
          if (variant === 'freeze') this.flourish.cast('freeze', this.root.position, this.root.rotation.y);
          if (variant === 'thaw') this.actions.play(thawRise, 0.55);
          else this.actions.play(this.grounded ? freezeWard : freezeWardAir, 0.55);
        } else if (variant === 'bloodCast') {
          this.actions.play(bloodReach, (duration ?? 0.2) + 0.15);
        } else if (variant === 'bloodLift') {
          this.actions.play(bloodLift, 0.8);
        } else if (variant === 'bloodSlam') {
          this.actions.play(bloodSlam, 0.45);
        } else if (variant === 'lightningWindup') {
          this.actions.play(this.grounded ? boltLunge : boltThrow, (duration ?? 0.25) / BOLT_CONTACT);
        } else if (variant === 'fireDive') {
          this.actions.stop();
        } else if (ability === '4v4t4r.motion') {
          this.effects.scooter = variant === 'scooterReady';
          if (variant === 'scooterBall') this.actions.play(ballPush, 0.3);
        }
      }),
      ctx.events.on('movement:jumped', () => this.effects.jump(this.element)),
      ctx.events.on('movement:airJumped', () => this.effects.jump(this.element)),
      ctx.events.on('movement:slideStarted', () => this.effects.slide(this.element)),
    ];
  }

  update(snap: MotorSnapshot, dt: number): void {
    this.grounded = snap.grounded;
    this.root.position.copy(snap.position);
    const size = this.eyes.lit ? this.giant : 1;
    this.grown += (size - this.grown) * (1 - Math.exp(-7 * dt));
    this.root.scale.setScalar(this.baseScale * this.grown);
    this.eyes.update(dt);
    this.root.rotation.y = snap.facingYaw;
    const motion = this.motion;
    motion.speed = Math.hypot(snap.velocity.x, snap.velocity.z);
    motion.phase += motion.speed * dt * 4;
    motion.time += dt;
    motion.progress = snap.stateProgress;
    clearPose(this.pose);
    (POSES[snap.pose as CorePoseId] ?? POSES.fall)(this.pose, motion);
    // How hard she is turning, smoothed, for the lean into a curve.
    const turn = dt > 0 ? angleDelta(this.yaw, snap.facingYaw) / dt : 0;
    this.yaw = snap.facingYaw;
    this.bank += (Math.max(-0.25, Math.min(0.25, turn * 0.07)) - this.bank) * (1 - Math.exp(-8 * dt));
    if (snap.pose === 'idle' || snap.pose === 'run') {
      this.stance.apply(this.pose, this.element, snap.pose, motion, this.bank, dt);
    }
    const sprinting = snap.pose === 'sprint';
    const riding = sprinting && this.element === 'air' && this.effects.scooter;
    this.mount = riding
      ? Math.min(1, this.mount + dt / MOUNT_TIME)
      : Math.max(0, this.mount - dt / DISMOUNT_TIME);
    const rise = this.mount * this.mount * (3 - 2 * this.mount);
    const hop = riding ? MOUNT_HOP * Math.sin(Math.PI * this.mount) : 0;
    this.root.position.y += (scooterLift() * rise + hop) * this.root.scale.y;
    if (riding) {
      airSeat(this.pose, motion.time);
    } else if (sprinting && this.element === 'fire') {
      skatePose(this.pose, motion.time);
      this.root.position.y += (0.14 + 0.03 * Math.sin(motion.time * 7)) * this.root.scale.y;
    } else if (sprinting && this.element === 'water') {
      legs(this.pose, 0.46, -0.74, 0.74, -1.08, true, 0.12);
      setJoint(this.pose, 'spine', -0.6);
      setJoint(this.pose, 'head', 0.5);
      arms(this.pose, -1.35, -1.35, 0.22, 0.05);
    } else if (sprinting && this.element === 'earth') {
      this.root.rotation.y += 0.75;
      legs(this.pose, 0.55, -1.1, 0.42, -0.86, true, 0.42);
      arms(this.pose, 0.48, -0.44, 0.8, 0.4);
    } else if (snap.pose === '4v4t4r.backflip') {
      POSES.doubleJump(this.pose, motion);
    } else if (snap.pose === FLIGHT_ID) {
      const lean = Math.min(0.52, Math.hypot(snap.velocity.x, snap.velocity.z) * 0.04);
      floatPose(this.pose, motion.time, lean, Math.max(-0.35, Math.min(0.35, snap.velocity.y * 0.04)));
      if (this.rebuilding) sweepArms(this.pose, motion.time);
    } else if (snap.pose === '4v4t4r.jet') {
      jetPose(this.pose, jetLean(snap.velocity));
    } else if (snap.pose === '4v4t4r.hover') {
      cranePose(this.pose);
      this.root.position.y += 0.03 * Math.sin(motion.time * 4);
    } else if (snap.pose === '4v4t4r.fireDive') {
      divePose(this.pose, snap.stateProgress);
    } else if (snap.pose === '4v4t4r.glide') {
      glidePose(this.pose, motion.time, flightPitch(snap.velocity));
    }
    if (this.hauling) {
      // No surfing under a wall.
      if (sprinting) {
        this.root.rotation.y = snap.facingYaw;
        clearPose(this.pose);
        POSES.run!(this.pose, motion);
      }
      (this.hauling === 'wallCarry' ? carryArms : pullArms)(this.pose, motion.time);
    }
    if (this.inhaling) inhalePose(this.pose, motion.time);
    const working = this.hauling === 'wallCarry' && this.actions.busy;
    const rolling = snap.pose === 'roll' || snap.pose === 'airRoll' || snap.pose === 'doubleJump';
    this.tilt(snap);
    // A backflip turns the other way.
    const turns = snap.pose === '4v4t4r.backflip' ? 1 : rolling ? -1 : 0;
    this.rig.spin.setFromAxisAngle(axis, turns * Math.PI * 2 * snap.stateProgress);
    if (this.element === 'water' && snap.pose === 'jump') arms(this.pose, -0.32, -0.32, 1.15, 0.24);
    if (rolling || snap.pose === '4v4t4r.glide' || snap.pose === '4v4t4r.jet') this.actions.stop();
    else this.actions.apply(this.pose, this.rig.spin, snap.facingYaw, dt);
    if (working) carryOneArm(this.pose);
    streamMantle(this.pose, motion, snap.velocity.y, this.anim);
    // Snap the authored joint targets, leaving root motion, aim and the wing pitch continuous.
    const angles = this.pose.angles;
    for (let i = 0; i < angles.length; i++) angles[i] = Math.round(angles[i]! / poseStep) * poseStep;
    this.rig.apply(this.pose, 1 - Math.exp(-this.anim.poseSharpness * dt), 1 - Math.exp(-22 * dt));
    if (snap.pose === 'roll') this.rig.settle();
    if (this.slam > 0 && (!this.flat || snap.grounded)) {
      this.aura.slam(snap.position, this.slam, this.flat);
      this.slam = 0;
    }
    this.aura.update(this.root, this.root.position, motion.speed, dt);
    this.speed = motion.speed;
    // The Avatar State sets the stance aside.
    this.flourish.update(this.root.position, motion.speed, this.windy && !this.eyes.lit, dt);
    this.effects.update(snap, this.element, dt, this.rig, rise, scooterLift() * rise + hop);
  }

  /** The hover leans toward where it's going; everything else stands square. */
  private tilt(snap: MotorSnapshot): void {
    const speed = Math.hypot(snap.velocity.x, snap.velocity.z);
    const diving = snap.pose === '4v4t4r.fireDive' && snap.stateProgress === 0.5;
    if ((snap.pose !== '4v4t4r.hover' && !diving) || speed < 0.01) {
      this.rig.tilt.identity();
      return;
    }
    // up × velocity, turned into the body's space.
    lean.set(snap.velocity.z, 0, -snap.velocity.x).divideScalar(speed).applyAxisAngle(up, -snap.facingYaw);
    // A dive lays her along its line.
    this.rig.tilt.setFromAxisAngle(lean, diving
      ? Math.atan2(speed, Math.max(0.01, -snap.velocity.y))
      : HOVER_LEAN * Math.min(1, speed / 15));
  }

  getSocket(name: Socket, out: Vector3): Vector3 { return this.rig.socket(name, out); }
  getSocketFrame(name: Socket, pos: Vector3, quat: Quaternion): boolean {
    this.rig.socketFrame(name, pos, quat);
    return true;
  }
  dispose(): void {
    for (const off of this.off) off();
    this.effects.dispose();
    this.aura.dispose();
    this.flourish.dispose();
    this.eyes.dispose();
    this.rig.dispose();
  }
}
