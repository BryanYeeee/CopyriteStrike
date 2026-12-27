import RAPIER from '@dimforge/rapier3d-compat';
import { SkinnedMesh, Vector3 } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { TrainingDummy } from '../../combat/dummy/TrainingDummy';
import { SIM_DT } from '../../core/constants';
import { box, createSim, testLevel } from '../../movement/testHarness';
import { JOINTS } from '../../presentation/pose';
import { rememberLook, type LobbyEffect } from '../../multiplayer/effectProtocol';
import { jchrist } from '../jchrist/definition';
import { findFighter } from '../registry';
import { PAIRS } from './arsenal/pairs';
import { fnj } from './definition';
import { follow } from './duo/formation';

beforeAll(async () => { await RAPIER.init(); });

function setup(distance = 1.2, wall = false, teamId = 'enemy') {
  const sim = createSim({ def: fnj, level: testLevel(wall ? [box([0, 1, -0.65], [6, 2, 0.1])] : []) });
  sim.place(0, 0, 0);
  const dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events,
    { position: [0, 0, -distance], yawDeg: 180 }, { id: 'dummy', teamId });
  sim.combat.add(dummy);
  const hits: string[] = [];
  sim.events.on('combat:hit', e => hits.push(e.ability));
  function tap(code: string) {
    sim.input.press(code);
    sim.step();
    sim.input.release(code);
    sim.step();
  }
  const partner = () => sim.motor.snapshot.attachPoint?.clone()
    ?? follow(sim.fighter.position, sim.fighter.facingYaw, new Vector3());
  const present = () => {
    const view = fnj.createPresenter({ def: fnj, store: sim.store, events: sim.events, tuning: sim.motor.baseTuning });
    return { view, draw: () => view.update(sim.motor.interpolate(1), SIM_DT) };
  };
  return { sim, dummy, hits, tap, partner, present };
}

it('cycles the three pairs on 2 whoever leads, wraps, and resets to the first', () => {
  const { sim, tap, present } = setup();
  const { view } = present();
  let look: LobbyEffect[] = [];
  sim.events.on('ability:used', payload => {
    if (payload.ability === 'fnj.pair') look = rememberLook(look, { type: 'ability:used', payload });
  });
  function equipped(index: number, j: boolean) {
    const pair = PAIRS[index]!;
    expect(view.root.getObjectByName('F')!.getObjectByName(pair.model.name + ' sword')).toBeDefined();
    expect(view.root.getObjectByName('Grass bracelet')?.visible).toBe(index === 0);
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

it('reports the slots that are still to come without letting them act', () => {
  const { sim, tap, hits } = setup();
  for (const slot of ['secondary', 'd3', 'd4'] as const) {
    expect(sim.fighter.abilityStatus(slot)).toMatchObject({ label: '—', active: false, cooldown: 0 });
  }
  for (const code of ['KeyE', 'Digit3', 'Digit4']) tap(code);
  sim.run(0.5);
  expect(hits).toEqual([]);
  expect(sim.fighter.height).toBe(fnj.body.standingHeight);
});

it('holds every sword upright in the palm, swings it forward and returns to guard', () => {
  const { sim, tap, present } = setup();
  const { view, draw } = present();
  function bladeY() {
    const { model } = PAIRS.find((p) => p.sword === sim.fighter.abilityStatus('d2')!.label)!;
    const blade = view.root.getObjectByName(model.name + ' sword')!;
    const grip = blade.getWorldPosition(new Vector3());
    expect(grip.distanceTo(view.getSocket('handR', new Vector3()))).toBeLessThan(0.01);
    return new Vector3(0, 1, 0).transformDirection(blade.matrixWorld).y;
  }
  sim.run(0.5, draw);
  for (let i = 0; i < 3; i++) {
    expect(bladeY()).toBeGreaterThan(0.995);
    tap('Digit2');
    draw();
  }
  tap('KeyQ');
  sim.run(0.15, draw);
  expect(Math.abs(bladeY())).toBeLessThan(0.35);
  sim.run(0.7, draw);
  expect(bladeY()).toBeGreaterThan(0.995);
  sim.hold('sprintDodge', 'move.forward');
  sim.run(0.7, draw);
  expect(bladeY()).toBeGreaterThan(0.98);
  sim.hold('jump');
  sim.run(0.3, draw);
  expect(bladeY()).toBeGreaterThan(0.98);
  view.dispose();
});

it('starts at JC height with J behind the right elbow', () => {
  expect(findFighter('fnj')).toBe(fnj);
  const { sim, partner } = setup();
  expect(sim.fighter.height).toBe(jchrist.body.standingHeight);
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
    if (j) { tap('Digit1'); sim.run(0.5); }
    expect(sim.fighter.height).toBeCloseTo(j ? 1.24 : 2);
    expect(sim.fighter.abilityStatus('primary')?.label).toBe(j ? 'Punch' : 'Slash');
    const slot = partner();
    const pair = j ? ['fnj.punch', 'fnj.slash'] : ['fnj.slash', 'fnj.punch'];
    tap('KeyQ');
    expect(hits).toHaveLength(0);
    sim.run(0.29);
    expect(hits).toEqual(pair.slice(0, 1));
    sim.run(0.5);
    expect(hits).toEqual(pair);
    expect(dummy.percent).toBe(11);
    for (let i = 0; i < 4; i++) {
      tap('KeyQ');
      sim.run(0.8, () => expect(partner().distanceTo(slot)).toBeLessThan(0.01));
    }
    expect(hits).toHaveLength(10);
  });
}

it('spares allies, respects cover and whiffs out of range', () => {
  for (const { sim, hits } of [setup(1.2, true), setup(1.2, false, 'player'), setup(7)]) {
    sim.hold('ability.primary');
    sim.run(1.5);
    expect(hits).toHaveLength(0);
  }
});

it('gives the elastic punch extra reach, cancels on launch and restores F on respawn', () => {
  const { sim, tap, hits } = setup(3.4);
  tap('Digit1');
  tap('KeyQ');
  sim.run(1.25);
  expect(hits).toEqual(['fnj.punch']);
  tap('KeyQ');
  sim.fighter.launch(new Vector3(), 0.4, 0);
  sim.run(0.6);
  expect(hits).toHaveLength(1);
  sim.fighter.respawn();
  expect(sim.fighter.height).toBe(2);
  expect(sim.fighter.form()).toBeNull();
  expect(sim.motor.snapshot.attachPoint).toBeNull();
});

it('renders both partners through a switch, a strike and a reset', () => {
  const { sim, tap, present } = setup();
  const { view, draw } = present();
  draw();
  const hand = new Vector3();
  const f = view.getSocket('chest', hand).y;
  tap('Digit1');
  sim.run(0.21, draw);
  const midway = view.getSocket('chest', hand).clone();
  expect(Math.hypot(midway.x, midway.z)).toBeGreaterThan(0.45);
  sim.run(0.32, draw);
  expect(Math.abs(view.getSocket('chest', hand).x)).toBeLessThan(0.1);
  expect(view.getSocket('chest', hand).y).toBeLessThan(f);
  tap('KeyQ');
  sim.run(0.13, draw);
  expect(view.getSocket('handR', hand).z).toBeLessThan(-0.5);
  sim.fighter.respawn();
  sim.run(0.4, draw);
  expect(view.getSocket('chest', hand).y).toBeCloseTo(f, 1);
  view.dispose();
  fnj.createPortraitSubject(2).dispose();
});

it('grows J’s fist during the windup, before the arm extends, and relaxes on interruption', () => {
  const { sim, tap, present } = setup();
  const { view, draw } = present();
  const mesh = view.root.getObjectByName('J')!.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh;
  const hand = mesh.skeleton.bones[JOINTS.indexOf('handR')]!;
  const arm = mesh.skeleton.bones[JOINTS.indexOf('foreArmR')]!;
  tap('KeyQ');
  sim.run(0.12, draw);
  const partial = hand.scale.x;
  expect(partial).toBeGreaterThan(1);
  sim.run(0.14, draw);
  expect(hand.scale.x).toBeGreaterThan(partial);
  expect(arm.scale.y).toBe(1);
  sim.fighter.launch(new Vector3(), 0.4, 0);
  sim.run(0.1, draw);
  expect(hand.scale.x).toBe(1);
  view.dispose();
});

it('winds up immediately, releases after the opener and queues switching until both hit', () => {
  const { sim, tap, hits } = setup();
  const moves: string[] = [];
  sim.events.on('ability:used', e => moves.push(e.ability));
  tap('KeyQ');
  sim.run(0.2);
  tap('Digit1');
  expect(moves).toEqual(['fnj.slash', 'fnj.windup']);
  expect(hits).toEqual(['fnj.slash']);
  sim.run(0.14);
  expect(moves).toEqual(['fnj.slash', 'fnj.windup', 'fnj.punch']);
  expect(sim.fighter.form()).toBeNull();
  sim.run(0.16);
  expect(hits).toHaveLength(2);
  expect(sim.fighter.form()).toBe('j');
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
  const moves: string[] = [];
  sim.events.on('ability:used', e => moves.push(e.ability));
  tap('KeyQ');
  sim.run(0.17);
  sim.fighter.launch(new Vector3(), 0.4, 0);
  sim.run(0.65);
  expect(moves).toEqual(['fnj.slash', 'fnj.windup', 'fnj.cancel']);
  expect(hits).toEqual(['fnj.slash']);
});
