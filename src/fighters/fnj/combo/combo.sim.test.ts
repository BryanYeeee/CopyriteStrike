import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../../combat/dummy/TrainingDummy';
import type { GameEvents } from '../../../core/events';
import { box, createSim, testLevel } from '../../../movement/testHarness';
import type { Solid } from '../../../world/levelTypes';
import { fnj } from '../definition';

beforeAll(async () => { await RAPIER.init(); });

function setup(solids: Solid[] = []) {
  const sim = createSim({ def: fnj, level: testLevel(solids) });
  sim.place(0, 0, 0);
  const hits: GameEvents['combat:hit'][] = [];
  sim.events.on('combat:hit', (e) => { if (e.ability !== 'curse') hits.push({ ...e }); });
  const enemy = (id: string, x: number, z: number, teamId = 'enemy') => {
    const dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events,
      { position: [x, 0, z], yawDeg: 180 }, { id, teamId });
    sim.combat.add(dummy);
    return dummy;
  };
  const tap = (slot: 'primary' | 'd1' | 'd2') => {
    sim.hold(`ability.${slot}`);
    sim.step();
    sim.release(`ability.${slot}`);
    sim.step();
  };
  return { sim, hits, enemy, tap };
}

describe('the combo', () => {
  it('lands J’s fists between the night sword’s cuts while LMB is held', () => {
    const { sim, hits, enemy, tap } = setup();
    enemy('a', 0, -1.6);
    tap('d2');
    sim.run(0.3);
    sim.hold('ability.primary');
    sim.run(1.25); // the five pokes
    const moves = hits.map((h) => h.ability);
    expect(moves.length).toBeGreaterThanOrEqual(8);
    moves.forEach((m, i) => expect(m).toBe(i % 2 ? 'fnj.punch' : 'fnj.slash'));
    expect(hits.filter((h) => h.ability === 'fnj.slash').slice(0, 4).map((h) => h.damage)).toEqual([2, 2, 2.5, 2]);
  });

  it('buffers one press, and no more', () => {
    const { sim, hits, enemy, tap } = setup();
    enemy('a', 0, -1.4);
    for (let i = 0; i < 4; i++) tap('primary');
    sim.run(1.5);
    expect(hits.filter((h) => h.ability === 'fnj.slash')).toHaveLength(2);
  });

  it('brings J’s big attack only to a held LMB: taps get his fists', () => {
    for (const sword of [1, 2]) {
      const { sim, enemy, tap } = setup();
      const moves: string[] = [];
      sim.events.on('ability:used', (e) => moves.push(e.ability));
      enemy('a', 0, -1.4);
      for (let i = 0; i < sword; i++) { tap('d2'); sim.run(0.3); }
      for (let i = 0; i < 40; i++) {
        sim.hold('ability.primary');
        sim.run(0.1);
        sim.release('ability.primary');
        sim.run(0.1);
      }
      expect(moves).not.toContain('fnj.big');
      expect(moves.filter((m) => m === 'fnj.punch').length).toBeGreaterThan(5);
      sim.hold('ability.primary');
      sim.run(2.2);
      expect(moves).toContain('fnj.big');
    }
  });

  it('gives a new sword its full run-up, but keeps the count through a leader swap', () => {
    const { sim, enemy, tap } = setup();
    enemy('a', 0, -1.4);
    const progress = () => sim.fighter.abilityStatus('primary')!.progress;
    tap('primary');
    sim.run(0.35);
    tap('primary');
    sim.run(0.3);
    expect(progress()).toBeCloseTo(2 / 5);
    tap('d1');
    sim.run(0.1);
    expect(progress()).toBeCloseTo(2 / 4); // F's big attacks come every 4
    tap('d2');
    expect(progress()).toBeUndefined();
  });

  it('steps in on an enemy out of reach, and stands still with nobody there', () => {
    for (const near of [true, false]) {
      const { sim, hits, enemy, tap } = setup();
      if (near) enemy('a', 0, -3.8);
      tap('d2');
      sim.run(0.3);
      tap('primary');
      sim.run(0.5);
      expect(-sim.fighter.position.z > 0.5).toBe(near);
      expect(hits.some((h) => h.ability === 'fnj.slash')).toBe(near);
    }
  });
});

describe('targeting', () => {
  it('hits everyone in the leader’s arc with one stroke', () => {
    const { sim, hits, enemy, tap } = setup();
    enemy('a', -0.7, -1.4);
    enemy('b', 0.7, -1.4);
    enemy('behind', 0, 2.4);
    tap('primary');
    sim.run(0.3);
    expect(hits.filter((h) => h.ability === 'fnj.slash').map((h) => h.target).sort()).toEqual(['a', 'b']);
  });

  it('sends the partner to the mark, away from an enemy in its lane', () => {
    const { sim, hits, enemy, tap } = setup();
    enemy('mark', 0, -1.6);
    tap('d2');
    sim.run(0.3);
    const partner = sim.motor.snapshot.attachPoint!;
    enemy('lane', partner.x + 1.7, partner.z - 1.7);
    tap('primary');
    sim.run(0.5);
    const punched = hits.filter((h) => h.ability === 'fnj.punch').map((h) => h.target);
    expect(punched).toContain('mark');
  });

  it('still covers the lane when the leader has hit nobody', () => {
    const { sim, hits, enemy, tap } = setup();
    const partner = sim.motor.snapshot.attachPoint!;
    enemy('lane', partner.x + 2.3, partner.z - 2.3);
    tap('d2');
    sim.run(0.3);
    tap('primary');
    sim.run(0.5);
    expect(hits.map((h) => [h.ability, h.target])).toEqual([['fnj.punch', 'lane']]);
  });

  it('spares allies and stops at cover', () => {
    const ally = setup();
    ally.enemy('friend', 0, -1.4, 'player');
    const cover = setup([box([0, 1.5, -1.2], [8, 3, 0.2])]);
    cover.enemy('a', 0, -2);
    for (const { sim, hits } of [ally, cover]) {
      sim.hold('ability.primary');
      sim.run(1);
      expect(hits).toEqual([]);
    }
  });
});
