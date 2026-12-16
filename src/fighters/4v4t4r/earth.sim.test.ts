import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { TrainingDummy } from '../../combat/dummy/TrainingDummy';
import { SIM_DT } from '../../core/constants';
import { box, createSim, testLevel } from '../../movement/testHarness';
import { fourAvatar } from './definition';
import type { EarthField } from './earth/EarthField';

beforeAll(async () => { await RAPIER.init(); });

type Level = ReturnType<typeof testLevel>;
type Action = 'ability.primary' | 'ability.secondary' | 'ability.d1';

/** 4V4T4R already on Earth, looking down at the floor ahead, with an optional dummy. */
function setup(distance?: number, level?: Level) {
  const sim = createSim({ def: fourAvatar, ...(level ? { level } : {}) });
  let dummy!: TrainingDummy;
  if (distance !== undefined) {
    dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning,
      sim.events, { position: [0, 0, -distance], yawDeg: 0 }, { id: 'dummy', teamId: 'enemy' });
    sim.combat.add(dummy);
  }
  const field = sim.fighter.abilityModules.find((m) => m.id === '4v4t4r.walls') as EarthField;
  const run = (seconds: number) => sim.run(seconds, () => {
    dummy?.tick(SIM_DT);
  });
  const tap = (action: Action) => {
    sim.hold(action);
    run(SIM_DT);
    sim.release(action);
    run(SIM_DT);
  };
  sim.place(0, 0, 0);
  tap('ability.d1');
  tap('ability.d1');
  sim.look.pitch = -0.2;
  const walls = () => field.walls.all.filter((w) => w.phase !== 'free');
  const raise = () => { tap('ability.primary'); run(0.6); };
  const hits: { ability: string; damage: number }[] = [];
  sim.events.on('combat:hit', (hit) => hits.push(hit));
  return { sim, dummy, field, run, tap, walls, raise, hits };
}

describe('raising walls', () => {
  it('stands a wall on the floor where she aims, and sinks the oldest at the fifth', () => {
    const { sim, raise, walls, run } = setup();
    raise();
    const first = walls()[0]!;
    expect(first.phase).toBe('standing');
    expect(first.position.y).toBeCloseTo(4.5, 1);
    expect(first.position.z).toBeLessThan(-4);
    for (const yaw of [0.8, 1.6, 2.4]) { sim.look.yaw = yaw; raise(); }
    expect(walls()).toHaveLength(4);
    sim.look.yaw = 3.2;
    raise();
    run(0.5);
    expect(walls()).toHaveLength(4);
    expect(walls().map((w) => w.serial)).not.toContain(1);
  });

  it('refuses to overlap the world, using no slot', () => {
    const { raise, walls } = setup(undefined, testLevel([box([0, 6, -9], [12, 1, 12])]));
    raise();
    expect(walls()).toHaveLength(0);
  });

  it('pops up a dummy standing there', () => {
    const { sim, dummy, raise, hits, walls } = setup(9);
    sim.look.pitch = -Math.atan2(2.6, 14);
    raise();
    expect(walls()).toHaveLength(1);
    expect(hits).toMatchObject([{ ability: '4v4t4r.raise', damage: 6 }]);
    expect(dummy.position.y).toBeGreaterThan(1);
  });

  it('raises one under her own feet while LMB is held', () => {
    const { sim, run, walls } = setup();
    sim.look.pitch = 0;
    sim.hold('ability.primary');
    let top = 0;
    sim.run(1.2, () => { top = Math.max(top, sim.motor.position.y); });
    sim.release('ability.primary');
    run(0.1);
    expect(walls()).toHaveLength(1);
    expect(top).toBeGreaterThan(11);
  });

  it('carries her up when it rises under her feet, and goes on respawn', () => {
    const { sim, tap, run, walls } = setup();
    sim.look.pitch = -1.45;
    tap('ability.primary');
    let top = 0;
    sim.run(1.2, () => { top = Math.max(top, sim.motor.position.y); });
    expect(top).toBeGreaterThan(11);
    sim.fighter.respawn();
    run(0.1);
    expect(walls()).toHaveLength(0);
  });
});

describe('launch, carry and throw', () => {
  it('sends a tapped wall along its facing, hitting once and crumbling', () => {
    const { sim, raise, tap, run, walls, hits } = setup(20);
    raise();
    sim.look.pitch = 0;
    tap('ability.secondary');
    run(1.5);
    expect(hits.filter((h) => h.ability === '4v4t4r.wall')).toMatchObject([{ damage: 12 }]);
    expect(walls()).toHaveLength(0);
  });

  it('pulls it overhead while held and throws on release', () => {
    const { sim, raise, run, walls, hits } = setup(20);
    raise();
    sim.look.pitch = 0;
    sim.hold('ability.secondary');
    run(1.5);
    const wall = walls()[0]!;
    expect(wall.phase).toBe('carried');
    expect(wall.box.handle).toBeNull();
    expect(wall.position.y).toBeGreaterThan(sim.fighter.height);
    sim.look.pitch = -0.05;
    sim.release('ability.secondary');
    run(1.5);
    expect(hits.filter((h) => h.ability === '4v4t4r.wall')).toMatchObject([{ damage: 14 }]);
    expect(walls()).toHaveLength(0);
  });

  it('keeps hold through a switch, with other moves free, and throws on release', () => {
    const { sim, raise, run, tap, walls } = setup();
    raise();
    sim.hold('ability.secondary');
    run(1.5);
    const held = walls()[0]!;
    for (const yaw of [0.8, 1.6, 2.4, 3.2, 4]) {
      sim.look.yaw = yaw;
      raise();
    }
    expect(held.phase).toBe('carried');
    expect(walls()).toHaveLength(4);
    tap('ability.d1');
    tap('ability.primary');
    run(0.3);
    expect(held.phase).toBe('carried');
    sim.release('ability.secondary');
    run(0.1);
    expect(held.phase === 'thrown' || held.phase === 'free').toBe(true);
  });
});

describe('stacking', () => {
  it('grows the wall she stands on by one, and a twice-grown wall stays down', () => {
    const { sim, field, run, walls } = setup();
    const stack = () => {
      sim.hold('ability.primary');
      run(1);
      sim.release('ability.primary');
      run(3);
    };
    sim.look.pitch = 0;
    stack();
    const wall = walls()[0]!;
    expect(sim.motor.position.y).toBeCloseTo(9, 0);
    stack();
    expect(walls()).toHaveLength(1);
    expect(wall.stories).toBe(2);
    stack();
    expect(field.walls.height(wall)).toBe(27);
    sim.place(0, 0, 8);
    sim.look.pitch = 0;
    sim.hold('ability.secondary');
    run(0.8);
    expect(wall.phase).toBe('standing');
  });
});

describe('throwing from on top of a wall', () => {
  it('leaves her standing on it, not inside it', () => {
    const { sim, run, walls, raise } = setup();
    sim.look.pitch = 0;
    sim.hold('ability.primary');
    run(1);
    sim.release('ability.primary');
    run(3);
    const under = walls()[0]!;
    raise();
    sim.look.pitch = -0.1;
    sim.hold('ability.secondary');
    run(3);
    sim.look.pitch = -1.3;
    sim.release('ability.secondary');
    let lowest = Infinity;
    sim.run(1, () => { lowest = Math.min(lowest, sim.motor.position.y); });
    expect(under.phase).toBe('standing');
    expect(lowest).toBeGreaterThan(8.9);
  });
});

describe('detonation', () => {
  it('goes up harder on the move, set off by a fireball fired after the launch', () => {
    const { sim, raise, tap, run, walls } = setup();
    raise();
    sim.look.pitch = 0;
    let radius = 0;
    sim.events.on('combat:explosion', (e) => { radius = Math.max(radius, e.radius); });
    tap('ability.secondary');
    tap('ability.d1');
    run(0.4);
    tap('ability.primary');
    run(0.8);
    expect(walls()).toHaveLength(0);
    expect(radius).toBeCloseTo(7 * 1.8 * 0.75);
  });

  it('bursts into rocks when she punches it with fire, sparing her', () => {
    const { sim, raise, tap, run, walls } = setup();
    raise();
    tap('ability.d1');
    sim.look.pitch = 0;
    tap('ability.primary');
    run(0.4);
    expect(walls()).toHaveLength(0);
    expect(sim.fighter.percent).toBe(0);
  });

  it('catches a dummy beside it in the blast', () => {
    const { dummy, sim, field, raise, hits } = setup(30);
    sim.look.pitch = -0.2;
    raise();
    const wall = field.walls.all.find((w) => w.phase === 'standing')!;
    dummy.position.set(wall.position.x, 0, wall.position.z - 2);
    field.walls.onBurn(wall, new Vector3(0, 0, -1));
    expect(wall.phase).toBe('free');
    expect(hits.some((h) => h.ability === '4v4t4r.wallBlast')).toBe(true);
  });
});
