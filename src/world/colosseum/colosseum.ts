import type { NightLights } from '../../render/NightLights';
import * as T from 'three';
import type { PhysicsWorld } from '../../physics/PhysicsWorld';
import type { AnchorRegistry } from '../AnchorRegistry';
import { buildArchitecture } from './architecture';
import { installArena } from './layout';
import { prepareLighting } from './lighting';
import { materials } from './materials';
import { spectators } from './stands';

export function createColosseum(
  scene: T.Scene,
  physics: PhysicsWorld,
  anchors: AnchorRegistry,
  renderer: T.WebGLRenderer,
  lights: NightLights,
) {
  installArena(physics, anchors);
  const surfaces = materials(lights);
  const floor = new T.Mesh(new T.PlaneGeometry(498, 498).rotateX(-Math.PI / 2), surfaces.sand);
  scene.add(floor);
  buildArchitecture(scene, surfaces);
  spectators(scene, surfaces.crowd);
  const { uniforms } = surfaces;
  prepareLighting(renderer, scene, uniforms);
  return {
    update(night: boolean, dt: number, zoneLines: boolean) {
      uniforms.clock.value += dt;
      uniforms.night.value = night;
      uniforms.zoneLines.value = zoneLines;
      uniforms.peopleCount.value = 0;
    },
    shadow(position: T.Vector3, scale = 1) {
      const entry = uniforms.people.value[uniforms.peopleCount.value++];
      entry.set(position.x, position.y, position.z, scale);
    },
  };
}
