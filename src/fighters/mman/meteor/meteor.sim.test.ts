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
  const floor = sim.motor.position.y;
  if (y > 0) sim.motor.teleport(sim.motor.position.clone().setY(y));
  sim.look.pitch = 0;
  const dummies: TrainingDummy[] = [];
  const dummyAt = (ahead: number, height = floor) => {
    const { yaw } = sim.look;
    const at = sim.motor.position;
    const dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events, {
      position: [at.x - Math.sin(yaw) * ahead, height, at.z - Math.cos(yaw) * ahead], yawDeg: 0,
    });
    sim.combat.add(dummy);
    dummies.push(dummy);
    return dummy;
  };
  const run = (seconds: number) => sim.run(seconds, () => { for (const d of dummies) d.tick(SIM_DT); });
  const press = (slot: 'ability.d2' | 'ability.d3') => {
    sim.hold(slot);
    run(SIM_DT);
    sim.release(slot);
  };
  return { sim, floor, dummyAt, run, press };
}

it('hops off the floor, dives and throws everything near upward', () => {
  const { sim, floor, dummyAt, run, press } = setup();
  const dummy = dummyAt(2);
  press('ability.d2');
  run(0.1);
  expect(sim.motor.position.y).toBeGreaterThan(floor);
  let up = 0;
  sim.events.on('combat:hit', () => { up = Math.max(up, dummy.velocity.y); });
  run(1.2);
  expect(dummy.percent).toBeGreaterThanOrEqual(8);
  expect(up).toBeGreaterThan(5);
  expect(sim.motor.stateId).toBe('ground');
  expect(sim.fighter.abilityStatus('d2')!.cooldown).toBeGreaterThan(0);
});

it('hits wider and harder from higher', () => {
  const hit = (height: number) => {
    const { dummyAt, run, press } = setup(height);
    const dummy = dummyAt(6);
    press('ability.d2');
    run(1.5);
    return dummy.percent;
  };
  expect(hit(3)).toBe(0);
  expect(hit(30)).toBeGreaterThan(8);
});

it('lets LMB cut the kneel short', () => {
  const { sim, run, press } = setup(10);
  press('ability.d2');
  for (let i = 0; i < 90 && sim.motor.snapshot.pose !== 'mman.meteor.kneel'; i++) run(SIM_DT);
  run(0.1);
  sim.hold('ability.primary');
  run(0.05);
  expect(sim.motor.stateId).toBe('ground');
});

it('sky breaker is airborne only, stops him and bursts', () => {
  const grounded = setup();
  grounded.press('ability.d3');
  grounded.run(0.1);
  expect(grounded.sim.motor.stateId).toBe('ground');

  const { sim, dummyAt, run, press } = setup(20);
  run(0.05);
  const dummy = dummyAt(2, sim.motor.position.y);
  press('ability.d3');
  run(0.15);
  expect(sim.motor.velocity.length()).toBeLessThan(1);
  run(0.1);
  expect(sim.motor.snapshot.pose).toBe('mman.skyBreaker');
  expect(dummy.percent).toBeGreaterThan(0);
  run(0.6);
  expect(sim.motor.stateId).toBe('air');
});

it('takes a carried one down with the dive, or spikes them', () => {
  for (const move of ['ability.d2', 'ability.d3'] as const) {
    const { sim, dummyAt, run, press } = setup(15);
    const dummy = dummyAt(8, 15);
    sim.hold('ability.secondary');
    let taken = false;
    for (let i = 0; i < 90 && !taken; i++) {
      sim.run(SIM_DT);
      taken = dummy.reel !== null;
    }
    expect(taken).toBe(true);
    const looks: number[] = [];
    sim.events.on('camera:lookTurn', (turn) => looks.push(turn.pitch));
    press(move);
    let down = 0;
    sim.events.on('combat:hit', () => { down = Math.min(down, dummy.velocity.y); });
    run(1.5);
    expect(dummy.reel).toBeNull();
    expect(dummy.percent).toBeGreaterThanOrEqual(10);
    expect(down).toBeLessThan(-20);
    // Only the spike tips the camera down after them.
    if (move === 'ability.d3') expect(looks[0]).toBeLessThan(-0.5);
    else expect(looks).toEqual([]);
  }
});
