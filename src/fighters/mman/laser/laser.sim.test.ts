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
  sim.look.pitch = 0;
  let hits = 0;
  let strokes = 0;
  sim.events.on('combat:hit', ({ ability }) => { if (ability === 'mman.laser') hits++; });
  sim.events.on('ability:used', ({ ability }) => { if (ability === 'mman.punch') strokes++; });
  const dummyAhead = (metres: number) => {
    const { yaw } = sim.look;
    const at = sim.motor.position;
    const dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events, {
      position: [at.x - Math.sin(yaw) * metres, at.y, at.z - Math.cos(yaw) * metres], yawDeg: 0,
    });
    sim.combat.add(dummy);
    return dummy;
  };
  return { sim, dummyAhead, hits: () => hits, strokes: () => strokes };
}

it('roots him, hits on its interval and throws no punches', () => {
  const { sim, dummyAhead, hits, strokes } = setup();
  const dummy = dummyAhead(6);
  sim.hold('ability.d1', 'move.forward', 'ability.primary');
  sim.run(1);
  expect(sim.motor.stateId).toBe('mman.hover');
  expect(sim.motor.velocity.length()).toBeLessThan(0.01);
  expect(hits()).toBeGreaterThanOrEqual(9);
  expect(hits()).toBeLessThanOrEqual(11);
  expect(dummy.percent).toBeGreaterThan(6);
  expect(strokes()).toBe(0);
});

it('hangs where it is in the air', () => {
  const { sim } = setup(15);
  sim.hold('ability.d1');
  sim.run(0.5);
  const y = sim.motor.position.y;
  sim.run(1);
  expect(Math.abs(sim.motor.position.y - y)).toBeLessThan(0.05);
  sim.release('ability.d1');
  sim.run(0.2);
  expect(sim.motor.stateId).toBe('air');
});

it('runs out, waits for the key, and refills', () => {
  const { sim } = setup();
  const fuel = () => sim.fighter.abilityStatus('d1')!.progress!;
  sim.hold('ability.d1');
  sim.run(4.2);
  expect(fuel()).toBeCloseTo(0);
  expect(sim.motor.stateId).toBe('ground');
  sim.run(3);
  expect(sim.motor.stateId).toBe('ground');
  expect(fuel()).toBeGreaterThan(0.4);
  sim.release('ability.d1');
  sim.step();
  sim.hold('ability.d1');
  sim.run(0.1);
  expect(sim.motor.stateId).toBe('mman.hover');
});

it('zooms as plain flight, and the accel clock picks up where it stopped', () => {
  const { sim } = setup(60);
  sim.store.set('mman.accel', 'accelDelay', 1);
  const circle = (seconds: number) => sim.run(seconds, () => { sim.look.yaw += 3 * SIM_DT; });
  sim.hold('ability.secondary');
  circle(0.8);
  sim.hold('ability.d1');
  circle(2);
  expect(sim.motor.snapshot.pose).toBe('mman.zoom.laser');
  expect(sim.motor.velocity.length()).toBeCloseTo(34, 0);
  sim.release('ability.d1');
  circle(0.2);
  expect(sim.motor.snapshot.pose).toBe('mman.zoom');
  circle(0.6);
  expect(sim.motor.snapshot.pose).toBe('mman.zoom.accel');
});
