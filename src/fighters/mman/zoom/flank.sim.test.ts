import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, it } from 'vitest';
import { TrainingDummy } from '../../../combat/dummy/TrainingDummy';
import { SIM_DT } from '../../../core/constants';
import { createSim } from '../../../movement/testHarness';
import { mman } from '../definition';

beforeAll(async () => { await RAPIER.init(); });

/** A dummy `ahead` metres in front, hanging `up` above him. It only moves when `tick` is on. */
function setup(ahead = 8, up = 0, y = 12) {
  const sim = createSim({ def: mman });
  sim.place(0, 0, 0);
  sim.motor.teleport(sim.motor.position.clone().setY(y));
  const { yaw } = sim.look;
  const at = sim.motor.position;
  const dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events, {
    position: [at.x - Math.sin(yaw) * ahead, y + up, at.z - Math.cos(yaw) * ahead], yawDeg: 0,
  });
  sim.combat.add(dummy);
  sim.look.pitch = Math.atan2(up, ahead);
  const turns: { yaw: number; pitch: number }[] = [];
  sim.events.on('camera:lookTurn', (turn) => turns.push(turn));
  const tap = () => {
    sim.hold('ability.secondary');
    sim.step();
    sim.release('ability.secondary');
    sim.step();
  };
  const past = () => -(sim.motor.position.x - dummy.position.x) * Math.sin(yaw) -
    (sim.motor.position.z - dummy.position.z) * Math.cos(yaw);
  return { sim, dummy, turns, tap, past, yaw };
}

it('goes round to the far side, facing back, and asks the camera to follow', () => {
  const { sim, turns, tap, past, yaw } = setup();
  tap();
  expect(sim.motor.stateId).toBe('mman.flank');
  sim.run(0.25);
  expect(sim.motor.snapshot.pose).toBe('mman.flank.primed');
  expect(past()).toBeCloseTo(2.2, 0);
  expect(Math.cos(sim.motor.facingYaw - (yaw + Math.PI))).toBeGreaterThan(0.95);
  expect(turns).toHaveLength(1);
  expect(Math.cos(turns[0]!.yaw - (yaw + Math.PI))).toBeGreaterThan(0.99);
});

it('ends above a target it went for from below', () => {
  const { sim, dummy, turns, tap } = setup(6, 4);
  tap();
  sim.run(0.25);
  expect(sim.motor.position.y).toBeGreaterThan(dummy.position.y + 0.8);
  expect(turns[0]!.pitch).toBeLessThan(-0.3);
});

it('smashes it back the way he came, bouncing', () => {
  const { sim, dummy, tap, past } = setup();
  tap();
  sim.run(0.25);
  let hits = 0;
  sim.events.on('combat:hit', ({ ability }) => { if (ability === 'mman.flank') hits++; });
  const before = dummy.position.clone();
  sim.hold('ability.primary');
  sim.step();
  sim.release('ability.primary');
  sim.run(0.3);
  expect(hits).toBe(1);
  expect(dummy.percent).toBe(9);
  // Back toward where he started: against the way he now stands past it.
  const moved = dummy.velocity;
  expect(past()).toBeGreaterThan(0);
  expect(moved.dot(sim.motor.position.clone().sub(before))).toBeLessThan(0);
});

it('lets the prime run out, then comes down', () => {
  const { sim, tap } = setup();
  tap();
  sim.run(1.5);
  expect(sim.motor.stateId).toBe('air');
});

it('keeps up with a target that is flying off', () => {
  const { sim, dummy, tap } = setup();
  const run = (s: number) => sim.run(s, () => dummy.tick(SIM_DT));
  dummy.launch(dummy.velocity.clone().set(6, 8, 0), 2, 0);
  tap();
  run(0.25);
  expect(sim.motor.position.distanceTo(dummy.position)).toBeLessThan(3.5);
});

it('bursts when there is nobody to flank', () => {
  const { sim, tap } = setup();
  sim.look.yaw += Math.PI;
  tap();
  expect(sim.motor.snapshot.pose).toBe('mman.zoom.burst');
});

it('flanks on a tap straight after a held zoom is let go', () => {
  const { sim, tap } = setup(25);
  sim.hold('ability.secondary');
  sim.run(0.4);
  sim.release('ability.secondary');
  sim.step();
  tap();
  expect(sim.motor.stateId).toBe('mman.flank');
});

it('flanks again and again on repeated taps', () => {
  const { sim, turns, tap } = setup();
  tap();
  sim.run(0.35);
  sim.look.yaw += 1.5; // not looking at them
  tap();
  sim.run(0.35);
  tap();
  expect(turns).toHaveLength(3);
});
