import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { createSim, testLevel } from '../../../movement/testHarness';
import { jchrist } from '../definition';
import { BREAKDANCE_STATE } from '../breakdance/BreakdanceState';
import { SURF_ID, type SurfAbility } from '../surf/SurfAbility';
import type { SwordTuning } from './swordTuning';
import type { AscendTuning } from './tuning';

beforeAll(async () => { await RAPIER.init(); });

function setup() {
  const sim = createSim({ def: jchrist, level: testLevel([]) });
  const surf = sim.fighter.abilityModules.find((m) => m.id === SURF_ID) as SurfAbility;
  const tap = (code: string) => {
    sim.input.press(code);
    sim.step();
    sim.input.release(code);
    sim.step();
  };
  const section = (name: string) => sim.store.sections({ owner: 'jchrist' })
    .find((s) => s.key === `jchrist.${name}`)!.values;
  sim.place(0, 0, 0);
  sim.run(2);
  return { sim, surf, tap, section };
}

describe('J Christ slots', () => {
  it('1 surfs, 4 draws the sword and 4 again stows it', () => {
    const { sim, surf, tap } = setup();
    tap('Digit1');
    expect(surf.phase).not.toBe('off');
    sim.run(1.5);
    expect(surf.phase).toBe('riding');
    tap('Digit1');
    sim.run(2);
    expect(sim.motor.snapshot.grounded).toBe(true);
    expect(surf.phase).toBe('off');
    sim.run(12);
    tap('Digit4');
    expect(sim.fighter.abilityStatus('d4')).toMatchObject({ active: true, label: 'Stow' });
    sim.run(2);
    tap('Digit4');
    expect(sim.fighter.abilityStatus('d4')?.active).toBe(false);
  });

  it('never surfs or breakdances on 1 and 3 while the sword is drawn', () => {
    const { sim, surf, tap } = setup();
    tap('Digit4');
    sim.run(8);
    expect(sim.motor.snapshot.grounded).toBe(true);
    tap('Digit1');
    sim.input.press('Digit3');
    sim.run(0.5);
    sim.input.release('Digit3');
    expect(surf.phase).toBe('off');
    expect(sim.motor.snapshot.stateId).not.toBe(BREAKDANCE_STATE);
    // 1 throws the sword and dives after it now: in the air he is offered the Slam.
    expect(['Throw', 'Slam']).toContain(sim.fighter.abilityStatus('d1')?.label);
    expect(sim.fighter.abilityStatus('d3')?.label).toBe('Pound');
  });

  it('gives the sword its bigger defaults', () => {
    const { section } = setup();
    expect((section('sword') as unknown as SwordTuning).swordScale).toBe(1.5);
    expect((section('ascend') as unknown as AscendTuning).swordReach).toBe(5.5);
  });
});
