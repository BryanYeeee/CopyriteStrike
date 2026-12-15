import * as THREE from 'three';
import type { GraphicsTuning } from '../config/sections/graphics';
import { PALETTE } from './atmosphere';

const SUN_DISTANCE = 350;

/** One shadow-casting sun plus a cool/warm hemisphere fill. */
export class Lighting {
  private readonly sun = new THREE.DirectionalLight(PALETTE.sun);
  private readonly fill = new THREE.HemisphereLight(PALETTE.hemiSky, PALETTE.hemiGround);

  constructor(
    scene: THREE.Scene,
    private readonly settings: GraphicsTuning,
  ) {
    const { shadow } = this.sun;
    shadow.camera.near = 1;
    shadow.camera.far = 700;
    shadow.bias = -0.0004;
    shadow.normalBias = 0.04;
    scene.add(this.sun, this.sun.target, this.fill);
  }

  /** `target` is the point the shadow map is centred on. */
  update(sunDir: THREE.Vector3, target: THREE.Vector3): void {
    const g = this.settings;
    this.sun.intensity = g.sunIntensity;
    this.fill.intensity = g.skyLightIntensity;
    this.sun.castShadow = g.shadows;

    this.sun.target.position.copy(target);
    this.sun.position.copy(sunDir).multiplyScalar(SUN_DISTANCE).add(target);

    const { shadow } = this.sun;
    const size = Number(g.shadowMapSize);
    if (shadow.mapSize.x !== size) {
      shadow.mapSize.set(size, size);
      shadow.map?.dispose();
      shadow.map = null; // rebuilt at the new size on the next render
    }
    const extent = g.shadowExtent;
    const cam = shadow.camera;
    if (cam.right !== extent) {
      cam.left = cam.bottom = -extent;
      cam.right = cam.top = extent;
      cam.updateProjectionMatrix();
    }
  }
}
