import { Swarm } from './Swarm';
import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, expect, it, vi } from 'vitest';
import { SIM_DT } from '../../core/constants';
import { box, createSim, testLevel } from '../../movement/testHarness';
import { TrainingDummy } from '../dummy/TrainingDummy';
import { Brawler, CRAWLER_SIZE, CRAWLER_SPAWNS } from './Brawler';

beforeAll(async () => { await RAPIER.init(); });

function setup(distance: number, roll = 0.9, wall = false) {
  const sim = createSim({ level: testLevel(wall ? [box([0, 1, -0.8], [5, 2, 0.12])] : []) });
  sim.place(0, 0, 0);
  const body = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events,
    { position: [0, 0, -distance], yawDeg: 180, scale: 2 }, { id: 'enemy', teamId: 'enemy' });
  sim.combat.add(body);
  const random = vi.fn(() => roll);
  const enemy = new Brawler(body, sim.physics, sim.combat, sim.combatTuning, random);
  const hits: string[] = [];
  sim.events.on('combat:hit', e => hits.push(e.ability));
  const run = (seconds: number) => sim.run(seconds, () => enemy.tick(SIM_DT, sim.fighter));
  return { sim, body, enemy, random, hits, run };
}

it('rolls once per approach and lands a single punch after the windup', () => {
  const { sim, body, run, random, hits } = setup(5);
  run(0.15);
  expect(body.velocity.z).toBeCloseTo(16.2, 1);
  run(0.4);
  expect(hits).toEqual([]);
  run(0.5);
  expect(hits).toEqual(['brawler.punch']);
  expect(sim.fighter.percent).toBe(6);
  expect(random).toHaveBeenCalledTimes(1);
});

it('crouches and leaps from short range, then hits only on landing', () => {
  const { sim, run, body, enemy, hits } = setup(4.5, 0.1);
  run(0.25);
  expect(enemy.phase).toBe('crouch');
  run(0.5);
  expect(body.position.y).toBeGreaterThan(0.8);
  expect(hits).toEqual([]);
  run(0.5);
  expect(body.grounded).toBe(true);
  expect(hits).toEqual(['brawler.leap']);
  expect(sim.fighter.percent).toBe(11);
});

it('can be sidestepped after committing to the jump', () => {
  const { sim, run, hits } = setup(4, 0);
  run(0.55);
  sim.motor.teleport(new Vector3(4, 0, 0));
  run(0.8);
  expect(hits).toEqual([]);
});

it('cannot punch through cover or keep attacking through a launch', () => {
  const blocked = setup(1.45, 0, true);
  blocked.run(1);
  expect(blocked.hits).toEqual([]);
  const { run, enemy, body, hits } = setup(1.3);
  run(0.25);
  expect(enemy.phase).toBe('punch');
  body.launch(new Vector3(0, 4, -5), 0.4, 0.05);
  run(0.6);
  expect(hits).toEqual([]);
  enemy.reset();
  expect(enemy.phase).toBe('pursue');
  expect(body.position.z).toBeCloseTo(-1.3);
});

it('steers around multiple nearby teammates without exceeding pursuit speed', () => {
  const { sim, body, run } = setup(8);
  for (const x of [0.6, 1.1]) {
    sim.combat.add(new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning,
      sim.events, { position: [x, 0, -8], yawDeg: 180, scale: 2 }, { id: 'peer-' + x, teamId: 'enemy' }));
  }
  run(0.14);
  expect(body.position.x).toBeLessThan(-0.4);
  expect(body.position.z).toBeGreaterThan(-7);
  expect(Math.hypot(body.velocity.x, body.velocity.z)).toBeLessThanOrEqual(sim.combatTuning.enemySpeed + 0.01);
});

it('flanks from a single starting side, stands to watch and staggers swarm attacks', () => {
  const sim = createSim({ level: testLevel([]) });
  sim.place(0, 0, 0);
  const pack = CRAWLER_SPAWNS.map(([x, y, z], i) => {
    const body = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events,
      { position: [x - 100, y, z], yawDeg: -90, ...CRAWLER_SIZE },
      { id: 'enemy-' + i, teamId: 'enemy' });
    sim.combat.add(body);
    return new Brawler(body, sim.physics, sim.combat, sim.combatTuning, () => i % 2);
  });
  const swarm = new Swarm(pack);
  let watched = false;
  let surrounded = false;
  let maxActive = 0;
  const attackers = new Set<Brawler>();
  sim.run(10, () => {
    swarm.tick(SIM_DT, sim.fighter);
    let active = 0;
    const quadrants = new Set<number>();
    for (const enemy of pack) {
      const { body, phase } = enemy;
      const dx = body.position.x - sim.fighter.position.x;
      const dz = body.position.z - sim.fighter.position.z;
      if (Math.abs(dx) > 1 && Math.abs(dz) > 1) quadrants.add(Math.sign(dx) + 2 * Math.sign(dz));
      if (enemy.standing && body.height > 9.8) watched = true;
      if (phase === 'punch' || phase === 'crouch' || phase === 'leap') {
        attackers.add(enemy);
        active++;
      }
    }
    maxActive = Math.max(maxActive, active);
    if (quadrants.size === 3) surrounded = true;
  });
  expect(pack).toHaveLength(3);
  expect(watched).toBe(true);
  expect(surrounded).toBe(true);
  expect(attackers.size).toBeGreaterThanOrEqual(3);
  expect(maxActive).toBeLessThanOrEqual(2);
  swarm.reset();
  expect(pack.every(e => !e.standing && e.body.height === CRAWLER_SIZE.lowHeight && e.phase === 'pursue')).toBe(true);
});
