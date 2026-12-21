// The speedster's afterimages (docs/characters/m-man.md §8.3): a few fading figures left along a
// flank, placed in world space and hung in the figure like the air rings.
import * as THREE from 'three';

const POOL = 5;
const LIFE = 0.35;
/** Seconds between one ghost and the next. */
const SPACING = 0.04;
const UP = new THREE.Vector3(0, 1, 0);
const _inverse = new THREE.Quaternion();

interface Ghost {
  readonly mesh: THREE.Mesh<THREE.CapsuleGeometry, THREE.MeshBasicMaterial>;
  readonly position: THREE.Vector3;
  readonly turn: THREE.Quaternion;
  age: number;
}

export class Ghosts {
  private readonly geometry = new THREE.CapsuleGeometry(0.28, 1.2, 3, 10);
  private readonly ghosts: Ghost[] = Array.from({ length: POOL }, () => ({
    mesh: new THREE.Mesh(this.geometry, new THREE.MeshBasicMaterial({
      color: 0xffe6b0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    })),
    position: new THREE.Vector3(),
    turn: new THREE.Quaternion(),
    age: Infinity,
  }));
  private next = 0;
  private wait = 0;

  /** While `leaving`, drops a ghost every so often at `centre`, lying along `along`. */
  update(
    root: THREE.Object3D, leaving: boolean, centre: THREE.Vector3, along: THREE.Vector3, dt: number,
  ): void {
    this.wait -= dt;
    if (leaving && this.wait <= 0) {
      this.wait = SPACING;
      const ghost = this.ghosts[this.next]!;
      this.next = (this.next + 1) % POOL;
      ghost.age = 0;
      ghost.position.copy(centre);
      if (along.lengthSq() > 1e-6) ghost.turn.setFromUnitVectors(UP, along);
    }
    for (const ghost of this.ghosts) {
      const { mesh } = ghost;
      if (ghost.age === Infinity) continue;
      ghost.age += dt;
      if (ghost.age >= LIFE) {
        ghost.age = Infinity;
        mesh.removeFromParent();
        continue;
      }
      if (mesh.parent !== root) root.add(mesh);
      root.updateWorldMatrix(true, false);
      root.worldToLocal(mesh.position.copy(ghost.position));
      mesh.quaternion.copy(_inverse.copy(root.quaternion).invert()).multiply(ghost.turn);
      mesh.scale.setScalar(1 / (root.scale.x || 1));
      mesh.material.opacity = 0.4 * (1 - ghost.age / LIFE);
    }
  }

  dispose(): void {
    this.geometry.dispose();
    for (const { mesh } of this.ghosts) {
      mesh.removeFromParent();
      mesh.material.dispose();
    }
  }
}
