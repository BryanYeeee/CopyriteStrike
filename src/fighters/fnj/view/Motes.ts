// A pool of small dark blocks in one draw call, laid out afresh every frame.
import { BoxGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3 } from 'three';

const _place = new Vector3();
const _scale = new Vector3();
const _turn = new Quaternion();
const _matrix = new Matrix4();

export class Motes {
  readonly mesh: InstancedMesh<BoxGeometry, MeshBasicMaterial>;

  constructor(private readonly capacity: number, color: number, opacity: number) {
    this.mesh = new InstancedMesh(new BoxGeometry(1, 1, 1),
      new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }), capacity);
    this.mesh.frustumCulled = false;
    this.mesh.userData.skipSoulMask = true;
    this.begin();
    this.end();
  }

  begin(): void { this.mesh.count = 0; }

  /** Quietly dropped when the pool is full. */
  add(x: number, y: number, z: number, size: number): void {
    const { mesh } = this;
    if (mesh.count >= this.capacity || size <= 0) return;
    mesh.setMatrixAt(mesh.count++, _matrix.compose(_place.set(x, y, z), _turn, _scale.setScalar(size)));
  }

  end(): void {
    this.mesh.visible = this.mesh.count > 0;
    if (this.mesh.visible) this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
