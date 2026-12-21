import RAPIER from '@dimforge/rapier3d-compat';
import { Scene } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { listFighters } from '../../fighters/registry';
import { createSim, testLevel } from '../../movement/testHarness';
import { createApproach } from './approach';
import { CREST, TOP } from './summitPath';
import { SUMMIT } from './weathertop';
import { EAST, key } from './grid';
import type { TileData } from './route';

beforeAll(async () => {
  await RAPIER.init();
});

const tiles = Object.values(
  import.meta.glob<TileData>('../../../public/world/approach/*.json', { eager: true, import: 'default' }),
);
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

it.each(listFighters())(
  'lets $id follow the uphill path, cross the arena and walk back to the valley',
  async (def) => {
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
    const initial = [physics.raw.colliders.len(), anchors.all.length];
    const pos = fighter.position,
      last = pos.clone();
    world.jump(pos);
    await arrive();
    expect(anchors.all.some((a) => a.position.x > SUMMIT.x)).toBe(true);
    sim.hold('move.forward');
    // Include an off-centre pass across the larger floor, then descend near the path edge.
    for (const [x, y, z] of [
      [(EAST + CREST) / 2, TOP / 2, 100],
      [SUMMIT.x, SUMMIT.y, 100],
      [SUMMIT.x + 35, SUMMIT.y, 100],
      [SUMMIT.x, SUMMIT.y, 132],
      [SUMMIT.x - 36, SUMMIT.y, 105],
      [490, 0, 105],
    ]) {
      let ticks = 0;
      while (Math.hypot(pos.x - x, pos.z - z) > 1.2 && ticks++ < 1800) {
        if (ticks % 16 === 0) world.update(pos, 1 / 8);
        sim.look.yaw = Math.atan2(pos.x - x, pos.z - z);
        last.copy(pos);
        sim.step();
        if (!world.travel.canCross(last, pos, fighter.radius)) throw Error('Blocked at ' + pos.toArray());
      }
      expect(ticks, 'Stuck at ' + pos.toArray()).toBeLessThan(1800);
      expect(Math.abs(pos.y - y)).toBeLessThan(0.8);
    }
    sim.releaseAll();
    world.jump(pos);
    await arrive();
    expect([physics.raw.colliders.len(), anchors.all.length]).toEqual(initial);
    world.travel.dispose();
  },
  15000,
);
