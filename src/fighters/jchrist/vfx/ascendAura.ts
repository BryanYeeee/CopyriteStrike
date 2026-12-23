// The glow round him while he ascends, and the light shaft trailing below (docs/characters/j-christ.md §8).
// Added to the rig's root, so it follows him. Render only.
import { nightSource } from '../../../render/NightLights';
import * as THREE from 'three';

const GOLD = 0xffe3a0;

export class AscendAura {
  readonly root = new THREE.Group();
  private readonly glow = new THREE.Mesh(
    new THREE.SphereGeometry(1, 16, 12),
    this.material(0.35),
  );
  private readonly shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.12, 1, 14, 1, true).translate(0, -0.5, 0),
    this.material(0.4),
  );
  private level = 0;

  constructor() {
    nightSource(this.glow, GOLD, 260, 18, this.glow.material);
    this.glow.position.y = 1.0;
    this.glow.scale.set(0.9, 1.35, 0.9);
    this.root.add(this.glow, this.shaft);
    this.root.visible = false;
  }

  /** `target` 0..1 is how lit he is; `shaftLength` is how far the light trails below (m). */
  update(frameDt: number, target: number, shaftLength: number): void {
    this.level += (target - this.level) * (1 - Math.exp(-14 * frameDt));
    this.root.visible = this.level > 0.01;
    if (!this.root.visible) return;
    this.glow.material.opacity = 0.32 * this.level;
    this.shaft.material.opacity = 0.42 * this.level;
    this.shaft.scale.set(1, Math.max(0.01, shaftLength * this.level), 1);
    this.shaft.position.y = 0.3;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const mesh of [this.glow, this.shaft]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }

  private material(opacity: number): THREE.MeshBasicMaterial {
    return new THREE.MeshBasicMaterial({
      color: GOLD, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
  }
}
