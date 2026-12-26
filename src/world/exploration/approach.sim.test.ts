import RAPIER from '@dimforge/rapier3d-compat';
import { Scene } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { listFighters } from '../../fighters/registry';
import { createSim, testLevel } from '../../movement/testHarness';
import { createApproach } from './approach';
import { bank, floorHeight, key } from './grid';
import type { TileData } from './route';

beforeAll(async () => {
  await RAPIER.init();
});

const tiles = Object.values(
  import.meta.glob<TileData>('../../../public/world/approach/*.json', { eager: true, import: 'default' }),
);
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

it.each(listFighters())('streams terrain beneath $id across travel and respawn', async (def) => {
  const level = testLevel([]);
  level.solids = [];
  const sim = createSim({ level, def });
  const { fighter, anchors, physics } = sim;
  const world = createApproach(
    new Scene(),
    physics,
    anchors,
    async (tile) => tiles.find((t) => key(t.tile) === key(tile))!,
  );
  expect(world.travel.pending).toBe(true);
  const arrive = async () => {
    await settle();
    const pos = world.update(fighter.position, 1 / 60);
    expect(pos).not.toBeNull();
    sim.place(pos!.x, pos!.y, pos!.z);
    for (let i = 0; i < 10; i++) world.update(fighter.position, 1 / 60);
    expect(fighter.grounded).toBe(true);
  };
  await arrive();
  expect(fighter.position.x).toBe(-300);
  const initial = anchors.all.length;
  expect(initial).toBeGreaterThan(0);
  const ridge = fighter.position.clone();
  sim.look.yaw = -Math.PI / 2;
  sim.hold('move.forward');
  sim.run(0.5);
  expect(fighter.position.x).toBeGreaterThan(-299);
  sim.releaseAll();
  world.jump(fighter.position);
  await arrive();
  expect(fighter.position.x).toBe(450);
  expect(anchors.all.some((a) => a.position.x < -200)).toBe(false);
  world.respawn();
  await arrive();
  expect(fighter.position.distanceTo(ridge)).toBeLessThan(0.2);
  expect(anchors.all.length).toBe(initial);
  // Drive each fighter into both wall planes without relying on the travel guard.
  for (const side of [-1, 1]) {
    const z = bank(-300, side) - side * 1.5;
    sim.place(-300, floorHeight(-300, z) + 1, z);
    sim.look.yaw = side === 1 ? Math.PI : 0;
    sim.hold('move.forward');
    sim.run(0.8);
    sim.releaseAll();
    expect(side * (fighter.position.z - bank(fighter.position.x, side))).toBeLessThan(0);
  }
  world.travel.dispose();
  expect(anchors.all.length).toBe(0);
});

it('can attach a web to the cliff at the ridge without a training target', async () => {
  const level = testLevel([]);
  level.solids = [];
  const sim = createSim({ level });
  const world = createApproach(
    new Scene(),
    sim.physics,
    sim.anchors,
    async (tile) => tiles.find((t) => key(t.tile) === key(tile))!,
  );
  await settle();
  const spawn = world.update(sim.motor.position, 0)!;
  sim.place(spawn.x, spawn.y, spawn.z);
  sim.look.yaw = -Math.PI / 2;
  sim.hold('ability.secondary');
  sim.run(0.12);
  expect(sim.motor.stateId).toBe('spidass.webSwing');
});
