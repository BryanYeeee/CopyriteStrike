// Draws the pack: the nearest fully posed, one instanced mesh per body part, the rest as a baked
// crowd, plus blob shadows and the souls. Render only.
import {
  CircleGeometry, Color, DynamicDrawUsage, Frustum, Group, InstancedMesh, Matrix4, MeshBasicMaterial,
  OctahedronGeometry, Quaternion, ShaderMaterial, Sphere, Vector3, type PerspectiveCamera,
} from 'three';
import { lerp } from '../../../core/math';
import { frameFor, paceFor, strides } from './crowdPoses';
import { CrowdView } from './CrowdView';
import type { Gnasher } from './Gnasher';
import { gnasherParts, type GnasherPart } from './gnasherMesh';
import { GNASHER_BODIES } from './GnasherPack';
import { GnasherRig, placeBody } from './GnasherRig';
import { gnasherFragment, gnasherLight } from './gnasherShader';
import type { Souls } from './Souls';

/** At most this many are fully posed, the nearest first, none farther than `NEAR` (m). */
export const RIGS = 60;
const NEAR = 34;
/** Distances are ranked in half-metre bands. */
const BANDS = NEAR * 2;
/** One of size 1 closer to the camera than this would fill the screen (m). */
const CAMERA_CLEAR = 2.2;
/** Shadows fade out by here (m). */
const SHADOWS = 60;
const FLASH = 0.09;
const LIMB_PARTS = new Set<GnasherPart>(['thigh', 'shin', 'foot', 'upper', 'forearm', 'hand']);

const vertexShader = `
  ${gnasherLight}
  void main() {
    mat4 world = modelMatrix * instanceMatrix;
    vec4 p = world * vec4(position,1.);
    light(p.xyz, normalize(mat3(world) * normal), color, instanceColor);
    gl_Position = projectionMatrix * viewMatrix * p;
  }
`;
const shadowVertex = `
  varying vec2 at;
  varying float strength;
  void main() {
    at = position.xz;
    strength = instanceColor.x;
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position,1.);
  }
`;
const shadowFragment = `
  varying vec2 at;
  varying float strength;
  void main() {
    float d = length(at);
    gl_FragColor = vec4(.02,.01,.015,strength*(1.-smoothstep(.15,1.,d)));
  }
`;

const _at = new Vector3(), _to = new Vector3(), _scale = new Vector3();
const _m = new Matrix4(), _q = new Quaternion();
const _fx = new Color();
const UP = new Vector3(0, 1, 0);

export class GnasherView {
  readonly root = new Group();
  /** The far ones; for tests. */
  readonly crowd = new CrowdView(GNASHER_BODIES);
  private readonly parts = new Map<GnasherPart, InstancedMesh>();
  private readonly material = new ShaderMaterial({
    vertexShader, fragmentShader: gnasherFragment, vertexColors: true, uniforms: { night: { value: 0 } },
  });
  private readonly shadows: InstancedMesh;
  private readonly souls: InstancedMesh;

  private readonly spare: GnasherRig[] = Array.from({ length: RIGS }, () => new GnasherRig());
  private readonly rigs: (GnasherRig | null)[] = Array.from({ length: GNASHER_BODIES }, () => null);
  /** Bodies holding a rig, and the frame each last used it. */
  private readonly posed: number[] = [];
  private readonly seen = new Int32Array(GNASHER_BODIES).fill(-2);
  /** Everyone in view this frame, and how far off. */
  private readonly visible: Gnasher[] = [];
  private readonly distances = new Float32Array(GNASHER_BODIES);
  private readonly bands = new Uint16Array(BANDS);
  /** Each body's place in its stride, so it keeps step when it changes hands. */
  private readonly stride = new Float32Array(GNASHER_BODIES);
  private readonly pace = new Uint8Array(GNASHER_BODIES);
  private readonly lastX = new Float32Array(GNASHER_BODIES);
  private readonly lastZ = new Float32Array(GNASHER_BODIES);

  private frame = 0;
  private clock = 0;
  private readonly clip = new Matrix4();
  private readonly frustum = new Frustum();
  private readonly sphere = new Sphere(new Vector3(), 1.7);

  constructor() {
    const geometry = gnasherParts();
    for (const name of Object.keys(geometry) as GnasherPart[]) {
      const each = LIMB_PARTS.has(name) ? 2 : name === 'tongue' ? 3 : 1;
      const mesh = new InstancedMesh(geometry[name], this.material, RIGS * each);
      this.prepare(mesh);
      this.parts.set(name, mesh);
    }
    this.prepare(this.crowd.mesh);
    this.shadows = new InstancedMesh(
      new CircleGeometry(1, 9).rotateX(-Math.PI / 2),
      new ShaderMaterial({ vertexShader: shadowVertex, fragmentShader: shadowFragment, transparent: true, depthWrite: false }),
      GNASHER_BODIES,
    );
    this.prepare(this.shadows);
    this.souls = new InstancedMesh(
      new OctahedronGeometry(0.16), new MeshBasicMaterial({ color: 0x6dffd2, toneMapped: false }), 200,
    );
    this.prepare(this.souls);
  }

  private prepare(mesh: InstancedMesh): void {
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.setColorAt(0, _fx.setRGB(1, 1, 1));
    mesh.instanceColor!.setUsage(DynamicDrawUsage);
    mesh.count = 0;
    mesh.visible = false;
    this.root.add(mesh);
  }

  update(
    members: readonly Gnasher[], souls: Souls, camera: PerspectiveCamera, alpha: number, frameDt: number, night: boolean,
  ): void {
    this.frame++;
    this.clock += frameDt;
    this.material.uniforms.night.value = this.crowd.material.uniforms.night.value = Number(night);
    for (const mesh of this.root.children as InstancedMesh[]) mesh.count = 0;
    if (members.length || souls.live) {
      camera.updateMatrixWorld();
      this.frustum.setFromProjectionMatrix(this.clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    }
    const reach = this.survey(members, camera, alpha);
    for (let i = 0; i < this.visible.length; i++) this.draw(this.visible[i], this.distances[i], reach, alpha, frameDt);
    this.reclaim();
    if (souls.live) this.drawSouls(souls, alpha);
    this.crowd.upload();
    for (const mesh of this.root.children as InstancedMesh[]) {
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) continue;
      for (const attr of [mesh.instanceMatrix, mesh.instanceColor!]) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, mesh.count * attr.itemSize);
        attr.needsUpdate = true;
      }
    }
  }

  /** Finds everyone in view. Returns how far off (m) the rigs stretch to. */
  private survey(members: readonly Gnasher[], camera: PerspectiveCamera, alpha: number): number {
    const { visible, bands } = this;
    visible.length = 0;
    bands.fill(0);
    for (const g of members) {
      this.sphere.center.lerpVectors(g.previous, g.position, alpha).y += 0.7 * g.size;
      this.sphere.radius = 1.7 * g.size;
      if (!this.frustum.intersectsSphere(this.sphere)) continue;
      const distance = this.sphere.center.distanceTo(camera.position);
      if (distance < CAMERA_CLEAR * g.size) continue;
      this.distances[visible.length] = distance;
      visible.push(g);
      if (distance < NEAR) bands[Math.floor(distance * 2)]++;
    }
    let count = 0;
    for (let i = 0; i < BANDS; i++) if ((count += bands[i]) > RIGS) return i / 2;
    return NEAR;
  }

  private draw(g: Gnasher, distance: number, reach: number, alpha: number, frameDt: number): void {
    const { body } = g;
    _at.lerpVectors(g.previous, g.position, alpha);
    const yaw = lerp(g.previousYaw, g.facingYaw, alpha), spin = lerp(g.previousSpin, g.spin, alpha);
    const flash = g.hitstop > 0 || g.sinceHit < 0.03 ? 1 : Math.max(0, 1 - g.sinceHit / FLASH);
    const blood = g.phase === 'crouch' ? Math.min(1, g.clock / 0.12) : g.phase === 'leap' ? 0.8 : g.phase === 'cling' ? 0.12 : 0;
    const spent = g.phase === 'dead' ? Math.max(0, 1 - Math.max(0, g.remaining) / 0.3) * 0.9 : 0;
    _fx.setRGB(flash, blood, spent);

    const rig = distance < reach ? this.rigFor(body) : null;
    if (rig) {
      const fresh = this.seen[body] !== this.frame - 1;
      this.seen[body] = this.frame;
      rig.pose(g, _at, yaw, spin, this.clock, frameDt, fresh, this.stride[body]);
      this.stride[body] = rig.gait.phase % 1;
      this.putRig(rig);
    } else this.drawFar(g, yaw, spin);
    this.lastX[body] = _at.x;
    this.lastZ[body] = _at.z;
    if (g.phase !== 'cling' && g.phase !== 'emerge' && distance < SHADOWS) this.putShadow(g, distance);
  }

  private drawFar(g: Gnasher, yaw: number, spin: number): void {
    const { body } = g;
    const pace = this.pace[body] = paceFor(Math.hypot(g.velocity.x, g.velocity.z) / g.size, this.pace[body]);
    const mx = _at.x - this.lastX[body], mz = _at.z - this.lastZ[body];
    const moved = Math.hypot(mx, mz);
    // Backing off runs the stride backward. A big jump means it was out of view.
    if (moved < 3) {
      const ahead = -mx * Math.sin(yaw) - mz * Math.cos(yaw) < -0.5 * moved ? -1 : 1;
      this.stride[body] = (this.stride[body] + ahead * strides(moved, pace, g.size) + 1) % 1;
    }
    this.crowd.add(placeBody(g, _at, yaw, spin, _m), frameFor(g, pace, this.stride[body], this.clock), _fx);
  }

  private rigFor(body: number): GnasherRig | null {
    const held = this.rigs[body];
    if (held) return held;
    const rig = this.spare.pop();
    if (!rig) return null; // the last ones out of range still hold theirs until the frame ends
    this.posed.push(body);
    this.seen[body] = -2;
    return (this.rigs[body] = rig);
  }

  private reclaim(): void {
    for (let i = this.posed.length - 1; i >= 0; i--) {
      const body = this.posed[i];
      if (this.seen[body] === this.frame) continue;
      this.spare.push(this.rigs[body]!);
      this.rigs[body] = null;
      this.posed[i] = this.posed[this.posed.length - 1];
      this.posed.pop();
    }
  }

  private putRig(rig: GnasherRig): void {
    this.put('pelvis', rig.pelvis);
    this.put('chest', rig.chest);
    this.put('head', rig.head);
    this.put('jaw', rig.jaw);
    for (const joint of rig.tongue) this.put('tongue', joint);
    for (let i = 0; i < 4; i++) {
      const { upper, lower, end } = rig.limbs[i];
      this.put(i < 2 ? 'thigh' : 'upper', upper);
      this.put(i < 2 ? 'shin' : 'forearm', lower);
      this.put(i < 2 ? 'foot' : 'hand', end);
    }
  }

  private put(name: GnasherPart, matrix: Matrix4): void {
    const mesh = this.parts.get(name)!;
    mesh.setColorAt(mesh.count, _fx);
    mesh.setMatrixAt(mesh.count++, matrix);
  }

  private putShadow(g: Gnasher, distance: number): void {
    const high = _at.y;
    _q.setFromAxisAngle(UP, g.facingYaw);
    _scale.set(0.62 + high * 0.1, 1, 0.95 + high * 0.1).multiplyScalar(g.size);
    _to.set(_at.x, 0.025, _at.z);
    const strength = (0.72 / (1 + high * 0.35)) * Math.min(1, (SHADOWS - distance) / 12);
    this.shadows.setColorAt(this.shadows.count, _fx.setRGB(strength, 0, 0));
    this.shadows.setMatrixAt(this.shadows.count++, _m.compose(_to, _q, _scale));
  }

  private drawSouls(souls: Souls, alpha: number): void {
    _fx.setRGB(1, 1, 1);
    for (let i = 0; i < souls.age.length; i++) {
      const age = souls.age[i];
      if (age < 0) continue;
      _at.lerpVectors(souls.previous[i], souls.positions[i], alpha);
      _q.setFromAxisAngle(UP, this.clock * 7 + i);
      const size = Math.min(1, age * 8) * (1 + 0.2 * Math.sin(this.clock * 14 + i));
      this.souls.setColorAt(this.souls.count, _fx);
      this.souls.setMatrixAt(this.souls.count++, _m.compose(_at, _q, _scale.set(size, size * 1.6, size)));
    }
  }
}
