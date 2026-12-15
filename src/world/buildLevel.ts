// Level data → merged meshes, colliders and anchors.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import { PALETTE } from '../render/atmosphere';
import { createMaterials, type Materials } from '../render/materials';
import type { AnchorRegistry } from './AnchorRegistry';
import { addLevelColliders, solidRotation } from './levelColliders';
import type { Batch, LevelData } from './levelTypes';

const DECAL_HEIGHT = { 1: 0.004, 2: 0.01 };
const SHADOW_CASTERS: Batch[] = ['buildings', 'lab', 'props'];

const _color = new THREE.Color();
const _matrix = new THREE.Matrix4();
const _rotation = new THREE.Quaternion();
const _position = new THREE.Vector3();
const _scale = new THREE.Vector3(1, 1, 1);

function paint(geometry: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  _color.setHex(color);
  const count = geometry.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) _color.toArray(colors, i * 3);
  return geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

function addStatic(scene: THREE.Scene, mesh: THREE.Mesh, cast: boolean): void {
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;
  scene.add(mesh);
}

function addMerged(
  scene: THREE.Scene, parts: THREE.BufferGeometry[], material: THREE.Material, cast: boolean,
): void {
  addStatic(scene, new THREE.Mesh(mergeGeometries(parts), material), cast);
  for (const part of parts) part.dispose();
}

function solidMeshes(level: LevelData, scene: THREE.Scene, materials: Materials): void {
  const batches = new Map<Batch, THREE.BufferGeometry[]>();
  for (const solid of level.solids) {
    if (solid.invisible) continue;
    const geometry = new THREE.BoxGeometry(...solid.size);
    solidRotation(solid, _rotation);
    geometry.applyMatrix4(_matrix.compose(_position.fromArray(solid.center), _rotation, _scale));
    const parts = batches.get(solid.batch) ?? [];
    parts.push(paint(geometry, solid.color));
    batches.set(solid.batch, parts);
  }
  for (const [batch, parts] of batches) {
    addMerged(scene, parts, materials.world, SHADOW_CASTERS.includes(batch));
  }
}

function decalMeshes(level: LevelData, scene: THREE.Scene, materials: Materials): void {
  for (const layer of [1, 2] as const) {
    const parts = level.decals
      .filter((decal) => decal.layer === layer)
      .map(({ x, z, color }) => {
        const geometry = new THREE.PlaneGeometry(x[1] - x[0], z[1] - z[0]).rotateX(-Math.PI / 2);
        geometry.translate((x[0] + x[1]) / 2, DECAL_HEIGHT[layer], (z[0] + z[1]) / 2);
        return paint(geometry, color);
      });
    if (parts.length) addMerged(scene, parts, materials.decals[layer], false);
  }
}

function instanced(
  scene: THREE.Scene, geometry: THREE.BufferGeometry, material: THREE.Material,
  positions: THREE.Vector3[], cast: boolean, scales?: THREE.Vector3[],
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, positions.length);
  positions.forEach((position, i) => {
    mesh.setMatrixAt(i, _matrix.compose(position, _rotation.identity(), scales?.[i] ?? _scale));
  });
  addStatic(scene, mesh, cast);
  return mesh;
}

function instancedProps(level: LevelData, scene: THREE.Scene, materials: Materials): void {
  const { width, height } = level.lampPost;
  const posts = level.lampPosts.map(({ x, z }) => new THREE.Vector3(x, height / 2, z));
  materials.lampPost.color.setHex(PALETTE.lampPost);
  materials.lampBulb.color.setHex(PALETTE.lampBulb);
  materials.lampBulb.emissive.setHex(PALETTE.lampBulb);
  instanced(scene, new THREE.BoxGeometry(width, height, width), materials.lampPost, posts, true);
  const bulbs = posts.map((p) => new THREE.Vector3(p.x, height + 0.2, p.z));
  instanced(scene, new THREE.BoxGeometry(0.5, 0.4, 0.5), materials.lampBulb, bulbs, false);

  materials.backdrop.color.setHex(PALETTE.backdrop);
  const mesh = instanced(
    scene, new THREE.BoxGeometry(1, 1, 1), materials.backdrop,
    level.backdrop.map((b) => new THREE.Vector3(...b.center)), false,
    level.backdrop.map((b) => new THREE.Vector3(...b.size)),
  );
  mesh.receiveShadow = false;
}

export function buildLevel(
  level: LevelData, scene: THREE.Scene, physics: PhysicsWorld, anchors: AnchorRegistry,
): void {
  const materials = createMaterials();
  solidMeshes(level, scene, materials);
  decalMeshes(level, scene, materials);
  instancedProps(level, scene, materials);
  addLevelColliders(level, physics);
  for (const [x, y, z] of level.anchors) anchors.add(x, y, z);
}
