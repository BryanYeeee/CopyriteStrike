import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import type { GameEvents } from '../../../core/events';
import { box, createSim, testLevel } from '../../../movement/testHarness';
import { george } from '../definition';
import { HOP_STATE } from './HopState';

beforeAll(async () => {
  await RAPIER.init();
});

function georgeSim(level = testLevel()) {
  const sim = createSim({ def: george, level });
  sim.place(0, 0, 0);
  return sim;
}

const record = <K extends keyof GameEvents>(sim: ReturnType<typeof createSim>, name: K) => {
  const seen: GameEvents[K][] = [];
  sim.events.on(name, (e) => seen.push(e));
  return seen;
};

/** Holds Shift and forward until the hop gait has begun. */
function startHopping(sim: ReturnType<typeof createSim>) {
  sim.hold('move.forward', 'sprintDodge');
  sim.run(0.5);
}

describe('bunny-hop run', () => {
  it('starts only after the tap threshold, so a Shift tap rolls and never hops', () => {
    const sim = georgeSim();
    const states: string[] = [];
    sim.events.on('movement:stateChanged', ({ to }) => states.push(to));
    sim.hold('move.forward');
    sim.run(0.3);
    sim.hold('sprintDodge');
    sim.run(0.08);
    sim.release('sprintDodge');
    sim.run(0.4);
    expect(states).toContain('roll');
    expect(states).not.toContain(HOP_STATE);
  });

  it('holding Shift while moving starts the gait', () => {
    const sim = georgeSim();
    sim.hold('move.forward', 'sprintDodge');
    sim.run(0.1);
    expect(sim.motor.stateId).toBe('ground');
    sim.run(0.4);
    expect(sim.motor.stateId).toBe(HOP_STATE);
    expect(sim.motor.snapshot.grounded).toBe(true);
  });

  it('does not start without input', () => {
    const sim = georgeSim();
    sim.hold('sprintDodge');
    sim.run(0.6);
    expect(sim.motor.stateId).toBe('ground');
  });

  it('is much faster than walking', () => {
    const walk = georgeSim();
    walk.hold('move.forward');
    walk.run(2);
    const hop = georgeSim();
    startHopping(hop);
    hop.run(1);
    expect(hop.speed()).toBeGreaterThan(walk.speed() * 3);
    expect(hop.speed()).toBeCloseTo(hop.motor.tuning.ground.sprintSpeed, 0);
  });

  it('lands at the hop rate, with the landing point in the event', () => {
    const sim = georgeSim();
    startHopping(sim);
    const times: number[] = [];
    sim.events.on('ability:used', (e) => {
      if (e.ability !== 'george.hop') return;
      expect(e.variant).toBe('land');
      expect(e.y).toBeCloseTo(0, 1);
      times.push(sim.motor.simTime);
    });
    sim.run(3);
    expect(times.length).toBeGreaterThanOrEqual(9);
    for (let i = 1; i < times.length; i++) {
      expect(times[i]! - times[i - 1]!).toBeCloseTo(1 / 3.2, 1);
    }
  });

  it('follows a changed hop rate live', () => {
    const sim = georgeSim();
    startHopping(sim);
    sim.store.set('george.hop', 'hopRate', 6);
    const seen: unknown[] = [];
    sim.events.on('ability:used', (e) => e.ability === 'george.hop' && seen.push(e));
    sim.run(2);
    expect(seen.length).toBeGreaterThanOrEqual(11);
    expect(seen.length).toBeLessThanOrEqual(13);
  });

  it('never changes air jumps or air rolls', () => {
    const sim = georgeSim();
    startHopping(sim);
    sim.run(2, () => {
      expect(sim.motor.airJumpsLeft).toBe(1);
      expect(sim.motor.airRollsLeft).toBe(1);
    });
    expect(sim.motor.stateId).toBe(HOP_STATE);
  });

  it('turns Space into a ground jump with the air jump still available', () => {
    const sim = georgeSim();
    startHopping(sim);
    const jumps = record(sim, 'movement:jumped');
    sim.hold('jump');
    sim.run(0.05);
    expect(jumps).toEqual([{ kind: 'ground' }]);
    expect(sim.motor.stateId).toBe('air');
    expect(sim.motor.airJumpsLeft).toBe(1);
    sim.release('jump');
    sim.run(0.15);
    const air = record(sim, 'movement:airJumped');
    sim.hold('jump');
    sim.run(0.05);
    expect(air).toHaveLength(1);
  });

  it('slides out of a hop', () => {
    const sim = georgeSim();
    startHopping(sim);
    sim.hold('slide');
    sim.run(0.1);
    expect(sim.motor.stateId).toBe('slide');
  });

  it('rolls out of a hop after a Shift tap', () => {
    const sim = georgeSim();
    startHopping(sim);
    sim.release('sprintDodge');
    sim.run(0.1);
    expect(sim.motor.stateId).toBe('ground');
    sim.hold('sprintDodge');
    sim.run(0.06);
    sim.release('sprintDodge');
    sim.run(0.05);
    expect(sim.motor.stateId).toBe('roll');
  });

  it('keeps coyote time off a ledge', () => {
    // A 3 m drop at z = −30: run off it in the gait, then press Space.
    const level = testLevel([box([0, -4, -45], [20, 2, 30])]);
    level.solids[0] = { ...level.solids[0]!, center: [0, -1, 0], size: [20, 2, 60] }; // floor ends at z = −30
    const sim = createSim({ def: george, level });
    sim.place(0, 0, 0);
    startHopping(sim);
    const jumps = record(sim, 'movement:jumped');
    sim.motor.airJumpsLeft = 0;
    let airborne = false;
    for (let i = 0; i < 600 && !airborne; i++) {
      sim.step();
      airborne = sim.motor.stateId === 'air';
    }
    expect(airborne).toBe(true);
    sim.hold('jump');
    sim.run(0.05);
    expect(jumps).toEqual([{ kind: 'coyote' }]);
  });

  it('returns to ground at once when Shift is released or input stops', () => {
    const sim = georgeSim();
    startHopping(sim);
    sim.release('sprintDodge');
    sim.step();
    expect(sim.motor.stateId).toBe('ground');

    const second = georgeSim();
    startHopping(second);
    second.release('move.forward');
    second.step();
    expect(second.motor.stateId).toBe('ground');
  });

  it('turns responsively', () => {
    const sim = georgeSim();
    startHopping(sim);
    sim.look.yaw = Math.PI / 2; // turn 90° to the left
    let slowest = Infinity;
    sim.run(0.4, () => (slowest = Math.min(slowest, sim.speed())));
    expect(slowest).toBeGreaterThan(sim.motor.tuning.ground.sprintSpeed * 0.7);
    const v = sim.motor.velocity;
    expect(Math.abs(v.x)).toBeGreaterThan(Math.abs(v.z) * 3); // now heading sideways
  });
});
