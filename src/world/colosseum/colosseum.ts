import * as T from 'three';
import type { BrawlerView } from '../../combat/enemies/BrawlerView';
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
) {
  installArena(physics, anchors);
  const surfaces = materials();
  const floor = new T.Mesh(new T.PlaneGeometry(498, 498).rotateX(-Math.PI / 2), surfaces.sand);
  scene.add(floor);
  buildArchitecture(scene, surfaces);
  spectators(scene, surfaces.crowd);
  const { uniforms } = surfaces;
  return {
    update(
      player: T.Vector3,
      night: boolean,
      enemies: readonly BrawlerView[],
      fighting: boolean,
      dt: number,
    ) {
      uniforms.clock.value += dt;
      if (!uniforms.shadowReady.value) prepareLighting(renderer, scene, uniforms);
      uniforms.night.value = night;
      const people = uniforms.people.value;
      people[0].copy(player);
      for (let i = 1; i < people.length; i++) {
        if (fighting && enemies[i - 1]) people[i].copy(enemies[i - 1].enemy.body.position);
        else people[i].y = -999;
      }
    },
  };
}
