import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../../../combat/dummy/TrainingDummy';
import { createSim } from '../../../../movement/testHarness';
import { fnj } from '../../definition';

beforeAll(async () => { await RAPIER.init(); });

/** The middle of the grass sword's tip zone. */
const TIP = 35 - 6.5 / 2;

function setup(distance: number, scale = 1) {
  const sim = createSim({ def: fnj });
  sim.place(0, 0, 0);
  const dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events,
    { position: [0, 0, -distance], yawDeg: 180, scale }, { id: 'dummy', teamId: 'enemy' });
  sim.combat.add(dummy);
  const hits: { ability: string; damage: number; launch: number; stun: number }[] = [];
  const moves: string[] = [];
  let stun = 0;
  sim.events.on('combat:hit', (e) => {
    if (e.ability !== 'curse') hits.push({ ability: e.ability, damage: e.damage, launch: e.launchSpeed, stun });
  });
  sim.events.on('ability:used', (e) => moves.push(e.ability));
  const step = () => {
    stun = dummy.hitstun;
    sim.step();
    dummy.tick(1 / 60);
    sim.combat.tickEffects(1 / 60);
  };
  const run = (seconds: number) => { for (let i = 0; i < Math.round(seconds * 60); i++) step(); };
  const tap = (slot: 'primary' | 'd1' | 'd2') => {
    sim.hold(`ability.${slot}`);
    step();
    sim.release(`ability.${slot}`);
  };
  const demon = () => { for (let i = 0; i < 2; i++) { tap('d2'); run(0.3); } };
  const untilBat = () => {
    for (let i = 0; i < 400 && !hits.some((h) => h.ability === 'fnj.bat'); i++) step();
    expect(hits.at(-1)?.ability).toBe('fnj.bat');
  };
  const ahead = () => Math.hypot(dummy.position.x - sim.fighter.position.x, dummy.position.z - sim.fighter.position.z);
  return { sim, dummy, hits, moves, step, run, tap, demon, untilBat, ahead };
}

describe('the grass whip', () => {
  const lash = (distance: number) => {
    const s = setup(distance);
    s.tap('primary');
    s.run(0.35);
    return s;
  };

  it('cracks only in the tip zone', () => {
    const near = lash(15), tip = lash(TIP);
    expect(near.hits[0]).toMatchObject({ ability: 'fnj.slash', damage: 4 });
    expect(near.moves).not.toContain('fnj.tip');
    expect(tip.hits[0]).toMatchObject({ ability: 'fnj.slash', damage: 8 });
    expect(tip.moves).toContain('fnj.tip');
    expect(tip.hits[0]!.launch).toBeGreaterThan(3 * near.hits[0]!.launch);
  });

  it('keeps his distance: he closes in from outside the tip, never from inside it', () => {
    expect(lash(15).sim.fighter.position.z).toBeCloseTo(0, 1);
    const far = lash(35.8);
    expect(far.sim.fighter.position.z).toBeLessThan(-0.5);
    expect(far.moves).toContain('fnj.tip');
  });
});

describe('the bat', () => {
  for (const [percent, scale] of [[0, 1], [250, 1], [0, 2.2]] as const) {
    it(`puts them at the grass sword's tip, stunned, at ${percent} % and ${scale}× size`, () => {
      const { sim, dummy, untilBat, run, step, demon, ahead, moves } = setup(2, scale);
      demon();
      sim.hold('ability.primary');
      for (let i = 0; i < 400 && !moves.includes('fnj.big'); i++) step();
      dummy.percent = percent;
      untilBat();
      const from = sim.fighter.position.clone();
      for (let i = 0; i < 40 && dummy.reel; i++) step();
      expect(dummy.reel).toBeNull();
      expect(Math.hypot(dummy.position.x - from.x, dummy.position.z - from.z)).toBeCloseTo(TIP, 0);
      expect(Math.abs(ahead() - TIP)).toBeLessThan(0.5);
      expect(dummy.hitstun).toBeGreaterThan(0.4);
      const at = dummy.position.clone();
      run(0.3);
      expect(Math.hypot(dummy.position.x - at.x, dummy.position.z - at.z)).toBeLessThan(0.1);
    });
  }

  it('comes out with nobody there, and hits whoever steps in before it lands', () => {
    for (const late of [false, true]) {
      const { sim, dummy, hits, moves, run, step, demon } = setup(80);
      demon();
      sim.hold('ability.primary');
      for (let i = 0; i < 400 && !moves.includes('fnj.big'); i++) step();
      expect(moves).toContain('fnj.big');
      if (late) dummy.follow(new Vector3(0, 0, -2));
      run(0.8);
      expect(moves).toContain('fnj.cue');
      expect(hits.some((h) => h.ability === 'fnj.bat')).toBe(late);
    }
  });

  it('is dropped if the pair are hit first', () => {
    const { sim, hits, moves, step, run, demon } = setup(2);
    demon();
    sim.hold('ability.primary');
    for (let i = 0; i < 400 && !moves.includes('fnj.big'); i++) step();
    sim.releaseAll();
    sim.fighter.launch(new Vector3(0, 2, 0), 0.2, 0);
    run(1);
    expect(hits.some((h) => h.ability === 'fnj.bat')).toBe(false);
  });
});

it('the sandwich, demon → grass: 2 on the bat cracks them at the tip while they are stunned', () => {
  const { sim, hits, moves, untilBat, tap, run, demon } = setup(2);
  demon();
  sim.hold('ability.primary');
  untilBat();
  const from = hits.length;
  tap('d2');
  run(0.7);
  expect(sim.fighter.abilityStatus('d2')?.label).toBe('Grass sword');
  const first = hits.slice(from).find((h) => h.ability === 'fnj.slash')!;
  expect(first.damage).toBe(8);
  expect(first.stun).toBeGreaterThan(0);
  expect(first.launch).toBeGreaterThan(5);
  expect(moves).toContain('fnj.tip');
});
