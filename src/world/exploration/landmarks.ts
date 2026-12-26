import { Visits } from './visits';
import type { Destination } from './destination';
import * as T from 'three';
import type { PhysicsWorld } from '../../physics/PhysicsWorld';
import type { AnchorRegistry } from '../AnchorRegistry';
import { District, masonry } from './cityGeometry';
import { buildTerrace, greatGate } from './city';
import { LEVELS, inCity } from './cityLayout';

type Level = 'skyline' | 'terraces' | 'gate';
export function cityLevel(current: Level, distance: number, ready: boolean): Level {
  if (ready && distance < (current === 'gate' ? 210 : 180)) return 'gate';
  if (distance < (current === 'skyline' ? 600 : 630)) return 'terraces';
  return 'skyline';
}

export function landmarks(
  scene: T.Scene,
  _material: T.Material,
  physics: PhysicsWorld,
  anchors?: AnchorRegistry,
) {
  const material = masonry();
  const districts: District[] = [];
  const meshes: T.Mesh[] = [];
  let level: Level = 'skyline';
  const flame = new T.Mesh(new T.OctahedronGeometry(1), new T.MeshBasicMaterial({ color: 0xffb338 }));
  flame.position.set(496, 2.6, 104);
  flame.visible = false;
  scene.add(flame);

  function mount(build: (district: District) => void) {
    const district = new District(physics, anchors);
    build(district);
    districts.push(district);
    meshes.push(district.mount(scene, material));
  }
  function unload(count: number) {
    while (districts.length > count) {
      meshes.pop();
      districts.pop()!.dispose();
    }
  }

  return function updateCity(distance: number, ready: boolean, lit: boolean, time: number, night = true) {
    const next = cityLevel(level, distance, ready);
    const before = districts.length;
    // Prepare one tier per frame behind the fog. A direct jump to the gate
    // must have a complete street before the first movement tick.
    if (next === 'skyline') unload(0);
    else {
      if (next !== 'gate') unload(LEVELS);
      const limit = next === 'gate' ? LEVELS : Math.min(LEVELS, districts.length + 1);
      while (districts.length < limit) mount((d) => buildTerrace(d, districts.length));
      if (next === 'gate' && districts.length === LEVELS) mount(greatGate);
    }
    if (before !== districts.length) physics.refreshQueries();
    level = next;
    material.uniforms.night.value = night;
    for (const mesh of meshes) mesh.visible = distance < 150;
    flame.visible = lit && distance < 150 && next === 'gate';
    flame.scale.set(0.79, 1.5 + 0.32 * Math.sin(time * 13), 0.79);
    flame.rotation.y = time * 3;
  };
}

export const minasTirith: Destination = {
  contains: inCity,
  mount(scene, material, physics, anchors) {
    const update = landmarks(scene, material, physics, anchors);
    const visits = new Visits();
    return (distance, ready, time, night, { x, y, z }) =>
      update(distance, ready, visits.visit(x, z, Math.abs(y) < 5), time, night);
  },
};
