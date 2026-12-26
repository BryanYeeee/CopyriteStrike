import { minasTirith } from './landmarks';
import RAPIER from '@dimforge/rapier3d-compat';
import { Scene } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { createSim, testLevel } from '../../movement/testHarness';
import { createApproach } from './approach';
import { key } from './grid';
import { LEVELS, RISE, STREET, TURN, terrace } from './cityLayout';
import type { TileData } from './route';

beforeAll(async () => {
  await RAPIER.init();
});

it('runs from the valley through the gate, up all seven levels and back without teleporting', async () => {
  const tiles = Object.values(
    import.meta.glob<TileData>('../../../public/world/approach/*.json', { eager: true, import: 'default' }),
  );
  const level = testLevel([]);
  level.solids = [];
  const sim = createSim({ level });
  const { physics, anchors, motor } = sim;
  const world = createApproach(
    new Scene(),
    physics,
    anchors,
    async (tile) => tiles.find((t) => key(t.tile) === key(tile))!,
    minasTirith,
  );
  const pos = motor.position;
  const arrive = async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    const spawn = world.update(pos, 0)!;
    sim.place(spawn.x, spawn.y, spawn.z);
    for (let i = 0; i < 10; i++) world.update(pos, 1 / 60);
  };
  await arrive();
  const count = physics.raw.colliders.len(),
    initial = anchors.all.length;
  world.jump(pos);
  await arrive();
  expect(anchors.all.some((a) => a.position.x > 700)).toBe(true);
  const route = [[450, STREET, 0]];
  for (let i = 0; i < LEVELS; i++) {
    const { x, y, entryZ, rampX, exitZ, up } = terrace(i);
    route.push([x + 15, entryZ, y]);
    if (i === LEVELS - 1) {
      route.push([x + 15, STREET - 4, y]);
      break;
    }
    const start = STREET - up * TURN;
    if (!i) route.push([x + 15, start, y]);
    route.push([rampX, start, y], [rampX, exitZ, y + RISE]);
  }
  route.push(...route.slice(0, -1).reverse());
  const last = pos.clone();
  sim.hold('move.forward');
  for (const [x, z, y] of route) {
    let ticks = 0;
    while (Math.hypot(x - pos.x, z - pos.z) > 1.25 && ticks++ < 1800) {
      if (ticks % 16 === 0) world.update(pos, 1 / 8);
      sim.look.yaw = Math.atan2(pos.x - x, pos.z - z);
      last.copy(pos);
      sim.step();
      if (!world.travel.canCross(last, pos, sim.fighter.radius)) throw Error('Blocked at ' + pos.toArray());
    }
    expect(ticks, 'Stuck at ' + pos.toArray() + ' en route to ' + [x, y, z]).toBeLessThan(1800);
    expect(Math.abs(pos.y - y), 'Height at ' + pos.toArray()).toBeLessThan(0.8);
  }
  sim.releaseAll();
  world.jump(pos);
  await arrive();
  expect(physics.raw.colliders.len()).toBe(count);
  expect(anchors.all.length).toBe(initial);
  world.travel.dispose();
}, 20000);
