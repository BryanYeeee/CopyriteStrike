import RAPIER from '@dimforge/rapier3d-compat';
import { SkinnedMesh, Vector3 } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { TrainingDummy } from '../../combat/dummy/TrainingDummy';
import { SIM_DT } from '../../core/constants';
import { box, createSim, testLevel } from '../../movement/testHarness';
import { JOINTS } from '../../presentation/pose';
import { rememberLook, type LobbyEffect } from '../../multiplayer/effectProtocol';
import { fourAvatar } from '../4v4t4r/definition';
import { jchrist } from '../jchrist/definition';
import { findFighter } from '../registry';
import { fnj } from './definition';
import { follow } from './formation';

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
  function flank() {
    sim.hold('ability.primary');
    sim.run(1.2);
    sim.releaseAll();
    sim.run(0.5);
    expect(partner().z).toBeLessThan(dummy.position.z);
  }
  return { sim, dummy, hits, tap, partner, flank };
}

it('cycles four swords on 2 only while F leads, keeps the equipped blade on swap and resets to gold', () => {
  const { sim, tap } = setup();
  const view = fnj.createPresenter({ def: fnj, store: sim.store, events: sim.events, tuning: sim.motor.baseTuning });
  let look: LobbyEffect[] = [];
  sim.events.on('ability:used', payload => {
    if (payload.ability === 'fnj.sword') look = rememberLook(look, { type: 'ability:used', payload });
  });
  function equipped(name: string) {
    expect(view.root.getObjectByName('F')!.getObjectByName(name + ' sword')).toBeDefined();
    expect(view.root.getObjectByName('Grass bracelet')?.visible).toBe(name === 'Green');
    expect(sim.fighter.abilityStatus('d2')?.label).toBe(name + ' sword');
  }
  equipped('Gold');
  sim.hold('ability.d2');
  sim.run(0.5);
  sim.releaseAll();
  sim.step();
  equipped('Green');
  tap('Digit1');
  sim.run(0.5);
  expect(sim.fighter.abilityStatus('d2')?.label).toBe('Gold form');
  expect(view.root.getObjectByName('Grass bracelet')?.visible).toBe(true);
  tap('Digit2');
  tap('Digit1');
  sim.run(0.5);
  equipped('Green');
  for (const name of ['Red', 'Purple', 'Gold', 'Green']) {
    tap('Digit2');
    equipped(name);
    expect(look).toEqual([{ type: 'ability:used', payload: { ability: 'fnj.sword', variant: name } }]);
  }
  sim.fighter.respawn();
  equipped('Gold');
  expect(look).toEqual([{ type: 'ability:used', payload: { ability: 'fnj.sword', variant: 'Gold' } }]);
  view.dispose();
});

it('cycles J into a blue form at 4V4T4R height, keeps it as partner and resets to gold', () => {
  const { sim, tap, hits } = setup();
  const view = fnj.createPresenter({ def: fnj, store: sim.store, events: sim.events, tuning: sim.motor.baseTuning });
  const draw = () => view.update(sim.motor.interpolate(1), SIM_DT);
  const j = () => view.root.getObjectByName('J')!;
  const joint = (name: typeof JOINTS[number]) => {
    const mesh = j().getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh;
    return mesh.skeleton.bones[JOINTS.indexOf(name)]!;
  };
  const position = (name: typeof JOINTS[number]) => joint(name).getWorldPosition(new Vector3());
  const goldHip = joint('hips').position.y;
  const goldShoulder = joint('upperArmR').position.x;
  const gold = j().scale.x;
  let look: LobbyEffect[] = [];
  sim.events.on('ability:used', payload => { look = rememberLook(look, { type: 'ability:used', payload }); });
  tap('Digit1');
  sim.run(0.5, draw);
  sim.hold('ability.d2');
  sim.run(0.5, draw);
  sim.releaseAll();
  sim.step();
  expect(sim.fighter.height).toBeCloseTo(fourAvatar.body.standingHeight);
  expect(sim.fighter.abilityStatus('d2')?.label).toBe('Blue form');
  expect(j().scale.x / gold).toBeCloseTo(fourAvatar.body.standingHeight / 1.24);
  expect(joint('hips').position.y).toBeGreaterThan(goldHip * 1.4);
  expect(joint('upperArmR').position.x).toBeLessThan(goldShoulder * 0.8);
  // The forward lean and bent knees keep the hands low and feet grounded.
  expect(position('head').z).toBeLessThan(position('hips').z - 0.15);
  expect(position('handR').y).toBeLessThan(position('hips').y);
  expect(position('shinR').z).toBeLessThan(position('footR').z - 0.12);
  expect(position('footR').y - sim.fighter.position.y).toBeCloseTo(0.052, 2);
  expect(look).toContainEqual({ type: 'ability:used', payload: { ability: 'fnj.form', variant: 'blue' } });
  tap('KeyQ');
  sim.run(0.8, draw);
  expect(hits).toEqual(['fnj.punch', 'fnj.slash']);
  tap('Digit1');
  sim.run(0.5, draw);
  expect(sim.fighter.height).toBe(fnj.body.standingHeight);
  expect(j().scale.x).toBeGreaterThan(gold);
  tap('KeyQ');
  sim.run(0.8, draw);
  expect(hits.slice(2)).toEqual(['fnj.slash', 'fnj.punch']);
  tap('Digit1');
  sim.run(0.5, draw);
  expect(sim.fighter.height).toBeCloseTo(fourAvatar.body.standingHeight);
  tap('Digit2');
  sim.run(0.5, draw);
  expect(sim.fighter.height).toBeCloseTo(1.24);
  expect(j().scale.x).toBeCloseTo(gold);
  tap('Digit2');
  sim.fighter.respawn();
  sim.run(0.5, draw);
  expect(j().scale.x).toBeCloseTo(gold);
  expect(sim.fighter.form()).toBeNull();
  view.dispose();
});

it('keeps J small when a ceiling blocks the blue form', () => {
  const sim = createSim({ def: fnj, level: testLevel([box([0, 2.25, 0], [8, 0.2, 8])]) });
  sim.place(0, 0, 0);
  sim.hold('ability.d1');
  sim.run(0.6);
  sim.hold('ability.d2');
  sim.run(0.2);
  expect(sim.fighter.height).toBeCloseTo(1.24);
  expect(sim.fighter.abilityStatus('d2')?.label).toBe('Gold form');
});

it('holds every sword upright in the palm, swings it forward and returns to guard', () => {
  const { sim, tap } = setup();
  const view = fnj.createPresenter({ def: fnj, store: sim.store, events: sim.events, tuning: sim.motor.baseTuning });
  const draw = () => view.update(sim.motor.interpolate(1), SIM_DT);
  function bladeY() {
    const blade = view.root.getObjectByName(sim.fighter.abilityStatus('d2')!.label)!;
    const grip = blade.getWorldPosition(new Vector3());
    expect(grip.distanceTo(view.getSocket('handR', new Vector3()))).toBeLessThan(0.01);
    return new Vector3(0, 1, 0).transformDirection(blade.matrixWorld).y;
  }
  sim.run(0.5, draw);
  for (let i = 0; i < 4; i++) {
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

it('starts at JC height with J behind the right elbow, and ignores E before contact', () => {
  expect(findFighter('fnj')).toBe(fnj);
  const { sim, tap, partner } = setup();
  expect(sim.fighter.height).toBe(jchrist.body.standingHeight);
  tap('KeyE');
  sim.run(0.6);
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
  it(`circles on the second Q against the same enemy with ${j ? 'J' : 'F'} leading`, () => {
    const { sim, dummy, tap, hits, partner } = setup();
    if (j) { tap('Digit1'); sim.run(0.5); }
    expect(sim.fighter.height).toBeCloseTo(j ? 1.24 : 2);
    expect(sim.fighter.abilityStatus('primary')?.label).toBe(j ? 'Punch' : 'Slash');
    tap('KeyQ');
    expect(hits).toHaveLength(0);
    sim.run(0.29);
    expect(hits).toEqual([j ? 'fnj.punch' : 'fnj.slash']);
    sim.run(0.5);
    expect(hits).toEqual(j ? ['fnj.punch', 'fnj.slash'] : ['fnj.slash', 'fnj.punch']);
    expect(dummy.percent).toBe(11);
    expect(sim.fighter.abilityStatus('secondary')).toBeNull();
    tap('KeyE');
    sim.run(0.55);
    expect(partner().z).toBeGreaterThan(0);
    tap('KeyQ');
    sim.run(0.1);
    expect(partner().z).toBeGreaterThan(0);
    sim.run(0.2);
    expect(partner().x).toBeGreaterThan(1);
    sim.run(0.45);
    expect(partner().z).toBeLessThan(dummy.position.z);
    expect(partner().x).toBeCloseTo(0);
    tap('KeyE');
    sim.run(0.55);
    expect(partner().z).toBeLessThan(dummy.position.z);
    tap('KeyQ');
    sim.run(0.5);
    expect(hits).toHaveLength(6);
    expect(dummy.velocity.z).toBeGreaterThan(0);
  });
}

it('can trigger on the partner’s second punch when the leader is out of reach', () => {
  const { sim, dummy, tap, hits, partner } = setup(2.9);
  tap('KeyQ');
  sim.run(0.8);
  tap('KeyQ');
  sim.run(0.35);
  expect(hits).toEqual(['fnj.punch']);
  expect(partner().z).toBeGreaterThan(0);
  sim.run(0.8);
  expect(hits).toEqual(['fnj.punch', 'fnj.punch']);
  expect(partner().z).toBeLessThan(dummy.position.z);
});

it('starts a fresh count on a different enemy and after the hit window expires', () => {
  const { sim, dummy, tap, partner } = setup();
  tap('KeyQ');
  sim.run(0.8);
  const other = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events,
    { position: [0, 0, -1], yawDeg: 180 }, { id: 'other', teamId: 'enemy' });
  sim.combat.add(other);
  tap('KeyQ');
  sim.run(1);
  expect(dummy.percent).toBe(11);
  expect(other.percent).toBe(11);
  expect(partner().z).toBeGreaterThan(0);
  sim.run(4);
  tap('KeyQ');
  sim.run(1);
  expect(partner().z).toBeGreaterThan(0);
  tap('KeyQ');
  sim.run(1);
  expect(partner().z).toBeLessThan(other.position.z);
});

it('tracks a launched enemy, then reforms on reset, loss or timeout', () => {
  const { sim, dummy, tap, partner, flank } = setup();
  tap('KeyQ');
  sim.run(0.7);
  tap('KeyQ');
  sim.run(0.8, () => dummy.tick(SIM_DT));
  expect(partner().z).toBeLessThan(dummy.position.z);
  dummy.reset();
  sim.step();
  expect(partner().z).toBeLessThan(0);
  sim.run(0.6);
  expect(partner().z).toBeGreaterThan(0);
  flank();
  sim.run(4.1);
  expect(partner().z).toBeGreaterThan(0);
  flank();
  sim.combat.remove(dummy);
  sim.run(0.5);
  expect(partner().z).toBeGreaterThan(0);
});

for (const j of [false, true]) {
  it(`runs ${j ? 'F' : 'J'} back from a flank when the leader sprints out of range`, () => {
    const { sim, tap, partner, dummy, flank } = setup();
    const view = fnj.createPresenter({ def: fnj, store: sim.store, events: sim.events, tuning: sim.motor.baseTuning });
    const actor = view.root.getObjectByName(j ? 'F' : 'J')!;
    const draw = () => view.update(sim.motor.interpolate(1), SIM_DT);
    if (j) { tap('Digit1'); sim.run(0.5, draw); }
    flank();
    sim.run(0.6, draw);
    const last = partner(), rendered = actor.position.clone();
    sim.look.yaw = Math.PI;
    sim.hold('move.forward', 'sprintDodge');
    let ranBack = false;
    sim.run(3, () => {
      draw();
      const next = partner();
      expect(next.distanceTo(last)).toBeLessThan(0.5);
      expect(actor.position.distanceTo(rendered)).toBeLessThan(0.5);
      if (sim.fighter.position.distanceTo(dummy.position) > 10.5 && next.distanceTo(sim.fighter.position) > 5) {
        expect(next.z).toBeGreaterThan(last.z);
        ranBack = true;
      }
      last.copy(next);
      rendered.copy(actor.position);
    });
    expect(ranBack).toBe(true);
    expect(sim.speed()).toBeGreaterThan(10);
    expect(sim.motor.snapshot.attachPoint).toBeNull();
    expect(actor.position.distanceTo(follow(sim.fighter.position, sim.fighter.facingYaw, last))).toBeLessThan(0.01);
    view.dispose();
  });
}

it('spares allies, respects cover and never unlocks a flank from a miss', () => {
  for (const { sim, partner, hits } of [setup(1.2, true), setup(1.2, false, 'player'), setup(7)]) {
    sim.hold('ability.primary');
    sim.run(1.5);
    expect(hits).toHaveLength(0);
    expect(partner().z).toBeGreaterThan(0);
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
  const { sim, tap } = setup();
  const view = fnj.createPresenter({ def: fnj, store: sim.store, events: sim.events, tuning: sim.motor.baseTuning });
  const draw = () => view.update(sim.motor.interpolate(1), SIM_DT);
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
  const { sim, tap } = setup();
  const view = fnj.createPresenter({ def: fnj, store: sim.store, events: sim.events, tuning: sim.motor.baseTuning });
  const draw = () => view.update(sim.motor.interpolate(1), SIM_DT);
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
  const { sim, tap } = setup();
  const view = fnj.createPresenter({ def: fnj, store: sim.store, events: sim.events, tuning: sim.motor.baseTuning });
  const f = view.root.getObjectByName('F')!, j = view.root.getObjectByName('J')!;
  const draw = () => view.update(sim.motor.interpolate(1), SIM_DT);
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

for (const j of [false, true]) {
  it(`moves ${j ? 'F' : 'J'} around the far side after each assist and hits from the new position`, () => {
    const { sim, dummy, tap, partner, hits, flank } = setup();
    if (j) { tap('Digit1'); sim.run(0.5); }
    flank();
    const rear = partner();
    let last = rear;
    for (let attack = 0; attack < 3; attack++) {
      tap('KeyQ');
      sim.run(0.4);
      expect(partner().distanceTo(last)).toBeCloseTo(0);
      sim.run(0.05);
      expect(hits).toHaveLength(6 + 2 * attack);
      expect(dummy.velocity.x * last.x).toBeLessThanOrEqual(1e-6);
      sim.run(0.55, () => {
        const next = partner();
        expect(next.distanceTo(last)).toBeLessThan(0.18);
        expect(next.distanceTo(dummy.position)).toBeCloseTo(rear.distanceTo(dummy.position));
        expect(next.z).toBeLessThan(dummy.position.z);
        last = next;
      });
      if (attack === 0) expect(last.x).toBeLessThan(-1);
      if (attack === 1) expect(last.x).toBeGreaterThan(1);
    }
    expect(partner().distanceTo(rear)).toBeCloseTo(0);
  });
}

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
