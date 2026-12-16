import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { createSim } from '../movement/testHarness';
import { areAllies, createCombatHit } from './CombatWorld';
import { testHit } from './debugHits';

beforeAll(async () => { await RAPIER.init(); });

it('registers the player and excludes its capsule from its own sweeps', () => {
  const sim = createSim();
  const { fighter, combat } = sim;
  const from = fighter.position.clone().add(new Vector3(0, 1, 3));
  const to = from.clone().add(new Vector3(0, 0, -6));
  expect(combat.get(fighter.id)).toBe(fighter);
  expect(combat.sweep(from, to, 0.1, '', createCombatHit())).toBe(true);
  expect(combat.sweep(from, to, 0.1, fighter.id, createCombatHit())).toBe(false);
  expect(() => combat.add(fighter)).toThrow(/Duplicate combatant/);
  fighter.dispose();
  expect(combat.get(fighter.id)).toBeUndefined();
});

it('launches the controlled fighter through the motor and clears combat state on reset', () => {
  const sim = createSim();
  const { fighter, combat, combatTuning } = sim;
  sim.run(0.3);
  testHit(combat, fighter, fighter.position.clone().add(new Vector3(0, 0, 2)), combatTuning);
  expect(fighter.percent).toBe(combatTuning.testDamage);
  sim.hold('jump', 'ability.primary');
  sim.run(0.15);
  expect(fighter.position.y).toBeGreaterThan(0.2);
  expect(fighter.position.z).toBeLessThan(-0.2);
  expect(sim.projectiles.all.some((shot) => shot.alive)).toBe(false);
  fighter.respawn();
  expect(fighter.percent).toBe(0);
  expect(fighter.velocity.length()).toBe(0);
});

it('uses explicit teams and lets a reel move the controlled fighter', () => {
  const sim = createSim();
  const { fighter } = sim;
  const ally = { ...fighter, id: 'ally', teamId: fighter.teamId };
  expect(areAllies(fighter, ally)).toBe(true);
  expect(areAllies(fighter, { ...ally, teamId: 'opposition' })).toBe(false);
  fighter.reel = { point: new Vector3(0, 0, -3), speed: 10, popUp: 3, stun: 0.2, timeLeft: 1 };
  sim.run(0.4);
  expect(fighter.reel).toBeNull();
  expect(fighter.position.z).toBeCloseTo(-3, 1);
});

it('adds a sustained push to the controlled fighter without starting a hit reaction', () => {
  const sim = createSim();
  const { fighter, motor } = sim;
  sim.run(0.3);
  fighter.push(new Vector3(2, 0, 0));
  sim.step();
  expect(motor.snapshot.grounded).toBe(true);
  expect(fighter.velocity.x).toBeGreaterThan(0);

  fighter.push(new Vector3(0, 5, 0));
  sim.step();
  expect(motor.stateId).toBe('air');
  expect(fighter.position.y).toBeGreaterThan(0.05);
  expect(fighter.hitstun).toBe(0);
  expect(fighter.percent).toBe(0);
});
