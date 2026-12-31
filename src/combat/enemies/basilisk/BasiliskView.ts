// Draws the Basilisk: body, head, tail blade, the shield round its head and its shadow.
// It reads the sim and changes nothing.
import * as T from 'three';
import { damp } from '../../../core/math';
import { BLADE, HEAD, RINGS } from './anatomy';
import { type Basilisk, DYING } from './Basilisk';
import {
  auraFragment, auraVertex, basiliskFragment, bodyVertex, rigidVertex, SAMPLES, shadowFragment, shadowVertex, SPACING, spineTexture,
} from './basiliskShader';
import { bodyGeometry, shadowGeometry, VENOM } from './bodyMesh';
import { bladeGeometry, headGeometry, HINGE, jawGeometry, tongueGeometry } from './headMesh';

/** The smear behind the blade, in steps back through its swing (rad). */
const SMEAR = 14, STEP = 0.075;
/** How long the shield takes to fly apart (s). */
const SHATTER = 0.9;
const _at = new T.Vector3(), _way = new T.Vector3(), _up = new T.Vector3(), _side = new T.Vector3(), _m = new T.Matrix4();
const Y = new T.Vector3(0, 1, 0);

export class BasiliskView {
  readonly root = new T.Group();
  private readonly spine = spineTexture();
  private readonly shared = {
    night: { value: 0 }, clock: { value: 0 }, hurt: { value: 0 }, fury: { value: 0 }, power: { value: 1 }, end: { value: 0 },
    spine: { value: this.spine }, rings: { value: RINGS.map(() => new T.Vector3(1, 0, 1)) },
  };
  private readonly rigid = new T.ShaderMaterial({
    vertexShader: rigidVertex, fragmentShader: basiliskFragment, vertexColors: true, side: T.DoubleSide,
    // Only the head goes red when it is hit.
    uniforms: this.shared,
  });
  private readonly head = new T.Group();
  private readonly jaw = new T.Mesh(jawGeometry(), this.rigid);
  private readonly tongue = new T.Mesh(tongueGeometry(), this.rigid);
  private readonly blade = new T.Mesh(bladeGeometry(), new T.ShaderMaterial({
    vertexShader: rigidVertex, fragmentShader: basiliskFragment, vertexColors: true, side: T.DoubleSide,
    uniforms: { ...this.shared, hurt: { value: 0 } },
  }));
  private readonly aura = new T.Mesh(new T.IcosahedronGeometry(1, 5), new T.ShaderMaterial({
    vertexShader: auraVertex, fragmentShader: auraFragment, transparent: true, depthWrite: false,
    blending: T.AdditiveBlending, side: T.DoubleSide,
    uniforms: {
      clock: this.shared.clock, power: this.shared.power, struck: { value: new T.Vector3() }, since: { value: 9 }, burst: { value: 0 },
    },
  }));
  private readonly smear = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({
    color: VENOM, vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
  }));
  private readonly flash = { travelled: 0, rear: 0, lash: 0 };

  constructor() {
    const body = new T.Mesh(bodyGeometry(), new T.ShaderMaterial({
      vertexShader: bodyVertex, fragmentShader: basiliskFragment, vertexColors: true,
      uniforms: { ...this.shared, hurt: { value: 0 } },
    }));
    const shadow = new T.Mesh(shadowGeometry(), new T.ShaderMaterial({
      vertexShader: shadowVertex, fragmentShader: shadowFragment, transparent: true, depthWrite: false, side: T.DoubleSide,
      uniforms: this.shared,
    }));
    const points = new Float32Array(SMEAR * 6), shade = new Float32Array(SMEAR * 6), index: number[] = [];
    for (let i = 0; i < SMEAR; i++) {
      shade.fill((1 - i / (SMEAR - 1)) ** 2 * 0.5, i * 6 + 3, i * 6 + 6);
      if (i) index.push(i * 2, i * 2 - 2, i * 2 + 1, i * 2 + 1, i * 2 - 2, i * 2 - 1);
    }
    this.smear.geometry.setAttribute('position', new T.BufferAttribute(points, 3));
    this.smear.geometry.setAttribute('color', new T.BufferAttribute(shade, 3));
    this.smear.geometry.setIndex(index);
    this.jaw.position.set(...HINGE);
    this.tongue.position.set(0, -0.06, 0.3);
    this.head.add(new T.Mesh(headGeometry(), this.rigid), this.jaw, this.tongue);
    this.aura.renderOrder = 3;
    this.root.add(body, shadow, this.head, this.blade, this.aura, this.smear);
    this.root.traverse((o) => { o.frustumCulled = false; });
    this.root.visible = false;
  }

  /** Something bounced off the shield at `(x, y, z)`. */
  block(x: number, y: number, z: number): void {
    const { struck, since } = this.aura.material.uniforms;
    (struck!.value as T.Vector3).set(x, y, z);
    since!.value = 0;
  }

  update(b: Basilisk, alpha: number, dt: number, night: boolean): void {
    this.root.visible = b.alive;
    if (!b.alive) return;
    const { shared, head } = this, { spine } = b, pose = spine.interpolate(alpha);
    const data = this.spine.image.data as Float32Array;
    for (let i = 0; i < SAMPLES; i++) {
      spine.at(i * SPACING, _at, pose);
      data[i * 4] = _at.x;
      data[i * 4 + 1] = _at.y;
      data[i * 4 + 2] = _at.z;
      data[i * 4 + 3] = spine.radius(i * SPACING);
    }
    this.spine.needsUpdate = true;
    const dying = b.phase === 'dead' ? Math.min(1, b.time / DYING) : 0;
    shared.night.value = Number(night);
    shared.clock.value += dt;
    shared.end.value = b.end;
    shared.hurt.value = Math.max(Math.exp(-b.head.sinceHit * 9), dying * (0.6 + 0.4 * Math.sin(b.time * 40)));
    shared.fury.value = damp(shared.fury.value, b.phase === 'warn' || b.phase === 'rush' ? 1 : 0, 6, dt);
    shared.power.value = damp(shared.power.value, b.ringsLeft / RINGS.length, 4, dt);
    b.rings.forEach((ring, i) => {
      shared.rings.value[i]!.set(Number(!ring.defeated && b.phase !== 'dead'), Math.exp(-ring.sinceHit * 11), 1 - ring.percent / ring.health);
    });

    // The head.
    spine.heading(0, _way, pose);
    _side.crossVectors(Y, _way).normalize();
    _up.crossVectors(_way, _side);
    head.quaternion.setFromRotationMatrix(_m.makeBasis(_side, _up, _way));
    if (b.phase === 'stunned') head.rotateZ(0.12 * Math.sin(b.time * 5) * Math.exp(-b.time * 0.4));
    if (b.phase === 'warn') head.rotateX(0.14 + 0.02 * Math.sin(b.time * 46));
    spine.at(0, head.position, pose);
    head.scale.setScalar(HEAD * spine.girth);
    head.visible = b.phase !== 'dead' || b.time < DYING - 0.05;
    this.jaw.rotation.x = 0.86 * b.gape;
    // The upper jaw lifts too, so the fangs swing forward.
    head.rotateX(-0.6 * b.gape * (b.phase === 'warn' ? 0.7 : 1));
    const flick = Math.max(0, Math.sin(shared.clock.value * 1.7)) ** 6;
    this.tongue.scale.z = 0.25 + Math.max(0.65 * b.gape, flick);
    this.tongue.rotation.x = 0.1 + 0.55 * b.gape + 0.14 * Math.sin(shared.clock.value * 23) * Math.max(flick, b.gape);

    // Its shield.
    const { since, burst } = this.aura.material.uniforms;
    since!.value += dt;
    burst!.value = b.exposed && b.phase === 'stunned' ? Math.min(1, b.time / SHATTER) : 0;
    this.aura.visible = !b.exposed || (b.phase === 'stunned' && b.time < SHATTER);
    this.aura.position.copy(head.position).addScaledVector(_way, HEAD * spine.girth * 0.12);
    this.aura.quaternion.copy(head.quaternion);
    this.aura.scale.set(1.5, 1.35, 2.35).multiplyScalar(HEAD * spine.girth);
    this.swing(b);
  }

  private swing(b: Basilisk): void {
    const { blade, flash } = this, { spine } = b;
    this.blade.visible = this.smear.visible = b.phase !== 'dead';
    if (!blade.visible) return;
    Object.assign(flash, spine.shown);
    const lean = b.blade.pose(blade.position, _way, flash);
    blade.quaternion.setFromAxisAngle(Y, Math.atan2(_way.x, _way.z));
    blade.rotateZ(lean);
    blade.scale.setScalar(BLADE * spine.girth);
    const points = this.smear.geometry.attributes.position as T.BufferAttribute;
    for (let i = 0; i < SMEAR; i++) {
      b.blade.pose(_at, _way, flash);
      const long = BLADE * spine.girth;
      points.setXYZ(i * 2, _at.x + _way.x * long * 0.4, _at.y, _at.z + _way.z * long * 0.4);
      points.setXYZ(i * 2 + 1, _at.x + _way.x * long * 0.98, _at.y, _at.z + _way.z * long * 0.98);
      flash.lash -= STEP;
    }
    points.needsUpdate = true;
  }
}
