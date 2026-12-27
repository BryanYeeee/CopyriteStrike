// The Suit in motion: he flexes, breathes, runs and flies through the air, and his muscles keep bouncing.
import { MathUtils } from 'three';
import type { MotorSnapshot } from '../../../movement/types';
import { blendPose, clearPose, createPose, setJoint, type Pose } from '../../../presentation/pose';
import type { AnimationTuning } from '../../../presentation/tuning';
import { Actor, type Stroke } from '../view/Actor';
import { Muscles } from './Muscles';
import { airborne, archer, doubleBiceps, skid, stride } from './suitPoses';
import { BELLY, makeSuit, PEC_L, PEC_R } from './suitLook';

const STANDING = 0.6;
/** Steps get longer with speed: as `fnj.suit`'s defaults (m, m/s). */
const STEP = [2, 3.4] as const;
const SPRINT = 23;
/** The pecs dance one at a time: every so often (s), this many beats of this long. */
const DANCE_EVERY = 3.4;
const DANCE_BEATS = 6;
const DANCE_BEAT = 0.16;
/** Shares of the flex: swelling up, then the archer, then the biceps. */
const SWOLLEN = 0.26;
const SNAP = 0.6;
const PLANTED = 0.7 * Math.PI;

export class SuitView extends Actor {
  readonly muscles = new Muscles();
  private snap!: MotorSnapshot;
  private readonly other: Pose = createPose();
  private last = 0;
  /** Which foot is down, and how far along to the next (0..1). */
  private foot = 0;
  private gait = 0;
  private beat = -1;
  private flexing = Infinity;
  private flexTime = 1;
  private falling = 0;

  constructor() {
    super(makeSuit(), 0xffcb39);
    this.rig.root.name = 'Suit';
  }

  /** He has just been swallowed: swell up and show off for `duration`. */
  flex(duration: number): void {
    this.flexing = 0;
    this.flexTime = Math.max(0.01, duration);
    this.muscles.reset();
    this.muscles.kick(9);
  }

  /** A foot has landed: the stride starts from here. */
  footfall(strength: number): void {
    this.foot = 1 - this.foot;
    this.gait = 0;
    this.muscles.kick(3 + 5 * strength);
  }

  override update(snap: MotorSnapshot, dt: number, anim: AnimationTuning, yaw: number, speed: number): void {
    this.snap = snap;
    super.update(snap, dt, anim, yaw, speed);
  }

  protected choose(): void {}

  protected shape(stroke: Readonly<Stroke>): void {
    const { pose, input, muscles, snap } = this;
    const dt = Math.max(0, input.time - this.last);
    this.last = input.time;
    if (this.falling < -4 && snap.grounded) muscles.kick(this.falling * 0.5);
    this.falling = snap.grounded ? 0 : snap.velocity.y;
    clearPose(pose);
    this.keen = false;
    if (snap.pose === 'slide') skid(pose);
    else if (!snap.grounded) airborne(pose, MathUtils.smoothstep(-snap.velocity.y, -6, 8));
    else if (input.speed < STANDING) this.pump(dt);
    else this.run(dt);
    this.show(dt);
    this.strike(stroke);
    muscles.update(dt);
    setJoint(pose, PEC_L, 0.55 * muscles.at[0]!);
    setJoint(pose, PEC_R, 0.55 * muscles.at[1]!);
    setJoint(pose, BELLY, 0.3 * muscles.at[2]!);
    this.squash += 0.03 * MathUtils.clamp(muscles.at[2]!, -1.5, 1.5);
  }

  /** Lays an attack over the rest. */
  protected strike(_stroke: Readonly<Stroke>): void {}

  private pump(dt: number): void {
    const breath = Math.sin(this.input.time * 2.2);
    doubleBiceps(this.pose, breath);
    const t = this.input.time % DANCE_EVERY - (DANCE_EVERY - DANCE_BEATS * DANCE_BEAT);
    const beat = t < 0 ? -1 : Math.floor(t / DANCE_BEAT);
    if (beat >= 0 && beat !== this.beat && dt > 0) this.muscles.kick(8, beat % 2);
    this.beat = beat;
  }

  private run(dt: number): void {
    const { speed } = this.input;
    this.keen = true;
    const share = Math.min(1, speed / SPRINT);
    this.gait = Math.min(1, this.gait + speed * dt / MathUtils.lerp(STEP[0], STEP[1], share));
    const fast = MathUtils.smoothstep(speed, 11, 21);
    stride(this.pose, PLANTED + Math.PI * (this.foot + this.gait), Math.min(1, speed / 8), fast);
    this.hop = Math.sin(Math.PI * this.gait) * MathUtils.lerp(0.06, 0.3, fast);
  }

  private show(dt: number): void {
    this.growth = 1;
    if (this.flexing >= this.flexTime) return;
    const before = this.flexing / this.flexTime;
    this.flexing += dt;
    const p = this.flexing / this.flexTime;
    // Blown up in two gulps, past full size and back.
    const swell = MathUtils.smoothstep(p, 0, SWOLLEN);
    this.growth = 0.42 + 0.58 * swell + 0.2 * Math.sin(Math.PI * swell) + 0.07 * Math.sin(p / SWOLLEN * 4 * Math.PI) * (1 - swell);
    archer(this.other);
    blendPose(this.pose, this.other, MathUtils.smoothstep(p, 0.12, 0.3) * (1 - MathUtils.smoothstep(p, SNAP - 0.05, SNAP + 0.04)));
    for (const beat of [SWOLLEN, 0.42, SNAP + 0.03, 0.8]) if (before < beat && p >= beat) this.muscles.kick(11);
  }

  protected finish(): void {
    const { at } = this.muscles;
    const { rig } = this;
    rig.swell(PEC_L, 1 + 0.16 * at[0]!);
    rig.swell(PEC_R, 1 + 0.16 * at[1]!);
    rig.swell('upperArmL', 1 + 0.07 * at[0]!);
    rig.swell('upperArmR', 1 + 0.07 * at[1]!);
  }

  dispose(): void { this.rig.dispose(); }
}
