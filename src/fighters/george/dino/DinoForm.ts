// The dinosaur's side of George's presenter (docs/characters/george-pig.md §11, §14): the second
// rig, the eat → grow → shrink sequence, the tail's swing and the roar. It reads events and the
// snapshot, and hands the presenter a small view of what to draw. Render only.
import * as THREE from 'three';
import { clamp, damp } from '../../../core/math';
import type { MotorSnapshot } from '../../../movement/types';
import type { ActionLayer } from '../../../presentation/ActionLayer';
import { MODEL_HEIGHT, ProceduralRig } from '../../../presentation/ProceduralRig';
import type { PresenterContext } from '../../types';
import { GEORGE_DINO_ACTIONS } from '../actions';
import type { GeorgeProps } from '../props';
import { RoarWind } from '../vfx/RoarWind';
import { TransformBurst } from '../vfx/TransformBurst';
import { tailAngle, type ComboStep } from './attacks/tailAngle';
import type { DinoAttackTuning } from './attacks/tuning';
import { DINO_COLORS, DINO_SKELETON, dinoParts } from './dinoLook';
import type { DinoTuning } from './tuning';

type FormState = 'pig' | 'growing' | 'dino' | 'shrinking';
/** Where in the growth the dinosaur takes over from the swollen pig, and in the shrink the pig. */
const SWAP_GROW = 0.4;
const SWAP_SHRINK = 0.6;
const PIG_SWELL = 1.6;
const DAZE_TIME = 0.5;
const TAU = Math.PI * 2;
const _mouth = new THREE.Vector3();
const _dir = new THREE.Vector3();

/** What the presenter draws this frame. */
export interface FormView {
  pigVisible: boolean;
  /** The pig rig's size multiplier (it swells as he is eaten and grown). */
  pigScale: number;
  dinoVisible: boolean;
  /** The dinosaur rig's size multiplier on its full size. */
  dinoScale: number;
  /** The body's extra yaw while the tail swings (rad). */
  yawOffset: number;
  /** A belly wobble, 0..1, as the toy settles. */
  wobble: number;
  /** A dazed head tilt after the shrink, 0..1. */
  dazed: number;
}

export class DinoForm {
  readonly rig = new ProceduralRig(dinoParts(), DINO_COLORS.plate, DINO_SKELETON);
  readonly burst = new TransformBurst();
  readonly wind = new RoarWind();
  readonly view: FormView = {
    pigVisible: true, pigScale: 1, dinoVisible: false, dinoScale: 1, yawOffset: 0, wobble: 0, dazed: 0,
  };
  private state: FormState = 'pig';
  private time = 0;
  private duration = 1;
  private eatTime = -1;
  private eatDuration = 1;
  private dazeLeft = 0;
  private tailStep: ComboStep | null = null;
  private tailTime = 0;
  private tailDuration = 1;
  private windup: ComboStep | null = null;
  private roaring = false;
  private yaw = 0;
  private readonly attack: DinoAttackTuning;
  private readonly dino: DinoTuning;

  constructor(
    ctx: PresenterContext,
    private readonly actions: ActionLayer,
    private readonly props: GeorgeProps,
  ) {
    const owner = ctx.def.id;
    const find = <T>(id: string) =>
      ctx.store.sections({ owner }).find((s) => s.key === `${owner}.${id}`)!.values as unknown as T;
    this.attack = find<DinoAttackTuning>('dinoAttack');
    this.dino = find<DinoTuning>('dino');
    this.rig.root.visible = false;
  }

  /** Eating, growing or shrinking: nothing may cut the animation short. */
  get busy(): boolean {
    return this.eatTime >= 0 || this.state === 'growing' || this.state === 'shrinking';
  }

  /** How much taller his hop arc is than the pig's. */
  hopLift(): number {
    return this.dino.dinoScale * 0.6;
  }

  get isDino(): boolean {
    return this.state !== 'pig';
  }

  /** The dinosaur rig's full-size scale, from the pig definition's height. */
  fullScale(pigStanding: number): number {
    return (pigStanding * this.dino.dinoScale) / MODEL_HEIGHT;
  }

  onEvent(variant: string | undefined, duration: number | undefined, feet: THREE.Vector3): void {
    switch (variant) {
      case 'eat':
        this.eatTime = 0;
        this.eatDuration = duration ?? 0.9;
        this.actions.play(GEORGE_DINO_ACTIONS.eat, this.eatDuration);
        this.props.toyTo('handR', 0.25 * this.eatDuration);
        break;
      case 'grow':
        this.begin('growing', duration ?? 0.5);
        this.burst.burst(feet, this.dino.dinoScale * 1.2);
        this.props.toyHide();
        this.props.setCarried(false);
        break;
      case 'shrink':
        this.begin('shrinking', duration ?? 0.45);
        this.actions.stop();
        break;
      case 'cancel': case 'reset':
        this.state = 'pig';
        this.eatTime = -1;
        this.roaring = false;
        this.tailStep = this.windup = null;
        this.props.toyBack();
        this.props.setCarried(true);
        break;
      case 'chompStart': {
        const a = this.attack;
        this.actions.play(GEORGE_DINO_ACTIONS.chomp, a.chompStartup + a.chompActive + a.chompRecovery);
        break;
      }
      case 'chomp': break;
      case 'tailLStart': case 'tailRStart':
        this.windup = variant === 'tailLStart' ? 'tailL' : 'tailR';
        break;
      case 'tailL': case 'tailR':
        this.tailStep = variant;
        this.windup = null;
        this.tailTime = 0;
        this.tailDuration = duration ?? 0.18;
        break;
      case 'roar':
        this.actions.play(GEORGE_DINO_ACTIONS.inhale, duration ?? 0.2);
        break;
      case 'roarOnset': this.roaring = true; break;
      case 'roarEnd': this.roaring = false; break;
    }
  }

  /** The smash jump's landing: a big burst, sized by the charge. */
  onSmash(variant: string | undefined, charge: number, feet: THREE.Vector3): void {
    if (variant !== 'slam') return;
    const size = this.dino.dinoScale * (0.6 + 1.4 * charge);
    this.burst.burst(feet, size);
  }

  update(snap: MotorSnapshot, frameDt: number, pigStanding: number): FormView {
    const v = this.view;
    this.advanceForm(frameDt, snap.position);
    const u = clamp(this.time / this.duration, 0, 1);
    v.pigVisible = true;
    v.pigScale = 1;
    v.dinoVisible = false;
    v.dinoScale = 1;
    v.wobble = 0;
    switch (this.state) {
      case 'growing':
        if (u < SWAP_GROW) v.pigScale = 1 + (PIG_SWELL - 1) * (u / SWAP_GROW);
        else this.showDino(v, 0.45 + 0.55 * easeOut((u - SWAP_GROW) / (1 - SWAP_GROW)));
        break;
      case 'dino':
        this.showDino(v, 1);
        break;
      case 'shrinking':
        if (u < SWAP_SHRINK) this.showDino(v, 1 - 0.55 * easeOut(u / SWAP_SHRINK));
        else v.pigScale = 1.5 - 0.5 * easeOut((u - SWAP_SHRINK) / (1 - SWAP_SHRINK));
        break;
      default:
        if (this.eatTime >= 0) {
          const e = this.eatTime / this.eatDuration;
          if (e > 0.75) v.wobble = Math.sin((e - 0.75) * 4 * TAU) * (1 - (e - 0.75) * 2);
        }
    }
    this.eat(frameDt);
    this.tail(frameDt);
    v.yawOffset = this.yaw;
    v.dazed = this.dazeLeft > 0 ? this.dazeLeft / DAZE_TIME : 0;
    this.dazeLeft = Math.max(0, this.dazeLeft - frameDt);
    this.effects(snap, frameDt, pigStanding);
    return v;
  }

  dispose(): void {
    this.rig.dispose();
    this.burst.dispose();
    this.wind.dispose();
  }

  private begin(state: FormState, duration: number): void {
    this.state = state;
    this.time = 0;
    this.duration = Math.max(0.05, duration);
  }

  private showDino(v: FormView, scale: number): void {
    v.pigVisible = false;
    v.dinoVisible = true;
    v.dinoScale = scale;
  }

  private advanceForm(frameDt: number, feet: THREE.Vector3): void {
    this.time += frameDt;
    if (this.state === 'growing' && this.time >= this.duration) this.state = 'dino';
    else if (this.state === 'shrinking' && this.time >= this.duration) {
      this.state = 'pig';
      this.props.toyBack();
      this.props.setCarried(true);
    } else if (this.state === 'shrinking' && this.time >= this.duration * SWAP_SHRINK &&
      this.dazeLeft <= 0 && this.time - frameDt < this.duration * SWAP_SHRINK) {
      this.burst.burst(feet, 1.2); // the pig pops out, dazed
      this.dazeLeft = DAZE_TIME;
    }
  }

  /** The toy goes from his back to his hand, is held up, then gulped. */
  private eat(frameDt: number): void {
    if (this.eatTime < 0) return;
    this.eatTime += frameDt;
    const e = this.eatTime / this.eatDuration;
    if (e >= 0.5 && e < 1) this.props.toyHide();
    if (e >= 1) this.eatTime = -1;
  }

  /** The body yaws with the tail: it winds up toward the sweep's start, then follows it. */
  private tail(frameDt: number): void {
    const arc = (this.attack.tailArc * Math.PI) / 180;
    if (this.tailStep) {
      this.tailTime += frameDt;
      const p = this.tailTime / this.tailDuration;
      const theta = tailAngle(this.tailStep, p, arc);
      // The tail points behind him at rest, so the body is turned half a circle from the tail.
      this.yaw = this.tailStep === 'tailL' ? theta + Math.PI : theta - Math.PI;
      if (p >= 1) this.tailStep = null;
      return;
    }
    if (this.windup) {
      const start = tailAngle(this.windup, 0, arc);
      const goal = this.windup === 'tailL' ? start + Math.PI : start - Math.PI;
      this.yaw = damp(this.yaw, goal, 18, frameDt);
      return;
    }
    // Unwind by the short way.
    this.yaw -= Math.round(this.yaw / TAU) * TAU;
    this.yaw = damp(this.yaw, 0, 14, frameDt);
  }

  private effects(snap: MotorSnapshot, frameDt: number, pigStanding: number): void {
    const height = pigStanding * this.dino.dinoScale;
    if (this.roaring && this.state === 'dino') {
      _dir.set(-Math.sin(snap.facingYaw), 0, -Math.cos(snap.facingYaw));
      _mouth.copy(snap.position).y += height * 0.62;
      this.wind.emit(frameDt, _mouth, _dir, (this.attack.roarHalfAngle * Math.PI) / 180, height * 0.1);
    }
    this.wind.update(frameDt, height * 0.1);
    this.burst.update(frameDt);
  }
}

function easeOut(t: number): number {
  const k = clamp(t, 0, 1);
  return 1 - (1 - k) * (1 - k);
}
