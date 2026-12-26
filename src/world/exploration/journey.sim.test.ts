import { createHit } from '../../physics/PhysicsWorld';
import { terrainMaterial } from './mountTile';
import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, it } from 'vitest';
import { Raycaster, Scene, Vector3 } from 'three';
import { createSim, testLevel } from '../../movement/testHarness';
import type { TileData } from './route';
import { createStream } from './stream';
import { RIDGE, Travel } from './travel';
import { bank, EAST, floorHeight, key, road, WEST } from './grid';
import { landscape } from './landscape';
import { landmarks } from './landmarks';

beforeAll(async () => {
  await RAPIER.init();
});

it('follows the continuous baked valley road in both directions with real collision', async () => {
  const level = testLevel([]);
  level.solids = [];
  const sim = createSim({ level });
  const tiles = Object.values(
    import.meta.glob<TileData>('../../../public/world/approach/*.json', { eager: true, import: 'default' }),
  );
  const travel = new Travel(
    createStream(async (tile) => tiles.find((t) => key(t.tile) === key(tile))!),
    sim.physics,
  );
  const scene = new Scene();
  landscape(scene, sim.physics);
  const city = landmarks(scene, travel.material, sim.physics);
  travel.requestTravel(RIDGE);
  await new Promise((r) => setTimeout(r, 0));
  const spawn = travel.update(new Vector3())!;
  sim.place(spawn.x, spawn.y, spawn.z);
  sim.hold('move.forward', 'sprintDodge');
  const p = sim.motor.position;
  for (const direction of [1, -1]) {
    for (let tick = 0; tick < 8500; tick++) {
      if (tick % 60 === 0) await Promise.resolve();
      travel.update(p);
      city(Math.hypot(p.x - 496, p.z - 100), travel.canEnter({ x: 2, z: 0 }), false, 0);
      if (direction > 0 ? p.x > 492 : p.x < -298) break;
      const x = p.x + direction * 4;
      sim.look.yaw = Math.atan2(p.x - x, p.z - road(x));
      sim.step();
      if (p.y < floorHeight(p.x, p.z) - 0.15 || !Number.isFinite(p.x))
        throw Error('Lost ground at ' + p.toArray());
    }
    if (direction === 1) expect(p.x).toBeGreaterThan(492);
    else expect(p.x).toBeLessThan(-298);
  }
  travel.dispose();
}, 20000);

it('closes both cliff faces and the western end even above the visible crest', () => {
  const level = testLevel([]);
  level.solids = [];
  const { physics } = createSim({ level });
  landscape(new Scene(), physics);
  physics.refreshQueries();
  const ray = (x: number, dx: number, dz: number, distance: number, y = 340) => {
    const hit = createHit();
    expect(physics.raycast(new Vector3(x, y, road(x)), new Vector3(dx, 0, dz), 100, 1, hit)).toBe(true);
    expect(hit.distance).toBeCloseTo(distance, 1);
  };
  for (let x = WEST + 5; x < EAST; x += 10) {
    for (const side of [-1, 1]) {
      const width = Math.abs(bank(x, side) - road(x));
      ray(x, 0, side, width);
      ray(x, 0, side, width, floorHeight(x, road(x)) + 0.8);
    }
  }
  ray(WEST + 5, -1, 0, 5);
});

it('leaves a passable opening under the gate arch after streaming', () => {
  const scene = new Scene();
  const sim = createSim();
  const city = landmarks(scene, terrainMaterial(), sim.physics);
  const ray = new Raycaster(new Vector3(260, 7, 100), new Vector3(1, 0, 0));
  for (const [distance, ready] of [
    [240, false],
    [155, true],
    [240, true],
  ] as const) {
    city(distance, ready, false, 0);
    scene.updateMatrixWorld();
    const hit = ray.intersectObjects(scene.children)[0];
    expect(hit.point.x).toBeGreaterThan(EAST);
    expect(sim.physics.raycast(new Vector3(490, 2, 100), new Vector3(1, 0, 0), 30, 1, createHit())).toBe(
      false,
    );
  }
});

it('hides the whole castle beyond the fog and restores it on approach and retreat', () => {
  const scene = new Scene();
  const city = landmarks(scene, terrainMaterial(), createSim().physics);
  for (const distance of [796, 250, 160, 80, 12, 170, 800, 45]) {
    city(distance, true, true, 0);
    const visible = scene.children.filter((mesh) => mesh.visible);
    if (distance >= 160) expect(visible).toHaveLength(0);
    else expect(visible.length).toBeGreaterThanOrEqual(3);
  }
});
