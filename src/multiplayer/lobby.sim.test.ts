import RAPIER from '@dimforge/rapier3d-compat';
import { InstancedBufferGeometry, InstancedMesh, Mesh, Quaternion, Scene, Vector3 } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { CombatWorld } from '../combat/CombatWorld';
import { TrainingDummy } from '../combat/dummy/TrainingDummy';
import { registerCommonSections } from '../config/sections';
import { TuningStore } from '../config/TuningStore';
import { SIM_DT } from '../core/constants';
import { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/events';
import { fourAvatar } from '../fighters/4v4t4r/definition';
import { jchrist } from '../fighters/jchrist/definition';
import { spidass } from '../fighters/spidass/definition';
import { CharacterBody } from '../physics/CharacterBody';
import { Layer } from '../physics/collisionGroups';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { RemoteCapsule } from '../physics/RemoteCapsule';
import { rememberLook, type EffectEvent } from './effectProtocol';
import { DUMMY_IDS } from './dummyProtocol';
import { decodeLobbyUpdate, UPDATE_INTERVAL_MS } from './protocol';
import { RemoteFighters } from './RemoteFighters';
import { SharedPractice } from './SharedPractice';

const dimensions = { radius: 0.4, lowHeight: 1, standingHeight: 2 };
const collision = { maxWalkableSlope: 50, stepHeight: 0.35, snapDistance: 0.3 };

beforeAll(() => RAPIER.init());

it('blocks a local fighter at a remote capsule and clears the obstacle when it leaves', () => {
  const physics = new PhysicsWorld();
  const fighter = new CharacterBody(physics, dimensions, collision, true);
  const capsule = new RemoteCapsule(physics, new Vector3(3, 0, 0), dimensions.radius, dimensions.standingHeight);
  physics.step();
  fighter.move(new Vector3(5, 0, 0), false, false);
  expect(fighter.position.x).toBeCloseTo(2.18, 1);
  capsule.update(new Vector3(3, 0, 3), dimensions.radius, dimensions.lowHeight);
  physics.step();
  fighter.move(new Vector3(2, 0, 0), false, false);
  expect(fighter.position.x).toBeGreaterThan(4);
  capsule.update(new Vector3(6, 0, 0), dimensions.radius, dimensions.standingHeight);
  physics.step();
  capsule.dispose();
  physics.step();
  fighter.move(new Vector3(4, 0, 0), false, false);
  expect(fighter.position.x).toBeGreaterThan(8);
});

function practiceWorld() {
  const physics = new PhysicsWorld();
  physics.addBox(new Vector3(0, -1, 0), new Vector3(64, 2, 64), new Quaternion(), Layer.WORLD);
  physics.step();
  const events = new EventBus<GameEvents>();
  const tuning = registerCommonSections(new TuningStore(), { debugUrl: false });
  const combat = new CombatWorld(tuning.combat, events);
  const dummies = DUMMY_IDS.map((id, index) => {
    const dummy = new TrainingDummy(physics, collision, tuning.combat, events, {
      position: [index * 8, 0, 0], yawDeg: 0, circleRadius: index === 1 ? 3 : undefined,
    }, { id });
    combat.add(dummy);
    return dummy;
  }) as [TrainingDummy, TrainingDummy, TrainingDummy];
  let allyEnabled = true;
  const practice = new SharedPractice(dummies, combat, () => allyEnabled, (enabled) => { allyEnabled = enabled; });
  return { dummies, practice };
}

it('applies either client’s damage to the shared dummy and hands off its position', () => {
  const first = practiceWorld();
  const second = practiceWorld();
  const [ownerDummy, ownerRunner] = first.dummies;
  const [peerDummy, peerRunner] = second.dummies;
  second.practice.setFollowing((command) => {
    const update = decodeLobbyUpdate(JSON.stringify({ commands: [command] }));
    expect(update?.commands).toHaveLength(1);
    first.practice.apply(update!.commands![0]!);
  });

  ownerDummy.percent = 20;
  peerDummy.percent = 15;
  peerDummy.launch(new Vector3(5, 3, 0), 0.3, 0);
  for (let i = 0; i < 15; i++) first.practice.tick(SIM_DT);
  const update = decodeLobbyUpdate(JSON.stringify({ practice: first.practice.capture() }));
  expect(update?.practice).toBeDefined();
  second.practice.receive(update!.practice!);
  expect(peerDummy.percent).toBe(35);
  expect(peerDummy.position.toArray()).toEqual(ownerDummy.position.toArray());

  for (let i = 0; i < 15; i++) first.practice.tick(SIM_DT);
  second.practice.receive(first.practice.capture());
  second.practice.tick(UPDATE_INTERVAL_MS / 1000);
  expect(peerRunner.position.toArray()).toEqual(ownerRunner.position.toArray());
  second.practice.setFollowing(null);
  second.practice.tick(SIM_DT);
  expect(peerRunner.position.distanceTo(ownerRunner.position)).toBeGreaterThan(0);
  second.practice.apply({ type: 'reset' });
  expect(peerDummy.percent).toBe(0);
});

it('decodes remote ability events and rejects malformed effect geometry', () => {
  const effects = [{ type: 'ability:used', payload: { ability: 'spidass.electricWeb', x: 3, y: 1, z: 0 } }];
  expect(decodeLobbyUpdate(JSON.stringify({ effects }))?.effects).toEqual(effects);
  expect(decodeLobbyUpdate(JSON.stringify({
    effects: [{ type: 'combat:explosion', payload: { x: 0, y: 0, z: 0, radius: -3 } }],
  }))).toBeNull();
});

it('draws a peer’s electric web on its presenter and removes its scene objects when the peer leaves', () => {
  const physics = new PhysicsWorld();
  const scene = new Scene();
  const { vfx } = registerCommonSections(new TuningStore(), { debugUrl: false });
  const remotes = new RemoteFighters(scene, physics, vfx, [spidass]);
  remotes.receive({
    id: 'peer',
    state: {
      fighter: 'spidass', form: null, position: [0, 0, 0], velocity: [0, 0, 0], yaw: 0,
      pose: 'idle', state: 'ground', progress: 0, grounded: true, attach: null, aim: [0, 0, -1],
      radius: 0.4, height: 2.05,
    },
  });
  const visibleInstances = () => {
    let count = 0;
    scene.traverseVisible((object) => {
      if (object instanceof InstancedMesh) count += object.count;
    });
    return count;
  };
  const before = visibleInstances();
  remotes.effect('peer', {
    type: 'ability:used',
    payload: { ability: 'spidass.electricWeb', hand: 'R', x: 0, y: 1, z: -6, duration: 0.1 },
  });
  remotes.update(0.12);
  expect(visibleInstances()).toBeGreaterThan(before);
  remotes.remove('peer');
  expect(scene.children).toHaveLength(0);
});

it('draws the reworked Avatar fire ring and a negative-diagonal wind slash', () => {
  const physics = new PhysicsWorld();
  const scene = new Scene();
  const { vfx } = registerCommonSections(new TuningStore(), { debugUrl: false });
  const remotes = new RemoteFighters(scene, physics, vfx, [fourAvatar]);
  remotes.receive({
    id: 'avatar',
    state: {
      fighter: fourAvatar.id, form: null, position: [0, 0, 0], velocity: [0, 0, 0], yaw: 0,
      pose: 'idle', state: 'ground', progress: 0, grounded: true, attach: null, aim: [0, 0, -1],
      radius: fourAvatar.body.radius, height: fourAvatar.body.standingHeight,
    },
  });
  const update = decodeLobbyUpdate(JSON.stringify({ effects: [
    { type: 'ability:ring', payload: {
      x: 0, y: 0, z: 0, start: 1, reach: 6, duration: 0.5, width: 1, height: 1, grain: 1,
    } },
    { type: 'shot', serial: 1, kind: {
      id: '4v4t4r.slash', radius: 0.3, look: 'hidden', gravity: 0, straightTime: 1, lifetime: 1, splat: false,
    }, position: [0, 1, 0], velocity: [0, 0, -10], power: -1 },
  ] }));
  const [ring, blade] = update?.effects ?? [];
  expect(ring?.type).toBe('ability:ring');
  expect(blade).toMatchObject({ type: 'shot', power: -1 });
  if (ring?.type !== 'ability:ring' || blade?.type !== 'shot') throw new Error('Expected presentation effects');
  remotes.effect('avatar', ring);
  remotes.projectile('avatar', blade.kind.id, {
    kind: { ...blade.kind, id: 'remote:4v4t4r.slash', hit: null },
    alive: true, serial: 1, age: 0.1, power: blade.power, ownerId: 'avatar',
    position: new Vector3(...blade.position), previous: new Vector3(...blade.position),
    velocity: new Vector3(...blade.velocity),
  });
  remotes.update(0.1);
  let blades = 0;
  let particles = 0;
  scene.traverseVisible((object) => {
    if (object instanceof InstancedMesh) blades += object.count;
    if (object instanceof Mesh && object.geometry instanceof InstancedBufferGeometry) {
      particles += object.geometry.instanceCount;
    }
  });
  expect(blades).toBe(1);
  expect(particles).toBeGreaterThan(0);
  remotes.clear();
});

it('restores a spinning sword for a late joiner and removes it on stow or disconnect', () => {
  const scene = new Scene();
  const { vfx } = registerCommonSections(new TuningStore(), { debugUrl: false });
  const remotes = new RemoteFighters(scene, new PhysicsWorld(), vfx, [jchrist]);
  const sword = (variant: string): EffectEvent => ({
    type: 'ability:used', payload: { ability: 'jchrist.sword', variant },
  });
  const look = rememberLook(rememberLook([], sword('draw')), sword('spin'));
  expect(look).toEqual([sword('spin')]);
  remotes.receive({
    id: 'peer', look,
    state: {
      fighter: jchrist.id, form: null, position: [0, 0, 0], velocity: [0, 0, 0], yaw: 0,
      pose: 'idle', state: 'ground', progress: 0, grounded: true, attach: null, aim: [0, 0, -1],
      radius: jchrist.body.radius, height: jchrist.body.standingHeight,
    },
  });
  remotes.update(0.2);
  const blade = scene.getObjectByName('Holy Sword')!;
  expect(blade.visible).toBe(true);
  const orientation = blade.getWorldQuaternion(new Quaternion());
  remotes.update(0.1);
  expect(orientation.angleTo(blade.getWorldQuaternion(new Quaternion()))).toBeGreaterThan(0.5);
  remotes.effect('peer', sword('ready'));
  remotes.update(0.2);
  expect(blade.visible).toBe(true);
  const shaft = scene.getObjectByName('Cross shaft') as Mesh;
  const full = shaft.scale.y;
  remotes.effect('peer', sword('stow'));
  remotes.update(0.2);
  expect(shaft.scale.y).toBeLessThan(full);
  expect(shaft.scale.y).toBeGreaterThan(1.6 / 3);
  remotes.update(0.35);
  expect(blade.visible).toBe(false);
  expect(shaft.scale.y).toBeCloseTo(1.6 / 3);
  remotes.remove('peer');
  expect(scene.children).toHaveLength(0);
});
