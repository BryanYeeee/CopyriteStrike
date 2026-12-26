import type { NightLights } from '../../render/NightLights';
import * as T from 'three';
import type { PhysicsWorld } from '../../physics/PhysicsWorld';
import type { AnchorRegistry } from '../AnchorRegistry';
import { buildArchitecture } from './architecture';
import { createGiant } from './giant';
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
  const giant = createGiant(physics, uniforms.night);
  scene.add(giant.body);
  prepareLighting(renderer, scene, uniforms, giant.body);
  scene.add(giant.fragments);
  return {
    update(night: boolean, dt: number) {
      uniforms.clock.value += dt;
      giant.fragments.rotation.y = Math.sin(uniforms.clock.value * 0.34) * 0.15;
      giant.fragments.position.y = Math.sin(uniforms.clock.value * 0.76) * 1.6;
      uniforms.night.value = night;
      uniforms.peopleCount.value = 0;
    },
    shadow(position: T.Vector3, scale = 1) {
      const entry = uniforms.people.value[uniforms.peopleCount.value++];
      entry.set(position.x, position.y, position.z, scale);
    },
  };
}
