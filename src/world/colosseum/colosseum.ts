import type { NightLights } from '../../render/NightLights';
import * as T from 'three';
import type { PhysicsWorld } from '../../physics/PhysicsWorld';
import type { AnchorRegistry } from '../AnchorRegistry';
import { buildArchitecture } from './architecture';
import { createEyeTower } from './eyeTower';
import { GolbArrival } from './GolbArrival';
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
  const tower = createEyeTower(physics, uniforms.clock);
  scene.add(tower.shaft);
  prepareLighting(renderer, scene, uniforms);
  const arrival = new GolbArrival(giant, uniforms.giantShade);
  scene.add(giant.body, giant.fragments, tower.eye, arrival.storm);
  return {
    arrival,
    update(night: boolean, dt: number, player: T.Vector3, zoneLines: boolean) {
      uniforms.clock.value += dt;
      tower.look(player);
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
