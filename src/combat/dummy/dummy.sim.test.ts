import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { registerCommonSections } from '../../config/sections';
import { TuningStore } from '../../config/TuningStore';
import { SIM_DT } from '../../core/constants';
import { EventBus } from '../../core/EventBus';
import type { GameEvents } from '../../core/events';
import { PhysicsWorld } from '../../physics/PhysicsWorld';
import { box, testLevel } from '../../movement/testHarness';
import type { LevelData, Solid } from '../../world/levelTypes';
import { urbanSandbox } from '../../world/levels/urbanSandbox';
import { addLevelColliders } from '../../world/levelColliders';
import { CombatWorld } from '../CombatWorld';
import { testHit } from '../debugHits';
import { TrainingDummy } from './TrainingDummy';

beforeAll(async () => {
  await RAPIER.init();
});

const collision = { maxWalkableSlope: 50, stepHeight: 0.35, snapDistance: 0.3 };

function setup(solids: Solid[] = [], level: LevelData = testLevel(solids)) {
  const events = new EventBus<GameEvents>();
  const store = new TuningStore({ events });
  const { combat: tuning } = registerCommonSections(store, { debugUrl: false });
  const physics = new PhysicsWorld();
  addLevelColliders(level, physics);
  physics.step();
  const combat = new CombatWorld(tuning, events);
  const spawn = level.trainingDummy ?? { position: [0, 0, 0], yawDeg: 90 };
  const dummy = new TrainingDummy(physics, collision, tuning, events, spawn);
  combat.add(dummy);
  const run = (seconds: number, each?: () => void) => {
    for (let i = 0; i < Math.round(seconds / SIM_DT); i++) {
      dummy.tick(SIM_DT);
      each?.();
    }
  };
  /** A test hit from the +X side, so it flies toward −X. */
  const hit = () => testHit(combat, dummy, new Vector3(3, 0, 0), tuning);
  return { physics, events, dummy, combat, tuning, run, hit };
}

/** How far a single test hit carries it from a given percent. */
function flight(percent: number) {
  const { dummy, run, hit } = setup();
  run(0.2);
  dummy.percent = percent;
  hit();
  run(6);
  return { distance: -dummy.position.x, dummy };
}

describe('training dummy', () => {
  it('flies further the more percent it has, and settles on the ground', () => {
    const fresh = flight(0);
    const hurt = flight(100);
    expect(fresh.distance).toBeGreaterThan(1);
    expect(hurt.distance).toBeGreaterThan(fresh.distance * 2);
    for (const { dummy } of [fresh, hurt]) {
      expect(dummy.grounded).toBe(true);
      expect(dummy.position.y).toBeCloseTo(0, 1);
      expect(dummy.velocity.length()).toBeLessThan(0.01);
    }
  });

  it('comes to rest in the sandbox', () => {
    const { dummy, run, hit } = setup([], urbanSandbox());
    run(0.2);
    dummy.percent = 100;
    hit();
    run(5);
    expect(dummy.grounded).toBe(true);
    expect(dummy.velocity.length()).toBeLessThan(0.01);
  });

  it('freezes for the hitstop before it moves', () => {
    const { dummy, run, hit } = setup();
    run(0.2);
    hit();
    const at = dummy.position.clone();
    run(dummy.hitstop - SIM_DT);
    expect(dummy.position.distanceTo(at)).toBe(0);
    run(0.2);
    expect(dummy.position.distanceTo(at)).toBeGreaterThan(0.5);
  });

  it('bounces off a wall without passing through it', () => {
    const { dummy, run, hit } = setup([box([-6, 10, 0], [1, 20, 20])]);
    run(0.2);
    dummy.percent = 150;
    hit();
    let deepest = 0;
    let rebound = 0;
    run(4, () => {
      deepest = Math.min(deepest, dummy.position.x);
      rebound = Math.max(rebound, dummy.velocity.x);
    });
    expect(deepest).toBeGreaterThan(-5.5);
    expect(rebound).toBeGreaterThan(2);
  });

  it('adds damage and announces the hit', () => {
    const { dummy, events, tuning, hit } = setup();
    const seen: number[] = [];
    events.on('combat:hit', ({ percent }) => seen.push(percent));
    hit();
    hit();
    expect(dummy.percent).toBe(tuning.testDamage * 2);
    expect(seen).toEqual([tuning.testDamage, tuning.testDamage * 2]);
  });

  it('goes back to its spawn at 0 % on reset', () => {
    const { dummy, events, run, hit } = setup();
    let resets = 0;
    events.on('combat:reset', () => resets++);
    hit();
    run(1);
    dummy.reset();
    expect(dummy.percent).toBe(0);
    expect(dummy.position.length()).toBe(0);
    expect(dummy.velocity.length()).toBe(0);
    expect(resets).toBe(1);
  });
});

it('circles beside the stationary target, pauses for roots, resumes and resets', () => {
  const level = urbanSandbox();
  const { physics, events, tuning, dummy } = setup([], level);
  const spawn = level.circlingDummy!;
  const runner = new TrainingDummy(physics, collision, tuning, events, spawn, { id: 'runner' });
  const start = runner.position.clone();
  const lap = Math.round(2 * Math.PI * spawn.circleRadius / tuning.dummyCircleSpeed / SIM_DT);
  for (let i = 0; i < lap; i++) {
    runner.tick(SIM_DT);
    if (i === Math.floor(lap / 2)) {
      expect(runner.position.distanceTo(start)).toBeCloseTo(6, 1);
      const paused = runner.position.clone();
      for (let j = 0; j < 60; j++) runner.tick(SIM_DT, true);
      expect(runner.position.equals(paused)).toBe(true);
    }
  }
  expect(runner.position.distanceTo(start)).toBeLessThan(0.1);
  expect(runner.position.distanceTo(dummy.position)).toBeGreaterThan(2);
  runner.tick(SIM_DT, false, 0.5);
  expect(runner.velocity.length()).toBeCloseTo(2, 1);
  runner.reset();
  expect(runner.position.equals(start)).toBe(true);
});
