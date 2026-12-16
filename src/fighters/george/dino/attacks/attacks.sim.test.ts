import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../../../combat/dummy/TrainingDummy';
import { SIM_DT } from '../../../../core/constants';
import type { ActionId } from '../../../../input/actions';
import { createSim } from '../../../../movement/testHarness';
import { george } from '../../definition';
import type { GeorgeBody } from '../../GeorgeBody';
import { GroundPatchesAbility, PATCHES_ID, WATER_PATCH } from '../../mud/GroundPatchesAbility';

beforeAll(async () => {
  await RAPIER.init();
});

function setup(dummyAt?: [number, number]) {
  const sim = createSim({ def: george });
  sim.store.set('george.dino', 'dinoScale', 2.8); // these tests are written for the first size
  sim.store.set('george.dino', 'dinoCameraScale', 2.1);
  sim.store.set('george.dino', 'dinoCryScale', 2.2);
  sim.store.set('george.dino', 'dinoMeteorSizeScale', 1.8);
  const body = sim.fighter.abilityModules.find((m) => m.id === 'george.body') as GeorgeBody;
  const patches = sim.fighter.abilityModules.find((m) => m.id === PATCHES_ID) as GroundPatchesAbility;
  const dummy = dummyAt
    ? new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events,
      { position: [dummyAt[0], 0, dummyAt[1]], yawDeg: 0 })
    : null;
  if (dummy) sim.combat.add(dummy);
  const variants: string[] = [];
  sim.events.on('ability:used', (e) => {
    if (e.ability === 'george.dino' || e.ability === 'george.meteor') variants.push(`${e.ability}:${e.variant}`);
  });
  const explosions: number[] = [];
  sim.events.on('combat:explosion', (e) => explosions.push(e.radius));
  sim.place(0, 0, 0);
  const run = (s: number) => sim.run(s, () => dummy?.tick(SIM_DT));
  run(0.2);
  const tap = (action: ActionId) => {
    sim.hold(action);
    run(SIM_DT * 2);
    sim.release(action);
  };
  const transform = () => {
    tap('ability.d4');
    run(1.8);
  };
  return { sim, body, patches, dummy, variants, explosions, run, tap, transform };
}

describe('Dinosaur combo', () => {
  it('cycles chomp → tail L → tail R → chomp', () => {
    const c = setup();
    c.transform();
    for (let i = 0; i < 4; i++) {
      c.tap('ability.primary');
      c.run(0.1 + 0.3);
    }
    c.run(0.8);
    const moves = c.variants.filter((v) => /^george.dino:(chomp|tailL|tailR)$/.test(v)).map((v) => v.split(':')[1]);
    expect(moves).toEqual(['chomp', 'tailL', 'tailR', 'chomp']);
  });

  it('the chomp hits a target ahead once, for its damage', () => {
    const c = setup([0, -3]);
    c.transform();
    c.tap('ability.primary');
    c.run(0.6);
    expect(c.dummy!.percent).toBe(10);
  });

  it('the tail sweeps a target beside him once, never twice in a step', () => {
    const c = setup([3.2, 0]);
    c.transform();
    c.tap('ability.primary'); // the chomp: nothing is there
    c.run(0.5);
    c.tap('ability.primary'); // tail L: right to left, through his right side
    c.run(0.7);
    expect(c.dummy!.percent).toBe(8);
  });

  it('is only his as a dinosaur: LMB as a pig throws mud, not a chomp', () => {
    const c = setup([0, -3]);
    c.tap('ability.primary');
    c.run(0.6);
    expect(c.variants.some((v) => /chomp/.test(v))).toBe(false);
  });

  it('is cancelled cleanly when he shrinks', () => {
    const c = setup();
    c.transform();
    c.sim.hold('ability.primary');
    c.run(0.05);
    c.tap('ability.d4');
    c.sim.release('ability.primary');
    c.run(2);
    expect(c.body.form).toBe('pig');
    expect(c.body.actionScale).toBe(1);
    expect(c.sim.fighter.abilityStatus('primary')!.label).toBe('Mud');
  });
});

describe('Dinosaur roar', () => {
  it('knocks the dummy back at the onset, then pushes it without damage or stun', () => {
    const c = setup([0, -5]);
    c.transform();
    c.sim.hold('ability.secondary');
    c.run(0.5);
    const afterOnset = c.dummy!.percent;
    expect(afterOnset).toBe(5);
    const z = c.dummy!.position.z;
    c.run(1.2);
    expect(c.dummy!.percent).toBe(5); // the wind never damages
    expect(c.dummy!.position.z).toBeLessThan(z - 1);
    c.sim.release('ability.secondary');
  });

  it('ends on release and starts the cooldown', () => {
    const c = setup();
    c.transform();
    c.sim.hold('ability.secondary');
    c.run(0.6);
    c.sim.release('ability.secondary');
    c.run(0.1);
    expect(c.sim.fighter.abilityStatus('secondary')!.cooldown).toBeGreaterThan(0.5);
  });
});

describe('Combatant.push', () => {
  it('adds velocity only: no damage, no stun, and the ground only for a lift', () => {
    const c = setup([0, -5]);
    const d = c.dummy!;
    d.push(new Vector3(2, 0, 0));
    expect(d.velocity.x).toBe(2);
    expect(d.percent).toBe(0);
    expect(d.hitstun).toBe(0);
    expect(d.grounded).toBe(true);
    d.push(new Vector3(0, 1, 0));
    expect(d.grounded).toBe(false);
  });
});

describe('Enhanced Cry, Dash and Meteor', () => {
  it('a dinosaur cry makes bigger patches, and they keep their size after he shrinks', () => {
    const c = setup();
    c.transform();
    c.tap('ability.d1');
    c.run(1);
    c.tap('ability.d4');
    c.run(2);
    expect(c.body.form).toBe('pig');
    const water = c.patches.patches.all.filter((p) => p.alive && p.kind.id === WATER_PATCH);
    expect(water.length).toBeGreaterThan(0);
    expect(water.every((p) => p.scale === 2.2)).toBe(true);
  });

  it('a dinosaur dash hits for 1.6× the damage', () => {
    const c = setup([0, -8]);
    c.transform();
    c.sim.look.pitch = 0.1;
    c.tap('ability.d2');
    c.run(1.5);
    expect(c.dummy!.percent).toBeCloseTo(9 * 1.6);
  });

  it('a dinosaur meteor keeps its size after he shrinks', () => {
    const c = setup();
    c.transform();
    c.tap('ability.d3');
    c.run(0.6); // cast done: the cookie is falling
    c.tap('ability.d4');
    c.run(3);
    expect(c.body.form).toBe('pig');
    expect(c.explosions).toHaveLength(1);
    expect(c.explosions[0]).toBeCloseTo(4.5 * 1.8);
  });

  it('a pig meteor is unchanged', () => {
    const c = setup();
    c.tap('ability.d3');
    c.run(3);
    expect(c.explosions).toEqual([4.5]);
  });
});
