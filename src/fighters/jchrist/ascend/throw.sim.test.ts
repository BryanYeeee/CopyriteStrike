import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../../combat/dummy/TrainingDummy';
import { box, createSim, testLevel } from '../../../movement/testHarness';
import { jchrist } from '../definition';
import { ASCEND_ID, type AscendAbility } from './AscendAbility';
import { DIVE_STATE } from './SwordDiveState';
import type { SwordTuning } from './swordTuning';
import { THROW_ID } from './ThrownSword';

beforeAll(async () => { await RAPIER.init(); });

function setup(solids = [] as ReturnType<typeof box>[]) {
  const sim = createSim({ def: jchrist, level: testLevel(solids) });
  const module = sim.fighter.abilityModules.find((m) => m.id === ASCEND_ID) as AscendAbility;
  const t = sim.store.sections({ owner: 'jchrist' }).find((s) => s.key === 'jchrist.sword')!.values as unknown as SwordTuning;
  const enemy = (id: string, z: number, x = 0) => {
    const dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning,
      sim.events, { position: [x, 0, z], yawDeg: 180 }, { id, teamId: 'enemy' });
    sim.combat.add(dummy);
    return dummy;
  };
  const tap = (code: string) => { sim.input.press(code); sim.step(); sim.input.release(code); sim.step(); };
  sim.place(0, 0, 0);
  tap('Digit4');
  sim.run(8);
  const hits: string[] = [];
  sim.events.on('combat:hit', (e) => { if (e.ability === THROW_ID) hits.push(e.target); });
  const sword = (module as unknown as { thrown: { phase: string; position: { z: number } } }).thrown;
  return { sim, module, t, enemy, tap, hits, sword };
}

describe('Sword Throw and dive', () => {
  it('throws after the windup, hangs at the end of its range, and he dives to it and catches it', () => {
    const { sim, t, tap, sword } = setup();
    sim.look.pitch = 0;
    tap('Digit1');
    expect(sword.phase).toBe('idle'); // the windup
    const phases = new Set<string>();
    const states = new Set<string>();
    let hangZ = 0;
    sim.run(3, () => {
      phases.add(sword.phase);
      states.add(sim.motor.snapshot.stateId);
      if (sword.phase === 'hang') hangZ = sword.position.z;
    });
    expect([...phases]).toEqual(expect.arrayContaining(['fly', 'hang', 'idle']));
    expect(hangZ).toBeCloseTo(-t.swordThrowRange, 0);
    expect(states.has(DIVE_STATE)).toBe(true);
    expect(sword.phase).toBe('idle');
    expect(sim.motor.snapshot.position.z).toBeLessThan(-t.swordThrowRange + 3);
    expect(sim.motor.snapshot.stateId).not.toBe(DIVE_STATE);
  });

  it('hits each target in the sword\'s path and in his, once', () => {
    const { sim, tap, enemy, hits } = setup();
    sim.look.pitch = 0;
    const near = enemy('near', -6);
    const side = enemy('side', -6, 5);
    tap('Digit1');
    sim.run(4);
    expect(near.percent).toBeGreaterThan(0);
    expect(side.percent).toBe(0);
    expect(hits.filter((id) => id === 'near').length).toBeGreaterThanOrEqual(1);
    expect(hits.filter((id) => id === 'near').length).toBeLessThanOrEqual(2); // the sword once, the body once
  });

  it('stops at a wall, hangs short of it, and he catches it there', () => {
    const { sim, tap, sword } = setup([box([0, 2, -8], [8, 6, 0.4])]);
    sim.look.pitch = 0;
    tap('Digit1');
    let hangZ = 0;
    sim.run(3, () => { if (sword.phase === 'hang') hangZ = sword.position.z; });
    expect(hangZ).toBeLessThan(-6);
    expect(hangZ).toBeGreaterThan(-8);
    expect(sword.phase).toBe('idle');
  });

  it('ends a dive that runs out of time and the sword flies home without a jump', () => {
    const { sim, t, tap, sword } = setup();
    sim.look.pitch = 0;
    t.diveSpeed = 4; // too slow to arrive
    tap('Digit1');
    let last: number | null = null;
    let jump = 0;
    let returned = false;
    sim.run(t.diveMaxTime + t.throwWindup + t.diveDelay + 3, () => {
      if (sword.phase === 'return') {
        returned = true;
        if (last !== null) jump = Math.max(jump, Math.abs(sword.position.z - last));
        last = sword.position.z;
      }
    });
    expect(returned).toBe(true);
    expect(sim.motor.snapshot.stateId).not.toBe(DIVE_STATE);
    expect(jump).toBeLessThan(t.swordThrowSpeed / 60 + 0.01); // one tick of flight at most
    expect(sword.phase).toBe('idle');
  });

  it('has a cooldown from the throw', () => {
    const { sim, t, tap, sword } = setup();
    sim.look.pitch = 0;
    tap('Digit1');
    sim.run(2.5);
    expect(sword.phase).toBe('idle');
    sim.run(8);
    expect(sim.motor.snapshot.grounded).toBe(true);
    // Only just landed from the first throw: the cooldown is long over, so it throws again.
    tap('Digit1');
    sim.run(t.throwWindup + 0.1);
    expect(sword.phase).not.toBe('idle');
  });

  it('stowing with the sword away puts it back', () => {
    const { sim, tap, sword } = setup();
    sim.look.pitch = 0;
    tap('Digit1');
    for (let i = 0; i < 120 && sword.phase !== 'hang'; i++) sim.step();
    expect(sword.phase).toBe('hang');
    tap('Digit4');
    expect(sword.phase).toBe('idle');
  });
});
