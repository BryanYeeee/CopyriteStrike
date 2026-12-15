import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../../combat/dummy/TrainingDummy';
import { SIM_DT } from '../../../core/constants';
import { box, createSim, testLevel } from '../../../movement/testHarness';
import { jchrist } from '../definition';
import { FLASK_ID, type FlaskAbility } from './FlaskAbility';
import type { FlaskTuning } from './tuning';

beforeAll(async () => {
  await RAPIER.init();
});

/** A wall 12 m ahead; the dummy stands `beside` m to the side of where the flask lands. */
function setup(beside = 0) {
  const sim = createSim({ def: jchrist, level: testLevel([box([0, 10, -12.5], [60, 20, 1])]) });
  const flask = sim.fighter.abilityModules.find((m) => m.id === FLASK_ID) as FlaskAbility;
  const values = (key: string) => sim.store.sections({ owner: 'jchrist' }).find((s) => s.key === key)!
    .values as unknown as FlaskTuning;
  const dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning,
    sim.events, { position: [beside, 0, -12], yawDeg: 180 });
  sim.combat.add(dummy);
  const log: { variant?: string }[] = [];
  sim.events.on('ability:used', (e) => (e.ability === FLASK_ID || e.ability.endsWith('waterToWine')) && log.push(e));
  sim.place(0, 0, 0);
  const run = (s: number, each?: () => void) =>
    sim.run(s, () => {
      dummy.tick(SIM_DT);
      each?.();
    });
  const tap = (action: 'ability.secondary' | 'ability.d2') => {
    sim.hold(action);
    run(SIM_DT);
    sim.release(action);
  };
  const throwsOf = () => log.filter((e) => e.variant?.startsWith('throw')).map((e) => e.variant);
  return { sim, flask, dummy, run, tap, log, throwsOf, holy: values('jchrist.holyWater'), wine: values('jchrist.wine') };
}

describe('flask', () => {
  it('the two modes differ in speed and splash size', () => {
    const { holy, wine } = setup();
    expect(holy.flaskSpeed).toBeGreaterThan(wine.flaskSpeed);
    expect(wine.splashRadius).toBeGreaterThan(holy.splashRadius);
    expect(wine.splashDamage).toBeGreaterThan(holy.splashDamage);
  });

  it('holy water flies faster than wine', () => {
    const speed = (swap: boolean) => {
      const { sim, tap, run } = setup();
      if (swap) tap('ability.d2');
      run(0.5);
      tap('ability.secondary');
      return sim.projectiles.all.find((p) => p.alive)!.velocity.length();
    };
    expect(speed(false)).toBeGreaterThan(speed(true) + 5);
  });

  it('a wine splash reaches a dummy that a holy one misses', () => {
    const percentAfter = (swap: boolean) => {
      const { dummy, tap, run } = setup(5);
      if (swap) tap('ability.d2');
      run(0.5);
      tap('ability.secondary');
      run(3);
      return dummy.percent;
    };
    expect(percentAfter(false)).toBe(0);
    expect(percentAfter(true)).toBeGreaterThan(0);
  });

  it('throws nothing while the flask is out or refilling', () => {
    const { flask, tap, run, throwsOf, holy } = setup();
    tap('ability.secondary');
    for (let i = 0; i < 12; i++) { // through the flight and most of the refill
      run(0.05);
      tap('ability.secondary');
    }
    expect(throwsOf()).toHaveLength(1);
    expect(flask.phase).not.toBe('ready');
    run(holy.flaskLifetime + holy.refillTime + 1);
    expect(flask.phase).toBe('ready');
    tap('ability.secondary');
    expect(throwsOf()).toHaveLength(2);
  });

  it('toggling mid-flight changes the next flask only', () => {
    const { tap, run, log, throwsOf, holy } = setup();
    tap('ability.secondary');
    run(0.1);
    tap('ability.d2');
    run(holy.flaskLifetime + holy.refillTime + 1);
    expect(log.some((e) => e.variant === 'splashHoly')).toBe(true);
    expect(log.some((e) => e.variant === 'splashWine')).toBe(false);
    tap('ability.secondary');
    expect(throwsOf()).toEqual(['throwHoly', 'throwWine']);
  });

  it('is full again, mode kept, after a respawn', () => {
    const { sim, flask, tap, run } = setup();
    tap('ability.d2');
    run(0.5);
    tap('ability.secondary');
    sim.fighter.respawn();
    expect(flask.phase).toBe('ready');
    expect(sim.fighter.gate.isRunning('flaskOut')).toBe(false);
    expect(sim.projectiles.all.some((p) => p.alive)).toBe(false);
    expect(sim.fighter.abilityStatus('secondary')!.label).toBe('WINE');
  });
});
