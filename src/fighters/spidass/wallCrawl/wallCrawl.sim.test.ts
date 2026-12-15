import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { box, createSim, testLevel } from '../../../movement/testHarness';
import type { Solid } from '../../../world/levelTypes';
import type { WallCrawlTuning } from './tuning';
import { WALL_ID } from './WallCrawlState';

beforeAll(async () => {
  await RAPIER.init();
});

/** Front face at z = −15, 10 m wide, 40 m tall. */
const TOWER = box([0, 20, -20], [10, 40, 10]);

function sim(solid: Solid = TOWER) {
  const s = createSim({ level: testLevel([solid]) });
  const tuning = s.store.sections({ owner: 'spidass' })
    .find((section) => section.key === 'spidass.wallCrawl')!.values as unknown as WallCrawlTuning;
  return { s, tuning };
}

/** Jumps into the tower holding W, and waits to be settled on it. */
function onTheWall() {
  const { s, tuning } = sim();
  s.place(0, 0, -13);
  s.hold('move.forward', 'jump');
  s.run(0.8);
  expect(s.motor.stateId).toBe(WALL_ID);
  return { s, tuning };
}

describe('wall crawl', () => {
  it('sticks from a jump and climbs at crawl speed', () => {
    const { s, tuning } = onTheWall();
    expect(s.motor.velocity.y).toBeCloseTo(tuning.crawlSpeed, 1);
    const from = s.motor.position.y;
    s.run(1);
    expect(s.motor.position.y - from).toBeCloseTo(tuning.crawlSpeed, 0);
    s.releaseAll();
    s.run(0.5);
    const held = s.motor.position.y;
    s.run(1);
    expect(s.motor.stateId).toBe(WALL_ID);
    expect(s.motor.position.y).toBeCloseTo(held, 2);
  });

  it('sprints up the wall from a ground sprint', () => {
    const { s, tuning } = sim();
    s.place(0, 0, -5);
    s.hold('move.forward', 'sprintDodge');
    let fastest = 0;
    s.run(1, () => {
      if (s.motor.stateId === WALL_ID) fastest = Math.max(fastest, s.motor.velocity.y);
    });
    expect(s.motor.stateId).toBe(WALL_ID);
    expect(fastest).toBeGreaterThan(tuning.crawlSprintSpeed);
    expect(s.motor.velocity.y).toBeCloseTo(tuning.crawlSprintSpeed, 1);
  });

  it('mantles over the roof edge', () => {
    const { s } = sim(box([0, 3, -20], [10, 6, 10]));
    s.place(0, 0, -13);
    s.hold('move.forward', 'jump');
    s.run(1.2);
    s.releaseAll();
    s.run(1.5);
    expect(s.motor.stateId).toBe('ground');
    expect(s.motor.position.y).toBeCloseTo(6, 1);
    expect(s.motor.position.z).toBeLessThan(-15);
  });

  it('wall jumps out along the normal, with no re-stick inside the cooldown', () => {
    const { s, tuning } = onTheWall();
    s.releaseAll();
    s.run(0.2);
    const jumps: string[] = [];
    s.events.on('movement:jumped', ({ kind }) => jumps.push(kind));
    s.hold('jump');
    s.step();
    expect(jumps).toEqual(['wall']);
    expect(s.motor.stateId).toBe('air');
    expect(s.motor.velocity.z).toBeCloseTo(tuning.wallJumpOut, 0);
    expect(s.motor.velocity.y).toBeGreaterThan(tuning.wallJumpUp * 0.9);
    expect(s.motor.canEnter(WALL_ID)).toBe(false);
  });

  it('jumps further right after a zip has carried it onto the wall', () => {
    const jumpSpeed = (wait: number) => {
      const level = { ...testLevel([TOWER]), anchors: [[0, 18, -14.7] as [number, number, number]] };
      const s = createSim({ level });
      s.place(0, 0, -4);
      s.look.pitch = 0.9;
      s.hold('ability.secondary');
      s.run(0.25);
      s.hold('ability.primary', 'move.forward');
      for (let i = 0; i < 120 && s.motor.stateId !== WALL_ID; i++) s.step();
      expect(s.motor.stateId).toBe(WALL_ID);
      s.releaseAll();
      s.run(wait);
      s.hold('jump');
      s.step();
      expect(s.motor.stateId).toBe('air');
      return s.motor.velocity.length();
    };
    const { tuning } = sim();
    expect(jumpSpeed(0)).toBeGreaterThan(jumpSpeed(0.6) + tuning.zipJumpBonus * 0.8);
  });

  it('lets go on slide', () => {
    const { s } = onTheWall();
    s.releaseAll();
    s.hold('slide');
    s.run(0.1);
    expect(s.motor.stateId).toBe('air');
  });

  it('drops off the side of a tower without mantling', () => {
    const { s } = onTheWall();
    s.releaseAll();
    s.run(0.5); // stop climbing before measuring
    s.hold('move.right');
    let highest = 0;
    let dropped = false;
    const height = s.motor.position.y;
    s.run(1.5, () => {
      highest = Math.max(highest, s.motor.position.y);
      dropped ||= s.motor.stateId === 'air';
    });
    expect(dropped).toBe(true);
    expect(s.motor.position.x).toBeGreaterThan(5);
    expect(highest).toBeLessThan(height + 0.5);
  });

  it('does not mantle when climbing diagonally off a corner', () => {
    const { s } = onTheWall();
    s.hold('move.right');
    for (let i = 0; i < 180 && s.motor.stateId === WALL_ID; i++) s.step();
    expect(s.motor.stateId).toBe('air');
    expect(s.motor.velocity.z).toBeGreaterThan(-1); // nothing flings it round the corner
  });

  it.each([0.3, 0.6, 1.2])('never crawls a %s m box', (height) => {
    const { s } = sim(box([0, height / 2, -12], [6, height, 2]));
    let crawled = false;
    s.place(0, 0, -5);
    s.hold('move.forward', 'sprintDodge');
    const each = () => {
      crawled ||= s.motor.stateId === WALL_ID;
    };
    s.run(0.5, each);
    s.hold('jump');
    s.run(0.5, each);
    expect(crawled).toBe(false);
  });
});
