import RAPIER from '@dimforge/rapier3d-compat';
import { Box3, Vector3 } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { TrainingDummy } from '../../combat/dummy/TrainingDummy';
import { Brawler, CRAWLER_SIZE } from '../../combat/enemies/Brawler';
import { Swarm } from '../../combat/enemies/Swarm';
import { SIM_DT } from '../../core/constants';
import { listFighters } from '../../fighters/registry';
import { SWING_ID, type SwingState } from '../../fighters/spidass/webSwing/SwingState';
import { createSim, testLevel } from '../../movement/testHarness';
import { Layer } from '../../physics/collisionGroups';
import { createHit } from '../../physics/PhysicsWorld';
import { createEyeTower } from './eyeTower';
import { GolbArrival } from './GolbArrival';
import { createGiant } from './giant';
import { ARC, ARENA_TARGETS, BAYS, columns, GATE, installArena, OPPONENTS, RX, RZ, SPAWN, TOWER } from './layout';
import { closeDistance } from './pursuit';

beforeAll(async () => {
  await RAPIER.init();
});

function setup(def?: ReturnType<typeof listFighters>[number]) {
  const level = testLevel([], SPAWN);
  level.solids = [];
  const sim = createSim({ level, def });
  installArena(sim.physics, sim.anchors);
  sim.place(...SPAWN);
  return sim;
}

it('matches the 360 m square sandbox floor area without counting the spawn vaults', () => {
  expect((RX * RZ * Math.sin(ARC) * BAYS) / 2).toBeCloseTo(360 * 360);
  expect(new Set(columns.map((c) => c.height)).size).toBeGreaterThan(6);
});

it('reveals the giant on the third kill, adds solid terrain only at the end and resets cleanly', () => {
  const { physics } = setup();
  const giant = createGiant(physics, { value: false });
  const { body, fragments } = giant;
  const shade = { value: 0 };
  const arrival = new GolbArrival(giant, shade);
  const above = () => physics.raycast(new Vector3(0, 2, 0), new Vector3(0, 1, 0), 30, Layer.WORLD, createHit());
  arrival.tick(9, 2);
  expect(above()).toBe(false);
  expect(body.visible || fragments.visible || arrival.storm.visible || arrival.playing).toBe(false);
  expect(shade.value).toBe(0);
  arrival.tick(1, 3);
  expect(arrival.playing && arrival.storm.visible).toBe(true);
  expect(body.visible).toBe(false);
  arrival.tick(2, 3);
  expect(body.visible && fragments.visible).toBe(true);
  expect(body.position.y).toBeGreaterThan(0);
  expect(above()).toBe(false);
  arrival.tick(5, 3);
  arrival.tick(1, 4);
  expect(arrival.playing || arrival.storm.visible).toBe(false);
  expect(body.position.y).toBeCloseTo(0);
  expect(shade.value).toBe(1);
  const bounds = new Box3().setFromObject(body);
  expect(bounds.min.y).toBeGreaterThan(12);
  expect(bounds.max.y - bounds.min.y).toBeGreaterThan(90);
  const hit = createHit();
  expect(physics.raycast(new Vector3(0, 2, 60), new Vector3(0, 0, -1), 120, Layer.WORLD, hit)).toBe(false);
  expect(physics.raycast(new Vector3(0, 2, 0), new Vector3(0, 1, 0), 30, Layer.WORLD, hit)).toBe(true);
  expect(hit.distance).toBeCloseTo(15);
  arrival.reset();
  expect(above() || body.visible || fragments.visible).toBe(false);
  arrival.tick(3, 3);
  expect(arrival.playing).toBe(true);
  arrival.reset();
  expect(arrival.playing || arrival.storm.visible || body.visible || fragments.visible || above()).toBe(false);
});

it('keeps the tower clear of the giant and lines up their peaks', () => {
  const { physics } = setup();
  const giant = createGiant(physics, { value: false });
  const tower = createEyeTower(physics, { value: 0 });
  const body = new Box3().setFromObject(giant.body);
  const shaft = new Box3().setFromObject(tower.shaft, true);
  expect(shaft.min.x).toBeGreaterThan(body.max.x);
  expect(Math.abs(body.max.y - shaft.max.y)).toBeLessThan(1);
  expect(shaft.max.x - shaft.min.x).toBeLessThan(shaft.max.y / 4);
  const start = new Vector3(TOWER.x, 2, TOWER.z + 25);
  const hit = createHit();
  expect(physics.raycast(start, new Vector3(0, 0, -1), 25, Layer.WORLD, hit)).toBe(true);
  expect(hit.distance).toBeGreaterThan(12);
  expect(hit.distance).toBeLessThan(15);
  const direction = new Vector3();
  closeDistance(start, new Vector3(TOWER.x, 2, TOWER.z - 25), direction);
  expect(Math.abs(direction.x)).toBeGreaterThan(0);
});

it('aims only the fire eye at the player on the ground, behind the tower and in flight', () => {
  const { physics } = setup();
  const { eye, shaft, look } = createEyeTower(physics, { value: 0 });
  const facing = shaft.quaternion.clone();
  const centre = eye.position.clone();
  for (const player of [new Vector3(...SPAWN), new Vector3(120, 0, 60), new Vector3(-60, 150, -80)]) {
    look(player);
    const aim = player.clone().setY(player.y + 1.5).sub(centre);
    expect(eye.getWorldDirection(new Vector3()).angleTo(aim)).toBeLessThan(0.001);
    expect(shaft.quaternion.equals(facing)).toBe(true);
    expect(eye.position.equals(centre)).toBe(true);
  }
});

it.each(listFighters())('lets $id leave the spawn tunnel through the arch', (def) => {
  const sim = setup(def);
  expect(sim.fighter.grounded).toBe(true);
  sim.hold('move.forward', 'sprintDodge');
  sim.run(3);
  expect(sim.motor.position.z).toBeLessThan(GATE - 3);
  expect(sim.motor.position.y).toBeCloseTo(0, 1);
});

it('keeps the three practice targets clear of the entrance lane and resets them on the sand', () => {
  const sim = setup();
  const { trainingDummy, circlingDummy, bigDummy } = ARENA_TARGETS;
  const targets = [trainingDummy, circlingDummy, bigDummy].map((spawn, i) => {
    const body = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning,
      sim.events, spawn, { id: 'practice-' + i, teamId: 'opp' });
    sim.combat.add(body);
    return { body, spawn };
  });
  let leftmost: number = circlingDummy.position[0];
  sim.run(5, () => {
    for (const { body } of targets) {
      body.tick(SIM_DT);
      expect(Math.abs(body.position.x) - body.radius).toBeGreaterThan(2);
      expect(body.position.z).toBeLessThan(GATE);
      expect(Math.abs(body.position.y)).toBeLessThan(0.1);
    }
    leftmost = Math.min(leftmost, targets[1].body.position.x);
  });
  expect(leftmost).toBeCloseTo(circlingDummy.position[0] - 2 * circlingDummy.circleRadius, 1);
  for (const { body, spawn } of targets) {
    body.percent = 80;
    body.reset();
    expect(body.percent).toBe(0);
    expect(body.position.toArray()).toEqual(spawn.position);
  }
});

it('Spidass attaches to a visible fluted column on leaving the gate and in the centre', () => {
  const sim = setup();
  for (const z of [GATE - 9, 0, -95]) {
    sim.place(0, 0, z);
    sim.hold('ability.secondary', 'move.forward');
    sim.step();
    expect(sim.motor.stateId, 'z=' + z).toBe(SWING_ID);
    const target = sim.motor.state<SwingState>(SWING_ID)!.anchor!.position;
    expect(columns.some((c) => Math.hypot(target.x - c.x, target.z - c.z) < 6)).toBe(true);
    sim.run(0.6);
    expect(sim.motor.position.y).toBeGreaterThan(1);
    sim.releaseAll();
    sim.run(0.2);
  }
});

it('opponents leave the opposite gate together and close on the centre', () => {
  const sim = setup();
  sim.place(0, 0, 0);
  const enemies = OPPONENTS.map((position, i) => {
    const body = new TrainingDummy(
      sim.physics,
      sim.motor.baseTuning.collision,
      sim.combatTuning,
      sim.events,
      { position, yawDeg: 180, ...CRAWLER_SIZE },
      { id: 'enemy-' + i, teamId: 'opp' },
    );
    sim.combat.add(body);
    return new Brawler(body, sim.physics, sim.combat, sim.combatTuning, () => 0.5, closeDistance);
  });
  const swarm = new Swarm(enemies);
  swarm.reset();
  const tick = () => swarm.tick(SIM_DT, sim.fighter);
  sim.run(3, tick);
  for (const { body } of enemies) expect(body.position.z).toBeGreaterThan(-GATE);
  sim.run(11, tick);
  for (const { body } of enemies) expect(body.position.length()).toBeLessThan(25);
});
