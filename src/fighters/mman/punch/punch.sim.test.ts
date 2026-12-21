import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, it } from 'vitest';
import { TrainingDummy } from '../../../combat/dummy/TrainingDummy';
import { SIM_DT } from '../../../core/constants';
import { createSim } from '../../../movement/testHarness';
import { mman } from '../definition';

beforeAll(async () => { await RAPIER.init(); });

function setup() {
  const sim = createSim({ def: mman });
  sim.place(0, 0, 0);
  const strokes: string[] = [];
  sim.events.on('ability:used', ({ ability, variant }) => {
    if (ability === 'mman.punch' && variant?.startsWith('s') && variant !== 'stop') strokes.push(variant);
  });
  return { sim, strokes };
}

it('jabs once on a tap, with one buffered jab for a press in recovery', () => {
  const { sim, strokes } = setup();
  sim.hold('ability.primary');
  sim.step();
  sim.release('ability.primary');
  sim.run(0.6);
  expect(strokes).toEqual(['s0']);
  sim.hold('ability.primary');
  sim.step();
  sim.release('ability.primary');
  sim.run(0.12);
  for (let i = 0; i < 2; i++) {
    sim.hold('ability.primary');
    sim.step();
    sim.release('ability.primary');
    sim.step();
  }
  sim.run(0.6);
  expect(strokes).toEqual(['s0', 's0', 's0']);
});

it('loops the six strokes while held and stops after the current one', () => {
  const { sim, strokes } = setup();
  sim.hold('ability.primary');
  sim.run(2.95);
  expect(strokes.slice(0, 7)).toEqual(['s0', 's1', 's2', 's3', 's4', 's5', 's0']);
  sim.release('ability.primary');
  const count = strokes.length;
  sim.run(0.6);
  expect(strokes.length).toBe(count);
  expect(sim.fighter.abilityStatus('primary')?.active).toBe(false);
});

it('hits once per stroke, on the contact tick, and freezes him briefly', () => {
  const { sim } = setup();
  const yaw = sim.look.yaw;
  const at = sim.motor.position;
  const dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events, {
    position: [at.x - Math.sin(yaw) * 1.5, at.y, at.z - Math.cos(yaw) * 1.5], yawDeg: 0,
  });
  sim.combat.add(dummy);
  let hits = 0;
  sim.events.on('combat:hit', () => hits++);
  sim.hold('ability.primary');
  sim.step();
  sim.release('ability.primary');
  sim.run(0.08, () => dummy.tick(SIM_DT));
  expect(hits).toBe(0);
  sim.run(0.5, () => dummy.tick(SIM_DT));
  expect(hits).toBe(1);
  expect(dummy.percent).toBe(2);
});

it('falls far slower while punching in the air, and rises with the big uppercut', () => {
  const free = setup().sim;
  const busy = setup().sim;
  for (const sim of [free, busy]) sim.motor.teleport(sim.motor.position.clone().setY(20));
  busy.hold('ability.primary');
  free.run(0.45);
  busy.run(0.45);
  expect(busy.motor.position.y).toBeGreaterThan(free.motor.position.y + 1.5);

  const { sim } = setup();
  sim.hold('ability.primary');
  let top = 0;
  sim.run(1.5, () => { top = Math.max(top, sim.motor.position.y); });
  expect(top).toBeGreaterThan(0.4);
  expect(top).toBeLessThan(0.9);
});

it('spikes with the last punch off the ground, so the target bounces back up', () => {
  const { sim } = setup();
  sim.motor.teleport(sim.motor.position.clone().setY(14));
  const yaw = sim.look.yaw;
  const at = sim.motor.position;
  const dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events, {
    position: [at.x - Math.sin(yaw) * 2, 13.5, at.z - Math.cos(yaw) * 2], yawDeg: 0,
  });
  sim.combat.add(dummy);
  let lowest = Infinity;
  sim.events.on('combat:hit', () => { lowest = Math.min(lowest, dummy.velocity.y); });
  sim.hold('ability.primary');
  sim.run(3, () => dummy.tick(SIM_DT));
  expect(lowest).toBeLessThan(-8);
});
