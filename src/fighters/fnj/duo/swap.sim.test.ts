import RAPIER from '@dimforge/rapier3d-compat';
import { MathUtils, Vector3 } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { TrainingDummy } from '../../../combat/dummy/TrainingDummy';
import { SIM_DT } from '../../../core/constants';
import type { GameEvents } from '../../../core/events';
import { box, createSim, testLevel } from '../../../movement/testHarness';
import type { Solid } from '../../../world/levelTypes';
import { fnj } from '../definition';
import { J_BODY } from './formation';

beforeAll(async () => { await RAPIER.init(); });

const LANE = Math.PI / 4;

function setup(solids: Solid[] = []) {
  const sim = createSim({ def: fnj, level: testLevel(solids) });
  sim.place(0, 0, 0);
  const turns: GameEvents['camera:lookTurn'][] = [];
  sim.events.on('camera:lookTurn', (e) => turns.push(e));
  const swap = () => {
    sim.hold('ability.d1');
    sim.step();
    sim.release('ability.d1');
  };
  const partner = () => sim.motor.snapshot.attachPoint!.clone();
  const leader = () => sim.fighter.position.clone();
  return { sim, turns, swap, partner, leader };
}

it('swaps with neither body moving, there and back', () => {
  const { sim, swap, partner, leader } = setup();
  const f = leader(), j = partner();
  swap();
  expect(sim.fighter.form()).toBe('j');
  expect(leader().distanceTo(j)).toBeLessThan(0.03);
  expect(Math.hypot(partner().x - f.x, partner().z - f.z)).toBeLessThan(0.01);
  sim.run(0.5);
  expect(Math.hypot(partner().x - f.x, partner().z - f.z)).toBeLessThan(0.01);
  expect(sim.fighter.height).toBeCloseTo(J_BODY.standingHeight);
  swap();
  sim.run(0.5);
  expect(sim.fighter.form()).toBeNull();
  expect(Math.hypot(leader().x - f.x, leader().z - f.z)).toBeLessThan(0.01);
  expect(Math.hypot(partner().x - j.x, partner().z - j.z)).toBeLessThan(0.01);
});

it('turns the camera right onto J and left onto F, keeping the pitch', () => {
  const { sim, turns, swap } = setup();
  sim.look.yaw = 1;
  sim.look.pitch = -0.3;
  swap();
  expect(turns[0]!.yaw).toBeCloseTo(1 - LANE);
  expect(turns[0]!.pitch).toBeCloseTo(-0.3);
  expect(turns[0]!.time).toBeCloseTo(0.22);
  sim.run(0.3);
  swap();
  expect(turns[1]!.yaw).toBeCloseTo(1 + LANE);
});

it('keeps the velocity on the run and in the air', () => {
  const { sim, swap } = setup();
  sim.hold('move.forward', 'sprintDodge');
  sim.run(1);
  const speed = sim.speed();
  expect(speed).toBeGreaterThan(10);
  swap();
  expect(sim.speed()).toBeGreaterThan(speed * 0.97);
  sim.hold('jump');
  sim.run(0.15);
  const before = sim.motor.velocity.y;
  swap();
  expect(sim.fighter.form()).toBeNull();
  expect(sim.motor.velocity.y).toBeGreaterThan(before - 1.5);
  expect(sim.fighter.grounded).toBe(false);
});

it('undoes the swap when F doesn’t fit, and says so', () => {
  // J is short enough for the ledge on the left; F, who stands there, isn't.
  const { sim, swap, leader, partner, turns } = setup([box([-1.4, 2, 0], [1.6, 0.9, 6])]);
  swap();
  sim.run(0.3);
  expect(sim.fighter.form()).toBe('j');
  sim.place(0.1, 0, 0);
  sim.run(0.3);
  const j = leader(), f = partner(), count = turns.length;
  swap();
  expect(sim.fighter.form()).toBe('j');
  expect(sim.fighter.abilityStatus('d1')?.label).toBe('No room');
  expect(turns).toHaveLength(count);
  expect(leader().distanceTo(j)).toBeLessThan(0.02);
  expect(partner().distanceTo(f)).toBeLessThan(0.02);
  expect(sim.fighter.height).toBeCloseTo(J_BODY.standingHeight);
  sim.run(0.7);
  expect(sim.fighter.abilityStatus('d1')?.label).toBe('Be F');
});

it('waits for the leader’s contact, then lets the partner finish and hands the combo over', () => {
  const { sim, swap } = setup();
  sim.combat.add(new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events,
    { position: [0, 0, -1.2], yawDeg: 180 }, { id: 'dummy', teamId: 'enemy' }));
  const hits: string[] = [];
  sim.events.on('combat:hit', (e) => hits.push(e.ability));
  sim.hold('ability.d2');
  sim.step();
  sim.release('ability.d2');
  sim.run(0.3);
  sim.hold('ability.primary');
  sim.run(0.05);
  swap();
  expect(sim.fighter.form()).toBeNull();
  sim.run(0.12);
  expect(hits).toEqual(['fnj.slash']);
  expect(sim.fighter.form()).toBe('j');
  sim.run(0.25);
  expect(hits.slice(0, 2)).toEqual(['fnj.slash', 'fnj.punch']);
  sim.run(0.4);
  expect(hits.slice(2)).toContain('fnj.punch');
});

it('swaps back and forth beside a wall without entering it', () => {
  const { sim, swap, leader, partner } = setup([box([2, 2, 0], [1, 4, 20])]);
  sim.place(0.9, 0, 0);
  sim.run(0.3);
  for (let i = 0; i < 4; i++) {
    swap();
    sim.run(0.3);
    expect(sim.fighter.form()).toBe(i % 2 ? null : 'j');
    for (const p of [leader(), partner()]) expect(p.x).toBeLessThan(1.5 - 0.33);
  }
});

it('works on a slope', () => {
  const { sim, swap } = setup([box([0, -0.4, 0], [30, 1, 30], [20, 0, 0])]);
  sim.place(0, 0.8, 0);
  sim.run(0.6);
  for (let i = 0; i < 4; i++) {
    swap();
    sim.run(0.3);
    expect(sim.fighter.form()).toBe(i % 2 ? null : 'j');
  }
});

it('publishes the partner every tick, never through a wall', () => {
  const { sim, partner } = setup([box([0, 2, -6], [30, 4, 1])]);
  sim.hold('move.forward', 'move.right');
  sim.run(1.8, () => {
    expect(sim.motor.snapshot.attachPoint).not.toBeNull();
    expect(partner().z).toBeGreaterThan(-5.5 + 0.35);
  });
  sim.fighter.respawn();
  sim.step();
  expect(sim.motor.snapshot.attachPoint).not.toBeNull();
});

it('runs round after a quick turn at no more than the catch-up speed', () => {
  const { sim, partner } = setup();
  sim.run(0.2);
  const last = partner();
  sim.look.yaw = Math.PI;
  sim.hold('move.forward');
  let fastest = 0;
  sim.run(0.6, () => {
    fastest = Math.max(fastest, Math.hypot(partner().x - last.x, partner().z - last.z) / SIM_DT);
    last.copy(partner());
  });
  expect(fastest).toBeLessThan(30.01);
  const offset = partner().sub(sim.fighter.position);
  expect(offset.x).toBeLessThan(-0.9);
});

it('centres the camera, and lowers it for J', () => {
  const { sim, swap } = setup();
  expect(sim.fighter.cameraShift()).toMatchObject({ centred: true, up: 0 });
  swap();
  expect(sim.fighter.cameraShift()).toMatchObject({ centred: true, up: -0.75 });
});

it('draws both where they stand: angled out at rest, together on the run, still through a swap', () => {
  const { sim, swap } = setup();
  const view = fnj.createPresenter({ def: fnj, store: sim.store, events: sim.events, tuning: sim.motor.baseTuning });
  const f = view.root.getObjectByName('F')!, j = view.root.getObjectByName('J')!;
  const draw = () => view.update(sim.motor.interpolate(1), SIM_DT);
  sim.run(0.5, draw);
  expect(MathUtils.radToDeg(f.rotation.y - j.rotation.y)).toBeCloseTo(45, 0);
  const spots = [f, j].map((o) => ({ at: o.position.clone(), yaw: o.rotation.y }));
  swap();
  draw();
  sim.run(0.5, () => {
    draw();
    [f, j].forEach((o, i) => {
      expect(o.position.distanceTo(spots[i]!.at)).toBeLessThan(0.04);
      expect(Math.abs(o.rotation.y - spots[i]!.yaw)).toBeLessThan(0.05);
    });
  });
  sim.hold('move.forward');
  sim.run(1, draw);
  expect(f.rotation.y).toBeCloseTo(j.rotation.y, 1);
  view.dispose();
});

it('drops a waiting press on a launch and restores F on respawn', () => {
  const { sim, swap } = setup();
  sim.hold('ability.primary');
  sim.run(0.03);
  swap();
  sim.fighter.launch(new Vector3(0, 6, 0), 0.4, 0);
  sim.releaseAll();
  sim.run(1.5);
  expect(sim.fighter.form()).toBeNull();
  swap();
  expect(sim.fighter.form()).toBe('j');
  sim.fighter.respawn();
  sim.step();
  expect(sim.fighter.form()).toBeNull();
  expect(sim.fighter.height).toBe(fnj.body.standingHeight);
});
