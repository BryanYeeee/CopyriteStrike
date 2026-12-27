import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../../combat/dummy/TrainingDummy';
import { SIM_DT } from '../../../core/constants';
import { createSim } from '../../../movement/testHarness';
import { fnj } from '../definition';
import { CurseView } from '../view/CurseView';

beforeAll(async () => { await RAPIER.init(); });

/** `swaps`: presses of 2 before it starts, so 1 is the night sword. */
function setup(swaps = 1) {
  const sim = createSim({ def: fnj });
  sim.place(0, 0, 0);
  const dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events,
    { position: [0, 0, -2], yawDeg: 180 }, { id: 'dummy', teamId: 'enemy' });
  sim.combat.add(dummy);
  const hits: string[] = [];
  const haste: string[] = [];
  sim.events.on('combat:hit', (e) => hits.push(e.ability));
  sim.events.on('ability:used', (e) => { if (e.ability === 'fnj.haste') haste.push(e.variant!); });
  const tap = (slot: 'primary' | 'secondary' | 'd1' | 'd2') => {
    sim.hold(`ability.${slot}`);
    sim.step();
    sim.release(`ability.${slot}`);
    sim.step();
  };
  for (let i = 0; i < swaps; i++) { tap('d2'); sim.run(0.25); }
  const stacks = () => sim.combat.effectsFor('dummy').curse;
  const tags = () => { const out: string[] = []; sim.fighter.statusTags(out); return out; };
  return { sim, dummy, hits, haste, tap, stacks, tags };
}

describe('the curse', () => {
  it('gains a stack per night sword cut, never from J, and stops at the most', () => {
    const { sim, hits, stacks } = setup();
    sim.hold('ability.primary');
    sim.run(0.75);
    const cuts = hits.filter((h) => h === 'fnj.slash').length;
    expect(cuts).toBeGreaterThan(1);
    expect(hits).toContain('fnj.punch');
    expect(stacks()).toBe(cuts);
    sim.store.set('fnj.night', 'curseMax', 3);
    sim.run(0.4);
    expect(stacks()).toBe(3);
  });

  it('is only on the night sword', () => {
    for (const swaps of [0, 2]) {
      const { hits, sim, stacks, tap } = setup(swaps);
      tap('primary');
      sim.run(0.7);
      expect(hits).toContain('fnj.slash');
      expect(stacks()).toBe(0);
    }
  });
});

describe('haste', () => {
  it('speeds up every sword and J’s answers with it, then ends on time', () => {
    const count = (swaps: number, hasted: boolean) => {
      const { sim, hits, tap } = setup(1);
      if (hasted) { tap('secondary'); sim.run(0.4); }
      for (let i = 1; i !== swaps; i = (i + 1) % 3) { tap('d2'); sim.run(0.2); }
      sim.hold('ability.primary');
      const at = hits.length;
      sim.run(1);
      const landed = hits.slice(at).filter((h) => h !== 'curse');
      return { slash: landed.filter((h) => h === 'fnj.slash').length, punch: landed.filter((h) => h === 'fnj.punch' || h === 'fnj.orbit').length };
    };
    for (const swaps of [0, 1, 2]) {
      const slow = count(swaps, false), fast = count(swaps, true);
      expect(fast.slash).toBeGreaterThan(slow.slash);
      if (swaps) expect(fast.punch).toBeGreaterThan(slow.punch); // on grass he has the ball
    }
    const { sim, haste, tap, tags } = setup();
    tap('secondary');
    expect(haste).toEqual(['cast']);
    let time = 2 * SIM_DT;
    while (!haste.includes('end') && time < 10) {
      if (haste.length === 2) expect(tags()).toContain('HASTE');
      sim.step();
      time += SIM_DT;
    }
    expect(haste).toEqual(['cast', 'on', 'end']);
    expect(Math.abs(time - 7.35)).toBeLessThan(0.06);
    expect(tags()).not.toContain('HASTE');
  });

  it('is F’s, on the night sword only, and not again while it runs', () => {
    const grass = setup(0);
    grass.tap('secondary');
    expect(grass.haste).toEqual([]);
    const j = setup();
    j.tap('d1');
    j.sim.run(0.3);
    j.tap('secondary');
    expect(j.haste).toEqual([]);
    const again = setup();
    again.tap('secondary');
    again.sim.run(1);
    again.tap('secondary');
    expect(again.haste).toEqual(['cast', 'on']);
  });

  it('stays on F through swaps to J and to every sword', () => {
    for (const swords of [0, 1, 2]) {
      const strokes = (hasted: boolean) => {
        const { sim, tap, tags } = setup();
        const lengths: number[] = [];
        if (hasted) { tap('secondary'); tap('d1'); sim.run(0.6); }
        else { tap('d1'); sim.run(0.6); }
        for (let i = 0; i < swords; i++) { tap('d2'); sim.run(0.3); }
        sim.events.on('ability:used', (e) => { if (e.ability === 'fnj.slash') lengths.push(e.duration!); });
        sim.hold('ability.primary');
        sim.run(1.6);
        expect(sim.fighter.form()).toBe('j');
        if (hasted) expect(tags()).toContain('HASTE');
        return lengths[0]!;
      };
      expect(strokes(true)).toBeCloseTo(strokes(false) / 1.6, 1);
    }
  });

  it('holds LMB and 2 until it takes effect', () => {
    const { sim, hits, haste, tap } = setup();
    tap('secondary');
    tap('d2');
    sim.hold('ability.primary');
    sim.run(0.2);
    expect(hits).toEqual([]);
    expect(sim.fighter.abilityStatus('d2')?.label).toBe('Night sword');
    sim.run(0.2);
    expect(haste).toEqual(['cast', 'on']);
    expect(sim.fighter.abilityStatus('d2')?.label).toBe('Demon sword');
    sim.run(0.5);
    expect(hits).toContain('fnj.slash');
  });

  it('is lost if launched during the cast, kept if launched after, and gone on respawn', () => {
    const early = setup();
    early.tap('secondary');
    early.sim.fighter.launch(new Vector3(0, 3, 0), 0.3, 0);
    early.sim.run(1);
    expect(early.haste).toEqual(['cast', 'end']);
    const late = setup();
    late.tap('secondary');
    late.sim.run(0.5);
    late.sim.fighter.launch(new Vector3(0, 3, 0), 0.3, 0);
    late.sim.run(0.5);
    expect(late.tags()).toContain('HASTE');
    late.sim.fighter.respawn();
    expect(late.tags()).not.toContain('HASTE');
    expect(late.haste).toEqual(['cast', 'on', 'end']);
  });
});

it('thickens the smoke on an enemy with every stack', () => {
  const { sim } = setup(0);
  const view = new CurseView();
  const count = (magnitude: number) => {
    if (magnitude) sim.combat.applyEffect('dummy', sim.fighter.id, { kind: 'curse', magnitude, duration: 5 });
    view.update(sim.combat, SIM_DT);
    return view.mesh.count;
  };
  expect(count(0)).toBe(0);
  expect(count(2)).toBeGreaterThan(0);
  expect(count(8)).toBeGreaterThan(3 * count(2));
  view.dispose();
});

it('draws smoke on the night blade and round a hasted F, and none otherwise', () => {
  const { sim, tap } = setup(0);
  const view = fnj.createPresenter({ def: fnj, store: sim.store, events: sim.events, tuning: sim.motor.baseTuning });
  const aura = () => (view.root.children.at(-1)!.children.at(-1) as unknown as { count: number }).count;
  const draw = () => view.update(sim.motor.interpolate(1), SIM_DT);
  sim.run(0.1, draw);
  expect(aura()).toBe(0);
  tap('d2');
  sim.run(0.3, draw);
  const blade = aura();
  expect(blade).toBeGreaterThan(0);
  tap('secondary');
  sim.run(0.5, draw);
  expect(aura()).toBeGreaterThan(blade);
  sim.run(7.2, draw);
  expect(aura()).toBeLessThanOrEqual(blade + 1);
  view.dispose();
});
