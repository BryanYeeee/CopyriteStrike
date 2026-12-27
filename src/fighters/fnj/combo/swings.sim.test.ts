import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, it } from 'vitest';
import { createSim } from '../../../movement/testHarness';
import { fnj } from '../definition';

beforeAll(async () => { await RAPIER.init(); });

/** When each of F's swings begins, holding LMB with nobody about. `sword`: presses of 2. */
function starts(sword: number, j: boolean, hasted = false, seconds = 3.5) {
  const sim = createSim({ def: fnj });
  sim.place(0, 0, 0);
  const at: number[] = [], punches: number[] = [];
  const tap = (slot: 'secondary' | 'd1' | 'd2') => {
    sim.hold(`ability.${slot}`);
    sim.step();
    sim.release(`ability.${slot}`);
    sim.run(0.25);
  };
  if (hasted) { tap('d2'); tap('secondary'); sim.run(0.15); for (let i = 1; i !== sword; i = (i + 1) % 3) tap('d2'); }
  else for (let i = 0; i < sword; i++) tap('d2');
  if (j) tap('d1');
  sim.events.on('ability:used', (e) => {
    if (e.ability === 'fnj.slash') at.push(sim.motor.simTime);
    if (e.ability === 'fnj.punch') punches.push(sim.motor.simTime);
  });
  sim.hold('ability.primary');
  sim.run(seconds);
  return { sim, at, punches, gaps: at.slice(1).map((t, i) => t - at[i]!) };
}

it('keeps every sword’s own speed whoever leads', () => {
  for (const sword of [0, 1, 2]) {
    const f = starts(sword, false), j = starts(sword, true);
    expect(j.gaps.length).toBeGreaterThan(1);
    // Both stop for the big attacks; compare the run-up to them.
    j.gaps.slice(0, [2, 4, 1][sword]).forEach((gap, i) => expect(Math.abs(gap - f.gaps[i]!)).toBeLessThan(0.04));
  }
  expect(starts(2, true).gaps[0]).toBeGreaterThan(3 * starts(1, true).gaps[0]!);
});

it('leaves J’s flurry at its own speed, and hastes both', () => {
  const night = starts(1, true, false, 1.2), demon = starts(2, true, false, 1.2);
  expect(demon.punches.length).toBe(night.punches.length);
  const hasted = starts(2, true, true, 1.2);
  expect(hasted.gaps[0]).toBeCloseTo(demon.gaps[0]! / 1.6, 1);
  expect(hasted.punches.length).toBeGreaterThan(demon.punches.length);
});

it('finishes the swing before F can start another, if the player takes him back', () => {
  const { sim, at } = starts(2, true, false, 0.4);
  expect(at).toHaveLength(1);
  sim.hold('ability.d1');
  sim.run(1);
  expect(sim.fighter.form()).toBeNull();
  expect(at[1]! - at[0]!).toBeGreaterThan(0.9);
});
