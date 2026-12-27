import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { TrainingDummy } from '../../../combat/dummy/TrainingDummy';
import type { GameEvents } from '../../../core/events';
import { box, createSim, testLevel } from '../../../movement/testHarness';
import type { Solid } from '../../../world/levelTypes';
import { fnj } from '../definition';

beforeAll(async () => { await RAPIER.init(); });

function setup(solids: Solid[] = []) {
  const sim = createSim({ def: fnj, level: testLevel(solids) });
  sim.place(0, 0, 0);
  const hits: GameEvents['combat:hit'][] = [];
  sim.events.on('combat:hit', (e) => hits.push({ ...e }));
  const enemy = (id: string, x: number, z: number, teamId = 'enemy') => sim.combat.add(new TrainingDummy(
    sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events, { position: [x, 0, z], yawDeg: 180 }, { id, teamId }));
  for (let i = 0; i < 2; i++) {
    sim.hold('ability.d2');
    sim.step();
    sim.release('ability.d2');
    sim.run(0.25);
  }
  const cleave = (hold: number) => {
    sim.hold('ability.secondary');
    sim.run(hold);
    sim.release('ability.secondary');
    sim.run(0.7);
  };
  return { sim, hits, enemy, cleave };
}

it('pops up everyone along the line once, and harder the longer it is held', () => {
  const quick = setup(), full = setup();
  for (const { enemy, cleave, hits } of [quick, full]) {
    enemy('near', 0, -2);
    enemy('far', 0.6, -5.5);
    enemy('aside', 3, -3);
    enemy('beyond', 0, -9);
    enemy('friend', 0, -3.5, 'player');
    cleave(hits === full.hits ? 1.2 : 0.05);
    expect(hits.map((h) => h.target)).toEqual(['near', 'far']);
  }
  expect(quick.hits[0]!.damage).toBeCloseTo(14);
  expect(full.hits[0]!.damage).toBeCloseTo(24);
  expect(quick.hits[0]!.launchSpeed).toBeCloseTo(14);
  expect(full.hits[0]!.launchSpeed).toBeCloseTo(19);
});

it('stops at a wall', () => {
  const { enemy, cleave, hits } = setup([box([0, 1.5, -3], [8, 3, 0.3])]);
  enemy('near', 0, -1.8);
  enemy('behind', 0, -4.5);
  cleave(0.4);
  expect(hits.map((h) => h.target)).toEqual(['near']);
});

it('makes LMB and both swaps wait, and is lost if he is launched', () => {
  const { sim, enemy, hits } = setup();
  enemy('a', 0, -2);
  sim.hold('ability.secondary');
  sim.run(0.5);
  sim.hold('ability.primary', 'ability.d1', 'ability.d2');
  sim.run(0.4);
  expect(hits).toEqual([]);
  expect(sim.fighter.form()).toBeNull();
  expect(sim.fighter.abilityStatus('d2')?.label).toBe('Demon sword');
  sim.fighter.launch(new Vector3(0, 2, 0), 0.2, 0);
  sim.releaseAll();
  sim.run(1);
  expect(hits.filter((h) => h.ability === 'fnj.cleave')).toEqual([]);
  expect(sim.fighter.abilityStatus('secondary')?.active).toBe(false);
});
