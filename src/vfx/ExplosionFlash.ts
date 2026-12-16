// A bright ball swelling to the blast's radius, then gone. Render only.
import * as THREE from 'three';
import type { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/events';
import { PALETTE } from '../render/atmosphere';
import type { VfxTuning } from './tuning';

const OPACITY = 0.8;

export class ExplosionFlash {
  readonly mesh = new THREE.Mesh(
    new THREE.SphereGeometry(1, 24, 16),
    new THREE.MeshBasicMaterial({
      color: PALETTE.web, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }),
  );
  private age = Infinity;
  private radius = 0;

  constructor(private readonly tuning: VfxTuning, events: EventBus<GameEvents>) {
    this.mesh.visible = false;
    events.on('combat:explosion', ({ x, y, z, radius, particlesOnly }) => {
      if (particlesOnly) return;
      this.mesh.position.set(x, y, z);
      this.radius = radius;
      this.age = 0;
      this.mesh.scale.setScalar(0.01);
      this.mesh.visible = true;
    });
  }

  /** Grows over `flashTime`, then fades over the same again. */
  update(frameDt: number): void {
    if (!this.mesh.visible) return;
    this.age += frameDt;
    const t = this.age / this.tuning.flashTime;
    if (t >= 2) {
      this.mesh.visible = false;
      return;
    }
    this.mesh.scale.setScalar(Math.max(0.01, this.radius * Math.min(1, t)));
    this.mesh.material.opacity = OPACITY * (t < 1 ? 1 : 2 - t);
  }
}
