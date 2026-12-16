import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../../combat/dummy/TrainingDummy';
import { SIM_DT } from '../../../core/constants';
import { box, createSim, testLevel } from '../../../movement/testHarness';
import { george } from '../definition';
import { DASH_STATE } from './DashState';

beforeAll(async () => {
  await RAPIER.init();
});

function setup(dummyAt?: [number, number], solids = [] as ReturnType<typeof box>[]) {
  const sim = createSim({ def: george, level: testLevel(solids) });
  sim.store.set('george.dash', 'dashCooldown', 4);
  const dummy = dummyAt
    ? new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events,
      { position: [dummyAt[0], 0, dummyAt[1]], yawDeg: 0 })
    : null;
  if (dummy) sim.combat.add(dummy);
  const states: string[] = [];
  sim.place(0, 0, 0);
  const run = (s: number, each?: () => void) => sim.run(s, () => {
    dummy?.tick(SIM_DT);
    if (states.at(-1) !== sim.motor.stateId) states.push(sim.motor.stateId);
    each?.();
  });
  const dash = () => {
    sim.hold('ability.d2');
    sim.step();
    sim.release('ability.d2');
  };
  return { sim, dummy, run, dash, states };
}

describe('Backflip Dash', () => {
  it('from the ground: a flip first, then a jet along the camera, no jet in the first 0.3 s', () => {
    const c = setup();
    c.run(0.2);
    c.dash();
    let early = 0;
    c.run(0.2, () => (early = Math.max(early, Math.hypot(c.sim.motor.velocity.x, c.sim.motor.velocity.z))));
    expect(c.sim.motor.stateId).toBe(DASH_STATE);
    expect(early).toBeLessThan(5);
    c.run(0.1);
    expect(-c.sim.motor.velocity.z).toBeGreaterThan(20); // forward is −Z
  });

  it('from the air: the jet comes almost at once', () => {
    const c = setup();
    c.sim.motor.teleport(new Vector3(0, 200, 0));
    c.run(0.2);
    c.dash();
    c.run(0.15);
    expect(-c.sim.motor.velocity.z).toBeGreaterThan(20);
  });

  it('hits the dummy once and rebounds', () => {
    const c = setup([0, -9]);
    c.sim.look.pitch = 0.12;
    c.dash();
    c.run(1.2);
    expect(c.dummy!.percent).toBeGreaterThan(8);
    expect(c.dummy!.percent).toBeLessThan(10); // once: 9 %, never doubled
  });

  it('cannot be restarted during the cooldown', () => {
    const c = setup();
    c.run(0.2);
    c.dash();
    c.run(1.5);
    const before = c.states.filter((s) => s === DASH_STATE).length;
    c.dash();
    c.run(0.2);
    expect(c.states.filter((s) => s === DASH_STATE).length).toBe(before);
  });

  it('ignores jump, slide and roll during the flip and jet', () => {
    const c = setup();
    c.run(0.2);
    c.dash();
    c.sim.hold('jump', 'slide');
    c.run(0.2);
    expect(c.states).not.toContain('slide');
    expect(c.states).not.toContain('roll');
  });

  it('a wall bonks him back, and never goes through', () => {
    const c = setup(undefined, [box([0, 2, -6], [10, 4, 0.5])]);
    c.sim.look.pitch = 0.1;
    c.dash();
    c.run(1);
    expect(c.sim.motor.position.z).toBeGreaterThan(-6);
  });

  it('lands into a belly slide, refilling air jumps and rolls', () => {
    const c = setup();
    c.sim.look.pitch = -0.2; // clamped to −15°: aimed at the floor
    c.sim.motor.airJumpsLeft = 0;
    c.dash();
    c.run(1.2);
    expect(c.states).toContain('slide');
    expect(c.sim.motor.airJumpsLeft).toBeGreaterThan(0);
  });
});
