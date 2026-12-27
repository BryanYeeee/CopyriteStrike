import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { TrainingDummy } from '../../../combat/dummy/TrainingDummy';
import { box, createSim, testLevel } from '../../../movement/testHarness';
import type { Solid } from '../../../world/levelTypes';
import { fnj } from '../definition';
import type { Duo } from '../duo/Duo';
import { J_BODY } from '../duo/formation';
import type { Forms } from '../forms/Forms';
import { BLUE_FLIGHT } from './BlueFlight';

beforeAll(async () => { await RAPIER.init(); });

function setup(solids: Solid[] = []) {
  const sim = createSim({ def: fnj, level: testLevel(solids) });
  const module = <T>(id: string) => sim.fighter.abilityModules.find((m) => m.id === id) as unknown as T;
  const duo = module<Duo>('fnj.duo'), { blue } = module<Forms>('fnj.forms');
  const dummies: TrainingDummy[] = [];
  const hits: { target: string; ability: string }[] = [];
  const cues: string[] = [];
  sim.events.on('combat:hit', (e) => hits.push(e));
  sim.events.on('ability:used', (e) => { if (e.ability === 'fnj.blue') cues.push(e.variant!); });
  const run = (seconds: number, each?: () => void) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) { sim.step(); for (const d of dummies) d.tick(1 / 60); each?.(); }
  };
  const tap = (slot: 'd1' | 'd2' | 'd3' | 'd4' | 'primary') => {
    sim.hold(`ability.${slot}`); run(1 / 60); sim.release(`ability.${slot}`);
  };
  const enemy = (id: string, x: number, y: number, z: number) => {
    const d = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events,
      { position: [x, y, z], yawDeg: 180 }, { id, teamId: 'enemy' });
    dummies.push(d);
    sim.combat.add(d);
    return d;
  };
  sim.place(0, 0, 0);
  tap('d1');
  run(0.5);
  return { sim, duo, blue, hits, cues, run, tap, enemy };
}
type Rig = ReturnType<typeof setup>;

function restored({ sim, duo, blue, run }: Rig, jLeads = true) {
  expect(blue.phase).toBe('off');
  expect(sim.fighter.cameraScale()).toBe(1);
  run(1);
  expect(duo.jLeads).toBe(jLeads);
  expect(sim.motor.stateId).toBe('ground');
  if (jLeads) expect(sim.motor.body.standingHeight).toBeCloseTo(J_BODY.standingHeight);
  expect(duo.partner.position.distanceTo(sim.fighter.position)).toBeCloseTo(1.7, 1);
}

it('flies where he is steered, up and down too, faster with Shift, while F stays', () => {
  const { sim, duo, tap, run } = setup();
  const f = duo.partner.position.clone();
  tap('d4');
  run(1 / 60);
  expect(sim.motor.stateId).toBe(BLUE_FLIGHT);
  expect(sim.fighter.cameraScale()).toBe(2.1);
  sim.hold('jump'); run(0.6); sim.release('jump');
  expect(sim.fighter.position.y).toBeGreaterThan(6);
  sim.hold('move.forward'); run(0.8);
  expect(sim.speed()).toBeCloseTo(17, 0);
  expect(Math.abs(sim.motor.velocity.y)).toBeLessThan(0.5);
  sim.hold('sprintDodge'); run(0.8);
  expect(sim.speed()).toBeCloseTo(25, 0);
  sim.releaseAll();
  sim.hold('slide'); run(0.3);
  expect(sim.motor.velocity.y).toBeLessThan(-10);
  sim.release('slide');
  expect(duo.partner.position.distanceTo(f)).toBeLessThan(0.05);
  run(0.8);
  expect(sim.motor.velocity.length()).toBeLessThan(0.5); // he hovers
});

it.each(['time', '4'])('streaks home to his slot, still leading, when it ends: %s', (how) => {
  const rig = setup();
  const { sim, duo, tap, run, cues, blue } = rig;
  const f = duo.partner.position.clone(), j = sim.fighter.position.clone();
  tap('d4');
  sim.hold('jump', 'move.right'); run(1.5); sim.releaseAll();
  if (how === 'time') run(12.6);
  else tap('d4');
  let fastest = 0;
  for (let i = 0; i < 400 && blue.busy; i++) { run(1 / 60); fastest = Math.max(fastest, sim.motor.velocity.length()); }
  expect(cues).toEqual(['enter', 'home', 'back']);
  expect(fastest).toBeGreaterThan(40);
  expect(sim.fighter.position.distanceTo(j)).toBeLessThan(0.3);
  expect(duo.partner.position.distanceTo(f)).toBeLessThan(0.3);
  expect(sim.fighter.abilityStatus('d4')!.cooldown).toBeGreaterThan(0.95);
  restored(rig);
});

it('is simply there if something is in the way', () => {
  const rig = setup([box([0, 25, -10], [100, 50, 1])]);
  const { sim, blue, tap, run } = rig;
  tap('d4');
  sim.fighter.motor.teleport(new Vector3(0, 5, -30));
  run(0.2);
  tap('d4');
  let time = 0;
  while (blue.busy && time < 5) { run(1 / 60); time += 1 / 60; }
  expect(time).toBeGreaterThan(1.5);
  expect(time).toBeLessThan(3);
  restored(rig);
});

it('leaves F fighting whoever comes near, all round him, from where he stands', () => {
  const { sim, duo, tap, run, hits, enemy } = setup();
  const { x, z } = duo.partner.position;
  enemy('behind', x, 0, z + 2.5);
  enemy('far', x + 40, 0, z);
  tap('d2'); run(0.5); // night
  tap('d4');
  sim.hold('jump'); run(1); sim.release('jump');
  run(1);
  expect(hits.filter((h) => h.target === 'behind' && h.ability === 'fnj.slash').length).toBeGreaterThan(2);
  expect(hits.some((h) => h.target === 'far')).toBe(false);
  expect(Math.hypot(duo.partner.position.x - x, duo.partner.position.z - z)).toBeLessThan(0.01);
  expect([...new Set(hits.map((h) => h.ability))]).toEqual(['fnj.slash', 'curse']); // no big attacks, and J's fists are away
});

it('drops F to the floor first if they were in the air', () => {
  const { sim, duo, tap, run } = setup();
  sim.fighter.motor.teleport(new Vector3(0, 12, 0));
  run(0.1);
  tap('d4');
  run(1.5);
  expect(duo.partner.position.y).toBeCloseTo(0, 1);
  expect(sim.fighter.position.y).toBeGreaterThan(9);
});

it('turns 1, 2 and 3 off', () => {
  const { sim, duo, blue, tap, run } = setup();
  const pair = sim.fighter.abilityStatus('d2')!.label;
  tap('d4');
  for (const slot of ['d1', 'd2', 'd3'] as const) { tap(slot); run(0.1); }
  expect(duo.jLeads).toBe(true);
  expect(blue.phase).toBe('on');
  tap('d4'); run(1);
  expect(sim.fighter.abilityStatus('d2')!.label).toBe(pair);
});

it('lasts through being launched, and is undone by a respawn', () => {
  const rig = setup();
  const { sim, blue, tap, run } = rig;
  for (const phase of ['on', 'home'] as const) {
    tap('d4');
    sim.hold('jump'); run(1); sim.release('jump');
    if (phase === 'home') tap('d4');
    expect(blue.phase).toBe(phase);
    sim.fighter.launch(new Vector3(8, 4, 0), 0.3, 0);
    run(1.2);
    expect(phase === 'on' ? sim.motor.stateId : blue.phase).toBe(phase === 'on' ? BLUE_FLIGHT : 'off');
    if (phase === 'on') {
      sim.fighter.respawn();
      restored(rig, false);
      run(14);
      tap('d1'); run(0.5);
    } else restored(rig);
  }
});
