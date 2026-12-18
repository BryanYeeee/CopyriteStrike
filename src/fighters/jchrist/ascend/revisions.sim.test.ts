import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { createSim, testLevel } from '../../../movement/testHarness';
import { jchrist } from '../definition';
import { ASCEND_ID, type AscendAbility } from './AscendAbility';
import { POUND_STATE } from './SwordPoundState';
import type { SwordTuning } from './swordTuning';

beforeAll(async () => { await RAPIER.init(); });

function setup() {
  const sim = createSim({ def: jchrist, level: testLevel([]) });
  const module = sim.fighter.abilityModules.find((m) => m.id === ASCEND_ID) as AscendAbility;
  const section = (k: string) => sim.store.sections({ owner: 'jchrist' }).find((s) => s.key === `jchrist.${k}`)!.values;
  const t = section('sword') as unknown as SwordTuning;
  const tap = (code: string) => { sim.input.press(code); sim.step(); sim.input.release(code); sim.step(); };
  sim.place(0, 0, 0);
  tap('Digit4');
  sim.run(8);
  const thrown = (module as unknown as { thrown: { phase: string; scale: number; position: { z: number } } }).thrown;
  return { sim, module, t, tap, thrown };
}

describe('the spin', () => {
  it('turns much more easily than the first cut', () => {
    const { t } = setup();
    expect(t.spinTurnGrip).toBeGreaterThanOrEqual(40);
  });
});

describe('Sword Throw: a heavy spear', () => {
  it('has a long windup pose, then a charge crouch before the dive, then the dive', () => {
    const { sim, t, tap } = setup();
    sim.look.pitch = 0;
    tap('Digit1');
    const poses: string[] = [];
    sim.run(2.5, () => {
      const p = sim.motor.snapshot.pose;
      if (poses[poses.length - 1] !== p) poses.push(p);
    });
    const spear = poses.indexOf('jchrist.swordSpearWindup');
    const charge = poses.indexOf('jchrist.swordDiveCharge');
    const dive = poses.indexOf('jchrist.swordDive');
    expect(spear).toBeGreaterThanOrEqual(0);
    expect(charge).toBeGreaterThan(spear);
    expect(dive).toBeGreaterThan(charge);
    expect(t.throwWindup).toBeGreaterThanOrEqual(0.4);
    expect(t.diveDelay).toBeGreaterThanOrEqual(0.3);
  });

  it('shoots farther and bigger out of a sprint', () => {
    const plain = setup();
    plain.sim.look.pitch = 0;
    plain.tap('Digit1');
    let plainFar = 0;
    plain.sim.run(1, () => { plainFar = Math.min(plainFar, plain.thrown.position.z); });
    const sprint = setup();
    sprint.sim.look.pitch = 0;
    sprint.sim.hold('move.forward');
    sprint.sim.hold('sprintDodge');
    sprint.sim.run(2);
    sprint.tap('Digit1');
    let sprintFar = 0;
    let scale = 1;
    sprint.sim.run(1, () => {
      sprintFar = Math.min(sprintFar, sprint.thrown.position.z);
      if (sprint.thrown.phase === 'fly') scale = sprint.thrown.scale;
    });
    expect(scale).toBeCloseTo(sprint.t.throwSprintScale);
    expect(plain.thrown.scale).toBe(1);
    expect(sprintFar).toBeLessThan(plainFar - 4);
  });
});

describe('Holy Slam and the LMB strike', () => {
  it('the strike dives forward and sends a line that is longer the farther he fell', () => {
    const lengthFrom = (height: number) => {
      const { sim, module } = setup();
      sim.place(0, height, 0);
      sim.step();
      sim.input.press('KeyQ');
      sim.step();
      sim.input.release('KeyQ');
      sim.run(5);
      return { z: sim.motor.snapshot.position.z, length: module.line.length };
    };
    const low = lengthFrom(4);
    const high = lengthFrom(30);
    expect(low.z).toBeLessThan(-1.5);
    expect(high.length).toBeGreaterThan(low.length);
  });
});

describe('Toss', () => {
  it('goes up and catches the sword but no longer pounds', () => {
    const { sim, tap } = setup();
    sim.look.pitch = 0;
    tap('Digit3');
    expect(sim.motor.snapshot.stateId).toBe(POUND_STATE);
    let peak = 0;
    let fastest = 0;
    sim.run(3, () => {
      peak = Math.max(peak, sim.motor.snapshot.position.y);
      fastest = Math.max(fastest, -sim.motor.velocity.y);
    });
    expect(peak).toBeGreaterThan(3);
    expect(fastest).toBeLessThan(30); // no 45 m/s pound
    expect(sim.motor.snapshot.stateId).not.toBe(POUND_STATE);
  });
});
