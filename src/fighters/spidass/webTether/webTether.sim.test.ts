import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../../combat/dummy/TrainingDummy';
import { SIM_DT } from '../../../core/constants';
import { box, createSim, testLevel } from '../../../movement/testHarness';
import type { Solid } from '../../../world/levelTypes';
import { TETHER_ID } from './EnemyTether';
import { KICK_ID } from './KickState';
import type { WebTetherTuning } from './tuning';

beforeAll(async () => {
  await RAPIER.init();
});

/** Spidass faces −Z at the origin; the dummy stands `distance` ahead. */
function setup({ solids = [] as Solid[], distance = 10 } = {}) {
  const sim = createSim({ level: testLevel(solids) });
  const tuning = sim.store.sections({ owner: 'spidass' })
    .find((s) => s.key === 'spidass.webTether')!.values as unknown as WebTetherTuning;
  const dummy = new TrainingDummy(
    sim.physics, sim.motor.tuning.collision, sim.combatTuning,
    sim.events, { position: [0, 0, -distance], yawDeg: 180 },
  );
  sim.combat.add(dummy);
  const hits: { ability: string; damage: number }[] = [];
  sim.events.on('combat:hit', ({ ability, damage }) => hits.push({ ability, damage }));
  const run = (seconds: number, each?: () => void) => sim.run(seconds, () => {
    dummy.tick(SIM_DT);
    each?.();
  });
  sim.place(0, 0, 0);
  const web = () => {
    sim.hold('ability.secondary');
    run(SIM_DT);
  };
  return { sim, tuning, dummy, hits, run, web };
}

describe('enemy tether', () => {
  it('webs the dummy under the crosshair and yanks it in on release', () => {
    const { sim, tuning, dummy, hits, run, web } = setup();
    web();
    run(0.3);
    expect(dummy.tether).not.toBeNull();
    expect(sim.motor.stateId).toBe('ground');
    expect(hits).toEqual([]);

    sim.release('ability.secondary');
    run(SIM_DT);
    expect(dummy.tether).toBeNull();
    expect(hits).toEqual([{ ability: TETHER_ID, damage: tuning.yankDamage }]);
    expect(dummy.velocity.z).toBeGreaterThan(tuning.yankSpeed);
    run(0.5);
    const gap = Math.hypot(
      dummy.position.x - sim.motor.position.x, dummy.position.z - sim.motor.position.z,
    );
    expect(gap).toBeCloseTo(tuning.yankStopDistance, 0);
    expect(dummy.reel).toBeNull();
  });

  it('hauls from far off much faster, and still all the way in', () => {
    const near = setup({ distance: 6 });
    const far = setup({ distance: 30 });
    const speeds = [near, far].map(({ sim, dummy, run, web }) => {
      web();
      sim.release('ability.secondary');
      run(SIM_DT);
      const speed = dummy.velocity.length();
      run(0.6);
      expect(dummy.position.distanceTo(sim.motor.position)).toBeLessThan(2.5);
      return speed;
    });
    expect(speeds[1]! - speeds[0]!).toBeGreaterThan(40);
  });

  it('drags the held dummy along and never lets it get further than the line', () => {
    const { sim, dummy, run, web } = setup();
    web();
    sim.hold('move.back');
    run(1.5);
    expect(sim.motor.position.z).toBeGreaterThan(5);
    expect(dummy.position.distanceTo(sim.motor.position)).toBeLessThan(11);
  });

  it('breaks when stretched too far or when the dummy resets', () => {
    const far = setup();
    far.web();
    far.sim.store.set('spidass.webTether', 'tetherBreakDistance', 10);
    far.sim.motor.teleport(far.sim.motor.position.clone().setZ(30));
    far.run(SIM_DT);
    expect(far.dummy.tether).toBeNull();
    far.run(0.3); // still held: no new web and no swing without a new press
    expect(far.dummy.tether).toBeNull();

    const reset = setup();
    reset.web();
    reset.dummy.reset();
    reset.run(0.3);
    expect(reset.dummy.tether).toBeNull();
    expect(reset.hits).toEqual([]);
  });
});

describe('drop kick', () => {
  it('reaches the dummy, hits once and flips Spidass back and up', () => {
    const { sim, tuning, dummy, hits, run, web } = setup();
    web();
    sim.hold('ability.primary');
    run(SIM_DT);
    expect(sim.motor.stateId).toBe(KICK_ID);
    let bounce: { vy: number; vz: number } | null = null;
    run(0.6, () => {
      if (!bounce && sim.motor.stateId === 'air') {
        bounce = { vy: sim.motor.velocity.y, vz: sim.motor.velocity.z };
      }
    });
    expect(hits).toEqual([{ ability: KICK_ID, damage: tuning.kickDamage }]);
    expect(bounce!.vy).toBeGreaterThan(tuning.kickBounceUp * 0.8);
    expect(bounce!.vz).toBeGreaterThan(tuning.kickBounceBack * 0.8);
    expect(dummy.position.z).toBeLessThan(-12);
    expect(dummy.tether).toBeNull();
    expect(sim.projectiles.all.some((p) => p.alive)).toBe(false); // the press was the kick
  });

  it('gives the double jump back on contact', () => {
    const { sim, run, web } = setup();
    web(); // from the ground, where the crosshair is on the dummy
    sim.hold('jump');
    run(0.15);
    sim.release('jump');
    run(0.05);
    sim.hold('jump');
    run(SIM_DT);
    sim.release('jump');
    expect(sim.motor.snapshot.airJumpsLeft).toBe(0);
    sim.hold('ability.primary');
    let refilled = false;
    run(0.8, () => {
      if (sim.motor.stateId === 'air' && sim.motor.snapshot.airJumpsLeft > 0) refilled = true;
    });
    expect(refilled).toBe(true);
  });

  it('is stopped by a wall in the way', () => {
    // Webbed from the side, with clear sight; then kicked from behind a wall.
    const { sim, dummy, hits, run } = setup({ solids: [box([0, 3, -5], [6, 6, 0.5])] });
    sim.place(12, 0, -10);
    sim.look.yaw = Math.PI / 2;
    sim.hold('ability.secondary');
    run(SIM_DT);
    expect(dummy.tether).not.toBeNull();
    sim.motor.teleport(sim.motor.position.clone().set(0, 0, 0));
    sim.hold('ability.primary');
    run(1);
    expect(hits).toEqual([]);
    expect(sim.motor.stateId).not.toBe(KICK_ID);
    expect(sim.motor.position.z).toBeGreaterThan(-5);
    expect(dummy.tether).toBeNull();
  });
});
