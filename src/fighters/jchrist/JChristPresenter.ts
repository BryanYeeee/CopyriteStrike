// Drives J Christ's rig from the motor's snapshot and events. Reads only; never touches the sim.
import * as THREE from 'three';
import { angleDelta, clamp, damp } from '../../core/math';
import type { MotorSnapshot } from '../../movement/types';
import { ActionLayer } from '../../presentation/ActionLayer';
import { addJoint, clearPose, createPose } from '../../presentation/pose';
import { streamMantle, type PoseFn, type PoseInput } from '../../presentation/poses';
import { MODEL_HEIGHT, ProceduralRig, type Socket } from '../../presentation/ProceduralRig';
import { animationSection, type AnimationTuning } from '../../presentation/tuning';
import type { CharacterPresenter, PresenterContext } from '../types';
import { BOOK_ID } from './book/BookAbility';
import { JCHRIST_ACTIONS } from './actions';
import { FLASK_ID } from './flask/FlaskAbility';
import { CLAP_AT } from './flask/BottleToss';
import type { WaterToWineTuning } from './flask/tuning';
import { WATER_TO_WINE_ID } from './flask/WaterToWineAbility';
import type { PropHost, SwordHost, WindmillHost } from './propHost';
import type { SlamLineView } from './vfx/SlamLineFx';
import type { ThrownView } from './ascend/ThrownSword';
import { JChristProps } from './JChristProps';
import { JCHRIST_COLORS, jchristParts } from './look';
import { JCHRIST_POSES } from './poses';
import { STANCE_YAW, SurfRider } from './surf/SurfRider';
import { isBackflip, SURF_STANCE_POSES } from './surf/surfTricks';
import type { SurfTuning } from './surf/tuning';
import { cloudSection } from './vfx/cloud';
import type { CloudRideTuning } from './vfx/rideTuning';
import { CloudRide } from './vfx/CloudRide';
import { rideGoal, wingsOnAirJump } from './vfx/rideRules';
import { cloudRideSection, wingsSection } from './vfx/rideTuning';
import { BodyFx } from './vfx/BodyFx';
import { SwordView } from './ascend/SwordView';
import type { AscendTuning } from './ascend/tuning';
import type { SwordTuning } from './ascend/swordTuning';
import type { BreakdanceTuning } from './breakdance/tuning';
import { WindmillView } from './breakdance/WindmillView';

const IDENTITY = new THREE.Quaternion();
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const TUMBLE_AXIS = new THREE.Vector3(-1, 0, 0);
const _spin = new THREE.Quaternion();
const _tilt = new THREE.Quaternion();
const _lean = new THREE.Quaternion();
const _along = new THREE.Vector3();
const _across = new THREE.Vector3();

export class JChristPresenter implements CharacterPresenter, PropHost, WindmillHost, SwordHost {
  private readonly rig = new ProceduralRig(jchristParts(), JCHRIST_COLORS.gold);
  private readonly anim: AnimationTuning;
  private readonly nimbus: CloudRide;
  private readonly fx: BodyFx;
  private readonly rideTuning: CloudRideTuning;
  private readonly sword: SwordView;
  private readonly ascend: AscendTuning;
  private readonly windmill: WindmillView;
  readonly props: JChristProps;
  private readonly rider: SurfRider;
  private lastSurfPhase = 'off';
  private readonly surf: SurfTuning;
  /** The last frame's pose, for jump events that arrive before this frame's update. */
  private lastPose = 'idle';
  private readonly actions = new ActionLayer();
  private readonly pose = createPose();
  private readonly input: PoseInput = { phase: 0, speed: 0, time: 0 };
  private readonly unsubscribe: (() => void)[];
  private readonly feet = new THREE.Vector3();
  private squash = 0;
  private readonly waterToWine: WaterToWineTuning;
  private lastYaw: number | null = null;
  private bank = 0;

  constructor(private readonly ctx: PresenterContext) {
    this.anim = ctx.store.register(animationSection, { owner: ctx.def.id });
    this.rideTuning = ctx.store.register(cloudRideSection, { owner: ctx.def.id });
    this.nimbus = new CloudRide(this.rideTuning, ctx.store.register(cloudSection, { owner: ctx.def.id }));
    this.fx = new BodyFx(ctx.store.register(wingsSection, { owner: ctx.def.id }));
    this.props = new JChristProps(this);
    this.ascend = ctx.store.sections({ owner: ctx.def.id }).find((s) => s.key === `${ctx.def.id}.ascend`)!
      .values as unknown as AscendTuning;
    const swordLook = ctx.store.sections({ owner: ctx.def.id }).find((s) => s.key === `${ctx.def.id}.sword`)!
      .values as unknown as SwordTuning;
    this.sword = new SwordView(this.props, this.ascend, swordLook);
    this.windmill = new WindmillView(ctx.store.sections({ owner: ctx.def.id })
      .find((s) => s.key === `${ctx.def.id}.breakdance`)!.values as unknown as BreakdanceTuning);
    this.surf = ctx.store.sections({ owner: ctx.def.id })
      .find((s) => s.key === `${ctx.def.id}.surf`)!.values as unknown as SurfTuning;
    this.rider = new SurfRider(this.props, this.surf);
    this.nimbus.mount(this.rig.root);
    this.waterToWine = ctx.store.sections({ owner: ctx.def.id })
      .find((s) => s.key === `${ctx.def.id}.waterToWine`)!.values as unknown as WaterToWineTuning;
    const { events, tuning } = ctx;
    this.unsubscribe = [
      events.on('movement:jumped', ({ kind }) => {
        if (kind === 'zip' || kind === 'wall' || !this.rider.riding) return;
        // Sprinting off the ground: a backflip over the board instead of the kickflip.
        const flip = isBackflip(this.lastPose === 'sprint', false);
        this.rider.jumped(false, flip);
        this.fx.wings.play(); // the wings flap with the jump
        if (flip) this.actions.play(JCHRIST_ACTIONS.surfBackflip, this.surf.backflipTime);
        else this.actions.play(JCHRIST_ACTIONS.surfTrick, 0.5);
      }),
      events.on('movement:airJumped', () => {
        if (this.rider.riding) {
          // On the board: a trick, not a cloud.
          this.rider.jumped(true);
          this.fx.wings.play();
          this.actions.play(JCHRIST_ACTIONS.surfTrick, 0.5);
          return;
        }
        // No flip: he lifts off a cloud, on wings.
        this.actions.play(JCHRIST_ACTIONS.cloudLift, tuning.air.flipDuration);
        this.nimbus.spawnJump(this.feet);
        if (wingsOnAirJump(false, this.sword.out)) this.fx.wings.play();
      }),
      events.on('movement:landed', ({ impactSpeed }) => {
        this.rider.landed();
        this.squash = Math.min(0.15, impactSpeed * this.anim.squashPerImpact);
        this.actions.stop();
      }),
      events.on('movement:rollStarted', () => this.actions.stop()),
      events.on('ability:used', (move) => {
        this.sword.onMove(move);
        const { ability, variant } = move;
        if (ability === FLASK_ID && variant?.startsWith('throw')) {
          this.actions.play(JCHRIST_ACTIONS.throwFlask, this.anim.throwTime);
        } else if (ability === WATER_TO_WINE_ID) this.tossBottle(variant === 'wine' ? 'wine' : 'holy');
        if (ability !== BOOK_ID) return;
        const time = this.anim.throwTime;
        if (variant === 'throw') this.actions.play(JCHRIST_ACTIONS.throwBook, time);
        else if (variant === 'catch') this.actions.play(JCHRIST_ACTIONS.catchBook, time * 0.7);
      }),
    ];
  }

  get root(): THREE.Object3D {
    return this.rig.root;
  }

  update(snap: MotorSnapshot, frameDt: number): void {
    const { anim, rig, pose, input } = this;
    const speed = Math.hypot(snap.velocity.x, snap.velocity.z);
    const size = this.ctx.def.body.standingHeight / MODEL_HEIGHT;
    this.feet.copy(snap.position);
    const scene0 = rig.root.parent;
    this.rider.update(snap, frameDt, this.props.surfFeed, scene0);
    this.surfEdges();
    this.fx.wings.hold(this.rider.stance > 0.5); // wings out and flapping for the whole ride
    rig.root.position.copy(snap.position);
    rig.root.position.y += this.rider.lift + this.nimbus.lift;
    // Set all three: the sword's spin and flips leave the other two turned.
    rig.root.rotation.set(0, snap.facingYaw + STANCE_YAW * this.rider.stance, 0);

    // The clouds, halo and wings live in the world, not on his body: next to him in the scene.
    const scene = rig.root.parent;
    if (scene && this.nimbus.root.parent !== scene) {
      scene.add(this.nimbus.root);
      this.fx.mount(scene);
    }
    const goal = rideGoal({
      pose: snap.pose, speed, minSpeed: this.rideTuning.rideMinSpeed,
      surfStance: this.rider.stance, swordOut: this.sword.out,
    });
    this.nimbus.update({
      dt: frameDt, time: this.input.time, feet: this.feet, yaw: snap.facingYaw, goal,
      sprinting: snap.pose === 'sprint', grounded: snap.grounded, height: this.ctx.def.body.standingHeight,
    });
    this.props.setPrayer(
      (snap.pose === 'idle' || snap.pose === 'crouch') && !this.sword.out && this.rider.stance < 0.1 &&
      !this.actions.busy,
    );

    input.speed = speed;
    input.progress = snap.stateProgress;
    input.time += frameDt;
    const ahead = { x: -Math.sin(snap.facingYaw), z: -Math.cos(snap.facingYaw) };
    const backing = snap.velocity.x * ahead.x + snap.velocity.z * ahead.z < -1;
    input.phase += ((speed * frameDt) / anim.strideLength) * Math.PI * (backing ? -2 : 2);
    clearPose(pose);
    this.windmill.begin(snap);
    input.cycle = this.windmill.cycle;
    input.bookOut = !this.props.book.isHeld;
    const surfing = this.rider.stance > 0.5 && SURF_STANCE_POSES.includes(snap.pose);
    // An air roll while flipping with the sword: the flip is the turn, so no tumble on top of it.
    const flipRoll = snap.pose === 'roll' && this.sword.flipping;
    const id = surfing ? 'jchrist.surfStance' : goal ? 'jchrist.rideSprint' : flipRoll ? 'fall' : snap.pose;
    const shape = (JCHRIST_POSES as Record<string, PoseFn | undefined>)[id] ?? JCHRIST_POSES.idle;
    shape(pose, input);
    this.lastPose = snap.pose;
    this.landingBend(frameDt);
    this.tiltBody(snap, speed, frameDt);
    this.spinBody(snap, frameDt);
    this.windmill.finish(this.rig, snap, frameDt);
    this.props.bookView.setOpen(this.windmill.on && snap.pose !== 'jchrist.breakdanceUp');
    this.counterLean();
    streamMantle(pose, input, snap.velocity.y, anim);
    this.sword.pose(pose, frameDt, snap.pose === 'idle', snap.pose === 'sprint');

    const alpha = 1 - Math.exp(-anim.poseSharpness * frameDt);
    const blend = this.ctx.tuning.slide.slideTransitionTime;
    const dropAlpha = blend > 0 ? 1 - Math.exp((-4 / blend) * frameDt) : 1;
    rig.apply(pose, alpha, dropAlpha);
    rig.root.scale.set(size, size * (1 - this.squash), size);
    if (snap.pose === 'roll' && !flipRoll) rig.settle();
    this.updateAura(snap, frameDt);
    this.sword.update(rig, input.time, frameDt);
    this.props.update(frameDt, scene); // after the pose, so they ride it
    this.fx.update(rig, this.props, frameDt, size,
      snap.pose === 'roll' || this.windmill.on || snap.stateId === 'combat.launch' || this.sword.out);
    this.sword.afterProps(scene, frameDt);
  }

  setSwordCharge(charging: boolean, airCharge: number, orbs: boolean): void {
    this.sword.setCharge(charging, airCharge, orbs);
  }

  setThrownSword(view: ThrownView, windup: boolean): void {
    this.sword.setThrown(view, windup);
  }

  setSlamPhase(phase: 'hang' | 'dive' | 'kneel' | null, strike = false, eta = 0): void {
    this.sword.setSlamPhase(phase, strike, eta);
  }

  setSlamLine(line: SlamLineView, speed: number): void {
    this.sword.setLine(line, speed);
  }

  setWindmillAngle(angle: number): void {
    this.windmill.set(angle);
  }

  getSocket(name: Socket, out: THREE.Vector3): THREE.Vector3 {
    return this.rig.socket(name, out);
  }

  getSocketFrame(name: Socket, pos: THREE.Vector3, quat: THREE.Quaternion): boolean {
    this.rig.socketFrame(name, pos, quat);
    return true;
  }

  dispose(): void {
    this.sword.dispose();
    this.props.dispose();
    for (const off of this.unsubscribe) off();
    this.nimbus.dispose();
    this.fx.dispose();
    this.rider.dispose();
    this.rig.dispose();
  }

  /** Mount and dismount start their arm actions on the ability's phase changes. */
  private surfEdges(): void {
    const phase = this.props.surfFeed.phase;
    if (phase === this.lastSurfPhase) return;
    if (phase === 'mounting') this.actions.play(JCHRIST_ACTIONS.surfMount, this.surfMountTime());
    else if (phase === 'off' && this.lastSurfPhase !== 'mounting') {
      this.actions.play(JCHRIST_ACTIONS.surfDismount, 0.5);
    }
    this.lastSurfPhase = phase;
  }

  private surfMountTime(): number {
    return this.surf.surfMountTime;
  }

  /** Riding: the body leans against the board's roll. */
  private counterLean(): void {
    if (this.rider.stance < 0.3) return;
    // In the board's frame: roll about its long axis, lean along it. He stands side-on, so the
    // rig's own axes are turned by the stance angle.
    const stance = STANCE_YAW * this.rider.stance;
    const sin = Math.sin(stance);
    const cos = Math.cos(stance);
    _along.set(sin, 0, -cos); // the direction of travel, as the rig sees it
    _tilt.setFromAxisAngle(_along, this.rider.roll * 0.6 * this.rider.stance);
    _across.set(-cos, 0, -sin); // up × travel: positive turns the head forward
    _lean.setFromAxisAngle(_across, this.rider.lean * this.rider.stance);
    this.rig.tilt.copy(_lean).multiply(_tilt);
  }

  /** Water to Wine: toss, clap, catch. With the sword out his hands are full, so the swap is silent. */
  private tossBottle(mode: 'holy' | 'wine'): void {
    if (this.sword.out || this.rider.stance > 0.5) {
      this.props.flask.setMode(mode);
      return;
    }
    const duration = this.waterToWine.toggleAnimTime;
    const flask = this.props.flask.prop;
    this.actions.play(JCHRIST_ACTIONS.tossBottle, duration);
    this.props.flask.setMode(mode, CLAP_AT * duration);
    this.fx.toss.start(duration, flask.shown && flask.isHeld, this.props);
  }

  /** Lit while he gathers, full in the Y, fading as he recovers. */
  private updateAura(snap: MotorSnapshot, frameDt: number): void {
    const k = snap.stateProgress;
    const lit = snap.pose === 'jchrist.ascendGather' ? 0.25 + 0.6 * k
      : snap.pose === 'jchrist.ascendY' ? 1
      : snap.pose === 'jchrist.ascendRecover' ? 1 - k : 0;
    const strength = this.ascend.ascendAura;
    this.nimbus.aura.update(frameDt, Math.min(1, lit * strength), Math.max(0, snap.velocity.y) * 0.3 * strength);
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

  /** Into the turn on the ground, upright otherwise. */
  private tiltBody(snap: MotorSnapshot, speed: number, frameDt: number): void {
    const { anim } = this;
    const yawRate = this.lastYaw === null || frameDt <= 0
      ? 0 : angleDelta(this.lastYaw, snap.facingYaw) / frameDt;
    this.lastYaw = snap.facingYaw;
    const grounded = snap.stateId === 'ground' || snap.stateId === 'slide';
    const lean = clamp(yawRate * speed * anim.bankPerAccel, -anim.bankMax, anim.bankMax);
    this.bank = damp(this.bank, grounded ? lean : 0, anim.poseSharpness / 2, frameDt);
    _tilt.setFromAxisAngle(Z_AXIS, THREE.MathUtils.degToRad(this.bank)); // +z leans left
    this.rig.tilt.slerp(_tilt, 1 - Math.exp(-anim.swingTiltSharpness * frameDt));
  }

  /** Tumbles and one-shots; a turn that is cut short eases back instead of snapping upright. */
  private spinBody(snap: MotorSnapshot, frameDt: number): void {
    const rolling = snap.pose === 'roll' && !this.sword.flipping;
    const turning = this.actions.spinning || rolling;
    _spin.identity();
    if (rolling) _spin.setFromAxisAngle(TUMBLE_AXIS, Math.PI * 2 * snap.stateProgress);
    this.actions.apply(this.pose, _spin, snap.facingYaw, frameDt);
    if (turning) this.rig.spin.copy(_spin);
    else this.rig.spin.slerp(IDENTITY, 1 - Math.exp(-this.anim.poseSharpness * frameDt));
  }
}
