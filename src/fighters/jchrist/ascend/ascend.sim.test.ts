import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { SIM_DT } from '../../../core/constants';
import { box, createSim, testLevel } from '../../../movement/testHarness';
import { BOOK_ID } from '../book/BookAbility';
import { jchrist } from '../definition';
import { ASCEND_STATE } from './AscendState';
import type { AscendTuning } from './tuning';

beforeAll(async () => {
  await RAPIER.init();
});

function setup(solids = [] as ReturnType<typeof box>[]) {
  const sim = createSim({ def: jchrist, level: testLevel(solids) });
  const t = sim.store.sections({ owner: 'jchrist' }).find((s) => s.key === 'jchrist.ascend')!
    .values as unknown as AscendTuning;
  sim.place(0, 0, 0);
  const tap = () => {
    sim.hold('ability.d1');
    sim.step();
    sim.release('ability.d1');
  };
  const inAscend = () => sim.motor.snapshot.stateId === ASCEND_STATE;
  return { sim, t, tap, inAscend };
}

describe('ascend', () => {
  it('cancels most horizontal speed, then rises within the speed cap', () => {
    const { sim, t, tap, inAscend } = setup();
    sim.hold('move.forward', 'sprintDodge');
    sim.run(2);
    const before = sim.speed();
    expect(before).toBeGreaterThan(10);
    tap();
    sim.run(t.ascendStartup + SIM_DT);
    expect(inAscend()).toBe(true);
    expect(sim.speed()).toBeLessThan(before * 0.4);
    let peak = 0;
    sim.releaseAll();
    sim.run(t.ascendDuration - 0.05, () => (peak = Math.max(peak, sim.motor.velocity.y)));
    expect(peak).toBeGreaterThan(t.ascendLaunchSpeed - 1);
    expect(peak).toBeLessThanOrEqual(t.ascendRiseSpeed + 1e-6);
    expect(sim.motor.position.y).toBeGreaterThan(5);
  });

  it('goes to recovery on 1 again, then hands over to air with air jumps unchanged', () => {
    const { sim, t, tap, inAscend } = setup();
    tap();
    sim.run(t.ascendStartup + 0.2);
    expect(sim.fighter.gate.isRunning('ascend')).toBe(true);
    tap();
    sim.step();
    sim.step();
    expect(inAscend()).toBe(true); // still in the state, in its recovery
    expect(sim.fighter.gate.isRunning('ascend')).toBe(false);
    const jumps = sim.motor.airJumpsLeft;
    sim.run(t.ascendRecovery + 0.1);
    expect(inAscend()).toBe(false);
    expect(sim.motor.snapshot.stateId).toBe('air');
    expect(sim.motor.airJumpsLeft).toBe(jumps);
  });

  it('stops cleanly under an overhang, with no jitter', () => {
    const { sim, tap, inAscend } = setup([box([0, 6, 0], [10, 1, 10])]);
    tap();
    const ys: number[] = [];
    sim.run(1.5, () => ys.push(sim.motor.position.y));
    const peak = Math.max(...ys);
    expect(peak).toBeLessThan(5.2); // the underside is at 5.5, less his 2 m height
    // After the peak he only falls: never bobbing up against the ceiling.
    const i = ys.indexOf(peak);
    for (let k = i + 8; k < ys.length; k++) expect(ys[k]!).toBeLessThanOrEqual(ys[k - 1]! + 1e-6);
    void inAscend;
  });

  it('keeps the hand slots for the sword until 1 puts the cross away', () => {
    const { sim, t, tap } = setup();
    const used: string[] = [];
    sim.events.on('ability:used', (e) => used.push(e.ability));
    tap();
    sim.run(t.ascendStartup + 0.1);
    for (const action of ['ability.primary', 'ability.secondary'] as const) {
      sim.hold(action);
      sim.step();
      sim.release(action);
    }
    expect(used).not.toContain(BOOK_ID);
    expect(used).not.toContain('jchrist.flask');
    sim.run(t.ascendDuration + t.ascendRecovery + 0.5);
    expect(sim.fighter.abilityStatus('secondary')?.label).toContain('Spin');
    expect(sim.fighter.gate.allows('surf')).toBe(false);
    tap();
    expect(sim.fighter.gate.allows('surf')).toBe(true);
    sim.hold('ability.primary');
    sim.step();
    expect(used).toContain(BOOK_ID);
  });

  it('keeps its cooldown, and refuses a second start until it is over', () => {
    const { sim, t, tap, inAscend } = setup();
    tap();
    sim.run(t.ascendDuration + t.ascendRecovery + 0.3);
    tap();
    sim.step();
    tap();
    expect(inAscend()).toBe(false);
  });
});
