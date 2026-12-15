// The visible line from the hand to the anchor. Presentation only.
import * as THREE from 'three';
import { PALETTE } from '../../../render/atmosphere';

const RADIUS = 0.025;
const UP = new THREE.Vector3(0, 1, 0);
const _dir = new THREE.Vector3();

export class Tether {
  readonly mesh: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshStandardMaterial>;

  constructor() {
    // Unit length, starting at the origin, so scale.y is the rope length.
    const geometry = new THREE.CylinderGeometry(RADIUS, RADIUS, 1, 5, 1, true).translate(0, 0.5, 0);
    const material = new THREE.MeshStandardMaterial({
      color: PALETTE.scarf, emissive: PALETTE.accent, emissiveIntensity: 0.35, roughness: 0.5,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
  }

  show(from: THREE.Vector3, to: THREE.Vector3): void {
    _dir.copy(to).sub(from);
    const length = _dir.length();
    this.mesh.visible = length > 1e-3;
    if (!this.mesh.visible) return;
    this.mesh.position.copy(from);
    this.mesh.quaternion.setFromUnitVectors(UP, _dir.divideScalar(length));
    this.mesh.scale.y = length;
  }

  hide(): void {
    this.mesh.visible = false;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
