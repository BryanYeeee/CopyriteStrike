import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../../combat/dummy/TrainingDummy';
import { box, createSim, testLevel } from '../../../movement/testHarness';
import { jchrist } from '../definition';
import { ASCEND_ID, type AscendAbility } from './AscendAbility';
import { STAGE_FACTOR } from './HolySword';
import { SLAM_LINE_ID } from './SlamLine';
import type { SwordTuning } from './swordTuning';
import type { AscendTuning } from './tuning';

beforeAll(async () => { await RAPIER.init(); });

function setup(solids = [] as ReturnType<typeof box>[]) {
  const sim = createSim({ def: jchrist, level: testLevel(solids) });
  const module = sim.fighter.abilityModules.find((m) => m.id === ASCEND_ID) as AscendAbility;
  const values = (key: string) => sim.store.sections({ owner: 'jchrist' }).find((s) => s.key === `jchrist.${key}`)!.values;
  const enemy = (id: string, z: number, x = 0) => {
    const dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning,
      sim.events, { position: [x, 0, z], yawDeg: 180 }, { id, teamId: 'enemy' });
    sim.combat.add(dummy);
    return dummy;
  };
  sim.place(0, 0, 0);
  sim.input.press('Digit4');
  sim.step();
  sim.input.release('Digit4');
  sim.run(8);
  const strokes: { variant: string; duration: number; at: number }[] = [];
  let clock = 0;
  sim.events.on('ability:used', ({ ability, variant, duration }) => {
    if (ability === 'jchrist.chop') strokes.push({ variant: variant!, duration: duration!, at: clock });
  });
  const run = (s: number) => sim.run(s, () => { clock += 1 / 60; });
  return {
    sim, module, enemy, strokes, run,
    sword: values('sword') as unknown as SwordTuning, ascend: values('ascend') as unknown as AscendTuning,
  };
}

describe('the held combo', () => {
  it('loops 1, 2, 3, 1 while LMB is held, each stroke shorter than the last as it ramps', () => {
    const { sim, strokes, run, sword, ascend } = setup();
    sim.input.press('KeyQ');
    run(8);
    sim.input.release('KeyQ');
    expect(strokes.slice(0, 7).map((s) => s.variant)).toEqual(
      ['chop1', 'chop2', 'chop3', 'chop1', 'chop2', 'chop3', 'chop1']);
    // The same stage is quicker the second time round.
    expect(strokes[3]!.duration).toBeLessThan(strokes[0]!.duration);
    expect(strokes[0]!.duration).toBeCloseTo(ascend.chopTime * STAGE_FACTOR[0], 2);
    // Never faster than the ceiling.
    const floor = ascend.chopTime / sword.chopSpeedMax;
    expect(Math.min(...strokes.map((s) => s.duration / STAGE_FACTOR[Number(s.variant.slice(4)) - 1]!))).toBeGreaterThanOrEqual(floor - 1e-6);
  });

  it('stops after the current stroke on release, and the ramp resets after the follow-up window lapses', () => {
    const { sim, strokes, run, module, ascend } = setup();
    sim.input.press('KeyQ');
    run(5);
    sim.input.release('KeyQ');
    run(1);
    const count = strokes.length;
    run(1);
    expect(strokes).toHaveLength(count);
    expect(module.statusTag()).toBeTruthy();
    sim.input.press('KeyQ');
    sim.step();
    sim.input.release('KeyQ');
    run(0.1);
    expect(strokes[count]!.variant).toBe('chop1');
    expect(strokes[count]!.duration).toBeCloseTo(ascend.chopTime * STAGE_FACTOR[0], 2); // back to the slow start
  });

  it('LMB in the air is the strike slam, not a chop', () => {
    const { sim, module, run } = setup();
    sim.place(0, 10, 0);
    sim.step();
    sim.input.press('KeyQ');
    sim.step();
    sim.input.release('KeyQ');
    expect(sim.motor.snapshot.stateId).toBe('jchrist.swordSlam');
    run(3);
    expect(module.line.travelled).toBeGreaterThan(0); // the third-hit line, from the strike
  });
});

describe('holding LMB', () => {
  it('slows run and sprint to a trudge while held and restores them on release', () => {
    const { sim, sword } = setup();
    const own = sim.fighter.motor.tuning.ground.sprintSpeed;
    sim.input.press('KeyQ');
    sim.run(0.2);
    expect(sim.fighter.motor.tuning.ground.sprintSpeed).toBeCloseTo(own * sword.chopMoveScale);
    sim.hold('move.forward');
    sim.run(2);
    const v = sim.motor.snapshot.velocity;
    expect(Math.hypot(v.x, v.z)).toBeLessThan(own * sword.chopMoveScale + 0.5);
    sim.input.release('KeyQ');
    sim.run(3);
    expect(sim.fighter.motor.tuning.ground.sprintSpeed).toBeCloseTo(own);
  });
});

describe('the slam line', () => {
  it('runs from the third stroke along the facing, hits each target once and stops at its length', () => {
    const { sim, module, enemy, run, sword } = setup();
    const near = enemy('near', -6);
    const far = enemy('far', -10);
    const beyond = enemy('beyond', -16);
    const side = enemy('side', -6, 4);
    const hits: string[] = [];
    sim.events.on('combat:hit', (e) => { if (e.ability === SLAM_LINE_ID) hits.push(e.target); });
    for (const _ of [1, 2, 3]) { sim.input.press('KeyQ'); sim.step(); sim.input.release('KeyQ'); sim.run(0.5); }
    let seen = false;
    run(1.5);
    seen = module.line.sinceEnd < Infinity || module.line.active;
    expect(seen).toBe(true);
    expect(module.line.active).toBe(false);
    expect(module.line.travelled).toBeCloseTo(sword.slamLineLength, 1);
    expect(near.percent).toBeGreaterThan(0);
    expect(far.percent).toBeGreaterThan(0);
    expect(side.percent).toBe(0);
    expect(beyond.percent).toBe(0);
    expect(new Set(hits).size).toBe(hits.length); // each target once
  });

  it('stops at a wall', () => {
    const { sim, module, run } = setup([box([0, 1.5, -5], [6, 3, 0.4])]);
    for (const _ of [1, 2, 3]) { sim.input.press('KeyQ'); sim.step(); sim.input.release('KeyQ'); sim.run(0.5); }
    run(1);
    expect(module.line.active).toBe(false);
    expect(module.line.travelled).toBeLessThan(5);
  });

  it('follows the ground up a step', () => {
    const { sim, module } = setup([box([0, 0.25, -6], [4, 0.5, 4])]);
    let climbed = 0;
    const watch = () => { climbed = Math.max(climbed, module.line.head.y); };
    for (const _ of [1, 2, 3]) { sim.input.press('KeyQ'); sim.step(); sim.input.release('KeyQ'); sim.run(0.5, watch); }
    sim.run(0.8, watch);
    expect(climbed).toBeGreaterThan(0.4);
  });
});
