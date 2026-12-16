import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../combat/dummy/TrainingDummy';
import { SIM_DT } from '../../core/constants';
import { box, createSim, testLevel } from '../../movement/testHarness';
import { fourAvatar } from './definition';
import type { WaterField } from './water/WaterField';

beforeAll(async () => { await RAPIER.init(); });

type Level = ReturnType<typeof testLevel>;

/** 4V4T4R already on Water, with a ticking dummy `distance` metres ahead. */
function setup(distance?: number, level?: Level) {
  const sim = createSim({ def: fourAvatar, ...(level ? { level } : {}) });
  let dummy!: TrainingDummy;
  if (distance !== undefined) {
    dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning,
      sim.events, { position: [0, 0, -distance], yawDeg: 0 }, { id: 'dummy', teamId: 'enemy' });
    sim.combat.add(dummy);
  }
  const field = sim.fighter.abilityModules.find((m) => m.id === '4v4t4r.field') as WaterField;
  const run = (seconds: number) => sim.run(seconds, () => {
    dummy?.tick(SIM_DT, sim.combat.effectsFor('dummy').root > 0);
  });
  const tap = (action: 'ability.primary' | 'ability.secondary' | 'ability.d1' | 'ability.d2') => {
    sim.hold(action);
    run(SIM_DT);
    sim.release(action);
    run(SIM_DT);
  };
  sim.place(0, 0, 0);
  tap('ability.d1');
  const waves = () => field.waves.all.filter((w) => w.state !== 'free' && w.state !== 'draining');
  const hits: { ability: string; damage: number }[] = [];
  sim.events.on('combat:hit', (hit) => hits.push(hit));
  return { sim, dummy, field, run, tap, waves, hits };
}

describe('waves', () => {
  it('travel about 14 m on flat ground, then go straight down', () => {
    const { run, tap, waves, field } = setup();
    tap('ability.primary');
    const wave = waves()[0]!;
    const start = wave.position.z;
    run(1.4);
    expect(['draining', 'free']).toContain(wave.state);
    expect(start - wave.position.z).toBeGreaterThan(13);
    expect(start - wave.position.z).toBeLessThan(15);
    run(3);
    expect(field.waves.all.every((w) => w.state === 'free')).toBe(true);
  });

  it('pour down a 2 m step and stop at a wall', () => {
    const step = setup(undefined, testLevel([box([0, 1, 0], [6, 2, 8])]));
    step.sim.place(0, 2, 2);
    step.tap('ability.primary');
    step.run(1.2);
    expect(step.waves()[0]!.position.y).toBeCloseTo(0, 1);
    const wall = setup(undefined, testLevel([box([0, 2, -8], [8, 4, 0.5])]));
    wall.tap('ability.primary');
    const wave = wall.waves()[0]!;
    wall.run(0.6);
    expect(wave.state).not.toBe('moving');
    expect(wave.position.z).toBeGreaterThan(-7);
  });

  it('hit each enemy once, pushing and slowing it', () => {
    const { sim, run, tap, hits } = setup(6);
    tap('ability.primary');
    run(0.5);
    expect(sim.combat.effectsFor('dummy').slow).toBeCloseTo(0.25);
    run(2);
    expect(hits.filter((h) => h.ability === '4v4t4r.wave')).toMatchObject([{ damage: 4 }]);
  });

  it('come every 0.35 s while held, and past the limit the oldest drains', () => {
    const { sim, run, waves, field } = setup();
    field.tuning.waveMax = 3;
    let sent = 0;
    sim.events.on('ability:used', (e) => { if (e.variant?.startsWith('wave')) sent++; });
    sim.hold('ability.primary');
    run(1);
    expect(sent).toBe(3);
    run(1.25);
    expect(sent).toBe(7);
    expect(waves()).toHaveLength(3);
  });
});

describe('ice', () => {
  const frozen = (distance?: number) => {
    const all = setup(distance);
    all.tap('ability.primary');
    all.run(1.1);
    all.tap('ability.secondary');
    all.run(0.6);
    return all;
  };

  it('is solid until thawed, and melts by itself', () => {
    const { run, tap, waves } = frozen();
    const wave = waves()[0]!;
    expect(wave.state).toBe('ice');
    tap('ability.secondary');
    expect(['standing', 'draining']).toContain(wave.state);
    tap('ability.secondary');
    run(0.6);
    expect(wave.state).toBe('ice');
    run(8);
    expect(wave.state).not.toBe('ice');
  });

  it('throws a sprinter off the lip, but not one who walks off the side', () => {
    const up = frozen();
    up.sim.hold('move.forward', 'sprintDodge');
    let top = 0;
    up.sim.run(2, () => { top = Math.max(top, up.sim.motor.position.y); });
    expect(top).toBeGreaterThan(2.5);

    const side = frozen();
    const wave = side.waves()[0]!;
    side.sim.motor.teleport(wave.position.clone().setY(1.2));
    side.run(0.3);
    expect(side.sim.motor.snapshot.grounded).toBe(true);
    side.sim.hold('move.right');
    let rose = 0;
    side.sim.run(0.8, () => { rose = Math.max(rose, side.sim.motor.velocity.y); });
    expect(rose).toBeLessThan(2);
  });

  it('is slippery underfoot and nowhere else', () => {
    const { sim, run, waves } = frozen();
    const brake = () => sim.motor.tuning.ground.groundDecel;
    const normal = brake();
    sim.motor.teleport(waves()[0]!.position.clone().setY(1.2));
    run(0.3);
    expect(brake()).toBeCloseTo(normal * 0.25);
    sim.motor.teleport(sim.motor.position.clone().set(20, 0, 0));
    run(0.3);
    expect(brake()).toBeCloseTo(normal);
  });

  it('roots an enemy caught in the freeze', () => {
    const { sim, run, tap } = setup(6);
    tap('ability.primary');
    run(0.2);
    tap('ability.secondary');
    let rooted = false;
    sim.run(0.5, () => { rooted ||= sim.combat.effectsFor('dummy').root > 0; });
    expect(rooted).toBe(true);
  });
});

describe('growing waves and water balls', () => {
  it('get bigger the longer LMB is held', () => {
    const { sim, run, waves } = setup();
    sim.hold('ability.primary');
    run(2.2);
    const sizes = waves().sort((a, b) => a.serial - b.serial).map((w) => w.size);
    expect(sizes.at(-1)).toBeCloseTo(2);
    expect(sizes.at(-1)!).toBeGreaterThan(sizes[0]!);
  });

  it('are balls in the air, bursting over everything near', () => {
    const { sim, run, tap, waves, hits } = setup(8);
    sim.motor.teleport(sim.motor.position.clone().setY(4));
    run(0.1);
    sim.look.pitch = -0.45;
    tap('ability.primary');
    run(1);
    expect(waves()).toHaveLength(0);
    expect(hits.filter((h) => h.ability === '4v4t4r.splash')).toMatchObject([{ damage: 7 }]);
  });
});

describe('bloodbend', () => {
  it('pins 6 m up: hits add percent without moving it, then it drops', () => {
    const { sim, dummy, run, tap } = setup(10);
    tap('ability.d2');
    run(0.6);
    expect(dummy.position.y).toBeCloseTo(11, 1);
    const percent = dummy.percent;
    sim.combat.dealHit(dummy, { damage: 10, baseKnockback: 40, knockbackGrowth: 0, launchAngle: 45 },
      dummy.position.clone().set(1, 0, 0), 'player', 'test', dummy.position);
    run(0.3);
    expect(dummy.percent).toBeGreaterThan(percent);
    expect(dummy.position.y).toBeCloseTo(11, 1);
    expect(dummy.position.x).toBeCloseTo(0, 1);
    run(2.5);
    expect(dummy.position.y).toBeLessThan(1);
  });

  it('stays 0.5 m under a low ceiling', () => {
    const { dummy, run, tap } = setup(10, testLevel([box([0, 5, -10], [4, 0.4, 4])]));
    tap('ability.d2');
    run(1);
    expect(dummy.position.y).toBeCloseTo(4.8 - dummy.height - 0.5, 1);
  });

  it('slams its own pin flat: no bounce, and it stays down', () => {
    const { dummy, run, tap, hits } = setup(10);
    tap('ability.d2');
    run(1);
    tap('ability.d2');
    run(0.4);
    expect(dummy.position.y).toBeLessThan(0.1);
    expect(hits.some((h) => h.ability === '4v4t4r.slamDown' && h.damage === 6)).toBe(true);
    run(0.3);
    expect(dummy.position.y).toBeLessThan(0.1);
    expect(dummy.hitstun).toBeGreaterThan(0.2);
  });

  it('spends nothing without a target, and nothing if she switches mid-cast', () => {
    const none = setup();
    let casts = 0;
    none.sim.events.on('ability:used', (e) => { if (e.variant === 'bloodCast') casts++; });
    none.tap('ability.d2');
    expect(casts).toBe(0);
    const { dummy, run, tap } = setup(10);
    tap('ability.d2');
    tap('ability.d1');
    run(1);
    expect(dummy.percent).toBe(0);
  });
});
