// The air state's entry payload: `launched` and `coyote` (docs/characters/george-pig.md §2).
import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { GameEvents } from '../core/events';
import { createSim } from './testHarness';

beforeAll(async () => {
  await RAPIER.init();
});

function settled() {
  const sim = createSim();
  sim.place(0, 0, 0);
  return sim;
}

function record(sim: ReturnType<typeof createSim>, name: keyof GameEvents) {
  const seen: unknown[] = [];
  sim.events.on(name, (payload) => seen.push(payload));
  return seen;
}

/** Leaves the ground at 10 m/s with no jump left, then presses Space. */
function pressAfterLeaving(payload?: unknown) {
  const sim = settled();
  const jumps = record(sim, 'movement:jumped');
  sim.motor.requestState('air', payload);
  sim.motor.addVelocity(new Vector3(0, 10, 0));
  sim.motor.airJumpsLeft = 0;
  sim.run(0.05);
  sim.hold('jump');
  sim.run(0.05);
  return jumps;
}

describe('air entry: launched', () => {
  it('leaves no coyote jump, where a plain exit from the ground does', () => {
    expect(pressAfterLeaving()).toHaveLength(1); // coyote
    expect(pressAfterLeaving({ launched: true })).toHaveLength(0);
  });

  it('is not cut short by releasing Space', () => {
    const apex = (payload: unknown) => {
      const sim = settled();
      sim.motor.requestState('air', payload);
      sim.motor.addVelocity(new Vector3(0, 12, 0));
      let peak = 0;
      sim.run(1.2, () => (peak = Math.max(peak, sim.motor.position.y)));
      return peak;
    };
    const { gravity } = settled().motor.tuning.air;
    const expected = 12 ** 2 / (2 * gravity);
    expect(Math.abs(apex({ launched: true }) - expected) / expected).toBeLessThan(0.05);
  });
});

describe('air entry: coyote', () => {
  it('arms coyote from a state that does not arm it by itself', () => {
    const sim = settled();
    const jumps = record(sim, 'movement:jumped');
    sim.hold('sprintDodge');
    sim.run(0.05);
    sim.release('sprintDodge');
    sim.run(0.02);
    expect(sim.motor.stateId).toBe('roll');
    sim.motor.requestState('air', { coyote: true });
    sim.motor.addVelocity(new Vector3(0, 10, 0));
    sim.motor.airJumpsLeft = 0;
    sim.run(0.02);
    sim.hold('jump');
    sim.run(0.05);
    expect(jumps).toEqual([{ kind: 'coyote' }]);
  });

  it('is not armed from the roll without the payload', () => {
    const sim = settled();
    const jumps = record(sim, 'movement:jumped');
    sim.hold('sprintDodge');
    sim.run(0.05);
    sim.release('sprintDodge');
    sim.run(0.02);
    sim.motor.requestState('air');
    sim.motor.addVelocity(new Vector3(0, 10, 0));
    sim.motor.airJumpsLeft = 0;
    sim.run(0.02);
    sim.hold('jump');
    sim.run(0.05);
    expect(jumps).toHaveLength(0);
  });
});
