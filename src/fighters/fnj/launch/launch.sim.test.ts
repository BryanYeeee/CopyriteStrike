import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../../combat/dummy/TrainingDummy';
import { box, createSim, testLevel } from '../../../movement/testHarness';
import type { Solid } from '../../../world/levelTypes';
import { fnj as definition } from '../definition';
import type { Duo } from '../duo/Duo';
import { F_BODY, J_BODY } from '../duo/formation';
import type { Special } from '../special/Special';
import { TIP } from './LaunchF';
import { LAUNCH } from './LaunchState';

beforeAll(async () => { await RAPIER.init(); });

function setup(solids: Solid[] = []) {
  const sim = createSim({ def: definition, level: testLevel(solids) });
  const module = <T>(id: string) => sim.fighter.abilityModules.find((m) => m.id === id) as unknown as T;
  const duo = module<Duo>('fnj.duo'), { launch } = module<Special>('fnj.special');
  const dummies: TrainingDummy[] = [];
  const hits: { target: string; ability: string }[] = [];
  const cues: string[] = [];
  sim.events.on('combat:hit', (e) => hits.push(e));
  sim.events.on('ability:used', (e) => { if (e.ability === 'fnj.launch') cues.push(e.variant!); });
  const run = (seconds: number, each?: () => void) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) { sim.step(); for (const d of dummies) d.tick(1 / 60); each?.(); }
  };
  const tap = (...slots: ('d1' | 'd3' | 'd4' | 'primary' | 'secondary')[]) => {
    const keys = slots.map((s) => `ability.${s}` as const);
    sim.hold(...keys); run(1 / 60); sim.release(...keys);
  };
  const enemy = (id: string, x: number, y: number, z: number) => {
    const d = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events,
      { position: [x, y, z], yawDeg: 180 }, { id, teamId: 'enemy' });
    dummies.push(d);
    sim.combat.add(d);
  };
  const feet = () => ({ f: duo.jLeads ? duo.partner.position : sim.fighter.position, j: duo.jLeads ? sim.fighter.position : duo.partner.position });
  /** Loads, aims `pitch` up, and fires; ends on the first tick of the flight. */
  const fire = (pitch: number) => {
    sim.look.pitch = pitch;
    tap('d3');
    run(0.6);
    tap('primary');
    for (let i = 0; i < 30 && launch.phase !== 'fly'; i++) run(1 / 60);
    expect(launch.phase).toBe('fly');
  };
  sim.place(0, 0, 0);
  tap('d1');
  run(0.5);
  expect(duo.jLeads).toBe(true);
  return { sim, duo, launch, hits, cues, run, tap, enemy, feet, fire };
}
type Rig = ReturnType<typeof setup>;

/** Everything is as it was: bodies, speeds, formation, gate. */
function restored({ sim, duo, launch, run, tap }: Rig) {
  expect(launch.phase).toBe('off');
  run(sim.fighter.position.y > 3 ? 6 : 2.5);
  const { motor } = sim;
  expect(motor.stateId).toBe('ground');
  expect(motor.tuning).toBe(motor.baseTuning);
  expect(motor.body.standingHeight).toBeCloseTo((duo.jLeads ? J_BODY : F_BODY).standingHeight);
  expect(duo.partner.position.distanceTo(sim.fighter.position)).toBeCloseTo(1.7, 1);
  tap('d1');
  run(0.4);
  tap('primary');
  expect(sim.fighter.abilityStatus('primary')!.active).toBe(true);
}

describe('loading', () => {
  it('holds F up high at a giant J’s side, and shuffles', () => {
    const { sim, launch, feet, run, tap } = setup();
    tap('d3');
    run(0.5);
    expect(launch.phase).toBe('aim');
    expect(feet().f.y).toBeGreaterThan(3);
    expect(feet().f.x - feet().j.x).toBeGreaterThan(3); // his right: the middle of the view
    expect(sim.fighter.cameraScale()).toBeCloseTo(1.8);
    sim.hold('move.right', 'sprintDodge', 'jump');
    run(0.8);
    expect(sim.speed()).toBeCloseTo(3, 1);
    expect(sim.motor.stateId).toBe('ground');
  });

  it.each(['secondary', 'd3'] as const)('%s lets him down, with no cooldown', (slot) => {
    const rig = setup();
    rig.tap('d3');
    rig.run(0.6);
    rig.tap(slot);
    expect(rig.cues).toEqual(['load', 'down']);
    expect(rig.sim.fighter.abilityStatus('d3')!.cooldown).toBe(0);
    restored(rig);
  });

  it('lets him down when the time runs out', () => {
    const rig = setup();
    rig.tap('d3');
    rig.run(5.6);
    expect(rig.cues.at(-1)).toBe('down');
    restored(rig);
  });

  it('is J’s only, waits for the floor, and remembers an early LMB', () => {
    const { sim, launch, duo, run, tap } = setup();
    tap('d1'); run(0.4);
    expect(duo.jLeads).toBe(false);
    tap('d3'); run(0.2);
    expect(launch.phase).toBe('off');
    run(3); tap('d1'); run(0.4);
    sim.hold('jump'); run(0.2); sim.release('jump');
    sim.hold('ability.d3');
    run(0.05);
    expect(launch.phase).toBe('off');
    run(1.2);
    expect(launch.phase).toBe('aim');
    sim.release('ability.d3');
    tap('secondary');
    run(0.2);
    tap('d3'); tap('primary');
    run(0.85);
    expect(launch.phase).toBe('fly');
  });
});

describe('flight', () => {
  it('goes dead straight at the crosshair with J right behind on the same line', () => {
    const { sim, launch, fire, run } = setup([box([0, 10, -30], [30, 20, 1])]);
    fire(0.2);
    const aim = sim.fighter.aim.point.clone();
    const from = launch.f.clone(), dir = launch.dir.clone();
    const toAim = aim.sub(from).normalize();
    expect(toAim.dot(dir)).toBeGreaterThan(0.9999);
    run(0.3, () => {
      if (launch.phase !== 'fly') return;
      expect(launch.f.clone().sub(from).cross(dir).length()).toBeLessThan(1e-3);
      if (launch.path.length < 12) return; // J has sprung up behind him by then
      expect(launch.f.distanceTo(launch.j)).toBeCloseTo(2.6, 2);
    });
    expect(launch.path.length).toBeGreaterThan(12);
  });

  it('sticks in a wall, in free space, J arriving behind him', () => {
    const rig = setup([box([0, 10, -20], [30, 20, 1])]);
    const { launch, run, feet, fire, cues } = rig;
    fire(0.1);
    run(0.55);
    expect(launch.phase).toBe('stuck');
    expect(launch.f.z).toBeGreaterThan(-19.5 + F_BODY.radius);
    expect(feet().j.z - feet().f.z).toBeCloseTo(1.5, 0);
    run(0.6);
    expect(cues).toEqual(['load', 'swing', 'fire', 'impact', 'land']);
    restored(rig);
  });

  it('hits the floor where he points, and they walk back into formation from there', () => {
    const rig = setup();
    const { sim, launch, run, fire, feet } = rig;
    fire(-0.25);
    const { z } = sim.fighter.aim.point;
    for (let i = 0; i < 40 && launch.phase === 'fly'; i++) run(1 / 60);
    expect(launch.phase).toBe('stuck');
    expect(feet().f.y).toBeGreaterThan(-0.05);
    expect(Math.abs(feet().f.z - z)).toBeLessThan(2.6); // his middle: the sword reaches it
    run(0.6);
    expect(sim.fighter.position.z).toBeLessThan(-1); // from the origin, where he fired
    restored(rig);
  });

  it('shoots down from high up at something far away', () => {
    const { sim, launch, run, fire } = setup();
    fire(-0.05); // the test's eye is low: this is far off along the floor
    const from = launch.f.clone(), aim = sim.fighter.aim.point.clone();
    expect(from.y).toBeGreaterThan(6);
    expect(launch.dir.y).toBeLessThan(-0.1);
    for (let i = 0; i < 80 && launch.phase === 'fly'; i++) run(1 / 60);
    expect(launch.phase).toBe('stuck');
    expect(from.distanceTo(aim)).toBeGreaterThan(25);
    expect(launch.f.clone().addScaledVector(launch.dir, TIP).distanceTo(aim)).toBeLessThan(1); // his sword's tip
  });

  it.each([-0.02, 0.1, 0.22])('aimed %f up, flies on as an arrow until he hits the floor: no parasol', (pitch) => {
    const rig = setup();
    rig.fire(pitch);
    const { launch } = rig, from = launch.f.clone();
    for (let i = 0; i < 400 && launch.phase === 'fly'; i++) rig.run(1 / 60);
    expect(launch.phase).toBe('stuck');
    expect(launch.f.y).toBeLessThan(2);
    expect(launch.f.distanceTo(from)).toBeGreaterThan(65);
    rig.run(0.6);
    expect(rig.cues).toEqual(['load', 'swing', 'fire', 'impact', 'land']);
    restored(rig);
  });

  it('goes off with a wall right in front, and with one behind', () => {
    for (const z of [-1.2, 1.2]) {
      const rig = setup([box([0, 5, z], [20, 10, 1])]);
      rig.sim.look.pitch = 0.05;
      rig.tap('d3'); rig.run(0.6); rig.tap('primary');
      for (let i = 0; i < 1200 && (i < 60 || rig.launch.busy); i++) rig.run(1 / 60);
      expect(rig.cues.some((c) => c === 'land' || c === 'end')).toBe(true);
      if (z < 0) expect(Math.min(rig.feet().f.z, rig.feet().j.z)).toBeGreaterThan(-0.75);
      restored(rig);
    }
  });

  it('hits everyone on the way once, and everyone near the impact', () => {
    const { enemy, fire, run, hits, launch } = setup([box([0, 10, -24], [30, 20, 1])]);
    fire(-0.02);
    // Hung along the line he takes, which starts high up.
    const on = (id: string, s: number, side = 0) => {
      const { x, y, z } = launch.f.clone().addScaledVector(launch.dir, s);
      enemy(id, x + side, y - 1, z);
    };
    on('a', 8);
    on('b', 13);
    on('beside', 10, 4);
    on('near', 21, 2.4);
    run(0.8);
    expect(launch.phase).not.toBe('fly');
    expect(['a', 'b', 'near'].map((id) => hits.filter((h) => h.target === id).length)).toEqual([1, 1, 1]);
    expect(hits.some((h) => h.target === 'beside')).toBe(false);
  });

  it('swaps who you are without moving either of them, and turns nothing', () => {
    const { sim, fire, run, tap, feet, duo, launch, cues } = setup();
    let turns = 0;
    sim.events.on('camera:lookTurn', () => turns++);
    fire(0.6);
    run(0.15);
    const before = { f: launch.f.clone(), j: launch.j.clone() }, step = 46 / 60;
    tap('d1');
    expect(duo.jLeads).toBe(false);
    expect(launch.f.distanceTo(before.f)).toBeCloseTo(step, 1);
    expect(launch.j.distanceTo(before.j)).toBeCloseTo(step, 1);
    expect(feet().f.distanceTo(launch.f)).toBeCloseTo(F_BODY.standingHeight / 2, 1);
    expect(feet().j.distanceTo(launch.j)).toBeCloseTo(J_BODY.standingHeight / 2, 1);
    expect(sim.motor.body.standingHeight).toBeCloseTo(F_BODY.standingHeight);
    tap('d1');
    expect(duo.jLeads).toBe(true);
    expect(launch.f.distanceTo(launch.j)).toBeCloseTo(2.6, 1);
    expect(turns).toBe(0);
    expect(cues.at(-1)).toBe('fire');
  });

  it('shares nothing with the other moves: only 1 works', () => {
    const { sim, fire, run, tap, launch, duo, hits } = setup();
    fire(0.5);
    const { f, j } = { f: launch.f.clone(), j: launch.j.clone() };
    tap('primary', 'secondary', 'd4');
    run(0.1);
    expect(hits).toHaveLength(0);
    expect(launch.phase).toBe('fly');
    expect(launch.f.distanceTo(f)).toBeGreaterThan(2);
    expect(j.y).toBeLessThan(launch.j.y);
    expect(duo.jLeads).toBe(true);
    expect(sim.motor.stateId).toBe(LAUNCH);
  });
});

/** Fires up and runs to the drift. */
function float(rig: Rig, pitch = 0.9): void {
  rig.fire(pitch);
  for (let i = 0; i < 300 && rig.launch.phase !== 'drift'; i++) rig.run(1 / 60);
  expect(rig.launch.phase).toBe('drift');
}

describe('the parasol', () => {
  it.each([0.3, 0.6, 1.2])('opens at the top of a shot %f up, sinks gently and steers, and they land side by side', (pitch) => {
    const rig = setup();
    const { sim, launch, run, cues } = rig;
    float(rig, pitch);
    run(0.6);
    expect(launch.j.y - launch.f.y).toBeCloseTo(2.05, 1);
    expect(sim.motor.velocity.y).toBeCloseTo(-4.5, 0);
    const x = launch.f.x;
    sim.hold('move.right');
    run(1);
    expect(launch.f.x - x).toBeGreaterThan(4);
    sim.release('move.right');
    for (let i = 0; i < 1500 && launch.busy; i++) run(1 / 60);
    expect(cues.slice(-3)).toEqual(['open', 'fold', 'end']);
    expect(sim.fighter.position.y).toBeLessThan(0.6);
    restored(rig);
  });

  it('is let go of with Ctrl, and they fall together', () => {
    const rig = setup();
    float(rig, 0.6);
    rig.run(0.5);
    const { y } = rig.launch.f;
    rig.sim.hold('slide'); rig.run(0.1); rig.sim.release('slide');
    rig.run(0.3);
    expect(rig.launch.phase).toBe('off');
    expect(rig.sim.motor.stateId).toBe('air');
    rig.run(0.5);
    expect(y - rig.sim.fighter.position.y).toBeGreaterThan(8);
    rig.run(2);
    restored(rig);
  });

  it('swaps who you are where they hang', () => {
    const rig = setup();
    float(rig);
    rig.run(0.5);
    for (const jLeads of [false, true]) {
      const f = rig.launch.f.clone(), j = rig.launch.j.clone();
      rig.tap('d1');
      expect(rig.duo.jLeads).toBe(jLeads);
      expect(rig.launch.f.distanceTo(f)).toBeLessThan(0.1);
      expect(rig.launch.j.distanceTo(j)).toBeLessThan(0.1);
      rig.run(0.2);
      expect(rig.launch.phase).toBe('drift');
    }
  });

  it('leaves F his sword, if you are F', () => {
    const rig = setup();
    float(rig, 0.9);
    const { x, y, z } = rig.launch.f;
    rig.enemy('up', x, y - 4, z - 3);
    rig.sim.hold('ability.primary');
    const slashes: string[] = [];
    rig.sim.events.on('ability:used', (e) => { if (e.ability === 'fnj.slash' || e.ability === 'fnj.punch') slashes.push(e.ability); });
    rig.run(0.6);
    expect(slashes).toHaveLength(0);
    rig.tap('d1');
    rig.run(1.2);
    expect(slashes.length).toBeGreaterThan(1);
    expect(slashes).not.toContain('fnj.punch');
    expect(rig.launch.phase).toBe('drift');
  });

  it('opens at once under a ceiling, and against a wall slides down it', () => {
    const rig = setup([box([0, 25, 0], [60, 1, 60])]);
    // The tip strikes the ceiling: that is an impact, as anywhere.
    rig.fire(1.2);
    rig.run(3);
    restored(rig);
    const wall = setup([box([0, 50, -62], [90, 100, 1])]);
    wall.sim.hold('move.forward');
    float(wall, 0.35);
    for (let i = 0; i < 1500 && wall.launch.busy; i++) wall.run(1 / 60);
    wall.sim.release('move.forward');
    expect(wall.launch.f.z).toBeGreaterThan(-61.5);
    restored(wall);
  });
});

describe('every phase ends cleanly', () => {
  const to: Record<string, (rig: Rig) => void> = {
    load: (r) => { r.tap('d3'); r.run(0.2); },
    aim: (r) => { r.tap('d3'); r.run(0.8); },
    swing: (r) => { r.tap('d3'); r.run(0.6); r.tap('primary'); },
    fly: (r) => { r.fire(0.3); r.run(0.1); },
    drift: (r) => { float(r); r.run(0.4); },
    fold: (r) => { float(r); r.run(0.4); r.sim.hold('slide'); r.run(0.05); r.sim.release('slide'); },
    stuck: (r) => { r.fire(-0.25); for (let i = 0; i < 40 && r.launch.phase !== 'stuck'; i++) r.run(1 / 60); },
  };
  for (const [phase, reach] of Object.entries(to)) {
    it(`${phase}: launched`, () => {
      const rig = setup();
      reach(rig);
      expect(rig.launch.phase).toBe(phase);
      rig.sim.fighter.launch(new Vector3(3, 6, 0), 0.4, 0);
      rig.run(1 / 60);
      expect(rig.cues.at(-1)).toBe('cancel');
      restored(rig);
    });
    it(`${phase}: respawned`, () => {
      const rig = setup();
      reach(rig);
      expect(rig.launch.phase).toBe(phase);
      rig.sim.fighter.respawn();
      expect(rig.duo.jLeads).toBe(false);
      restored(rig);
    });
    // Stuck in it, nobody can fall out of it.
    if (phase !== 'stuck') it(`${phase}: fell out of the world`, () => {
      const rig = setup();
      reach(rig);
      rig.launch.path.head.y = rig.launch.f.y = -40; // in flight, the path itself goes down there
      rig.sim.fighter.motor.teleport(new Vector3(0, -40, 0));
      rig.run(0.1);
      restored(rig);
    });
    it(`${phase}: switched to another fighter`, () => {
      const rig = setup();
      reach(rig);
      rig.sim.fighter.dispose();
      rig.sim.combat.tickEffects(1 / 60);
      expect(rig.sim.combat.get('player')).toBeUndefined();
    });
  }
});
