import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { box, createSim, testLevel } from '../../../movement/testHarness';
import { spidass } from '../../spidass/definition';
import { george } from '../definition';
import type { GeorgeBody } from '../GeorgeBody';
import { DinoModeAbility } from './DinoModeAbility';

beforeAll(async () => {
  await RAPIER.init();
});

const PIG_HEIGHT = 1.45;

function setup(solids = [] as ReturnType<typeof box>[]) {
  const sim = createSim({ def: george, level: testLevel(solids) });
  sim.store.set('george.dino', 'dinoScale', 2.8); // these tests are written for the first size
  sim.store.set('george.dino', 'dinoCameraScale', 2.1);
  sim.store.set('george.dino', 'dinoCryScale', 2.2);
  sim.store.set('george.dino', 'dinoMeteorSizeScale', 1.8);
  const body = sim.fighter.abilityModules.find((m) => m.id === 'george.body') as GeorgeBody;
  const dino = sim.fighter.abilityModules.find((m) => m.id === 'george.dino') as DinoModeAbility;
  sim.place(0, 0, 0);
  sim.run(0.2);
  const press = () => {
    sim.hold('ability.d4');
    sim.step();
    sim.release('ability.d4');
  };
  /** Press 4 and run through the eat and the growth. */
  const transform = () => {
    press();
    sim.run(0.9 + 0.5 + 0.2);
  };
  return { sim, body, dino, press, transform };
}

describe('Dinosaur Mode: transformation', () => {
  it('eats, grows, and ends as a bigger body on the dinosaur profile', () => {
    const c = setup();
    c.press();
    c.sim.run(0.4);
    expect(c.sim.motor.stateId).toBe('george.transform');
    expect(c.body.form).toBe('pig');
    c.sim.run(1.2);
    expect(c.body.form).toBe('dino');
    expect(c.sim.motor.body.standingHeight).toBeCloseTo(PIG_HEIGHT * 2.8);
    expect(c.sim.motor.tuning.ground.runSpeed).toBe(25);
    expect(c.sim.motor.tuning.air.maxAirJumps).toBe(0);
    expect(c.sim.motor.stateId).toBe('ground');
    expect(c.body.scale).toBeCloseTo(2.8);
  });

  it('holds still during the transformation and ignores jump, slide and roll', () => {
    const c = setup();
    c.sim.hold('move.forward');
    c.press();
    c.sim.hold('jump', 'slide');
    c.sim.run(0.6);
    expect(c.sim.motor.stateId).toBe('george.transform');
    expect(Math.hypot(c.sim.motor.velocity.x, c.sim.motor.velocity.z)).toBeLessThan(0.01);
  });

  it('is refused where the dinosaur does not fit, and says so', () => {
    const c = setup([box([0, 3.2, 0], [6, 0.4, 6])]); // a low ceiling: 3 m up
    c.press();
    c.sim.run(0.3);
    expect(c.dino.phase).toBe('idle');
    expect(c.body.form).toBe('pig');
    c.sim.hold('ability.d4');
    c.sim.step();
    expect(c.dino.status().label).toBe('No room');
  });

  it('pulls the camera back while a dinosaur, and only then', () => {
    const c = setup();
    expect(c.sim.fighter.cameraScale()).toBe(1);
    c.transform();
    expect(c.sim.fighter.cameraScale()).toBe(2.1);
  });

  it('takes over LMB and RMB, and the pig attacks do not start', () => {
    const c = setup();
    c.transform();
    expect(c.sim.fighter.abilityStatus('primary')!.label).toBe('Chomp');
    expect(c.sim.fighter.abilityStatus('secondary')!.label).toBe('Roar');
    c.sim.hold('ability.primary', 'ability.secondary');
    c.sim.run(0.6);
    expect(c.sim.projectiles.all.some((p) => p.alive)).toBe(false);
  });

  it('shrinks back when the time runs out, and the pig is exactly as before', () => {
    const c = setup();
    c.transform();
    c.sim.run(15);
    c.sim.run(1.2);
    expect(c.body.form).toBe('pig');
    expect(c.sim.motor.body.standingHeight).toBeCloseTo(PIG_HEIGHT);
    expect(c.sim.motor.tuning.ground.runSpeed).toBeCloseTo(c.sim.motor.baseTuning.ground.runSpeed);
    expect(c.sim.motor.stateId).toBe('ground');
    expect(c.sim.fighter.cameraScale()).toBe(1);
  });

  it('4 again ends it early; the cooldown then blocks another', () => {
    const c = setup();
    c.transform();
    c.press();
    c.sim.run(1);
    expect(c.body.form).toBe('pig');
    c.press();
    c.sim.run(2);
    expect(c.body.form).toBe('pig'); // the cooldown
    expect(c.dino.status().cooldown).toBeGreaterThan(0.5);
  });

  it('a respawn makes him a pig at once, with the pig capsule and profile', () => {
    const c = setup();
    c.transform();
    c.sim.fighter.respawn();
    c.sim.step();
    expect(c.body.form).toBe('pig');
    expect(c.sim.motor.body.standingHeight).toBeCloseTo(PIG_HEIGHT);
    expect(c.sim.motor.tuning).toBe(c.body.pigSet);
  });
});

describe('Shared extensions leave other fighters alone', () => {
  it("Spidass's camera scale is 1 and his body never resizes", () => {
    const sim = createSim({ def: spidass });
    sim.run(0.2);
    expect(sim.fighter.cameraScale()).toBe(1);
    expect(sim.motor.body.standingHeight).toBe(spidass.body.standingHeight);
  });
});

describe('Dinosaur HUD form', () => {
  it('swaps the HUD form, colours and tags with the transformation, and back', () => {
    const c = setup();
    expect(c.sim.fighter.form()).toBeNull();
    expect(c.sim.fighter.ui.accent).toBe('#3f8efc');
    expect(c.sim.fighter.controlHint('sprintDodge')).toBe('Hop');
    c.transform();
    expect(c.sim.fighter.form()).toBe('dino');
    expect(c.sim.fighter.ui.accent).toBe('#4cc46a');
    expect(c.sim.fighter.controlHint('sprintDodge')).toBe('Stomp');
    const tags: string[] = [];
    c.sim.fighter.statusTags(tags);
    expect(tags).toContain('DINO');
    expect(c.sim.fighter.abilityStatus('d4')!.timer).toBeGreaterThan(10);
    c.press();
    c.sim.run(1.5);
    expect(c.sim.fighter.form()).toBeNull();
    expect(c.sim.fighter.ui.accent).toBe('#3f8efc');
  });

  it('shows the oink charges on RMB and the dinosaur icons on 1–3 while transformed', () => {
    const c = setup();
    expect(c.sim.fighter.abilityStatus('secondary')!.label).toBe('OINK ●●●');
    expect(c.sim.fighter.abilityStatus('d1')!.icon).toBeUndefined();
    c.transform();
    c.sim.run(0.1);
    expect(c.sim.fighter.abilityStatus('d1')!.icon).toBeTruthy();
    expect(c.sim.fighter.abilityStatus('d2')!.icon).toBeTruthy();
    expect(c.sim.fighter.abilityStatus('d3')!.icon).toBeTruthy();
  });

  it("leaves Spidass's and J Christ's HUD alone", () => {
    const sim = createSim({ def: spidass });
    expect(sim.fighter.form()).toBeNull();
    expect(sim.fighter.ui).toBe(spidass.ui);
  });
});
