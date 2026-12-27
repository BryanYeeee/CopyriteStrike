import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../../combat/dummy/TrainingDummy';
import { box, createSim, testLevel } from '../../../movement/testHarness';
import { facingDirection } from '../../../movement/states/common';
import type { Solid } from '../../../world/levelTypes';
import type { Duo } from '../duo/Duo';
import { fnj } from '../definition';

beforeAll(async () => { await RAPIER.init(); });

function setup(at: [number, number, number] = [0, 0, -6], { solids = [] as Solid[], teamId = 'enemy' } = {}) {
  const sim = createSim({ def: fnj, level: testLevel(solids) });
  sim.place(0, 0, 0);
  const dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events,
    { position: at, yawDeg: 180 }, { id: 'dummy', teamId });
  sim.combat.add(dummy);
  const hits: string[] = [];
  sim.events.on('combat:hit', (e) => hits.push(e.ability));
  const run = (seconds: number, each?: () => void) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) { sim.step(); dummy.tick(1 / 60); each?.(); }
  };
  const press = () => sim.hold('ability.secondary');
  const release = () => sim.release('ability.secondary');
  const busy = () => sim.fighter.abilityStatus('secondary')!.active;
  return { sim, dummy, hits, run, press, release, busy };
}

describe('holding the snare', () => {
  for (const percent of [0, 250]) {
    it(`lifts them, slams them down, and keeps them there until release, at ${percent} %`, () => {
      const { dummy, hits, run, press, release, busy } = setup();
      dummy.percent = percent;
      press();
      let top = 0;
      run(0.5, () => { top = Math.max(top, dummy.position.y); });
      expect(top).toBeGreaterThan(0.6);
      expect(hits).toEqual(['fnj.snare']);
      expect(dummy.percent).toBe(percent + 8);
      const at = dummy.position.clone();
      expect(at.y).toBeLessThan(0.1);
      expect(at.z).toBeCloseTo(-6, 1);
      run(5);
      expect(dummy.reel).not.toBeNull();
      expect(dummy.position.distanceTo(at)).toBeLessThan(0.05);
      release();
      run(0.05);
      expect(dummy.reel).toBeNull();
      run(0.2);
      expect(busy()).toBe(false);
    });
  }

  it('brings an airborne enemy down to the floor', () => {
    const { dummy, run, press } = setup([0, 1.6, -7]);
    dummy.grounded = false;
    dummy.velocity.y = 4;
    press();
    run(0.8);
    expect(dummy.position.y).toBeLessThan(0.1);
    expect(dummy.reel).not.toBeNull();
  });

  it('holds on whatever F does: running far off, jumping, rolling, or a wall between', () => {
    const { sim, dummy, run, press, release } = setup([0, 0, -6], { solids: [box([4, 2, -6], [0.4, 4, 6])] });
    press();
    run(0.6);
    const at = dummy.position.clone();
    const held = () => {
      expect(dummy.reel).not.toBeNull();
      expect(dummy.position.distanceTo(at)).toBeLessThan(0.05);
    };
    sim.place(8, 0, -6);
    run(0.5, held);
    sim.hold('sprintDodge', 'move.back');
    run(3, held);
    expect(sim.fighter.position.distanceTo(at)).toBeGreaterThan(20);
    sim.hold('jump');
    run(0.6, held);
    sim.release('jump');
    sim.release('sprintDodge');
    run(1, held);
    sim.hold('sprintDodge');
    run(0.05, held);
    sim.release('sprintDodge');
    run(0.1, held);
    expect(sim.motor.stateId).toBe('roll');
    run(1, held);
    release();
    run(0.05);
    expect(dummy.reel).toBeNull();
  });

  it('lets go when the target resets, he is launched, or he respawns', () => {
    const cases: ((s: ReturnType<typeof setup>) => void)[] = [
      ({ dummy }) => dummy.reset(),
      ({ sim }) => sim.fighter.launch(new Vector3(0, 3, 0), 0.3, 0),
      ({ sim }) => sim.fighter.respawn(),
    ];
    for (const interrupt of cases) {
      const s = setup();
      s.press();
      s.run(0.6);
      expect(s.dummy.reel).not.toBeNull();
      interrupt(s);
      s.run(0.05);
      expect(s.dummy.reel).toBeNull();
      s.release();
      s.run(0.6);
      expect(s.busy()).toBe(false);
    }
  });

  it('makes a sword change wait for the release', () => {
    const { sim, run, press, release } = setup();
    press();
    run(0.6);
    sim.hold('ability.d2');
    run(0.1);
    expect(sim.fighter.abilityStatus('d2')?.label).toBe('Grass sword');
    release();
    run(0.2);
    expect(sim.fighter.abilityStatus('d2')?.label).toBe('Night sword');
  });
});

describe('tapping it', () => {
  for (const [percent, hold] of [[0, 0.05], [250, 0.05], [0, 0.17]] as const) {
    it(`lands them in front of J, stunned, at ${percent} % after ${hold} s`, () => {
      const { sim, dummy, hits, run, press, release } = setup();
      dummy.percent = percent;
      let shown = 0;
      sim.events.on('ability:used', (e) => { if (e.ability === 'fnj.snare' && e.variant === 'yank') shown++; });
      press();
      run(hold);
      release();
      for (let i = 0; i < 60 && !(hits.length && !dummy.reel); i++) run(1 / 60);
      expect(hits).toEqual(['fnj.yank']);
      expect(shown).toBe(1);
      const { partner } = sim.fighter.abilityModules.find((m) => m.id === 'fnj.duo') as Duo;
      const spot = facingDirection(partner.yaw, new Vector3()).multiplyScalar(1.6).add(partner.position);
      expect(Math.hypot(dummy.position.x - spot.x, dummy.position.z - spot.z)).toBeLessThan(0.35);
      expect(dummy.hitstun).toBeGreaterThan(0.3);
    });
  }
});

it('keeps trying while it is held', () => {
  const s = setup([0, 0, -60]);
  s.press();
  s.run(1);
  expect(s.dummy.reel).toBeNull();
  s.dummy.follow(new Vector3(0, 0, -10));
  s.run(1);
  expect(s.dummy.reel).not.toBeNull();
});

it('helps the aim a little, and misses allies, cover, and whoever is too far or too wide', () => {
  const caught = (s: ReturnType<typeof setup>) => { s.press(); s.run(0.6); return !!s.dummy.reel; };
  expect(caught(setup([0.9, 0, -7]))).toBe(true);
  expect(caught(setup([0, 0, -44]))).toBe(true);
  expect(caught(setup([5, 0, -5]))).toBe(false);
  expect(caught(setup([0, 0, -50]))).toBe(false);
  expect(caught(setup([0, 0, -6], { teamId: 'player' }))).toBe(false);
  const miss = setup([0, 0, -6], { solids: [box([0, 2, -3], [6, 4, 0.3])] });
  expect(caught(miss)).toBe(false);
  miss.release();
  miss.run(0.6);
  expect(miss.busy()).toBe(false);
});
