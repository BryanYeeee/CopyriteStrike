// Sun, sky and fog move together from the graphics settings.
import * as THREE from 'three';
import type { GraphicsTuning } from '../config/sections/graphics';
import { NIGHT, PALETTE, sunDirection, type LightPalette } from './atmosphere';
import { Lighting } from './Lighting';
import { Sky } from './Sky';

const _warm = new THREE.Color();
const _sunDir = new THREE.Vector3();
const _view = new THREE.Vector3();

export class Environment {
  private readonly lighting: Lighting;
  private readonly sky: Sky;
  private readonly fog = new THREE.FogExp2(PALETTE.horizonCool);

  constructor(
    scene: THREE.Scene,
    private readonly settings: GraphicsTuning,
    private readonly nightPalette: LightPalette & { moonElevation?: number } = NIGHT,
    private readonly dayPalette: LightPalette = PALETTE,
    skyScene = scene,
  ) {
    this.lighting = new Lighting(scene, settings);
    this.sky = new Sky(skyScene);
    // The static reflection probe needs daylight even when the saved mode is night.
    sunDirection(settings.sunAzimuth, settings.sunElevation, _sunDir);
    this.sky.update(_sunDir, scene.position, false, dayPalette);
    scene.fog = this.fog;
  }

  update(camera: THREE.Camera): void {
    const g = this.settings;
    const palette = g.night ? this.nightPalette : this.dayPalette;
    sunDirection(g.sunAzimuth, g.night ? this.nightPalette.moonElevation ?? 17 : g.sunElevation, _sunDir);
    this.lighting.update(_sunDir, palette);
    this.sky.update(_sunDir, camera.position, g.night, palette);

    // Match the horizon in the view direction. T15 does this per fragment.
    camera.getWorldDirection(_view).setY(0).normalize();
    const flat = Math.hypot(_sunDir.x, _sunDir.z) || 1;
    const facing = (_view.x * _sunDir.x + _view.z * _sunDir.z) / flat;
    this.fog.color.setHex(palette.horizonCool).lerp(_warm.setHex(palette.horizonWarm), Math.pow(facing * 0.5 + 0.5, 3));
    this.fog.density = g.fogDensity * (g.night ? 3.5 : 1);
  }
}
