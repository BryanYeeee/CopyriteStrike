import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../combat/dummy/TrainingDummy';
import { SIM_DT } from '../../core/constants';
import { createSim } from '../../movement/testHarness';
import { fourAvatar } from './definition';
import { selection } from './ElementSelection';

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
