// A jointed figure built from boxes, skinned into two meshes (solid and glowing) so that
// detail costs no draw calls. Reusable by any placeholder fighter. Presentation only.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { JOINTS, type JointName, type Pose } from './pose';

/** The height the figure is modelled at (m). Fighters scale the root. */
export const MODEL_HEIGHT = 1.8;
/** Height flips and tumbles turn about (m, model size). */
const PIVOT = 0.9;

/** Each joint's parent and its offset from it at rest. */
const SKELETON: Record<JointName, [JointName | null, number, number, number]> = {
  hips: [null, 0, 0.95, 0],
  spine: ['hips', 0, 0.1, 0],
  chest: ['spine', 0, 0.2, 0],
  neck: ['chest', 0, 0.27, 0],
  head: ['neck', 0, 0.06, 0],
  upperArmL: ['chest', -0.26, 0.2, 0],
  foreArmL: ['upperArmL', 0, -0.32, 0],
  handL: ['foreArmL', 0, -0.3, 0],
  upperArmR: ['chest', 0.26, 0.2, 0],
  foreArmR: ['upperArmR', 0, -0.32, 0],
  handR: ['foreArmR', 0, -0.3, 0],
  thighL: ['hips', -0.11, -0.03, 0],
  shinL: ['thighL', 0, -0.45, 0],
  footL: ['shinL', 0, -0.43, 0],
  thighR: ['hips', 0.11, -0.03, 0],
  shinR: ['thighR', 0, -0.45, 0],
  footR: ['shinR', 0, -0.43, 0],
  scarf1: ['chest', 0.07, 0.25, 0.15],
  scarf2: ['scarf1', 0, -0.25, 0],
  scarf3: ['scarf2', 0, -0.25, 0],
};

/** Joints whose parent or rest offset differ from the standard figure (a different body plan). */
export type SkeletonOverride = Partial<Record<JointName, [JointName | null, number, number, number]>>;

export interface RigPart {
  joint: JointName;
  size: [number, number, number];
  /** Centre, from the joint. */
  at: [number, number, number];
  color: number;
  glow?: boolean;
  rotate?: [number, number, number];
  /** Optional bevel in model metres. */
  bevel?: number;
}

export type Socket = 'handL' | 'handR' | 'chest' | 'back';

/** Points that can touch the floor, and how far the body reaches beyond each (m). */
export type FloorContact = [joint: JointName, y: number, radius: number, z?: number];
const CONTACTS: FloorContact[] = [
  ['head', 0.27, 0.14], ['chest', 0.13, 0.13], ['hips', 0, 0.1],
  ['handL', -0.06, 0.05], ['handR', -0.06, 0.05], ['shinL', 0, 0.08], ['shinR', 0, 0.08],
  ['footL', 0, 0.08], ['footR', 0, 0.08],
];
const _point = new THREE.Vector3();

/** The plain body under any costume, in one colour. */
export function bodyParts(color: number): RigPart[] {
  const part = (joint: JointName, size: RigPart['size'], at: RigPart['at']): RigPart => ({
    joint, size, at, color,
  });
  const parts = [
    part('hips', [0.32, 0.17, 0.21], [0, 0, 0]),
    part('spine', [0.29, 0.23, 0.19], [0, 0.1, 0]),
    part('chest', [0.42, 0.3, 0.24], [0, 0.13, 0]),
    part('neck', [0.11, 0.1, 0.11], [0, 0.02, 0]),
    part('head', [0.23, 0.26, 0.25], [0, 0.11, 0]),
  ];
  for (const side of ['L', 'R'] as const) {
    parts.push(
      part(`upperArm${side}`, [0.11, 0.33, 0.11], [0, -0.16, 0]),
      part(`foreArm${side}`, [0.09, 0.3, 0.09], [0, -0.15, 0]),
      part(`hand${side}`, [0.08, 0.11, 0.09], [0, -0.04, 0]),
      part(`thigh${side}`, [0.15, 0.46, 0.17], [0, -0.22, 0]),
      part(`shin${side}`, [0.12, 0.44, 0.13], [0, -0.21, 0]),
      part(`foot${side}`, [0.11, 0.08, 0.25], [0, 0, -0.06]),
    );
  }
  return parts;
}

const DOWN = new THREE.Vector3(0, -1, 0);
const _euler = new THREE.Euler();
const _quat = new THREE.Quaternion();
const _parent = new THREE.Quaternion();
const _dir = new THREE.Vector3();
const _pitch = new THREE.Quaternion();
const X_AXIS = new THREE.Vector3(1, 0, 0);

/** Shared skins own their geometry and material. Only the skeleton is per instance. */
export type RigSkin = (bones: Readonly<Record<JointName, THREE.Bone>>) => {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  /** Drawn round it, casting no shadow. */
  outline?: { geometry: THREE.BufferGeometry; material: THREE.Material };
};

export class ProceduralRig {
  /** At the feet; the owner sets position, yaw and scale. */
  readonly root = new THREE.Group();
  /** Whole-body orientation: leaning into things, then flips and tumbles. */
  readonly tilt = new THREE.Quaternion();
  readonly spin = new THREE.Quaternion();
  private readonly pivot = new THREE.Group();
  private readonly bones = {} as Record<JointName, THREE.Bone>;
  private readonly sockets = {} as Record<Socket, THREE.Object3D>;
  private readonly meshes: THREE.SkinnedMesh[] = [];
  private drop = 0;
  private pitch = 0;

  private readonly sharedSkin: boolean;

  constructor(parts: RigPart[] | RigSkin, glowColor: number, layout: SkeletonOverride = {}) {
    const body = new THREE.Group();
    this.pivot.position.y = PIVOT;
    body.position.y = -PIVOT;
    this.pivot.add(body);
    this.root.add(this.pivot);

    for (const joint of JOINTS) {
      const [parent, x, y, z] = layout[joint] ?? SKELETON[joint];
      const bone = (this.bones[joint] = new THREE.Bone());
      bone.position.set(x, y, z);
      (parent ? this.bones[parent] : body).add(bone);
    }
    this.addSocket('handL', 'handL', -0.06);
    this.addSocket('handR', 'handR', -0.06);
    this.addSocket('chest', 'chest', 0.1);
    // Behind the chest, tilted for a diagonal strap (the top toward the right shoulder).
    this.addSocket('back', 'chest', 0.12, 0.18, -0.5);

    this.root.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(JOINTS.map((joint) => this.bones[joint]));
    this.sharedSkin = typeof parts === 'function';
    if (typeof parts === 'function') {
      const { geometry, material, outline } = parts(this.bones);
      this.bindMesh(body, skeleton, geometry, material);
      if (outline) this.bindMesh(body, skeleton, outline.geometry, outline.material, false);
      return;
    }
    for (const glow of [false, true]) {
      const chosen = parts.filter((p) => !!p.glow === glow);
      if (!chosen.length) continue;
      const material = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: glow ? 0.5 : 0.62,
        emissive: glow ? glowColor : 0x000000,
        emissiveIntensity: glow ? 0.8 : 0,
      });
      this.bindMesh(body, skeleton, this.merge(chosen), material);
    }
  }

  private bindMesh(body: THREE.Group, skeleton: THREE.Skeleton, geometry: THREE.BufferGeometry, material: THREE.Material, shadow = true): void {
    const mesh = new THREE.SkinnedMesh(geometry, material);
    mesh.castShadow = shadow;
    mesh.frustumCulled = false; // the bind-pose bounds don't follow the pose
    body.add(mesh);
    mesh.updateMatrixWorld(true);
    mesh.bind(skeleton);
    this.meshes.push(mesh);
  }

  /** Eases every joint toward the pose by `alpha`; sinking uses its own rate. */
  /** Hangs something on a joint; it moves with it. */
  mount(joint: Parameters<ProceduralRig['boneOf']>[0], object: THREE.Object3D): void {
    this.boneOf(joint).add(object);
  }

  /** Swells a joint and all it carries, for a comic-book smear. */
  swell(joint: JointName, scale: number, length = scale): void {
    this.bones[joint].scale.set(scale, length, scale);
  }

  private boneOf(joint: keyof typeof SKELETON): THREE.Object3D {
    return this.bones[joint];
  }

  apply(pose: Pose, alpha: number, dropAlpha: number): void {
    JOINTS.forEach((joint, i) => {
      const a = pose.angles;
      _quat.setFromEuler(_euler.set(a[i * 3]!, a[i * 3 + 1]!, a[i * 3 + 2]!));
      this.bones[joint].quaternion.slerp(_quat, alpha);
    });
    this.drop += (pose.drop - this.drop) * dropAlpha;
    this.pitch += (pose.pitch - this.pitch) * dropAlpha;
    this.pivot.position.y = PIVOT - this.drop;
    this.pivot.quaternion
      .copy(this.tilt)
      .multiply(this.spin)
      .multiply(_pitch.setFromAxisAngle(X_AXIS, this.pitch));
  }

  /** Lifts a tumbling figure out of the floor. Full contact sets can also track the floor down. */
  settle(contacts: readonly FloorContact[] = CONTACTS, followFloor = false): void {
    this.root.updateWorldMatrix(true, true);
    let lowest = Infinity;
    for (const [joint, along, reach, z = 0] of contacts) {
      this.bones[joint].localToWorld(_point.set(0, along, z));
      lowest = Math.min(lowest, _point.y - reach * this.root.scale.y);
    }
    const sunk = this.root.position.y - lowest;
    if (sunk > 0 || followFloor) this.pivot.position.y += sunk / this.root.scale.y;
  }

  /** Points a limb's lower end (or another local axis) along a world direction. Call after `apply`. */
  aim(joint: JointName, worldDir: THREE.Vector3, weight: number, axis: THREE.Vector3 = DOWN): void {
    const bone = this.bones[joint];
    bone.parent!.updateWorldMatrix(true, false);
    bone.parent!.getWorldQuaternion(_parent).invert();
    _dir.copy(worldDir).applyQuaternion(_parent).normalize();
    bone.quaternion.slerp(_quat.setFromUnitVectors(axis, _dir), weight);
  }

  /** Straightens a joint, after `apply`. */
  straighten(joint: JointName, weight: number): void {
    this.bones[joint].quaternion.slerp(_quat.identity(), weight);
  }

  jointPosition(joint: JointName, out: THREE.Vector3): THREE.Vector3 {
    this.bones[joint].updateWorldMatrix(true, false);
    return this.bones[joint].getWorldPosition(out);
  }

  socket(name: Socket, out: THREE.Vector3): THREE.Vector3 {
    this.sockets[name].updateWorldMatrix(true, false);
    return this.sockets[name].getWorldPosition(out);
  }

  /** A socket's world position and orientation, for props. */
  socketFrame(name: Socket, pos: THREE.Vector3, quat: THREE.Quaternion): void {
    const socket = this.sockets[name];
    socket.updateWorldMatrix(true, false);
    socket.getWorldPosition(pos);
    socket.getWorldQuaternion(quat);
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const mesh of this.meshes) {
      if (!this.sharedSkin) {
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
      }
      mesh.skeleton.dispose();
    }
  }

  private addSocket(name: Socket, joint: JointName, y: number, z = 0, tiltZ = 0): void {
    const socket = (this.sockets[name] = new THREE.Object3D());
    socket.position.set(0, y, z);
    socket.rotation.z = tiltZ;
    this.bones[joint].add(socket);
  }

  /** One geometry in bind space, each box bound rigidly to its joint. */
  private merge(parts: RigPart[]): THREE.BufferGeometry {
    const color = new THREE.Color();
    const origin = new THREE.Vector3();
    const geometries = parts.map((part) => {
      const geometry = part.bevel
        ? new RoundedBoxGeometry(...part.size, 1, part.bevel)
        : new THREE.BoxGeometry(...part.size);
      if (!geometry.index) {
        // RoundedBoxGeometry is unindexed. Keep flat facets and match the other boxes for merging.
        geometry.computeVertexNormals();
        geometry.setIndex(Array.from({ length: geometry.attributes.position!.count }, (_, i) => i));
      }
      if (part.rotate) geometry.applyQuaternion(_quat.setFromEuler(_euler.set(...part.rotate)));
      this.bones[part.joint].getWorldPosition(origin);
      geometry.translate(origin.x + part.at[0], origin.y + part.at[1], origin.z + part.at[2]);
      const count = geometry.attributes.position!.count;
      const colors = new Float32Array(count * 3);
      const indices = new Uint16Array(count * 4);
      const weights = new Float32Array(count * 4);
      color.setHex(part.color);
      for (let i = 0; i < count; i++) {
        color.toArray(colors, i * 3);
        indices[i * 4] = JOINTS.indexOf(part.joint);
        weights[i * 4] = 1;
      }
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geometry.setAttribute('skinIndex', new THREE.BufferAttribute(indices, 4));
      geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
      return geometry;
    });
    const merged = mergeGeometries(geometries);
    for (const geometry of geometries) geometry.dispose();
    return merged;
  }
}
