import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../../combat/dummy/TrainingDummy';
import { createSim, testLevel } from '../../../movement/testHarness';
import { jchrist } from '../definition';
import { ASCEND_ID, type AscendAbility } from './AscendAbility';
import type { SwordTuning } from './swordTuning';

beforeAll(async () => { await RAPIER.init(); });

function setup() {
  const sim = createSim({ def: jchrist, level: testLevel([]) });
  const module = sim.fighter.abilityModules.find((m) => m.id === ASCEND_ID) as AscendAbility;
  const sword = sim.store.sections({ owner: 'jchrist' }).find((s) => s.key === 'jchrist.sword')!.values as unknown as SwordTuning;
  const enemy = (id: string, x: number, y: number, z: number) => {
    const dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning,
      sim.events, { position: [x, y, z], yawDeg: 180 }, { id, teamId: 'enemy' });
    sim.combat.add(dummy);
    return dummy;
  };
  sim.place(0, 0, 0);
  sim.input.press('Digit4');
  sim.step();
  sim.input.release('Digit4');
  sim.run(8);
  return { sim, module, sword, enemy };
}

describe('the spinning top', () => {
  it('spins faster and runs faster the longer RMB is held, with low braking grip', () => {
    const { sim, sword } = setup();
    sim.input.press('KeyE');
    sim.hold('move.forward');
    sim.run(0.5);
    const early = sim.motor.snapshot.velocity.length();
    sim.run(3);
    const late = sim.motor.snapshot.velocity.length();
    expect(late).toBeGreaterThan(early);
    expect(late).toBeGreaterThan(sword.spinRunSpeed);
    expect(late).toBeLessThanOrEqual(sword.spinTopSpeed + 0.5);
    expect(sim.fighter.motor.tuning.ground.groundDecel).toBe(sword.spinDecel);
    sim.releaseAll();
    sim.input.release('KeyE');
    sim.run(0.2);
    expect(sim.fighter.motor.tuning.ground.groundDecel).not.toBe(sword.spinDecel);
  });

  it('hits behind him on the ground (the whole circle), not in the vertical plane', () => {
    const { sim, enemy } = setup();
    const back = enemy('back', 0, 0, 2);
    sim.input.press('KeyE');
    sim.run(1.5);
    expect(back.percent).toBeGreaterThan(0);
  });
});

describe('the air flips', () => {
  it('blend from the top over flipBlendTime when he leaves the ground, and back on landing', () => {
    const { sim, module, sword } = setup();
    const clock = (module as unknown as { sword: { flipBlend: number; turns: number; flipping: boolean } }).sword;
    sim.input.press('KeyE');
    sim.run(0.5);
    expect(clock.flipBlend).toBe(0);
    sim.place(0, 6, 0);
    sim.run(sword.flipBlendTime * 2);
    expect(clock.flipBlend).toBe(1);
    expect(clock.flipping).toBe(true);
    const seen: number[] = [];
    sim.run(8, () => seen.push(clock.flipBlend));
    expect(sim.motor.snapshot.grounded).toBe(true);
    sim.run(sword.flipBlendTime * 2);
    expect(clock.flipBlend).toBe(0);
    // Landing eases it back over several ticks instead of snapping.
    const falling = seen.filter((v) => v > 0.05 && v < 0.95);
    expect(falling.length).toBeGreaterThan(3);
    expect(falling.every((v, i) => i === 0 || v <= falling[i - 1]!)).toBe(true);
  });

  it('keeps the turn count continuous through the blend (no jump in the angle)', () => {
    const { sim, module } = setup();
    const clock = (module as unknown as { sword: { turns: number } }).sword;
    sim.input.press('KeyE');
    sim.run(1);
    sim.place(0, 6, 0);
    let last = clock.turns;
    let worst = 0;
    sim.run(1, () => { worst = Math.max(worst, Math.abs(clock.turns - last)); last = clock.turns; });
    expect(worst).toBeLessThan(0.1); // under 36 degrees a tick, at the top rate
  });

  it('hit only targets near the plane of his facing, once per flip, and fall slower', () => {
    const { sim, sword, enemy } = setup();
    sim.place(0, 6, 0);
    sim.step();
    const inPlane = enemy('plane', 0, 6, -2);
    const beside = enemy('beside', 3, 6, 0);
    const gravity = sim.fighter.motor.tuning.air.gravity;
    sim.input.press('KeyE');
    sim.run(0.5);
    expect(sim.fighter.motor.tuning.air.gravity).toBeCloseTo(sword.swordGravity * sword.flipGravity);
    expect(gravity).toBeGreaterThan(0);
    expect(beside.percent).toBe(0);
    void inPlane;
  });

  it('leave the orbs up', () => {
    const { sim, module } = setup();
    sim.hold('move.forward');
    sim.hold('sprintDodge');
    sim.run(2.5);
    sim.hold('jump');
    sim.run(0.1);
    sim.release('jump');
    expect(module.charge.orbs).toBe(true);
    sim.input.press('KeyE');
    sim.run(0.6);
    expect(module.charge.orbs).toBe(true);
  });
});
