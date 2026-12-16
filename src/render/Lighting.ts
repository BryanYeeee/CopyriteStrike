import * as THREE from 'three';
import type { GraphicsTuning } from '../config/sections/graphics';
import { PALETTE } from './atmosphere';

const SUN_DISTANCE = 350;

/** Uniform arena fill with a warm sun for surface definition. */
export class Lighting {
  private readonly sun = new THREE.DirectionalLight(PALETTE.sun);
  private readonly fill = new THREE.AmbientLight(0xffffff);

  constructor(
    scene: THREE.Scene,
    private readonly settings: GraphicsTuning,
  ) {
    scene.add(this.sun, this.fill);
  }

  update(sunDir: THREE.Vector3): void {
    const g = this.settings;
    this.sun.intensity = g.sunIntensity;
    this.fill.intensity = g.ambientIntensity;
    this.sun.position.copy(sunDir).multiplyScalar(SUN_DISTANCE);
  }
}
