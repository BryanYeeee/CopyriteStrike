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
import { GnasherView, RIGS } from './GnasherView';

beforeAll(async () => { await RAPIER.init(); });

function setup(at: [number, number, number] = [0, 0, 95]) {
  const level = testLevel([], SPAWN);
  level.solids = [];
  const sim = createSim({ level });
  installArena(sim.physics, sim.anchors);
  sim.place(...at);
  const tuning = registerCommonSections(new TuningStore(), { debugUrl: false }).gnashers;
  tuning.packSize = 16;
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
    expect(pack.alive).toBe(16);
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
  pack.spawn(sim.fighter);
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
