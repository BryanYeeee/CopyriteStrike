import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { TrainingDummy } from '../../combat/dummy/TrainingDummy';
import { SIM_DT } from '../../core/constants';
import type { ActionId } from '../../input/actions';
import { createSim } from '../../movement/testHarness';
import { fourAvatar } from './definition';

beforeAll(async () => { await RAPIER.init(); });

function setup() {
  const sim = createSim({ def: fourAvatar });
  const presenter = fourAvatar.createPresenter({
    def: fourAvatar, events: sim.events, tuning: sim.motor.baseTuning, store: sim.store,
  });
  const primary = sim.fighter.abilityModules.find(m => m.id === '4v4t4r.primary')!;
  const enemy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning,
    sim.events, { position: [0, 0, -8], yawDeg: 0 }, { id: 'dummy', teamId: 'enemy' });
  sim.combat.add(enemy);
  function frame() {
    sim.step();
    const snapshot = sim.motor.interpolate(1);
    presenter.update(snapshot, SIM_DT);
    primary.present!({ snapshot, presenter, alpha: 1 }, SIM_DT);
  }
  function tap(action: ActionId) {
    sim.hold(action);
    frame();
    sim.release(action);
    frame();
  }
  function run(seconds: number) {
    for (let i = 0; i < seconds / SIM_DT; i++) frame();
  }
  tap('ability.d4');
  tap('ability.d4');
  return { sim, presenter, primary, enemy, tap, run };
}

it('sends a water shot and fades its impact splash', () => {
  const { sim, presenter, primary, enemy, tap, run } = setup();
  tap('ability.primary');
  expect(sim.projectiles.all.find(p => p.alive)?.kind.look).toBe('water');
  run(0.22);
  expect(enemy.percent).toBeGreaterThan(0);
  expect(primary.visual!.visible).toBe(true);
  run(0.5);
  expect(primary.visual!.visible).toBe(false);
  presenter.dispose();
  sim.fighter.dispose();
});

it('raises one hand while binding a target and clears the pose on element swap', () => {
  const { sim, presenter, primary, enemy, tap, run } = setup();
  tap('ability.d1');
  tap('ability.primary');
  run(0.24);
  expect(sim.combat.effectsFor(enemy.id).root).toBeGreaterThan(0);
  expect(primary.visual!.visible).toBe(true);
  const height = () => presenter.getSocket('handL', new Vector3()).y - presenter.getSocket('handR', new Vector3()).y;
  expect(height()).toBeGreaterThan(0.35);
  sim.hold('ability.primary');
  run(0.85);
  expect(enemy.percent).toBeGreaterThan(0);
  expect(height()).toBeGreaterThan(0.35);
  tap('ability.d4');
  run(0.5);
  expect(Math.abs(height())).toBeLessThan(0.25);
  expect(primary.visual!.visible).toBe(false);
  presenter.dispose();
  sim.fighter.dispose();
});
