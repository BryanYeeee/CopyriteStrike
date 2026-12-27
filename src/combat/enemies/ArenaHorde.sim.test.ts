import RAPIER from '@dimforge/rapier3d-compat';
import { type InstancedBufferGeometry, type Mesh, PerspectiveCamera, Vector3 } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { SIM_DT } from '../../core/constants';
import { listFighters } from '../../fighters/registry';
import { createSim, testLevel } from '../../movement/testHarness';
import { columns, GATE, installArena, SPAWN, WIDTH } from '../../world/colosseum/layout';
import { createCombatHit } from '../CombatWorld';
import { ArenaHorde, detail } from './ArenaHorde';
import { clearSpawn, confine } from './arenaFloor';
import { HordeView } from './HordeView';
import { mannequinMesh } from './mannequinMesh';

beforeAll(async () => { await RAPIER.init(); });

function setup(count: number, def?: ReturnType<typeof listFighters>[number]) {
  const level = testLevel([], SPAWN);
  level.solids = [];
  const sim = createSim({ def, level });
  installArena(sim.physics, sim.anchors);
  sim.place(...SPAWN);
  const crowd = new ArenaHorde(sim.combat, sim.physics, sim.combatTuning);
  crowd.reset(count);
  return { sim, crowd, tick: () => crowd.tick(SIM_DT, sim.fighter) };
}

it.each(listFighters())('pursues $id through the gate and connects after winding up', def => {
  const { crowd, sim, tick } = setup(100, def);
  let attacks = 0;
  sim.events.on('combat:hit', e => { if (e.ability === 'horde.punch') attacks++; });
  sim.run(1, tick);
  expect(attacks).toBe(0);
  sim.run(5, tick);
  expect(attacks).toBeGreaterThan(0);
  expect(attacks).toBeLessThanOrEqual(6);
  expect(sim.fighter.percent).toBeGreaterThan(0);
  expect(crowd.members.some(m => m.position.z > GATE)).toBe(true);
});

it('exposes the same bodies to aiming, sweeping, knockback and timed effects, then unregisters them', () => {
  const { crowd, sim, tick } = setup(32);
  const m = crowd.members[0];
  const from = sim.fighter.position.clone();
  m.position.copy(from).z -= 2;
  from.y += 1;
  const hit = createCombatHit();
  const dir = new Vector3(0, 0, -1);
  expect(sim.combat.raycast(from, dir, 5, 'player', hit)).toBe(true);
  expect(hit.combatant).toBe(m);
  expect(sim.combat.sweep(from, from.clone().addScaledVector(dir, 4), 0.2, 'player', hit)).toBe(true);
  sim.combat.dealHit(m, { damage: 6, baseKnockback: 10, knockbackGrowth: 0, launchAngle: 45 },
    dir, 'player', 'test', hit.point);
  sim.run(0.2, tick);
  expect(m.position.y).toBeGreaterThan(0);
  expect(m.percent).toBe(6);
  sim.combat.applyEffect(m.id, 'player', { kind: 'root', magnitude: 1, duration: 1 });
  crowd.reset(8);
  expect(sim.combat.get(m.id)).not.toBe(m);
  expect(sim.combat.effectsFor(m.id).root).toBe(0);
  expect(sim.combat.all).toHaveLength(9);
  crowd.reset(0);
  expect(sim.combat.all).toEqual([sim.fighter]);
});

it('cancels a telegraphed hit if the target gets away', () => {
  const { crowd, sim, tick } = setup(1);
  const body = crowd.members[0];
  body.position.copy(sim.fighter.position).z -= 1;
  body.begin('windup', 0.2);
  sim.motor.teleport(sim.fighter.position.clone().add(new Vector3(5, 0, 0)));
  sim.run(0.23, tick);
  expect(sim.fighter.percent).toBe(0);
  expect(body.phase).toBe('punch');
});

it('matches the double-size combat capsule, punch reach and render tiers in the 5,000 preset', () => {
  const { sim, crowd, tick } = setup(5000);
  expect(crowd.members).toHaveLength(5000);
  expect(crowd.members.every(m => m.height === 3.72 && m.radius === 0.68
    && clearSpawn(m.position.x, m.position.z, 0.34))).toBe(true);
  const body = crowd.members[0];
  body.position.copy(sim.fighter.position).z -= 3;
  body.direction.set(0, 0, 1);
  body.begin('windup', SIM_DT);
  tick();
  expect(sim.fighter.percent).toBeGreaterThan(0);

  const camera = new PerspectiveCamera(70, 1, 0.1, 200);
  camera.position.y = 1;
  const view = new HordeView();
  for (const [count, scale] of [[5000, 2], [100, 1]]) {
    if (count !== crowd.members.length) crowd.reset(count);
    view.resize(count);
    const m = crowd.members[0];
    m.position.set(0, 0, -9);
    m.previous.copy(m.position);
    view.update([m], camera, new Vector3(0, 0, -1), 1, false);
    expect(m.height).toBe(1.86 * scale);
    const near = view.root.children[0] as Mesh<InstancedBufferGeometry>;
    expect(near.geometry.instanceCount).toBe(scale === 2 ? 1 : 0);
    const tier = view.root.children[scale === 2 ? 0 : 1] as Mesh<InstancedBufferGeometry>;
    expect(tier.geometry.getAttribute('sizeFactor').getX(0)).toBe(scale);
  }
  view.resize(0);
});

it('simulates all four sizes together and batches their poses at the same relative distance', () => {
  const { crowd, sim, tick } = setup(3250);
  expect(crowd.members).toHaveLength(3250);
  expect(sim.combat.all).toHaveLength(3251);
  const sample = [[1, 2000], [2, 1000], [5, 200], [10, 50]].map(([scale, count]) => {
    const group = crowd.members.filter(m => m.scale === scale);
    expect(group).toHaveLength(count);
    expect(group.every(m => m.height === 1.86 * scale && m.radius === 0.34 * scale
      && clearSpawn(m.position.x, m.position.z, 0.34 * (scale - 1)))).toBe(true);
    return group[0];
  });

  // A normal enemy and a giant should separate even several grid cells apart.
  const small = sample[0], large = sample[3];
  for (const m of [small, large]) {
    m.position.copy(sim.fighter.position).z -= 5;
    m.cooldown = 1;
  }
  large.position.x += 4.1;
  tick();
  expect(small.velocity.x).toBeLessThan(0);
  expect(large.velocity.x).toBeGreaterThan(0);

  const camera = new PerspectiveCamera(70, 1, 0.1, 200);
  camera.position.y = 1;
  const view = new HordeView();
  view.resize(crowd.members.length);
  for (const m of sample) {
    m.position.set(0, 0, -4 * m.scale);
    m.previous.copy(m.position);
  }
  view.update(sample, camera, new Vector3(0, 0, -1), 1, false);
  const near = view.root.children[0] as Mesh<InstancedBufferGeometry>;
  expect(near.geometry.instanceCount).toBe(4);
  expect(Array.from(near.geometry.getAttribute('sizeFactor').array.slice(0, 4))).toEqual([1, 2, 5, 10]);
  view.resize(0);
  crowd.reset(100);
  tick();
  expect(sim.combat.all).toHaveLength(101);
  expect(crowd.members.every(m => m.scale === 1)).toBe(true);
});

it('keeps the horde on the sand and out of pillar bases and tunnel walls', () => {
  const { crowd } = setup(2500);
  expect(crowd.members.every(m => clearSpawn(m.position.x, m.position.z))).toBe(true);
  const p = new Vector3(WIDTH + 2, 0, GATE + 2);
  confine(p, new Vector3(WIDTH - 1, 0, GATE + 2));
  expect(p.x).toBeLessThan(WIDTH);
  for (const { x, z } of columns) {
    p.set(x + 0.01, 0, z);
    confine(p, p);
    expect(p.x - x).toBeGreaterThan(2);
  }
});

it('batches visible poses by camera distance, without modifying the simulation', () => {
  const { crowd } = setup(5);
  const camera = new PerspectiveCamera(70, 1, 0.1, 200);
  camera.position.y = 1;
  const view = new HordeView();
  view.resize(5);
  [4, 10, 20, 50, 100].forEach((d, i) => {
    expect(detail(d * d)).toBe(i);
    const m = crowd.members[i];
    m.position.set(0, 0, -d);
    m.previous.copy(m.position);
    const mesh = mannequinMesh(i);
    expect(mesh.index!.count / 3).toBe([1634, 738, 130, 48, 24][i]);
    mesh.dispose();
  });
  view.update(crowd.members, camera, new Vector3(0, 0, -1), 0.5, false);
  expect(view.root.children.filter(m => m.visible)).toHaveLength(5);
  expect(crowd.members[0].position.z).toBe(-4);
  view.resize(0);
  expect(view.root.children).toHaveLength(0);
});
