import { TrainingDummy } from '../../combat/dummy/TrainingDummy';
import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, it } from 'vitest';
import { createSim } from '../../movement/testHarness';
import { fourAvatar } from './definition';

beforeAll(async () => { await RAPIER.init(); });

it('places solid Earth cover, shoves it farther away and removes it on respawn', () => {
  const sim = createSim({ def: fourAvatar });
  const tap = (button: 'ability.d4' | 'ability.primary' | 'ability.secondary') => {
    sim.hold(button);
    sim.step();
    sim.release(button);
    sim.run(0.05);
  };
  for (let index = 0; index < 3; index++) tap('ability.d4');
  tap('ability.secondary');
  const aim = sim.fighter.aim;
  expect(aim.collider).not.toBeNull();
  const placed = aim.distance;
  tap('ability.primary');
  expect(aim.distance).toBeGreaterThan(placed + 3.5);
  expect(sim.projectiles.all.some((shot) => shot.alive)).toBe(false);
  sim.fighter.respawn();
  sim.step();
  expect(aim.collider).toBeNull();
});

it('keeps the Earth wall through a cycle and moves it the shorter Air distance', () => {
  const sim = createSim({ def: fourAvatar });
  const tap = (button: 'ability.d4' | 'ability.primary' | 'ability.secondary') => {
    sim.hold(button);
    sim.step();
    sim.release(button);
    sim.run(0.05);
  };
  for (let index = 0; index < 3; index++) tap('ability.d4');
  tap('ability.secondary');
  const aim = sim.fighter.aim;
  const before = aim.distance;
  const handle = aim.collider;
  tap('ability.d4');
  tap('ability.primary');
  expect(aim.collider).toBe(handle);
  expect(aim.distance - before).toBeCloseTo(1.5, 1);
});

it('pushes an enemy struck by the end of a wall during a side-on shove', () => {
  const sim = createSim({ def: fourAvatar });
  const tap = (button: 'ability.d4' | 'ability.primary' | 'ability.secondary') => {
    sim.hold(button);
    sim.step();
    sim.release(button);
    sim.run(0.05);
  };
  for (let index = 0; index < 3; index++) tap('ability.d4');
  tap('ability.secondary');
  const enemy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning,
    sim.events, { position: [3, 0, -3.4], yawDeg: 0 });
  sim.combat.add(enemy);
  sim.physics.step();
  sim.look.yaw = -Math.PI / 2;
  sim.place(-5, 0, -3.4);
  tap('ability.primary');
  expect(enemy.velocity.x).toBeGreaterThan(0);
  expect(enemy.percent).toBe(0);
});
