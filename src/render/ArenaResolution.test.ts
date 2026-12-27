import { expect, it } from 'vitest';
import { ArenaResolution } from './ArenaResolution';

function setup() {
  let queued = false, live = 0;
  const gl = {
    SYNC_GPU_COMMANDS_COMPLETE: 1, SYNC_STATUS: 2, UNSIGNALED: 3, SIGNALED: 4,
    isContextLost() { return false; },
    fenceSync() { live++; return {}; },
    getSyncParameter() { return queued ? 3 : 4; },
    deleteSync() { live--; },
  };
  const governor = new ArenaResolution(gl as unknown as WebGL2RenderingContext);
  function run(frames: number, backlog: boolean, dt = 1 / 60, enabled = true) {
    queued = backlog;
    let scale = 1;
    for (let i = 0; i < frames; i++) {
      scale = governor.sample(dt, enabled);
      expect(live).toBeLessThanOrEqual(1);
    }
    return scale;
  }
  return { run, live: () => live };
}

it('ignores a brief stall and a browser frame cap when the GPU is keeping up', () => {
  const { run } = setup();
  expect(run(4, true)).toBe(1);
  expect(run(120, false, 1 / 30)).toBe(1);
  expect(run(120, true, 1 / 120)).toBe(1);
});

it('backs off for sustained GPU pressure, recovers gradually and releases the fence on opt-out', () => {
  const { run, live } = setup();
  expect(run(12, true)).toBe(0.9);
  expect(run(300, true)).toBe(0.7);
  expect(run(120, false)).toBe(0.7);
  expect(run(410, false)).toBe(0.8);
  expect(run(1, true, 1 / 60, false)).toBe(1);
  expect(live()).toBe(0);
});
