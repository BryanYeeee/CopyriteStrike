import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { box, createSim, testLevel } from '../../../movement/testHarness';
import { fnj } from '../definition';

beforeAll(async () => { await RAPIER.init(); });

function setup(ceiling = false) {
  const sim = createSim({ def: fnj, level: testLevel(ceiling ? [box([0, 2.6, 0], [8, 0.4, 8])] : []) });
  sim.place(0, 0, 0);
  sim.run(0.2);
  const looks: string[] = [];
  let steps = 0;
  sim.events.on('ability:used', (e) => {
    if (e.ability === 'fnj.suit') looks.push(e.variant!);
    if (e.ability === 'fnj.step') steps++;
  });
  const tap = (button: Parameters<typeof sim.hold>[0]) => { sim.hold(button); sim.step(); sim.release(button); sim.step(); };
  const suitUp = () => { tap('ability.d4'); sim.run(1.75); };
  return { sim, looks, tap, suitUp, steps: () => steps };
}

it('holds still for the change, then is a big, heavy, fast body that neither rolls nor air-jumps', () => {
  const { sim, looks, tap, steps } = setup();
  sim.hold('move.forward');
  sim.run(0.3);
  tap('ability.d4');
  sim.run(0.3);
  const at = sim.fighter.position.clone();
  sim.run(0.5);
  expect(sim.fighter.position.distanceTo(at)).toBeLessThan(0.02);
  expect(sim.fighter.height).toBeCloseTo(fnj.body.standingHeight);
  sim.run(0.3);
  expect(sim.fighter.height).toBeCloseTo(2.9);
  expect(sim.fighter.radius).toBeCloseTo(0.75);
  sim.run(0.8);
  expect(looks).toEqual(['enter', 'grow']);
  expect(sim.fighter.form()).toBe('suit');
  sim.run(0.8);
  const run = () => Math.hypot(sim.motor.velocity.x, sim.motor.velocity.z);
  expect(run()).toBeCloseTo(10, 0);
  tap('sprintDodge');
  expect(sim.motor.stateId).toBe('ground');
  sim.hold('sprintDodge');
  sim.run(1);
  expect(run()).toBeCloseTo(23, 0);
  expect(steps()).toBeGreaterThan(8);
  sim.release('sprintDodge');
  tap('jump');
  sim.run(0.2);
  const rising = sim.motor.velocity.y;
  tap('jump');
  sim.run(0.05);
  expect(sim.motor.velocity.y).toBeLessThan(rising);
});

it('turns 1, 2 and 3 off, and gives everything back when 4 pops it', () => {
  const { sim, looks, tap, suitUp } = setup();
  suitUp();
  for (const slot of ['d1', 'd2', 'd3'] as const) {
    expect(sim.fighter.abilityStatus(slot)!.label).toBe('—');
    tap(`ability.${slot}`);
  }
  sim.run(0.5);
  expect(sim.fighter.height).toBeCloseTo(2.9);
  tap('ability.d4');
  expect(looks.at(-1)).toBe('pop');
  expect(sim.fighter.height).toBeCloseTo(fnj.body.standingHeight);
  expect(sim.fighter.form()).toBeNull();
  expect(sim.motor.tuning).toBe(sim.motor.baseTuning);
  sim.run(0.6);
  // Nothing pressed in there comes out late.
  expect(sim.fighter.abilityStatus('d1')!.label).toBe('Be J');
  expect(sim.fighter.abilityStatus('d2')!.label).toBe('Grass sword');
  const partner = sim.motor.snapshot.attachPoint!;
  expect(partner.distanceTo(sim.fighter.position)).toBeCloseTo(1.74, 1);
  suitUp();
  expect(sim.fighter.form()).toBeNull(); // still cooling down
  sim.run(10);
  suitUp();
  expect(sim.fighter.form()).toBe('suit');
});

it('runs out by itself, even in the air', () => {
  const { sim, looks, tap, suitUp } = setup();
  sim.store.set('fnj.suit', 'suitTime', 2);
  suitUp();
  sim.run(1.7);
  tap('jump');
  sim.run(0.4);
  expect(sim.motor.snapshot.grounded).toBe(false);
  expect(looks.at(-1)).toBe('pop');
  sim.run(1.5);
  expect(sim.motor.snapshot.grounded).toBe(true);
});

it('refuses under a low ceiling', () => {
  const { sim, looks } = setup(true);
  sim.hold('ability.d4');
  sim.run(0.1);
  expect(sim.fighter.abilityStatus('d4')!.label).toBe('No room');
  sim.release('ability.d4');
  sim.run(2);
  expect(looks).toEqual([]);
  expect(sim.fighter.height).toBeCloseTo(fnj.body.standingHeight);
});

it('lasts through being launched, but a launch before F is swallowed calls it off without a cooldown', () => {
  const { sim, looks, tap, suitUp } = setup();
  tap('ability.d4');
  sim.run(0.4);
  sim.fighter.launch(new Vector3(0, 6, 0), 0.3, 0);
  sim.run(1.5);
  expect(looks).toEqual(['enter', 'cancel']);
  expect(sim.motor.stateId).toBe('ground');
  suitUp();
  expect(sim.fighter.form()).toBe('suit');
  sim.fighter.launch(new Vector3(0, 9, 5), 0.3, 0);
  sim.run(1.5);
  expect(sim.fighter.form()).toBe('suit');
  expect(sim.fighter.height).toBeCloseTo(2.9);
  tap('ability.d1');
  sim.run(0.3);
  expect(sim.fighter.form()).toBe('suit');
});

it('draws the pair, then the Suit alone, then the pair again', () => {
  const { sim, tap } = setup();
  const view = fnj.createPresenter({ def: fnj, store: sim.store, events: sim.events, tuning: sim.motor.baseTuning });
  const shown = () => ['F', 'J', 'Suit'].filter((name) => view.root.getObjectByName(name)!.visible).join();
  const run = (seconds: number) => { for (let i = 0; i < seconds * 60; i++) { sim.step(); view.update(sim.motor.interpolate(1), 1 / 60); } };
  run(0.1);
  expect(shown()).toBe('F,J');
  tap('ability.d4');
  run(0.5);
  expect(shown()).toBe('F,J');
  run(0.4);
  expect(shown()).toBe('J'); // swallowed
  run(1);
  expect(shown()).toBe('Suit');
  expect(view.root.getObjectByName('Suit')!.scale.y).toBeCloseTo(2.9 / 1.8, 0);
  tap('ability.d4');
  run(1);
  expect(shown()).toBe('F,J');
  expect(view.root.getObjectByName('F')!.position.distanceTo(sim.fighter.position)).toBeLessThan(0.1);
  // A remote player's form alone is enough.
  view.setRemoteForm!('suit');
  run(0.1);
  expect(shown()).toBe('Suit');
  view.setRemoteForm!(null);
  run(0.1);
  expect(shown()).toBe('F,J');
  view.dispose();
});
