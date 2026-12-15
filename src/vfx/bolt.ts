// A jagged line drawn as instanced boxes. Shared by the lightning effects. Render only.
import * as THREE from 'three';

const Z_AXIS = new THREE.Vector3(0, 0, 1);
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _matrix = new THREE.Matrix4();

/** Writes `segments` instances from `start`, wandering up to `jitter` off the straight line. */
export function setBolt(
  mesh: THREE.InstancedMesh, start: number, segments: number,
  from: THREE.Vector3, to: THREE.Vector3, jitter: number, width: number,
): void {
  _a.copy(from);
  for (let i = 0; i < segments; i++) {
    _b.lerpVectors(from, to, (i + 1) / segments);
    if (i < segments - 1) {
      _b.x += (Math.random() * 2 - 1) * jitter;
      _b.y += (Math.random() * 2 - 1) * jitter;
      _b.z += (Math.random() * 2 - 1) * jitter;
    }
    _dir.copy(_b).sub(_a);
    const length = _dir.length();
    if (length > 1e-6) _quat.setFromUnitVectors(Z_AXIS, _dir.divideScalar(length));
    _mid.addVectors(_a, _b).multiplyScalar(0.5);
    mesh.setMatrixAt(start + i, _matrix.compose(_mid, _quat, _scale.set(width, width, length)));
    _a.copy(_b);
  }
}

export function boltMesh(count: number, color: number): THREE.InstancedMesh {
  const material = new THREE.MeshBasicMaterial({
    color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
  });
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, count);
  mesh.frustumCulled = false;
  return mesh;
}
