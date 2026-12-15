import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { box, createSim, testLevel } from '../../../movement/testHarness';
import { spidass } from '../definition';
import { urbanSandbox } from '../../../world/levels/urbanSandbox';
import type { LevelData } from '../../../world/levelTypes';
import { SWING_ID, type SwingState } from './SwingState';

beforeAll(async () => {
  await RAPIER.init();
});

type Sim = ReturnType<typeof createSim>;

const open = (anchor: [number, number, number]): LevelData => ({
  ...testLevel(), anchors: [anchor],
});

const HAND = spidass.body.tetherOrigin;
const origin = (sim: Sim) => sim.motor.position.clone().add(new Vector3(0, HAND, 0));

/** Holds the button for `seconds`, checking the rope after every tick. */
function swing(sim: Sim, seconds: number) {
  const state = sim.motor.state<SwingState>(SWING_ID)!;
  let stretch = -Infinity;
  let attached = 0;
  sim.hold('ability.secondary');
  sim.run(seconds, () => {
    if (sim.motor.stateId !== SWING_ID) return;
    attached++;
    stretch = Math.max(stretch, origin(sim).distanceTo(state.anchor!.position) - state.length);
  });
  return { state, stretch, attached };
}

describe('web swing', () => {
  it('attaches from the ground without a jolt and swings up into the air', () => {
    const sim = createSim({ level: open([0, 25, -20]) });
    sim.place(0, 0, 0);
    let biggestStep = 0;
    const previous = sim.motor.position.clone();
    sim.hold('ability.secondary');
    let highest = 0;
    let travelled = 0;
    sim.run(2.5, () => {
      biggestStep = Math.max(biggestStep, sim.motor.position.distanceTo(previous));
      previous.copy(sim.motor.position);
      highest = Math.max(highest, sim.motor.position.y);
      travelled = Math.min(travelled, sim.motor.position.z);
    });
    expect(highest).toBeGreaterThan(2);
    expect(travelled).toBeLessThan(-20); // past the anchor
    expect(biggestStep).toBeLessThan(48 / 60);
  });

  it('lifts off when held from a run, and needs a new press after landing', () => {
    const sim = createSim({ level: open([0, 30, -30]) });
    sim.place(0, 0, 0);
    sim.hold('move.forward', 'sprintDodge');
    sim.run(0.6);
    let attaches = 0;
    sim.events.on('ability:attached', () => attaches++);
    sim.hold('ability.secondary');
    let airTicks = 0;
    sim.run(6, () => {
      if (sim.motor.stateId === SWING_ID && !sim.motor.ground.grounded) airTicks++;
    });
    expect(airTicks).toBeGreaterThan(90); // a real arc, not a flicker
    expect(attaches).toBe(1);
  });

  it('never stretches the rope more than 2 cm, and only shortens it in free air', () => {
    const sim = createSim({ level: open([0, 45, -25]) });
    sim.motor.teleport(new Vector3(0, 20, 0));
    sim.hold('move.forward');
    const state = sim.motor.state<SwingState>(SWING_ID)!;
    let longest = Infinity;
    let grew = 0;
    let stretch = -Infinity;
    sim.hold('ability.secondary');
    sim.run(4, () => {
      expect(sim.motor.stateId).toBe(SWING_ID);
      stretch = Math.max(stretch, origin(sim).distanceTo(state.anchor!.position) - state.length);
      grew = Math.max(grew, state.length - longest);
      longest = state.length;
    });
    expect(stretch).toBeLessThanOrEqual(0.02);
    expect(grew).toBeLessThan(0.02);
  });

  it('carries momentum out of a release, with a boost', () => {
    const sim = createSim({ level: open([0, 45, -25]) });
    sim.motor.teleport(new Vector3(0, 20, 0));
    sim.look.pitch = 0;
    sim.motor.velocity.set(0, 0, -10);
    swing(sim, 1.2);
    const before = sim.motor.velocity.clone();
    let release = 0;
    sim.events.on('ability:released', ({ speed }) => (release = speed));
    sim.release('ability.secondary');
    sim.step();
    expect(sim.motor.stateId).toBe('air');
    expect(release).toBeGreaterThan(before.length());
    expect(Math.hypot(sim.motor.velocity.x, sim.motor.velocity.z)).toBeGreaterThan(10);
    expect(sim.motor.attachPoint).toBeNull();
  });

  it('refunds the air jump and waits for the cooldown before reattaching', () => {
    const sim = createSim({ level: open([0, 45, -25]) });
    sim.motor.teleport(new Vector3(0, 20, 0));
    sim.motor.airJumpsLeft = 0;
    let attaches = 0;
    sim.events.on('ability:attached', () => attaches++);
    sim.hold('ability.secondary');
    sim.run(0.2);
    expect(sim.motor.airJumpsLeft).toBe(1);
    sim.release('ability.secondary');
    sim.step();
    sim.hold('ability.secondary');
    sim.run(0.05);
    expect(attaches).toBe(1);
    sim.run(0.15);
    expect(attaches).toBe(2);
  });

  it('does not penetrate a wall it swings into', () => {
    const wallFace = -30.5;
    const level: LevelData = {
      ...testLevel([box([0, 15, -31], [60, 30, 1])]), anchors: [[0, 45, -29]],
    };
    const sim = createSim({ level });
    sim.motor.teleport(new Vector3(0, 12, 0));
    sim.motor.velocity.set(0, 0, -20);
    let deepest = 0;
    let stretch = -Infinity;
    const state = sim.motor.state<SwingState>(SWING_ID)!;
    sim.hold('ability.secondary');
    sim.run(5, () => {
      deepest = Math.min(deepest, sim.motor.position.z);
      if (state.anchor) {
        stretch = Math.max(stretch, origin(sim).distanceTo(state.anchor.position) - state.length);
      }
    });
    expect(deepest).toBeLessThan(wallFace + 1); // it did reach the wall
    expect(deepest).toBeGreaterThan(wallFace + spidass.body.radius - 0.02);
    expect(stretch).toBeLessThanOrEqual(0.02);
  });

  it('reels a long-range attach in to the maximum rope length', () => {
    const sim = createSim({ level: open([0, 100, -40]) });
    sim.motor.teleport(new Vector3(0, 30, 0));
    const state = sim.motor.state<SwingState>(SWING_ID)!;
    sim.hold('ability.secondary');
    sim.run(0.05);
    expect(state.length).toBeGreaterThan(70);
    sim.run(2);
    const section = sim.store.sections({ owner: 'spidass' }).find((s) => s.key === 'spidass.webSwing')!;
    const tetherMaxLength = section.values.tetherMaxLength as number;
    expect(state.length).toBeLessThanOrEqual(tetherMaxLength);
    expect(origin(sim).distanceTo(state.anchor!.position)).toBeLessThanOrEqual(tetherMaxLength + 0.02);
  });

  it('takes about 2.6 s for a half-swing on a full-length rope', () => {
    const sim = createSim({ level: open([0, 100, 0]) });
    for (const key of ['attachBoost', 'swingDrag', 'releaseUpBoost']) {
      sim.store.set('spidass.webSwing', key, 0);
    }
    sim.store.set('spidass.webSwing', 'tetherLengthFactor', 1);
    // At rest, 28 m from the anchor, 30° off the vertical.
    sim.motor.teleport(new Vector3(0, 100 - 28 * Math.cos(Math.PI / 6) - HAND, 14));
    sim.hold('ability.secondary');
    let ticks = 0;
    let turned = 0;
    sim.run(4, () => {
      ticks++;
      if (!turned && ticks > 30 && sim.motor.velocity.z >= 0) turned = ticks;
    });
    expect(turned / 60).toBeGreaterThan(2.4);
    expect(turned / 60).toBeLessThan(2.8);
  });

  it('chains swings down the sandbox avenue, mostly airborne', () => {
    const sim = createSim({ level: urbanSandbox() });
    sim.place(100, 0, 0);
    sim.look.yaw = Math.PI / 2; // down the avenue, toward −X
    sim.hold('move.forward', 'sprintDodge');
    sim.run(0.5);
    const state = sim.motor.state<SwingState>(SWING_ID)!;
    let swings = 0;
    sim.events.on('ability:attached', () => swings++);
    let held = false;
    let since = 0;
    let airTicks = 0;
    let ticks = 0;
    let top = 0;
    // A simple player: grab when falling, let go on the way up past the anchor.
    sim.run(6, () => {
      const m = sim.motor;
      ticks++;
      since++;
      if (!m.ground.grounded) airTicks++;
      top = Math.max(top, m.position.y);
      const swinging = m.stateId === SWING_ID;
      const pastAnchor = swinging && m.position.x < state.anchor!.position.x + 8;
      const release = pastAnchor && m.velocity.y > 2 && since > 20;
      const landed = m.ground.grounded && !swinging;
      if (held && (release || (landed && since > 30))) {
        sim.release('ability.secondary');
        [held, since] = [false, 0];
      } else if (!held && since > 12 && (m.velocity.y < 0 || m.ground.grounded)) {
        sim.hold('ability.secondary');
        [held, since] = [true, 0];
      }
    });
    expect(swings).toBeGreaterThanOrEqual(3); // long, fast swings: few are needed
    expect(airTicks / ticks).toBeGreaterThan(0.5);
    expect(top).toBeGreaterThan(5);
    expect(sim.motor.position.x).toBeLessThan(0);
  });
});
