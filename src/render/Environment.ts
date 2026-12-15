// Sun, sky and fog move together from the graphics settings.
import * as THREE from 'three';
import type { GraphicsTuning } from '../config/sections/graphics';
import { PALETTE, sunDirection } from './atmosphere';
import { Lighting } from './Lighting';
import { Sky } from './Sky';

const WARM = new THREE.Color(PALETTE.horizonWarm);
const COOL = new THREE.Color(PALETTE.horizonCool);
const _sunDir = new THREE.Vector3();
const _view = new THREE.Vector3();

export class Environment {
  private readonly lighting: Lighting;
  private readonly sky: Sky;
  private readonly fog = new THREE.FogExp2(PALETTE.horizonCool);

  constructor(
    scene: THREE.Scene,
    private readonly settings: GraphicsTuning,
  ) {
    this.lighting = new Lighting(scene, settings);
    this.sky = new Sky(scene);
    scene.fog = this.fog;
  }

  /** `focus` is where shadows are centred (the player). */
  update(camera: THREE.Camera, focus: THREE.Vector3): void {
    const g = this.settings;
    sunDirection(g.sunAzimuth, g.sunElevation, _sunDir);
    this.lighting.update(_sunDir, focus);
    this.sky.update(_sunDir, camera.position);

    // Match the horizon in the view direction. T15 does this per fragment.
    camera.getWorldDirection(_view).setY(0).normalize();
    const flat = Math.hypot(_sunDir.x, _sunDir.z) || 1;
    const facing = (_view.x * _sunDir.x + _view.z * _sunDir.z) / flat;
    this.fog.color.copy(COOL).lerp(WARM, Math.pow(facing * 0.5 + 0.5, 3));
    this.fog.density = g.fogDensity;
  }
}
