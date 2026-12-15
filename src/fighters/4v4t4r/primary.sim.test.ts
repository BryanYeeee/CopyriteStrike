import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, it } from 'vitest';
import { TrainingDummy } from '../../combat/dummy/TrainingDummy';
import type { ActionId } from '../../input/actions';
import { createSim } from '../../movement/testHarness';
import { fourAvatar } from './definition';

beforeAll(async () => { await RAPIER.init(); });

function arena() {
  const sim = createSim({ def: fourAvatar });
  const target = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning,
    sim.events, { position: [0, 0, -8], yawDeg: 0 }, { id: 'target', teamId: 'enemy' });
  sim.combat.add(target);
  const tap = (action: ActionId) => {
    sim.hold(action);
    sim.step();
    sim.release(action);
    sim.step();
  };
  const cycle = (count = 1) => { for (let i = 0; i < count; i++) tap('ability.d4'); };
  return { sim, target, tap, cycle };
}

it('keeps the Fire kind after cycling and slows a burning target without damage', () => {
  const { sim, target, tap, cycle } = arena();
  cycle();
  tap('ability.primary');
  cycle();
  sim.run(0.2);
  expect(target.percent).toBe(13);
  expect(sim.combat.effectsFor(target.id).burn).toBeGreaterThan(0);
  tap('ability.primary');
  sim.run(0.2);
  expect(target.percent).toBe(13);
  expect(sim.combat.effectsFor(target.id).slow).toBe(0.25);
});

it('amplifies Air tap on a burning enemy and never damages on a held shove', () => {
  const { sim, target, tap } = arena();
  sim.combat.applyEffect(target.id, sim.fighter.id, { kind: 'burn', duration: 2, interval: 2, magnitude: 0.75 });
  tap('ability.primary');
  sim.run(0.2);
  expect(target.percent).toBe(6);
  sim.hold('ability.primary');
  sim.run(0.45);
  expect(target.percent).toBe(6);
});

it('releases one charged blast and cancels an old charge when cycling', () => {
  const { sim, target, cycle } = arena();
  cycle();
  sim.hold('ability.primary');
  sim.run(1.3);
  expect(sim.projectiles.all.some((p) => p.alive)).toBe(false);
  sim.release('ability.primary');
  sim.step();
  expect(sim.projectiles.all.filter((p) => p.alive).map((p) => p.power)).toEqual([1]);
  sim.run(0.3);
  expect(target.percent).toBeGreaterThan(20);
  expect(target.percent).toBeLessThanOrEqual(24);
  sim.hold('ability.primary');
  sim.run(0.3);
  cycle();
  sim.release('ability.primary');
  sim.step();
  expect(sim.projectiles.all.some((p) => p.alive)).toBe(false);
});
