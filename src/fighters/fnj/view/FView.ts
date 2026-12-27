// F's body. The blade follows its stroke's arc, and the rest of him follows the blade: knees, hips,
// chest and shoulders wind up behind it, uncoil through the cut, and run on into the next.
import { MathUtils, Vector3 } from 'three';
import { blendPose, setJoint } from '../../../presentation/pose';
import { arms, legs } from '../../../presentation/poses';
import { PAIRS } from '../arsenal/pairs';
import { Actor, type Stroke } from './Actor';
import { LEGS, stance, torso, TORSO, type LegLengths } from './body';
import type { Lash } from './LivingBlade';
import { makeF } from './look';
import { angleAt, bump, moveFor, swingDir, type Swing } from './moves';
import { swordArm } from './poses';
import { SwordView } from './SwordView';

const LEG: LegLengths = [0.45, 0.43];
const OFF_ARM = ['upperArmL', 'foreArmL'] as const;
const BOTH_ARMS = ['upperArmL', 'foreArmL', 'upperArmR', 'foreArmR'] as const;
const UP = new Vector3(0, 1, 0);
const X = new Vector3(1, 0, 0);
const TUMBLE = 0.5;
/** Along the blade, in the hand's own space. */
const BLADE = new Vector3(0, 0, -1);
/** The shoulder and elbow trail the blade by these shares of its angle to the body. */
const TRAIL = [0.45, 0.2, 0] as const;
const _shoulder = new Vector3();
const _hand = new Vector3();
const _forward = new Vector3();
const _dir = new Vector3();

export class FView extends Actor implements Lash {
  readonly blade = new SwordView();
  move: Swing = moveFor(undefined);
  /** Someone his blade has hold of: he braces and points at them. */
  set grip(at: Readonly<Vector3> | null) { this.watching = at; }
  get grip(): Readonly<Vector3> | null { return this.watching; }
  private brace = 0;
  /** The Aww Yeah punch: his right arm belongs to the grass, and the sword is in his left hand. */
  private heroic = false;
  private leftHanded = false;
  /** Left of a somersault (s). */
  private tumbling = 0;
  /** Which way the arm, forearm and blade point, and did when this stroke began. */
  private readonly ways = [new Vector3(), new Vector3(), new Vector3()] as const;
  private readonly olds = [new Vector3(), new Vector3(), new Vector3()] as const;
  private chained = false;
  /** The whole-body turn of a whirl, measured like the blade's angle. */
  private turn = 0;

  constructor() {
    super(makeF(), 0x49dbff);
    this.rig.root.name = 'F';
    this.blade.equip(PAIRS[0].model);
    this.rig.mount('handR', this.blade);
    this.rig.mount('foreArmR', this.blade.bracelet);
  }

  get floor(): number { return this.feet.y; }

  /** Thrown clear: a somersault back onto his feet. */
  tumble(): void { this.tumbling = TUMBLE; }

  get posing(): boolean { return this.heroic && this.stroke.weight > 0; }

  protected choose(cue: string | undefined): void {
    this.move = moveFor(cue);
    this.heroic = cue === 'hero';
    this.chained = this.stroke.weight > 0.3;
    for (let i = 0; i < 3; i++) this.olds[i]!.copy(this.ways[i]!);
  }

  protected shape({ q, weight }: Readonly<Stroke>): void {
    const { pose, over, move } = this;
    if (this.rolling) return;
    const { time } = this.input;
    if (this.standing) {
      // On his toes: knees bent, weight shifting, the free fist up.
      const bob = 0.5 + 0.5 * Math.sin(time * 5.2), sway = Math.sin(time * 2.6);
      stance(pose, LEG, 0.5 + 0.1 * bob, -0.72 - 0.16 * bob, 0.02 + 0.12 * bob, -0.55 - 0.16 * bob, 0.17);
      torso(pose, -0.16 - 0.05 * bob, -0.32 + 0.07 * sway, 0.04 * sway);
      setJoint(pose, 'upperArmL', 0.55 + 0.1 * bob, 0, -0.3);
      setJoint(pose, 'foreArmL', 1.5 - 0.15 * bob);
    }
    swordArm(pose, 0, 0);
    this.turn = 0;
    if (this.tumbling > 0) {
      const t = 1 - this.tumbling / TUMBLE;
      this.rig.spin.setFromAxisAngle(X, -2 * Math.PI * MathUtils.smoothstep(t, 0, 0.9));
      legs(pose, 1.9 * (1 - t), -2.1 * (1 - t), 1.9 * (1 - t), -2.1 * (1 - t));
      this.hop = 1.1 * Math.sin(Math.PI * t);
      return;
    }
    if (this.posing) {
      this.hero(q, weight);
      return;
    }
    if (weight > 0) {
      const clock = MathUtils.degToRad(move.from);
      const sideways = Math.cos(clock), down = -Math.sin(clock);
      const angle = angleAt(move, q);
      if (move.whirl) {
        this.turn = -2 * Math.PI * (1 - MathUtils.smoothstep(q, 0.1, 1));
        this.rig.tilt.setFromAxisAngle(UP, this.turn * Math.sign(sideways));
      }
      const wound = MathUtils.clamp(angle - this.turn, -2.2, 2.2);
      const coil = Actor.coil(q);
      const drive = MathUtils.smoothstep(q, 0.4, 1) * (1 - MathUtils.smoothstep(q, 1.45, 2));
      torso(over, wound * down * 0.42 - 0.12 - 0.3 * drive, wound * sideways * 0.62, -0.12 * sideways * drive);
      // The free arm is thrown out against the cut.
      setJoint(over, 'upperArmL', 0.9 * coil - 1.1 * drive, 0, -0.45 - 0.75 * drive);
      setJoint(over, 'foreArmL', 0.35 + 1.1 * coil);
      const front = 0.35 * coil + 0.95 * drive, frontKnee = -0.75 * coil - 0.9 * drive;
      const back = 0.3 * coil - 0.7 * drive, backKnee = -0.8 * coil - 0.25 * drive;
      if (!this.grounded) legs(over, 0.7 + 0.4 * coil, -1.3, -0.3 * drive + 0.4 * coil, -0.9);
      else if (sideways >= 0) stance(over, LEG, front, frontKnee, back, backKnee, 0.16);
      else stance(over, LEG, back, backKnee, front, frontKnee, 0.16);
      blendPose(pose, over, weight, TORSO);
      blendPose(pose, over, weight, OFF_ARM);
      if (this.standing || !this.grounded) blendPose(pose, over, weight, LEGS);
      if (this.standing) pose.drop += (over.drop + (move.sink ?? 0) * coil - pose.drop) * weight;
      const air = MathUtils.clamp((q - 0.12) / 0.88, 0, 1);
      this.hop = weight * (move.hop ?? 0) * 4 * air * (1 - air);
      this.step = weight * (move.step ?? 0) * bump(q, 0.35, 1, 2.1);
      this.squash = weight * (0.09 * bump(q, 0.55, 0.9, 1.05) - 0.07 * coil - 0.08 * bump(q, 1, 1.12, 1.5));
      return;
    }
    if (this.brace <= 0) return;
    // Leaning back against whoever he holds.
    const strain = 0.03 * Math.sin(time * 23);
    torso(over, 0.42 + strain, -0.5, 0);
    stance(over, LEG, 0.95, -0.7, -0.25, -0.55, 0.22);
    arms(over, 1.1, 1.1, 0.2, 0.3);
    blendPose(pose, over, this.brace, TORSO);
    if (!this.standing) return;
    blendPose(pose, over, this.brace, LEGS);
    pose.drop += (over.drop - pose.drop) * this.brace;
  }

  protected finish({ q, weight }: Readonly<Stroke>, dt: number): void {
    const { rig, move, ways, olds } = this;
    this.tumbling = Math.max(0, this.tumbling - dt);
    this.brace = MathUtils.clamp(this.brace + (this.grip ? dt : -dt) / 0.12, 0, 1);
    if (this.leftHanded !== this.posing) {
      this.leftHanded = this.posing;
      rig.mount(this.leftHanded ? 'handL' : 'handR', this.blade);
    }
    if (this.rolling) return;
    if (this.leftHanded) {
      // Straight out from the shoulder, the sword held low behind him.
      rig.jointPosition('upperArmR', _shoulder);
      _dir.subVectors(this.aim, _shoulder);
      const out = weight * MathUtils.smoothstep(q, 0.55, 0.95);
      rig.aim('upperArmR', _dir, out);
      rig.aim('foreArmR', _dir, out);
      rig.straighten('handR', out);
      rig.aim('handL', _dir.normalize().multiplyScalar(-1).addScaledVector(UP, 0.45), 1, BLADE);
      return;
    }
    rig.aim('handR', UP, 1, BLADE); // guard: upright, whatever the body does
    let hold = weight;
    let both = !!move.both;
    if (weight > 0) {
      rig.jointPosition('upperArmR', _shoulder);
      _forward.subVectors(this.aim, _shoulder).normalize();
      const angle = angleAt(move, q);
      const wound = angle - this.turn;
      const eased = this.chained ? MathUtils.smoothstep(q, 0, 0.42) : 1;
      for (let i = 0; i < 3; i++) {
        const way = ways[i]!;
        swingDir(move, _forward, angle - TRAIL[i]! * wound, way);
        if (eased < 1) way.lerp(_dir.copy(olds[i]!).addScaledVector(UP, 0.05), 1 - eased).normalize();
      }
    } else if (this.brace > 0 && this.grip) {
      rig.jointPosition('upperArmR', _shoulder);
      _forward.subVectors(this.grip, _shoulder).normalize();
      for (const way of ways) way.copy(_forward);
      hold = this.brace;
      both = true;
    } else return;
    rig.aim('upperArmR', ways[0], hold);
    rig.aim('foreArmR', ways[1], hold);
    rig.aim('handR', ways[2], hold, BLADE);
    if (!both) return;
    rig.jointPosition('handR', _hand);
    rig.jointPosition('upperArmL', _shoulder);
    _dir.subVectors(_hand, _shoulder);
    rig.aim('upperArmL', _dir, hold);
    rig.aim('foreArmL', _dir, hold);
  }

  /** Coils right down, then a wide stance with his chest up, and stays there. */
  private hero(q: number, weight: number): void {
    const { pose, over } = this;
    const coil = bump(q, 0, 0.5, 0.85);
    const out = MathUtils.smoothstep(q, 0.55, 0.95) * (1 - MathUtils.smoothstep(q, 1.58, 2));
    torso(over, 0.16 * out - 0.4 * coil, 0.5 * out - 1.1 * coil, 0);
    setJoint(over, 'upperArmR', -1.1 * coil, 0, 0.35 * coil);
    setJoint(over, 'foreArmR', 2 * coil);
    setJoint(over, 'upperArmL', 0.7 * coil - 0.75 * out, 0, -0.3 - 0.45 * out);
    setJoint(over, 'foreArmL', 0.4 + 0.6 * coil + 1.2 * out);
    if (this.grounded) stance(over, LEG, 0.75 * coil + 0.65 * out, -1.4 * coil - 0.6 * out, 0.7 * coil - 0.6 * out, -1.4 * coil - 0.1 * out, 0.16 + 0.16 * out);
    else legs(over, 0.9 * coil + 0.7 * out, -1.5 * coil - 1.1 * out, 0.9 * coil - 0.5 * out, -1.5 * coil - 0.4 * out);
    blendPose(pose, over, weight, TORSO);
    blendPose(pose, over, weight, BOTH_ARMS);
    blendPose(pose, over, weight, LEGS);
    if (this.grounded) pose.drop += (over.drop - pose.drop) * weight;
    // The arm grows so hard that it lifts him off his feet for a moment.
    this.hop = weight * 0.28 * bump(q, 0.85, 1.08, 1.4);
    this.step = weight * (0.35 * out - 0.15 * coil);
    this.squash = weight * (0.12 * bump(q, 0.7, 0.95, 1.2) - 0.12 * coil);
  }

  /** Points the sword to the sky for a moment. */
  raise(duration: number): void {
    const { x, y, z } = this.rig.root.position;
    this.start(duration, 0.6, x - 0.6 * Math.sin(this.yaw), y + 5, z - 0.6 * Math.cos(this.yaw), 'raise-free');
  }

  dispose(): void {
    this.blade.dispose();
    this.rig.dispose();
  }
}
