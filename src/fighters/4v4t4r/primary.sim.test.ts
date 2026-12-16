import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, it } from 'vitest';
import { SIM_DT } from '../../core/constants';
import { TrainingDummy } from '../../combat/dummy/TrainingDummy';
import type { ActionId } from '../../input/actions';
import { box, createSim, testLevel } from '../../movement/testHarness';
import { fourAvatar } from './definition';

beforeAll(async () => { await RAPIER.init(); });

function arena() {
  const sim = createSim({ def: fourAvatar });
  const target = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning,
    sim.events, { position: [0, 0, -8], yawDeg: 0 }, { id: 'target', teamId: 'enemy' });
  sim.combat.add(target);
  const tap = (action: ActionId) => {
    sim.hold(action);
    sim.step();
    sim.release(action);
    sim.step();
  };
  const cycle = (count = 1) => { for (let i = 0; i < count; i++) tap('ability.d4'); };
  return { sim, target, tap, cycle };
}

it('keeps the Fire kind after cycling and slows a burning target without damage', () => {
  const { sim, target, tap, cycle } = arena();
  cycle();
  tap('ability.primary');
  cycle();
  sim.run(0.2);
  expect(target.percent).toBe(13);
  expect(sim.combat.effectsFor(target.id).burn).toBeGreaterThan(0);
  tap('ability.primary');
  sim.run(0.2);
  expect(target.percent).toBe(13);
  expect(sim.combat.effectsFor(target.id).slow).toBe(0.25);
});

it('amplifies Air tap on a burning enemy and never damages on a held shove', () => {
  const { sim, target, tap } = arena();
  sim.combat.applyEffect(target.id, sim.fighter.id, { kind: 'burn', duration: 2, interval: 2, magnitude: 0.75 });
  tap('ability.primary');
  sim.run(0.2);
  expect(target.percent).toBe(6);
  sim.hold('ability.primary');
  sim.run(0.45);
  expect(target.percent).toBe(6);
});

it('releases one charged blast and cancels an old charge when cycling', () => {
  const { sim, target, cycle } = arena();
  cycle();
  sim.hold('ability.primary');
  sim.run(1.3);
  expect(sim.projectiles.all.some((p) => p.alive)).toBe(false);
  sim.release('ability.primary');
  sim.step();
  expect(sim.projectiles.all.filter((p) => p.alive).map((p) => p.power)).toEqual([1]);
  sim.run(0.3);
  expect(target.percent).toBeGreaterThan(20);
  expect(target.percent).toBeLessThanOrEqual(24);
  sim.hold('ability.primary');
  sim.run(0.3);
  cycle();
  sim.release('ability.primary');
  sim.step();
  expect(sim.projectiles.all.some((p) => p.alive)).toBe(false);
});

it('keeps tap damage and charges a damage-free shove on release', () => {
  const { sim, target, tap } = arena();
  tap('ability.primary');
  sim.run(0.2);
  expect(target.percent).toBe(4);
  expect(target.velocity.z).toBeLessThan(-18);
  target.reset();
  sim.hold('ability.primary');
  sim.run(0.25);
  expect(target.velocity.z).toBe(0);
  sim.release('ability.primary');
  sim.step();
  expect(target.velocity.z).toBeLessThan(-10);
  expect(target.velocity.z).toBeGreaterThan(-20);
  expect(target.percent).toBe(0);
});

it('pushes multiple enemies along the release aim with no recoil or damage', () => {
  const { sim, target } = arena();
  const extra = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning,
    sim.events, { position: [1.4, 0, -7], yawDeg: 0 }, { id: 'extra', teamId: 'enemy' });
  sim.combat.add(extra);
  sim.look.pitch = -1;
  sim.hold('ability.primary');
  sim.run(1.3);
  expect(sim.motor.snapshot.grounded).toBe(true);
  sim.look.pitch = 0;
  sim.releaseAll();
  sim.step();
  for (const enemy of [target, extra]) {
    expect(enemy.velocity.z).toBeLessThan(-30);
    expect(enemy.percent).toBe(0);
  }
  expect(sim.motor.velocity.length()).toBeCloseTo(0);
});

it('launches straight up with charge when aiming at the floor on release', () => {
  function lift(time: number) {
    const { sim, target } = arena();
    sim.hold('ability.primary');
    sim.run(time);
    expect(target.velocity.length()).toBe(0);
    sim.look.pitch = -1.2;
    sim.releaseAll();
    sim.step();
    expect(sim.motor.velocity.z).toBeCloseTo(0);
    expect(sim.motor.snapshot.grounded).toBe(false);
    return sim.motor.velocity.y;
  }
  const short = lift(0.3);
  expect(short).toBeGreaterThan(8);
  expect(lift(1.3)).toBeGreaterThan(short + 10);
});

it('sweeps a wide cone without pushing allies, covered enemies or out-of-range targets', () => {
  const sim = createSim({ def: fourAvatar, level: testLevel([box([-3, 2, -5], [2, 4, 1])]) });
  function dummy(id: string, x: number, z: number, teamId = 'enemy') {
    const actor = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning,
      sim.events, { position: [x, 0, z], yawDeg: 0 }, { id, teamId });
    sim.combat.add(actor);
    return actor;
  }
  const flank = dummy('flank', 7, -10);
  const far = dummy('far', 0, -17);
  const spared = [
    dummy('ally', 2, -7, 'player'), dummy('covered', -6, -10),
    dummy('outside', 9, -6), dummy('distant', 0, -20),
  ];
  sim.hold('ability.primary');
  sim.run(1.3);
  sim.releaseAll();
  sim.step();
  for (const actor of [flank, far]) expect(actor.velocity.z).toBeLessThan(-30);
  for (const actor of spared) expect(actor.velocity.length()).toBe(0);
});

it('stops the caster from the first Blood Control press, permits aiming and releases without buffered jumps', () => {
  const { sim, target, tap, cycle } = arena();
  cycle(2);
  tap('ability.d1');
  sim.hold('move.forward');
  sim.run(0.2);
  expect(sim.motor.velocity.z).toBeLessThan(0);
  const start = sim.motor.position.clone();
  sim.hold('ability.primary');
  sim.step();
  expect(sim.motor.position.distanceTo(start)).toBeLessThan(0.001);
  sim.run(0.5);
  expect(target.percent).toBeGreaterThan(0);
  sim.look.yaw = 0.7;
  sim.hold('jump', 'sprintDodge', 'slide');
  sim.step();
  sim.release('jump', 'sprintDodge', 'slide');
  sim.step();
  expect(sim.motor.facingYaw).toBeCloseTo(0.7);
  expect(sim.motor.position.distanceTo(start)).toBeLessThan(0.001);
  sim.release('ability.primary');
  sim.run(0.15);
  expect(sim.motor.stateId).toBe('ground');
  expect(sim.motor.position.distanceTo(start)).toBeGreaterThan(0.1);
});

it('locks midair during Blood Control and resumes falling when the element changes', () => {
  const { sim, tap, cycle } = arena();
  cycle(2);
  tap('ability.d1');
  sim.place(0, 15, 0);
  const start = sim.motor.position.clone();
  sim.hold('ability.primary', 'move.right');
  sim.run(0.45);
  expect(sim.motor.position.distanceTo(start)).toBeLessThan(0.001);
  cycle();
  sim.run(0.2);
  expect(sim.motor.position.y).toBeLessThan(start.y);
  expect(sim.motor.velocity.x).toBeGreaterThan(0);
});

it('immobilizes the enemy between blood pulses and releases on aim loss or button release', () => {
  const { sim, target, tap, cycle } = arena();
  cycle(2);
  tap('ability.d1');
  const rooted = () => sim.combat.effectsFor(target.id).root > 0;
  sim.hold('ability.primary');
  sim.run(0.25);
  const start = target.position.clone();
  target.velocity.set(3, 5, 0);
  sim.run(1, () => {
    expect(rooted()).toBe(true);
    target.tick(SIM_DT, rooted());
  });
  expect(target.position.distanceTo(start)).toBeCloseTo(0);
  expect(target.percent).toBeGreaterThan(1);
  sim.look.yaw = Math.PI;
  sim.step();
  expect(rooted()).toBe(false);
  sim.look.yaw = 0;
  sim.step();
  expect(rooted()).toBe(true);
  sim.releaseAll();
  sim.step();
  expect(rooted()).toBe(false);
});
