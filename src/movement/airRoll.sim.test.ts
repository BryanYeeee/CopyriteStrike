import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { spidass } from '../fighters/spidass/definition';
import { box, createSim, testLevel } from './testHarness';

beforeAll(async () => {
  await RAPIER.init();
});

type Sim = ReturnType<typeof createSim>;

/** High up with room to fall. */
function falling() {
  const sim = createSim();
  sim.motor.teleport(new Vector3(0, 30, 0));
  sim.step();
  return sim;
}

/** A Shift tap: the roll fires on release. */
function tap(sim: Sim) {
  sim.hold('sprintDodge');
  sim.run(0.05);
  sim.release('sprintDodge');
  sim.step();
}

describe('air roll', () => {
  it('bursts along the input and pushes down', () => {
    const sim = falling();
    let dirs = 0;
    sim.events.on('movement:airRolled', ({ dir }) => (dirs += dir.x));
    sim.hold('move.right');
    tap(sim);
    const { airRollSpeed, airRollDownSpeed } = sim.motor.tuning.roll;
    expect(sim.motor.stateId).toBe('airRoll');
    expect(sim.motor.velocity.y).toBeLessThanOrEqual(-airRollDownSpeed);
    expect(sim.speed()).toBeGreaterThanOrEqual(airRollSpeed - 1e-6);
    expect(dirs).toBeCloseTo(1, 3);
    sim.run(sim.motor.tuning.roll.airRollDuration + 0.05);
    expect(sim.motor.stateId).toBe('air');
  });

  it('works once per airtime and refills on landing', () => {
    const sim = falling();
    let rolls = 0;
    sim.events.on('movement:airRolled', () => rolls++);
    tap(sim);
    sim.run(0.3);
    tap(sim);
    expect(rolls).toBe(1);
    expect(sim.motor.airRollsLeft).toBe(0);
    sim.run(3);
    expect(sim.motor.stateId).toBe('ground');
    expect(sim.motor.airRollsLeft).toBe(1);
  });

  it('turns into a ground roll when it lands mid-roll', () => {
    const sim = createSim();
    sim.motor.teleport(new Vector3(0, 1.2, 0));
    sim.step();
    tap(sim);
    expect(sim.motor.stateId).toBe('airRoll');
    for (let i = 0; i < 12 && sim.motor.stateId === 'airRoll'; i++) sim.step();
    expect(sim.motor.stateId).toBe('roll');
    expect(sim.motor.airRollsLeft).toBe(1);
  });

  it('gives way to a double jump', () => {
    const sim = falling();
    tap(sim);
    sim.hold('jump');
    sim.run(0.05);
    expect(sim.motor.stateId).toBe('air');
    expect(sim.motor.airJumpsLeft).toBe(0);
    expect(sim.motor.velocity.y).toBeGreaterThan(0);
  });
});

describe('wall contacts', () => {
  it('reports the tower it runs into, with its outward normal', () => {
    const sim = createSim({ level: testLevel([box([0, 10, -6], [6, 20, 2])]) });
    sim.place(0, 0, 0);
    sim.hold('move.forward');
    sim.run(1.5);
    expect(sim.motor.position.z).toBeCloseTo(-5 + spidass.body.radius, 1);
    expect(sim.motor.wall.touching).toBe(true);
    expect(sim.motor.wall.normal.z).toBeCloseTo(1, 3);
    expect(sim.motor.snapshot.wallTouching).toBe(true);
  });

  it('reports nothing on open ground', () => {
    const sim = createSim();
    sim.place(0, 0, 0);
    sim.hold('move.forward', 'sprintDodge');
    let touched = false;
    sim.run(1, () => (touched ||= sim.motor.wall.touching));
    expect(touched).toBe(false);
  });
});
