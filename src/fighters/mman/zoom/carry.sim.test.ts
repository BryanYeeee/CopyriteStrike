import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, it } from 'vitest';
import { TrainingDummy } from '../../../combat/dummy/TrainingDummy';
import { SIM_DT } from '../../../core/constants';
import { createSim } from '../../../movement/testHarness';
import { mman } from '../definition';

beforeAll(async () => { await RAPIER.init(); });

/** Zooms level into a dummy hanging 8 m ahead. */
function setup() {
  const sim = createSim({ def: mman });
  sim.place(0, 0, 0);
  sim.motor.teleport(sim.motor.position.clone().setY(15));
  const { yaw } = sim.look;
  const at = sim.motor.position;
  const dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events, {
    position: [at.x - Math.sin(yaw) * 8, 15, at.z - Math.cos(yaw) * 8], yawDeg: 0,
  });
  sim.combat.add(dummy);
  sim.look.pitch = 0;
  const used: string[] = [];
  sim.events.on('combat:hit', ({ ability }) => used.push(ability!));
  // It hangs in the air until it is picked up.
  let taken = false;
  const run = (seconds: number) => sim.run(seconds, () => {
    taken ||= dummy.reel !== null;
    if (taken) dummy.tick(SIM_DT);
  });
  sim.hold('ability.secondary');
  for (let i = 0; i < 90 && !dummy.reel; i++) run(SIM_DT);
  return { sim, dummy, run, used };
}

it('picks them up on contact and keeps them out in front', () => {
  const { sim, dummy, run, used } = setup();
  expect(dummy.reel?.follow).toBe(true);
  run(0.4);
  expect(sim.motor.snapshot.pose).toBe('mman.zoom.carry');
  expect(dummy.position.distanceTo(sim.motor.position)).toBeLessThan(3);
  expect(dummy.percent).toBe(0);
  expect(used).toEqual([]);
});

it('launch-punches them where he aims and zooms on', () => {
  const { sim, dummy, run, used } = setup();
  run(0.2);
  sim.hold('ability.primary');
  run(0.05);
  sim.release('ability.primary');
  run(0.25);
  expect(used).toEqual(['mman.carry']);
  expect(dummy.percent).toBe(7);
  expect(dummy.reel).toBeNull();
  const { yaw } = sim.look;
  expect(-dummy.velocity.x * Math.sin(yaw) - dummy.velocity.z * Math.cos(yaw)).toBeGreaterThan(10);
  expect(sim.motor.stateId).toBe('mman.zoom');
});

it('sends them just ahead of him, at any percent, to be caught again', () => {
  const { sim, dummy, run } = setup();
  dummy.percent = 150;
  run(0.2);
  sim.hold('ability.primary');
  run(0.05);
  sim.release('ability.primary');
  run(0.3);
  const ahead = dummy.position.distanceTo(sim.motor.position);
  expect(ahead).toBeLessThan(5);
  for (let i = 0; i < 60 && !dummy.reel; i++) run(SIM_DT);
  expect(dummy.reel).not.toBeNull();
});

it('throws them up high when RMB is let go', () => {
  const { sim, dummy, run } = setup();
  run(0.2);
  sim.release('ability.secondary');
  run(0.15);
  expect(dummy.reel).toBeNull();
  expect(dummy.percent).toBe(3);
  expect(dummy.velocity.y).toBeGreaterThan(8);
});

it('drops them when he is hit', () => {
  const { sim, dummy, run } = setup();
  run(0.1);
  sim.fighter.launch(dummy.velocity.clone().set(0, 6, 0), 0.4, 0);
  run(0.1);
  expect(dummy.reel).toBeNull();
});

it('lets go when they are reset', () => {
  const { sim, dummy, run } = setup();
  run(0.1);
  dummy.reset();
  run(0.1);
  expect(sim.motor.snapshot.pose).toBe('mman.zoom');
});

it('never drags them into the level', () => {
  const { dummy } = setup();
  const reel = dummy.reel!;
  // The floor stands in for any wall: the point is under it.
  reel.point.setY(-5);
  for (let i = 0; i < 60; i++) dummy.tick(SIM_DT);
  expect(dummy.position.y).toBeGreaterThan(-0.1);
});

it('stops and burns the one he carries with 1, then blasts them down and away', () => {
  const { sim, dummy, run, used } = setup();
  run(0.2);
  sim.hold('ability.d1');
  run(0.5);
  expect(sim.motor.snapshot.pose).toBe('mman.zoom.grill');
  expect(sim.motor.velocity.length()).toBeLessThan(0.1);
  run(0.5);
  expect(dummy.percent).toBeGreaterThan(6);
  expect(dummy.reel).not.toBeNull();
  const before = dummy.percent;
  sim.release('ability.d1');
  run(0.05);
  expect(dummy.reel).toBeNull();
  expect(dummy.percent).toBeGreaterThan(before);
  expect(dummy.velocity.y).toBeLessThan(0);
  expect(used.every((ability) => ability === 'mman.grill')).toBe(true);
  // Still holding RMB, but the zoom is over.
  run(0.4);
  expect(sim.motor.stateId).not.toBe('mman.zoom');
});

it('burns no longer than its limit, and no laser follows while 1 stays down', () => {
  const { sim, dummy, run } = setup();
  run(0.2);
  sim.hold('ability.d1');
  run(2.8);
  expect(dummy.reel).toBeNull();
  expect(sim.motor.stateId).not.toBe('mman.hover');
});
