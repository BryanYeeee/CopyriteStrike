// Blue J in flight (§14): his own blue rig laid flat, head first, with a chain of blocks for a body
// behind it and bat wings. He is drawn exactly where he is: only a blow moves him off it. Render only.
import { Group, MathUtils, Matrix4, MeshStandardMaterial, Quaternion, SkinnedMesh, Vector3 } from 'three';
import { clearPose, createPose, setJoint, type JointName } from '../../../presentation/pose';
import { SIZE } from '../duo/formation';
import { BLUE_ARM, makeBlueJ } from '../view/look';
import type { Limb } from './limbs';
import { clear, grin, Wing } from './parts';
import { Spine } from './Spine';
import { Swipes } from './Swipes';
import { Wild } from './wild';

const X = new Vector3(1, 0, 0);
const UP = new Vector3(0, 1, 0);
/** Behind his chest (m, before he grows). */
const LENGTH = 3.4 * SIZE;
/** The rig turns about this height (model size). */
const PIVOT = 0.9;
/** How quickly his body and then his tail come round (1/s). */
const TURN = 11;
const TAIL_TURN = 4.5;
/** Never drawn steeper than about this (tan), so he can't flip over at the top of a climb. */
const LEVEL = 0.6;
/** The slow swim through his body, and his wings (rad/s). */
const SWIM = 2.6;
const BEAT = 6.5;
/** How far a blow turns and rolls his whole body (rad). */
const THROW = 0.55;
const ROLL = 0.75;
/** Rolls a second, on the way home. */
const DRILL = 2.4;
/** Which way each limb rolls him. */
const ROLLS: Partial<Record<Limb, number>> = { fistR: 1, fistL: -1, wing: 0.4, foot: -0.7, tail: 0.8 };
const LUNGES = ['bite', 'headbutt'] as const;
const _to = new Vector3();
const _way = new Vector3();
const _along = new Vector3();
const _matrix = new Matrix4();
const _turn = new Quaternion();

export class BlueView {
  readonly root = new Group();
  readonly rig = makeBlueJ();
  readonly wild = new Wild();
  readonly swipes = new Swipes();
  private readonly spine = new Spine();
  private readonly wings = [new Wing(1), new Wing(-1)] as const;
  private readonly back = new Group();
  private readonly pose = createPose();
  private readonly smile = grin();
  private readonly restScale = this.rig.root.scale.x;
  /** How big he is. */
  private size = 1;
  private time = 0;
  private beat = 0;
  /** His middle as drawn, which way he goes, and which way his tail still does. */
  readonly middle = new Vector3();
  readonly dir = new Vector3(0, 0, -1);
  private readonly tail = new Vector3(0, 0, -1);
  private readonly right = new Vector3();
  private readonly top = new Vector3();
  private bank = 0;
  private drill = 0;
  /** Shooting home: a straight, spinning dart. */
  dart = 0;

  constructor() {
    for (const { inner } of this.wings) this.back.add(inner);
    this.rig.root.name = 'Blue J';
    this.rig.root.traverse((o) => { if (o instanceof SkinnedMesh) (o.material as MeshStandardMaterial).roughness = 0.62; });
    this.smile.position.set(0, -0.035, -0.262);
    this.rig.mount('head', this.smile);
    this.root.add(this.rig.root, this.spine.root, this.back, this.swipes.root);
  }

  /** Starts afresh, facing `yaw`, `size` times as big as he stands. */
  begin(yaw: number, size: number): void {
    this.size = size;
    this.rig.root.scale.setScalar(this.restScale * size);
    this.dir.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    this.tail.copy(this.dir);
    this.bank = this.dart = this.drill = 0;
    this.wild.stop();
    this.swipes.stop();
  }

  strike(limb: string | undefined, duration: number, x: number, y: number, z: number): void {
    const cut = this.wild.start(limb, duration, x, y, z);
    if (!cut) return;
    _to.set(x, y, z);
    this.swipes.cut(cut, this.middle, _to, Math.max(2.6 * this.size, this.middle.distanceTo(_to) * 1.35));
  }

  /** `at`: his middle in the sim. */
  update(dt: number, at: Readonly<Vector3>, velocity: Readonly<Vector3>, yaw: number): void {
    const { dir, tail, right, top, middle, wild } = this;
    this.time += dt;
    wild.advance(dt);
    this.swipes.update(dt);
    const speed = velocity.length();
    const going = MathUtils.smoothstep(speed, 1.5, 9);
    _way.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    _to.copy(_way);
    if (speed > 0.01) _to.lerp(_along.copy(velocity).divideScalar(speed), going);
    _to.addScaledVector(_way, LEVEL * _to.y ** 2 * (1 - this.dart)).normalize();
    const before = Math.atan2(-dir.x, -dir.z);
    dir.lerp(_to, 1 - Math.exp(-TURN * dt));
    if (dir.lengthSq() < 0.05) dir.copy(_to);
    dir.normalize();
    tail.lerp(dir, 1 - Math.exp(-TAIL_TURN * (1 + 2 * this.dart) * dt));
    if (tail.lengthSq() < 0.05) tail.copy(dir);
    tail.normalize();
    const turned = Math.atan2(-dir.x, -dir.z) - before;
    const rate = dt > 0 ? MathUtils.clamp(Math.atan2(Math.sin(turned), Math.cos(turned)) / dt, -4, 4) : 0;
    this.bank += (0.2 * rate - this.bank) * (1 - Math.exp(-6 * dt));
    this.drill = this.dart > 0 ? this.drill + 2 * Math.PI * DRILL * dt : 0;

    middle.copy(at);
    // He throws his whole self into a bite or a butt.
    for (const limb of LUNGES) {
      const w = wild.weight(limb);
      if (w > 0) middle.lerp(_to.copy(wild.aim(limb)), 0.4 * w);
    }
    let roll = this.bank + this.drill;
    const whirl = wild.share('spin');
    if (whirl < 1) roll += 2 * Math.PI * MathUtils.smoothstep(whirl, 0, 0.9);
    // Every blow turns all of him.
    _along.copy(dir);
    const { strongest } = wild;
    if (strongest && strongest !== 'spin') {
      const w = wild.weight(strongest);
      _to.subVectors(wild.aim(strongest), at).setY(0);
      if (_to.lengthSq() > 0.01) _along.addScaledVector(_to.normalize(), THROW * w).normalize();
      roll += ROLL * w * (ROLLS[strongest] ?? 0);
    }
    // His own right and up, banked.
    right.crossVectors(_along, UP);
    if (right.lengthSq() < 1e-4) right.set(Math.cos(yaw), 0, -Math.sin(yaw));
    right.normalize().applyAxisAngle(_along, -roll);
    top.crossVectors(right, _along);
    this.facing.copy(_along);
    this.limbs(dt, roll);
    this.trail();
    this.flap(dt, velocity.y);
  }

  /** Which way his body points, blow and all. */
  private readonly facing = new Vector3();

  private limbs(dt: number, roll: number): void {
    const { rig, pose, facing, right, top, time, middle, wild } = this;
    clearPose(pose);
    // Flat out, with his face still looking where he goes.
    const bite = wild.weight('bite'), butt = wild.weight('headbutt');
    setJoint(pose, 'neck', 0.45);
    setJoint(pose, 'head', 0.95 + 0.55 * bite - 1.1 * butt, 0, 0.3 * bite);
    this.smile.scale.set(0.86 * (1 + 0.35 * bite), 0.86 * (1 + 1.6 * bite), 0.86 * (1 + 0.6 * bite));
    rig.swell('head', 1 + 0.55 * Math.max(bite, butt), 1 + 0.55 * Math.max(bite, butt));
    rig.root.rotation.y = Math.atan2(-facing.x, -facing.z);
    rig.root.position.copy(middle).y -= PIVOT * rig.root.scale.x;
    rig.tilt.setFromAxisAngle(X, Math.asin(MathUtils.clamp(facing.y, -1, 1)) - Math.PI / 2);
    rig.spin.setFromAxisAngle(UP, -roll);
    rig.apply(pose, 1 - Math.exp(-30 * dt), 1);
    for (const s of [1, -1] as const) {
      const side = s > 0 ? 'R' : 'L';
      const slow = Math.sin(time * SWIM + 1.4 * s);
      // One arm reaches ahead, the other trails; home bound, both do.
      const reach = this.dart > 0 ? 1 : s > 0 ? 0.9 : -0.5;
      _to.copy(facing).multiplyScalar(reach).addScaledVector(right, s * (0.6 - 0.35 * Math.max(0, reach))).addScaledVector(top, -0.35 + 0.08 * slow);
      rig.aim(`upperArm${side}`, _to, 1);
      _to.addScaledVector(facing, 0.5 * reach).addScaledVector(top, 0.1 * slow);
      rig.aim(`foreArm${side}`, _to, 1);
      this.reach(`upperArm${side}`, `foreArm${side}`, `hand${side}`, BLUE_ARM.upper, BLUE_ARM.fore, s > 0 ? 'fistR' : 'fistL', 4.6);
      // Thin legs trail after him.
      _to.copy(this.tail).multiplyScalar(-0.8).addScaledVector(top, -0.7 + 0.08 * slow).addScaledVector(right, s * 0.45);
      rig.aim(`thigh${side}`, _to, 1);
      _to.addScaledVector(this.tail, -0.8).addScaledVector(top, 0.1 * slow);
      rig.aim(`shin${side}`, _to, 1);
    }
    this.reach('thighR', 'shinR', 'footR', 0.44, 0.4, 'foot', 4.2);
  }

  /** Stretches a limb all the way to its target, its end swollen. */
  private reach(upper: JointName, lower: JointName, end: JointName, long: number, short: number, limb: Limb, size: number): void {
    const { rig, wild } = this;
    const w = wild.weight(limb);
    let stretch = 1, width = 1;
    if (w > 0) {
      rig.jointPosition(upper, _along);
      _to.subVectors(wild.aim(limb), _along);
      const far = _to.length() / rig.root.scale.x;
      rig.aim(upper, _to, w);
      rig.aim(lower, _to, w);
      rig.straighten(end, w);
      stretch = 1 + w * Math.max(0, (far - long) / short - 1);
      width = 1 + 1.3 * w;
    }
    const grown = 1 + (size - 1) * w;
    rig.swell(lower, width, stretch);
    rig.swell(end, grown / width, grown / stretch);
  }

  private trail(): void {
    const { spine, rig, facing, tail, right, top, time, dart, wild, size } = this;
    const { curve } = spine;
    const long = LENGTH * size * (1 + 0.3 * dart);
    // One slow wave runs down him, bigger toward the tail.
    const wave = 0.2 * long * (1 - 0.85 * dart), phase = time * SWIM;
    const chest = rig.jointPosition('chest', _way);
    curve.v0.copy(chest).addScaledVector(facing, 0.1 * size);
    curve.v1.copy(chest).addScaledVector(facing, -0.36 * long).addScaledVector(right, 0.5 * wave * Math.sin(phase));
    curve.v2.copy(chest).addScaledVector(tail, -0.72 * long).addScaledVector(right, wave * Math.sin(phase - 1.3)).addScaledVector(top, 0.25 * wave * Math.sin(0.7 * phase));
    curve.v3.copy(chest).addScaledVector(tail, -long).addScaledVector(right, 1.1 * wave * Math.sin(phase - 2.6)).addScaledVector(top, 0.4 * wave * Math.sin(0.7 * phase - 1));
    // The tail comes round like a whip; in the whirl it sweeps the whole ring.
    const whip = wild.weight('tail'), lash = Math.max(whip, wild.weight('spin'));
    if (lash > 0) {
      const aim = wild.aim(whip > 0 ? 'tail' : 'spin');
      _to.subVectors(aim, chest);
      curve.v3.lerp(_along.copy(aim).addScaledVector(_to, 0.12), lash);
      curve.v2.lerp(_along.copy(chest).addScaledVector(_to, 0.6).addScaledVector(top, 0.9 * size), lash);
      curve.v1.lerp(_along.copy(chest).addScaledVector(facing, -0.5 * size).addScaledVector(top, 0.9 * size), lash);
    }
    spine.update(top, SIZE * size);
  }

  private flap(dt: number, climb: number): void {
    const { back, wings, right, top, facing, rig, dart, size } = this;
    rig.jointPosition('chest', back.position).addScaledVector(top, 0.24 * SIZE * size).addScaledVector(facing, -0.1 * size);
    back.quaternion.copy(_turn.setFromRotationMatrix(_matrix.makeBasis(right, top, _to.copy(facing).negate())));
    back.scale.setScalar(SIZE * size);
    this.beat += (BEAT + 0.25 * MathUtils.clamp(climb, 0, 12)) * dt;
    // A slap brings both right down and round to the front.
    const slap = this.wild.weight('wing'), calm = (1 - dart) * (1 - slap);
    const inner = (0.12 + 0.42 * Math.sin(this.beat)) * calm - 0.75 * slap;
    // The outer half follows through.
    const outer = (-0.18 + 0.5 * Math.sin(this.beat - 1.1)) * calm - 0.55 * slap;
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, { inner: arm, outer: hand } = wings[i]!;
      // Folded back along him for the dart home.
      arm.rotation.set(0, -s * (0.1 + 0.95 * dart - 0.9 * slap), s * inner, 'YXZ');
      hand.rotation.set(0, -s * (0.35 * dart - 0.35 * slap), s * outer, 'YXZ');
      arm.position.x = s * 0.2;
    }
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const wing of this.wings) wing.dispose();
    clear(this.smile);
    this.spine.dispose();
    this.swipes.dispose();
    this.rig.dispose();
  }
}
