import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../combat/dummy/TrainingDummy';
import { SIM_DT } from '../../core/constants';
import { createSim } from '../../movement/testHarness';
import { fourAvatar } from './definition';

beforeAll(async () => { await RAPIER.init(); });

type Action = 'ability.primary' | 'ability.secondary' | 'ability.d1';

function setup(distance = 8) {
  const sim = createSim({ def: fourAvatar });
  const dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning,
    sim.events, { position: [0, 0, -distance], yawDeg: 0 }, { id: 'dummy', teamId: 'enemy' });
  sim.combat.add(dummy);
  const run = (seconds: number) => sim.run(seconds, () => { dummy.tick(SIM_DT); });
  const tap = (action: Action) => {
    sim.hold(action);
    run(SIM_DT);
    sim.release(action);
    run(SIM_DT);
  };
  sim.place(0, 0, 0);
  sim.look.pitch = -0.08;
  const hits: { ability: string; damage: number }[] = [];
  sim.events.on('combat:hit', (hit) => hits.push(hit));
  const slashes: string[] = [];
  sim.events.on('ability:used', (e) => { if (e.variant?.startsWith('slash')) slashes.push(e.variant); });
  return { sim, dummy, run, tap, hits, slashes };
}

describe('wind slash', () => {
  it('alternates its diagonals and starts over after a rest', () => {
    const { run, tap, slashes } = setup(40);
    tap('ability.primary');
    run(0.3);
    tap('ability.primary');
    run(1.2);
    tap('ability.primary');
    expect(slashes).toEqual(['slashDown', 'slashUp', 'slashDown']);
  });

  it('pops a target that takes both diagonals, not one', () => {
    const one = setup();
    one.tap('ability.primary');
    one.run(0.5);
    expect(one.hits.map((h) => h.ability)).toEqual(['4v4t4r.slash']);
    const both = setup();
    both.sim.hold('ability.primary');
    let top = 0;
    both.sim.run(0.8, () => { both.dummy.tick(SIM_DT); top = Math.max(top, both.dummy.position.y); });
    expect(both.hits.some((h) => h.ability === '4v4t4r.xCut' && h.damage === 3)).toBe(true);
    expect(top).toBeGreaterThan(1);
  });
});

describe('inhale and windbox', () => {
  it('fires the smallest box on a tap and the biggest when full', () => {
    const small = setup();
    small.tap('ability.secondary');
    small.run(0.6);
    expect(small.hits).toMatchObject([{ ability: '4v4t4r.windbox', damage: 2 }]);
    const big = setup(20);
    big.sim.hold('ability.secondary');
    big.run(1.6);
    big.sim.release('ability.secondary');
    big.run(1.2);
    expect(big.hits).toMatchObject([{ ability: '4v4t4r.windbox', damage: 6 }]);
  });

  it('draws an enemy in, no faster than the pull, and stops on a switch', () => {
    const { sim, dummy, run, tap, hits } = setup(9);
    sim.hold('ability.secondary');
    let fastest = 0;
    sim.run(1, () => { dummy.tick(SIM_DT); fastest = Math.max(fastest, dummy.velocity.z); });
    expect(dummy.position.z).toBeGreaterThan(-8);
    expect(fastest).toBeLessThan(6.5);
    tap('ability.d1');
    sim.release('ability.secondary');
    run(0.5);
    expect(hits).toHaveLength(0);
  });
});
