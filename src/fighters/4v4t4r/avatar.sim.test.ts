import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../combat/dummy/TrainingDummy';
import { SIM_DT } from '../../core/constants';
import { createSim } from '../../movement/testHarness';
import { AVATAR_ID, type AvatarStateAbility } from './avatar/AvatarStateAbility';
import { FLIGHT_ID } from './avatar/AvatarFlightState';
import { fourAvatar } from './definition';

beforeAll(async () => { await RAPIER.init(); });

function setup() {
  const sim = createSim({ def: fourAvatar });
  const dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning,
    sim.events, { position: [0, 0, -3], yawDeg: 0 }, { id: 'dummy', teamId: 'enemy' });
  sim.combat.add(dummy);
  const run = (seconds: number) => sim.run(seconds, () => { dummy.tick(SIM_DT); });
  const tap = (action: 'ability.d1' | 'ability.d3' | 'ability.d4') => {
    sim.hold(action);
    run(SIM_DT);
    sim.release(action);
    run(SIM_DT);
  };
  sim.place(0, 0, 0);
  const avatar = sim.fighter.abilityModules.find((m) => m.id === AVATAR_ID) as AvatarStateAbility;
  let volleys = 0;
  sim.events.on('ability:used', (e) => { if (e.variant === 'volley') volleys++; });
  const rise = () => { tap('ability.d4'); run(1); };
  return { sim, run, tap, avatar, dummy, rise, volleys: () => volleys };
}

describe('avatar state', () => {
  it('lifts her into flight, up, down and level', () => {
    const { sim, run, rise } = setup();
    rise();
    expect(sim.motor.snapshot.stateId).toBe(FLIGHT_ID);
    const start = sim.motor.position.y;
    expect(start).toBeGreaterThan(1);
    sim.hold('jump');
    run(0.5);
    sim.release('jump');
    run(0.5);
    const top = sim.motor.position.y;
    expect(top).toBeGreaterThan(start + 2);
    run(0.5);
    expect(sim.motor.position.y).toBeCloseTo(top, 1);
    sim.hold('slide');
    run(0.8);
    expect(sim.motor.position.y).toBeLessThan(top - 1);
  });

  it('turns off 1 to 3', () => {
    const { sim, tap, rise } = setup();
    rise();
    tap('ability.d1');
    tap('ability.d3');
    expect(['d1', 'd2', 'd3'].map((s) => sim.fighter.abilityStatus(s as 'd1')!.label))
      .toEqual(['Avatar', 'Avatar', 'Avatar']);
  });

  it('empties the rings in 4 s of LMB, and rebuilds them while RMB is held', () => {
    const { sim, run, rise, avatar, volleys } = setup();
    rise();
    sim.hold('ability.primary');
    run(5);
    expect(volleys()).toBe(12);
    expect(avatar.ammo.empty).toBe(true);
    sim.release('ability.primary');
    sim.hold('ability.secondary');
    run(1);
    const part = avatar.ammo.left[0]!;
    sim.release('ability.secondary');
    run(0.5);
    expect(avatar.ammo.left[0]).toBe(part);
    expect(part).toBeGreaterThan(3);
    sim.hold('ability.secondary');
    run(2);
    expect(avatar.ammo.left).toEqual([12, 12, 12]);
  });

  it('bursts at the end without damage, and respawn ends it', () => {
    const { sim, run, tap, avatar, dummy, rise } = setup();
    rise();
    tap('ability.d4');
    expect(avatar.active).toBe(false);
    run(0.1);
    expect(dummy.percent).toBe(0);
    expect(dummy.velocity.length()).toBeGreaterThan(1);
    const other = setup();
    other.rise();
    other.sim.fighter.respawn();
    expect(other.avatar.active).toBe(false);
    expect(sim.motor.snapshot.stateId).not.toBe(FLIGHT_ID);
  });
});

describe('avatar buttons', () => {
  it('ignores the second button while the first is held', () => {
    const { sim, run, rise, avatar, volleys } = setup();
    rise();
    sim.hold('ability.primary');
    run(1);
    const fired = volleys();
    sim.hold('ability.secondary');
    run(1);
    expect(volleys()).toBeGreaterThan(fired);
    expect(avatar.ammo.rebuilding).toBe(false);
    sim.release('ability.primary');
    run(0.5);
    expect(avatar.ammo.rebuilding).toBe(true);
  });
});
