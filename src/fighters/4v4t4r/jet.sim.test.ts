import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../combat/dummy/TrainingDummy';
import { SIM_DT } from '../../core/constants';
import { box, createSim, testLevel } from '../../movement/testHarness';
import { fourAvatar } from './definition';

beforeAll(async () => { await RAPIER.init(); });

function setup() {
  const sim = createSim({ def: fourAvatar });
  sim.place(0, 0, 0);
  const balls = () => sim.projectiles.all.filter((p) => p.alive && p.kind.id === '4v4t4r.scooterBall');
  const sprint = () => {
    sim.hold('move.forward', 'sprintDodge');
    sim.run(0.8);
  };
  return { sim, balls, sprint };
}

describe('jetpack', () => {
  it('leaves a tapped jump as a jump', () => {
    const { sim } = setup();
    sim.hold('jump');
    sim.run(0.1);
    sim.release('jump');
    sim.run(0.3, () => expect(sim.motor.stateId).not.toBe('4v4t4r.jet'));
  });

  it('flows a held jump into the jet after jetDelay, without an air jump', () => {
    const { sim } = setup();
    sim.hold('jump');
    sim.run(0.2);
    expect(sim.motor.stateId).toBe('air');
    sim.run(0.1);
    expect(sim.motor.stateId).toBe('4v4t4r.jet');
    sim.run(0.5);
    expect(sim.motor.velocity.y).toBeCloseTo(10);
    expect(sim.motor.airJumpsLeft).toBe(1);
  });

  it('runs out of fuel, keeps the air jump on another press and refills only on landing', () => {
    const { sim } = setup();
    sim.hold('jump');
    let jetting = 0;
    sim.run(3.2, () => { if (sim.motor.stateId === '4v4t4r.jet') jetting += SIM_DT; });
    expect(jetting).toBeCloseTo(2.55, 1);
    expect(sim.motor.stateId).toBe('air');
    sim.release('jump');
    sim.step();
    sim.hold('jump');
    sim.run(0.1);
    expect(sim.motor.stateId).toBe('air');
    expect(sim.motor.airJumpsLeft).toBe(1);
    sim.release('jump');
    sim.run(5);
    expect(sim.motor.snapshot.grounded).toBe(true);
    sim.hold('jump');
    sim.run(0.5);
    expect(sim.motor.stateId).toBe('4v4t4r.jet');
  });

  it('lights at once on a press in the air, and stops on release or a switch', () => {
    const { sim } = setup();
    sim.place(0, 40, 0);
    sim.hold('jump');
    sim.run(0.05);
    expect(sim.motor.stateId).toBe('4v4t4r.jet');
    sim.release('jump');
    sim.run(0.05);
    expect(sim.motor.stateId).toBe('air');
    sim.hold('jump');
    sim.run(0.05);
    sim.hold('ability.d1');
    sim.run(0.05);
    expect(sim.motor.stateId).toBe('air');
  });

  it('enters the glide on 2 and stays there while Space is still held', () => {
    const { sim } = setup();
    sim.hold('jump');
    sim.run(0.5);
    sim.hold('ability.d2');
    sim.run(0.3);
    expect(sim.motor.stateId).toBe('4v4t4r.glide');
  });

  it('is cancelled by an air roll', () => {
    const { sim } = setup();
    sim.place(0, 40, 0);
    sim.hold('jump');
    sim.run(0.1);
    sim.hold('sprintDodge');
    sim.step();
    sim.release('sprintDodge');
    sim.step();
    expect(sim.motor.stateId).toBe('airRoll');
  });
});

describe('scooter ball', () => {
  it('rolls on from a sprint jump and launches the dummy', () => {
    const { sim, balls, sprint } = setup();
    const dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning,
      sim.events, { position: [0, 0, -28], yawDeg: 0 }, { id: 'dummy', teamId: 'enemy' });
    sim.combat.add(dummy);
    sprint();
    sim.hold('jump');
    sim.step();
    expect(balls()).toHaveLength(1);
    const ball = balls()[0]!;
    expect(ball.velocity.z).toBeCloseTo(-24, 0);
    expect(ball.velocity.y).toBe(0);
    expect(sim.motor.velocity.y).toBeGreaterThan(10);
    let launch = 0;
    sim.events.on('combat:hit', (hit) => { launch = hit.launchSpeed; });
    sim.run(1);
    expect(dummy.percent).toBe(4);
    expect(launch).toBe(22);
    expect(balls()).toHaveLength(0);
  });

  it('stops her forward run and flips her backwards, whatever she is holding', () => {
    const { sim, sprint } = setup();
    sprint();
    sim.hold('jump');
    sim.step();
    expect(sim.motor.velocity.z).toBeCloseTo(10, 0);
    sim.release('jump');
    const z = sim.motor.position.z;
    sim.run(0.35, () => expect(sim.motor.stateId).toBe('4v4t4r.backflip'));
    expect(sim.motor.position.z).toBeGreaterThan(z + 2.5);
    expect(sim.motor.velocity.z).toBeGreaterThan(8);
    expect(sim.motor.airJumpsLeft).toBe(1);
    sim.run(0.2);
    expect(sim.motor.stateId).toBe('air');
  });

  it('needs the scooter out, and can\'t re-form for its cooldown', () => {
    const { sim, balls, sprint } = setup();
    sim.hold('move.forward');
    sim.run(0.5);
    sim.hold('jump');
    sim.run(0.05);
    expect(balls()).toHaveLength(0);
    sim.releaseAll();
    sim.run(1.5);
    sprint();
    let ready = 0;
    sim.events.on('ability:used', (e) => { if (e.variant === 'scooterReady') ready++; });
    sim.hold('jump');
    sim.step();
    sim.release('jump');
    expect(balls()).toHaveLength(1);
    sim.run(0.7);
    expect(ready).toBe(0);
    sim.run(0.2);
    expect(ready).toBe(1);
  });

  it('dies on a wall', () => {
    const sim = createSim({
      def: fourAvatar, level: testLevel([box([0, 3, -30], [20, 6, 1])]),
    });
    sim.place(0, 0, 0);
    sim.hold('move.forward', 'sprintDodge');
    sim.run(0.8);
    sim.hold('jump');
    sim.step();
    sim.releaseAll();
    sim.run(0.8);
    expect(sim.projectiles.all.some((p) => p.alive)).toBe(false);
  });
});
