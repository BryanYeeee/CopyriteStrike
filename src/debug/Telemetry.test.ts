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
});
