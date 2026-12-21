import { expect, it } from 'vitest';
import { summarizeFrames } from './StreamingStats';

it('uses nearest rank and retains the worst stall', () => {
  expect(summarizeFrames([...Array(95).fill(16), ...Array(5).fill(100)])).toEqual({ p95: 16, max: 100 });
  expect(summarizeFrames([])).toEqual({ p95: 0, max: 0 });
});
