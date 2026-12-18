import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../../combat/dummy/TrainingDummy';
import { box, createSim, testLevel } from '../../../movement/testHarness';
import { jchrist } from '../definition';
import { STAGE_FACTOR } from './HolySword';
import { SLAM_LINE_ID } from './SlamLine';
import { ORBS_ID } from './SwordCharge';

beforeAll(async () => { await RAPIER.init(); });

function setup(wall = false) {
  const sim = createSim({ def: jchrist, level: testLevel(wall ? [box([0, 1, -1], [5, 2, 0.2])] : []) });
  const enemy = (id: string, z: number, teamId = 'enemy') => {
    const dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning,
      sim.events, { position: [0, 0, z], yawDeg: 180 }, { id, teamId });
    sim.combat.add(dummy);
    return dummy;
  };
  const tap = (code: string) => {
    sim.input.press(code);
    sim.step();
    sim.input.release(code);
    sim.step();
  };
  sim.place(0, 0, 0);
  tap('Digit4');
  sim.run(8); // up high and hanging, then down
  const moves: string[] = [];
  sim.events.on('ability:used', ({ ability, variant }) => {
    if (ability !== SLAM_LINE_ID && ability !== ORBS_ID) moves.push(variant ?? ability);
  });
  return { sim, tap, moves, enemy };
}

describe('holy sword', () => {
  it('steps once per chop before contact and carries no extra speed into recovery', () => {
    const { sim, tap } = setup();
    for (const [i, distance] of [0.52, 1.04, 1.56].entries()) {
      const length = 0.6 * STAGE_FACTOR[i]!;
      tap('KeyQ');
      sim.run(length * 0.62 - 0.03);
      expect(sim.motor.snapshot.position.z).toBeCloseTo(-distance, 2);
      expect(sim.motor.snapshot.velocity.z).toBeCloseTo(0);
      sim.run(length * 0.45);
    }
    sim.run(0.6);
    expect(sim.motor.snapshot.position.z).toBeCloseTo(-1.56, 2);
  });

  it('keeps the step inside walls and skips it in the air', () => {
    const wall = setup(true);
    wall.tap('KeyQ');
    wall.sim.run(0.7);
    expect(wall.sim.motor.snapshot.position.z).toBeGreaterThan(-0.51);
    expect(wall.sim.motor.snapshot.position.z).toBeLessThan(-0.1);
    const air = setup();
    air.sim.place(0, 8, 0);
    air.sim.step();
    air.tap('KeyQ');
    air.sim.run(0.5);
    expect(air.sim.motor.snapshot.position.z).toBeCloseTo(0);
  });

  it('buffers distinct presses up to three chops, with a stronger last hit', () => {
    const { sim, tap, moves, enemy } = setup();
    const front = enemy('front', -2.7);
    const back = enemy('back', 2);
    const far = enemy('far', -9);
    const friend = enemy('friend', -2, 'player');
    const hits: number[] = [];
    sim.events.on('combat:hit', (e) => hits.push(e.damage));
    for (let i = 0; i < 5; i++) tap('KeyQ');
    expect(front.percent).toBe(0);
    sim.run(3);
    expect(moves).toEqual(['chop1', 'chop2', 'chop3']);
    // The third stroke's slam line runs on to the dummy at the far end, once.
    expect(hits).toHaveLength(4);
    expect(hits[2]).toBeGreaterThan(hits[0]!);
    expect(front.percent).toBeGreaterThan(0);
    expect(far.percent).toBeGreaterThan(0);
    expect(back.percent + friend.percent).toBe(0);
    tap('KeyQ');
    sim.run(1.5);
    expect(moves.slice(3)).toEqual(['chop1']);
  });

  it('allows a late follow-up, then resets the chain after a pause', () => {
    const { sim, tap, moves } = setup();
    tap('KeyQ');
    sim.run(0.70);
    tap('KeyQ');
    sim.run(1.2);
    tap('KeyQ');
    expect(moves).toEqual(['chop1', 'chop2', 'chop1']);
  });

  it('hits around the fighter while E is held and stops on release or stowing', () => {
    const { sim, tap, enemy, moves } = setup();
    const back = enemy('back', 2);
    sim.input.press('KeyE');
    sim.run(1.4);
    const damage = back.percent;
    expect(damage).toBeGreaterThan(0);
    sim.input.release('KeyE');
    sim.run(1);
    expect(back.percent).toBe(damage);
    sim.input.press('KeyE');
    sim.run(0.7);
    expect(back.percent).toBeGreaterThan(damage);
    tap('Digit4');
    const stowed = back.percent;
    sim.run(1);
    expect(back.percent).toBe(stowed);
    expect(moves).not.toContain('throwHoly');
    expect(sim.fighter.abilityStatus('primary')?.label).toBe('Book');
  });

  it('cancels an unfinished combo when stowed and permits another lift once ready', () => {
    const { sim, tap, enemy, moves } = setup();
    const front = enemy('front', -2);
    tap('KeyQ');
    tap('KeyQ');
    tap('Digit4');
    sim.run(1.2);
    expect(front.percent).toBe(0);
    expect(moves).toEqual(['chop1', 'stow']);
    tap('Digit4');
    expect(sim.fighter.abilityStatus('d4')?.active).toBe(true);
    expect(sim.motor.snapshot.stateId).toBe('jchrist.ascend');
  });

  it('respects walls and cancels queued damage on respawn', () => {
    const { sim, tap, enemy } = setup(true);
    const front = enemy('front', -2);
    const back = enemy('back', 2);
    tap('KeyQ');
    sim.run(0.7);
    sim.input.press('KeyE');
    sim.run(1);
    expect(front.percent).toBe(0);
    expect(back.percent).toBeGreaterThan(0);
    sim.input.release('KeyE');
    sim.step();
    sim.look.yaw = Math.PI;
    tap('KeyQ');
    tap('KeyQ');
    const damage = back.percent;
    sim.fighter.respawn();
    sim.run(1);
    expect(sim.fighter.abilityStatus('primary')?.label).toBe('Book');
    expect(back.percent).toBe(damage);
  });
});
