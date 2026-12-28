import RAPIER from '@dimforge/rapier3d-compat';
import { SkinnedMesh, Vector3 } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { TrainingDummy } from '../../combat/dummy/TrainingDummy';
import { SIM_DT } from '../../core/constants';
import { box, createSim, testLevel } from '../../movement/testHarness';
import { JOINTS } from '../../presentation/pose';
import { rememberLook, type LobbyEffect } from '../../multiplayer/effectProtocol';
import { findFighter } from '../registry';
import { PAIRS } from './arsenal/pairs';
import { fnj } from './definition';
import { F_HEIGHT, J_BODY } from './duo/formation';

beforeAll(async () => { await RAPIER.init(); });

function setup(distance = 1.2, wall = false, teamId = 'enemy') {
  const sim = createSim({ def: fnj, level: testLevel(wall ? [box([0, 1, -0.65], [6, 2, 0.1])] : []) });
  sim.place(0, 0, 0);
  const dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events,
    { position: [0, 0, -distance], yawDeg: 180 }, { id: 'dummy', teamId });
  sim.combat.add(dummy);
  const hits: string[] = [];
  sim.events.on('combat:hit', e => { if (e.ability !== 'curse' && e.ability !== 'fnj.orbit') hits.push(e.ability); });
  function tap(code: string) {
    sim.input.press(code);
    sim.step();
    sim.input.release(code);
    sim.step();
  }
  const partner = () => sim.motor.snapshot.attachPoint!.clone();
  const present = () => {
    const view = fnj.createPresenter({ def: fnj, store: sim.store, events: sim.events, tuning: sim.motor.baseTuning });
    return { view, draw: () => view.update(sim.motor.interpolate(1), SIM_DT) };
  };
  return { sim, dummy, hits, tap, partner, present };
}

it('cycles the three pairs on 2 whoever leads, wraps, and resets to the first', () => {
  const { sim, tap, present } = setup();
  const { view, draw } = present();
  let look: LobbyEffect[] = [];
  sim.events.on('ability:used', payload => {
    if (payload.ability === 'fnj.pair') look = rememberLook(look, { type: 'ability:used', payload });
  });
  function equipped(index: number, j: boolean) {
    const pair = PAIRS[index]!;
    // Once his hands have caught up: one sword out, the others in the backpack or round his arm.
    sim.run(0.7, draw);
    const f = view.root.getObjectByName('F')!;
    expect(f.getObjectByName(pair.model.name + ' sword')).toBeDefined();
    expect(f.getObjectByName('Grass bracelet')?.visible).toBe(index !== 0);
    for (const stowed of [1, 2]) expect(f.getObjectByName(PAIRS[stowed]!.model.name + ' hilt')!.parent!.visible).toBe(index !== stowed);
    expect(sim.fighter.abilityStatus('d2')?.label).toBe(j ? pair.shape : pair.sword);
  }
  expect(PAIRS.map((p) => p.id)).toEqual(['grass', 'night', 'demon']);
  equipped(0, false);
  for (const j of [false, true]) {
    if (j) { tap('Digit1'); sim.run(0.5); }
    for (const next of [1, 2, 0]) {
      tap('Digit2');
      equipped(next, j);
      expect(look).toEqual([{ type: 'ability:used', payload: { ability: 'fnj.pair', variant: PAIRS[next]!.id } }]);
    }
  }
  tap('Digit2');
  sim.fighter.respawn();
  equipped(0, false);
  expect(look).toEqual([{ type: 'ability:used', payload: { ability: 'fnj.pair', variant: 'grass' } }]);
  view.dispose();
});

it('changes pair once per press while 2 is held', () => {
  const { sim } = setup();
  sim.hold('ability.d2');
  sim.run(0.5);
  expect(sim.fighter.abilityStatus('d2')?.label).toBe(PAIRS[1].sword);
});

it('blocks the next stroke only while the hands swap, and buffers a tap', () => {
  const { sim, tap, hits } = setup();
  const moves: string[] = [];
  sim.events.on('ability:used', e => moves.push(e.ability));
  tap('Digit2');
  tap('KeyQ');
  expect(moves).toEqual(['fnj.pair']);
  sim.run(0.16);
  expect(moves).toContain('fnj.slash');
  sim.run(0.8);
  expect(hits).toEqual(['fnj.slash', 'fnj.punch']);
});

it('holds a swap until the stroke has hit, or the roll is over', () => {
  const { sim, tap, hits } = setup();
  const pair = () => sim.fighter.abilityStatus('d2')?.label;
  tap('KeyQ');
  tap('Digit2');
  expect(hits).toEqual([]);
  expect(pair()).toBe(PAIRS[0].sword);
  sim.run(0.3);
  expect(hits).toEqual(['fnj.slash']);
  expect(pair()).toBe(PAIRS[1].sword);
  sim.run(1);
  sim.hold('move.back');
  sim.run(0.2);
  tap('ShiftLeft');
  sim.run(0.05);
  expect(sim.motor.stateId).toBe('roll');
  tap('Digit2');
  expect(pair()).toBe(PAIRS[1].sword);
  sim.run(1);
  expect(pair()).toBe(PAIRS[2].sword);
});

it('gives 4 to whoever leads: the Suit or Blue Form', () => {
  const { sim, tap } = setup();
  expect(sim.fighter.abilityStatus('d4')).toMatchObject({ label: 'Suit', active: false, cooldown: 0 });
  tap('Digit1');
  sim.run(0.5);
  expect(sim.fighter.abilityStatus('d4')).toMatchObject({ label: 'Blue', active: false, cooldown: 0 });
});

it('carries every sword easily, tip up and ahead, swings it forward and returns to guard', () => {
  const { sim, tap, present } = setup();
  const { view, draw } = present();
  function bladeY() {
    const { model } = PAIRS.find((p) => p.sword === sim.fighter.abilityStatus('d2')!.label)!;
    const blade = view.root.getObjectByName(model.name + ' sword')!;
    const grip = blade.getWorldPosition(new Vector3());
    expect(grip.distanceTo(view.getSocket('handR', new Vector3()))).toBeLessThan(0.01);
    return new Vector3(0, 1, 0).transformDirection(blade.matrixWorld).y;
  }
  const guarded = () => {
    expect(bladeY()).toBeGreaterThan(0.5);
    expect(bladeY()).toBeLessThan(0.85);
  };
  sim.run(0.5, draw);
  for (let i = 0; i < 3; i++) {
    guarded();
    tap('Digit2');
    sim.run(0.7, draw); // the hands finish swapping
  }
  tap('KeyQ');
  sim.run(0.15, draw);
  expect(Math.abs(bladeY())).toBeLessThan(0.35);
  sim.run(0.7, draw);
  guarded();
  // Over his shoulder on the run, and never down through the floor.
  sim.hold('sprintDodge', 'move.forward');
  sim.run(0.7, draw);
  expect(bladeY()).toBeGreaterThan(0.4);
  sim.hold('jump');
  sim.run(0.3, draw);
  expect(bladeY()).toBeGreaterThan(0.4);
  view.dispose();
});

it('keeps the blade moving smoothly when one swap interrupts another', () => {
  const { sim, present } = setup(30);
  const { view, draw } = present();
  const was = new Vector3();
  const now = new Vector3();
  let held = '';
  let most = 0;
  const look = () => {
    draw();
    view.root.updateMatrixWorld(true);
    const blade = PAIRS.map((p) => view.root.getObjectByName(p.model.name + ' sword')).find(Boolean)!;
    now.set(0, 1, 0).transformDirection(blade.matrixWorld);
    // The grass blade starts as a stub in his wrist, so it may start pointing anywhere.
    const stub = blade.name !== held && blade.name.startsWith('Green');
    held = blade.name;
    if (was.lengthSq() > 0 && !stub) most = Math.max(most, was.angleTo(now));
    was.copy(now);
  };
  const press = () => { sim.input.press('Digit2'); sim.run(1 / 60, look); sim.input.release('Digit2'); };
  /** The furthest the blade turns in a frame (rad), with a second press `gap` frames after the first. */
  const fastest = (gap: number) => {
    most = 0;
    press();
    if (gap) { sim.run(gap / 60, look); press(); }
    sim.run(0.7, look);
    return most;
  };
  sim.run(0.3, look);
  const plain = Math.max(fastest(0), fastest(0), fastest(0));
  expect(plain).toBeLessThan(0.8);
  // Two presses a go: three goes start from each of the three swords.
  for (const gap of [3, 9, 20]) {
    for (let go = 0; go < 3; go++) expect(fastest(gap), `${gap} frames, go ${go}`).toBeLessThan(plain * 1.4);
  }
  view.dispose();
});

it('has the new sword out for a stroke that comes straight after a swap', () => {
  const { sim, tap, present } = setup();
  const { view, draw } = present();
  sim.run(0.3, draw);
  for (const pair of [PAIRS[1], PAIRS[2], PAIRS[0]]) {
    let hit = false;
    const off = sim.events.on('ability:used', (e) => { if (e.ability === 'fnj.slash') hit = true; });
    tap('Digit2');
    tap('KeyQ');
    for (let i = 0; i < 40 && !hit; i++) sim.run(1 / 60, draw);
    expect(hit).toBe(true);
    sim.run(2 / 60, draw);
    expect(view.root.getObjectByName(pair.model.name + ' sword')).toBeDefined();
    off();
    sim.run(1, draw);
  }
  view.dispose();
});

it('starts at full height with J behind the right elbow', () => {
  expect(findFighter('fnj')).toBe(fnj);
  const { sim, partner } = setup();
  expect(sim.fighter.height).toBe(F_HEIGHT);
  expect(partner().x).toBeGreaterThan(0);
  expect(partner().z).toBeGreaterThan(0);
  sim.look.yaw = Math.PI / 2;
  sim.hold('move.forward');
  sim.run(0.6);
  const offset = partner().sub(sim.fighter.position);
  expect(offset.x).toBeGreaterThan(0);
  expect(offset.z).toBeLessThan(0);
});

for (const j of [false, true]) {
  it(`strikes one-two with ${j ? 'J' : 'F'} leading and never circles, however often it hits`, () => {
    const { sim, dummy, tap, hits, partner } = setup();
    tap(j ? 'Digit1' : 'Digit2'); // on grass J has the ball, and doesn't punch
    sim.run(0.5);
    expect(sim.fighter.height).toBeCloseTo(j ? J_BODY.standingHeight : F_HEIGHT);
    expect(sim.fighter.abilityStatus('primary')?.label).toBe(j ? 'Punch' : 'Slash');
    const offset = () => partner().sub(sim.fighter.position);
    const pair = j ? ['fnj.punch', 'fnj.slash'] : ['fnj.slash', 'fnj.punch'];
    tap('KeyQ');
    expect(hits).toHaveLength(0);
    sim.run(0.15);
    expect(hits).toEqual(pair.slice(0, 1));
    sim.run(0.5);
    expect(hits).toEqual(pair);
    expect(Math.abs(dummy.percent - (j ? 6.5 : 4.5))).toBeLessThan(0.3); // give or take a curse tick
    const slot = offset(); // facing the camera now
    for (let i = 0; i < 4; i++) {
      tap('KeyQ');
      sim.run(0.8, () => expect(offset().distanceTo(slot)).toBeLessThan(0.1));
    }
    expect(hits).toHaveLength(10);
  });
}

it('spares allies, respects cover and whiffs out of range', () => {
  for (const { sim, hits } of [setup(1.2, true), setup(1.2, false, 'player'), setup(60)]) {
    sim.hold('ability.primary');
    sim.run(1.5);
    expect(hits).toHaveLength(0);
  }
});

it('gives the elastic punch extra reach, cancels on launch and restores F on respawn', () => {
  const { sim, tap, hits } = setup(3.4);
  tap('Digit2'); // out of the night sword's reach
  sim.run(0.3);
  tap('Digit1');
  tap('KeyQ');
  sim.run(1.25);
  expect(hits).toEqual(['fnj.punch']);
  tap('KeyQ');
  sim.fighter.launch(new Vector3(), 0.4, 0);
  sim.run(0.6);
  expect(hits).toHaveLength(1);
  sim.fighter.respawn();
  expect(sim.fighter.height).toBe(F_HEIGHT);
  expect(sim.fighter.form()).toBeNull();
});

it('grows J’s fist during the windup, before the arm extends, and relaxes on interruption', () => {
  const { sim, tap, present } = setup();
  const { view, draw } = present();
  const mesh = view.root.getObjectByName('J')!.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh;
  const hand = mesh.skeleton.bones[JOINTS.indexOf('handR')]!;
  const arm = mesh.skeleton.bones[JOINTS.indexOf('foreArmR')]!;
  tap('Digit2');
  sim.run(0.3, draw);
  tap('KeyQ');
  for (let i = 0; i < 30 && !(hand.scale.x > 1); i++) { sim.step(); draw(); }
  const partial = hand.scale.x;
  expect(partial).toBeGreaterThan(1);
  sim.step();
  draw();
  expect(hand.scale.x).toBeGreaterThan(partial);
  expect(arm.scale.y).toBe(1);
  sim.fighter.launch(new Vector3(), 0.4, 0);
  sim.run(0.1, draw);
  expect(hand.scale.x).toBe(1);
  view.dispose();
});

it('faces together at sprint speed and in the air, and frames both around the Tab pivot', () => {
  const { sim, tap, present } = setup();
  const { view, draw } = present();
  const f = view.root.getObjectByName('F')!, j = view.root.getObjectByName('J')!;
  sim.look.yaw = Math.PI / 2;
  sim.hold('sprintDodge', 'move.forward');
  sim.run(0.8, draw);
  expect(sim.speed()).toBeGreaterThan(10);
  expect(j.rotation.y).toBeCloseTo(f.rotation.y);
  sim.hold('jump');
  sim.run(0.25, draw);
  expect(sim.fighter.grounded).toBe(false);
  expect(j.rotation.y).toBeCloseTo(f.rotation.y);
  expect(j.position.y).toBeCloseTo(f.position.y);
  sim.releaseAll();
  sim.run(1, draw);
  for (let i = 0; i < 2; i++) {
    view.update(sim.motor.interpolate(1), SIM_DT, 1);
    expect(f.position.clone().lerp(j.position, 0.5).distanceTo(sim.fighter.position)).toBeCloseTo(0);
    expect(f.position.distanceTo(j.position)).toBeGreaterThan(0.8);
    tap('Digit1');
    sim.run(0.55, draw);
  }
  view.dispose();
});

it('cancels the partner windup if the leader is interrupted before release', () => {
  const { sim, tap, hits } = setup();
  for (let i = 0; i < 2; i++) { tap('Digit2'); sim.run(0.3); }
  const moves: string[] = [];
  sim.events.on('ability:used', e => moves.push(e.ability));
  tap('KeyQ');
  sim.run(0.65);
  sim.fighter.launch(new Vector3(), 0.4, 0);
  sim.run(0.65);
  expect(moves).toEqual(['fnj.slash', 'fnj.cancel']);
  expect(hits).toEqual(['fnj.slash']);
});
