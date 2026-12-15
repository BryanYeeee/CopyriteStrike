import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { SIM_DT } from '../core/constants';
import { Telemetry } from '../debug/Telemetry';
import type { GameEvents } from '../core/events';
import { spidass } from '../fighters/spidass/definition';
import { box, createSim, testLevel } from './testHarness';

beforeAll(async () => {
  await RAPIER.init();
});


function settled() {
  const sim = createSim();
  sim.place(0, 0, 0);
  return sim;
}

const held = (sim: ReturnType<typeof createSim>) => {
  const { jumpVelocity, gravity } = sim.motor.tuning.air;
  return jumpVelocity ** 2 / (2 * gravity);
};

/** Highest point reached and when, over `seconds`. */
function apexOf(sim: ReturnType<typeof createSim>, seconds: number) {
  let apex = 0;
  let at = 0;
  let ticks = 0;
  sim.run(seconds, () => {
    ticks++;
    if (sim.motor.position.y > apex) [apex, at] = [sim.motor.position.y, ticks * SIM_DT];
  });
  return { apex, at };
}

function record(sim: ReturnType<typeof createSim>, name: keyof GameEvents) {
  const seen: unknown[] = [];
  sim.events.on(name, (payload) => seen.push(payload));
  return seen;
}

describe('ground jump', () => {
  it('reaches v²/2g while held', () => {
    const sim = settled();
    sim.hold('jump');
    const { apex, at } = apexOf(sim, 0.8);
    const { jumpVelocity, gravity } = sim.motor.tuning.air;
    expect(Math.abs(apex - held(sim)) / held(sim)).toBeLessThan(0.03);
    expect(at).toBeCloseTo(jumpVelocity / gravity, 1);
  });

  it('is cut short when tapped', () => {
    const sim = settled();
    sim.hold('jump');
    sim.step();
    sim.release('jump');
    const { jumpVelocity, gravity, jumpCutGravityMultiplier } = sim.motor.tuning.air;
    // One tick of full-height rise, then the cut.
    const rise = jumpVelocity * SIM_DT - (gravity * SIM_DT ** 2) / 2;
    const speed = jumpVelocity - gravity * SIM_DT;
    const expected = rise + speed ** 2 / (2 * gravity * jumpCutGravityMultiplier);
    expect(Math.abs(apexOf(sim, 0.8).apex - expected) / expected).toBeLessThan(0.05);
  });

  it('is measured by telemetry', () => {
    const sim = settled();
    const telemetry = new Telemetry();
    telemetry.listen(sim.events);
    sim.hold('jump', 'move.forward');
    sim.run(1.5, () => telemetry.sample(sim.motor.snapshot, sim.motor.simTime));
    expect(telemetry.jump.done).toBe(true);
    const { jumpVelocity, gravity, fallGravityMultiplier } = sim.motor.tuning.air;
    expect(telemetry.jump.apex).toBeCloseTo(held(sim), 1);
    const airTime = (jumpVelocity / gravity) * (1 + 1 / Math.sqrt(fallGravityMultiplier));
    expect(telemetry.jump.airTime).toBeCloseTo(airTime, 1);
    expect(telemetry.jump.distance).toBeGreaterThan(5);
  });
});

describe('coyote and buffer', () => {
  const ledge = () => testLevel([box([0, 2, 0], [6, 4, 6])], [0, 4, 0]);

  function walkOff(delayTicks: number, coyoteTime?: number) {
    const sim = createSim({ level: ledge() });
    if (coyoteTime !== undefined) sim.store.set('spidass.air', 'coyoteTime', coyoteTime);
    sim.run(0.3);
    const jumps = record(sim, 'movement:jumped');
    sim.hold('move.forward');
    for (let i = 0; i < 120 && sim.motor.stateId === 'ground'; i++) sim.step();
    for (let i = 0; i < delayTicks; i++) sim.step();
    sim.hold('jump');
    sim.step();
    return jumps;
  }

  it('allows a jump just after leaving a ledge', () => {
    expect(walkOff(3)).toEqual([{ kind: 'coyote' }]);
  });

  it('expires, and is absent at zero', () => {
    expect(walkOff(12)).toEqual([]);
    expect(walkOff(1, 0)).toEqual([]);
  });

  it('fires a jump pressed just before landing', () => {
    const sim = settled();
    sim.store.set('spidass.air', 'maxAirJumps', 0);
    sim.motor.airJumpsLeft = 0;
    sim.hold('jump');
    sim.run(0.5);
    sim.release('jump');
    const jumps = record(sim, 'movement:jumped');
    while (sim.motor.position.y > 0.5 || sim.motor.velocity.y > 0) sim.step();
    sim.hold('jump');
    sim.run(0.3);
    expect(jumps).toEqual([{ kind: 'buffered' }]);
  });
});

describe('air jump', () => {
  function airborne(...directions: Parameters<ReturnType<typeof createSim>['hold']>) {
    const sim = settled();
    sim.hold(...directions);
    sim.run(0.3); // turn on the ground first: facing locks in the air
    sim.hold('jump');
    sim.run(0.5);
    sim.release('jump');
    sim.step();
    return sim;
  }

  it('faces the camera look and backflips away from a backward push', () => {
    const sim = airborne('move.back');
    expect(sim.motor.facingYaw).toBeCloseTo(Math.PI, 3); // turned around on the ground
    sim.releaseAll();
    sim.hold('move.back');
    const flips = record(sim, 'movement:airJumped');
    sim.hold('jump');
    sim.step();
    expect(flips).toMatchObject([{ flip: 'back', dir: { x: 0, z: 1 } }]);
    expect(sim.motor.velocity.z).toBeGreaterThan(0);
    expect(sim.motor.facingYaw).toBeCloseTo(0, 3); // the camera never turned
    expect(sim.motor.velocity.y).toBeGreaterThan(sim.motor.tuning.air.airJumpVelocity - 1);
  });

  it.each([
    ['move.forward', 'front', 0, -1], ['move.back', 'back', 0, 1],
    ['move.right', 'right', 1, 0], ['move.left', 'left', -1, 0],
  ] as const)('%s flips %s, facing the camera', (key, flip, x, z) => {
    const sim = airborne('move.forward');
    sim.releaseAll();
    sim.hold(key, 'jump');
    const flips = record(sim, 'movement:airJumped') as GameEvents['movement:airJumped'][];
    sim.step();
    expect(flips).toHaveLength(1);
    expect(flips[0]!.flip).toBe(flip);
    expect(flips[0]!.dir.x).toBeCloseTo(x, 3);
    expect(flips[0]!.dir.z).toBeCloseTo(z, 3);
    expect(sim.motor.facingYaw).toBeCloseTo(0, 3);
    expect(sim.motor.airJumpsLeft).toBe(0);
  });

  it('flips forward along the look with no input', () => {
    const sim = airborne();
    sim.look.yaw = Math.PI / 2; // looking down −X
    const flips = record(sim, 'movement:airJumped') as GameEvents['movement:airJumped'][];
    sim.hold('jump');
    sim.step();
    expect(flips[0]!.flip).toBe('front');
    expect(flips[0]!.dir.x).toBeCloseTo(-1, 3);
    expect(sim.motor.facingYaw).toBeCloseTo(Math.PI / 2, 3);
  });

  it('refills on landing', () => {
    const sim = airborne();
    sim.hold('jump');
    sim.run(2);
    expect(sim.motor.airJumpsLeft).toBe(1);
  });
});

describe('ceiling', () => {
  it('bonks and falls instead of hovering', () => {
    const sim = createSim({ level: testLevel([box([0, 3, 0], [10, 0.5, 10])]) });
    sim.place(0, 0, 0);
    sim.hold('jump');
    let top = 0;
    let fall = 0;
    sim.run(0.5, () => {
      top = Math.max(top, sim.motor.position.y);
      fall = Math.min(fall, sim.motor.velocity.y);
    });
    expect(top).toBeLessThan(2.75 - spidass.body.standingHeight + 0.01);
    expect(fall).toBeLessThan(-3);
    expect(sim.motor.stateId).toBe('ground'); // a free jump would still be airborne
  });
});
