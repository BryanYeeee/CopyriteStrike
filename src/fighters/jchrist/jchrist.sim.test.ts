import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { registerCommonSections } from '../../config/sections';
import { TuningStore } from '../../config/TuningStore';
import { EventBus } from '../../core/EventBus';
import type { GameEvents } from '../../core/events';
import { createMotor } from '../createFighter';
import { createSim } from '../../movement/testHarness';
import { PhysicsWorld } from '../../physics/PhysicsWorld';
import { spidass } from '../spidass/definition';
import { jchrist } from './definition';

beforeAll(async () => {
  await RAPIER.init();
});

/** One ground jump on the flat: the highest point and the seconds in the air. */
function jumpOf(def: typeof spidass) {
  const sim = createSim({ def });
  sim.place(0, 0, 0);
  let peak = 0;
  let airborne = 0;
  sim.hold('jump');
  sim.run(0.05);
  for (let i = 0; i < 400 && (i === 0 || !sim.motor.snapshot.grounded); i++) {
    sim.step();
    peak = Math.max(peak, sim.motor.position.y);
    airborne += 1 / 60;
    if (i === 3) sim.release('jump');
  }
  return { peak, airborne };
}

describe('J Christ on the motor', () => {
  it('jumps higher and stays up longer than Spidass', () => {
    const j = jumpOf(jchrist);
    const s = jumpOf(spidass);
    expect(j.peak).toBeGreaterThan(s.peak);
    expect(j.airborne).toBeGreaterThan(s.airborne);
  });

  it('peaks at about 3.6 m with the held jump, and is slower on the ground', () => {
    const sim = createSim({ def: jchrist });
    sim.place(0, 0, 0);
    sim.hold('jump');
    let peak = 0;
    sim.run(1.2, () => (peak = Math.max(peak, sim.motor.position.y)));
    expect(peak).toBeGreaterThan(3.3);
    expect(peak).toBeLessThan(3.8);
    expect(sim.motor.tuning.ground.runSpeed).toBeLessThan(spidass.tuning!.ground!.runSpeed!);
  });

  it("leaves Spidass's sections alone when both are loaded", () => {
    const events = new EventBus<GameEvents>();
    const store = new TuningStore({ events });
    const common = registerCommonSections(store, { debugUrl: false });
    const physics = new PhysicsWorld();
    const services = { store, physics, events, input: common.input };
    const s = createMotor(spidass, services);
    const j = createMotor(jchrist, services);
    expect(s.tuning.ground.runSpeed).toBe(spidass.tuning!.ground!.runSpeed);
    expect(s.tuning.air.gravity).toBe(18);
    expect(j.tuning.ground.runSpeed).toBe(7.5);
    expect(j.tuning.air.gravity).toBe(14);
    expect(s.tuning.ground).not.toBe(j.tuning.ground);
    expect(store.sections({ owner: 'spidass' }).map((x) => x.key)).toContain('spidass.air');
    expect(store.sections({ owner: 'jchrist' }).map((x) => x.key)).toContain('jchrist.air');
    store.set('jchrist.air', 'gravity', 20);
    expect(s.tuning.air.gravity).toBe(18);
  });
});
