import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { registerCommonSections } from '../../../config/sections';
import { TuningStore } from '../../../config/TuningStore';
import { SIM_DT } from '../../../core/constants';
import type { GameEvents } from '../../../core/events';
import { createSim, testLevel } from '../../../movement/testHarness';
import { columns, installArena, SPAWN } from '../../../world/colosseum/layout';
import { mulberry32 } from '../../../world/levelKit';
import type { Combatant } from '../../types';
import { BLADE, LENGTH, RINGS } from './anatomy';
import { Basilisk, DYING } from './Basilisk';

beforeAll(async () => { await RAPIER.init(); });

const at = new Vector3();

function setup(seed: number, x = 20, z = 60) {
  const level = testLevel([], SPAWN);
  level.solids = [];
  const sim = createSim({ level });
  installArena(sim.physics, sim.anchors);
  sim.place(x, 0, z);
  const tuning = registerCommonSections(new TuningStore(), { debugUrl: false }).basilisk;
  const beast = new Basilisk(sim.combat, sim.events, sim.physics, tuning, mulberry32(seed));
  const told: Partial<Record<GameEvents['basilisk:moment']['kind'], number>> = {};
  sim.events.on('basilisk:moment', ({ kind }) => { told[kind] = (told[kind] ?? 0) + 1; });
  const hits: string[] = [];
  sim.events.on('combat:hit', ({ ability }) => { hits.push(ability); });
  const tick = () => beast.tick(SIM_DT, sim.fighter, false, (d) => { sim.fighter.motor.character.move(d, false, false); });
  beast.spawn(sim.fighter);
  return { sim, beast, tuning, told, hits, tick };
}

const strike = (sim: ReturnType<typeof setup>['sim'], target: Combatant, damage: number) =>
  sim.combat.dealHit(
    target, { damage, baseKnockback: 20, knockbackGrowth: 0, launchAngle: 30 }, new Vector3(0, 0, -1), 'player', 'test',
    target.position.clone(),
  );

it('winds between the columns at full length, never through one, and never presses anyone into the sand', () => {
  const { sim, beast, tuning, tick } = setup(3);
  tuning.rushEvery = 40;
  sim.run(28, tick);
  const visited = new Set<string>();
  let deepest = 0, highest = 0, lowest = 0;
  let frame = 0;
  sim.run(30, () => {
    tick();
    lowest = Math.min(lowest, sim.fighter.position.y);
    if (frame++ % 20) return;
    beast.spine.at(0, at);
    visited.add(`${Math.round(at.x / 50)},${Math.round(at.z / 50)}`);
    let length = 0;
    const last = beast.spine.at(0, new Vector3());
    // The last stretch is the thin tail, which whips from side to side.
    for (let back = 3; back <= LENGTH; back += 3) {
      beast.spine.at(back, at);
      length += at.distanceTo(last);
      last.copy(at);
      highest = Math.max(highest, at.y);
      if (back > LENGTH - 60) continue;
      for (const c of columns) deepest = Math.max(deepest, c.r + beast.spine.radius(back) - Math.hypot(at.x - c.x, at.z - c.z));
    }
    expect(length).toBeGreaterThan(LENGTH * 0.92);
  });
  expect(deepest).toBe(0);
  expect(highest).toBeLessThan(50);
  expect(lowest).toBeGreaterThan(-0.2);
  expect(visited.size).toBeGreaterThan(6);
}, 20000); // a minute of simulation

it('warns, then charges with its fangs open and bites', () => {
  const { sim, beast, told, hits, tick } = setup(1);
  let gape = 0, fastest = 0;
  sim.run(50, () => {
    tick();
    if (beast.phase === 'rush') gape = Math.max(gape, beast.gape);
    fastest = Math.max(fastest, Math.abs(sim.fighter.velocity.y) + Math.hypot(sim.fighter.velocity.x, sim.fighter.velocity.z));
  });
  expect(told.warn).toBeGreaterThan(1);
  expect(told.rush).toBeGreaterThan(1);
  expect(gape).toBeGreaterThan(0.95);
  expect(hits).toContain('basilisk.bite');
  expect(fastest).toBeGreaterThan(20);
});

it('cuts whoever the tail blade sweeps across, once a swing', () => {
  const { sim, beast, hits, tick } = setup(2);
  sim.run(30, tick);
  const root = new Vector3(), way = new Vector3();
  hits.length = 0;
  sim.run(1, () => {
    beast.blade.pose(root, way);
    if (!hits.includes('basilisk.tail')) sim.place(root.x + way.x * BLADE * 0.6, 0, root.z + way.z * BLADE * 0.6);
    tick();
  });
  expect(hits.filter((h) => h === 'basilisk.tail')).toHaveLength(1);
});

it('shrugs off hits to its head until every ring is broken', () => {
  const { sim, beast, tuning, told, tick } = setup(4);
  sim.run(6, tick);
  strike(sim, beast.head, 50);
  sim.combat.damagePercent(beast.head, 50, 'player', 'test');
  expect(beast.head.percent).toBe(0);
  expect(told.block).toBe(1);

  beast.rings.forEach((ring, i) => {
    expect(beast.head.shielded).toBe(true);
    strike(sim, ring, tuning.ringHealth * 0.6);
    sim.run(SIM_DT, tick);
    expect(ring.defeated).toBe(false);
    strike(sim, ring, tuning.ringHealth * 0.6);
    sim.run(SIM_DT, tick);
    expect(told.ring).toBe(i + 1);
    expect(sim.combat.get(ring.id)).toBeUndefined();
  });
  expect(told.aura).toBe(1);
  expect(beast.phase).toBe('stunned');
  strike(sim, beast.head, 50);
  expect(beast.head.percent).toBeGreaterThan(40);
});

it('cannot be grabbed or knocked about', () => {
  const { sim, beast, tick } = setup(4);
  sim.run(4, tick);
  const [ring] = beast.rings;
  ring!.reel = { point: new Vector3() } as never;
  expect(ring!.reel).toBeNull();
  strike(sim, ring!, 10);
  expect(ring!.velocity.length()).toBe(0);
});

it('bursts from the tail up when its head gives out, and can be summoned again', () => {
  const { sim, beast, told, tick } = setup(5);
  sim.run(5, tick);
  for (const part of [...beast.rings, beast.head]) {
    strike(sim, part, 2000);
    sim.run(SIM_DT, tick);
  }
  expect(beast.phase).toBe('dead');
  expect(beast.status()!.head).toBe(0);
  sim.run(DYING + 0.1, tick);
  expect(beast.alive).toBe(false);
  expect(told.gone).toBe(1);
  expect(sim.combat.all.some(({ id }) => id.startsWith('basilisk'))).toBe(false);
  beast.spawn(sim.fighter);
  expect(beast.ringsLeft).toBe(RINGS.length);
  expect(beast.head.shielded).toBe(true);
  beast.clear();
  expect(sim.combat.all.some(({ id }) => id.startsWith('basilisk'))).toBe(false);
});

it('is solid: it pushes out whoever is inside it, and can be stood on', () => {
  const { sim, beast, tuning, tick } = setup(6);
  tuning.rushEvery = 40;
  sim.run(14, tick);
  beast.spine.at(120, at);
  sim.place(at.x + 1, Math.max(0, at.y), at.z);
  sim.run(1.5, tick);
  const { position: p, height, radius } = sim.fighter;
  let gap = Infinity;
  for (let back = 9; back < LENGTH; back += 1) {
    beast.spine.at(back, at);
    at.y -= Math.max(p.y + radius, Math.min(p.y + height - radius, at.y));
    gap = Math.min(gap, Math.hypot(at.x - p.x, at.y, at.z - p.z) - beast.spine.radius(back));
  }
  expect(gap).toBeGreaterThan(-0.6);
});
