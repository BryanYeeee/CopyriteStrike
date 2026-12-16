import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { createSim } from '../../movement/testHarness';
import { findFighter } from '../registry';
import type { ElementSelection } from './ElementSelection';

beforeAll(async () => { await RAPIER.init(); });

function setup() {
  const def = findFighter('4v4t4r');
  const sim = createSim({ def });
  sim.step();
  const element = sim.fighter.abilityModules.find((m) => m.id === '4v4t4r.element') as ElementSelection;
  const swap = (reverse = false) => {
    if (reverse) sim.hold('slide');
    sim.hold('ability.d1');
    sim.step();
    sim.releaseAll();
    sim.step();
  };
  return { def, sim, element, swap };
}

describe('element cycle', () => {
  it('spawns in Air and steps Air, Water, Earth, Fire', () => {
    const { def, element, swap } = setup();
    expect(def.displayName).toBe('4V4T4R');
    const seen = [element.element];
    for (let i = 0; i < 4; i++) { swap(); seen.push(element.element); }
    expect(seen).toEqual(['air', 'water', 'earth', 'fire', 'air']);
  });

  it.each([false, true])('steps backward with the slide action held (airborne %s)', (airborne) => {
    const { sim, element, swap } = setup();
    sim.place(0, airborne ? 80 : 0, 0);
    expect(sim.motor.snapshot.grounded).toBe(!airborne);
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) { swap(true); seen.push(element.element); }
    expect(seen).toEqual(['fire', 'earth', 'water', 'air']);
  });

  it('still starts a slide on the same Ctrl+1', () => {
    const { sim, element } = setup();
    sim.place(0, 0, 0);
    sim.hold('move.forward');
    sim.run(0.6);
    sim.hold('slide', 'ability.d1');
    sim.step();
    expect(element.element).toBe('fire');
    expect(sim.motor.stateId).toBe('slide');
  });

  it('changes the live profile on the press tick, with each element speeds and jumps', () => {
    const { sim, swap } = setup();
    expect(sim.motor.tuning.ground.runSpeed).toBeCloseTo(9.2);
    expect(sim.motor.tuning.ground.sprintSpeed).toBeCloseTo(24);
    expect(sim.motor.tuning.air.jumpVelocity).toBeCloseTo(11.25);
    sim.hold('ability.d1');
    sim.step();
    expect(sim.motor.tuning.ground.runSpeed).toBe(8);
    expect(sim.motor.tuning.ground.sprintSpeed).toBe(16);
    const waterFriction = sim.motor.tuning.slide.slideFriction;
    sim.releaseAll();
    swap();
    expect(sim.motor.tuning.ground.runSpeed).toBeCloseTo(6.8);
    expect(sim.motor.tuning.ground.sprintSpeed).toBeCloseTo(13.6);
    expect(sim.motor.tuning.slide.slideFriction).toBeGreaterThan(waterFriction);
    swap();
    expect(sim.motor.tuning.ground.sprintSpeed).toBeCloseTo(22.4);
    expect(sim.motor.tuning.air.jumpVelocity).toBeCloseTo(7.65);
    expect(sim.motor.tuning.air.airJumpVelocity).toBeCloseTo(12.65);
    expect(sim.motor.tuning.slide.slideJumpVelocity).toBeCloseTo(7.65);
  });

  it('never refills movement budgets', () => {
    const { sim, swap } = setup();
    sim.place(0, 200, 0);
    sim.motor.airJumpsLeft = 1;
    sim.motor.airRollsLeft = 0;
    for (let i = 0; i < 4; i++) swap();
    expect(sim.motor.airJumpsLeft).toBe(1);
    expect(sim.motor.airRollsLeft).toBe(0);
    sim.motor.airJumpsLeft = 0;
    for (let i = 0; i < 4; i++) swap(true);
    expect(sim.motor.airJumpsLeft).toBe(0);
  });

  it('multiplies run and sprint by castSpeed for that tick only', () => {
    const { sim, element } = setup();
    element.slow(0.5);
    element.slow(0.8);
    expect(sim.motor.tuning.ground.runSpeed).toBeCloseTo(4.6);
    expect(sim.motor.tuning.air.jumpVelocity).toBeCloseTo(11.25);
    sim.step();
    expect(sim.motor.tuning.ground.runSpeed).toBeCloseTo(9.2);
  });

  it('reveals combatants from spawn and after a respawn', () => {
    const { sim, element, swap } = setup();
    expect(sim.fighter.revealsCombatants).toBe(true);
    swap();
    sim.fighter.respawn();
    sim.step();
    expect(sim.fighter.revealsCombatants).toBe(true);
    expect(element.element).toBe('air');
  });

  it('registers only the rework sections', () => {
    const { sim } = setup();
    const keys = sim.store.sections({ owner: '4v4t4r' }).map((s) => s.key);
    expect(keys).toContain('4v4t4r.elementMovement');
    expect(keys).toContain('4v4t4r.airKit');
    for (const gone of ['elements', 'defense', 'wall', 'technique', 'support']) {
      expect(keys).not.toContain(`4v4t4r.${gone}`);
    }
  });

  it('shows the four tray slots', () => {
    const { sim, swap } = setup();
    const labels = () => (['d1', 'd2', 'd3', 'd4'] as const).map((s) => sim.fighter.abilityStatus(s)!.label);
    expect(labels()).toEqual(['Air', 'Glide', 'Tailwind', 'Avatar State']);
    expect(sim.fighter.abilityStatus('primary')!.label).toBe('Wind Slash');
    swap();
    expect(labels()).toEqual(['Water', 'Bloodbend', 'Tide Ring', 'Avatar State']);
  });
});
