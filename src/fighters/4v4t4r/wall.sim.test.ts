import { TrainingDummy } from '../../combat/dummy/TrainingDummy';
import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, it } from 'vitest';
import type { ActionId } from '../../input/actions';
import type { SecondaryAbility } from './SecondaryAbility';
import { box, createSim, testLevel } from '../../movement/testHarness';
import { fourAvatar } from './definition';

beforeAll(async () => { await RAPIER.init(); });

it('places solid Earth cover, shoves it farther away and removes it on respawn', () => {
  const sim = createSim({ def: fourAvatar });
  const tap = (button: 'ability.d4' | 'ability.primary' | 'ability.secondary') => {
    sim.hold(button);
    sim.step();
    sim.release(button);
    sim.run(0.05);
  };
  for (let index = 0; index < 3; index++) tap('ability.d4');
  tap('ability.secondary');
  const aim = sim.fighter.aim;
  expect(aim.collider).not.toBeNull();
  const placed = aim.distance;
  tap('ability.primary');
  expect(aim.distance).toBeGreaterThan(placed + 3.5);
  expect(sim.projectiles.all.some((shot) => shot.alive)).toBe(false);
  sim.fighter.respawn();
  sim.step();
  expect(aim.collider).toBeNull();
});

it('keeps the Earth wall through a cycle and moves it the shorter Air distance', () => {
  const sim = createSim({ def: fourAvatar });
  const tap = (button: 'ability.d4' | 'ability.primary' | 'ability.secondary') => {
    sim.hold(button);
    sim.step();
    sim.release(button);
    sim.run(0.05);
  };
  for (let index = 0; index < 3; index++) tap('ability.d4');
  tap('ability.secondary');
  const aim = sim.fighter.aim;
  const before = aim.distance;
  const handle = aim.collider;
  tap('ability.d4');
  tap('ability.primary');
  expect(aim.collider).toBe(handle);
  expect(aim.distance - before).toBeCloseTo(1.5, 1);
});

it('pushes an enemy struck by the end of a wall during a side-on shove', () => {
  const sim = createSim({ def: fourAvatar });
  const tap = (button: 'ability.d4' | 'ability.primary' | 'ability.secondary') => {
    sim.hold(button);
    sim.step();
    sim.release(button);
    sim.run(0.05);
  };
  for (let index = 0; index < 3; index++) tap('ability.d4');
  tap('ability.secondary');
  const enemy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning,
    sim.events, { position: [3, 0, -3.4], yawDeg: 0 });
  sim.combat.add(enemy);
  sim.physics.step();
  sim.look.yaw = -Math.PI / 2;
  sim.place(-5, 0, -3.4);
  tap('ability.primary');
  expect(enemy.velocity.x).toBeGreaterThan(0);
  expect(enemy.percent).toBe(0);
});

function earthArena(level?: ReturnType<typeof testLevel>) {
  const sim = createSim({ def: fourAvatar, level });
  const tap = (button: ActionId) => {
    sim.hold(button);
    sim.step();
    sim.release(button);
    sim.run(0.05);
  };
  for (let i = 0; i < 3; i++) tap('ability.d4');
  const secondary = sim.fighter.abilityModules.find(a => a.id === '4v4t4r.secondary') as SecondaryAbility;
  const wall = secondary.wall;
  return { sim, tap, wall, secondary };
}

it('casts on press and replaces the only wall immediately without a cooldown', () => {
  const { sim, wall, secondary } = earthArena();
  sim.input.press('KeyE');
  sim.run(0.05);
  expect(wall.active).toBe(true);
  const original = sim.fighter.aim.collider;
  sim.look.yaw = Math.PI / 2;
  sim.run(0.5);
  expect(sim.fighter.aim.collider).toBeNull();
  sim.input.release('KeyE');
  sim.step();
  sim.hold('ability.secondary');
  sim.run(0.05);
  expect(sim.fighter.aim.collider).not.toBeNull();
  expect(sim.fighter.aim.collider).not.toBe(original);
  expect(secondary.status().cooldown).toBe(0);
  sim.look.yaw = 0;
  sim.step();
  expect(sim.fighter.aim.collider).toBeNull();
});

it('places the base at the aimed floor point and allows placement in open air', () => {
  const { sim, wall, tap } = earthArena();
  sim.look.pitch = -0.25;
  sim.step();
  const target = sim.fighter.aim.point.clone();
  tap('ability.secondary');
  wall.present();
  expect(wall.view.position.z).toBeCloseTo(target.z, 1);
  expect(wall.view.position.y - wall.view.scale.y / 2).toBeCloseTo(0, 1);
  expect(wall.view.scale.x).toBeGreaterThan(4);
  expect(wall.view.scale.y).toBeGreaterThan(3);
  sim.look.pitch = 0.85;
  tap('ability.secondary');
  wall.present();
  expect(wall.view.position.y - wall.view.scale.y / 2).toBeGreaterThan(1);
  expect(sim.fighter.aim.collider).not.toBeNull();
});

it('keeps the wall on an invalid cast, then breaks it after 50 damage', () => {
  const { sim, wall, tap } = earthArena();
  tap('ability.secondary');
  const original = sim.fighter.aim.collider!;
  sim.look.pitch = -1.45;
  tap('ability.secondary');
  sim.look.pitch = 0;
  sim.step();
  expect(sim.fighter.aim.collider).toBe(original);
  sim.combat.damageCover(original, 49);
  sim.run(0.05);
  expect(wall.active).toBe(true);
  sim.combat.damageCover(original, 1);
  sim.run(0.05);
  expect(wall.active).toBe(false);
});

it('takes projectile damage after changing elements', () => {
  const { sim, tap, wall } = earthArena();
  tap('ability.secondary');
  tap('ability.d4');
  tap('ability.d4');
  for (let i = 0; i < 4; i++) {
    tap('ability.primary');
    sim.run(0.1);
  }
  expect(wall.active).toBe(false);
});

it('breaks after ten seconds of accumulated movement without firing rapid boulders', () => {
  const { sim, wall, tap } = earthArena();
  tap('ability.secondary');
  sim.hold('ability.primary');
  sim.run(5.2);
  sim.releaseAll();
  sim.run(12);
  expect(wall.active).toBe(true);
  sim.hold('ability.primary');
  sim.run(5.1);
  expect(wall.active).toBe(true);
  sim.run(0.15);
  expect(wall.active).toBe(false);
  expect(sim.projectiles.all.some(p => p.alive)).toBe(false);
});

it('stops at solid cover and does not wear out against it', () => {
  const { sim, wall, tap } = earthArena(testLevel([box([0, 2, -8], [8, 4, 1])]));
  tap('ability.secondary');
  sim.hold('ability.primary');
  sim.run(12);
  expect(wall.active).toBe(true);
  expect(sim.fighter.aim.distance).toBeGreaterThan(6);
  expect(sim.fighter.aim.distance).toBeLessThan(7);
});

it('can recast through its own wall and replaces Earth with Metal', () => {
  const { sim, tap, wall } = earthArena();
  tap('ability.secondary');
  wall.present();
  const mud = wall.view.geometry;
  expect(mud.getAttribute('color').count).toBeGreaterThan(24);
  const old = sim.fighter.aim.collider!;
  tap('ability.d1');
  sim.look.pitch = -0.2;
  sim.step();
  expect(sim.fighter.aim.collider).toBe(old);
  tap('ability.secondary');
  wall.present();
  expect(wall.view.material.metalness).toBeGreaterThan(0);
  expect(wall.view.geometry).not.toBe(mud);
  wall.view.geometry.computeBoundingBox();
  expect(wall.view.geometry.boundingBox!.max.z).toBeGreaterThan(0.6);
  expect(wall.view.geometry.boundingBox!.min.z).toBeLessThan(-0.6);
  expect(wall.view.position.z).toBeLessThan(-5);
  sim.combat.damageCover(old, 50);
  sim.step();
  expect(wall.active).toBe(true);
});

it('scales Earth wall travel with Windburst charge and leaves Metal in place', () => {
  function travel(seconds: number, metal = false) {
    const { sim, tap } = earthArena();
    if (metal) tap('ability.d1');
    tap('ability.secondary');
    tap('ability.d4');
    const before = sim.fighter.aim.distance;
    sim.hold('ability.primary');
    sim.run(seconds);
    expect(sim.fighter.aim.distance).toBeCloseTo(before);
    sim.releaseAll();
    sim.run(0.1);
    return sim.fighter.aim.distance - before;
  }
  expect(travel(0.05)).toBeCloseTo(1.5);
  expect(travel(0.68)).toBeCloseTo(2.5, 1);
  expect(travel(1.4)).toBeCloseTo(3.5);
  expect(travel(1.4, true)).toBeCloseTo(0);
});
