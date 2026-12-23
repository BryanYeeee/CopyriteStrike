// Drives the rig from the motor's snapshot and events. Reads only; never touches the sim.
import { nightSource } from '../../render/NightLights';
import * as THREE from 'three';
import { angleDelta, clamp, damp } from '../../core/math';
import type { MotorSnapshot } from '../../movement/types';
import { ActionLayer } from '../../presentation/ActionLayer';
import { addJoint, clearPose, createPose, setJoint } from '../../presentation/pose';
import { POSES, type PoseFn, type PoseInput } from '../../presentation/poses';
import { MODEL_HEIGHT, ProceduralRig, type Socket } from '../../presentation/ProceduralRig';
import { animationSection, type AnimationTuning } from '../../presentation/tuning';
import type { CharacterPresenter, PresenterContext } from '../types';
import { SPIDASS_ACTIONS } from './actions';
import { spidassParts, VISOR_BLUE } from './look';
import { ShotArms } from './ShotArms';
import { swingAnimation } from './swingAnimation';
import { CONCUSSIVE_ID } from './concussive/ConcussiveBlastAbility';
import { DRONE_ID } from './drone/SpiderDroneAbility';
import { ELECTRIC_ID } from './electricWeb/ElectricWebAbility';
import { CrawlAnimation } from './wallCrawl/crawlAnimation';
import { BOMB_ID } from './webBomb/WebBombAbility';
import { TETHER_ID } from './webTether/EnemyTether';
import { KICK_ID } from './webTether/KickState';
import { SHOOTER_ID } from './webShooter/WebShooterAbility';

const IDENTITY = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const TUMBLE_AXIS = new THREE.Vector3(-1, 0, 0);
const _spin = new THREE.Quaternion();
const _tilt = new THREE.Quaternion();
const _center = new THREE.Vector3();
const _rope = new THREE.Vector3();

/** The horizontal direction a yaw faces. */
const heading = (yaw: number) => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });

export class SpidassPresenter implements CharacterPresenter {
  private readonly rig = new ProceduralRig(spidassParts(), VISOR_BLUE);
  private readonly anim: AnimationTuning;
  private readonly actions = new ActionLayer();
  private readonly pose = createPose();
  private readonly input: PoseInput = { phase: 0, speed: 0, time: 0 };
  private readonly unsubscribe: (() => void)[];
  private squash = 0;
  private lastYaw: number | null = null;
  private bank = 0;
  private aimWeight = 0;
  private readonly crawl = new CrawlAnimation();
  private readonly shots = new ShotArms();
  /** Where an ability's line goes, while it has one. */
  private readonly line = new THREE.Vector3();
  private lined = false;
  /** A fast release waiting to see whether it left the ground. */
  private flourish = false;

  constructor(private readonly ctx: PresenterContext) {
    nightSource(this.rig.root, VISOR_BLUE, 0.48, 2.6).from.y = 0.95;
    this.anim = ctx.store.register(animationSection, { owner: ctx.def.id });
    const { events, tuning } = ctx;
    const { flip, somersault, corkscrew, yank, spin, signal, throwBomb } = SPIDASS_ACTIONS;
    this.unsubscribe = [
      events.on('movement:airJumped', ({ dir }) => {
        this.actions.play(flip, tuning.air.flipDuration, dir);
      }),
      events.on('movement:airRolled', ({ dir }) => {
        this.actions.play(somersault, this.anim.somersaultDuration, dir);
      }),
      events.on('movement:jumped', ({ kind }) => {
        if (kind !== 'slide') return;
        const duration = tuning.air.flipDuration * this.anim.corkscrewDurationScale;
        this.actions.play(corkscrew, duration, heading(this.lastYaw ?? 0));
      }),
      events.on('movement:landed', ({ impactSpeed }) => {
        this.squash = Math.min(0.15, impactSpeed * this.anim.squashPerImpact);
        this.actions.stop();
      }),
      events.on('movement:rollStarted', () => this.actions.stop()),
      events.on('ability:attached', () => this.actions.stop()),
      events.on('ability:used', ({ ability, variant, hand, x, y, z, duration }) => {
        if (ability === CONCUSSIVE_ID) this.actions.play(spin, duration!);
        if (ability === DRONE_ID) this.actions.play(signal, this.anim.signalArmTime);
        if (ability === BOMB_ID) this.actions.play(throwBomb, this.anim.throwTime);
        if (ability === TETHER_ID && variant === 'yank') {
          this.actions.play(yank, this.anim.yankArmTime);
        } else if (ability === KICK_ID && variant === 'contact') {
          const ahead = heading(this.lastYaw ?? 0); // flip back off them
          this.actions.play(flip, tuning.air.flipDuration, { x: -ahead.x, z: -ahead.z });
        }
        if (ability !== SHOOTER_ID && ability !== ELECTRIC_ID) return;
        const hold = this.anim.shotHoldTime;
        if (hand) this.shots.fire(hand, x!, y!, z!, hold);
        else for (const side of ['L', 'R'] as const) this.shots.fire(side, x!, y!, z!, hold);
      }),
      events.on('ability:released', ({ speed }) => {
        this.flourish = speed > this.anim.flourishSpeed;
      }),
    ];
  }

  get root(): THREE.Object3D {
    return this.rig.root;
  }

  reachFor(point: THREE.Vector3 | null): void {
    this.lined = point !== null;
    if (point) this.line.copy(point);
  }

  update(snap: MotorSnapshot, frameDt: number): void {
    const { anim, rig, pose, input } = this;
    const speed = Math.hypot(snap.velocity.x, snap.velocity.z);
    const crawling = snap.pose === 'wallCrawl';
    const size = this.ctx.def.body.standingHeight / MODEL_HEIGHT;
    rig.root.position.copy(snap.position);
    rig.root.rotation.y = snap.facingYaw;

    input.speed = crawling ? snap.velocity.length() : speed; // up a wall counts too
    input.time += frameDt;
    const stride = crawling ? anim.crawlStride : anim.strideLength;
    const ahead = heading(snap.facingYaw);
    const backing = !crawling && snap.velocity.x * ahead.x + snap.velocity.z * ahead.z < -1;
    input.phase += ((input.speed * frameDt) / stride) * Math.PI * (backing ? -2 : 2);
    if (crawling || snap.pose === 'zip' || snap.pose === 'dropKick') this.actions.stop();
    clearPose(pose);
    const shape = (POSES as Record<string, PoseFn | undefined>)[snap.pose] ?? POSES.idle;
    shape(pose, input);
    this.landingBend(frameDt);

    if (this.flourish && snap.stateId === 'air' && !snap.grounded) {
      const duration = this.ctx.tuning.air.flipDuration;
      this.actions.play(SPIDASS_ACTIONS.flip, duration, heading(snap.facingYaw));
    }
    this.flourish = false;

    this.tiltBody(snap, speed, frameDt);
    this.spinBody(snap, frameDt);
    this.streamScarf(snap, speed);

    const alpha = 1 - Math.exp(-anim.poseSharpness * frameDt);
    const blend = this.ctx.tuning.slide.slideTransitionTime;
    const dropAlpha = blend > 0 ? 1 - Math.exp((-4 / blend) * frameDt) : 1;
    rig.apply(pose, alpha, dropAlpha);
    this.reachForAnchor(snap, frameDt);
    this.shots.update(rig, anim, frameDt);
    rig.root.scale.set(size, size * (1 - this.squash), size);
    if (snap.pose === 'roll') rig.settle();
  }

  getSocket(name: Socket, out: THREE.Vector3): THREE.Vector3 {
    return this.rig.socket(name, out);
  }

  dispose(): void {
    for (const off of this.unsubscribe) off();
    this.rig.dispose();
  }

  private landingBend(frameDt: number): void {
    this.squash = damp(this.squash, 0, this.anim.squashRecovery, frameDt);
    const bend = this.squash * 5;
    for (const side of ['L', 'R'] as const) {
      addJoint(this.pose, `thigh${side}`, bend);
      addJoint(this.pose, `shin${side}`, -bend * 2);
      addJoint(this.pose, `foot${side}`, bend);
    }
    this.pose.drop += this.squash * 1.2;
  }

  /** Toward the rope while swinging, into the turn on the ground, upright otherwise. */
  private tiltBody(snap: MotorSnapshot, speed: number, frameDt: number): void {
    const { anim } = this;
    const yawRate = this.lastYaw === null || frameDt <= 0
      ? 0 : angleDelta(this.lastYaw, snap.facingYaw) / frameDt;
    this.lastYaw = snap.facingYaw;

    const grounded = snap.stateId === 'ground' || snap.stateId === 'slide';
    const lean = clamp(yawRate * speed * anim.bankPerAccel, -anim.bankMax, anim.bankMax);
    this.bank = damp(this.bank, grounded ? lean : 0, anim.poseSharpness / 2, frameDt);
    _tilt.setFromAxisAngle(Z_AXIS, THREE.MathUtils.degToRad(this.bank)); // +z leans left

    if (snap.pose === 'swing' && snap.attachPoint) {
      _center.copy(snap.position).y += this.ctx.def.body.standingHeight / 2;
      _rope.copy(snap.attachPoint).sub(_center);
      swingAnimation(this.pose, _tilt, _rope, snap.facingYaw, snap.velocity.y, anim);
    } else if (snap.pose === 'zip' && snap.attachPoint) {
      _center.copy(snap.position).y += this.ctx.def.body.standingHeight / 2;
      _rope.copy(snap.attachPoint).sub(_center).applyAxisAngle(UP, -snap.facingYaw).normalize();
      _tilt.setFromUnitVectors(UP, _rope); // stretched out along the line
    } else if (snap.pose === 'dropKick') {
      // Feet first: the head trails opposite the flight.
      _rope.copy(snap.velocity).applyAxisAngle(UP, -snap.facingYaw).normalize().negate();
      _tilt.setFromUnitVectors(UP, _rope);
    }
    this.crawl.update(this.pose, _tilt, this.rig.root.position, snap, anim, frameDt);
    this.rig.tilt.slerp(_tilt, 1 - Math.exp(-anim.swingTiltSharpness * frameDt));
  }

  /** Tumbles and one-shots; a turn that is cut short eases back instead of snapping upright. */
  private spinBody(snap: MotorSnapshot, frameDt: number): void {
    const turning = this.actions.spinning || snap.pose === 'roll';
    _spin.identity();
    if (snap.pose === 'roll') _spin.setFromAxisAngle(TUMBLE_AXIS, Math.PI * 2 * snap.stateProgress);
    this.actions.apply(this.pose, _spin, snap.facingYaw, frameDt);
    if (turning) this.rig.spin.copy(_spin);
    else this.rig.spin.slerp(IDENTITY, 1 - Math.exp(-this.anim.poseSharpness * frameDt));
  }

  /** The tether arm points straight up the line; both arms do in a zip. */
  private reachForAnchor(snap: MotorSnapshot, frameDt: number): void {
    const onLine = snap.pose === 'swing' || snap.pose === 'zip';
    const held = this.lined && snap.pose !== 'dropKick' ? this.line : null;
    const attached = onLine ? snap.attachPoint : held;
    this.aimWeight = damp(this.aimWeight, attached ? 1 : 0, this.anim.poseSharpness, frameDt);
    if (!attached) return;
    this.reach('R', attached);
    if (snap.pose === 'zip') this.reach('L', attached);
  }

  private reach(side: 'L' | 'R', target: THREE.Vector3): void {
    this.rig.jointPosition(`upperArm${side}`, _center);
    _rope.copy(target).sub(_center);
    this.rig.aim(`upperArm${side}`, _rope, this.aimWeight);
    this.rig.straighten(`foreArm${side}`, this.aimWeight);
  }

  private streamScarf(snap: MotorSnapshot, speed: number): void {
    const flow = Math.min(1, Math.hypot(speed, snap.velocity.y) / this.anim.scarfFullSpeed);
    // Against the body's lean, so a slide doesn't drive the tail into the floor.
    const lift = -0.12 - THREE.MathUtils.degToRad(this.anim.scarfLift) * flow - this.pose.pitch;
    const flutter = (phase: number) => Math.sin(this.input.time * 13 - phase) * 0.22 * flow;
    setJoint(this.pose, 'scarf1', lift * 0.75 + flutter(0));
    setJoint(this.pose, 'scarf2', lift * 0.25 + flutter(1.4));
  }
}
