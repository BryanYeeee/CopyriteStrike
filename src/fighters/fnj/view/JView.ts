// J's body: rubber. He squashes to wind up, stretches into the hit, and his fist swells on the way.
import { MathUtils, Vector3 } from 'three';
import { angleDelta } from '../../../core/math';
import { blendPose, setJoint } from '../../../presentation/pose';
import { legs } from '../../../presentation/poses';
import { Actor, type Stroke } from './Actor';
import { follow, LEGS, stance, torso, TORSO, type LegLengths } from './body';
import { createHeroBeat, heroBeat, heroPose, lash } from './heroPose';
import { jMoveFor, type JMove } from './jMoves';
import { GOLD_ARM, GOLD_LEG, makeJ, RUBBER } from './look';
import { Sleeve } from './Sleeve';

const LEG: LegLengths = [0.28, 0.25];
const UP = new Vector3(0, 1, 0);
const X = new Vector3(1, 0, 0);
const _shoulder = new Vector3();
const _dir = new Vector3();
const _over = new Vector3();
const HAMMER = jMoveFor('hammer');
const RIGHT = { upper: 'upperArmR', fore: 'foreArmR', hand: 'handR' } as const;
const LEFT = { upper: 'upperArmL', fore: 'foreArmL', hand: 'handL' } as const;
const ARMS = ['upperArmL', 'foreArmL', 'upperArmR', 'foreArmR'] as const;

export class JView extends Actor {
  /** What his hand is holding on to, if anything: the ball. */
  held: Readonly<Vector3> | null = null;
  /** Which way the bat in both his hands points. */
  bat: Readonly<Vector3> | null = null;
  /** A giant with someone in the grip of his rear, 0..1; slinging them, -1 wound up to 1 let go. */
  cannon = 0;
  fling = 0;
  /** Which way he looks meanwhile (yaw). */
  look = 0;
  /** How big he is now. */
  set grown(size: number) { this.growth = size; }
  /** Diving after F, 0..1, and which way. */
  dive = 0;
  readonly way = new Vector3(0, 0, -1);
  protected override readonly legs = LEG;
  private move: JMove = jMoveFor(undefined);
  private readonly beat = createHeroBeat();
  /** As F's. */
  cheerAt = 0.5;
  readonly meet = new Vector3();

  private readonly sleeves = {
    foreArmR: new Sleeve(GOLD_ARM.fore, { color: RUBBER }),
    foreArmL: new Sleeve(GOLD_ARM.fore, { color: RUBBER }),
    shinR: new Sleeve(GOLD_LEG.shin, { color: RUBBER }),
  } as const;

  constructor() {
    super(makeJ(), 0xffcb39);
    this.rig.root.name = 'J';
    for (const joint of ['foreArmR', 'foreArmL', 'shinR'] as const) {
      const { mesh } = this.sleeves[joint];
      this.rig.mount(joint, mesh);
      this.flashes(mesh.material);
    }
  }

  protected choose(cue: string | undefined): void {
    this.move = jMoveFor(cue);
    if (!cue?.startsWith('jab')) this.mirrored = !!this.move.left; // the rest are one-handed
  }

  protected shape({ q, weight, up, down }: Readonly<Stroke>): void {
    const { pose, over, move, input, beat: b } = this;
    this.airy = !!move.hero && weight > 0;
    if (this.rolling) return;
    if (this.cannon > 0 || this.dive > 0) {
      this.launch();
      return;
    }
    if (this.standing) {
      // Bouncing on the spot like a rubber ball.
      const beat = Math.sin(input.time * 6.4), sway = Math.sin(input.time * 3.2);
      const bend = 0.3 + 0.12 * beat;
      stance(pose, LEG, bend, -2 * bend, bend, -2 * bend, 0.16);
      torso(pose, -0.06, 0.12 * sway, 0.07 * sway);
      setJoint(pose, 'upperArmL', 0.5 + 0.16 * beat, 0, -0.42);
      setJoint(pose, 'foreArmL', 1.15);
      setJoint(pose, 'upperArmR', 0.5 - 0.16 * beat, 0, 0.42);
      setJoint(pose, 'foreArmR', 1.15);
      this.squash = -0.035 * beat;
    }
    if (this.held && weight < 1) {
      // Leaning out against the whirl.
      _dir.subVectors(this.held, this.rig.root.position).setY(0).normalize().applyAxisAngle(UP, -this.rig.root.rotation.y);
      setJoint(pose, 'spine', -0.24 * _dir.z, 0.35 * _dir.x, 0.24 * _dir.x);
    }
    if (weight <= 0) return;
    if (move.hero) {
      heroBeat(up, down, this.cheerAt, b);
      heroPose(over, b, -1, LEG, this.grounded);
      blendPose(pose, over, weight, TORSO);
      blendPose(pose, over, weight, ARMS);
      blendPose(pose, over, weight, LEGS);
      if (this.grounded) pose.drop += (over.drop * (1 - b.cheer) - pose.drop) * weight;
      this.hop += (b.hop - this.hop) * weight;
      this.step = weight * b.step;
      this.squash += (b.squash - this.squash) * weight;
      return;
    }
    const s = this.mirrored ? -1 : 1;
    const twist = s * follow(move.twist, q), lunge = follow(move.lunge, q), kick = follow(move.kick, q);
    torso(over, follow(move.bend, q), twist, -0.1 * s * lunge);
    const [arm, other] = this.mirrored ? [LEFT, RIGHT] : [RIGHT, LEFT];
    const cocked = Actor.coil(q);
    setJoint(over, arm.upper, -0.9 * cocked, 0, s * 0.6);
    setJoint(over, arm.fore, 1.9 * cocked);
    setJoint(over, other.upper, 1.1 * cocked - 0.9 * lunge, 0, -s * (0.5 + 0.5 * lunge));
    setJoint(over, other.fore, 0.5 + 0.8 * cocked);
    const front = 0.2 + 0.75 * lunge + 1.5 * kick, frontKnee = -0.4 - 0.4 * lunge - 0.9 * kick;
    const back = 0.2 - 0.85 * lunge, backKnee = -0.4 + 0.15 * lunge;
    if (!this.grounded) legs(over, 0.9, -1.4, 0.3, -1.1);
    else if (s > 0) stance(over, LEG, front, frontKnee, back, backKnee, 0.18);
    else stance(over, LEG, back, backKnee, front, frontKnee, 0.18);
    blendPose(pose, over, weight, TORSO);
    blendPose(pose, over, weight, ARMS);
    if (this.standing || !this.grounded) blendPose(pose, over, weight, LEGS);
    if (this.standing) pose.drop += (over.drop - pose.drop) * weight;
    const spin = follow(move.spin, q);
    if (spin) this.rig.tilt.setFromAxisAngle(UP, 2 * Math.PI * spin);
    this.hop += (follow(move.hop, q) - this.hop) * weight;
    this.step = weight * follow(move.step, q);
    this.squash += (follow(move.squash, q) - this.squash) * weight;
  }

  /** Stretch the forearm to the target, and swell the fist on its own so a point-blank hit reads too. */
  protected finish({ up, down, weight }: Readonly<Stroke>): void {
    const { rig, move } = this;
    this.rest(RIGHT);
    this.rest(LEFT);
    if (this.cannon > 0) {
      this.akimbo();
      return;
    }
    if (this.dive > 0) {
      for (const side of [RIGHT, LEFT]) {
        rig.aim(side.upper, this.way, 0.9 * this.dive);
        rig.aim(side.fore, this.way, 0.9 * this.dive);
      }
    }
    if (move.hero && weight > 0) {
      this.hero(down, weight);
      return;
    }
    const [arm, other] = this.mirrored ? [LEFT, RIGHT] : [RIGHT, LEFT];
    const { fist: resting, punch } = GOLD_ARM;
    const holding = !!this.held && (weight <= 0 || !!move.holds);
    const striking = weight > 0 && !move.holds && !move.leg && !move.shades;
    const reach = !striking ? 0 : weight * (move.overhead ? MathUtils.smoothstep(up, 0, 0.3) : MathUtils.smoothstep(up, 0.28, 1)) *
      (1 - MathUtils.smoothstep(down, 0.2, 0.94));
    const size = MathUtils.lerp(resting, punch * move.heft, striking ? weight * (1 - MathUtils.smoothstep(down, 0.3, 1)) : 0);
    this.arm(arm, reach, size, move.overhead || move.round ? up : 1);
    this.kick(move.leg ? weight * MathUtils.smoothstep(up, 0.45, 1) * (1 - MathUtils.smoothstep(down, 0.2, 0.9)) : 0);
    if (move.shades && weight > 0) this.shade(weight);
    if (striking && move.overhead) this.arm(other, reach, size * 0.8, up);
    if (this.bat) {
      // Both hands on it, out in front of whichever way it goes.
      for (const side of [RIGHT, LEFT]) {
        rig.jointPosition(side.upper, _shoulder);
        rig.jointPosition('chest', _dir).addScaledVector(this.bat, 1.1 * rig.root.scale.x).sub(_shoulder);
        rig.aim(side.upper, _dir, 1);
        rig.aim(side.fore, _dir, 1);
        rig.straighten(side.hand, 1);
      }
      return;
    }
    if (!holding) return;
    rig.jointPosition(RIGHT.upper, _shoulder);
    _dir.subVectors(this.held!, _shoulder);
    rig.aim(RIGHT.upper, _dir, 1);
    rig.aim(RIGHT.fore, _dir, 1);
    rig.straighten(RIGHT.hand, 1);
  }

  /** Standing tall and still, side-on, his eyes on the target; then flat out after F. */
  private launch(): void {
    const { pose, over, cannon, dive, fling } = this;
    this.keen = true;
    if (cannon > 0) {
      // His hips lead and his shoulders follow.
      torso(over, 0.12 * Math.max(0, -fling) - 0.3 * Math.max(0, fling), 0.35 * fling, 0);
      const turn = MathUtils.clamp(angleDelta(this.yaw, this.look), -1.25, 1.25);
      setJoint(over, 'neck', 0, 0.4 * turn);
      setJoint(over, 'head', 0, 0.6 * turn);
      blendPose(pose, over, cannon, TORSO);
      this.squash *= 1 - cannon;
      if (this.standing || fling) {
        const dip = 0.12 + 0.35 * Math.max(0, -fling);
        stance(over, LEG, dip, -2 * dip, dip, -2 * dip, 0.24);
        blendPose(pose, over, cannon, LEGS);
        pose.drop += (over.drop - pose.drop) * cannon;
      }
      return;
    }
    const kick = 0.5 * Math.sin(this.input.time * 26);
    legs(over, -0.25 + kick, -0.35, -0.25 - kick, -0.35);
    torso(over, 0.1, 0, 0);
    setJoint(over, 'head', 1.1);
    blendPose(pose, over, dive, TORSO);
    blendPose(pose, over, dive, LEGS);
    this.rig.tilt.setFromAxisAngle(X, dive * (Math.asin(MathUtils.clamp(this.way.y, -1, 1)) - Math.PI / 2));
  }

  /** Hands on his hips, as if there were nothing to it; thrown wide by the swing. */
  private akimbo(): void {
    const { rig, cannon, fling } = this;
    const front = rig.root.rotation.y, loose = Math.abs(fling);
    for (const [arm, s] of [[RIGHT, 1], [LEFT, -1]] as const) {
      const right = s * Math.cos(front), ahead = s * -Math.sin(front);
      _dir.set(right, -1.7 + 1.95 * loose, ahead);
      rig.aim(arm.upper, _dir, cannon);
      // Back in to the hip.
      _dir.set(right * (2 * loose - 1), -1.3 + 1.95 * loose, ahead * (2 * loose - 1));
      rig.aim(arm.fore, _dir, cannon);
    }
  }

  /** Fist to fist with F, then as far as F's grass arm goes. */
  private hero(down: number, weight: number): void {
    const { move, beat: b } = this;
    const { fist: resting, punch } = GOLD_ARM;
    const long = b.out > 0 ? lash(down) : 1;
    this.arm(LEFT, weight * Math.max(b.out, b.bump), MathUtils.lerp(resting * (1 + 0.5 * b.bump), punch * move.heft, weight * b.out), 1, b.out > 0 ? this.aim : this.meet, long, 1 + 1.6 * weight * b.out);
    this.kick(0);
  }

  /** His arm as it hangs. */
  private rest({ fore, hand }: typeof RIGHT | typeof LEFT): void {
    this.rig.swell(fore, 1, 1);
    this.rig.swell(hand, 1, 1);
    this.sleeves[fore].shape(GOLD_ARM.thin, GOLD_ARM.wrist);
  }

  /** `fall`: how far an overhead blow has come down; `thick`: his arm's width at the elbow. */
  private arm(arm: typeof RIGHT | typeof LEFT, reach: number, size: number, fall: number, to: Readonly<Vector3> = this.aim, long = 1, thick = 1): void {
    const { rig } = this;
    const { upper, fore, fist: resting, thin, wrist } = GOLD_ARM;
    const fist = size / resting;
    let stretch = 1;
    if (reach > 0) {
      rig.jointPosition(arm.upper, _shoulder);
      _dir.subVectors(to, _shoulder).multiplyScalar(long);
      const length = _dir.length() / rig.root.scale.x;
      if (fall < 1) {
        // Down over his head from behind, or round from the side.
        _over.copy(_dir).setY(0).normalize();
        if (this.move.round) _over.applyAxisAngle(UP, this.mirrored ? 1.9 : -1.9);
        else _over.multiplyScalar(-0.35).add(UP);
        _dir.normalize().lerp(_over, 1 - MathUtils.smoothstep(fall, 0.45, 1) ** 2);
      }
      rig.aim(arm.upper, _dir, reach);
      rig.aim(arm.fore, _dir, reach);
      rig.straighten(arm.hand, reach);
      stretch += reach * MathUtils.clamp((length - upper - 0.12 * size) / fore - 1, 0, 25);
    }
    rig.swell(arm.fore, 1, stretch);
    rig.swell(arm.hand, fist, fist / stretch);
    // A hammer is a block on a handle; anything else is all one arm, swelling out into the fist.
    if (this.move === HAMMER) this.sleeves[arm.fore].shape(thin, MathUtils.lerp(wrist, 2.6 * thin, reach));
    else this.sleeves[arm.fore].shape(thin * thick, wrist * fist);
  }

  /** His near hand goes to `to`, its middle there, `size` times as big. */
  stretch(to: Readonly<Vector3>, reach: number, size: number): void { this.arm(LEFT, reach, size, 1, to); }

  /** A leg as long as it takes. */
  private kick(reach: number): void {
    const { rig } = this;
    if (reach > 0) {
      rig.jointPosition('thighR', _shoulder);
      _dir.subVectors(this.aim, _shoulder);
      const length = _dir.length() / rig.root.scale.x;
      rig.aim('thighR', _dir, reach);
      rig.aim('shinR', _dir, reach);
      const stretch = 1 + reach * Math.max(0, (length - LEG[0]) / LEG[1] - 1);
      const foot = 1 + 2.2 * reach;
      rig.swell('shinR', 1, stretch);
      rig.swell('footR', foot, foot / stretch);
      this.sleeves.shinR.shape(GOLD_LEG.thin, GOLD_LEG.ankle * foot);
    } else {
      rig.swell('shinR', 1, 1);
      rig.swell('footR', 1, 1);
      this.sleeves.shinR.shape(GOLD_LEG.thin, GOLD_LEG.ankle);
    }
  }

  /** A hand over his eyes, to see how far they went. */
  private shade(weight: number): void {
    const { rig } = this;
    rig.jointPosition('upperArmL', _shoulder);
    rig.jointPosition('head', _dir);
    const { scale, rotation } = rig.root;
    _over.set(-Math.sin(rotation.y), 0, -Math.cos(rotation.y));
    _dir.addScaledVector(_over, 0.55 * scale.x).addScaledVector(UP, 0.42 * scale.x).sub(_shoulder);
    rig.aim('upperArmL', _over.multiplyScalar(0.6).addScaledVector(UP, 0.5), weight);
    rig.aim('foreArmL', _dir, weight);
  }

  dispose(): void {
    for (const sleeve of Object.values(this.sleeves)) sleeve.dispose();
    this.rig.dispose();
  }
}
