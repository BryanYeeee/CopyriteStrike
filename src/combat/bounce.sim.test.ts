import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { SIM_DT } from '../core/constants';
import { createSim } from '../movement/testHarness';
import { TrainingDummy } from './dummy/TrainingDummy';
import type { Combatant, Landing } from './types';

beforeAll(async () => { await RAPIER.init(); });

/** Slams `target` down from a height and returns how fast each rebound left the floor. */
function rebounds(
  target: Combatant, step: () => void, landing: Landing | undefined, fall: number,
): number[] {
  target.launch(new Vector3(2, -fall, 0), 2, 0, undefined, landing);
  const ups: number[] = [];
  let falling = true;
  for (let i = 0; i < 180; i++) {
    step();
    if (falling && target.velocity.y > 1) ups.push(target.velocity.y);
    falling = target.velocity.y <= 1;
  }
  return ups;
}

function dummyCase(landing: Landing | undefined, fall: number, y = 3): number[] {
  const sim = createSim();
  const dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision,
    { ...sim.combatTuning, dummyBounce: 0 },
    sim.events, { position: [0, y, -8], yawDeg: 0 });
  return rebounds(dummy, () => { sim.physics.flushEdits(); dummy.tick(SIM_DT); }, landing, fall);
}

function fighterCase(landing: Landing | undefined, fall: number, y = 3): number[] {
  const sim = createSim();
  sim.motor.teleport(new Vector3(0, y, 0));
  return rebounds(sim.fighter, () => sim.step(), landing, fall);
}

it.each([['dummy', dummyCase], ['fighter', fighterCase]] as const)(
  '%s bounces off the floor once on a hard bounce launch', (_name, run) => {
    const ups = run('bounce', 20);
    expect(ups).toHaveLength(1);
    expect(ups[0]!).toBeGreaterThanOrEqual(10 - 1);
    expect(run(undefined, 20)).toEqual([]);
    expect(run('stick', 20)).toEqual([]);
  },
);

it.each([['dummy', dummyCase], ['fighter', fighterCase]] as const)(
  '%s just lands when it falls too slowly to bounce', (_name, run) => {
    expect(run('bounce', 0.1, 0.3)).toEqual([]);
  },
);
