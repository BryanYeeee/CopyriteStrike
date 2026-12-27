import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../../../combat/dummy/TrainingDummy';
import { box, createSim, testLevel } from '../../../../movement/testHarness';
import type { Solid } from '../../../../world/levelTypes';
import { fnj } from '../../definition';

beforeAll(async () => { await RAPIER.init(); });

function setup(solids: Solid[] = []) {
  const sim = createSim({ def: fnj, level: testLevel(solids) });
  sim.place(0, 0, 0);
  const dummies: TrainingDummy[] = [];
  const hits: { at: number; ability: string; target: string; stun: number; launch: number }[] = [];
  const stuns = new Map<string, number>();
  let time = 0;
  sim.events.on('combat:hit', (e) => {
    if (e.ability !== 'curse') hits.push({ at: time, ability: e.ability, target: e.target, stun: stuns.get(e.target) ?? 0, launch: e.launchSpeed });
  });
  const enemy = (id: string, x: number, z: number, scale = 1) => {
    const dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events,
      { position: [x, 0, z], yawDeg: 180, scale }, { id, teamId: 'enemy' });
    sim.combat.add(dummy);
    dummies.push(dummy);
    return dummy;
  };
  const step = () => {
    for (const d of dummies) stuns.set(d.id, d.hitstun);
    sim.step();
    time += 1 / 60;
    for (const d of dummies) d.tick(1 / 60);
    sim.combat.tickEffects(1 / 60);
  };
  const run = (seconds: number) => { for (let i = 0; i < Math.round(seconds * 60); i++) step(); };
  const until = (ability: string, seconds = 6) => {
    const from = hits.length;
    for (let i = 0; i < seconds * 60; i++) {
      step();
      const found = hits.slice(from).find((h) => h.ability === ability);
      if (found) return found;
    }
    throw new Error('no ' + ability + ' after ' + JSON.stringify(hits.slice(from).map((h) => h.ability)));
  };
  const tap = (slot: 'd1' | 'd2') => { sim.hold(`ability.${slot}`); step(); sim.release(`ability.${slot}`); };
  return { sim, hits, enemy, step, run, until, tap };
}

describe('the ball', () => {
  it('hits everyone round J, never faster than its tick, and J doesn’t punch', () => {
    const { sim, hits, enemy, run } = setup();
    const j = sim.motor.snapshot.attachPoint ?? (run(0.05), sim.motor.snapshot.attachPoint!);
    enemy('behind', j.x, j.z + 1.6);
    enemy('right', j.x + 1.6, j.z);
    enemy('far', j.x, j.z + 5);
    const turns: string[] = [];
    sim.events.on('ability:used', (e) => { if (e.ability === 'fnj.orbit') turns.push(e.variant!); });
    sim.hold('ability.primary');
    run(1.5);
    expect(turns).toEqual(['on']); // no flicker between strokes
    const orbit = hits.filter((h) => h.ability === 'fnj.orbit');
    expect(new Set(orbit.map((h) => h.target))).toEqual(new Set(['behind', 'right']));
    for (const id of ['behind', 'right']) {
      const at = orbit.filter((h) => h.target === id).map((h) => h.at);
      expect(at.length).toBeGreaterThanOrEqual(4);
      at.slice(1).forEach((t, i) => expect(t - at[i]!).toBeGreaterThan(0.28));
    }
    expect(hits.some((h) => h.ability === 'fnj.punch')).toBe(false);
    sim.releaseAll();
    run(0.6);
    const count = hits.length;
    run(1);
    expect(hits).toHaveLength(count);
  });

  it('can’t be made to hit faster by tapping', () => {
    const { sim, hits, enemy, run } = setup();
    enemy('a', 1.2, 2.6);
    for (let i = 0; i < 20; i++) {
      sim.hold('ability.primary');
      run(0.05);
      sim.release('ability.primary');
      run(0.05);
    }
    expect(hits.filter((h) => h.ability === 'fnj.orbit').length).toBeLessThanOrEqual(7);
  });
});

describe('the flail', () => {
  for (const [percent, scale] of [[0, 1], [250, 1], [0, 2.2]] as const) {
    it(`drags them 2 m in front of F, stunned, from behind him, at ${percent} % and ${scale}× size`, () => {
      const { sim, enemy, until, step } = setup();
      const dummy = enemy('a', -4, 5, scale);
      sim.hold('ability.primary');
      for (let i = 0; i < 90; i++) step();
      dummy.percent = percent;
      until('fnj.flail');
      for (let i = 0; i < 60 && dummy.reel; i++) step();
      expect(dummy.reel).toBeNull();
      const { x, z } = sim.fighter.position;
      expect(Math.hypot(dummy.position.x - x, dummy.position.z - (z - 2))).toBeLessThan(0.3);
      expect(dummy.hitstun).toBeGreaterThan(0.4);
    });
  }

  it('is stopped by a wall, and by the pair being hit', () => {
    const wall = setup([box([0, 2, 3.5], [30, 4, 0.3])]);
    wall.enemy('a', 0, 5);
    wall.sim.hold('ability.primary');
    wall.run(4);
    expect(wall.hits).toEqual([]);
    const { sim, hits, enemy, run } = setup();
    const moves: string[] = [];
    sim.events.on('ability:used', (e) => moves.push(e.ability));
    enemy('a', -4, 5);
    sim.hold('ability.primary');
    for (let i = 0; i < 300 && !moves.includes('fnj.big'); i++) run(1 / 60);
    sim.releaseAll();
    sim.fighter.launch(new Vector3(0, 2, 0), 0.2, 0);
    run(1);
    expect(moves).toContain('fnj.big');
    expect(hits).toEqual([]);
  });

  it('pelts whoever F has pinned while LMB is held, and leaves them there', () => {
    const { sim, hits, enemy, run } = setup();
    const dummy = enemy('a', 0, -6);
    sim.hold('ability.secondary');
    run(0.7);
    const at = dummy.position.clone();
    sim.hold('ability.primary');
    run(2.5);
    expect(hits.filter((h) => h.ability === 'fnj.flail').length).toBeGreaterThanOrEqual(3);
    expect(hits.some((h) => h.ability === 'fnj.slash')).toBe(false);
    expect(dummy.position.distanceTo(at)).toBeLessThan(0.05);
    expect(dummy.reel).not.toBeNull();
    sim.release('ability.secondary');
    run(0.6);
    expect(hits.some((h) => h.ability === 'fnj.slash')).toBe(true); // and straight back to the combo
  });
});

/** `steady`: the percent they are kept at; without it, it builds up. */
function rotate(bigs: readonly string[], steady?: number) {
  const { sim, hits, enemy, run, until, tap } = setup();
  const dummy = enemy('a', 0, -4);
  run(0.05);
  sim.hold('ability.primary');
  for (const big of bigs) {
    until(big);
    if (steady !== undefined) dummy.percent = steady;
    const from = hits.length;
    tap('d2');
    run(0.8);
    const first = hits.slice(from).find((h) => h.ability === 'fnj.slash' && h.launch > 0);
    expect(first, big).toBeDefined();
    expect(first!.stun, big).toBeGreaterThan(0);
  }
}

describe('grass → night → demon → grass, 2 on every big attack', () => {
  const LAP = ['fnj.flail', 'fnj.hammer', 'fnj.bat'];

  it('goes all the way round from 0 %', () => rotate(LAP));

  // From about 40 %, five whip cracks in a row launch them out of the flail's range.
  it('never ends while their percent is low', () => {
    for (const percent of [0, 20]) rotate([...LAP, ...LAP, ...LAP, 'fnj.flail'], percent);
  });
});
