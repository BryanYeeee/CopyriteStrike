import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, it } from 'vitest';
import { TrainingDummy } from '../../combat/dummy/TrainingDummy';
import { createSim } from '../../movement/testHarness';
import { fourAvatar } from './definition';

beforeAll(async () => { await RAPIER.init(); });

it('applies the cast element to self and distant allies only', () => {
  const sim = createSim({ def: fourAvatar });
  const actor = (id: string, teamId?: string) => {
    const dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning,
      sim.events, { position: [0, 0, -180], yawDeg: 0 }, { id, teamId });
    sim.combat.add(dummy);
    return dummy;
  };
  const ally = actor('ally', sim.fighter.teamId);
  const enemy = actor('enemy', 'other');
  sim.hold('ability.d3');
  sim.step();
  expect(sim.combat.effectsFor(ally.id).speed).toBe(0.25);
  expect(sim.combat.effectsFor(sim.fighter.id).speed).toBe(0.25);
  expect(sim.combat.effectsFor(enemy.id).speed).toBe(0);
  sim.hold('ability.d4');
  sim.step();
  expect(sim.combat.effectsFor(ally.id).damageBoost).toBe(0);
  expect(sim.combat.effectsFor(ally.id).speed).toBe(0.25);
  sim.fighter.respawn();
  expect(sim.combat.effectsFor(ally.id).speed).toBe(0);
});

it('expires the reveal and clears it on respawn', () => {
  const sim = createSim({ def: fourAvatar });
  sim.hold('ability.d2');
  sim.step();
  expect(sim.fighter.revealsCombatants).toBe(true);
  sim.release('ability.d2');
  sim.run(6.1);
  expect(sim.fighter.revealsCombatants).toBe(false);
  sim.run(12);
  sim.hold('ability.d2');
  sim.step();
  expect(sim.fighter.revealsCombatants).toBe(true);
  sim.fighter.respawn();
  expect(sim.fighter.revealsCombatants).toBe(false);
});

it.each([
  [1, 'damageBoost', 0.25],
  [2, 'regen', 1.5],
  [3, 'damageBuffer', 12],
] as const)('grants the correct G44NG effect after %i element changes', (cycles, kind, value) => {
  const sim = createSim({ def: fourAvatar });
  for (let i = 0; i < cycles; i++) {
    sim.hold('ability.d4');
    sim.step();
    sim.release('ability.d4');
    sim.step();
  }
  sim.fighter.percent = 15;
  sim.hold('ability.d3');
  sim.step();
  expect(sim.combat.effectsFor(sim.fighter.id)[kind]).toBe(value);
  sim.run(1);
  expect(sim.fighter.percent).toBe(kind === 'regen' ? 12 : 15);
});
