import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { registerCommonSections } from '../config/sections';
import { TuningStore } from '../config/TuningStore';
import { SIM_DT } from '../core/constants';
import { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/events';
import { box, testLevel } from '../movement/testHarness';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { addLevelColliders } from '../world/levelColliders';
import type { Solid } from '../world/levelTypes';
import { CombatWorld } from './CombatWorld';
import { POOL_SIZE, Projectiles, type ProjectileKind } from './Projectiles';
import type { Combatant } from './types';

beforeAll(async () => {
  await RAPIER.init();
});

const web: ProjectileKind = {
  id: 'web', radius: 0.15, straightTime: 0.25, gravity: 30, lifetime: 1.6, splat: true,
  hit: { damage: 2, baseKnockback: 1, knockbackGrowth: 1, launchAngle: 15 },
};

function setup(solids: Solid[] = []) {
  const events = new EventBus<GameEvents>();
  const store = new TuningStore({ events });
  const { combat: tuning } = registerCommonSections(store, { debugUrl: false });
  const physics = new PhysicsWorld();
  addLevelColliders(testLevel(solids), physics);
  physics.step();
  const combat = new CombatWorld(tuning, events);
  const projectiles = new Projectiles(physics, combat, events);
  const hits: string[] = [];
  const walls: number[] = [];
  events.on('combat:hit', ({ target }) => hits.push(target));
  events.on('combat:impact', ({ z }) => walls.push(z));
  /** A still combatant standing at `z`. */
  const stand = (id: string, z: number, teamId?: string) => {
    const c = {
      id, teamId, position: new Vector3(0, 0, z), radius: 0.4, height: 1.9, weight: 100, percent: 0,
      facingYaw: 0, launch: () => {},
    } as unknown as Combatant;
    combat.add(c);
    return c;
  };
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / SIM_DT); i++) projectiles.tick(SIM_DT);
  };
  const shoot = (speed = 70, owner = 'me') =>
    projectiles.spawn(web, new Vector3(0, 1, 0), new Vector3(0, 0, -speed), owner);
  return { projectiles, hits, walls, stand, run, shoot };
}

describe('projectiles', () => {
  it('hits a capsule, even one crossed within a tick', () => {
    const { stand, shoot, run, hits, walls } = setup();
    const target = stand('dummy', -12);
    const p = shoot(150);
    run(0.3);
    expect(hits).toEqual(['dummy']);
    expect(target.percent).toBe(2);
    expect(walls).toEqual([]);
    expect(p.alive).toBe(false);
  });

  it('stops at a wall in front of a capsule', () => {
    const { stand, shoot, run, hits, walls } = setup([box([0, 2, -8], [6, 4, 0.2])]);
    stand('dummy', -12);
    const p = shoot(150);
    run(0.3);
    expect(hits).toEqual([]);
    expect(walls).toHaveLength(1);
    expect(walls[0]).toBeCloseTo(-7.9, 1);
    expect(p.position.z).toBeGreaterThan(-7.9);
  });

  it('flies straight, then arcs down, and expires', () => {
    const { shoot, run } = setup();
    const p = shoot(20);
    run(web.straightTime - SIM_DT);
    expect(p.position.y).toBeCloseTo(1);
    run(0.2);
    expect(p.position.y).toBeLessThan(0.9);
    expect(p.velocity.y).toBeLessThan(-3);
    run(web.lifetime);
    expect(p.alive).toBe(false);
  });

  it('never hits its owner', () => {
    const { stand, shoot, run, hits } = setup();
    stand('me', -6);
    stand('other', -12);
    shoot();
    run(0.3);
    expect(hits).toEqual(['other']);
  });

  it('sweeps past a teammate without hiding an enemy crossed in the same tick', () => {
    const { stand, shoot, run, hits } = setup();
    stand('me', 0, 'one');
    stand('ally', -2, 'one');
    stand('enemy', -4, 'two');
    shoot(300);
    run(SIM_DT);
    expect(hits).toEqual(['enemy']);
  });

  it('recycles the oldest slot without growing the pool', () => {
    const { projectiles, shoot } = setup();
    const slots = new Set(projectiles.all);
    const first = shoot();
    for (let i = 1; i < POOL_SIZE; i++) shoot();
    const extra = shoot();
    expect(extra).toBe(first);
    for (let i = 0; i < 50; i++) expect(slots.has(shoot())).toBe(true);
    expect(projectiles.all).toHaveLength(POOL_SIZE);
  });
});
