import {
  DynamicDrawUsage, Frustum, Group, InstancedBufferAttribute, Matrix4, Mesh,
  ShaderMaterial, Sphere, Vector3, type PerspectiveCamera,
} from 'three';
import { detail, PUNCH, WINDUP } from './ArenaHorde';
import { hordeGroups } from '../tuning';
import { guardMesh } from './guardMesh';
import { guardVertexShader } from './guardShader';
import { StaffPose } from './staff';
import { GiantView } from './GiantView';
import { legionNames, type Legion } from './legion';
import { legionMesh } from './legionMesh';
import { legionVertexShader } from './legionShader';
import type { Mannequin } from './Mannequin';
import { mannequinMesh } from './mannequinMesh';

const vertexShader = `
  attribute vec2 rig;
  attribute vec4 pose;
  attribute vec4 motion;
  varying vec3 tint;
  uniform float night;
  attribute float sizeFactor;
  void bend(inout vec3 p, inout vec3 n, float angle, vec2 pivot) {
    float s = sin(angle), c = cos(angle);
    mat2 spin = mat2(c, s, -s, c);
    p.yz = spin * (p.yz - pivot) + pivot;
    n.yz = spin * n.yz;
  }
  void main() {
    vec3 p = position, n = normal;
    float j = abs(rig.x), side = sign(rig.x);
    float gait = motion.x * side, air = motion.y, punch = max(motion.z, 0.);
    #ifdef DISTANT
      if (j > 0.) p.z += gait * (j > 2. ? -.28 : .35);
    #else
      if (j > 2.) {
        if (j == 4.) bend(p,n,-.77-.32*gait+.69*punch,vec2(1.15,-.026));
        bend(p,n,.49*gait-.11-.43*air-punch*(side>0.?1.51:.45),vec2(1.45,0.));
        p.x += side*.043*(1.51-p.y);
      } else if (j > 0.) {
        float knee = .28*(1.-abs(gait))+.68*max(-gait,0.)+air*.97;
        if (j == 2.) bend(p,n,knee,vec2(.526,0.));
        bend(p,n,-.57*gait-.5*knee-.24*air,vec2(.95,0.));
      }
      if (j == 0. || j > 2.) bend(p,n,.095+.18*punch,vec2(.98,0.));
    #endif
    p.z += punch*.22;
    p.y += abs(motion.x)*.037;
    float s = sin(pose.w), c = cos(pose.w);
    mat2 yaw = mat2(-c,s,-s,-c);
    p.xz = yaw * p.xz;
    n.xz = yaw * n.xz;
    n = normalize(n);
    vec3 albedo = rig.y < .3 ? vec3(.018,.023,.035) : vec3(.78,.83,.9)*rig.y;
    float sun = max(0., dot(n,vec3(-.47,.78,.415)));
    float rim = max(0., dot(n,vec3(.42,.32,-.84)));
    tint = albedo*(vec3(.3,.32,.36) + sun*.85 + rim*.34);
    tint *= mix(vec3(1.,.96,.9),vec3(.32,.42,.62),night);
    tint += vec3(1.,.085,.005)*max(-motion.z,motion.w);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p*sizeFactor+pose.xyz,1.);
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

// Staff silhouettes remain visible long after the grip, mask and sash details disappear.
function guardDetail(d2: number): number {
  return d2 < 10 ** 2 ? 0 : d2 < 18 ** 2 ? 1 : d2 < 38 ** 2 ? 2 : d2 < 72 ** 2 ? 3 : 4;
}

function legionDetail(d2: number): number {
  return d2 < 22 ** 2 ? 0 : d2 < 34 ** 2 ? 1 : d2 < 62 ** 2 ? 2 : 3;
}

function batch(lod: number, capacity: number, kind: 'dummy' | 'guard' | 'hood' | Legion = 'dummy') {
  const guard = kind === 'guard' || kind === 'hood';
  const g = guard ? guardMesh(lod, kind === 'hood') : kind === 'dummy' ? mannequinMesh(lod) : legionMesh(lod, kind);
  const staff = guard ? new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage) : null;
  if (staff) g.setAttribute('staff', staff);
  const pose = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage);
  const motion = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage);
  const sizeFactor = new InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(DynamicDrawUsage);
  g.setAttribute('sizeFactor', sizeFactor);
  g.setAttribute('pose', pose);
  g.setAttribute('motion', motion);
  g.instanceCount = 0;
  const material = new ShaderMaterial({
    vertexShader: guard ? guardVertexShader : kind === 'dummy' ? vertexShader : legionVertexShader,
    fragmentShader, vertexColors: kind !== 'dummy',
    defines: kind === 'Flame Warden' ? { AXE: 1 } : kind === 'Azure Reaver' ? { CLAWS: 1 }
      : kind === 'dummy' && lod >= 3 ? { DISTANT: 1 } : {},
    uniforms: { night: { value: 0 } },
  });
  const mesh = new Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = lod;
  return { mesh, g, material, pose, motion, sizeFactor, staff, attributes: staff ? [pose, motion, sizeFactor, staff] : [pose, motion, sizeFactor] };
}

/** One animated instanced draw per visible detail tier. No Object3D per actor. */
export class HordeView {
  readonly root = new Group();
  private readonly batches: ReturnType<typeof batch>[] = [];
  private readonly legionBatches = new Map<Legion, ReturnType<typeof batch>[]>();
  private giants?: GiantView;
  private readonly guardPose = new StaffPose();
  private readonly clip = new Matrix4();
  private readonly frustum = new Frustum();
  private readonly sphere = new Sphere(new Vector3(), 1.24);
  private readonly sight = new Vector3();
  private readonly delta = new Vector3();

  constructor() {
    // Draw the opaque crowd first so covered arena surfaces can skip shading.
    this.root.renderOrder = -1;
  }

  /** Allocates for a preset, plus `room` more of each hand-spawned size. */
  resize(count: number, room = 0): void {
    this.giants?.dispose();
    this.giants = undefined;
    for (const b of this.batches) {
      b.g.dispose();
      b.material.dispose();
    }
    this.root.clear();
    this.legionBatches.clear();
    this.batches.length = 0;
    if (!count && !room) return;
    for (let lod = 0; lod < 5; lod++) {
      const b = batch(lod, Math.max(1, count));
      this.batches.push(b);
      this.root.add(b.mesh);
    }
    const groups = hordeGroups(count);
    const capacity = (scale: number, share = 1) =>
      Math.ceil((groups.find(g => g.scale === scale)?.count ?? 0) * share) + room;
    const guards = capacity(2, 0.5); // the preset splits evenly between the two hoods
    if (guards) {
      for (const kind of ['guard', 'hood'] as const) {
        for (let lod = 0; lod < 5; lod++) {
          const b = batch(lod, guards, kind);
          this.batches.push(b);
          this.root.add(b.mesh);
        }
      }
    }
    const giants = capacity(10);
    if (giants) {
      this.giants = new GiantView(giants);
      this.root.add(this.giants.root);
    }
    const legion = capacity(5);
    if (legion) {
      for (const kind of legionNames) {
        const tiers = Array.from({ length: 4 }, (_, lod) => batch(lod, legion, kind));
        this.legionBatches.set(kind, tiers);
        this.batches.push(...tiers);
        for (const b of tiers) this.root.add(b.mesh);
      }
    }
  }

  update(members: readonly Mannequin[], camera: PerspectiveCamera, player: Vector3, alpha: number, night: boolean): void {
    this.root.visible = members.length > 0;
    if (!members.length) return;
    camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this.clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.sight.subVectors(player, camera.position).y += 1;
    const length = this.sight.length();
    this.sight.normalize();
    const horizontalSq = Math.max(0.001, this.sight.x ** 2 + this.sight.z ** 2);
    for (const b of this.batches) b.g.instanceCount = 0;
    this.giants?.begin(night);
    for (const m of members) {
      if (m.defeated) continue;
      const pos = this.sphere.center.lerpVectors(m.previous, m.position, alpha);
      pos.y += m.height / 2;
      this.sphere.radius = (m.guard ? 1.85 : m.legion ? 1.95 : m.phase === 'sweep' ? 1.5 : 1.24) * m.scale;
      if (!this.frustum.intersectsSphere(this.sphere)) continue;
      const delta = this.delta.subVectors(pos, camera.position);
      const d2 = delta.lengthSq(), along = delta.dot(this.sight);
      if (along < length && d2 - along * along < 0.85) continue;
      // The centre can clear the sight line while a tall body's legs still hide the fighter.
      if (m.scale > 1) {
        const depth = (delta.x * this.sight.x + delta.z * this.sight.z) / horizontalSq;
        const lateralSq = (delta.x * this.sight.z - delta.z * this.sight.x) ** 2 / horizontalSq;
        if (depth < length && depth > -m.radius && lateralSq < (m.radius + 0.58) ** 2
          && camera.position.y + depth * this.sight.y < pos.y + m.height / 2 + 0.35) continue;
      }
      if (m.giant && this.giants) {
        pos.y -= m.height / 2;
        this.giants.add(m, pos);
        continue;
      }
      const b = m.guard
        ? this.batches[5 + (m.variant % 2) * 5 + guardDetail(d2)]
        : m.legion ? this.legionBatches.get(m.legion)![legionDetail(d2)]
        : this.batches[detail(d2 / (m.scale ** 2))];
      const slot = b.g.instanceCount++;
      b.sizeFactor.setX(slot, m.scale);
      const v = m.velocity;
      let punch = m.phase === 'windup' ? -(1 - m.remaining / WINDUP)
        : m.phase === 'punch' ? m.remaining / PUNCH : 0;
      if (b.staff) {
        const pose = this.guardPose;
        pose.sample(m);
        b.staff.setXYZW(slot, pose.y, pose.z, pose.pitch, pose.crouch);
        punch = pose.warning;
      }
      const gait = Math.sin(m.stride) * Math.min(1, Math.sqrt(v.x * v.x + v.z * v.z) * 0.29);
      b.pose.setXYZW(slot, pos.x, pos.y - m.height / 2, pos.z, m.facingYaw);
      b.motion.setXYZW(slot, gait, m.grounded ? 0 : Math.min(1, m.position.y), punch, m.hitstop > 0 ? 1 : 0);
    }
    this.giants?.finish();
    for (const b of this.batches) {
      const count = b.g.instanceCount;
      b.mesh.visible = count > 0;
      if (!count) continue;
      b.material.uniforms.night.value = Number(night);
      for (const attr of b.attributes) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, count * attr.itemSize);
        attr.needsUpdate = true;
      }
    }
  }
}
