import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, it } from 'vitest';
import { createSim } from '../../movement/testHarness';
import type { AbilitySlot } from '../types';
import { mman } from './definition';

beforeAll(async () => { await RAPIER.init(); });

function setup() {
  const sim = createSim({ def: mman });
  sim.place(0, 0, 0);
  return sim;
}

it('registers neither core roll', () => {
  const { motor } = setup();
  expect(motor.state('roll')).toBeUndefined();
  expect(motor.state('airRoll')).toBeUndefined();
});

it('gives the dodge tap to his own dodge, on the ground and in the air', () => {
  for (const airborne of [false, true]) {
    const sim = setup();
    if (airborne) sim.motor.teleport(sim.motor.position.clone().setY(6));
    sim.hold('sprintDodge');
    sim.step();
    sim.release('sprintDodge');
    sim.run(0.05);
    expect(sim.motor.stateId).toBe('mman.dodge');
  }
});

it('names every slot', () => {
  const slots: [AbilitySlot, string][] = [
    ['d1', 'Laser'], ['d2', 'Meteor'], ['d3', '—'], ['d4', 'Music'],
  ];
  const sim = setup();
  sim.step();
  for (const [slot, label] of slots) expect(sim.fighter.abilityStatus(slot)?.label).toBe(label);
});

it('tags music and names the other slots dead while it plays', () => {
  const sim = setup();
  const tags: string[] = [];
  sim.hold('ability.d4');
  sim.run(0.2);
  sim.fighter.statusTags(tags);
  expect(tags).toContain('MUSIC');
  for (const slot of ['primary', 'secondary', 'd1', 'd2', 'd3'] as const) {
    expect(sim.fighter.abilityStatus(slot)?.label).toBe('—');
  }
  expect(sim.fighter.abilityStatus('d4')!.timer).toBeGreaterThan(5);
});
