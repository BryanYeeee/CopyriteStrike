// F's body. The blade follows its stroke's arc, and the rest of him follows the blade: knees, hips,
// chest and shoulders wind up behind it, uncoil through the cut, and run on into the next.
import { MathUtils, Vector3 } from 'three';
import { blendPose, setJoint } from '../../../presentation/pose';
import { arms, legs } from '../../../presentation/poses';
import { PAIRS } from '../arsenal/pairs';
import type { Sword } from '../arsenal/swords';
import { Actor, type Stroke } from './Actor';
import { LEGS, stance, torso, TORSO, type LegLengths } from './body';
import type { Lash } from './LivingBlade';
import { makeF } from './look';
import { createHeroBeat, heroBeat, heroPose, lash } from './heroPose';
import { angleAt, bump, moveFor, swingDir, type Swing } from './moves';
import { FBody } from './fBody';
import { BLADE, Wield, type CarryName } from './Wield';

const LEG: LegLengths = [0.45, 0.43];
const OFF_ARM = ['upperArmL', 'foreArmL'] as const;
const BOTH_ARMS = ['upperArmL', 'foreArmL', 'upperArmR', 'foreArmR'] as const;
const UP = new Vector3(0, 1, 0);
const X = new Vector3(1, 0, 0);
const TUMBLE = 0.5;
/** Pulling his sword out of whatever he stuck in: how long (s), when it gives, and how high he springs (m). */
export const PULL_OUT = 0.42;
export const GIVES = 0.3;
const SPRING = 0.75;
/** Slower than this he carries the sword as he does standing (m/s). */
const SLOW = 4;
/** The shoulder and elbow trail the blade by these shares of its angle to the body. */
const TRAIL = [0.45, 0.2, 0] as const;
const _shoulder = new Vector3();
const _hand = new Vector3();
const _forward = new Vector3();
const _dir = new Vector3();

export class FView extends Actor implements Lash {
  private readonly wield = new Wield(PAIRS[0].model);
  readonly blade = this.wield.blade;
  private readonly body = new FBody();
  protected override readonly legs = LEG;
  move: Swing = moveFor(undefined);
  /** Someone his blade has hold of: he braces and points at them. */
  set grip(at: Readonly<Vector3> | null) { this.watching = at; }
  get grip(): Readonly<Vector3> | null { return this.watching; }
  private brace = 0;
  /** One straight line with his sword, 0..1: which way, how far round, and how much he quivers. */
  arrow = 0;
  readonly way = new Vector3(0, 0, -1);
  roll = 0;
  quiver = 0;
  /** The Aww Yeah punch: his right arm belongs to the grass, and the sword is in his left hand. */
  private heroic = false;
  private readonly beat = createHeroBeat();
  /** The punch ends and the jump begins at this share of what follows contact. */
  cheerAt = 0.5;
  /** Where the two fists meet first. */
  readonly meet = new Vector3();
  private leftHanded = false;
  /** Stretched (+) or squashed (-) by whatever throws him. */
  spring = 0;
  /** Left of a somersault (s). */
  private tumbling = 0;
  /** Which way the arm, forearm and blade point, and did when this stroke began. */
  private readonly ways = [new Vector3(), new Vector3(), new Vector3()] as const;
  private readonly olds = [new Vector3(), new Vector3(), new Vector3()] as const;
  private chained = false;
  /** Left of pulling himself out (s), and how he hung there. */
  private pulling = 0;
  private hung = 0;
  private wobble = 0;
  /** His arms' swing as he runs, -1..1. */
  private sway = 0;
  /** The whole-body turn of a whirl, measured like the blade's angle. */
  private turn = 0;

  constructor() {
    super(makeF(), 0x49dbff);
    this.rig.root.name = 'F';
    this.rig.mount('handR', this.blade);
    this.rig.mount('foreArmR', this.blade.bracelet);
    this.rig.mount('chest', this.wield.pack.root);
  }

  get floor(): number { return this.feet.y; }

  /** Changes swords, as he has time to. */
  take(sword: Sword): void { this.wield.take(sword); }
  /** He hasn't got the new one out yet. */
  get drawing(): boolean { return this.wield.reaching; }
  /** The grass sword is the one in his hand. */
  get grass(): boolean { return this.wield.grass; }

  /** Stuck fast head first: he tugs, it gives, and he swings round onto his feet. */
  pullOut(): void {
    this.pulling = PULL_OUT;
    this.arrow = 1;
    this.hung = Math.atan2(Math.sin(this.roll), Math.cos(this.roll));
    this.wobble = this.quiver;
  }

  /** Thrown clear: a somersault back onto his feet. */
  tumble(): void { this.tumbling = TUMBLE; }

  get posing(): boolean { return this.heroic && this.stroke.weight > 0; }

  protected choose(cue: string | undefined): void {
    this.move = moveFor(cue);
    this.heroic = cue === 'hero';
    this.chained = this.stroke.weight > 0.3;
    this.body.begin(this.chained);
    for (let i = 0; i < 3; i++) this.olds[i]!.copy(this.ways[i]!);
  }

  protected shape(stroke: Readonly<Stroke>): void {
    const { pose, over, move } = this;
    const { q, weight } = stroke;
    this.airy = this.posing || this.pulling > 0;
    this.squash += this.spring;
    if (this.rolling) return;
    this.keen = this.arrow > 0;
    const { time, phase, speed } = this.input;
    this.sway = this.grounded && !this.standing ? Math.sin(phase) * Math.min(1, speed / 8) : 0.12 * Math.sin(time * 2.6);
    if (this.standing) {
      // On his toes: knees bent, weight shifting, the free fist up.
      const bob = 0.5 + 0.5 * Math.sin(time * 5.2), sway = Math.sin(time * 2.6);
      stance(pose, LEG, 0.5 + 0.1 * bob, -0.72 - 0.16 * bob, 0.02 + 0.12 * bob, -0.55 - 0.16 * bob, 0.17);
      torso(pose, -0.16 - 0.05 * bob, -0.32 + 0.07 * sway, 0.04 * sway);
      setJoint(pose, 'upperArmL', 0.55 + 0.1 * bob, 0, -0.3);
      setJoint(pose, 'foreArmL', 1.5 - 0.15 * bob);
    }
    this.wield.lay(pose, this.sway);
    this.turn = 0;
    if (this.arrow > 0) {
      this.straight();
      return;
    }
    if (this.tumbling > 0) {
      const t = 1 - this.tumbling / TUMBLE;
      this.rig.spin.setFromAxisAngle(X, -2 * Math.PI * MathUtils.smoothstep(t, 0, 0.9));
      legs(pose, 1.9 * (1 - t), -2.1 * (1 - t), 1.9 * (1 - t), -2.1 * (1 - t));
      this.hop = 1.1 * Math.sin(Math.PI * t);
      return;
    }
    if (this.posing) {
      this.hero(stroke);
      return;
    }
    if (weight > 0) {
      const sideways = Math.cos(MathUtils.degToRad(move.from));
      if (move.whirl) {
        this.turn = -2 * Math.PI * (1 - MathUtils.smoothstep(q, 0.1, 1));
        this.rig.tilt.setFromAxisAngle(UP, this.turn * Math.sign(sideways));
      }
      this.body.lay(over, move, q, LEG, !this.grounded);
      blendPose(pose, over, weight, TORSO);
      blendPose(pose, over, weight, OFF_ARM);
      // On the run he leaps into each cut, and his legs run on after it.
      const own = this.standing || !this.grounded ? weight : 0.9 * weight * bump(q, 0.1, 0.55, 1.6);
      blendPose(pose, over, own, LEGS);
      if (this.grounded) pose.drop += (over.drop - pose.drop) * own;
      pose.pitch *= 1 - weight;
      const leap = this.standing || !this.grounded ? 0 : 0.16 * bump(q, 0.25, 0.65, 1);
      const coil = Actor.coil(q);
      const air = MathUtils.clamp((q - 0.12) / 0.88, 0, 1);
      this.hop += (Math.max(leap, (move.hop ?? 0) * 4 * air * (1 - air)) - this.hop) * weight;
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

  protected finish({ q, weight, down }: Readonly<Stroke>, dt: number): void {
    const { rig, move, ways, olds, wield } = this;
    this.release(dt, weight);
    wield.update(dt, this.carry, this.sway, this.rolling || this.posing || this.arrow > 0 ? 1 : weight);
    this.tumbling = Math.max(0, this.tumbling - dt);
    this.brace = MathUtils.clamp(this.brace + (this.grip ? dt : -dt) / 0.12, 0, 1);
    if (this.leftHanded !== this.posing) {
      this.leftHanded = this.posing;
      rig.mount(this.leftHanded ? 'handL' : 'handR', this.blade);
    }
    if (this.rolling) {
      // Held out flat to the side, clear of the floor all the way round.
      const { y } = rig.root.rotation;
      rig.aim('handR', _dir.set(Math.cos(y), 0.12, -Math.sin(y)), 1, BLADE);
      return;
    }
    if (!this.leftHanded && this.arrow < 1) wield.point(rig, rig.root.rotation.y, this.sway);
    if (this.arrow > 0) {
      this.point();
      return;
    }
    if (this.leftHanded) {
      // Fist to fist, then straight out from the shoulder, the sword held low behind him.
      const out = weight * this.beat.out, met = weight * this.beat.bump;
      rig.jointPosition('upperArmR', _shoulder);
      _dir.subVectors(this.meet, _shoulder);
      rig.aim('upperArmR', _dir, met);
      rig.aim('foreArmR', _dir, met);
      _dir.subVectors(this.aim, _shoulder).y += (lash(down) - 1) * 2;
      rig.aim('upperArmR', _dir, out);
      rig.aim('foreArmR', _dir, out);
      rig.straighten('handR', out);
      rig.aim('handL', _dir.normalize().multiplyScalar(-1).addScaledVector(UP, 0.45), 1, BLADE);
      return;
    }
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

  private hero({ up, down, weight }: Readonly<Stroke>): void {
    const { pose, over, beat } = this;
    heroBeat(up, down, this.cheerAt, beat);
    heroPose(over, beat, 1, LEG, this.grounded);
    blendPose(pose, over, weight, TORSO);
    blendPose(pose, over, weight, BOTH_ARMS);
    blendPose(pose, over, weight, LEGS);
    if (this.grounded) pose.drop += (over.drop * (1 - beat.cheer) - pose.drop) * weight;
    this.hop += (beat.hop - this.hop) * weight;
    this.step = weight * beat.step;
    this.squash = weight * beat.squash;
  }

  /** Loaded, flying or stuck: he is the arrow. */
  private straight(): void {
    const { pose, over, arrow, quiver, rig, way } = this;
    const { time } = this.input;
    const flap = 0.9 * quiver * Math.sin(time * 34);
    legs(over, 0.03 + flap, -0.04 - 0.8 * quiver, 0.03 - flap, -0.04 - 0.8 * quiver);
    torso(over, 0.05, 0, 0);
    setJoint(over, 'head', 0.35);
    blendPose(pose, over, arrow, TORSO);
    blendPose(pose, over, arrow, LEGS);
    pose.drop *= 1 - arrow;
    const tip = Math.asin(MathUtils.clamp(way.y, -1, 1)) - Math.PI / 2;
    rig.tilt.setFromAxisAngle(X, arrow * (tip + 0.16 * quiver * Math.sin(time * 47)));
    rig.spin.setFromAxisAngle(UP, this.roll);
    if (this.pulling <= 0) return;
    const t = 1 - this.pulling / PULL_OUT, up = MathUtils.clamp((t - GIVES) / (1 - GIVES), 0, 1);
    // Two tugs, and it gives.
    this.hop = SPRING * 4 * up * (1 - up) - (t < GIVES ? 0.05 * Math.sin(2 * Math.PI * t / GIVES) : 0);
    this.squash = -0.1 * bump(t, 0, 0.2, 0.36) + 0.12 * bump(t, 0.3, 0.45, 0.7) - 0.1 * bump(t, 0.9, 0.98, 1.02);
  }

  /** Coming loose: less and less of an arrow. A stroke hurries him. */
  private release(dt: number, weight: number): void {
    if (this.pulling <= 0) return;
    if (this.arrow <= 0) this.pulling = 0; // stopped
    this.pulling = Math.max(0, this.pulling - dt * (weight > 0 ? 3 : 1));
    const t = 1 - this.pulling / PULL_OUT;
    this.arrow = this.pulling > 0 ? 1 - MathUtils.smoothstep(t, GIVES, 0.96) : 0;
    this.roll = this.hung * this.arrow;
    this.quiver = this.wobble * (1 - t) ** 2;
  }

  private get carry(): CarryName {
    const { gaitName } = this;
    if (gaitName === 'crouch' || gaitName === 'slide') return 'low';
    if (!this.grounded) return 'air';
    return !this.standing && this.input.speed > SLOW ? 'run' : 'guard';
  }

  /** Both hands over his head on the hilt, and the blade straight on from there. */
  private point(): void {
    const { rig, arrow, way } = this;
    rig.jointPosition('chest', _hand).addScaledVector(way, 1.15 * rig.root.scale.x);
    for (const [upper, fore] of [['upperArmR', 'foreArmR'], ['upperArmL', 'foreArmL']] as const) {
      rig.jointPosition(upper, _shoulder);
      _dir.subVectors(_hand, _shoulder);
      rig.aim(upper, _dir, arrow);
      rig.aim(fore, _dir, arrow);
    }
    rig.aim('handR', way, arrow, BLADE);
  }

  /** Points the sword to the sky for a moment. */
  raise(duration: number): void {
    const { x, y, z } = this.rig.root.position;
    this.start(duration, 0.6, x - 0.6 * Math.sin(this.yaw), y + 5, z - 0.6 * Math.cos(this.yaw), 'raise-free');
  }

  dispose(): void {
    this.wield.dispose();
    this.rig.dispose();
  }
}
