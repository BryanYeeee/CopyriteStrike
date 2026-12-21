import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, it } from 'vitest';
import { TrainingDummy } from '../../../combat/dummy/TrainingDummy';
import { SIM_DT } from '../../../core/constants';
import { createSim } from '../../../movement/testHarness';
import { mman } from '../definition';

beforeAll(async () => { await RAPIER.init(); });

function setup(y = 0) {
  const sim = createSim({ def: mman });
  sim.place(0, 0, 0);
  if (y > 0) sim.motor.teleport(sim.motor.position.clone().setY(y));
  return sim;
}
type Sim = ReturnType<typeof setup>;

function tap(sim: Sim) {
  sim.hold('ability.secondary');
  sim.step();
  sim.release('ability.secondary');
  sim.step();
}

it('bursts on a tap, then comes back down, and waits out its cooldown', () => {
  const sim = setup();
  tap(sim);
  expect(sim.motor.snapshot.pose).toBe('mman.zoom.burst');
  expect(sim.motor.velocity.length()).toBeCloseTo(48, 0);
  sim.run(0.5);
  expect(sim.motor.stateId).not.toBe('mman.zoom');
  expect(sim.motor.velocity.length()).toBeLessThan(2);
});

it('winds up slowly, zooms toward the camera, turns with it and drifts out on release', () => {
  const sim = setup(15);
  sim.hold('ability.secondary');
  sim.run(0.23);
  expect(sim.motor.snapshot.pose).toBe('mman.zoom.windup');
  sim.run(0.2);
  expect(sim.motor.snapshot.pose).toBe('mman.zoom');
  expect(sim.motor.velocity.length()).toBeCloseTo(34, 0);
  const y = sim.motor.position.y;
  sim.look.yaw += Math.PI / 2;
  sim.run(0.5);
  const { x, z } = sim.motor.velocity;
  expect(-x * Math.sin(sim.look.yaw) - z * Math.cos(sim.look.yaw)).toBeGreaterThan(30);
  expect(Math.abs(sim.motor.position.y - y)).toBeLessThan(1);
  sim.release('ability.secondary');
  sim.run(0.06);
  expect(sim.motor.snapshot.pose).toBe('mman.zoom.drift');
  sim.run(0.2);
  expect(sim.motor.stateId).toBe('air');
});

it('ignores the dodge, and gives LMB to alternating fly-by punches no faster than the interval', () => {
  const sim = setup(15);
  const hands: (string | undefined)[] = [];
  let strokes = 0;
  sim.events.on('ability:used', ({ ability, hand }) => {
    if (ability === 'mman.zoom') hands.push(hand);
    if (ability === 'mman.punch') strokes++;
  });
  sim.hold('ability.secondary');
  sim.run(0.4);
  sim.hold('sprintDodge');
  sim.step();
  sim.release('sprintDodge');
  sim.run(0.05);
  expect(sim.motor.stateId).toBe('mman.zoom');
  for (let i = 0; i < 10; i++) {
    sim.hold('ability.primary');
    sim.run(0.03);
    sim.release('ability.primary');
    sim.run(0.03);
  }
  expect(hands.slice(0, 3)).toEqual(['L', 'R', 'L']);
  expect(hands.length).toBeLessThanOrEqual(4);
  expect(strokes).toBe(0);
});

it('hits what it flies past once per punch', () => {
  const sim = setup();
  const yaw = sim.look.yaw;
  const at = sim.motor.position;
  const dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events, {
    position: [at.x - Math.sin(yaw) * 8, at.y, at.z - Math.cos(yaw) * 8], yawDeg: 0,
  });
  sim.combat.add(dummy);
  let hits = 0;
  sim.events.on('combat:hit', ({ ability }) => { if (ability === 'mman.zoom') hits++; });
  const run = (s: number) => sim.run(s, () => dummy.tick(SIM_DT));
  sim.hold('ability.secondary');
  run(0.36);
  sim.hold('ability.primary');
  run(0.2);
  expect(hits).toBe(1);
});

it('takes a tap straight after a held zoom is let go', () => {
  const sim = setup(15);
  sim.hold('ability.secondary');
  sim.run(0.5);
  sim.release('ability.secondary');
  sim.step();
  tap(sim);
  expect(sim.motor.snapshot.pose).toBe('mman.zoom.burst');
  expect(sim.motor.velocity.length()).toBeCloseTo(48, 0);
});

it('holds a punch asked for in the startup until the windup ends, then repeats while held', () => {
  const sim = setup(15);
  let punches = 0;
  let strokes = 0;
  sim.events.on('ability:used', ({ ability }) => {
    if (ability === 'mman.zoom') punches++;
    if (ability === 'mman.punch') strokes++;
  });
  sim.hold('ability.secondary');
  sim.run(0.05);
  sim.hold('ability.primary');
  sim.run(0.18);
  expect(punches).toBe(0);
  sim.run(0.12);
  expect(punches).toBe(1);
  sim.run(0.65);
  expect(punches).toBe(3);
  expect(strokes).toBe(0);
});

it('keeps a tapped LMB from the startup for when the zoom begins', () => {
  const sim = setup(15);
  let punches = 0;
  sim.events.on('ability:used', ({ ability }) => { if (ability === 'mman.zoom') punches++; });
  sim.hold('ability.secondary');
  sim.run(0.05);
  sim.hold('ability.primary');
  sim.run(0.03);
  sim.release('ability.primary');
  sim.run(0.5);
  expect(punches).toBe(1);
});
