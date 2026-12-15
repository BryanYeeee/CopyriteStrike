import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { Telemetry } from '../debug/Telemetry';
import { createSim } from './testHarness';

beforeAll(async () => {
  await RAPIER.init();
});

type Sim = ReturnType<typeof createSim>;

function running() {
  const sim = createSim();
  sim.place(0, 0, 0);
  sim.hold('move.forward');
  sim.run(0.5);
  return sim;
}

/** A Shift tap: pressed and released well inside the tap threshold. */
function tap(sim: Sim) {
  sim.hold('sprintDodge');
  sim.run(0.05);
  sim.release('sprintDodge');
  sim.step();
}

describe('roll', () => {
  it('rolls on release of a tap, about 4.5 m, and flows back into running', () => {
    const sim = running();
    const telemetry = new Telemetry();
    telemetry.listen(sim.events);
    const sample = () => telemetry.sample(sim.motor.snapshot, sim.motor.simTime);
    sim.hold('sprintDodge');
    sim.run(0.05, sample);
    expect(sim.motor.stateId).toBe('ground');
    sim.release('sprintDodge');
    let slowest = Infinity;
    let fastest = 0;
    sim.run(0.8, () => {
      sample();
      slowest = Math.min(slowest, sim.speed());
      fastest = Math.max(fastest, sim.speed());
    });
    expect(fastest).toBeCloseTo(14, 0);
    expect(slowest).toBeGreaterThan(8.9);
    expect(sim.motor.stateId).toBe('ground');
    expect(telemetry.roll.distance).toBeGreaterThan(4);
    expect(telemetry.roll.distance).toBeLessThan(5);
  });

  it('never rolls when Shift is held to sprint', () => {
    const sim = running();
    let rolled = false;
    sim.events.on('movement:rollStarted', () => (rolled = true));
    sim.hold('sprintDodge');
    sim.run(0.6);
    sim.release('sprintDodge');
    sim.run(0.5);
    expect(rolled).toBe(false);
  });

  it('waits for its recovery before rolling again', () => {
    const sim = running();
    sim.store.set('spidass.roll', 'rollRecoveryTime', 1);
    let rolls = 0;
    sim.events.on('movement:rollStarted', () => rolls++);
    tap(sim);
    sim.run(0.5);
    tap(sim);
    expect(rolls).toBe(1);
    sim.run(1);
    tap(sim);
    expect(rolls).toBe(2);
  });

  it('can be jump-cancelled only late in the roll', () => {
    const sim = running();
    tap(sim);
    sim.hold('jump');
    sim.run(0.05);
    expect(sim.motor.stateId).toBe('roll');
    sim.release('jump');
    sim.run(0.2);
    sim.hold('jump');
    sim.step();
    expect(sim.motor.stateId).toBe('air');
    expect(sim.motor.velocity.y).toBeGreaterThan(13);
  });

  it('rolls on landing when tapped in the air', () => {
    const sim = running();
    expect(sim.store.set('input', 'actionBufferTime', 0.3)).toBe(true);
    sim.hold('jump');
    sim.run(0.7);
    sim.release('jump');
    tap(sim);
    expect(sim.motor.stateId).toBe('air');
    sim.run(0.25);
    expect(sim.motor.stateId).toBe('roll');
  });

  it('starts from a slide', () => {
    const sim = running();
    sim.hold('slide');
    sim.run(0.1);
    expect(sim.motor.stateId).toBe('slide');
    tap(sim);
    expect(sim.motor.stateId).toBe('roll');
  });
});
