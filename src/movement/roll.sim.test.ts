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
  it('rolls on release of a tap, about 7 m, and flows back into running', () => {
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
    const { rollSpeed } = sim.motor.tuning.roll;
    expect(fastest).toBeCloseTo(rollSpeed, 0);
    expect(slowest).toBeGreaterThan(sim.motor.tuning.ground.runSpeed - 0.1);
    expect(sim.motor.stateId).toBe('ground');
    expect(telemetry.roll.distance).toBeGreaterThan(6.5);
    expect(telemetry.roll.distance).toBeLessThan(8.5);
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
    sim.store.set('spidass.roll', 'rollDuration', 0.4); // long enough for an early press to expire
    tap(sim);
    sim.hold('jump');
    sim.run(0.05);
    expect(sim.motor.stateId).toBe('roll');
    sim.release('jump');
    sim.run(0.2);
    sim.hold('jump');
    sim.step();
    expect(sim.motor.stateId).toBe('air');
    expect(sim.motor.velocity.y).toBeGreaterThan(sim.motor.tuning.air.jumpVelocity - 1);
  });

  it('rolls on landing when tapped with no air roll left', () => {
    const sim = running();
    sim.store.set('spidass.roll', 'maxAirRolls', 0);
    expect(sim.store.set('input', 'actionBufferTime', 0.3)).toBe(true);
    sim.hold('jump');
    sim.run(0.2);
    sim.release('jump');
    sim.motor.airRollsLeft = 0;
    while (sim.motor.velocity.y > 0 || sim.motor.position.y > 1) sim.step();
    tap(sim);
    expect(sim.motor.stateId).toBe('air');
    for (let i = 0; i < 30 && sim.motor.stateId === 'air'; i++) sim.step();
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
