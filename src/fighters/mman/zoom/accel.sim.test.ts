import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, it } from 'vitest';
import { TrainingDummy } from '../../../combat/dummy/TrainingDummy';
import { SIM_DT } from '../../../core/constants';
import { createSim } from '../../../movement/testHarness';
import { mman } from '../definition';

beforeAll(async () => { await RAPIER.init(); });

/** Zooming high up, circling so he stays over the level. The accel phase starts after 0.5 s. */
function setup() {
  const sim = createSim({ def: mman });
  sim.place(0, 0, 0);
  sim.motor.teleport(sim.motor.position.clone().setY(60));
  sim.store.set('mman.accel', 'accelDelay', 0.5);
  sim.look.pitch = 0;
  const moves: (string | undefined)[] = [];
  sim.events.on('ability:used', ({ ability, variant }) => { if (ability === 'mman.charged') moves.push(variant); });
  const circle = (seconds: number) => sim.run(seconds, () => { sim.look.yaw += 3 * SIM_DT; });
  sim.hold('ability.secondary');
  circle(0.4);
  const tapPunch = () => {
    sim.hold('ability.primary');
    sim.step();
    sim.release('ability.primary');
  };
  const dummyAhead = (metres: number) => {
    const v = sim.motor.velocity.clone().normalize();
    const at = sim.motor.position.clone().addScaledVector(v, metres);
    const dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events, {
      position: [at.x, at.y, at.z], yawDeg: 0,
    });
    sim.combat.add(dummy);
    return dummy;
  };
  return { sim, moves, circle, tapPunch, dummyAhead };
}

it('kicks into a faster gear after the delay', () => {
  const { sim, circle } = setup();
  expect(sim.motor.snapshot.pose).toBe('mman.zoom');
  circle(3);
  expect(sim.motor.snapshot.pose).toBe('mman.zoom.accel');
  expect(sim.motor.velocity.length()).toBeGreaterThan(42);
});

it('charges the punch on contact, more the longer he flew, then starts over', () => {
  const short = setup();
  short.circle(1);
  const a = short.dummyAhead(3);
  short.sim.run(0.15);
  const long = setup();
  long.circle(6);
  const b = long.dummyAhead(3);
  long.sim.run(0.15);
  expect(a.percent).toBeGreaterThan(10);
  expect(b.percent).toBeGreaterThan(a.percent + 3);
  expect(long.moves).toEqual(['hit']);
  expect(long.sim.motor.snapshot.pose).toBe('mman.zoom.endlag');
  long.sim.combat.remove(b);
  long.sim.run(1.1);
  expect(long.sim.motor.snapshot.pose).toBe('mman.zoom');
});

it('winds up slowly, and still pays the endlag on a miss', () => {
  const { sim, moves, circle, tapPunch } = setup();
  circle(1);
  tapPunch();
  expect(sim.motor.snapshot.pose).toBe('mman.zoom.big');
  sim.run(0.6);
  expect(sim.motor.snapshot.pose).toBe('mman.zoom.big');
  sim.run(0.45);
  expect(moves).toEqual(['swing']);
  expect(sim.motor.snapshot.pose).toBe('mman.zoom.endlag');
  sim.run(0.7);
  expect(sim.motor.snapshot.pose).toBe('mman.zoom');
});

it('hits far harder when the arm comes through on them', () => {
  const speed = (waitBefore: number) => {
    const s = setup();
    s.circle(1);
    s.tapPunch();
    s.sim.run(waitBefore);
    const dummy = s.dummyAhead(3);
    s.sim.run(0.15);
    return { move: s.moves.at(-1), speed: dummy.velocity.length() };
  };
  const early = speed(0.1);
  const timed = speed(0.77);
  expect(early.move).toBe('hit');
  expect(timed.move).toBe('perfect');
  expect(timed.speed).toBeGreaterThan(early.speed * 1.5);
});

it('drifts further out of the faster gear', () => {
  const { sim, circle } = setup();
  circle(4);
  sim.release('ability.secondary');
  sim.run(0.25);
  expect(sim.motor.snapshot.pose).toBe('mman.zoom.drift');
});
