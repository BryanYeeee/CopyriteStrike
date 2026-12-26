// A translucent ring racing outward at chest height. Render only.
import { nightSource } from '../render/NightLights';
import * as THREE from 'three';
import { PALETTE } from '../render/atmosphere';
import type { VfxTuning } from './tuning';

const OPACITY = 0.7;

export class Shockwave {
  readonly mesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private age = Infinity;
  private radius = 0;

  constructor(private readonly tuning: VfxTuning) {
    this.mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: PALETTE.web, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    );
    nightSource(this.mesh, 0x9ddcff, 42, 10, this.mesh.material);
    this.mesh.visible = false;
  }

  burst(center: THREE.Vector3, radius: number): void {
    this.mesh.position.copy(center);
    this.radius = radius;
    this.age = 0;
    this.mesh.scale.setScalar(0.01);
    this.mesh.material.opacity = OPACITY;
    this.mesh.visible = true;
  }

  update(frameDt: number): void {
    if (!this.mesh.visible) return;
    this.age += frameDt;
    const t = this.age / this.tuning.shockRingTime;
    if (t >= 1) {
      this.mesh.visible = false;
      return;
    }
    this.mesh.scale.setScalar(this.radius * (1 - (1 - t) * (1 - t)));
    this.mesh.material.opacity = OPACITY * (1 - t);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
