import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../combat/dummy/TrainingDummy';
import { SIM_DT } from '../../core/constants';
import { createSim } from '../../movement/testHarness';
import { CONCUSSIVE_ID } from './concussive/ConcussiveBlastAbility';
import type { ConcussiveTuning } from './concussive/tuning';
import { ELECTRIC_ID } from './electricWeb/ElectricWebAbility';
import type { ElectricWebTuning } from './electricWeb/tuning';

beforeAll(async () => {
  await RAPIER.init();
});

/** Spidass faces −Z at the origin; the dummy stands `distance` ahead. */
function setup(distance = 10) {
  const sim = createSim();
  const values = (key: string) =>
    sim.store.sections({ owner: 'spidass' }).find((s) => s.key === key)!.values as unknown;
  const dummy = new TrainingDummy(
    sim.physics, sim.motor.tuning.collision, sim.combatTuning, sim.events,
    { position: [0, 0, -distance], yawDeg: 180 },
  );
  sim.combat.add(dummy);
  const hits: string[] = [];
  sim.events.on('combat:hit', ({ ability }) => hits.push(ability));
  const run = (seconds: number) => sim.run(seconds, () => dummy.tick(SIM_DT));
  sim.place(0, 0, 0);
  const tap = (action: 'ability.d1' | 'ability.d2') => {
    sim.hold(action);
    run(SIM_DT);
    sim.release(action);
  };
  return {
    sim, dummy, hits, run, tap,
    electric: values('spidass.electricWeb') as ElectricWebTuning,
    blast: values('spidass.concussiveBlast') as ConcussiveTuning,
  };
}

describe('electric web', () => {
  it('hits what is under the crosshair at once and stuns it', () => {
    const { dummy, hits, tap, electric } = setup();
    tap('ability.d1');
    expect(hits).toEqual([ELECTRIC_ID]);
    expect(dummy.percent).toBe(electric.electricDamage);
    expect(dummy.hitstun).toBeGreaterThan(electric.electricStun - 0.05);
    expect(dummy.effect).toBe('electric');
  });

  it('waits for its cooldown, and misses beyond its range', () => {
    const { hits, tap, run, electric } = setup();
    tap('ability.d1');
    run(0.1);
    tap('ability.d1');
    expect(hits).toHaveLength(1);
    const far = setup(electric.electricRange + 10);
    far.tap('ability.d1');
    expect(far.hits).toEqual([]);
  });
});

describe('concussive 360', () => {
  it('shoves what is close and throws the whole ring of webs', () => {
    const { sim, dummy, hits, tap, run, blast } = setup(3);
    let spawned = 0;
    const seen = new Set<object>();
    tap('ability.d2');
    expect(hits).toEqual([CONCUSSIVE_ID]);
    expect(dummy.velocity.z).toBeLessThan(0);
    for (let i = 0; i < 30; i++) {
      for (const p of sim.projectiles.all) {
        if (p.alive && p.kind.id === 'concussive' && !seen.has(p.velocity)) {
          seen.add(p.velocity);
          spawned++;
        }
      }
      run(SIM_DT);
    }
    expect(spawned).toBe(blast.ringWebCount);
  });
});

describe('spider drone', () => {
  const droneOf = (sim: ReturnType<typeof createSim>) =>
    sim.anchors.all.find((a) => a.priority)!;
  const call = (sim: ReturnType<typeof createSim>) => {
    sim.hold('ability.d3');
    sim.step();
    sim.release('ability.d3');
  };

  it('flies up, wanders, and comes when called again', () => {
    const { sim } = setup();
    call(sim);
    const drone = droneOf(sim);
    expect(drone.position.y).toBeLessThan(3); // launched from the hand, no teleport
    sim.run(3);
    expect(drone.position.y).toBeGreaterThan(6);
    sim.place(40, 0, 0);
    call(sim);
    sim.run(5);
    expect(Math.abs(drone.position.x - 40)).toBeLessThan(8);
    expect(sim.anchors.all.filter((a) => a.priority)).toHaveLength(1);
  });

  it('holds still while swung from', () => {
    const { sim } = setup();
    call(sim);
    sim.run(3);
    sim.look.yaw = Math.PI / 2; // off the dummy, which would take the web first
    sim.hold('ability.secondary');
    sim.run(0.1);
    expect(sim.motor.stateId).toBe('spidass.webSwing');
    const at = droneOf(sim).position.clone();
    sim.run(0.5);
    expect(droneOf(sim).position.distanceTo(at)).toBeLessThan(0.05);
  });
});
