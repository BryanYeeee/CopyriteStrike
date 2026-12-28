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

it('ticks a curse by the stack and adds to every launch but an exact one', () => {
  const { combat, combatTuning, fighter, target } = setup();
  const speeds: number[] = [];
  target.launch = (velocity) => { speeds.push(velocity.length()); };
  const poke = { damage: 0, baseKnockback: 10, knockbackGrowth: 0, launchAngle: 30 };
  const strike = (fixedLaunch?: number) => combat.dealHit(target, { ...poke, fixedLaunch }, new Vector3(0, 0, -1), 'anyone', 'test', target.position);
  strike();
  strike(12);
  combat.applyEffect(target.id, fighter.id, { kind: 'curse', magnitude: 4, duration: 1, interval: 0.5 });
  strike();
  strike(12);
  expect(speeds[2]).toBeCloseTo(speeds[0]! * (1 + 4 * combatTuning.curseKnockback));
  expect(speeds[1]).toBeCloseTo(12);
  expect(speeds[3]).toBeCloseTo(12);
  combat.tickEffects(0.5);
  expect(target.percent).toBeCloseTo(4 * combatTuning.curseDamage);
  combat.tickEffects(0.5);
  combat.tickEffects(1);
  expect(target.percent).toBeCloseTo(8 * combatTuning.curseDamage);
  expect(combat.effectsFor(target.id).curse).toBe(0);
  strike();
  expect(speeds[4]).toBeCloseTo(speeds[0]!);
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
