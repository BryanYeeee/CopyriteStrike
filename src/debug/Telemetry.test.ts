import { describe, expect, it } from 'vitest';
import { createSnapshot } from '../movement/snapshot';
import { SAMPLE_COUNT, Telemetry } from './Telemetry';

describe('Telemetry', () => {
  it('keeps the newest samples, oldest first', () => {
    const telemetry = new Telemetry();
    const snap = createSnapshot();
    for (let i = 0; i < SAMPLE_COUNT + 10; i++) {
      snap.velocity.set(i, 0, 0);
      telemetry.sample(snap, i);
    }
    expect(telemetry.count).toBe(SAMPLE_COUNT);
    expect(telemetry.speedH[telemetry.indexOf(0)]).toBe(10);
    expect(telemetry.speedH[telemetry.indexOf(SAMPLE_COUNT - 1)]).toBe(SAMPLE_COUNT + 9);
  });

  it('clears samples and movement measurements for a fighter switch', () => {
    const telemetry = new Telemetry();
    const snap = createSnapshot();
    snap.position.set(12, 3, 0);
    snap.velocity.set(4, 0, 0);
    telemetry.sample(snap, 2);
    telemetry.jump.done = true;

    telemetry.reset();

    expect(telemetry.count).toBe(0);
    expect(telemetry.stateIds).toEqual([]);
    expect(telemetry.jump).toEqual({ done: false, apex: 0, airTime: 0, distance: 0 });
    telemetry.sample(snap, 0);
    expect(telemetry.time[telemetry.indexOf(0)]).toBe(0);
  });
});
