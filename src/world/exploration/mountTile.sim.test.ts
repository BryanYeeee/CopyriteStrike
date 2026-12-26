import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import { createSim, testLevel } from '../../movement/testHarness';
import { createHit, PhysicsWorld } from '../../physics/PhysicsWorld';
import { Layer } from '../../physics/collisionGroups';
import { mountTile } from './mountTile';
import type { TileData } from './route';

beforeAll(async () => {
  await RAPIER.init();
});

it('releases every subdivision exactly once', () => {
  const physics = new PhysicsWorld();
  const release = physics.addRemovableBox(
    new Vector3(),
    new Vector3(200, 2, 200),
    new Quaternion(),
    Layer.WORLD,
  );
  expect(physics.raw.colliders.len()).toBe(9);
  release();
  release();
  expect(physics.raw.colliders.len()).toBe(0);
});

it('crosses a sloping seam both ways and evicts only the requested tile', () => {
  const level = testLevel([]);
  level.solids = [];
  const sim = createSim({ level });
  const { physics } = sim;
  const count = physics.raw.colliders.len();
  const make = (x: number): TileData => ({
    tile: { x, z: 0 },
    positions: [x, 0, -10, x, 0, 10, x + 200, 0, 10, x + 200, 0, -10].map((v, i, a) =>
      i % 3 === 1 ? a[i - 1] * 0.02 : v,
    ),
    indices: [0, 1, 2, 0, 2, 3],
  });
  const a = mountTile(make(-200), physics);
  const b = mountTile(make(0), physics);
  physics.refreshQueries();
  sim.place(-2, 0.05, 0);
  sim.hold('move.right');
  sim.run(0.7);
  expect(sim.motor.position.x).toBeGreaterThan(1);
  sim.releaseAll();
  sim.hold('move.left');
  sim.run(1.2);
  expect(sim.motor.position.x).toBeLessThan(-1);
  expect(sim.motor.ground.grounded).toBe(true);
  const floor = (x: number) =>
    physics.raycast(new Vector3(x, 5, 0), new Vector3(0, -1, 0), 10, Layer.WORLD, createHit());
  expect(floor(-2)).toBe(true);
  a.dispose();
  a.dispose();
  physics.refreshQueries();
  expect(floor(-2)).toBe(false);
  expect(floor(2)).toBe(true);
  b.dispose();
  expect(physics.raw.colliders.len()).toBe(count);
});
