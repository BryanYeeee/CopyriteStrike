// Draws the pack: one instanced mesh per body part, blob shadows and the souls. Render only.
import {
  CircleGeometry, Color, DynamicDrawUsage, Frustum, Group, InstancedMesh, Matrix4, MeshBasicMaterial,
  OctahedronGeometry, Quaternion, ShaderMaterial, Sphere, Vector3, type PerspectiveCamera,
} from 'three';
import { lerp } from '../../../core/math';
import type { Gnasher } from './Gnasher';
import { gnasherParts, type GnasherPart } from './gnasherMesh';
import { GNASHER_BODIES } from './GnasherPack';
import { GnasherRig } from './GnasherRig';
import type { Souls } from './Souls';

/** Past this it draws no tongue or drool (m). */
const DETAIL = 34;
/** One closer to the camera than this would fill the screen (m). */
const CAMERA_CLEAR = 1.7;
const FLASH = 0.09;
const LIMB_PARTS = new Set<GnasherPart>(['thigh', 'shin', 'foot', 'upper', 'forearm', 'hand']);

const vertexShader = `
  uniform float night;
  varying vec3 tint;
  void main() {
    mat4 world = modelMatrix * instanceMatrix;
    vec4 p = world * vec4(position,1.);
    vec3 n = normalize(mat3(world) * normal);
    vec3 v = normalize(cameraPosition - p.xyz);
    vec3 l = normalize(vec3(.522,.788,-.326));
    float sun = max(dot(n,l),0.);
    float spec = pow(max(dot(n,normalize(v+l)),0.),34.);
    float rim = pow(1.-max(dot(n,v),0.),3.);
    vec3 sky = mix(vec3(.3,.23,.2),vec3(.5,.55,.66),n.y*.5+.5);
    tint = color*(sky+1.5*sun)+vec3(1.,.93,.85)*(.4*spec+.13*rim);
    tint *= mix(vec3(1.),vec3(.34,.44,.66),night);
    // x: a white hit flash. y: blood up, about to pounce. z: burnt out, about to burst.
    tint += vec3(1.,.06,.03)*instanceColor.y*(.16+1.1*rim);
    tint = mix(tint,vec3(1.,.12,.08)*(.5+rim),instanceColor.z);
    tint = mix(tint,vec3(2.6),instanceColor.x);
    gl_Position = projectionMatrix * viewMatrix * p;
  }
`;
const fragmentShader = `
  varying vec3 tint;
  void main() {
    gl_FragColor = vec4(tint,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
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
  private readonly parts = new Map<GnasherPart, InstancedMesh>();
  private readonly material = new ShaderMaterial({
    vertexShader, fragmentShader, vertexColors: true, uniforms: { night: { value: 0 } },
  });
  private readonly shadows: InstancedMesh;
  private readonly souls: InstancedMesh;
  private readonly rigs: GnasherRig[] = [];
  /** The frame each rig was last posed on; a gap replants its feet. */
  private readonly seen = new Int32Array(GNASHER_BODIES).fill(-2);
  private frame = 0;
  private clock = 0;
  private readonly clip = new Matrix4();
  private readonly frustum = new Frustum();
  private readonly sphere = new Sphere(new Vector3(), 1.7);

  constructor() {
    const geometry = gnasherParts();
    for (const name of Object.keys(geometry) as GnasherPart[]) {
      const each = LIMB_PARTS.has(name) ? 2 : name === 'tongue' ? 3 : 1;
      const mesh = new InstancedMesh(geometry[name], this.material, GNASHER_BODIES * each);
      this.prepare(mesh);
      this.parts.set(name, mesh);
    }
    this.shadows = new InstancedMesh(
      new CircleGeometry(1, 20).rotateX(-Math.PI / 2),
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
    this.material.uniforms.night.value = Number(night);
    for (const mesh of this.parts.values()) mesh.count = 0;
    this.shadows.count = this.souls.count = 0;
    if (members.length || souls.live) {
      camera.updateMatrixWorld();
      this.frustum.setFromProjectionMatrix(this.clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    }
    for (const g of members) this.draw(g, camera, alpha, frameDt);
    if (souls.live) this.drawSouls(souls, alpha);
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

  private draw(g: Gnasher, camera: PerspectiveCamera, alpha: number, frameDt: number): void {
    _at.lerpVectors(g.previous, g.position, alpha);
    this.sphere.center.copy(_at).y += 0.7;
    if (!this.frustum.intersectsSphere(this.sphere)) return;
    const distance = this.sphere.center.distanceTo(camera.position);
    if (distance < CAMERA_CLEAR) return;
    const rig = (this.rigs[g.body] ??= new GnasherRig());
    const fresh = this.seen[g.body] !== this.frame - 1;
    this.seen[g.body] = this.frame;
    rig.pose(
      g, _at, lerp(g.previousYaw, g.facingYaw, alpha), lerp(g.previousSpin, g.spin, alpha),
      this.clock, frameDt, fresh,
    );

    const flash = g.hitstop > 0 || g.sinceHit < 0.03 ? 1 : Math.max(0, 1 - g.sinceHit / FLASH);
    const blood = g.phase === 'crouch' ? Math.min(1, g.clock / 0.12) : g.phase === 'leap' ? 0.8 : g.phase === 'cling' ? 0.12 : 0;
    const spent = g.phase === 'dead' ? Math.max(0, 1 - Math.max(0, g.remaining) / 0.3) * 0.9 : 0;
    _fx.setRGB(flash, blood, spent);
    this.put('pelvis', rig.pelvis);
    this.put('chest', rig.chest);
    this.put('head', rig.head);
    this.put('jaw', rig.jaw);
    if (distance < DETAIL) {
      for (const joint of rig.tongue) this.put('tongue', joint);
      if (g.phase !== 'dead') this.put('drool', rig.drool);
    }
    for (let i = 0; i < 4; i++) {
      const { upper, lower, end } = rig.limbs[i];
      this.put(i < 2 ? 'thigh' : 'upper', upper);
      this.put(i < 2 ? 'shin' : 'forearm', lower);
      this.put(i < 2 ? 'foot' : 'hand', end);
    }

    if (g.phase === 'cling' || g.phase === 'emerge') return;
    const high = _at.y;
    _q.setFromAxisAngle(UP, g.facingYaw);
    _scale.set(0.62 + high * 0.1, 1, 0.95 + high * 0.1);
    _to.set(_at.x, 0.025, _at.z);
    this.shadows.setColorAt(this.shadows.count, _fx.setRGB(0.72 / (1 + high * 0.35), 0, 0));
    this.shadows.setMatrixAt(this.shadows.count++, _m.compose(_to, _q, _scale));
  }

  private put(name: GnasherPart, matrix: Matrix4): void {
    const mesh = this.parts.get(name)!;
    mesh.setColorAt(mesh.count, _fx);
    mesh.setMatrixAt(mesh.count++, matrix);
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
