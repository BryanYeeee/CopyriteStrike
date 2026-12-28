import RAPIER from '@dimforge/rapier3d-compat';
import { PerspectiveCamera, Vector3, type InstancedMesh } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { SIM_DT } from '../../../core/constants';
import { createSim, testLevel } from '../../../movement/testHarness';
import { installArena, SPAWN } from '../../../world/colosseum/layout';
import { mulberry32 } from '../../../world/levelKit';
import { registerCommonSections } from '../../../config/sections';
import { TuningStore } from '../../../config/TuningStore';
import { clearSpawn } from '../arenaFloor';
import type { Gnasher } from './Gnasher';
import { GNASHER_LIMIT, GnasherPack } from './GnasherPack';
import { GnasherRig } from './GnasherRig';
import { BloodSpawnView } from './giant/BloodSpawnView';
import { GnasherView, RIGS } from './GnasherView';

beforeAll(async () => { await RAPIER.init(); });

function setup(at: [number, number, number] = [0, 0, 95]) {
  const level = testLevel([], SPAWN);
  level.solids = [];
  const sim = createSim({ level });
  installArena(sim.physics, sim.anchors);
  sim.place(...at);
  const tuning = registerCommonSections(new TuningStore(), { debugUrl: false }).gnashers;
  const pack = new GnasherPack(sim.combat, sim.events, tuning, sim.combatTuning, mulberry32(7));
  return { sim, pack, tuning, tick: () => pack.tick(SIM_DT, sim.fighter) };
}

const hit = { damage: 8, baseKnockback: 6, knockbackGrowth: 0, launchAngle: 20 };
const strike = (sim: ReturnType<typeof setup>['sim'], g: Gnasher, dir: Vector3) =>
  sim.combat.dealHit(g, hit, dir, 'player', 'test', g.position.clone().setY(1));

it('claws out of open sand all round, even from the gate tunnel', () => {
  for (const at of [[0, 0, 95], SPAWN] as [number, number, number][]) {
    const { pack, sim } = setup(at);
    pack.spawn(sim.fighter);
    expect(pack.alive).toBe(339);
    expect(pack.members.every((g) => clearSpawn(g.position.x, g.position.z))).toBe(true);
  }
});

it('runs a sprinting fighter down and closes in from every side', () => {
  const { pack, sim, tick, tuning } = setup();
  tuning.maxPile = 1;
  tuning.leapInterval = 2;
  pack.spawn(sim.fighter, 40);
  sim.run(4, tick);
  const { x, z } = sim.fighter.position;
  const sides = new Set(pack.members.map((g) => Math.floor(((Math.atan2(g.position.x - x, g.position.z - z) + Math.PI) / (2 * Math.PI)) * 8) % 8));
  expect(sides.size).toBe(8);
  expect(pack.members.every((g) => Math.hypot(g.position.x - x, g.position.z - z) < 16)).toBe(true);
});

it('piles on, bites and drags, up to its limit, until a dodge throws every one off', () => {
  const { pack, sim, tick, tuning } = setup();
  pack.spawn(sim.fighter, 16);
  let most = 0;
  sim.run(5, () => { tick(); most = Math.max(most, pack.pile); });
  expect(most).toBeGreaterThanOrEqual(4);
  expect(most).toBeLessThanOrEqual(tuning.maxPile);
  expect(sim.fighter.percent).toBeGreaterThan(5);
  while (pack.pile < 3) sim.run(SIM_DT, tick);
  expect(sim.combat.effectsFor('player').slow).toBeGreaterThan(0.2);
  const clinging = pack.members.filter((g) => g.phase === 'cling');
  sim.events.emit('movement:rollStarted', { dir: { x: 0, z: -1 } });
  tick();
  expect(pack.pile).toBe(0);
  expect(clinging.every((g) => g.flying)).toBe(true);
  sim.run(0.25, tick);
  expect(pack.pile).toBe(0);
  for (const g of clinging) {
    expect(Math.hypot(g.position.x - sim.fighter.position.x, g.position.z - sim.fighter.position.z)).toBeGreaterThan(1.8);
  }
});

it('never takes control away from the fighter', () => {
  const { pack, sim, tick } = setup();
  pack.spawn(sim.fighter, 40);
  sim.run(5, () => {
    tick();
    expect(sim.fighter.hitstun).toBe(0);
  });
});

it('sends the dead flying, then bursts them into a soul that heals', () => {
  const { pack, sim, tick } = setup();
  const seen: string[] = [];
  let kills = 0;
  sim.events.on('gnasher:burst', ({ kind }) => seen.push(kind));
  sim.events.on('gnasher:kills', ({ count }) => { kills += count; });
  pack.spawn(sim.fighter, 1);
  const g = pack.members[0];
  sim.run(1.3, tick);
  const from = g.position.clone();
  sim.fighter.percent = 20;
  strike(sim, g, new Vector3(1, 0, 0));
  tick();
  expect(kills).toBe(1);
  expect(pack.alive).toBe(0);
  expect(sim.combat.get(g.id)).toBeUndefined();
  sim.run(0.7, tick);
  expect(g.position.x - from.x).toBeGreaterThan(6);
  sim.run(3, tick);
  expect(pack.members).toHaveLength(0);
  expect(seen).toEqual(expect.arrayContaining(['emerge', 'kill', 'slam', 'pop', 'soul']));
  expect(sim.fighter.percent).toBeCloseTo(19.7);
});

it('bowls the ones behind over with a thrown body', () => {
  const { pack, sim, tick } = setup();
  pack.spawn(sim.fighter, 4);
  sim.run(1.3, tick);
  pack.members.forEach((g, i) => {
    g.position.set(20 + i * 2, 0, 60);
    g.velocity.set(0, 0, 0);
    g.begin('skid', 1);
  });
  let bowled = 0;
  sim.events.on('combat:hit', ({ ability }) => { if (ability === 'gnasher.bowl') bowled++; });
  strike(sim, pack.members[0], new Vector3(1, 0, 0));
  sim.run(0.6, tick);
  expect(bowled).toBeGreaterThan(0);
});

it('caps the pack and clears it away whole', () => {
  const { pack, sim, tick } = setup();
  pack.spawn(sim.fighter, GNASHER_LIMIT + 500);
  expect(pack.alive).toBe(GNASHER_LIMIT);
  sim.run(0.5, tick);
  pack.clear();
  expect(sim.combat.all).toEqual([sim.fighter]);
  pack.spawn(sim.fighter, 5);
  expect(pack.alive).toBe(5);
});

it('packs a full crowd in around the player without it trampling itself', () => {
  const { pack, sim, tick, tuning } = setup([0, 0, 40]);
  tuning.maxPile = 0;
  tuning.leapInterval = 2;
  pack.spawn(sim.fighter, GNASHER_LIMIT);
  sim.run(8, tick);
  expect(pack.alive).toBe(GNASHER_LIMIT);
  const { x, z } = sim.fighter.position;
  const far = pack.members.map((g) => Math.hypot(g.position.x - x, g.position.z - z)).sort((a, b) => a - b);
  expect(far[10]).toBeLessThan(tuning.ringRadius + 4);
  expect(far[GNASHER_LIMIT * 0.95]).toBeLessThan(52 * tuning.size);
  const cells = new Map<string, number>();
  for (const g of pack.members) {
    const key = `${Math.floor(g.position.x / 4)},${Math.floor(g.position.z / 4)}`;
    cells.set(key, (cells.get(key) ?? 0) + 1);
  }
  // Sixteen square metres each, and nobody standing in a heap.
  expect(Math.max(...cells.values())).toBeLessThan(24);
}, 20000);

it('lets one blow knock on through only so many bodies', () => {
  const { pack, sim, tick, tuning } = setup();
  tuning.leapInterval = 2;
  tuning.health = 1; // every bowled body dies, and flies at its fastest
  pack.spawn(sim.fighter, 400);
  sim.run(5, tick);
  const g = pack.members.find((m) => m.phase === 'hunt')!;
  strike(sim, g, new Vector3(1, 0, 0));
  sim.run(4, tick);
  expect(pack.alive).toBeLessThan(400);
  expect(pack.alive).toBeGreaterThan(300);
});

it('keeps every planted foot exactly where it landed, within reach of its limb', () => {
  const { pack, sim, tick, tuning } = setup();
  tuning.leapInterval = 2;
  pack.spawn(sim.fighter, 12);
  const rigs = pack.members.map(() => new GnasherRig());
  const last = pack.members.map(() => [null, null, null, null] as ({ x: number; z: number } | null)[]);
  let slid = 0, planted = 0, stretched = 0, landings = 0, fastest = 0;
  let now = 0;
  sim.hold('move.forward');
  sim.run(6, () => {
    tick();
    now += SIM_DT;
    pack.members.forEach((g, i) => {
      const rig = rigs[i];
      rig.pose(g, g.position, g.facingYaw, g.spin, now, SIM_DT, false);
      if (g.phase !== 'hunt' && g.phase !== 'crouch' && g.phase !== 'skid') {
        last[i].fill(null);
        return;
      }
      fastest = Math.max(fastest, Math.hypot(g.velocity.x, g.velocity.z));
      rig.gait.feet.forEach((foot, k) => {
        const was = last[i][k];
        if (!foot.planted) { last[i][k] = null; return; }
        if (was) {
          planted++;
          slid = Math.max(slid, Math.hypot(foot.x - was.x, foot.z - was.z));
        } else landings++;
        last[i][k] = { x: foot.x, z: foot.z };
      });
      if (rig.overreach > 0.12) stretched++;
    });
  });
  expect(fastest).toBeGreaterThan(17);
  expect(landings).toBeGreaterThan(300);
  expect(planted).toBeGreaterThan(1000);
  expect(slid).toBe(0);
  expect(stretched / (6 * 60 * 12)).toBeLessThan(0.05);
});

it('fully poses only the nearest of a crowd, and hands them over in step', () => {
  const { pack, sim, tick } = setup([0, 0, 40]);
  pack.spawn(sim.fighter, 1500);
  const camera = new PerspectiveCamera(72, 1.6, 0.1, 400);
  const view = new GnasherView();
  sim.run(3, () => {
    tick();
    const { x, z } = sim.fighter.position;
    camera.position.set(x, 3, z + 6);
    camera.lookAt(x, 1, z - 10);
    view.update(pack.members, pack.souls, camera, 1, SIM_DT, false);
    expect((view.root.children[0] as InstancedMesh).count).toBeLessThanOrEqual(RIGS);
  });
  expect((view.root.children[0] as InstancedMesh).count).toBeGreaterThan(RIGS / 2);
  expect(view.crowd.mesh.count).toBeGreaterThan(100);
});

it('draws the pack in one batch per body part, and nothing once it is gone', () => {
  const { pack, sim, tick } = setup();
  pack.spawn(sim.fighter, 30);
  const camera = new PerspectiveCamera(72, 1.6, 0.1, 400);
  camera.position.set(0, 14, 125);
  camera.lookAt(0, 0, 95);
  const view = new GnasherView();
  sim.run(3, () => {
    tick();
    view.update(pack.members, pack.souls, camera, 1, SIM_DT, false);
  });
  const meshes = view.root.children as InstancedMesh[];
  expect(meshes).toHaveLength(14);
  expect(meshes[0].count + view.crowd.mesh.count).toBeGreaterThan(20);
  for (const mesh of meshes) {
    const { array } = mesh.instanceMatrix;
    for (let i = 0; i < mesh.count * 16; i++) if (!Number.isFinite(array[i])) throw new Error('Bad pose');
  }
  pack.clear();
  view.update(pack.members, pack.souls, camera, 1, SIM_DT, false);
  expect(meshes.every((m) => !m.visible)).toBe(true);
});

it('keeps one spot per burst indefinitely and consumes exactly 113 for a targetable Breaker', () => {
  const { sim, pack, tick } = setup([...SPAWN]);
  const kill = (count: number) => {
    pack.spawn(sim.fighter, count);
    for (const g of pack.members) sim.combat.damagePercent(g, 10, 'player', 'test');
  };
  kill(112);
  sim.run(10, tick);
  const blood = pack.blood;
  expect(blood.spots).toHaveLength(112);
  expect(blood.spots.every(p => p.y === 0)).toBe(true);
  expect(blood.forming).toBeNull();
  kill(1);
  sim.run(1.2, tick);
  const first = blood.forming!;
  expect(first.displayName).toBe('Breaker');
  expect(clearSpawn(first.position.x, first.position.z)).toBe(true);
  expect(sim.combat.get(first.id)).toBeUndefined();
  kill(116);
  sim.run(1.5, tick);
  expect(blood.spots).toHaveLength(229);
  expect(blood.forming).toBe(first);
  sim.run(3, tick);
  expect(blood.breakers).toEqual([first]);
  expect(sim.combat.get(first.id)).toBe(first);
  expect(blood.spots).toHaveLength(116);
  expect(blood.forming!.position.distanceTo(first.position)).toBeGreaterThan(20);
  sim.run(5, tick);
  expect(blood.spots).toHaveLength(3);
  expect(blood.breakers).toHaveLength(2);
  expect(sim.fighter.percent).toBe(30); // The first Breaker slams the gate.
  sim.combat.damagePercent(first, 150, 'player', 'test');
  tick();
  expect(sim.combat.get(first.id)).toBeUndefined();
  expect(blood.spots).toHaveLength(3);
  expect(blood.breakers).toHaveLength(1);
  pack.clear();
  expect(sim.combat.all).toEqual([sim.fighter]);
  expect(blood.breakers).toHaveLength(0);
  expect(blood.spots).toHaveLength(0);
});

it('turns one default summon into three Breakers with no leftover blood', () => {
  const { sim, pack, tick } = setup();
  pack.spawn(sim.fighter);
  for (const g of pack.members) sim.combat.damagePercent(g, 10, 'player', 'test');
  sim.run(2, tick);
  sim.motor.teleport(new Vector3(0, 20, 95));
  for (let i = 0; i < 12 / SIM_DT; i++) pack.blood.tick(SIM_DT, sim.fighter, 0);
  expect(pack.blood.breakers).toHaveLength(3);
  expect(pack.blood.spots).toHaveLength(0);
});

it('cancels a gathering orb on reset, including a whole wave killed in one tick', () => {
  const { sim, pack, tick } = setup();
  pack.spawn(sim.fighter);
  for (const g of pack.members) sim.combat.damagePercent(g, 10, 'player', 'test');
  sim.run(2, tick);
  expect(pack.blood.spots).toHaveLength(339);
  expect(pack.blood.forming).not.toBeNull();
  pack.clear();
  sim.run(6, tick);
  expect(pack.blood.spots).toHaveLength(0);
  expect(pack.blood.forming).toBeNull();
  expect(pack.blood.breakers).toHaveLength(0);
});

it('renders one orb for a large queue, then culls the landed Breaker behind the camera', () => {
  const { sim, pack } = setup();
  const blood = pack.blood;
  const camera = new PerspectiveCamera(72, 1.6, 0.1, 400);
  camera.position.set(0, 3, 95);
  const view = new BloodSpawnView();
  const draw = () => {
    camera.updateMatrixWorld();
    view.update(blood, camera, false, true);
    return view.root.children.filter(m => m.visible) as InstancedMesh[];
  };
  for (let i = 0; i < 600; i++) blood.drop(new Vector3(i % 30, 0, 90 - Math.floor(i / 30)));
  expect(draw().map(m => m.count)).toEqual([600]);
  const run = (seconds: number) => sim.run(seconds, () => blood.tick(SIM_DT, sim.fighter, 0));
  run(2.95);
  expect(draw()).toHaveLength(2);
  expect(draw().filter(m => m.isInstancedMesh).map(m => m.count)).toEqual([487]);
  run(1.25);
  expect(blood.breakers).toHaveLength(1);
  expect(draw().map(m => m.count).sort((a, b) => a - b)).toEqual([1, 1, 487]);
  camera.rotation.y = Math.PI;
  expect(draw().map(m => m.count)).toEqual([487]);
  pack.clear();
  draw();
  expect(view.root.visible).toBe(false);
});

function breakerArena() {
  const { pack, sim, tuning } = setup();
  const blood = pack.blood;
  const run = (seconds: number, press = false) => {
    for (let i = 0; i < Math.round(seconds / SIM_DT); i++) blood.tick(SIM_DT, sim.fighter, 0, press && i === 0);
  };
  for (let i = 0; i < 113; i++) blood.drop(sim.fighter.position);
  run(4.2);
  return { blood, sim, tuning, run, b: blood.breakers[0] };
}

it('uses live Gnasher speed and frees the player after eight distinct presses', () => {
  const { blood, sim, tuning, run, b } = breakerArena();
  tuning.speed = 14;
  run(0.7);
  expect(b.velocity.length()).toBeCloseTo(14);
  run(1.7);
  expect(blood.grab?.owner).toBe(b);
  for (let i = 0; i < 8; i++) run(0.2, true);
  expect(blood.grab?.result).toBe('escaped');
  run(0.5);
  expect(blood.grab).toBeNull();
  expect(sim.fighter.percent).toBe(0);
  expect(sim.fighter.velocity.y).toBeGreaterThan(0);
  expect(b.percent).toBe(15);
  expect(b.phase).toBe('stun');
  run(2);
  expect(b.phase).toBe('stun');
  expect(b.position.z).toBeLessThan(84);
  run(0.7);
  expect(b.phase).toBe('hunt');
  expect(b.percent).toBe(15);
});

it('adds 100 percentage points once if the player fails to escape', () => {
  const { blood, sim, run } = breakerArena();
  sim.fighter.percent = 11;
  run(2);
  expect(blood.grab).not.toBeNull();
  run(0.5, true);
  expect(blood.grab?.taps).toBe(1);
  run(3.5);
  expect(blood.grab).toBeNull();
  expect(sim.fighter.percent).toBe(111);
  expect(blood.breakers[0].percent).toBe(0);
});

it.each([true, false])('locks the slam position during charge and hits only on landing (evade=%s)', evade => {
  const { sim, run, b } = breakerArena();
  b.position.set(0,0,52);
  run(0.6);
  expect(b.phase).toBe('charge');
  expect(b.target.z).toBeCloseTo(95);
  if (evade) sim.motor.teleport(new Vector3(16,0,95));
  run(1.35);
  expect(b.phase).toBe('leap');
  expect(b.position.y).toBeGreaterThan(8);
  expect(sim.fighter.percent).toBe(0);
  run(0.85);
  expect(b.phase).toBe('impact');
  expect(b.position.y).toBe(0);
  expect(sim.fighter.percent).toBe(evade ? 0 : 30);
});

it('caps the field at three, saves surplus blood and replaces a defeated Breaker', () => {
  const { blood, sim, run, b } = breakerArena();
  sim.motor.teleport(new Vector3(0,20,95));
  for (let i = 0; i < 340; i++) blood.drop(sim.fighter.position);
  run(16);
  expect(blood.breakers).toHaveLength(3);
  expect(blood.forming).toBeNull();
  expect(blood.spots).toHaveLength(114);
  sim.combat.damagePercent(b, 120, 'player', 'test');
  run(0.2);
  expect(blood.breakers).toHaveLength(2);
  expect(blood.forming).not.toBeNull();
  run(4.2);
  expect(blood.breakers).toHaveLength(3);
  expect(blood.spots).toHaveLength(2); // One surplus spot plus the dead Breaker.
});

it('lets the fighter evade the reach, and reset cancels a later capture without damage', () => {
  const { blood, sim, run, b } = breakerArena();
  run(1.5);
  expect(b.phase).toBe('reach');
  sim.motor.teleport(new Vector3(0, 0, 102));
  run(0.5);
  expect(b.phase).toBe('recover');
  expect(blood.grab).toBeNull();
  run(2.5);
  expect(blood.grab?.owner).toBe(b);
  blood.clear();
  run(4);
  expect(blood.grab).toBeNull();
  expect(sim.fighter.percent).toBe(0);
});


it('interrupts a slam, holds the impact, then bounces, skids and resumes the hunt', () => {
  const { b, sim, run } = breakerArena();
  b.position.z = 52;
  run(0.7);
  expect(b.phase).toBe('charge');
  const bursts: string[] = [];
  sim.events.on('gnasher:burst', e => bursts.push(e.kind));
  sim.combat.dealHit(b, { ...hit, fixedLaunch: 20 }, new Vector3(0, 0, -1), 'player', 'test', b.position);
  expect(b.phase).toBe('stun');
  expect(b.hitstop).toBeGreaterThan(0);
  run(SIM_DT);
  expect(b.position.z).toBe(52);
  run(0.25);
  expect(b.position.z).toBeLessThan(51);
  expect(b.position.y).toBeGreaterThan(0);
  run(0.45);
  expect(bursts).toContain('slam');
  run(1.2);
  expect(b.grounded).toBe(true);
  expect(b.position.y).toBe(0);
  expect(b.phase).toBe('charge');
  expect(sim.fighter.percent).toBe(0);
});

it('pushes a Breaker into the wall and rebounds without dealing damage', () => {
  const { b, run } = breakerArena();
  b.position.set(218, 0, 0);
  b.push(new Vector3(25, 0, 0));
  run(0.18);
  expect(b.velocity.x).toBeLessThan(0);
  expect(b.percent).toBe(0);
});

it('can finish a Breaker by escaping, bursts once and leaves one pool after death', () => {
  const { b, sim, run, blood } = breakerArena();
  const seen: string[] = [];
  sim.events.on('gnasher:burst', e => seen.push(e.kind));
  b.percent = 105;
  run(2);
  for (let i = 0; i < 8; i++) run(0.15, true);
  run(0.45);
  expect(blood.grab).toBeNull();
  expect(sim.combat.get(b.id)).toBeUndefined();
  expect(blood.breakers).toHaveLength(0);
  expect(seen).toContain('kill');
  expect(blood.spots).toHaveLength(0);
  run(2);
  expect(seen.filter(kind => kind === 'pop')).toHaveLength(1);
  expect(blood.spots).toHaveLength(1);
  expect(blood.spots[0].y).toBe(0);
  expect(sim.fighter.percent).toBe(0);
});

it('counts only completed Breaker deaths, including three in a single wave', () => {
  const { blood, sim, run } = breakerArena();
  sim.motor.teleport(new Vector3(0, 20, 95));
  for (let i = 0; i < 226; i++) blood.drop(sim.fighter.position);
  run(9);
  expect(blood.breakers).toHaveLength(3);
  expect(blood.breakerKills).toBe(0);
  for (const b of blood.breakers) sim.combat.damagePercent(b, 125, 'player', 'test');
  run(2);
  expect(blood.breakerKills).toBe(3);
  run(2);
  expect(blood.breakerKills).toBe(3);
  blood.clear();
  expect(blood.breakerKills).toBe(0);
});
