import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { TrainingDummy } from '../../../combat/dummy/TrainingDummy';
import { angleDelta } from '../../../core/math';
import { createSim } from '../../../movement/testHarness';
import { fnj } from '../definition';

beforeAll(async () => { await RAPIER.init(); });

function setup() {
  const sim = createSim({ def: fnj });
  sim.place(0, 0, 0);
  const dummies: TrainingDummy[] = [];
  const hits: { target: string; ability: string; damage: number }[] = [];
  sim.events.on('combat:hit', (e) => hits.push(e));
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) { sim.step(); for (const d of dummies) d.tick(1 / 60); }
  };
  const enemy = (id: string, x: number, y: number, z: number) => {
    const d = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events,
      { position: [x, y, z], yawDeg: 180 }, { id, teamId: 'enemy' });
    dummies.push(d);
    sim.combat.add(d);
  };
  const press = () => { sim.hold('ability.d3'); run(1 / 60); sim.release('ability.d3'); };
  run(0.2);
  return { sim, hits, run, enemy, press };
}

it('hits both lanes and what is far ahead, once, and nothing beside or behind them', () => {
  const { hits, run, enemy, press } = setup();
  enemy('f', 0, 0, -3);
  enemy('j', 1.8, 0, -3);
  enemy('far', 0.8, 0, -8);
  enemy('beside', -2.6, 0, -3);
  enemy('behind', 0, 0, 2.5);
  enemy('beyond', 0.8, 0, -10.5);
  press();
  run(1.2);
  expect(hits.map((h) => h.target).sort()).toEqual(['f', 'far', 'j']);
  expect(hits[0]).toMatchObject({ ability: 'fnj.hero', damage: 14 });
});

it('turns the partner parallel for the pose and back after, and holds still', () => {
  const { sim, run: step, press } = setup();
  const view = fnj.createPresenter({ def: fnj, store: sim.store, events: sim.events, tuning: sim.motor.baseTuning });
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) { step(1 / 60); view.update(sim.motor.interpolate(1), 1 / 60); }
  };
  const j = view.root.getObjectByName('J')!;
  sim.hold('move.forward');
  run(0.5);
  press();
  sim.release('move.forward');
  run(0.4);
  expect(sim.motor.stateId).toBe('fnj.hold');
  expect(Math.abs(angleDelta(j.rotation.y, sim.fighter.facingYaw))).toBeLessThan(0.1); // the drawing eases into it
  const at = sim.fighter.position.clone();
  run(0.3);
  expect(sim.fighter.position.distanceTo(at)).toBeLessThan(0.02);
  run(0.8);
  expect(sim.motor.stateId).toBe('ground');
  expect(Math.abs(angleDelta(j.rotation.y, sim.fighter.facingYaw))).toBeCloseTo(Math.PI / 4, 1);
  view.dispose();
});

it('hangs in the air for the pose, then falls', () => {
  const { sim, run, press } = setup();
  sim.place(0, 6, 0);
  run(0.1);
  press();
  run(0.3);
  const { y } = sim.fighter.position;
  run(0.4);
  expect(sim.fighter.position.y).toBeCloseTo(y, 1);
  run(1.5);
  expect(sim.motor.snapshot.grounded).toBe(true);
});

it('cools down from the strike, is F’s only, and is lost if they are launched first', () => {
  const { sim, run, press, hits, enemy } = setup();
  enemy('a', 0, 0, -3);
  press();
  run(0.2);
  expect(sim.fighter.abilityStatus('d3')!.cooldown).toBe(0);
  sim.fighter.launch(new Vector3(0, 6, 0), 0.4, 0);
  run(1.5);
  expect(hits).toHaveLength(0);
  press();
  run(0.45);
  expect(hits).toHaveLength(1);
  expect(sim.fighter.abilityStatus('d3')!.cooldown).toBeGreaterThan(0.9);
  run(1);
  press();
  run(1);
  expect(hits).toHaveLength(1);
  run(6);
  sim.hold('ability.d1'); run(0.1); sim.release('ability.d1');
  run(0.4);
  press();
  run(1);
  expect(hits).toHaveLength(1);
});
