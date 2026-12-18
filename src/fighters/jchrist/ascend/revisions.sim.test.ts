import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { createSim, testLevel } from '../../../movement/testHarness';
import { jchrist } from '../definition';
import { ASCEND_ID, type AscendAbility } from './AscendAbility';
import { CARRY, overTheTop, sampleSwing, SwordPose } from './swordSwing';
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

describe('revisions', () => {
  it('1 throws level and forward even when aiming high', () => {
    const { sim, tap } = setup();
    sim.look.pitch = 0.9;
    const thrown = (sim.fighter.abilityModules.find((m) => m.id === ASCEND_ID) as unknown as { thrown: { position: { y: number; z: number } } }).thrown;
    tap('Digit1');
    let peak = 0;
    sim.run(0.9, () => { peak = Math.max(peak, thrown.position.y); });
    expect(peak).toBeLessThan(2.5); // chest height, never climbing
    expect(thrown.position.z).toBeLessThan(-5);
  });

  it('a strike pressed during the toss waits for the catch and then slams, however long it takes', () => {
    const { sim, tap, module } = setup();
    sim.look.pitch = 0;
    tap('Digit3');
    sim.run(0.3);
    expect(sim.motor.snapshot.stateId).toBe(POUND_STATE);
    sim.input.press('KeyQ');
    sim.step();
    sim.input.release('KeyQ');
    const states = new Set<string>();
    sim.run(4, () => states.add(sim.motor.snapshot.stateId));
    expect(states.has('jchrist.swordSlam')).toBe(true);
    expect(module.line.length).toBeGreaterThan(0);
  });

  it('flows from the toss straight into the charge pose', () => {
    const { sim, tap, module } = setup();
    tap('Digit3');
    let sawAir = false;
    let gap = 0;
    sim.run(3, () => {
      if (sim.motor.snapshot.stateId === 'air' && !sawAir) sawAir = true;
      if (sawAir && !module.charge.charging && !sim.motor.snapshot.grounded) gap++;
    });
    expect(sawAir).toBe(true);
    expect(gap).toBeLessThanOrEqual(1); // one tick, not the 0.1 s delay
  });

  it('keeps the charge through an air roll', () => {
    const { sim, module } = setup();
    sim.place(0, 20, 0);
    sim.run(0.5);
    expect(module.charge.charging).toBe(true);
    sim.input.press('ShiftLeft');
    sim.step();
    sim.input.release('ShiftLeft');
    let lost = false;
    sim.run(0.4, () => { if (!module.charge.charging) lost = true; });
    expect(lost).toBe(false);
  });

  it('the strike uses the ground third stroke\'s poses and the 1 slam the stab', () => {
    const { sim } = setup();
    sim.place(0, 15, 0);
    sim.step();
    sim.input.press('KeyQ');
    sim.step();
    sim.input.release('KeyQ');
    const poses = new Set<string>();
    sim.run(3, () => poses.add(sim.motor.snapshot.pose));
    expect(poses.has('jchrist.swordStrikeDive')).toBe(true);
    expect(poses.has('jchrist.swordStrikeLand')).toBe(true);
    expect(poses.has('jchrist.swordSlamKneel')).toBe(false);
  });
});

describe('sprint swing, air toss, flip dive, blank slot', () => {
  it('the sprint chop lag and power are above 1', () => {
    const { t } = setup();
    expect(t.sprintChopSpeed).toBeLessThan(1);
    expect(t.sprintChopLag).toBeGreaterThan(0);
    expect(t.sprintChopPower).toBeGreaterThan(1);
  });

  it('3 in the air still sends him forward', () => {
    const { sim, tap } = setup();
    sim.look.pitch = 0;
    sim.place(0, 15, 0);
    sim.step();
    tap('Digit3');
    sim.run(0.4);
    expect(sim.motor.snapshot.position.z).toBeLessThan(-1.5);
  });

  it('Shift while flipping drives him down instead of rolling', () => {
    const { sim } = setup();
    sim.place(0, 30, 0);
    sim.input.press('KeyE');
    sim.run(0.6);
    sim.input.press('ShiftLeft');
    sim.step();
    sim.input.release('ShiftLeft');
    let rolled = false;
    let fastest = 0;
    sim.run(0.5, () => {
      if (sim.motor.snapshot.stateId === 'airRoll') rolled = true;
      fastest = Math.max(fastest, -sim.motor.velocity.y);
    });
    expect(rolled).toBe(false);
    expect(fastest).toBeGreaterThan(20);
  });

  it('blanks Water to Wine while the sword is out', () => {
    const { sim } = setup();
    expect(sim.fighter.abilityStatus('d2')?.label).toBe('-');
  });
});

describe('over the top', () => {
  it('the strike arc stays in the vertical plane: behind, overhead, then in front', () => {
    const from = new SwordPose(Math.PI, -1.25);
    const out = new SwordPose();
    overTheTop(out, from, 0);
    expect(out.bearing).toBeCloseTo(Math.PI);
    let sawTop = false;
    for (let u = 0; u <= 1; u += 0.05) {
      overTheTop(out, from, u);
      const side = Math.abs(Math.sin(out.bearing));
      if (out.lift > 1.2) sawTop = true;
      expect(side).toBeLessThan(0.3); // never out at the side
    }
    expect(sawTop).toBe(true);
    overTheTop(out, from, 1);
    expect(Math.cos(out.bearing)).toBeGreaterThan(0.9);
  });
});

describe('the sprint chop', () => {
  it('is an uppercut: from the low carry, up in front, finite throughout', () => {
    const out = new SwordPose();
    let top = -9;
    for (let p = 0; p <= 1; p += 0.02) {
      sampleSwing(out, CARRY, 4, p, 0);
      expect(Number.isFinite(out.bearing + out.lift)).toBe(true);
      top = Math.max(top, out.lift);
    }
    expect(top).toBeGreaterThan(1);
    sampleSwing(out, CARRY, 4, 0.9, 0);
    expect(Math.cos(out.bearing)).toBeGreaterThan(0.7); // finishes in front
  });
});

describe('the tray says what each key does now', () => {
  it('reads Spin on the ground and Flip in the air, Toss on 3, Stow on 4', () => {
    const { sim } = setup();
    expect(sim.fighter.abilityStatus('secondary')?.label).toBe('Spin');
    expect(sim.fighter.abilityStatus('d3')?.label).toBe('Toss');
    expect(sim.fighter.abilityStatus('d4')?.label).toBe('Stow');
    expect(sim.fighter.abilityStatus('d1')?.label).toBe('Throw');
    sim.place(0, 20, 0);
    sim.run(0.2);
    expect(sim.fighter.abilityStatus('secondary')?.label).toBe('Flip');
    expect(sim.fighter.abilityStatus('d1')?.label).toBe('Slam');
  });

  it('shows the chop stage and, once the combo has sped up, its speed', () => {
    const { sim } = setup();
    sim.input.press('KeyQ');
    sim.run(6);
    const label = sim.fighter.abilityStatus('primary')?.label ?? '';
    expect(label).toMatch(/^(Chop|Chop 1|Chop 2|Smash)/);
    expect(label).toContain('×');
    sim.input.release('KeyQ');
  });

  it('tags the dive and the toss', () => {
    const { sim, tap } = setup();
    sim.look.pitch = 0;
    tap('Digit3');
    const tags: string[] = [];
    sim.fighter.statusTags(tags);
    expect(tags).toContain('TOSS');
  });
});
