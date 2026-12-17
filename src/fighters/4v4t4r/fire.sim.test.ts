import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../combat/dummy/TrainingDummy';
import { box, createSim, testLevel } from '../../movement/testHarness';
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

});

const DIVE = '4v4t4r.fireDive';
type Sim = ReturnType<typeof setup>['sim'];
const at = (sim: Sim, height: number) => {
  sim.motor.teleport(sim.motor.position.clone().setY(height));
  sim.step();
};

describe('fire dive', () => {
  it('flies at the crosshair and speeds up, with the ring just before she lands', () => {
    const { sim, tap } = setup();
    let slammedAt = -1;
    sim.events.on('ability:used', (e) => { if (e.variant === 'fireSlam') slammedAt = sim.motor.position.y; });
    at(sim, 30);
    sim.look.pitch = -0.9;
    tap('ability.secondary');
    let top = 0;
    sim.run(1.5, () => { top = Math.max(top, -sim.motor.velocity.y); });
    expect(sim.motor.position.z).toBeLessThan(-12);
    expect(top).toBeGreaterThan(40);
    expect(slammedAt).toBeGreaterThan(0.3);
  });

  it('claps from a metre up and dives from three', () => {
    const { sim, tap } = setup();
    const used: string[] = [];
    sim.events.on('ability:used', (e) => used.push(e.variant!));
    at(sim, 1);
    tap('ability.secondary');
    expect(used).toContain('clap');
    sim.run(3);
    at(sim, 3);
    tap('ability.secondary');
    sim.step();
    expect(sim.motor.stateId).toBe(DIVE);
  });

  it('pops what is under the impact, and the ring reaches the far one once', () => {
    const { sim, dummies, tap, hits } = setup(1, 9.5);
    at(sim, 4);
    sim.look.pitch = -1.55;
    tap('ability.secondary');
    sim.run(1.4);
    const by = (id: string) => hits.filter((h) => h.target === id && h.ability !== 'burn').map((h) => h.ability);
    expect(by(dummies[0]!.id)).toEqual(['4v4t4r.slamCore']);
    expect(by(dummies[1]!.id)).toEqual(['4v4t4r.slam']);
    expect(dummies[0]!.velocity.y).toBeGreaterThan(10);
  });

  it('takes no input in the kneel, and drops a press of 1 during the dive', () => {
    const { sim, tap } = setup();
    let punches = 0;
    sim.events.on('ability:used', (e) => { if (e.variant === 'punch') punches++; });
    at(sim, 8);
    sim.look.pitch = -1.55;
    tap('ability.secondary');
    sim.run(0.05);
    sim.hold('ability.d1');
    sim.step();
    sim.release('ability.d1');
    sim.run(0.3);
    expect(sim.motor.stateId).toBe(DIVE);
    expect(sim.motor.snapshot.stateProgress).toBe(1);
    const z = sim.motor.position.z;
    sim.hold('move.forward', 'ability.primary', 'jump');
    sim.run(0.1);
    expect(punches).toBe(0);
    expect(sim.motor.position.z).toBeCloseTo(z);
    sim.releaseAll();
    sim.run(1);
    expect(sim.motor.stateId).not.toBe(DIVE);
    tap('ability.primary');
    expect(punches).toBe(1); // still Fire
  });

  it('dives out of the hover', () => {
    const { sim, tap } = setup();
    at(sim, 30);
    sim.motor.airJumpsLeft = 0;
    sim.hold('jump');
    sim.run(1);
    expect(sim.motor.stateId).toBe('4v4t4r.hover');
    tap('ability.secondary');
    sim.step();
    expect(sim.motor.stateId).toBe(DIVE);
  });
});

describe('lightning', () => {
  const strike = (sim: Sim) => {
    sim.hold('ability.d2');
    sim.step();
    sim.release('ability.d2');
  };
  const next = (sim: Sim) => {
    sim.hold('ability.d1');
    sim.step();
    sim.release('ability.d1');
    sim.step();
  };

  it('winds up, then hits a still target once, with no burn', () => {
    const { sim, dummies, hits } = setup(15);
    strike(sim);
    sim.run(0.15);
    expect(hits).toHaveLength(0);
    sim.run(0.5);
    expect(hits).toMatchObject([{ ability: '4v4t4r.lightning', damage: 18 }]);
    expect(sim.combat.effectsFor(dummies[0]!.id).burn).toBe(0);
  });

  it('misses half a metre beside the line, but catches one that walks in while it lingers', () => {
    const { sim, dummies, hits } = setup(15);
    dummies[0]!.position.x = dummies[0]!.radius + 0.55 + 0.5;
    strike(sim);
    sim.run(0.35);
    expect(hits).toHaveLength(0);
    dummies[0]!.position.x = 0;
    sim.run(0.1);
    expect(hits).toHaveLength(1);
  });

  it('costs nothing if she switches in the windup', () => {
    const { sim, hits } = setup(15);
    let windups = 0;
    sim.events.on('ability:used', (e) => { if (e.variant === 'lightningWindup') windups++; });
    strike(sim);
    next(sim);
    sim.run(1);
    expect(hits).toHaveLength(0);
    next(sim);
    next(sim);
    next(sim); // back round to Fire
    strike(sim);
    expect(windups).toBe(2);
  });
});

describe('lightning and solids', () => {
  it('stops at the first solid', () => {
    const sim = createSim({ def: fourAvatar, level: testLevel([box([0, 2, -8], [6, 4, 0.5])]) });
    const dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning,
      sim.events, { position: [0, 0, -15], yawDeg: 0 }, { id: 'dummy', teamId: 'enemy' });
    sim.combat.add(dummy);
    sim.place(0, 0, 0);
    for (const action of ['ability.d1', 'ability.d1', 'ability.d1', 'ability.d2'] as const) {
      sim.hold(action);
      sim.step();
      sim.release(action);
      sim.step();
    }
    sim.run(1);
    expect(dummy.percent).toBe(0);
  });
});
