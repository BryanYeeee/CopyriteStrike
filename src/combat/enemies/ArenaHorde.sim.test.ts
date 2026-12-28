import RAPIER from '@dimforge/rapier3d-compat';
import { type InstancedBufferGeometry, type InstancedMesh, type Mesh, PerspectiveCamera, Vector3 } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { SIM_DT } from '../../core/constants';
import { listFighters } from '../../fighters/registry';
import { createSim, testLevel } from '../../movement/testHarness';
import { columns, GATE, installArena, RX, RZ, SPAWN, TOWER, WIDTH } from '../../world/colosseum/layout';
import { zoneAt, ZONE_ANGLE } from '../../world/colosseum/zones';
import { createCombatHit } from '../CombatWorld';
import { ArenaHorde, detail, SPAWN_LIMIT } from './ArenaHorde';
import { BASE_RADIUS, clearSpawn, confine } from './arenaFloor';
import { CROUCH, GiantRig, SWEEP, SWING } from './GiantRig';
import { guardMesh } from './guardMesh';
import { legionNames } from './legion';
import { legionMesh } from './legionMesh';
import { HordeView } from './HordeView';
import { RAISE, STAFF } from './staff';
import { mannequinMesh } from './mannequinMesh';

beforeAll(async () => { await RAPIER.init(); });

function setup(count: number, def?: ReturnType<typeof listFighters>[number], random = () => 0.9) {
  const level = testLevel([], SPAWN);
  level.solids = [];
  const sim = createSim({ def, level });
  installArena(sim.physics, sim.anchors);
  sim.place(...SPAWN);
  const crowd = new ArenaHorde(sim.combat, sim.physics, sim.combatTuning, random);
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

it('takes one, three and twenty six-damage hits to kill a guard, Legion unit and giant', () => {
  const { sim, crowd, tick } = setup(1250);
  const hit = { damage: 6, baseKnockback: 1, knockbackGrowth: 0, launchAngle: 0 };
  const dir = new Vector3(0, 0, -1);
  let hits = 0, kills = 0;
  sim.events.on('combat:hit', e => { hits++; if (e.ko) kills++; });
  for (const [scale, count] of [[2, 1], [5, 3], [10, 20]]) {
    const m = crowd.members.find(enemy => enemy.scale === scale)!;
    for (let i = 0; i < count; i++) {
      expect(m.defeated).toBe(false);
      sim.combat.dealHit(m, hit, dir, 'player', 'test', m.position);
    }
    expect(m.defeated).toBe(true);
    sim.combat.dealHit(m, hit, dir, 'player', 'test', m.position);
    expect(sim.combat.heal(m, 100, 'player')).toBe(0);
    tick();
    expect(sim.combat.get(m.id)).toBeUndefined();
  }
  expect(hits).toBe(24);
  expect(kills).toBe(3);
  tick();
  expect(crowd.alive).toBe(1247);
  expect(crowd.members).toHaveLength(1250);
  crowd.reset(1250);
  expect(crowd.alive).toBe(1250);
  expect(sim.combat.all).toHaveLength(1251);
  expect(crowd.members.every(m => m.percent === 0)).toBe(true);
});

it('retires burn kills, skips them in queries and clears the whole crowd in one area hit', () => {
  const { sim, crowd, tick } = setup(1250);
  const guard = crowd.members.find(m => m.guard)!;
  guard.position.copy(sim.fighter.position).z -= 2;
  sim.combat.damagePercent(guard, 1.5, 'player', 'test');
  expect(guard.defeated).toBe(false);
  sim.combat.applyEffect(guard.id, 'player', { kind: 'burn', magnitude: 1.5, duration: 1, interval: 0.1 });
  sim.combat.tickEffects(0.11);
  expect(guard.defeated).toBe(true);
  const from = sim.fighter.position.clone();
  from.y += 1;
  expect(sim.combat.raycast(from, new Vector3(0, 0, -1), 3, 'player', createCombatHit())).toBe(false);
  let targets = 0;
  sim.combat.forEachInRadius(from, 1000, 'player', m => {
    targets++;
    sim.combat.damagePercent(m, 150, 'player', 'test');
  });
  expect(targets).toBe(1249);
  tick();
  tick();
  expect(crowd.alive).toBe(0);
  expect(sim.combat.effectsFor(guard.id).burn).toBe(0);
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

it('matches the double-size combat capsule, staff reach and render tiers in the 5,000 preset', () => {
  const { sim, crowd, tick } = setup(5000);
  expect(crowd.members).toHaveLength(5000);
  expect(crowd.members.every(m => m.height === 3.72 && m.radius === 0.68
    && clearSpawn(m.position.x, m.position.z, 0.34))).toBe(true);
  const body = crowd.members[0];
  body.position.copy(sim.fighter.position).z -= 3;
  body.direction.set(0, 0, 1);
  body.begin('staff', STAFF - RAISE);
  for (let i = 0; i < 15; i++) tick();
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
    const tier = view.root.children[scale === 2 ? 5 : 1] as Mesh<InstancedBufferGeometry>;
    expect(tier.geometry.instanceCount).toBe(1);
    expect(tier.geometry.getAttribute('sizeFactor').getX(0)).toBe(scale);
    if (m.guard) {
      sim.combat.damagePercent(m, 3, 'player', 'test');
      view.update([m], camera, new Vector3(0, 0, -1), 1, false);
      expect(tier.geometry.instanceCount).toBe(0);
      expect(tier.visible).toBe(false);
    }
  }
  view.resize(0);
});

it('batches the mixed horde with separate armor and no normal-sized mannequins', () => {
  const { crowd, sim, tick } = setup(1250);
  expect(crowd.members).toHaveLength(1250);
  expect(sim.combat.all).toHaveLength(1251);
  const sample = [[2, 1000], [5, 200], [10, 50]].map(([scale, count]) => {
    const group = crowd.members.filter(m => m.scale === scale);
    expect(group).toHaveLength(count);
    expect(group.every(m => m.height === (scale === 5 ? 8 : 1.86 * scale) && m.radius === 0.34 * scale
      && clearSpawn(m.position.x, m.position.z, 0.34 * (scale - 1)))).toBe(true);
    return group[0];
  });

  // A 2× enemy and a giant should separate even several grid cells apart.
  const small = sample[0], large = sample[2];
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
  expect(near.geometry.instanceCount).toBe(0);
  const legion = view.root.children.slice(16) as Mesh<InstancedBufferGeometry>[];
  expect(legion[0].geometry.instanceCount).toBe(1);
  expect(legion[0].geometry.getAttribute('sizeFactor').getX(0)).toBe(5);
  const guards = view.root.children[5] as Mesh<InstancedBufferGeometry>;
  expect(guards.geometry.instanceCount).toBe(1);
  expect(guards.geometry.getAttribute('sizeFactor').getX(0)).toBe(2);
  const armor = view.root.children[15].children as InstancedMesh[];
  expect(armor.map(mesh => mesh.count)).toEqual([1, 1, 1, 2, 2, 2, 2, 2]);
  const units = crowd.members.filter(m => m.legion);
  expect(legionNames.map(k => units.filter(m => m.displayName === k).length)).toEqual([100,50,50]);
  for (const m of units) {
    m.position.set(0, 0, -30);
    m.previous.copy(m.position);
  }
  view.update(units, camera, new Vector3(0, 0, -1), 1, true);
  expect(legion.map(mesh => mesh.geometry.instanceCount)).toEqual([0,100,0,0, 0,50,0,0, 0,50,0,0]);
  view.resize(0);
  crowd.reset(100);
  tick();
  expect(sim.combat.all).toHaveLength(101);
  expect(crowd.members.every(m => m.scale === 1)).toBe(true);
});

it('keeps the generic leap setting exclusive to regular attackers', () => {
  const { crowd, sim, tick } = setup(1250);
  sim.combatTuning.enemyLeapChance = 100;
  const sample = [2, 5, 10].map(scale => crowd.members.find(m => m.scale === scale)!);
  for (const m of sample) m.position.copy(sim.fighter.position).setY(0).z -= 3 * m.scale;
  tick();
  expect(sample[0].grounded).toBe(true);
  expect(sample.slice(1).map(m => m.phase)).toEqual(['jump', 'chase']);
  expect(sample[2].grounded).toBe(true);
});

it.each(legionNames)('keeps the silhouette and weapon joints across cheaper tiers for %s', kind => {
  let previous = Infinity, vertices = Infinity;
  for (let lod = 0; lod < 4; lod++) {
    const mesh = legionMesh(lod, kind);
    const joints = mesh.getAttribute('joint').array;
    expect(joints.includes(5)).toBe(kind !== 'Azure Reaver');
    expect(joints.includes(6)).toBe(kind !== 'Azure Reaver');
    expect(joints.includes(7)).toBe(kind === 'Flame Warden');
    expect(mesh.index!.count).toBeLessThan(previous);
    const count = mesh.getAttribute('position').count;
    expect(count).toBeLessThan(vertices);
    if (lod >= 2) expect(count).toBeLessThan(mesh.index!.count / 3);
    vertices = count;
    mesh.computeBoundingBox();
    const bounds = mesh.boundingBox!;
    expect(bounds.max.y).toBeCloseTo(1.775, 2);
    expect(bounds.max.x - bounds.min.x).toBeGreaterThan(1.23);
    previous = mesh.index!.count;
    mesh.dispose();
  }
});

it('retains the staff and the hooded variant across progressively cheaper mesh tiers', () => {
  for (const hood of [false, true]) {
    let previous = Infinity;
    for (let lod = 0; lod < 5; lod++) {
      const mesh = guardMesh(lod, hood);
      const joints = mesh.getAttribute('joint').array;
      expect(joints.includes(8)).toBe(true);
      expect(joints.includes(9)).toBe(hood);
      expect(mesh.index!.count).toBeLessThan(previous);
      expect(mesh.getAttribute('position').count).toBeLessThan(mesh.index!.count);
      previous = mesh.index!.count;
      mesh.dispose();
    }
  }
});

it.each([0.499, 0.5])('rolls once for a charged jump, then strikes exactly once on the ground (%s)', roll => {
  let rolls = 0;
  const { crowd, sim, tick } = setup(1250, undefined, () => { rolls++; return roll; });
  const guard = crowd.members.find(m => m.guard)!;
  // The roll is shared by all guards. Keep other attackers out of this reservation.
  for (const other of crowd.members) if (other !== guard) other.cooldown = 3;
  const leap = roll < 0.5;
  guard.position.copy(sim.fighter.position).setY(0).z -= leap ? 7 : 2.6;
  guard.cooldown = 0.66;
  const hits: string[] = [], phases = new Set<string>();
  sim.events.on('combat:hit', e => { if (e.source === guard.id) hits.push(e.ability); });
  let maxY = 0;
  for (let i = 0; i < 140; i++) {
    tick();
    phases.add(guard.phase);
    maxY = Math.max(maxY, guard.position.y);
    if (guard.phase === 'staff') expect(guard.grounded).toBe(true);
    if (guard.phase === 'charge' || guard.phase === 'vault') expect(hits).toHaveLength(0);
    if (hits.length && guard.phase === 'chase') break;
  }
  expect(rolls).toBe(2); // First attack plus the next reserved roll.
  expect([...phases]).toEqual(leap ? ['chase', 'charge', 'vault', 'staff'] : ['chase', 'staff']);
  expect(maxY > 1).toBe(leap);
  expect(hits).toEqual(['horde.staff']);
});

it.each(['evade', 'block', 'interrupt'])('allows the player to %s a staff strike', action => {
  const { crowd, sim, tick } = setup(1250);
  const guard = crowd.members.find(m => m.guard)!;
  guard.position.copy(sim.fighter.position).setY(0).z -= 2.6;
  guard.direction.set(0, 0, 1);
  guard.begin('staff', STAFF);
  if (action === 'evade') sim.motor.teleport(sim.fighter.position.clone().add(new Vector3(4, 0, 0)));
  if (action === 'block') sim.combat.addSightBlocker(() => 1);
  if (action === 'interrupt') guard.push(new Vector3(2, 0, 0));
  for (let i = 0; i < 35; i++) tick();
  expect(sim.fighter.percent).toBe(0);
});

it('plants both boots and swings the armored hand across the ground', () => {
  const { crowd } = setup(1250);
  const giant = crowd.members.find(m => m.giant)!;
  giant.position.set(0, 0, 0);
  giant.facingYaw = Math.PI;
  const rig = new GiantRig();
  const hand = new Vector3();
  for (let frame = 0; frame <= 30; frame++) {
    rig.pose(giant, giant.position, CROUCH + SWING * frame / 30);
    for (const side of [rig.left, rig.right]) {
      expect(new Vector3(0, -0.13, 0).applyMatrix4(side.foot).y).toBeCloseTo(0);
    }
    hand.set(0, -0.4, 0).applyMatrix4(rig.right.forearm);
    expect(hand.y).toBeGreaterThan(0);
    expect(hand.y).toBeLessThan(1);
    if (frame === 0) expect(hand.x).toBeGreaterThan(7);
    if (frame === 30) expect(hand.x).toBeLessThan(-7);
  }
});

it.each(['ground', 'jump', 'behind', 'cover', 'stun'])('resolves a crouching sweep once with the target: %s', scenario => {
  const { crowd, sim, tick } = setup(1250);
  const giant = crowd.members.find(m => m.giant)!;
  giant.position.copy(sim.fighter.position).z -= 8.9;
  const hits: string[] = [];
  sim.events.on('combat:hit', hit => { if (hit.source === giant.id) hits.push(hit.ability); });
  for (let i = 0; i < 45 && giant.phase !== 'sweep'; i++) tick();
  expect(giant.phase).toBe('sweep');
  for (let i = 0; i < 36; i++) tick();
  expect(hits).toHaveLength(0);
  expect(giant.height).toBeLessThan(10);
  if (scenario === 'jump') sim.motor.teleport(sim.fighter.position.clone().setY(4));
  if (scenario === 'behind') sim.motor.teleport(giant.position.clone().add(new Vector3(0, 0, -8.9)));
  if (scenario === 'cover') sim.combat.addSightBlocker(() => 1);
  if (scenario === 'stun') giant.push(new Vector3(1, 0, 0));
  for (let i = 0; i < SWEEP / SIM_DT; i++) tick();
  expect(hits).toEqual(scenario === 'ground' ? ['horde.sweep'] : []);
  expect(giant.phase).not.toBe('sweep');
  expect(giant.height).toBeCloseTo(18.6);
});

it('keeps the horde on the sand and out of pillar bases and tunnel walls', () => {
  const { crowd } = setup(2500);
  expect(crowd.members.every(m => clearSpawn(m.position.x, m.position.z))).toBe(true);
  const p = new Vector3(WIDTH + 2, 0, GATE + 2);
  confine(p, new Vector3(WIDTH - 1, 0, GATE + 2));
  expect(p.x).toBeLessThan(WIDTH);
  for (const { x, z } of [...columns, TOWER]) {
    expect(clearSpawn(x, z)).toBe(false);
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

it('giants reach the fighter and sweep in a full mixed crowd', () => {
  const { crowd, sim, tick } = setup(1250);
  const giants = crowd.members.filter(m => m.giant);
  let sweeps = 0, jumps = 0;
  sim.events.on('combat:hit', e => { if (e.ability === 'horde.sweep') sweeps++; });
  sim.run(12, () => {
    tick();
    if (giants.some(m => m.phase === 'jump')) jumps++;
  });
  expect(sweeps).toBeGreaterThan(0);
  expect(jumps).toBe(0);
});

it('splits each enemy design equally around the oval and restores the same posts on reset', () => {
  const { crowd } = setup(1250);
  const posts = crowd.members.map(m => m.position.clone());
  for (let zone = 0; zone < 10; zone++) {
    const group = crowd.members.filter(m => m.homeZone === zone);
    expect(group).toHaveLength(125);
    expect(group.filter(m => m.giant)).toHaveLength(5);
    expect(group.filter(m => m.guard)).toHaveLength(100);
    expect(group.filter(m => m.guard && m.index % 2)).toHaveLength(50);
    expect(legionNames.map(name => group.filter(m => m.legion === name).length)).toEqual([10, 5, 5]);
    expect(group.every(m => zoneAt(m.position) === zone)).toBe(true);
    const patrols = group.filter(m => m.patrol);
    expect(patrols).toHaveLength(75);
    expect(patrols.every(m => zoneAt(m.patrol!.end) === zone
      && clearSpawn(m.patrol!.end.x, m.patrol!.end.z, m.radius - BASE_RADIUS))).toBe(true);
  }
  crowd.reset(1250);
  expect(crowd.members.every((m, i) => m.position.equals(posts[i]))).toBe(true);
});

it('activates only the gate sector and its two neighbours, including the wraparound', () => {
  const { crowd, tick } = setup(1250);
  tick();
  const moving = crowd.members.filter(m => m.velocity.lengthSq() > 0);
  expect(moving).toHaveLength(375);
  expect(new Set(moving.map(m => m.homeZone))).toEqual(new Set([9, 0, 1]));
});

it('recalls a pursuer to its post instead of chaining through a second neighbour', () => {
  const { crowd, sim, tick } = setup(1);
  const m = crowd.members[0], post = m.position.clone();
  sim.motor.teleport(new Vector3(90, 0, 100));
  for (let i = 0; i < 120; i++) tick();
  expect(m.position.distanceTo(post)).toBeGreaterThan(10);
  sim.motor.teleport(new Vector3(100, 0, 0));
  for (let i = 0; i < 260; i++) tick();
  expect(m.position.distanceTo(post)).toBeLessThan(0.5);
  expect(m.velocity.lengthSq()).toBe(0);
  sim.motor.teleport(new Vector3(-90, 0, 100));
  tick();
  expect(m.velocity.lengthSq()).toBeGreaterThan(0);
});

it('cancels a pending hit across the outer boundary, even at melee distance', () => {
  const { crowd, sim, tick } = setup(1);
  const m = crowd.members[0];
  m.position.set(5, 0, 3.1);
  sim.motor.teleport(new Vector3(5, 0, 2.5));
  m.direction.set(0, 0, -1);
  m.begin('windup', SIM_DT);
  tick();
  expect(sim.fighter.percent).toBe(0);
  expect(m.phase).toBe('return');
});

it('hands pursuit to the next group at each boundary in a full lap', () => {
  const { crowd, sim, tick } = setup(1250);
  for (let i = 0; i <= 10; i++) {
    sim.motor.teleport(new Vector3(85 * Math.sin(i * ZONE_ANGLE), 0, 70 * Math.cos(i * ZONE_ANGLE)));
    tick();
    const pursuing = crowd.members.filter(m => m.phase !== 'return');
    expect(pursuing).toHaveLength(375);
    expect(new Set(pursuing.map(m => m.homeZone))).toEqual(new Set([(i + 9) % 10, i % 10, (i + 1) % 10]));
  }
});

it('stops a committed jump at the second border but allows physical knockback through it', () => {
  const { crowd, sim, tick } = setup(1);
  const m = crowd.members[0];
  sim.motor.teleport(new Vector3(5, 0, 4));
  m.position.set(5, 0.5, 3.06);
  m.velocity.set(0, 2, -12);
  m.grounded = false;
  m.begin('jump', 0.5);
  tick();
  expect(zoneAt(m.position)).toBe(1);
  m.push(new Vector3(0, 0, -12));
  tick();
  expect(zoneAt(m.position)).toBe(2);
  expect(m.phase).toBe('stun');
});

it('returns the entire gate group to its posts after the fighter switches ends', () => {
  const { crowd, sim, tick } = setup(1250);
  const first = crowd.members.filter(m => [9, 0, 1].includes(m.homeZone));
  for (let i = 0; i < 600; i++) tick();
  sim.motor.teleport(new Vector3(0, 0, -GATE));
  for (let i = 0; i < 1200; i++) tick();
  const stuck = first.filter(m => m.position.distanceTo(m.post) > 0.16);
  expect(stuck.map(m => m.index)).toEqual([]);
});

it('keeps defenders ahead after a long gate fight and brings them into combat on a breakout', () => {
  const { crowd, sim, tick } = setup(1250);
  for (let i = 0; i < 720; i++) tick();
  const lane = crowd.members.filter(m => m.homeZone === 0);
  const defenders = lane.filter(m => m.position.z < 140 && m.velocity.lengthSq() > 0);
  expect(defenders.length).toBeGreaterThanOrEqual(30);
  expect(defenders.some(m => m.giant)).toBe(true);
  expect(defenders.some(m => m.legion)).toBe(true);
  expect(lane.filter(m => m.position.z > GATE - 30).length).toBeGreaterThan(30);

  for (const z of [120, 64]) {
    sim.motor.teleport(new Vector3(0, 0, z));
    const nearby = defenders.filter(m => m.position.distanceTo(sim.fighter.position) < 30);
    expect(nearby.length).toBeGreaterThanOrEqual(5);
    for (let i = 0; i < 36; i++) tick();
    expect(nearby.some(m => m.phase === 'chase' && m.velocity.length() > 8)).toBe(true);
  }
});

it('keeps local defenders at different depths throughout the oval', () => {
  const { crowd } = setup(1250);
  for (let i = 0; i < 10; i++) {
    const patrols = crowd.members.filter(m => m.homeZone === i && m.patrol);
    for (const r of [0.3, 0.6, 0.85]) {
      const point = new Vector3(r * RX * Math.sin(i * ZONE_ANGLE), 0, r * RZ * Math.cos(i * ZONE_ANGLE));
      const near = patrols.filter(m => m.post.distanceTo(point) < 35);
      expect(near.length, `zone ${i} at ${r}`).toBeGreaterThanOrEqual(6);
    }
  }
});

it.each([2, 5, 10] as const)('spawns one %i× enemy on the sand ahead of the gate, and it comes to attack', scale => {
  const { crowd, sim, tick } = setup(0);
  const m = crowd.spawn(scale, sim.fighter, 0)!;
  expect(crowd.members).toEqual([m]);
  expect(crowd.alive).toBe(1);
  expect(sim.combat.get(m.id)).toBe(m);
  expect(clearSpawn(m.position.x, m.position.z, BASE_RADIUS * (scale - 1))).toBe(true);
  expect(m.position.z).toBeLessThan(sim.fighter.position.z);
  let hits = 0;
  sim.events.on('combat:hit', e => { if (e.ability.startsWith('horde.')) hits++; });
  sim.run(12, tick);
  expect(hits).toBeGreaterThan(0);
});

it('spawns apart, pursues across every sector and clears on reset', () => {
  const { crowd, sim, tick } = setup(0);
  sim.place(0, 0, 4); // the ten sectors meet here
  const near = crowd.spawn(10, sim.fighter, 0)!;
  const beside = crowd.spawn(10, sim.fighter, 0)!;
  expect(near.position.distanceTo(sim.fighter.position))
    .toBeCloseTo(sim.combatTuning.enemySpawnDistance + near.radius);
  expect(near.position.distanceTo(beside.position)).toBeGreaterThanOrEqual(9.5);
  for (let i = 0; i < 60; i++) {
    tick();
    expect([near.phase, beside.phase]).not.toContain('return');
  }
  crowd.reset(0);
  expect(crowd.alive).toBe(0);
  expect(sim.combat.all).toEqual([sim.fighter]);
});

it('caps each spawned size, reuses dead slots and keeps cycling the Legion looks', () => {
  const { crowd, sim, tick } = setup(0);
  sim.place(0, 0, 100);
  const names: string[] = [];
  for (let i = 0; i < 4; i++) {
    const m = crowd.spawn(5, sim.fighter, 0)!;
    names.push(m.displayName);
    sim.combat.damagePercent(m, 18, 'player', 'test');
    tick();
    expect(crowd.alive).toBe(0);
  }
  expect(crowd.members).toHaveLength(1);
  expect(new Set(names).size).toBe(3);
  for (let i = 0; i < SPAWN_LIMIT; i++) expect(crowd.spawn(2, sim.fighter, 0)).not.toBeNull();
  expect(crowd.spawn(2, sim.fighter, 0)).toBeNull();
  expect(crowd.spawn(10, sim.fighter, 0)).not.toBeNull();
  const view = new HordeView();
  view.resize(0, SPAWN_LIMIT);
  const camera = new PerspectiveCamera(70, 1, 0.1, 400);
  camera.position.set(0, 1, 100);
  view.update(crowd.members, camera, sim.fighter.position, 1, false);
  expect(view.root.visible).toBe(true);
  crowd.reset(0);
  view.update(crowd.members, camera, sim.fighter.position, 1, false);
  expect(view.root.visible).toBe(false);
  view.resize(0);
});

it('spawns into a running preset without disturbing its members', () => {
  const { crowd, sim, tick } = setup(1250);
  const m = crowd.spawn(5, sim.fighter, 0)!;
  expect(m.index).toBe(1250);
  expect(crowd.base).toBe(1250);
  tick();
  expect(crowd.alive).toBe(1251);
});
