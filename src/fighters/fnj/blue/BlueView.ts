// Blue J in flight (§14): his own blue rig laid flat, head first, with a long tapering body behind it
// that bends in a lazy S, spikes down his spine, and bat wings. Render only.
import {
  ConeGeometry, DoubleSide, Group, InstancedMesh, MathUtils, Matrix4, Mesh, MeshStandardMaterial, Quaternion,
  SkinnedMesh, Vector3,
} from 'three';
import { addJoint, clearPose, createPose, setJoint, type JointName } from '../../../presentation/pose';
import { noise } from '../../../vfx/EnergyParticles';
import { SIZE } from '../duo/formation';
import { BLUE_ARM, makeBlueJ } from '../view/look';
import { Tendril } from '../view/Tendril';
import type { Limb } from './limbs';
import { grin, wing } from './parts';
import { Wild } from './wild';

const COBALT = 0x114bc9;
const X = new Vector3(1, 0, 0);
const UP = new Vector3(0, 1, 0);
/** Behind his chest (m), and at its thickest. */
const LENGTH = 3.3 * SIZE;
const GIRTH = 0.37 * SIZE;
const SPIKES = 10;
/** The rig turns about this height (model size). */
const PIVOT = 0.9;
/** How quickly his body and then his tail come round (1/s). */
const TURN = 11;
const TAIL_TURN = 4.5;
/** The wriggle: how far he strays from his true path (m), and each dart (m, s). */
const STRAY = 0.22;
const DART = 0.55;
const DART_EVERY = 0.85;
const DART_TIME = 0.26;
/** Every so often he corkscrews: how often he might, and how long it takes (s). */
const SPIN_EVERY = 1.7;
const SPIN_TIME = 0.55;
const LUNGES = ['bite', 'headbutt'] as const;
const _at = new Vector3();
const _to = new Vector3();
const _along = new Vector3();
const _scale = new Vector3();
const _turn = new Quaternion();
const _matrix = new Matrix4();

const girth = (t: number): number =>
  (0.86 + 0.14 * MathUtils.smoothstep(t, 0, 0.18)) * Math.pow(Math.max(0, 1 - t), 0.75);

export class BlueView {
  readonly root = new Group();
  readonly rig = makeBlueJ();
  readonly body = new Tendril(COBALT, 14);
  private readonly spikes = new InstancedMesh(new ConeGeometry(0.075, 0.3, 4), new MeshStandardMaterial({ color: 0xbfe6ff, roughness: 0.4 }), SPIKES);
  private readonly wings: readonly Mesh[];
  private readonly back = new Group();
  private readonly pose = createPose();
  private readonly smile = grin();
  private time = 0;
  /** His middle as drawn, which way he goes, and which way his tail still does. */
  readonly middle = new Vector3();
  readonly dir = new Vector3(0, 0, -1);
  private readonly tail = new Vector3(0, 0, -1);
  private readonly right = new Vector3();
  private readonly top = new Vector3();
  private bank = 0;
  readonly wild = new Wild();
  /** Shooting home: a straight, spinning dart. */
  dart = 0;

  constructor() {
    const membrane = new MeshStandardMaterial({ color: 0x0b2a78, roughness: 0.45, side: DoubleSide });
    this.wings = [new Mesh(wing(1), membrane), new Mesh(wing(-1), membrane)];
    for (const mesh of this.wings) mesh.castShadow = true;
    this.back.add(...this.wings);
    this.spikes.frustumCulled = false;
    this.spikes.castShadow = true;
    this.body.mesh.visible = true;
    this.rig.root.name = 'Blue J';
    this.rig.root.traverse((o) => { if (o instanceof SkinnedMesh) (o.material as MeshStandardMaterial).roughness = 0.28; });
    this.body.mesh.material.roughness = 0.28;
    this.smile.position.set(0, -0.035, -0.262);
    this.smile.scale.setScalar(0.86);
    this.rig.mount('head', this.smile);
    this.root.add(this.rig.root, this.body.mesh, this.spikes, this.back);
  }

  /** Starts afresh, facing `yaw`. */
  begin(yaw: number): void {
    this.dir.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    this.tail.copy(this.dir);
    this.bank = this.dart = 0;
    this.wild.stop();
  }

  /** `at`: his middle in the sim. */
  update(dt: number, at: Readonly<Vector3>, velocity: Readonly<Vector3>, yaw: number): void {
    const { dir, tail, right, top } = this;
    this.time += dt;
    this.step = dt;
    this.wild.advance(dt);
    const { time } = this;
    const speed = velocity.length();
    const going = MathUtils.smoothstep(speed, 1.5, 9);
    _to.set(-Math.sin(yaw), 0.1, -Math.cos(yaw)).normalize();
    if (speed > 0.01) _to.lerp(_at.copy(velocity).divideScalar(speed), going).normalize();
    const before = Math.atan2(-dir.x, -dir.z);
    dir.lerp(_to, 1 - Math.exp(-TURN * dt)).normalize();
    tail.lerp(dir, 1 - Math.exp(-TAIL_TURN * (1 + 2 * this.dart) * dt)).normalize();
    if (dir.lengthSq() < 0.5) dir.copy(_to);
    if (tail.lengthSq() < 0.5) tail.copy(dir);
    const turned = Math.atan2(-dir.x, -dir.z) - before;
    const rate = dt > 0 ? MathUtils.clamp(Math.atan2(Math.sin(turned), Math.cos(turned)) / dt, -5, 5) : 0;
    this.bank += (0.24 * rate + 0.25 * Math.sin(time * 3.7) - this.bank) * (1 - Math.exp(-8 * dt));
    this.dartTo(at, going);
    // His own right and up, banked.
    right.crossVectors(dir, UP);
    if (right.lengthSq() < 1e-4) right.set(Math.cos(yaw), 0, -Math.sin(yaw));
    right.normalize();
    const roll = this.bank + this.corkscrew(going);
    right.applyAxisAngle(dir, -roll);
    top.crossVectors(right, dir);
    this.limbs(dt, yaw, roll, going);
    this.tube(going);
    this.flap(velocity.y, going);
  }

  /** Off his true path and back: a wriggle, and sudden darts. The sim knows nothing of it. */
  private dartTo(at: Readonly<Vector3>, going: number): void {
    const { time, middle } = this;
    const calm = 1 - this.dart;
    const n = Math.floor(time / DART_EVERY), t = (time - n * DART_EVERY) / DART_TIME;
    const out = t < 1 ? DART * Math.sin(Math.PI * t) ** 2 * going * calm : 0;
    const angle = 2 * Math.PI * noise(n * 7 + 3);
    middle.copy(at);
    middle.addScaledVector(this.right, STRAY * calm * Math.sin(time * 6.1) + out * Math.cos(angle));
    middle.y += STRAY * calm * Math.sin(time * 7.9 + 1) + out * Math.sin(angle);
    // He throws his whole self into a bite or a butt.
    const { wild } = this;
    for (const limb of LUNGES) {
      const w = wild.weight(limb);
      if (w > 0) middle.lerp(_to.copy(wild.aim(limb)), 0.45 * w);
    }
  }

  private corkscrew(going: number): number {
    const { time, wild } = this;
    const whirl = wild.share('spin');
    if (whirl < 1) return 2 * Math.PI * MathUtils.smoothstep(whirl, 0, 0.9);
    if (this.dart > 0) return this.dart * time * 16;
    const n = Math.floor(time / SPIN_EVERY), t = (time - n * SPIN_EVERY) / SPIN_TIME;
    if (t >= 1 || going < 0.5 || noise(n * 5 + 1) < 0.45) return 0;
    return (noise(n * 11) < 0.5 ? -2 : 2) * Math.PI * MathUtils.smoothstep(t, 0, 1);
  }

  private limbs(dt: number, yaw: number, roll: number, going: number): void {
    const { rig, pose, dir, right, top, time, middle, wild } = this;
    const pitch = Math.asin(MathUtils.clamp(dir.y, -1, 1));
    const face = going > 0.05 || this.dart ? Math.atan2(-dir.x, -dir.z) : yaw;
    clearPose(pose);
    // Flat out, with his face still looking where he goes.
    setJoint(pose, 'neck', 0.45, 0.12 * Math.sin(time * 5));
    addJoint(pose, 'chest', 0.12 * Math.sin(time * 8));
    const bite = wild.weight('bite'), butt = wild.weight('headbutt');
    setJoint(pose, 'head', 0.95 + 0.55 * bite - 1.1 * butt, 0.15 * Math.sin(time * 4.3), 0.16 * Math.sin(time * 6.7) + 0.5 * bite);
    this.smile.scale.set(0.86 * (1 + 0.3 * bite), 0.86 * (1 + 1.1 * bite), 0.86 * (1 + 0.5 * bite));
    rig.root.rotation.y = face;
    const { x: size } = rig.root.scale;
    rig.root.position.copy(middle).y -= PIVOT * size;
    rig.tilt.setFromAxisAngle(X, pitch - Math.PI / 2);
    rig.spin.setFromAxisAngle(UP, -roll);
    rig.apply(pose, 1 - Math.exp(-30 * dt), 1);
    for (const s of [1, -1] as const) {
      const side = s > 0 ? 'R' : 'L';
      const wave = Math.sin(time * 9 + s), slow = Math.sin(time * 4.1 + 2 * s);
      // One arm reaches ahead, the other trails; home bound, both do.
      const reach = this.dart > 0 ? 1 : s > 0 ? 0.8 + 0.2 * slow : -0.45 + 0.35 * slow;
      _to.copy(dir).multiplyScalar(reach).addScaledVector(right, s * (0.6 - 0.35 * Math.max(0, reach))).addScaledVector(top, -0.35 + 0.2 * wave);
      rig.aim(`upperArm${side}`, _to, 1);
      _to.addScaledVector(dir, 0.5 * reach).addScaledVector(top, 0.3 * wave);
      rig.aim(`foreArm${side}`, _to, 1);
      this.reach(`upperArm${side}`, `foreArm${side}`, `hand${side}`, BLUE_ARM.upper, BLUE_ARM.fore, s > 0 ? 'fistR' : 'fistL', 2.6);
      // Thin legs dangle after him.
      _to.copy(this.tail).multiplyScalar(-0.8).addScaledVector(top, -0.75 + 0.25 * wave).addScaledVector(right, s * 0.4);
      rig.aim(`thigh${side}`, _to, 1);
      _to.addScaledVector(this.tail, -0.8).addScaledVector(top, 0.35 * slow);
      rig.aim(`shin${side}`, _to, 1);
    }
    this.reach('thighR', 'shinR', 'footR', 0.44, 0.4, 'foot', 2.8);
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
      width = 1 + 0.8 * w;
    }
    const grown = 1 + (size - 1) * w;
    rig.swell(lower, width, stretch);
    rig.swell(end, grown / width, grown / stretch);
  }

  private tube(going: number): void {
    const { body: { curve }, rig, dir, tail, right, top, time, dart, spikes } = this;
    const bend = (1 - 0.8 * dart) * (0.75 + 0.25 * going);
    const long = LENGTH * (1 + 0.35 * dart);
    const chest = rig.jointPosition('chest', _at);
    curve.v0.copy(chest).addScaledVector(dir, 0.18 * SIZE);
    curve.v1.copy(chest).addScaledVector(dir, -0.36 * long)
      .addScaledVector(right, 0.75 * bend * Math.sin(time * 5.2)).addScaledVector(top, 0.35 * bend * Math.cos(time * 4.4));
    curve.v2.copy(chest).addScaledVector(tail, -0.72 * long)
      .addScaledVector(right, -1.05 * bend * Math.sin(time * 5.2 - 0.9)).addScaledVector(top, -0.45 * bend * Math.cos(time * 4.4 - 0.8));
    curve.v3.copy(chest).addScaledVector(tail, -long)
      .addScaledVector(right, 0.9 * bend * Math.sin(time * 5.2 - 1.8)).addScaledVector(top, 0.6 * bend * Math.cos(time * 4.4 - 1.6));
    // The tail comes round like a whip; in the whirl it sweeps the whole ring.
    const { wild } = this;
    const lash = Math.max(wild.weight('tail'), wild.weight('spin'));
    if (lash > 0) {
      const aim = wild.weight('tail') > 0 ? wild.aim('tail') : wild.aim('spin');
      _to.subVectors(aim, chest);
      curve.v3.lerp(_along.copy(aim).addScaledVector(_to, 0.12), lash);
      curve.v2.lerp(_along.copy(chest).addScaledVector(_to, 0.6).addScaledVector(top, 0.9), lash);
      curve.v1.lerp(_along.copy(chest).addScaledVector(dir, -0.5).addScaledVector(top, 0.9), lash);
    }
    this.body.fatten(GIRTH, girth);
    for (let i = 0; i < SPIKES; i++) {
      const t = 0.08 + 0.78 * i / (SPIKES - 1);
      curve.getPoint(t, _at);
      curve.getPoint(Math.min(1, t + 0.02), _along).sub(_at).normalize();
      // Out of his back, square to the bend, leaning toward the tail.
      _to.copy(top).addScaledVector(_along, -top.dot(_along)).normalize();
      _at.addScaledVector(_to, GIRTH * girth(t) * 0.95);
      _to.addScaledVector(_along, 0.7).normalize();
      const size = SIZE * (1.15 - 0.7 * t);
      spikes.setMatrixAt(i, _matrix.compose(_at, _turn.setFromUnitVectors(UP, _to), _scale.setScalar(size)));
    }
    spikes.instanceMatrix.needsUpdate = true;
  }

  private flap(climb: number, going: number): void {
    const { back, wings, right, top, dir, rig, dart } = this;
    rig.jointPosition('chest', back.position).addScaledVector(top, 0.24 * SIZE).addScaledVector(dir, -0.1);
    back.quaternion.setFromRotationMatrix(_matrix.makeBasis(right, top, _to.copy(dir).negate()));
    const beat = MathUtils.lerp(15, 11, going) + MathUtils.clamp(climb, 0, 12) * 0.5;
    this.beat += beat * this.step;
    // A slap brings both right down and round to the front.
    const slap = this.wild.weight('wing');
    const swing = (0.75 * Math.sin(this.beat) + 0.15) * (1 - dart) * (1 - slap) - 0.9 * slap;
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, mesh = wings[i]!;
      // Folded back along him for the dart home.
      mesh.rotation.set(0, -s * (0.15 + dart - 1.1 * slap), s * swing, 'YXZ');
      mesh.scale.set(SIZE * (1 - 0.35 * dart), 1, SIZE);
      mesh.position.x = s * 0.16;
    }
  }
  private beat = 0;
  private step = 1 / 60;

  dispose(): void {
    this.root.removeFromParent();
    for (const mesh of this.wings) mesh.geometry.dispose();
    (this.wings[0]!.material as MeshStandardMaterial).dispose();
    this.spikes.geometry.dispose();
    (this.spikes.material as MeshStandardMaterial).dispose();
    this.spikes.dispose();
    this.smile.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      o.geometry.dispose();
      (o.material as MeshStandardMaterial).dispose();
    });
    this.body.dispose();
    this.rig.dispose();
  }
}
