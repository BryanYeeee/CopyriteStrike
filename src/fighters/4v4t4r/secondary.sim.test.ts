import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, it } from 'vitest';
import { TrainingDummy } from '../../combat/dummy/TrainingDummy';
import { createSim } from '../../movement/testHarness';
import { fourAvatar } from './definition';

beforeAll(async () => { await RAPIER.init(); });

function tap(sim: ReturnType<typeof createSim>, action: 'ability.d4' | 'ability.secondary') {
  sim.hold(action);
  sim.step();
  sim.release(action);
  sim.step();
}

it('heals a visible ally and does not self-heal on an empty held aim', () => {
  const sim = createSim({ def: fourAvatar });
  const ally = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning,
    sim.events, { position: [0, 0, -8], yawDeg: 0 }, { id: 'ally', teamId: sim.fighter.teamId });
  sim.combat.add(ally);
  ally.percent = 30;
  sim.fighter.percent = 20;
  tap(sim, 'ability.d4');
  tap(sim, 'ability.d4');
  tap(sim, 'ability.secondary');
  expect(ally.percent).toBe(25);
  expect(sim.fighter.percent).toBe(20);
  sim.look.yaw = Math.PI;
  sim.hold('ability.secondary');
  sim.run(0.8);
  sim.release('ability.secondary');
  sim.step();
  expect(sim.fighter.percent).toBe(20);
});

it('blocks sight through a Fire ring, damages only the enemy shell and expires', () => {
  const sim = createSim({ def: fourAvatar });
  const actor = (id: string, teamId: string, x: number, z = -2.8) => new TrainingDummy(
    sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events,
    { position: [x, 0, z], yawDeg: 0 }, { id, teamId },
  );
  const enemy = actor('enemy', 'other', 0);
  const ally = actor('ally', sim.fighter.teamId!, 0.35);
  sim.combat.add(enemy);
  sim.combat.add(ally);
  tap(sim, 'ability.d4');
  tap(sim, 'ability.secondary');
  sim.run(0.15);
  expect(enemy.percent).toBeGreaterThanOrEqual(2);
  expect(ally.percent).toBe(0);
  expect(sim.fighter.percent).toBe(0);
  sim.combat.remove(enemy);
  sim.combat.remove(ally);
  const beyond = actor('beyond', 'other', 0, -6);
  sim.combat.add(beyond);
  sim.step();
  expect(sim.fighter.aim.target).toBeNull();
  expect(sim.fighter.aim.distance).toBeLessThan(2.8);
  sim.run(3);
  expect(sim.fighter.aim.target?.id).toBe(beyond.id);
});

it('does not grant extra heal pulses from repeatedly reacquiring an ally while held', () => {
  const sim = createSim({ def: fourAvatar });
  const ally = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning,
    sim.events, { position: [0, 0, -8], yawDeg: 0 }, { id: 'ally', teamId: sim.fighter.teamId });
  sim.combat.add(ally);
  ally.percent = 50;
  tap(sim, 'ability.d4');
  tap(sim, 'ability.d4');
  sim.hold('ability.secondary');
  sim.run(0.2);
  expect(ally.percent).toBe(48);
  for (let i = 0; i < 6; i++) {
    sim.look.yaw = Math.PI;
    sim.step();
    sim.look.yaw = 0;
    sim.step();
  }
  expect(ally.percent).toBe(48);
});
