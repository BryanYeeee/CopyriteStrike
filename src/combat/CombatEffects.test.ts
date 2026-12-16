import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { createSim } from '../movement/testHarness';
import { TrainingDummy } from './dummy/TrainingDummy';

beforeAll(async () => { await RAPIER.init(); });

function setup() {
  const sim = createSim();
  const target = new TrainingDummy(
    sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events,
    { position: [0, 0, -8], yawDeg: 0 },
  );
  sim.combat.add(target);
  return { ...sim, target };
}

it('applies outgoing boost before a depleting buffer, then clamps healing', () => {
  const { combat, fighter, target } = setup();
  combat.applyEffect(fighter.id, fighter.id, { kind: 'damageBoost', magnitude: 0.25, duration: 2 });
  combat.applyEffect(target.id, target.id, { kind: 'damageBuffer', magnitude: 12, duration: 2 });
  const velocity = target.velocity.clone();
  expect(combat.damagePercent(target, 8, fighter.id, 'test')).toBe(0);
  expect(combat.damagePercent(target, 8, fighter.id, 'test')).toBe(8);
  expect(target.velocity.equals(velocity)).toBe(true);
  expect(combat.heal(target, 10, fighter.id)).toBe(8);
  expect(target.percent).toBe(0);
});

it('preserves periodic cadence on refresh and clears source effects on removal', () => {
  const { combat, fighter, target } = setup();
  const burn = { kind: 'burn', magnitude: 2, duration: 2, interval: 0.5 } as const;
  combat.applyEffect(target.id, fighter.id, burn);
  combat.tickEffects(0.25);
  combat.applyEffect(target.id, fighter.id, burn);
  combat.tickEffects(0.25);
  expect(target.percent).toBe(2);
  expect(target.velocity.equals(new Vector3())).toBe(true);
  combat.remove(fighter);
  combat.tickEffects(1);
  expect(target.percent).toBe(2);
  expect(combat.effectsFor(target.id).burn).toBe(0);
});

it('refreshes root independently of slow and expires at the duration', () => {
  const { combat, fighter, target } = setup();
  combat.applyEffect(target.id, fighter.id, { kind: 'slow', magnitude: 0.25, duration: 2 });
  combat.applyEffect(target.id, fighter.id, { kind: 'root', magnitude: 1, duration: 0.5 });
  combat.tickEffects(0.5);
  expect(combat.effectsFor(target.id).root).toBe(0);
  expect(combat.effectsFor(target.id).slow).toBe(0.25);
});

it('holds an airborne fighter still, preserving a longer root across brief refreshes', () => {
  const sim = setup();
  sim.place(0, 12, 0);
  const start = sim.motor.position.clone();
  const root = (duration: number) => sim.combat.applyEffect(sim.fighter.id, sim.target.id,
    { kind: 'root', magnitude: 1, duration });
  root(0.5);
  sim.hold('move.forward', 'jump');
  sim.run(0.1);
  root(0.02);
  sim.run(0.3);
  expect(sim.motor.position.distanceTo(start)).toBeLessThan(0.001);
  sim.run(0.3);
  expect(sim.motor.position.y).toBeLessThan(start.y);
  expect(sim.motor.position.z).toBeLessThan(start.z);
});
