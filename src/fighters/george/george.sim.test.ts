import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { registerCommonSections } from '../../config/sections';
import { TuningStore } from '../../config/TuningStore';
import { EventBus } from '../../core/EventBus';
import type { GameEvents } from '../../core/events';
import { createSim } from '../../movement/testHarness';
import { PhysicsWorld } from '../../physics/PhysicsWorld';
import { createMotor } from '../createFighter';
import { jchrist } from '../jchrist/definition';
import { spidass } from '../spidass/definition';
import type { FighterDefinition } from '../types';
import { george } from './definition';
import { GEORGE_BODY_ID, type GeorgeBody } from './GeorgeBody';

beforeAll(async () => {
  await RAPIER.init();
});

/** One ground jump on the flat: the highest point and the seconds in the air. */
function jumpOf(def: FighterDefinition) {
  const sim = createSim({ def });
  sim.place(0, 0, 0);
  let peak = 0;
  let airborne = 0;
  sim.hold('jump');
  sim.run(0.05);
  for (let i = 0; i < 400 && (i === 0 || !sim.motor.snapshot.grounded); i++) {
    sim.step();
    peak = Math.max(peak, sim.motor.position.y);
    airborne += 1 / 60;
    if (i === 3) sim.release('jump');
  }
  return { peak, airborne };
}

const bodyOf = (sim: ReturnType<typeof createSim>) =>
  sim.fighter.abilityModules.find((m) => m.id === GEORGE_BODY_ID) as GeorgeBody;

describe('George on the motor', () => {
  it('jumps lower and lands sooner than J Christ', () => {
    const g = jumpOf(george);
    const j = jumpOf(jchrist);
    expect(g.peak).toBeLessThan(j.peak);
    expect(g.airborne).toBeLessThan(j.airborne);
  });

  it('peaks at about 2.4 m with the held jump, and walks at 6.5 m/s', () => {
    const sim = createSim({ def: george });
    sim.place(0, 0, 0);
    sim.hold('jump');
    let peak = 0;
    sim.run(1.2, () => (peak = Math.max(peak, sim.motor.position.y)));
    expect(peak).toBeGreaterThan(2.2);
    expect(peak).toBeLessThan(2.6);
    sim.releaseAll();
    sim.run(1);
    sim.hold('move.forward');
    sim.run(1);
    expect(sim.speed()).toBeCloseTo(6.5, 1);
  });

  it("leaves Spidass's and J Christ's sections alone when all three are loaded", () => {
    const events = new EventBus<GameEvents>();
    const store = new TuningStore({ events });
    const common = registerCommonSections(store, { debugUrl: false });
    const services = { store, physics: new PhysicsWorld(), events, input: common.input };
    const s = createMotor(spidass, services);
    const j = createMotor(jchrist, services);
    const g = createMotor(george, services);
    expect(s.tuning.air.gravity).toBe(18);
    expect(j.tuning.air.gravity).toBe(14);
    expect(g.tuning.air.gravity).toBe(30);
    expect(g.tuning.ground.sprintSpeed).toBe(22);
    expect(store.sections({ owner: 'george' }).map((x) => x.key)).toContain('george.air');
    store.set('george.air', 'gravity', 40);
    expect(s.tuning.air.gravity).toBe(18);
    expect(j.tuning.air.gravity).toBe(14);
    expect(g.tuning.air.gravity).toBe(40);
  });

  it('has his own profile active after spawn and after respawn', () => {
    const sim = createSim({ def: george });
    const body = bodyOf(sim);
    sim.step();
    expect(sim.motor.tuning).toBe(body.pigSet);
    sim.fighter.respawn();
    expect(sim.motor.tuning).not.toBe(body.pigSet); // the motor went back to the base set
    sim.step();
    expect(sim.motor.tuning).toBe(body.pigSet);
  });

  it('scales his speed caps by the water boost and action scale, live', () => {
    const sim = createSim({ def: george });
    const body = bodyOf(sim);
    sim.step();
    expect(sim.motor.tuning.ground.runSpeed).toBe(6.5);
    body.waterBoost = 1.25;
    body.actionScale = 0.5;
    expect(sim.motor.tuning.ground.runSpeed).toBeCloseTo(6.5 * 1.25 * 0.5);
    expect(sim.motor.tuning.ground.sprintSpeed).toBeCloseTo(22 * 1.25 * 0.5);
    expect(sim.motor.tuning.ground.groundAccel).toBe(70); // everything else falls through
  });

  it('takes origins from the pig body at scale 1', () => {
    const sim = createSim({ def: george });
    const body = bodyOf(sim);
    expect(body.scale).toBe(1);
    expect(body.chestHeight()).toBe(0.95);
  });

  it('jumps and air-jumps with no flip', () => {
    const sim = createSim({ def: george });
    sim.place(0, 0, 0);
    const air: GameEvents['movement:airJumped'][] = [];
    sim.events.on('movement:airJumped', (e) => air.push(e));
    sim.hold('jump');
    sim.run(0.1);
    sim.release('jump');
    sim.run(0.15);
    sim.hold('jump');
    sim.run(0.1);
    expect(air).toHaveLength(1);
    expect(sim.motor.snapshot.airJumpsLeft).toBe(0);
  });
});
