import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../combat/dummy/TrainingDummy';
import { createSim } from '../../movement/testHarness';
import { fourAvatar } from './definition';
import { PUNCH_KIND } from './fire/PunchMove';

beforeAll(async () => { await RAPIER.init(); });

/** 4V4T4R already on Fire, with dummies `distances` metres ahead. */
function setup(...distances: number[]) {
  const sim = createSim({ def: fourAvatar });
  const dummies = distances.map((distance, i) => {
    const dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning,
      sim.events, { position: [0, 0, -distance], yawDeg: 0 }, { id: `dummy${i}`, teamId: 'enemy' });
    sim.combat.add(dummy);
    return dummy;
  });
  sim.place(0, 0, 0);
  const toFire = () => {
    for (let i = 0; i < 3; i++) {
      sim.hold('ability.d1');
      sim.step();
      sim.release('ability.d1');
      sim.step();
    }
  };
  toFire();
  const tap = (action: 'ability.primary' | 'ability.secondary') => {
    sim.hold(action);
    sim.step();
    sim.release(action);
  };
  const hits: { ability: string; target: string; damage: number }[] = [];
  sim.events.on('combat:hit', (hit) => hits.push(hit));
  return { sim, dummies, tap, hits };
}

describe('fire punches', () => {
  it('alternates hands and origins, and starts again with the left after a rest', () => {
    const { sim, tap } = setup();
    const hands: string[] = [];
    const xs: number[] = [];
    sim.events.on('ability:used', (e) => {
      if (e.variant !== 'punch') return;
      hands.push(e.hand!);
      const newest = sim.projectiles.all.filter((p) => p.alive).sort((a, b) => b.serial - a.serial)[0]!;
      xs.push(newest.position.x);
    });
    sim.hold('ability.primary');
    sim.run(0.55);
    sim.release('ability.primary');
    expect(hands).toEqual(['L', 'R', 'L']);
    expect(xs[0]!).toBeLessThan(0);
    expect(xs[1]!).toBeGreaterThan(0);
    sim.run(1);
    tap('ability.primary');
    expect(hands.at(-1)).toBe('L');
  });

  it('throws five a second while held', () => {
    const { sim } = setup();
    let punches = 0;
    sim.events.on('ability:used', (e) => { if (e.variant === 'punch') punches++; });
    sim.hold('ability.primary');
    sim.run(2);
    expect(punches).toBe(10);
  });

  it('burns what it hits, and a second hit refreshes the burn rather than stacking it', () => {
    const { sim, dummies, tap, hits } = setup(10);
    tap('ability.primary');
    sim.run(0.4);
    expect(hits[0]).toMatchObject({ ability: PUNCH_KIND, damage: 4 });
    expect(sim.combat.effectsFor(dummies[0]!.id).burn).toBeCloseTo(0.75);
    sim.run(4);
    const burns = hits.filter((hit) => hit.ability === 'burn');
    expect(burns).toHaveLength(6);
    expect(sim.combat.effectsFor(dummies[0]!.id).burn).toBe(0);
  });

  it('needs a fresh press after a switch', () => {
    const { sim } = setup();
    sim.hold('ability.primary');
    sim.run(0.1);
    for (let i = 0; i < 4; i++) {
      sim.hold('ability.d1');
      sim.step();
      sim.release('ability.d1');
      sim.step();
    }
    let punches = 0;
    sim.events.on('ability:used', (e) => { if (e.variant === 'punch') punches++; });
    sim.run(1);
    expect(punches).toBe(0);
  });
});

describe('fire clap', () => {
  it('hits a target at 6 m once and misses one at 8 m', () => {
    const { sim, dummies, tap, hits } = setup(6, 8);
    tap('ability.secondary');
    sim.run(0.05);
    expect(hits).toHaveLength(0);
    sim.run(1);
    const claps = hits.filter((hit) => hit.ability === '4v4t4r.clap');
    expect(claps).toHaveLength(1);
    expect(claps[0]).toMatchObject({ target: dummies[0]!.id, damage: 7 });
    expect(dummies[1]!.percent).toBe(0);
    expect(dummies[0]!.velocity.z).toBeLessThanOrEqual(0);
    expect(sim.combat.effectsFor(dummies[0]!.id).burn).toBeCloseTo(0.75);
  });

  it('waits out its cooldown, across switches too', () => {
    const { sim, tap } = setup();
    let claps = 0;
    sim.events.on('ability:used', (e) => { if (e.variant === 'clap') claps++; });
    tap('ability.secondary');
    sim.run(1);
    tap('ability.secondary');
    sim.run(0.4);
    expect(claps).toBe(1);
    sim.run(0.8);
    tap('ability.secondary');
    expect(claps).toBe(2);
  });

  it('is not spent if she switches during the windup', () => {
    const { sim, dummies, tap } = setup(3);
    tap('ability.secondary');
    sim.hold('ability.d1');
    sim.run(1);
    expect(dummies[0]!.percent).toBe(0);
  });

  it('does nothing in the air yet', () => {
    const { sim, tap } = setup();
    sim.place(0, 30, 0);
    sim.motor.teleport(sim.motor.position.clone().setY(30));
    sim.step();
    let claps = 0;
    sim.events.on('ability:used', (e) => { if (e.variant === 'clap') claps++; });
    tap('ability.secondary');
    expect(claps).toBe(0);
  });
});
