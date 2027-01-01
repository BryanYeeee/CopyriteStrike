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
import { BELTS, LENGTH, STALK } from './anatomy';
import { DYING, RattlesnakeJake } from './RattlesnakeJake';
import { Shells } from './Shells';

beforeAll(async () => { await RAPIER.init(); });

const at = new Vector3(), path = new Vector3();

/** `calm`: he neither rushes nor shoots. */
function setup(seed: number, calm = false) {
  const level = testLevel([], SPAWN);
  level.solids = [];
  const sim = createSim({ level });
  installArena(sim.physics, sim.anchors);
  sim.place(20, 0, 60);
  const tuning = registerCommonSections(new TuningStore(), { debugUrl: false }).jake;
  const jake = new RattlesnakeJake(sim.combat, sim.events, sim.physics, tuning, mulberry32(seed));
  const told: Partial<Record<GameEvents['jake:moment']['kind'], number>> = {};
  sim.events.on('jake:moment', ({ kind }) => { told[kind] = (told[kind] ?? 0) + 1; });
  const hits: string[] = [];
  sim.events.on('combat:hit', ({ ability }) => { hits.push(ability); });
  const tick = () => jake.tick(SIM_DT, sim.fighter, false, (d) => sim.motor.carry(d));
  if (calm) tuning.rushEvery = tuning.fireEvery = 999;
  jake.spawn(sim.fighter);
  return { sim, jake, tuning, told, hits, tick };
}

const strike = (sim: ReturnType<typeof setup>['sim'], target: Combatant, damage: number) =>
  sim.combat.dealHit(
    target, { damage, baseKnockback: 20, knockbackGrowth: 0, launchAngle: 30 }, new Vector3(0, 0, -1), 'player', 'test',
    target.position.clone(),
  );

/** Puts the player somewhere else in the arena, back from wherever they were knocked. */
const wander = (sim: ReturnType<typeof setup>['sim'], i: number) =>
  sim.place(Math.sin(i * 2.4) * 80, 0, Math.cos(i * 2.4) * 75);

it('slithers between the columns flat on the sand, never stopping, never through one or over anyone', () => {
  const { sim, jake, tuning, tick } = setup(3, true);
  sim.run(28, tick);
  const visited = new Set<string>();
  let deepest = 0, lowest = 0, slowest = Infinity, raised = 0, points = 0, frame = 0;
  sim.run(30, () => {
    tick();
    lowest = Math.min(lowest, sim.fighter.position.y);
    slowest = Math.min(slowest, jake.speed);
    if (frame++ % 20) return;
    jake.spine.at(0, at);
    visited.add(`${Math.round(at.x / 50)},${Math.round(at.z / 50)}`);
    let length = 0;
    const last = jake.spine.at(0, new Vector3());
    for (let back = 3; back <= LENGTH; back += 3) {
      jake.spine.at(back, at);
      length += at.distanceTo(last);
      last.copy(at);
      if (back > LENGTH - STALK - 10) continue;
      points++;
      if (jake.spine.trail.at(back, path).y > 1) raised++;
      for (const c of columns) deepest = Math.max(deepest, c.r + jake.spine.radius(back) - Math.hypot(at.x - c.x, at.z - c.z));
    }
    expect(length).toBeGreaterThan(LENGTH * 0.88);
  });
  expect(deepest).toBeLessThan(0.5);
  expect(slowest).toBeGreaterThan(tuning.speed * 0.9);
  expect(raised / points).toBeLessThan(0.2);
  expect(lowest).toBeGreaterThan(-0.2);
  expect(visited.size).toBeGreaterThan(6);
}, 20000); // a minute of simulation

it('warns, then charges with its fangs open and bites', () => {
  const { sim, jake, told, hits, tick } = setup(7);
  let gape = 0, fastest = 0, frame = 0;
  sim.run(50, () => {
    tick();
    if (++frame % 240 === 0) wander(sim, frame / 240);
    if (jake.phase === 'rush') gape = Math.max(gape, jake.gape);
    fastest = Math.max(fastest, Math.abs(sim.fighter.velocity.y) + Math.hypot(sim.fighter.velocity.x, sim.fighter.velocity.z));
  });
  expect(told.warn).toBeGreaterThan(1);
  expect(told.rush).toBeGreaterThan(1);
  expect(gape).toBeGreaterThan(0.95);
  expect(hits).toContain('jake.bite');
  expect(fastest).toBeGreaterThan(20);
}, 20000);

it('shrugs off hits to its head until every belt is broken', () => {
  const { sim, jake, tuning, told, tick } = setup(4);
  sim.run(6, tick);
  strike(sim, jake.head, 50);
  sim.combat.damagePercent(jake.head, 50, 'player', 'test');
  expect(jake.head.percent).toBe(0);
  expect(told.block).toBe(1);

  jake.belts.forEach((belt, i) => {
    expect(jake.head.shielded).toBe(true);
    strike(sim, belt, tuning.beltHealth * 0.6);
    sim.run(SIM_DT, tick);
    expect(belt.defeated).toBe(false);
    strike(sim, belt, tuning.beltHealth * 0.6);
    sim.run(SIM_DT, tick);
    expect(told.belt).toBe(i + 1);
    expect(sim.combat.get(belt.id)).toBeUndefined();
  });
  expect(told.aura).toBe(1);
  expect(jake.phase).toBe('stunned');
  strike(sim, jake.head, 50);
  expect(jake.head.percent).toBeGreaterThan(40);
});

it('cannot be grabbed or knocked about', () => {
  const { sim, jake, tick } = setup(4);
  sim.run(4, tick);
  const [belt] = jake.belts;
  belt!.reel = { point: new Vector3() } as never;
  expect(belt!.reel).toBeNull();
  strike(sim, belt!, 10);
  expect(belt!.velocity.length()).toBe(0);
});

it('bursts from the tail up when its head gives out, and can be summoned again', () => {
  const { sim, jake, told, tick } = setup(5);
  sim.run(5, tick);
  for (const part of [...jake.belts, jake.head]) {
    strike(sim, part, 2000);
    sim.run(SIM_DT, tick);
  }
  expect(jake.phase).toBe('dead');
  expect(jake.status()!.head).toBe(0);
  sim.run(DYING + 0.1, tick);
  expect(jake.alive).toBe(false);
  expect(told.gone).toBe(1);
  expect(sim.combat.all.some(({ id }) => id.startsWith('jake'))).toBe(false);
  jake.spawn(sim.fighter);
  expect(jake.beltsLeft).toBe(BELTS.length);
  expect(jake.head.shielded).toBe(true);
  jake.clear();
  expect(sim.combat.all.some(({ id }) => id.startsWith('jake'))).toBe(false);
});

const breakBelts = ({ sim, jake, tick }: ReturnType<typeof setup>) => {
  for (const belt of jake.belts) belt.percent = belt.health;
  sim.run(SIM_DT, tick);
};

it('shells the player from his tail after a warning, and the blast is felt', () => {
  const { told, hits, sim, jake, tick } = setup(2);
  let warned = 0;
  sim.events.on('jake:moment', ({ kind }) => { if (kind === 'fire') expect(told.aim).toBe(++warned); });
  sim.run(30, tick);
  expect(told.fire).toBeGreaterThan(4);
  expect(told.fire).toBeLessThan(16);
  expect(told.blast).toBeGreaterThan(1);
  expect(hits).toContain('jake.shell');
  expect(jake.gun.muzzle(at).y).toBeGreaterThan(15);
}, 20000);

it('loses his temper once the belts are gone: faster, with more shots and more charges', () => {
  const pairs = [5, 8].map((seed) => [setup(seed), setup(seed)] as const);
  const sum = (who: 0 | 1, kind: 'fire' | 'rush') => pairs.reduce((n, pair) => n + (pair[who].told[kind] ?? 0), 0);
  for (const [calm, angry] of pairs) {
    let top = 0, frame = 0;
    for (const s of [calm, angry]) {
      s.tuning.beltHealth = 1e6;
      s.sim.run(8, s.tick);
    }
    for (const belt of angry.jake.belts) belt.percent = 1e7;
    for (const s of [calm, angry]) {
      frame = 0;
      s.sim.run(45, () => {
        s.tick();
        if (++frame % 240 === 0) wander(s.sim, frame / 240);
        if (s === angry && s.jake.phase === 'slither') top = Math.max(top, s.jake.speed);
      });
    }
    expect(angry.told.rage).toBe(1);
    expect(top).toBeGreaterThan(calm.tuning.speed * 1.3);
  }
  expect(sum(1, 'fire')).toBeGreaterThan(sum(0, 'fire'));
  expect(sum(1, 'rush')).toBeGreaterThan(sum(0, 'rush'));
}, 20000);

it('lets the tail gun be broken, but only once the belts are, and then it never fires again', () => {
  const s = setup(4), { sim, jake, told, tick } = s;
  sim.run(8, tick);
  strike(sim, jake.tail, 500);
  expect(jake.tail.percent).toBe(0);
  expect(told.clang).toBe(1);
  breakBelts(s);
  strike(sim, jake.tail, 500);
  sim.run(SIM_DT, tick);
  expect(told.gun).toBe(1);
  expect(jake.status()!.gun).toBe(0);
  expect(jake.head.percent).toBe(0);
  const fired = told.fire ?? 0;
  sim.run(12, tick);
  expect(told.fire ?? 0).toBe(fired);
}, 20000);

it('changes in full view once he comes round: a surge runs down to the gun and remakes it, then he charges', () => {
  const s = setup(4), { sim, jake, told, tick, tuning } = s;
  sim.run(20, tick);
  breakBelts(s);
  expect(jake.phase).toBe('stunned');
  expect(jake.status()!.changing).toBe(true);
  sim.run(tuning.staggerTime + 0.1, tick);
  expect(jake.phase).toBe('enrage');
  expect(told.wake).toBe(1);
  expect(jake.armed).toBe(false);
  const fired = told.fire ?? 0;
  sim.run(tuning.rageTime * 0.5, tick);
  expect(jake.speed).toBe(0);
  sim.run(tuning.rageTime * 0.5, tick);
  expect(told.surge).toBeGreaterThan(30);
  expect(told.armed).toBe(1);
  expect(told.rage).toBe(1);
  expect(told.fire ?? 0).toBe(fired);
  expect(jake.status()).toMatchObject({ changing: false, enraged: true });
}, 20000);

it('shoots a little faster in his rage than before it', () => {
  const { tuning, jake, sim, told, tick, ...rest } = setup(5);
  tuning.rushEvery = 999;
  sim.run(20, tick);
  const count = (seconds: number) => {
    const from = told.fire ?? 0;
    sim.run(seconds, tick);
    return (told.fire ?? 0) - from;
  };
  const calm = count(30);
  breakBelts({ tuning, jake, sim, told, tick, ...rest });
  sim.run(tuning.staggerTime + tuning.rageTime + 1, tick);
  expect(calm).toBeGreaterThanOrEqual(10);
  expect(Math.abs(count(30) / calm - 1.25)).toBeLessThan(0.15);
}, 20000);

/** One rocket from high up, at someone `far` off moving at `before`, then at `after` once it stops steering. */
function rocket(far: number, before: number, after: number): number {
  const tuning = registerCommonSections(new TuningStore(), { debugUrl: false }).jake;
  const { physics, combat } = createSim({ level: { ...testLevel([], SPAWN), solids: [] } });
  const victim = { position: new Vector3(0, 0, -far), velocity: new Vector3(before, 0, 0), radius: 0.4, height: 2 } as unknown as Combatant;
  let hurt = 0, loose = Infinity, burst = false;
  combat.dealHit = (_, { damage }) => { hurt = damage; return undefined as never; };
  const shells = new Shells(physics, combat, tuning, 'gun', () => { burst = true; }, () => { loose = 0; });
  shells.fire(new Vector3(0, 55, 0), new Vector3(0, 0.6, -1).normalize(), true);
  for (let i = 0; i < 600 && !burst; i++) {
    loose += SIM_DT;
    if (loose > 0.25 && loose < 10) victim.velocity.x = after;
    victim.position.addScaledVector(victim.velocity, SIM_DT);
    shells.tick(SIM_DT, victim);
  }
  expect(burst).toBe(true);
  return hurt;
}

it('homes in on anyone who stands still, but not on one who moves off or turns when it stops steering', () => {
  for (const far of [0, 30, 60, 100, 160]) {
    expect(rocket(far, 0, 0), `still at ${far}`).toBeGreaterThan(15);
    expect(rocket(far, 0, 13), `moving off at ${far}`).toBe(0);
    expect(rocket(far, 13, -13), `turning at ${far}`).toBe(0);
  }
});

it('can be ridden: standing still on his back, you stay there', () => {
  for (const [seed, back] of [[1, 90], [2, 160], [3, 240]] as const) {
    const { sim, jake, tick } = setup(seed, true);
    sim.run(16, tick);
    jake.spine.at(back, at);
    sim.place(at.x, at.y + jake.spine.radius(back) + 0.5, at.z);
    const from = sim.fighter.position.clone();
    let aboard = 0, travelled = 0;
    sim.run(8, () => {
      tick();
      if (jake.ridden) aboard++;
      travelled = Math.max(travelled, sim.fighter.position.distanceTo(from));
    });
    expect(aboard).toBeGreaterThan(450);
    expect(travelled).toBeGreaterThan(40);
  }
}, 20000);

it('pushes out whoever ends up inside him', () => {
  const { sim, jake, tick } = setup(6, true);
  sim.run(14, tick);
  jake.spine.at(120, at);
  sim.place(at.x + 1, Math.max(0, at.y), at.z);
  sim.run(1.5, tick);
  const { position: p, height } = sim.fighter;
  let gap = Infinity;
  for (let back = 9; back < LENGTH; back += 1) {
    jake.spine.at(back, at);
    gap = Math.min(gap, Math.hypot(at.x - p.x, at.y - p.y - height / 2, at.z - p.z) - jake.spine.radius(back) * 0.9);
  }
  expect(gap).toBeGreaterThan(-0.6);
});
