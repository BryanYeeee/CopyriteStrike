import { describe, expect, it } from 'vitest';
import type { MovementTuningSet } from './tuning';
import { overlayTuning } from './tuningOverlay';

function base(): MovementTuningSet {
  return {
    ground: { runSpeed: 8, sprintSpeed: 13 },
    air: { gravity: 32, maxAirJumps: 1 },
    slide: { slideFriction: 10 },
    roll: { rollSpeed: 12 },
    collision: { stepHeight: 0.35 },
    input: { tapThreshold: 0.2 },
  } as unknown as MovementTuningSet;
}

describe('overlayTuning', () => {
  it('reads overridden keys from their own live source', () => {
    const own = { runSpeed: 11 };
    const set = overlayTuning(base(), { ground: { runSpeed: () => own.runSpeed } });
    expect(set.ground.runSpeed).toBe(11);
    own.runSpeed = 12.5;
    expect(set.ground.runSpeed).toBe(12.5);
  });

  it('falls through to the live base for everything else', () => {
    const b = base();
    const set = overlayTuning(b, { ground: { runSpeed: () => 11 }, air: { gravity: () => 16 } });
    expect(set.ground.sprintSpeed).toBe(13);
    b.ground.sprintSpeed = 20;
    b.air.maxAirJumps = 3;
    expect(set.ground.sprintSpeed).toBe(20);
    expect(set.air.maxAirJumps).toBe(3);
    expect(set.slide.slideFriction).toBe(10);
    expect(set.collision).toBe(b.collision);
    expect(set.input).toBe(b.input);
  });

  it('copies nothing and leaves the base alone', () => {
    const b = base();
    const set = overlayTuning(b, { ground: { runSpeed: () => 11 }, air: { gravity: () => 16 } });
    expect(b.ground.runSpeed).toBe(8);
    expect(b.air.gravity).toBe(32);
    b.ground.runSpeed = 9; // the base changing never shows through an overridden key
    expect(set.ground.runSpeed).toBe(11);
    expect(Object.getOwnPropertyDescriptor(set.ground, 'sprintSpeed')).toBeUndefined();
  });
});
