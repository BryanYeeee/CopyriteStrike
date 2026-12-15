import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { box, createSim, testLevel } from '../../../movement/testHarness';
import type { LevelData } from '../../../world/levelTypes';
import { WALL_ID } from '../wallCrawl/WallCrawlState';
import { spidass } from '../definition';
import { SWING_ID } from './SwingState';
import type { WebZipTuning } from './tuning';
import { ZIP_ID } from './ZipState';

beforeAll(async () => {
  await RAPIER.init();
});

const ANCHOR = new Vector3(0, 25, -30);
const open = (): LevelData => ({ ...testLevel(), anchors: [[ANCHOR.x, ANCHOR.y, ANCHOR.z]] });

/** Swinging from the ground, then LMB. */
function zipping(level = open()) {
  const sim = createSim({ level });
  sim.store.set('spidass.webSwing', 'requireLineOfSight', false);
  sim.place(0, 0, 0);
  sim.hold('ability.secondary');
  sim.run(0.2);
  expect(sim.motor.stateId).toBe(SWING_ID);
  sim.hold('ability.primary');
  sim.step();
  expect(sim.motor.stateId).toBe(ZIP_ID);
  const tuning = sim.store.sections({ owner: 'spidass' })
    .find((s) => s.key === 'spidass.webZip')!.values as unknown as WebZipTuning;
  return { sim, tuning };
}

const distance = (sim: ReturnType<typeof createSim>) => sim.motor.position
  .clone().add(new Vector3(0, spidass.body.tetherOrigin, 0)).distanceTo(ANCHOR);

describe('web zip', () => {
  it('yanks to the anchor, pops up, and needs a new press for the next web', () => {
    const { sim, tuning } = zipping();
    let closest = Infinity;
    let fastest = 0;
    let exitVy = 0;
    let exitSpeed = 0;
    sim.run(2, () => {
      closest = Math.min(closest, distance(sim));
      if (sim.motor.stateId === ZIP_ID) fastest = Math.max(fastest, sim.motor.velocity.length());
      else if (!exitVy) {
        exitVy = sim.motor.velocity.y;
        exitSpeed = sim.motor.velocity.length();
      }
    });
    expect(exitSpeed).toBeGreaterThan(tuning.zipSpeed * tuning.zipExitCarry * 0.9);
    expect(fastest).toBeGreaterThan(tuning.zipSpeed * 0.8);
    expect(closest).toBeLessThanOrEqual(tuning.zipArriveDistance);
    expect(exitVy).toBeGreaterThan(tuning.zipArrivePop);
    expect(sim.motor.stateId).not.toBe(SWING_ID); // still held: no new web
    sim.release('ability.secondary');
    sim.place(0, 0, 0); // back in front of the anchor
    sim.hold('ability.secondary');
    sim.step();
    expect(sim.motor.stateId).toBe(SWING_ID);
  });

  it('is cancelled by letting go, keeping the momentum', () => {
    const { sim } = zipping();
    sim.run(0.15);
    const before = sim.motor.velocity.length();
    sim.release('ability.secondary');
    sim.step();
    expect(sim.motor.stateId).toBe('air');
    expect(sim.motor.velocity.length()).toBeGreaterThan(before * 0.9);
  });

  it('slingshots on jump without spending an air jump', () => {
    const { sim, tuning } = zipping();
    sim.run(0.15);
    const vy = sim.motor.velocity.y;
    const jumps: string[] = [];
    sim.events.on('movement:jumped', ({ kind }) => jumps.push(kind));
    sim.hold('jump');
    sim.step();
    expect(jumps).toEqual(['zip']);
    expect(sim.motor.stateId).toBe('air');
    expect(sim.motor.velocity.y).toBeGreaterThan(vy + tuning.zipJumpUp * 0.9);
    expect(sim.motor.airJumpsLeft).toBe(sim.motor.tuning.air.maxAirJumps);
  });

  it('never passes through a wall, and sticks to one it hits squarely', () => {
    const wall = box([0, 20, -20], [20, 40, 1]);
    const { sim } = zipping({ ...open(), solids: [...open().solids, wall] });
    let deepest = 0;
    let crawled = false;
    sim.run(1.5, () => {
      deepest = Math.min(deepest, sim.motor.position.z);
      crawled ||= sim.motor.stateId === WALL_ID;
    });
    expect(deepest).toBeGreaterThan(-19.5);
    expect(crawled).toBe(true);
  });
});
