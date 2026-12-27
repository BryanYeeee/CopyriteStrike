import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { TrainingDummy } from '../../../combat/dummy/TrainingDummy';
import { box, createSim, testLevel } from '../../../movement/testHarness';
import { fnj } from '../definition';

beforeAll(async () => { await RAPIER.init(); });

function setup(dummies: [number, number, number][] = [], wall = false) {
  const sim = createSim({ def: fnj, level: testLevel(wall ? [box([0, 10, -8], [30, 24, 1])] : []) });
  sim.place(0, 0, 0);
  const all = dummies.map((position, i) => {
    const d = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events,
      { position, yawDeg: 180 }, { id: `d${i}`, teamId: 'enemy' });
    sim.combat.add(d);
    return d;
  });
  let now = 0;
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) { now += 1 / 60; sim.step(); for (const d of all) d.tick(1 / 60); }
  };
  const moves: { ability: string; variant?: string; at: number; x?: number; y?: number; z?: number; radius?: number; charge?: number }[] = [];
  const hits: { ability: string; damage: number; target: string; at: number }[] = [];
  sim.events.on('ability:used', (e) => { if (e.ability !== 'fnj.step') moves.push({ ...e, at: now }); });
  sim.events.on('combat:hit', (e) => hits.push({ ...e, at: now }));
  const tap = (button: Parameters<typeof sim.hold>[0]) => { sim.hold(button); run(1 / 60); sim.release(button); run(1 / 60); };
  run(0.2);
  tap('ability.d4');
  run(1.8);
  moves.length = hits.length = 0;
  const punches = () => moves.filter((m) => m.ability === 'fnj.suitPunch');
  const last = (ability: string) => moves.filter((m) => m.ability === ability).at(-1);
  return { sim, all, run, tap, moves, hits, punches, last };
}

const LMB = 'ability.primary', RMB = 'ability.secondary';

it('punches once a click, as fast as he is clicked, with either hand', () => {
  for (const buttons of [[LMB], [RMB], [LMB, RMB]] as const) {
    for (const gap of [2, 5, 9]) { // down to 15 clicks a second
      const { sim, run, punches, moves } = setup();
      for (let i = 0; i < 20; i++) {
        const button = buttons[i % buttons.length]!;
        sim.hold(button);
        run(2 / 60);
        sim.release(button);
        run(gap / 60);
      }
      run(0.3);
      expect(punches()).toHaveLength(20);
      expect(moves.some((m) => m.ability === 'fnj.clap')).toBe(false);
    }
  }
  const quick = setup([[0, 0, -2.5]]);
  quick.tap(LMB);
  quick.run(0.07);
  expect(quick.hits).toHaveLength(1);
  const { sim, run, punches } = setup();
  sim.hold(LMB);
  run(1.5);
  expect(punches()).toHaveLength(1);
});

it('hits what is ahead with a lunge, and keeps a sprint going', () => {
  const { sim, run, tap, hits } = setup([[0, 0, -4.4], [0, 0, 3]]);
  tap(RMB);
  run(0.4);
  expect(hits).toMatchObject([{ ability: 'fnj.suitPunch', damage: 4, target: 'd0' }]);
  sim.hold('move.forward');
  sim.hold('sprintDodge');
  run(1.2);
  const speed = () => Math.hypot(sim.motor.velocity.x, sim.motor.velocity.z);
  const before = speed();
  tap(LMB);
  run(0.2);
  expect(before).toBeGreaterThan(22);
  expect(speed()).toBeGreaterThan(22);
});

it('claps when both are held, after the punches those presses threw, and grows with the charge', () => {
  const clap = (seconds: number) => {
    const { sim, run, hits, last } = setup([[0, 0, -4.8]]);
    sim.store.set('fnj.suit', 'punchReach', 1);
    sim.store.set('fnj.suit', 'punchLunge', 0);
    sim.hold(LMB);
    run(1 / 60);
    sim.hold(RMB);
    run(seconds);
    expect(hits).toHaveLength(0);
    sim.release(RMB);
    run(0.6);
    expect(hits).toHaveLength(1);
    expect(hits[0]!.ability).toBe('fnj.clap');
    return { damage: hits[0]!.damage, radius: last('fnj.clap')!.radius! };
  };
  const quick = clap(0.25), full = clap(2.2);
  expect(quick.damage).toBeCloseTo(8, 0);
  expect(quick.radius).toBeCloseTo(5, 0);
  expect(full.damage).toBeCloseTo(22, 0);
  expect(full.radius).toBeCloseTo(14, 0);
});

it('slows while charging the clap, shows it on both buttons, and needs a fresh press after', () => {
  const { sim, run, punches, moves } = setup();
  sim.hold('move.forward');
  sim.hold(LMB);
  sim.hold(RMB);
  run(1);
  expect(Math.hypot(sim.motor.velocity.x, sim.motor.velocity.z)).toBeCloseTo(3.5, 0);
  for (const slot of ['primary', 'secondary'] as const) expect(sim.fighter.abilityStatus(slot)).toMatchObject({ label: 'Clap', active: true });
  expect(sim.fighter.abilityStatus('primary')!.progress).toBeGreaterThan(0.4);
  sim.release(LMB);
  run(1);
  sim.hold(LMB);
  run(1 / 60);
  expect(moves.filter((m) => m.variant === 'clap')).toHaveLength(1);
  expect(punches().length).toBeLessThanOrEqual(3);
  expect(sim.fighter.abilityStatus('primary')!.label).toBe('Left');
});

it('jumps on a tap, and leaps into an elbow drop on a hold', () => {
  const { sim, run, tap, last } = setup();
  let top = 0;
  const climb = (seconds: number) => { for (let i = 0; i < seconds * 60; i++) { run(1 / 60); top = Math.max(top, sim.fighter.position.y); } };
  tap('jump');
  climb(1.2);
  expect(last('fnj.leap')).toBeUndefined();
  const hop = top;
  top = 0;
  sim.hold('jump');
  climb(2.5);
  expect(top).toBeGreaterThan(hop * 1.8);
  expect(last('fnj.elbow')).toBeDefined();
  expect(sim.motor.stateId).toBe('ground');
});

it('has one jump: holding Space only carries it on, and pressing again does nothing', () => {
  for (const hold of [2 / 60, 0.12, 1]) {
    const { sim, run } = setup();
    sim.hold('jump');
    run(1 / 60);
    let last = sim.motor.velocity.y;
    for (let i = 1; i < 60 && !sim.motor.snapshot.grounded; i++) {
      if (i >= hold * 60) sim.release('jump');
      if (hold < 1 && i === 16) sim.hold('jump');
      run(1 / 60);
      if (sim.motor.snapshot.grounded || sim.motor.snapshot.pose === 'fnj.hang') break;
      expect(sim.motor.velocity.y).toBeLessThanOrEqual(last + 1e-6);
      last = sim.motor.velocity.y;
    }
  }
});

it('lands on the point under the crosshair, no farther than dropRange, and slams everyone round it', () => {
  const near = setup([[1.5, 0, -10]]);
  near.sim.look.pitch = -0.42;
  near.sim.hold('jump');
  near.run(0.2);
  while (near.sim.motor.velocity.y > -10) near.run(1 / 60);
  const goal = near.sim.motor.snapshot.attachPoint!.clone();
  near.run(1.5);
  const slam = near.last('fnj.elbow')!;
  expect(Math.hypot(slam.x! - goal.x, slam.z! - goal.z)).toBeLessThan(0.8);
  expect(goal.y).toBeCloseTo(0, 1);
  const far = setup();
  far.sim.look.pitch = 0.2;
  far.sim.hold('jump');
  far.run(0.75);
  const from = far.sim.fighter.position.clone();
  far.run(1.8);
  const at = far.last('fnj.elbow')!;
  expect(Math.hypot(at.x! - from.x, at.z! - from.z)).toBeGreaterThan(14);
  expect(Math.hypot(at.x! - from.x, at.z! - from.z)).toBeLessThan(18.8);
  far.all.length = 0;
});

it('slams harder from higher, and never drops through a wall', () => {
  const { sim, run, hits, last } = setup([[1.5, 0, -4]], true);
  sim.look.pitch = 0.1;
  sim.hold('jump');
  run(2.5);
  expect(last('fnj.elbow')!.z!).toBeGreaterThan(-7);
  expect(hits.some((h) => h.ability === 'fnj.elbow' && h.damage > 16)).toBe(true);
});

it('drops whatever it was doing when launched or popped, and finishes the move when time runs out', () => {
  const { sim, run, tap, hits } = setup([[0, 0, -4]]);
  sim.store.set('fnj.suit', 'punchReach', 1);
  sim.store.set('fnj.suit', 'punchLunge', 0);
  sim.hold(LMB);
  sim.hold(RMB);
  run(0.6);
  sim.fighter.launch(new Vector3(0, 6, 0), 0.3, 0);
  sim.release(LMB);
  sim.release(RMB);
  run(1.2);
  expect(hits).toHaveLength(0);
  expect(sim.fighter.form()).toBe('suit');
  sim.hold('jump');
  run(0.6);
  expect(sim.motor.stateId).toBe('fnj.elbow');
  tap('ability.d4');
  sim.release('jump');
  run(0.1);
  expect(sim.fighter.form()).toBeNull();
  expect(sim.motor.stateId).toBe('air');
  const late = setup();
  late.sim.store.set('fnj.suit', 'suitTime', 2);
  late.tap('ability.d4');
  late.run(13);
  late.tap('ability.d4');
  late.run(1.7 + 1.6);
  late.sim.hold('jump');
  late.run(0.8);
  expect(late.sim.fighter.form()).toBe('suit');
  late.run(1.5);
  expect(late.last('fnj.elbow')).toBeDefined();
  expect(late.sim.fighter.form()).toBeNull();
});

it('dives onto one fist at once from a jump or a leap, landing on the ring, softer than the elbow', () => {
  for (const [button, leap] of [[LMB, false], [RMB, false], [LMB, true]] as const) {
    const { sim, run, tap, hits, last, punches } = setup([[1, 0, -2.5]]);
    sim.look.pitch = -0.9;
    sim.hold('jump');
    run(0.15);
    if (!leap) sim.release('jump');
    run(leap ? 0.35 : 0.1);
    const ring = sim.motor.snapshot.attachPoint!.clone();
    expect(ring.y).toBeCloseTo(0, 1);
    tap(button);
    run(0.1);
    expect(sim.motor.snapshot.pose).toMatch(button === LMB ? /-l$/ : /-r$/);
    run(0.3);
    const smash = last('fnj.smash')!;
    expect(Math.hypot(smash.x! - ring.x, smash.z! - ring.z)).toBeLessThan(1.5);
    expect(last('fnj.elbow')).toBeUndefined();
    expect(punches()).toHaveLength(0);
    if (!leap) expect(hits).toMatchObject([{ ability: 'fnj.smash', damage: 10 }]); // from higher up it lands past him
    run(0.6);
    expect(sim.motor.stateId).toBe('ground');
    expect(sim.motor.snapshot.attachPoint).toBeNull();
  }
  const { sim, run, hits } = setup([[1.5, 0, -4]]);
  sim.look.pitch = -0.9;
  sim.hold('jump');
  run(2);
  expect(hits.find((h) => h.ability === 'fnj.elbow')!.damage).toBeGreaterThan(15);
});

it('claps in the air instead when both are pressed, and it throws him back', () => {
  for (const leap of [false, true]) {
    const { sim, run, last } = setup();
    sim.hold('jump');
    run(0.15);
    if (!leap) sim.release('jump');
    else run(0.25);
    sim.hold(LMB);
    run(1 / 60);
    sim.hold(RMB);
    run(0.4);
    expect(sim.motor.stateId).toBe('air');
    expect(sim.motor.velocity.y).toBeGreaterThan(-6);
    const { z } = sim.fighter.position;
    sim.release(LMB);
    run(0.3);
    expect(last('fnj.clap')!.variant).toBe('clap');
    expect(last('fnj.smash')).toBeUndefined();
    expect(sim.fighter.position.z).toBeGreaterThan(z + 1); // he faces -Z
  }
});
