// Drives George's rig from the motor's snapshot and events. Reads only; never touches the sim.
import * as THREE from 'three';
import { clamp, damp, moveToward } from '../../core/math';
import type { MotorSnapshot } from '../../movement/types';
import { ActionLayer } from '../../presentation/ActionLayer';
import { addJoint, clearPose, createPose } from '../../presentation/pose';
import { type PoseFn, type PoseInput } from '../../presentation/poses';
import { MODEL_HEIGHT, ProceduralRig, type Socket } from '../../presentation/ProceduralRig';
import { animationSection, type AnimationTuning } from '../../presentation/tuning';
import type { CharacterPresenter, PresenterContext } from '../types';
import { GEORGE_ACTIONS } from './actions';
import { HOP_STATE } from './hop/HopState';
import type { HopTuning } from './hop/tuning';
import { createGeorgeRig, PIG_CONTACTS } from './look';
import { CRY_ID } from './cry/CryAbility';
import { SMASH_ID } from './dino/smash/DinoSmashAbility';
import { DinoForm } from './dino/DinoForm';
import { GEORGE_DINO_POSES } from './dino/dinoPoses';
import { DINO_ID } from './dino/DinoModeAbility';
import { METEOR_ID } from './meteor/MeteorAbility';
import { OINK_ID } from './oink/OinkAbility';
import { GeorgeProps } from './props';
import { MUD_ID } from './mud/GroundPatchesAbility';
import type { MudTuning } from './mud/tuning';
import { GEORGE_POSES } from './poses';
import { PuffEffect, puffSection } from './vfx/puff';

const IDENTITY = new THREE.Quaternion();
const TUMBLE_AXIS = new THREE.Vector3(-1, 0, 0);
const _spin = new THREE.Quaternion();

/** Seconds the belly slap lasts, and the hop arc takes to blend in or out. */
const SLAP_TIME = 0.18;
const ARC_BLEND = 0.1;

/** The body's stretch (+) or squash (−) through a hop: squashed on arrival, stretched on takeoff. */
function hopStretch(p: number): number {
  if (p >= 0.88) return -0.18 * ((p - 0.88) / 0.12);
  if (p < 0.06) return -0.18 + 0.32 * (p / 0.06);
  if (p < 0.2) return 0.14 * (1 - (p - 0.06) / 0.14);
  return 0;
}

export class GeorgePresenter implements CharacterPresenter {
  private readonly rig = createGeorgeRig();
  private readonly anim: AnimationTuning;
  private readonly hop: HopTuning;
  private readonly puff: PuffEffect;
  private readonly props: GeorgeProps;
  private readonly mud: MudTuning;
  private readonly actions = new ActionLayer();
  private readonly pose = createPose();
  private readonly input: PoseInput = { phase: 0, speed: 0, time: 0 };
  private readonly unsubscribe: (() => void)[];
  private readonly feet = new THREE.Vector3();
  private squash = 0;
  private slap = SLAP_TIME;
  private hopPhase = 0;
  private hopWeight = 0;
  private wasHopping = false;
  private readonly dino: DinoForm;

  constructor(private readonly ctx: PresenterContext) {
    const owner = ctx.def.id;
    this.anim = ctx.store.register(animationSection, { owner });
    this.puff = new PuffEffect(ctx.store.register(puffSection, { owner }));
    this.hop = ctx.store.sections({ owner }).find((s) => s.key === `${owner}.hop`)!
      .values as unknown as HopTuning;
    this.props = new GeorgeProps(this);
    this.dino = new DinoForm(ctx, this.actions, this.props);
    this.mud = ctx.store.sections({ owner }).find((s) => s.key === `${owner}.mud`)!
      .values as unknown as MudTuning;
    const jumpFx = (): void => {
      // No flip: the belly slaps and a tiny puff goes off behind him.
      this.actions.play(GEORGE_ACTIONS.bellySlap, SLAP_TIME);
      this.slap = 0;
      this.puff.spawn(this.feet); // a cloud under his feet, as a cloud jump
    };
    this.unsubscribe = [
      ctx.events.on('movement:jumped', ({ kind }) => {
        if (kind !== 'zip' && kind !== 'wall') jumpFx();
      }),
      ctx.events.on('movement:airJumped', jumpFx),
      ctx.events.on('movement:landed', ({ impactSpeed }) => {
        this.squash = Math.min(0.15, impactSpeed * this.anim.squashPerImpact);
        if (!this.dino.busy) this.actions.stop();
      }),
      ctx.events.on('movement:rollStarted', () => {
        if (!this.dino.busy) this.actions.stop();
      }),
      ctx.events.on('ability:used', ({ ability, variant, duration, charge }) => {
        if (ability === SMASH_ID) {
          this.dino.onSmash(variant, charge ?? 0, this.feet);
          return;
        }
        if (ability === DINO_ID) {
          this.dino.onEvent(variant, duration, this.feet);
          return;
        }
        if (ability === METEOR_ID && variant === 'cast') {
          this.actions.play(GEORGE_ACTIONS.meteor, duration ?? 0.55);
          return;
        }
        if (ability === CRY_ID && variant === 'start') {
          this.actions.play(GEORGE_ACTIONS.cry, 0.8);
          return;
        }
        if (ability === 'george.dash' && variant === 'jet') {
          this.puff.spawn(this.feet);
          return;
        }
        if (ability === OINK_ID) {
          this.actions.play(GEORGE_ACTIONS.oink, 0.25);
          return;
        }
        if (ability !== MUD_ID) return;
        if (variant === 'scoop') {
          this.actions.play(GEORGE_ACTIONS.scoopMud, Math.max(0.12, this.mud.mudWindup));
          this.props.setBlob(true);
        } else if (variant === 'throw') {
          this.actions.play(GEORGE_ACTIONS.throwMud, 0.3);
          this.props.setBlob(false);
        }
      }),
    ];
  }

  /** The scoop for a throw that leaves at the next hop takeoff. */
  beginScoop(): void {
    if (this.props.hasBlob) return;
    this.actions.play(GEORGE_ACTIONS.scoopMud, 0.3);
    this.props.setBlob(true);
  }

  get root(): THREE.Object3D {
    return this.rig.root;
  }

  setRemoteForm(form: string | null): void {
    this.dino.onEvent(form === 'dino' ? 'grow' : 'shrink', undefined, this.feet);
  }

  update(snap: MotorSnapshot, frameDt: number): void {
    const { anim, pose, input } = this;
    const speed = Math.hypot(snap.velocity.x, snap.velocity.z);
    const view = this.dino.update(snap, frameDt, this.ctx.def.body.standingHeight);
    const dino = view.dinoVisible;
    const rig = dino ? this.dino.rig : this.rig;
    this.rig.root.visible = view.pigVisible;
    this.dino.rig.root.visible = dino;
    const size = (this.ctx.def.body.standingHeight / MODEL_HEIGHT) * view.pigScale;
    this.feet.copy(snap.position);

    // The puff lives in the world, not on his body: next to him in the scene.
    const scene = rig.root.parent;
    if (scene && this.puff.root.parent !== scene) scene.add(this.puff.root);
    this.puff.update(frameDt);
    for (const extra of [this.dino.rig.root, this.dino.burst.root, this.dino.wind.root]) {
      if (scene && extra.parent !== scene) scene.add(extra);
    }

    const arc = this.updateHop(snap, frameDt);
    rig.root.position.copy(snap.position);
    rig.root.position.y += arc.lift * (dino ? this.dino.hopLift() : 1);
    rig.root.rotation.y = snap.facingYaw + (dino ? view.yawOffset : 0);

    input.speed = speed;
    input.progress = snap.stateId === HOP_STATE ? this.hopPhase : snap.stateProgress;
    input.time += frameDt;
    const ahead = { x: -Math.sin(snap.facingYaw), z: -Math.cos(snap.facingYaw) };
    const backing = snap.velocity.x * ahead.x + snap.velocity.z * ahead.z < -1;
    input.phase += ((speed * frameDt) / anim.strideLength) * Math.PI * (backing ? -2 : 2);
    clearPose(pose);
    const table = (dino ? GEORGE_DINO_POSES : GEORGE_POSES) as Record<string, PoseFn | undefined>;
    (table[snap.pose] ?? table.idle!)(pose, input);
    this.landingBend(frameDt);
    this.spinBody(snap, frameDt, rig);
    if (view.dazed > 0) addJoint(pose, 'head', 0.35 * view.dazed * Math.sin(view.dazed * 14));

    const alpha = 1 - Math.exp(-anim.poseSharpness * frameDt);
    const blend = this.ctx.tuning.slide.slideTransitionTime;
    const dropAlpha = blend > 0 ? 1 - Math.exp((-4 / blend) * frameDt) : 1;
    rig.apply(pose, alpha, dropAlpha);

    // Squash and stretch: the landing bend, the belly slap and the hop's contact and takeoff.
    this.slap = Math.min(SLAP_TIME, this.slap + frameDt);
    const bump = Math.sin((Math.PI * this.slap) / SLAP_TIME) * (this.slap < SLAP_TIME ? 1 : 0);
    const k = (dino ? arc.stretch * 0.3 : arc.stretch) - this.squash - 0.06 * bump + 0.05 * view.wobble;
    const full = dino ? this.dino.fullScale(this.ctx.def.body.standingHeight) * view.dinoScale : size;
    const w = dino ? 1 : 1 - 0.5 * k;
    rig.root.scale.set(full * (dino ? 1 : w), full * (dino ? 1 : 1 + k), full * (dino ? 1 : w));
    if (snap.pose === 'roll') {
      if (dino) rig.settle();
      else rig.settle(PIG_CONTACTS, true);
    }
    this.props.update(frameDt, scene); // after the pose, so they ride it
  }

  getSocket(name: Socket, out: THREE.Vector3): THREE.Vector3 {
    return this.rig.socket(name, out);
  }

  getSocketFrame(name: Socket, pos: THREE.Vector3, quat: THREE.Quaternion): boolean {
    this.rig.socketFrame(name, pos, quat);
    return true;
  }

  dispose(): void {
    for (const off of this.unsubscribe) off();
    this.props.dispose();
    this.dino.dispose();
    this.puff.dispose();
    this.rig.dispose();
  }

  private readonly arc = { lift: 0, stretch: 0 };

  /**
   * The hop's arc, drawn: height `hopHeight × 4p(1 − p)`, blending to 0 over 0.1 s when the gait
   * ends or a real jump starts. The sim phase steps once a tick, so the drawn phase runs on its
   * own between ticks and is pulled toward it.
   */
  private updateHop(snap: MotorSnapshot, frameDt: number): { lift: number; stretch: number } {
    const hopping = snap.stateId === HOP_STATE;
    if (hopping) {
      if (!this.wasHopping) this.hopPhase = snap.stateProgress;
      this.hopPhase += frameDt * this.hop.hopRate;
      let error = snap.stateProgress - this.hopPhase;
      error -= Math.round(error); // across the wrap
      this.hopPhase += error * Math.min(1, 12 * frameDt);
      this.hopPhase -= Math.floor(this.hopPhase);
    }
    this.wasHopping = hopping;
    this.hopWeight = moveToward(this.hopWeight, hopping ? 1 : 0, frameDt / ARC_BLEND);
    const p = this.hopPhase;
    this.arc.lift = this.hop.hopHeight * 4 * p * (1 - p) * this.hopWeight;
    this.arc.stretch = hopStretch(p) * this.hopWeight;
    return this.arc;
  }

  private landingBend(frameDt: number): void {
    this.squash = damp(this.squash, 0, this.anim.squashRecovery, frameDt);
    const bend = clamp(this.squash * 5, 0, 1);
    for (const side of ['L', 'R'] as const) {
      addJoint(this.pose, `thigh${side}`, bend);
      addJoint(this.pose, `shin${side}`, -bend * 2);
      addJoint(this.pose, `foot${side}`, bend);
    }
    this.pose.drop += this.squash * 1.2;
  }

  /** Tumbles and one-shots; a turn that is cut short eases back instead of snapping upright. */
  private spinBody(snap: MotorSnapshot, frameDt: number, rig: ProceduralRig): void {
    const turning = this.actions.spinning || snap.pose === 'roll';
    _spin.identity();
    if (snap.pose === 'roll') _spin.setFromAxisAngle(TUMBLE_AXIS, Math.PI * 2 * snap.stateProgress);
    this.actions.apply(this.pose, _spin, snap.facingYaw, frameDt);
    if (turning) rig.spin.copy(_spin);
    else rig.spin.slerp(IDENTITY, 1 - Math.exp(-this.anim.poseSharpness * frameDt));
  }
}
