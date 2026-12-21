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

it('leaves a dodge tap buffered for the dodge passive, on the ground and in the air', () => {
  for (const airborne of [false, true]) {
    const sim = setup();
    if (airborne) sim.motor.teleport(sim.motor.position.clone().setY(6));
    sim.hold('sprintDodge');
    sim.step();
    sim.release('sprintDodge');
    sim.run(0.05);
    expect(sim.motor.stateId).toBe(airborne ? 'air' : 'ground');
    expect(sim.fighter.intents.consume('dodge', 0.15)).toBe(true);
  }
});

it('names every slot and does nothing when it is pressed', () => {
  const slots: [AbilitySlot, string][] = [
    ['primary', 'Punch'], ['secondary', 'Zoom'], ['d1', 'Laser'], ['d2', 'Meteor'],
    ['d3', 'Sky Breaker'], ['d4', 'Music'],
  ];
  const sim = setup();
  for (const [slot, label] of slots) {
    expect(sim.fighter.abilityStatus(slot)?.label).toBe(label);
    sim.hold(`ability.${slot}`);
    sim.run(0.3, () => {
      expect(sim.motor.stateId).toBe('ground');
      expect(sim.motor.velocity.length()).toBeLessThan(0.01);
    });
    sim.release(`ability.${slot}`);
    sim.step();
  }
});
