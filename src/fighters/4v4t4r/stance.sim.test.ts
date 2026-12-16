import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../combat/dummy/TrainingDummy';
import { SIM_DT } from '../../core/constants';
import { createSim } from '../../movement/testHarness';
import { fourAvatar } from './definition';
import { selection } from './ElementSelection';
import type { StanceAbility } from './stance/StanceAbility';

beforeAll(async () => { await RAPIER.init(); });

type Action = 'ability.d1' | 'ability.d3';


function setup() {
  const sim = createSim({ def: fourAvatar });
  const dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning,
    sim.events, { position: [0, 0, -3], yawDeg: 0 }, { id: 'dummy', teamId: 'enemy' });
  sim.combat.add(dummy);
  const run = (seconds: number) => sim.run(seconds, () => { dummy.tick(SIM_DT); });
  const tap = (action: Action) => {
    sim.hold(action);
    run(SIM_DT);
    sim.release(action);
    run(SIM_DT);
  };
  sim.place(0, 0, 0);
  const module = sim.fighter.abilityModules.find((m) => m.id === '4v4t4r.element') as ReturnType<typeof selection>;
  const hits: { ability: string; damage: number }[] = [];
  sim.events.on('combat:hit', (hit) => hits.push(hit));
  const drop = (height: number) => {
    sim.motor.teleport(sim.motor.position.clone().setY(height));
    run(2);
  };
  return { sim, run, tap, chosen: module, hits, drop };
}

describe('stances', () => {
  it('lasts 18 s through a full element cycle, then ends', () => {
    const { run, tap, chosen } = setup();
    tap('ability.d3');
    for (let i = 0; i < 4; i++) tap('ability.d1');
    expect(chosen.stance).toBe('air');
    run(18);
    expect(chosen.stance).toBeNull();
  });

  it('is replaced by a second cast once the cooldown allows', () => {
    const { run, tap, chosen } = setup();
    chosen.stanceTuning.stanceCooldown = 1;
    tap('ability.d3');
    tap('ability.d1');
    tap('ability.d1');
    run(1);
    tap('ability.d3');
    expect(chosen.stance).toBe('earth');
  });

  it('makes her floaty with more jet fuel on Air, in every element', () => {
    const { sim, tap, chosen } = setup();
    const gravity = () => sim.motor.tuning.air.gravity;
    const normal = gravity();
    const fuel = chosen.jetFuel;
    // In the air, or landing would refill the tank.
    sim.motor.teleport(sim.motor.position.clone().setY(30));
    sim.run(0.1);
    chosen.jet.spent = fuel / 2;
    tap('ability.d3');
    expect(chosen.jetFuel).toBeCloseTo(fuel * 1.5);
    expect(chosen.jet.spent).toBeCloseTo(chosen.jetFuel / 2);
    tap('ability.d1');
    expect(gravity()).toBeCloseTo(normal * 0.6);
  });

  it('slams on a hard landing in armour, harder from higher', () => {
    const hitFrom = (height: number) => {
      const { tap, hits, drop } = setup();
      tap('ability.d1');
      tap('ability.d1');
      tap('ability.d3');
      drop(height);
      return hits.find((h) => h.ability === '4v4t4r.armourImpact')?.damage ?? 0;
    };
    expect(hitFrom(0.15)).toBe(0);
    const low = hitFrom(4);
    expect(low).toBeGreaterThanOrEqual(4);
    expect(hitFrom(12)).toBeGreaterThan(low);
  });
});

describe('tide ring and smoke', () => {
  /** Casts the Water stance, then switches to `element`. */
  function tide(switches = 0) {
    const kit = setup();
    kit.tap('ability.d1');
    kit.tap('ability.d3');
    for (let i = 0; i < switches; i++) kit.tap('ability.d1');
    return kit;
  }
  const press = (kit: ReturnType<typeof setup>, action: 'ability.primary' | 'ability.secondary', time = 0.1) => {
    kit.sim.hold(action);
    kit.run(time);
    kit.sim.release(action);
    kit.run(1);
  };
  const count = (kit: ReturnType<typeof setup>, ability: string) =>
    kit.hits.filter((h) => h.ability === ability).length;

  it('ticks only inside the ring', () => {
    const kit = tide();
    kit.run(1);
    expect(count(kit, '4v4t4r.tide')).toBeGreaterThan(2);
    const far = tide();
    far.sim.place(0, 0, 20);
    far.hits.length = 0;
    far.run(1);
    expect(count(far, '4v4t4r.tide')).toBe(0);
  });

  it('rings out on LMB, hitting each target once', () => {
    const kit = tide();
    press(kit, 'ability.primary');
    expect(count(kit, '4v4t4r.ringWave')).toBe(1);
  });

  it('fires an ice storm on every RMB', () => {
    const kit = tide();
    press(kit, 'ability.secondary');
    const first = count(kit, '4v4t4r.shard');
    expect(first).toBeGreaterThan(0);
    press(kit, 'ability.secondary');
    expect(count(kit, '4v4t4r.shard')).toBeGreaterThan(first);
  });

  it('makes smoke from fire claps, filling in whoever is inside, blind to all but her', () => {
    const kit = tide(2);
    press(kit, 'ability.secondary');
    const smoke = kit.sim.fighter.abilityModules.find((m) => m.id === '4v4t4r.stance') as StanceAbility;
    expect(smoke.smoke.clouds.filter((c) => c.alive)).toHaveLength(8);
    const cloud = smoke.smoke.clouds.find((c) => c.alive)!.position;
    const eye = cloud.clone().add(new Vector3(20, 0, 0));
    const dir = new Vector3(-1, 0, 0);
    expect(kit.sim.combat.sightDistance(eye, dir, 100, 'other')).toBeLessThan(100);
    expect(kit.sim.combat.sightDistance(eye, dir, 100, 'player')).toBe(100);
    expect(smoke.smoke.hides(eye, cloud)).toBe(true);
    expect(smoke.smoke.hides(eye, eye.clone().add(new Vector3(1, 0, 0)))).toBe(false);
  });
});

describe('fire halo', () => {
  function halo(switches: number) {
    const kit = setup();
    for (let i = 0; i < 3; i++) kit.tap('ability.d1');
    kit.tap('ability.d3');
    for (let i = 0; i < switches; i++) kit.tap('ability.d1');
    const stance = kit.sim.fighter.abilityModules.find((m) => m.id === '4v4t4r.stance') as StanceAbility;
    const press = (action: 'ability.primary' | 'ability.secondary', time = 0.1) => {
      kit.sim.hold(action);
      kit.run(time);
      kit.sim.release(action);
      kit.run(1);
    };
    const count = (ability: string) => kit.hits.filter((h) => h.ability === ability).length;
    return { ...kit, stance, press, count };
  }

  it('throws charged fireballs as Fire', () => {
    const kit = halo(0);
    kit.press('ability.primary');
    expect(kit.hits.some((h) => h.damage >= 10)).toBe(true);
  });

  it('pours a flamethrower as Air', () => {
    const kit = halo(1);
    kit.press('ability.primary', 1);
    expect(kit.count('4v4t4r.flame')).toBeGreaterThan(3);
  });

  it('breathes a mouth fireball as Air, and the halo regrows', () => {
    const kit = halo(1);
    kit.sim.hold('ability.secondary');
    kit.run(1.5);
    kit.sim.release('ability.secondary');
    kit.run(0.05);
    expect(kit.stance.halo.up).toBe(false);
    kit.run(1);
    expect(kit.stance.halo.up).toBe(true);
    expect(kit.count('4v4t4r.fireBlast')).toBe(1);
  });

  it('regrows after a ring', () => {
    const kit = halo(0);
    kit.sim.hold('ability.secondary');
    kit.run(0.4);
    expect(kit.stance.halo.up).toBe(false);
    kit.run(1);
    expect(kit.stance.halo.up).toBe(true);
  });

  it('steams as Water, and freeze does nothing', () => {
    const kit = halo(2);
    kit.press('ability.primary');
    expect(kit.stance.smoke.clouds.some((c) => c.alive)).toBe(true);
    kit.sim.hold('ability.primary');
    kit.run(0.1);
    kit.sim.release('ability.primary');
    kit.press('ability.secondary');
    expect(kit.sim.fighter.abilityStatus('secondary')!.label).toBe('Melted');
  });
});
