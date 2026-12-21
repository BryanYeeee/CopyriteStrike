import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { PhysicsWorld } from '../../physics/PhysicsWorld';
import { createStream } from './stream';
import { Travel } from './travel';
import type { Tile } from './grid';

beforeAll(async () => {
  await RAPIER.init();
});
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
function fixture() {
  let failed = true;
  const stream = createStream(async (tile: Tile) => {
    if (failed && tile.x === -2) throw Error('offline');
    const x = tile.x * 200,
      z = tile.z * 200;
    return {
      tile,
      positions: [x, 0, z, x, 0, z + 200, x + 200, 0, z + 200, x + 200, 0, z],
      indices: [0, 1, 2, 0, 2, 3],
    };
  });
  const travel = new Travel(stream, new PhysicsWorld());
  return {
    travel,
    recover: () => {
      failed = false;
      travel.retry();
    },
  };
}

it('keeps old ground until the destination is safe and supports retry and cancellation', async () => {
  const { travel, recover } = fixture();
  const start = { x: -2, z: 0 },
    gate = { x: 2, z: 0 };
  const p = new Vector3();
  travel.requestTravel(start);
  await settle();
  expect(travel.update(p)).toBeNull();
  expect(travel.failed).toBe(true);
  recover();
  await settle();
  const spawn = travel.update(p)!;
  expect(spawn.x).toBe(-300);
  travel.requestTravel(gate);
  expect(travel.update(spawn)).toBeNull();
  expect(travel.canEnter(start)).toBe(true);
  travel.cancel();
  expect(travel.pending).toBe(false);
  travel.requestTravel(gate);
  await settle();
  const arrival = travel.update(spawn)!;
  expect(arrival.x).toBeGreaterThan(400);
  expect(travel.canEnter(start)).toBe(false);
  travel.requestTravel(start);
  await settle();
  expect(travel.update(arrival)).toEqual(spawn);
});

it('guards the entire capsule at seams and the outer world edge', async () => {
  const { travel } = fixture();
  travel.requestTravel({ x: 0, z: 0 });
  await settle();
  const spawn = travel.update(new Vector3())!;
  const p = new Vector3(199, 0, 100),
    end = new Vector3(199.9, 0, 100);
  expect(travel.canCross(p, end, 0.4)).toBe(false);
  for (let i = 0; i < 10; i++) travel.update(spawn);
  expect(travel.canCross(p, end, 0.4)).toBe(true);
  expect(travel.canCross(p, new Vector3(800, 0, 200), 0.4)).toBe(false);
  expect(travel.canCross(spawn, new Vector3(100, 800, 10), 0.4)).toBe(false);
  expect(travel.canCross(spawn, new Vector3(100, 800, 185), 0.4)).toBe(false);
  expect(travel.active).toBe(3);
  travel.dispose();
  expect(travel.active).toBe(0);
});

it('evicts a partial spawn tile when the ground query misses, then fetches a replacement', async () => {
  let partial = true;
  const stream = createStream(async (tile) => {
    const d = partial ? 20 : 200;
    return {
      tile,
      positions: [0, 0, 0, 0, 0, d, d, 0, d, d, 0, 0],
      indices: [0, 1, 2, 0, 2, 3],
    };
  });
  const travel = new Travel(stream, new PhysicsWorld());
  const p = new Vector3();
  travel.requestTravel({ x: 0, z: 0 });
  await settle();
  expect(travel.update(p)).toBeNull();
  expect(travel.failed).toBe(true);
  expect(travel.active).toBe(0);
  partial = false;
  travel.retry();
  await settle();
  expect(travel.update(p)?.x).toBe(100);
});

it('keeps retry available after releasing the stick and clears it on retreat', async () => {
  const { travel } = fixture();
  travel.requestTravel({ x: -1, z: 0 });
  await settle();
  const p = new Vector3(-199.5, 0, 100);
  travel.update(p);
  expect(travel.canCross(p, new Vector3(-199.8, 0, 100), 0.4)).toBe(false);
  expect(travel.canCross(p, p, 0.4)).toBe(true);
  expect(travel.failed).toBe(true);
  travel.canCross(p, new Vector3(-198, 0, 100), 0.4);
  expect(travel.failed).toBe(false);
});
