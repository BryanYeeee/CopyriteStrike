import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../../../combat/dummy/TrainingDummy';
import { SIM_DT } from '../../../../core/constants';
import { createSim } from '../../../../movement/testHarness';
import { urbanSandbox } from '../../../../world/levels/urbanSandbox';
import { george } from '../../definition';

beforeAll(async () => {
  await RAPIER.init();
});

function setup(withDummy = false) {
  const sim = createSim({ def: george });
  sim.store.set('george.dino', 'dinoScale', 5);
  const dummy = withDummy
    ? new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events,
      { position: [0, 0, -9], yawDeg: 0 })
    : null;
  if (dummy) sim.combat.add(dummy);
  const run = (s: number) => sim.run(s, () => dummy?.tick(SIM_DT));
  sim.place(0, 0, 0);
  run(0.2);
  sim.hold('ability.d4');
  run(SIM_DT * 2);
  sim.release('ability.d4');
  run(0.9 + 0.5 + 0.3);
  const slams: number[] = [];
  sim.events.on('ability:used', (e) => {
    if (e.ability === 'george.smash' && e.variant === 'slam') slams.push(e.charge ?? 0);
  });
  return { sim, dummy, run, slams };
}

describe('Dinosaur smash jump', () => {
  it('a tap is a small leap, a long hold is a much higher one', () => {
    const peak = (holdFor: number) => {
      const c = setup();
      c.sim.hold('jump');
      c.run(holdFor);
      c.sim.release('jump');
      let top = 0;
      for (let i = 0; i < 120; i++) {
        c.sim.step();
        top = Math.max(top, c.sim.motor.position.y);
      }
      return top;
    };
    const tap = peak(0.05);
    const charged = peak(1.2);
    expect(tap).toBeGreaterThan(1);
    expect(charged).toBeGreaterThan(tap * 2);
  });

  it('crouches while charging and leaps on release', () => {
    const c = setup();
    c.sim.hold('jump');
    c.run(0.4);
    expect(c.sim.motor.stateId).toBe('george.smash');
    c.sim.release('jump');
    c.run(0.15);
    expect(c.sim.motor.stateId).toBe('air');
    expect(c.sim.motor.velocity.y).toBeGreaterThan(5);
  });

  it('lands with a shockwave sized by the charge that hits a dummy', () => {
    const c = setup(true);
    c.sim.hold('jump');
    c.run(1.2);
    c.sim.release('jump');
    c.run(4);
    expect(c.slams).toHaveLength(1);
    expect(c.slams[0]).toBeGreaterThan(0.9);
    expect(c.dummy!.percent).toBeGreaterThan(10);
  });

  it('only the dinosaur does it: the pig jumps as usual', () => {
    const sim = createSim({ def: george });
    sim.place(0, 0, 0);
    sim.run(0.2);
    sim.hold('jump');
    sim.run(0.1);
    sim.release('jump');
    expect(sim.motor.stateId).not.toBe('george.smash');
  });
});

describe('Dinosaur at full size', () => {
  it('fits in the sandbox at its spawn', () => {
    const level = urbanSandbox();
    const sim = createSim({ def: george, level });
    const [x, y, z] = level.spawn.position;
    sim.place(x, y, z);
    sim.run(0.3);
    sim.hold('ability.d4');
    sim.run(SIM_DT * 2);
    sim.release('ability.d4');
    sim.run(2);
    expect(sim.fighter.form()).toBe('dino');
    expect(sim.motor.body.standingHeight).toBeCloseTo(1.45 * 10);
  });
});

describe('Dinosaur stomp-run', () => {
  it('hops while sprinting and slams the ground on each landing', () => {
    const c = setup(true);
    c.sim.hold('move.forward');
    c.sim.hold('sprintDodge');
    c.run(0.8);
    c.slams.length = 0;
    c.run(1);
    expect(c.sim.motor.stateId).toBe('george.hop');
    expect(c.slams.length).toBeGreaterThanOrEqual(2);
    expect(c.slams[0]).toBeCloseTo(0.2);
  });
});
