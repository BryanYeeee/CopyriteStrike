import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { SIM_DT } from '../../core/constants';
import { createSim } from '../../movement/testHarness';
import { fourAvatar } from './definition';

beforeAll(async () => { await RAPIER.init(); });

const HOVER = '4v4t4r.hover';

function setup() {
  const sim = createSim({ def: fourAvatar });
  sim.place(0, 0, 0);
  const tap = (reverse = false) => {
    if (reverse) sim.hold('slide');
    sim.hold('ability.d1');
    sim.step();
    sim.release('ability.d1', 'slide');
    sim.step();
  };
  /** Ctrl+1 from Air. */
  const toFire = () => tap(true);
  const seconds = (state: string, total: number) => {
    let time = 0;
    sim.run(total, () => { if (sim.motor.stateId === state) time += SIM_DT; });
    return time;
  };
  return { sim, tap, toFire, seconds };
}

describe('hover', () => {
  it('holds the apex of a held jump within 1 mm for 2 s', () => {
    const { sim, toFire } = setup();
    toFire();
    sim.hold('jump');
    let top = 0;
    sim.run(0.6, () => { top = Math.max(top, sim.motor.position.y); });
    expect(sim.motor.stateId).toBe(HOVER);
    const y = sim.motor.position.y;
    expect(y).toBeGreaterThan(top - 0.05);
    sim.hold('move.right');
    sim.run(2, () => {
      expect(sim.motor.stateId).toBe(HOVER);
      expect(Math.abs(sim.motor.position.y - y)).toBeLessThan(0.001);
    });
    expect(sim.speed()).toBeCloseTo(15);
    expect(sim.motor.airJumpsLeft).toBe(1);
  });

  it('leaves a released jump alone', () => {
    const { sim, toFire } = setup();
    toFire();
    sim.hold('jump');
    sim.run(0.1);
    sim.release('jump');
    sim.run(1, () => expect(sim.motor.stateId).not.toBe(HOVER));
  });

  it('gives a press its air jump first, and hovers at once when there is none', () => {
    const { sim, toFire } = setup();
    toFire();
    sim.place(0, 40, 0);
    sim.run(0.3);
    sim.hold('jump');
    sim.run(0.05);
    expect(sim.motor.stateId).toBe('air');
    expect(sim.motor.velocity.y).toBeGreaterThan(10);
    sim.release('jump');
    sim.run(1);
    expect(sim.motor.velocity.y).toBeLessThan(-5);
    sim.hold('jump');
    sim.step();
    expect(sim.motor.stateId).toBe(HOVER);
    sim.run(0.3);
    expect(sim.motor.velocity.y).toBe(0);
  });

  it('ends when the fuel does', () => {
    const { sim, toFire, seconds } = setup();
    toFire();
    sim.place(0, 60, 0);
    sim.motor.airJumpsLeft = 0;
    sim.hold('jump');
    expect(seconds(HOVER, 3.5)).toBeCloseTo(2.5, 1);
    expect(sim.motor.stateId).toBe('air');
  });

  it('is never refilled by a switch, and neither is the jet', () => {
    const { sim, tap, toFire, seconds } = setup();
    sim.place(0, 200, 0);
    sim.hold('jump');
    const jetFirst = seconds('4v4t4r.jet', 1);
    sim.release('jump');
    sim.step();
    toFire();
    sim.motor.airJumpsLeft = 0;
    sim.hold('jump');
    const hoverFirst = seconds(HOVER, 1);
    sim.release('jump');
    sim.step();
    tap(); // Fire → Air
    sim.hold('jump');
    expect(jetFirst + seconds('4v4t4r.jet', 2)).toBeCloseTo(1.5, 1);
    sim.release('jump');
    sim.step();
    toFire();
    sim.hold('jump');
    expect(hoverFirst + seconds(HOVER, 3)).toBeCloseTo(2.5, 1);
  });

  it('takes over at the top of the rise the jet left her with', () => {
    const { sim, toFire } = setup();
    sim.hold('jump');
    sim.run(0.9);
    expect(sim.motor.stateId).toBe('4v4t4r.jet');
    const switchedAt = sim.motor.position.y;
    toFire();
    expect(sim.motor.stateId).toBe('air');
    sim.run(0.8);
    expect(sim.motor.stateId).toBe(HOVER);
    expect(sim.motor.position.y).toBeGreaterThan(switchedAt + 2);
  });

  it('drops her on a switch to Air while Space stays held', () => {
    const { sim, tap, toFire } = setup();
    toFire();
    sim.place(0, 40, 0);
    sim.motor.airJumpsLeft = 0;
    sim.hold('jump');
    sim.run(1);
    expect(sim.motor.stateId).toBe(HOVER);
    tap(); // Fire → Air
    sim.run(0.5, () => expect(sim.motor.stateId).toBe('air'));
  });
});
