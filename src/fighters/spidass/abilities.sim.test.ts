import { Vector3 } from 'three';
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
  it('webs what is under the crosshair, then shocks and stuns it', () => {
    const { dummy, hits, tap, run, electric } = setup();
    tap('ability.d1');
    expect(hits).toEqual([]);
    run(electric.webTravelTime + SIM_DT);
    expect(hits).toEqual([ELECTRIC_ID]);
    expect(dummy.percent).toBe(electric.electricDamage);
    expect(dummy.hitstun).toBeGreaterThan(electric.electricStun - 0.05);
    expect(dummy.effect).toBe('electric');
  });

  it('waits for its cooldown, and misses beyond its range', () => {
    const { hits, tap, run, electric } = setup();
    tap('ability.d1');
    run(0.3);
    tap('ability.d1');
    run(0.3);
    expect(hits).toHaveLength(1);
    const far = setup(electric.electricRange + 10);
    far.tap('ability.d1');
    far.run(0.3);
    expect(far.hits).toEqual([]);
  });

  it('still goes out when nothing is under the crosshair', () => {
    const { sim, tap } = setup();
    const ends: number[] = [];
    sim.events.on('ability:used', ({ x }) => ends.push(x!));
    sim.look.yaw = Math.PI / 2;
    tap('ability.d1');
    expect(ends).toHaveLength(1);
    expect(ends[0]).toBeLessThan(-30);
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

  it('removes the drone anchor when switching fighters, leaving world anchors intact', () => {
    const { sim } = setup();
    const tree = sim.anchors.add(4, 9, 2);
    call(sim);
    expect(droneOf(sim)).toBeDefined();
    sim.fighter.dispose();
    expect(droneOf(sim)).toBeUndefined();
    expect(sim.anchors.all).toContain(tree);
  });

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

  const lookAt = (sim: ReturnType<typeof createSim>, at: Vector3) => {
    const to = at.clone().sub(sim.motor.position);
    to.y -= 1.55;
    sim.look.yaw = Math.atan2(-to.x, -to.z);
    sim.look.pitch = Math.atan2(to.y, Math.hypot(to.x, to.z));
  };

  /** Drone up and settled, Spidass hanging from it, the camera off the dummy. */
  function hanging() {
    const s = setup();
    call(s.sim);
    s.sim.run(2);
    const at = droneOf(s.sim).position;
    lookAt(s.sim, at);
    s.sim.hold('ability.secondary');
    s.sim.run(0.5);
    expect(s.sim.motor.stateId).toBe('spidass.webSwing');
    s.sim.look.yaw = Math.PI / 2;
    s.sim.look.pitch = 0;
    return { ...s, at };
  }

  it('is left alone when you look elsewhere', () => {
    const { sim } = setup();
    call(sim);
    sim.run(2);
    sim.look.yaw = Math.PI / 2;
    sim.hold('ability.secondary');
    sim.run(0.3);
    expect(sim.motor.stateId).not.toBe('spidass.webSwing');
    lookAt(sim, droneOf(sim).position);
    sim.run(0.1);
    expect(sim.motor.stateId).toBe('spidass.webSwing');
  });

  it('is flown by the movement keys while webbed to it', () => {
    const { sim, at } = hanging();
    const start = at.clone();
    sim.hold('move.forward');
    sim.run(0.8);
    sim.release('move.forward');
    expect(at.x).toBeLessThan(start.x - 8);
    const low = at.y;
    sim.hold('jump');
    sim.run(0.8);
    sim.release('jump');
    sim.run(0.4); // coast to a stop
    expect(at.y).toBeGreaterThan(low + 6);
    const high = at.y;
    sim.hold('slide');
    sim.run(0.8);
    sim.release('slide');
    expect(at.y).toBeLessThan(high - 6);
    expect(sim.motor.stateId).toBe('spidass.webSwing');
    expect(sim.motor.position.x).toBeLessThan(start.x - 5); // carried along

    sim.release('ability.secondary');
    const left = at.clone();
    sim.hold('move.forward');
    sim.run(0.5);
    expect(sim.motor.stateId).not.toBe('spidass.webSwing');
    expect(at.distanceTo(left)).toBeLessThan(4); // back to its slow wander
  });

  it('is zipped to only when looked at; otherwise the press shoots', () => {
    const { sim, at } = hanging();
    sim.hold('ability.primary');
    sim.step();
    expect(sim.motor.stateId).toBe('spidass.webSwing');
    expect(sim.projectiles.all.some((p) => p.alive)).toBe(true);
    sim.release('ability.primary');
    sim.run(0.3);

    lookAt(sim, at);
    sim.hold('ability.primary');
    sim.step();
    expect(sim.motor.stateId).toBe('spidass.webZip');
  });
});

describe('web bomb', () => {
  const lob = (s: ReturnType<typeof setup>) => {
    s.sim.hold('ability.d4');
    s.run(SIM_DT);
    s.sim.release('ability.d4');
  };

  it('blows the dummy away from the centre, and its shards leave that launch alone', () => {
    const s = setup(10);
    s.sim.look.pitch = -0.05;
    let launched = 0;
    lob(s);
    for (let i = 0; i < 150; i++) {
      s.run(SIM_DT);
      if (s.hits.length > 0 && launched === 0) launched = s.dummy.velocity.length();
    }
    expect(s.hits).toEqual(['spidass.webBomb']);
    expect(launched).toBeGreaterThan(8);
  });

  it('goes off on its fuse in mid-air', () => {
    const s = setup(10);
    const blasts: number[] = [];
    s.sim.events.on('combat:explosion', ({ y }) => blasts.push(y));
    s.sim.store.set('spidass.webBomb', 'fuseTime', 0.3);
    s.sim.look.pitch = 1.2;
    lob(s);
    s.run(0.5);
    expect(blasts).toHaveLength(1);
    expect(blasts[0]).toBeGreaterThan(5);
  });
});
