// The Suit in motion: he flexes, breathes, runs and flies through the air, and his muscles keep bouncing.
import { MathUtils, Quaternion, Vector3 } from 'three';
import type { MotorSnapshot } from '../../../movement/types';
import { blendPose, clearPose, createPose, setJoint, type Pose } from '../../../presentation/pose';
import type { AnimationTuning } from '../../../presentation/tuning';
import { moveToward } from '../../../core/math';
import { Actor, type Stroke } from '../view/Actor';
import { bump } from '../view/moves';
import { Muscles } from './Muscles';
import { LEGS, TORSO } from '../view/body';
import { RUBBER } from '../view/look';
import { Sleeve } from '../view/Sleeve';
import { airborne, archer, doubleBiceps, elbow, haymaker, recoil, skid, smash, stride, thunder } from './suitPoses';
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
/** Shoulder to wrist at rest, and how far the fist reaches past it (m, model size). */
const UPPER = 0.38;
const FORE = 0.36;
const FIST = 0.3;
/** Half as wide as the rubber over that forearm is at each end. */
const ELBOW = 0.13;
const WRIST = 0.18;
const X = new Vector3(1, 0, 0);
const ARMS = ['upperArmL', 'foreArmL', 'handL', 'upperArmR', 'foreArmR', 'handR'] as const;
const UP = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
/** For the elbow drop he lies over on his right side, his head this far round from square to it (rad). */
const ROLLED = 1.3;
const ROUND = 0.6;
/** How far he tips forward diving onto a fist (rad), how fast he does either, and that arm's stretch. */
const TIPPED = 0.6;
const TIP_RATE = 7;
const DIVE_ARM = 1.7;
const _turn = new Quaternion();
const _shoulder = new Vector3();
const _dir = new Vector3();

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
  private move: 'l' | 'r' | 'clap' = 'r';
  private tipped = 0;
  private rolled = 0;

  private readonly sleeves = { L: new Sleeve(FORE, { color: RUBBER }), R: new Sleeve(FORE, { color: RUBBER }) };

  constructor() {
    super(makeSuit(), 0xffcb39);
    this.rig.root.name = 'Suit';
    for (const side of ['L', 'R'] as const) {
      const { mesh } = this.sleeves[side];
      this.rig.mount(`foreArm${side}`, mesh);
      this.flashes(mesh.material);
    }
  }

  get airborne(): boolean { return !this.snap.grounded; }
  /** The hand he is punching the ground with: 1 right, -1 left, 0 neither. */
  private get smashing(): number {
    const { pose } = this.snap;
    return pose === 'fnj.dive-r' || pose === 'fnj.kneel-r' ? 1 : pose === 'fnj.dive-l' || pose === 'fnj.kneel-l' ? -1 : 0;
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

  protected choose(cue: string | undefined): void {
    this.move = cue === 'clap' ? 'clap' : cue?.startsWith('l') ? 'l' : 'r';
    this.muscles.kick(5);
  }

  protected shape(stroke: Readonly<Stroke>): void {
    const { pose, input, muscles, snap } = this;
    const dt = Math.max(0, input.time - this.last);
    this.last = input.time;
    if (this.falling < -4 && snap.grounded) muscles.kick(this.falling * 0.5);
    this.falling = snap.grounded ? 0 : snap.velocity.y;
    clearPose(pose);
    this.keen = false;
    const dropping = snap.stateId === 'fnj.elbow';
    const { smashing } = this;
    const kneeling = !!smashing && snap.grounded;
    this.tipped = moveToward(this.tipped, smashing && !kneeling ? 1 : 0, 2 * TIP_RATE * dt);
    this.rolled = moveToward(this.rolled, dropping && !smashing && snap.pose !== 'fnj.rise' ? 1 : 0, TIP_RATE * dt);
    if (this.tipped) this.rig.tilt.setFromAxisAngle(X, -TIPPED * this.tipped);
    if (this.rolled) this.rig.tilt.setFromAxisAngle(UP, ROUND * this.rolled).multiply(_turn.setFromAxisAngle(Z, -ROLLED * this.rolled));
    if (smashing) {
      smash(pose, kneeling, smashing);
      this.keen = true;
    } else if (dropping) {
      elbow(pose, snap.pose);
      this.keen = snap.pose !== 'fnj.rise';
    } else if (snap.pose === 'slide') skid(pose);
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

  /** Lays an attack over the rest. He keeps running under it. */
  private strike({ q, weight }: Readonly<Stroke>): void {
    if (weight <= 0) return;
    const { over, pose, move, standing } = this;
    if (move === 'clap') thunder(over, q, Math.sin(this.input.time * 71), standing);
    else haymaker(over, q, move === 'r' ? 1 : -1, standing);
    const loose = move === 'clap' && !this.grounded && q > 0.9;
    if (loose) recoil(over, q);
    if (standing || loose) blendPose(pose, over, weight, LEGS);
    if (standing) pose.drop += (over.drop - pose.drop) * weight;
    blendPose(pose, over, weight, TORSO);
    blendPose(pose, over, weight, ARMS);
    if (move !== 'clap') this.step = weight * 0.5 * bump(q, 0.5, 1, 1.9);
  }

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

  /** The punching arm is J's: it stretches as far as it has to, and the fist swells on the way. */
  private punch(q: number, weight: number): void {
    const { rig } = this;
    for (const [side, hand] of [['L', 'l'], ['R', 'r']] as const) {
      const out = this.move === hand ? weight * bump(q, 0.5, 1, 1.75) : 0;
      let stretch = 1;
      if (out > 0) {
        rig.jointPosition(`upperArm${side}`, _shoulder);
        _dir.subVectors(this.aim, _shoulder);
        const length = _dir.length() / rig.root.scale.x;
        rig.aim(`upperArm${side}`, _dir, out);
        rig.aim(`foreArm${side}`, _dir, out);
        rig.straighten(`hand${side}`, out);
        stretch = 1 + out * MathUtils.clamp((length - UPPER - FIST) / FORE - 1, 0, 6);
      }
      this.reach(side, stretch, 1 + 0.75 * out);
    }
  }

  /** On his side, the point of his right elbow goes first; the other fist stays on his hip. */
  private spear(): void {
    const { rig, snap } = this;
    if (snap.pose !== 'fnj.drop' && snap.pose !== 'fnj.landed' && snap.pose !== 'fnj.hang') return;
    // The way his head points.
    const yaw = rig.root.rotation.y + ROUND, x = Math.cos(yaw), z = -Math.sin(yaw), w = this.rolled;
    rig.aim('upperArmR', _dir.set(0.55 * x, -1, 0.55 * z), w);
    rig.aim('foreArmR', _dir.set(x, 0.75, z), w);
    rig.straighten('handR', w);
  }

  /** The ground punch: one long arm straight down. */
  private pound(s: number): void {
    const { rig, snap } = this;
    const side = s > 0 ? 'R' : 'L';
    const yaw = rig.root.rotation.y, ahead = snap.grounded ? 0.3 : 0.55, w = snap.grounded ? 1 : this.tipped;
    _dir.set(-Math.sin(yaw) * ahead, -1, -Math.cos(yaw) * ahead);
    rig.aim(`upperArm${side}`, _dir, w);
    rig.aim(`foreArm${side}`, _dir, w);
    rig.straighten(`hand${side}`, w);
    const long = snap.grounded ? 1 : 1 + (DIVE_ARM - 1) * w;
    this.reach(side, long, snap.grounded ? 1.45 : 1.7);
  }

  /** A forearm that long, widening all the way into a fist that big. */
  private reach(side: 'L' | 'R', long: number, fist: number): void {
    const { rig } = this, { mesh } = this.sleeves[side];
    rig.swell(`foreArm${side}`, 1, long);
    rig.swell(`hand${side}`, fist, fist / long);
    mesh.visible = long > 1 || fist > 1;
    if (mesh.visible) this.sleeves[side].shape(ELBOW, WRIST * fist);
  }

  /** Both palms meet in front of his chest. */
  private clasp(q: number, weight: number): void {
    const { rig } = this;
    const shut = weight * bump(q, 0.6, 1, 1.9);
    if (shut <= 0) return;
    const { x: size } = rig.root.scale, yaw = rig.root.rotation.y;
    for (const [side, s] of [['L', -1], ['R', 1]] as const) {
      rig.jointPosition('chest', _dir).y += 0.12 * size;
      _dir.x += (Math.cos(yaw) * s * 0.17 - Math.sin(yaw) * 0.72) * size;
      _dir.z += (-Math.sin(yaw) * s * 0.17 - Math.cos(yaw) * 0.72) * size;
      rig.jointPosition(`upperArm${side}`, _shoulder);
      _dir.sub(_shoulder);
      rig.aim(`upperArm${side}`, _dir, shut);
      rig.aim(`foreArm${side}`, _dir, shut);
      rig.straighten(`hand${side}`, shut);
    }
  }

  protected finish({ q, weight }: Readonly<Stroke>): void {
    const { at } = this.muscles;
    const { rig } = this;
    this.spear();
    this.punch(q, this.move === 'clap' ? 0 : weight);
    if (this.smashing) this.pound(this.smashing);
    if (this.move === 'clap') this.clasp(q, weight);
    rig.swell(PEC_L, 1 + 0.16 * at[0]!);
    rig.swell(PEC_R, 1 + 0.16 * at[1]!);
    rig.swell('upperArmL', 1 + 0.07 * at[0]!);
    rig.swell('upperArmR', 1 + 0.07 * at[1]!);
  }

  dispose(): void {
    this.sleeves.L.dispose();
    this.sleeves.R.dispose();
    this.rig.dispose();
  }
}
