// The glow that builds on his fists in the accel phase (docs/characters/m-man.md §8.5).
import { nightSource } from '../../../render/NightLights';
import * as THREE from 'three';
import type { ProceduralRig } from '../../../presentation/ProceduralRig';

/** Seconds to full glow. */
const BUILD = 4;
const HANDS = ['handL', 'handR'] as const;

export class FistGlow {
  private readonly geometry = new THREE.SphereGeometry(0.16, 10, 8);
  private readonly material = new THREE.MeshBasicMaterial({
    color: 0xffd36a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  private readonly balls = HANDS.map(() => new THREE.Mesh(this.geometry, this.material));
  private level = 0;

  constructor() {
    for (const ball of this.balls) nightSource(ball, 0xff6431, 8, 5, this.material);
  }

  update(rig: ProceduralRig, charging: boolean, dt: number): void {
    this.level = charging ? Math.min(1, this.level + dt / BUILD) : 0;
    HANDS.forEach((joint, i) => {
      const ball = this.balls[i]!;
      if (!charging) {
        ball.removeFromParent();
        return;
      }
      if (ball.parent !== rig.root) rig.root.add(ball);
      rig.jointPosition(joint, ball.position);
      rig.root.worldToLocal(ball.position);
      ball.scale.setScalar(0.7 + 0.9 * this.level);
    });
    this.material.opacity = 0.3 + 0.5 * this.level;
  }

  dispose(): void {
    for (const ball of this.balls) ball.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}
