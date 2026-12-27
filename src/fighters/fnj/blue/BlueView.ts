// Blue J in flight (§14): upright, slouched and leaning into it, small wings beating. Every blow is a part
// of him swelling up huge. He is drawn exactly where he is: only a blow moves him off it. Render only.
import { Group, MathUtils, Quaternion, Vector3, type Object3D } from 'three';
import { clearPose, createPose, setJoint, type JointName } from '../../../presentation/pose';
import { SIZE } from '../duo/formation';
import { Sleeve } from '../view/Sleeve';
import { Tendril } from '../view/Tendril';
import { free } from './bake';
import { ARM, COBALT, LEG, LINE, makeBlueJ } from './body';
import type { Limb } from './limbs';
import { grin, Wing } from './parts';
import { Swipes } from './Swipes';
import { Wild } from './wild';

const X = new Vector3(1, 0, 0);
const UP = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
/** The rig turns about this height (model size). */
const PIVOT = 0.9;
/** How quickly he comes round (1/s), and how far he leans into full speed (rad). */
const TURN = 11;
const LEAN = 1.3;
/** Never drawn steeper than about this (tan), so he can't flip over at the top of a climb. */
const LEVEL = 0.6;
/** The slow sway of his limbs, and his wings (rad/s). */
const SWIM = 2.6;
const BEAT = 9;
/** How far a blow turns him toward it, and twists him into it (rad). */
const THROW = 0.55;
const ROLL = 0.75;
/** How many times their size his fists, foot and head swell to, and all of him in the whirl. */
const FIST = 12;
const FOOT = 8;
const HEAD = 2.5;
const WHOLE = 0.4;
/** Rolls a second, on the way home. */
const DRILL = 2.4;
/** Which way each limb twists him. */
const ROLLS: Partial<Record<Limb, number>> = { fistR: 1, fistL: -1, wing: 0.4, foot: -0.7, tail: 0.8 };
/** Half the width of his limbs, and of what they end in. */
const THIN = 0.05;
const WRIST = 0.052;
const RUBBER = { color: COBALT, roughness: 0.55, emissive: 0.12, edge: 0.014, line: LINE };
const LUNGES = ['bite', 'headbutt'] as const;
const _to = new Vector3();
const _way = new Vector3();
const _along = new Vector3();
const _aim = new Vector3();
const _turn = new Quaternion();

/** His tail: a stub, or a club. */
const stub = (t: number): number => (1 - 0.6 * t) * Math.sqrt(1 - t ** 4);
const club = (t: number): number => (0.22 + 0.78 * MathUtils.smoothstep(t, 0.2, 0.8)) * Math.sqrt(1 - t ** 6);

export class BlueView {
  readonly root = new Group();
  private readonly made = makeBlueJ();
  readonly rig = this.made.rig;
  readonly wild = new Wild();
  readonly swipes = new Swipes();
  private readonly tail = new Tendril(COBALT, 6);
  private readonly wings = [new Wing(1), new Wing(-1)] as const;
  private readonly sleeves = {
    foreArmL: new Sleeve(ARM.fore, RUBBER), foreArmR: new Sleeve(ARM.fore, RUBBER), shinR: new Sleeve(LEG.fore, RUBBER),
  };
  private readonly pose = createPose();
  private readonly smile = grin();
  private readonly restScale = this.rig.root.scale.x;
  /** The joint his face hangs on. */
  get head(): Object3D { return this.smile.parent!; }
  /** How big he is. */
  private size = 1;
  /** And right now, in the whirl. */
  private full = 1;
  private time = 0;
  private beat = 0;
  /** His middle as drawn, and which way he goes. */
  readonly middle = new Vector3();
  readonly dir = new Vector3(0, 0, -1);
  private readonly right = new Vector3();
  private readonly top = new Vector3();
  /** 0..1: how fast he goes. */
  private going = 0;
  private bank = 0;
  private drill = 0;
  /** Shooting home: a straight, spinning dart. */
  dart = 0;

  constructor() {
    this.rig.root.name = 'Blue J';
    this.smile.position.set(0, -0.2, -0.38);
    this.rig.mount('head', this.smile);
    for (const joint of ['foreArmL', 'foreArmR', 'shinR'] as const) this.rig.mount(joint, this.sleeves[joint].mesh);
    for (const { root } of this.wings) this.rig.mount('chest', root);
    this.tail.mesh.material.flatShading = true;
    this.tail.mesh.visible = true;
    this.root.add(this.rig.root, this.tail.mesh, this.swipes.root);
  }

  /** Starts afresh, facing `yaw`, `size` times as big as he stands. */
  begin(yaw: number, size: number): void {
    this.size = this.full = size;
    this.dir.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    this.going = this.bank = this.dart = this.drill = 0;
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
    const { dir, right, top, middle, wild } = this;
    this.time += dt;
    wild.advance(dt);
    this.swipes.update(dt);
    const speed = velocity.length();
    const going = MathUtils.smoothstep(speed, 1.5, 9);
    _way.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    _to.copy(_way);
    if (speed > 0.01) _to.lerp(_along.copy(velocity).divideScalar(speed), going);
    this.going += (going - this.going) * (1 - Math.exp(-7 * dt));
    _to.addScaledVector(_way, LEVEL * _to.y ** 2 * (1 - this.dart)).normalize();
    const before = Math.atan2(-dir.x, -dir.z);
    dir.lerp(_to, 1 - Math.exp(-TURN * dt));
    if (dir.lengthSq() < 0.05) dir.copy(_to);
    dir.normalize();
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
    this.full = this.size * (1 + WHOLE * wild.weight('spin'));
    this.rig.root.scale.setScalar(this.restScale * this.full);
    let twist = this.drill;
    const whirl = wild.share('spin');
    if (whirl < 1) twist += 2 * Math.PI * MathUtils.smoothstep(whirl, 0, 0.9);
    // Every blow turns all of him.
    _along.copy(dir);
    const { strongest } = wild;
    if (strongest && strongest !== 'spin') {
      const w = wild.weight(strongest);
      _to.subVectors(wild.aim(strongest), at).setY(0);
      if (_to.lengthSq() > 0.01) _along.addScaledVector(_to.normalize(), THROW * w).normalize();
      twist += ROLL * w * (ROLLS[strongest] ?? 0);
    }
    right.crossVectors(_along, UP);
    if (right.lengthSq() < 1e-4) right.set(Math.cos(yaw), 0, -Math.sin(yaw));
    right.normalize();
    top.crossVectors(right, _along);
    this.facing.copy(_along);
    this.limbs(dt, twist);
    this.lash();
    this.flap(dt, velocity.y);
  }

  /** Which way his body points, blow and all. */
  private readonly facing = new Vector3();

  private limbs(dt: number, twist: number): void {
    const { rig, pose, facing, right, top, time, middle, wild, going, dart } = this;
    clearPose(pose);
    // He leans into it with his face still looking where he goes; home bound he lies flat.
    const bite = wild.weight('bite'), butt = wild.weight('headbutt');
    const lean = MathUtils.lerp(LEAN * going - 0.4 * facing.y, Math.PI / 2, dart);
    setJoint(pose, 'head', 0.85 * lean + 0.45 * bite - 0.8 * butt, 0, 0.25 * bite);
    // All teeth, but only to bite.
    this.smile.visible = bite > 0.05;
    this.smile.scale.set(1.05, 0.4 + 1.9 * bite, 1.2);
    const big = 1 + (HEAD - 1) * Math.max(bite, butt);
    rig.swell('head', big, big);
    rig.root.rotation.y = Math.atan2(-facing.x, -facing.z);
    rig.root.position.copy(middle).y -= PIVOT * rig.root.scale.x;
    rig.tilt.setFromAxisAngle(Z, this.bank).multiply(_turn.setFromAxisAngle(X, -lean));
    rig.spin.setFromAxisAngle(UP, twist);
    rig.apply(pose, 1 - Math.exp(-30 * dt), 1);
    const whirl = wild.weight('spin');
    for (const s of [1, -1] as const) {
      const side = s > 0 ? 'R' : 'L';
      const slow = Math.sin(time * SWIM + 1.4 * s);
      // Hovering, both arms hang; going, one reaches ahead and the other trails; home bound, both reach.
      const reach = dart > 0 ? 1 : going * (s > 0 ? 1 : -0.85), hang = 1 - Math.abs(reach);
      _to.copy(facing).multiplyScalar(reach + 0.12 * hang).addScaledVector(right, s * (0.2 + 0.25 * hang)).addScaledVector(top, -0.1 - 0.9 * hang + 0.06 * slow);
      rig.aim(`upperArm${side}`, _to, 1);
      _to.addScaledVector(facing, 0.45 * hang).addScaledVector(right, -s * 0.2).addScaledVector(top, 0.1 * slow);
      rig.aim(`foreArm${side}`, _to, 1);
      const fist = s > 0 ? 'fistR' : 'fistL';
      // In the whirl both fists go out as far as they will.
      if (whirl > 0) _aim.copy(middle).addScaledVector(_way.copy(right).applyAxisAngle(UP, twist), s * 2.4 * this.full);
      else _aim.copy(wild.aim(fist));
      this.grow(`upperArm${side}`, `foreArm${side}`, `hand${side}`, ARM.upper, ARM.fore, Math.max(whirl, wild.weight(fist)), whirl > 0 ? 0.6 * FIST : FIST);
      // Hovering, his knees are up a little; going, his legs trail.
      _to.copy(facing).multiplyScalar(MathUtils.lerp(0.55, -1, going) + 0.06 * slow).addScaledVector(right, s * 0.22).addScaledVector(top, MathUtils.lerp(-0.8, -0.3, going));
      rig.aim(`thigh${side}`, _to, 1);
      _to.addScaledVector(facing, MathUtils.lerp(-0.85, -0.7, going)).addScaledVector(top, 0.2 * going - 0.1);
      rig.aim(`shin${side}`, _to, 1);
    }
    _aim.copy(wild.aim('foot'));
    this.grow('thighR', 'shinR', 'footR', LEG.upper, LEG.fore, wild.weight('foot'), FOOT);
  }

  /** Stretches a limb by `w` to `_aim`, widening all the way into an end `size` times as big. */
  private grow(upper: JointName, lower: keyof BlueView['sleeves'], end: JointName, long: number, short: number, w: number, size: number): void {
    const { rig } = this;
    let stretch = 1;
    if (w > 0) {
      rig.jointPosition(upper, _along);
      _to.subVectors(_aim, _along);
      const far = _to.length() / rig.root.scale.x;
      rig.aim(upper, _to, w);
      rig.aim(lower, _to, w);
      rig.straighten(end, w);
      stretch = 1 + w * Math.max(0, (far - long) / short - 1);
    }
    const grown = 1 + (size - 1) * w, sleeve = this.sleeves[lower];
    rig.swell(lower, 1, stretch);
    rig.swell(end, grown, grown / stretch);
    sleeve.mesh.visible = w > 0;
    if (w > 0) sleeve.shape(THIN * (1 + w), WRIST * grown);
  }

  /** A stub of a tail, until it comes round like a club. */
  private lash(): void {
    const { tail, rig, facing, top, wild, full: size } = this, { curve } = tail;
    const whip = wild.weight('tail');
    const seat = rig.jointPosition('hips', _way).addScaledVector(facing, -0.25 * size).addScaledVector(top, 0.22 * size);
    curve.v0.copy(seat);
    curve.v1.copy(seat).addScaledVector(facing, -0.14 * size);
    curve.v2.copy(seat).addScaledVector(facing, -0.24 * size).addScaledVector(top, 0.02 * size);
    curve.v3.copy(seat).addScaledVector(facing, -0.36 * size).addScaledVector(top, 0.08 * size);
    if (whip > 0) {
      const aim = wild.aim('tail');
      _to.subVectors(aim, seat);
      curve.v3.lerp(_along.copy(aim).addScaledVector(_to, 0.15), whip);
      curve.v2.lerp(_along.copy(seat).addScaledVector(_to, 0.65).addScaledVector(top, 0.9 * size), whip);
      curve.v1.lerp(_along.copy(seat).addScaledVector(facing, -0.7 * size).addScaledVector(top, 0.8 * size), whip);
    }
    tail.fatten(size * SIZE * (0.09 + 0.66 * whip), whip > 0.02 ? club : stub);
  }

  private flap(dt: number, climb: number): void {
    this.beat += (BEAT + 0.3 * MathUtils.clamp(climb, 0, 12)) * dt;
    // A slap brings both round to the front, huge.
    const { wild } = this, slap = wild.weight('wing');
    const swing = (0.55 + 0.38 * Math.sin(this.beat)) * (1 - slap) + 0.7 * this.dart - 1.4 * slap;
    // They stay clear of his head: low on his back, wide of him in a slap, and on the back of it when it swells.
    const swollen = Math.max(wild.weight('bite'), wild.weight('headbutt'));
    const lift = 0.16 * Math.sin(this.beat - 0.9) * (1 - slap);
    this.wings.forEach(({ root }, i) => {
      const s = i ? -1 : 1, grown = 1.25 * (1 + 2.4 * slap);
      root.position.set(s * (0.3 + (0.35 + 1.6 * swollen) * slap), 0.02 - 0.5 * slap, 0.4 + 1.05 * swollen);
      root.rotation.set(0, -s * swing, s * lift, 'YXZ');
      root.scale.set(s * grown, grown, grown);
    });
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const wing of this.wings) wing.dispose();
    free(this.smile);
    for (const sleeve of Object.values(this.sleeves)) sleeve.dispose();
    this.tail.dispose();
    this.swipes.dispose();
    this.made.free();
  }
}
