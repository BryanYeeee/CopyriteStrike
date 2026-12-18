// The small cloud he hovers on while spinning on the ground (docs/characters/j-christ.md §9.5).
// Lives in the scene under his feet; render only.
import * as THREE from 'three';

const PUFFS = 7;
const RADIUS = 0.55;

export class SpinCloud {
  readonly root = new THREE.Group();
  private readonly geometry = new THREE.SphereGeometry(1, 10, 8);
  private readonly material = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
  private readonly puffs: THREE.Mesh[] = [];

  constructor() {
    for (let i = 0; i < PUFFS; i++) {
      const puff = new THREE.Mesh(this.geometry, this.material);
      this.puffs.push(puff);
      this.root.add(puff);
    }
    this.root.visible = false;
  }

  /** `weight` 0..1 how much of the cloud is there; `spin` the turn count for the swirl. */
  update(scene: THREE.Object3D | null, feet: THREE.Vector3, weight: number, spin: number): void {
    this.root.visible = weight > 0.01;
    if (!this.root.visible) return;
    if (scene && this.root.parent !== scene) scene.add(this.root);
    this.root.position.copy(feet);
    this.material.opacity = 0.9 * weight;
    for (let i = 0; i < PUFFS; i++) {
      const angle = (i / PUFFS) * Math.PI * 2 + spin * 0.6;
      const ring = i === 0 ? 0 : RADIUS * (0.8 + 0.2 * Math.sin(i * 2.3));
      this.puffs[i]!.position.set(Math.cos(angle) * ring, 0.03 * Math.sin(i + spin * 3), Math.sin(angle) * ring);
      this.puffs[i]!.scale.set(0.28, 0.14, 0.28).multiplyScalar(weight);
    }
  }

  dispose(): void {
    this.root.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}
