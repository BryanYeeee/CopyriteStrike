import { describe, expect, it } from 'vitest';
import { MAX_STEPS, SIM_DT } from './constants';
import { GameLoop } from './GameLoop';

function setup(suspended?: () => boolean) {
  const settings = { timeScale: 1, fpsCap: 'off' };
  const log = { ticks: 0, renders: 0, alpha: 0 };
  const loop = new GameLoop(settings, {
    suspended,
    fixedUpdate: () => log.ticks++,
    render: (alpha) => {
      log.renders++;
      log.alpha = alpha;
    },
  });
  loop.frame(0);
  log.renders = 0;
  return { loop, settings, log };
}

/** Runs `seconds` of display frames at `hz`. */
function run(loop: GameLoop, hz: number, seconds: number): void {
  for (let i = 1; i <= hz * seconds; i++) loop.frame((i * 1000) / hz);
}

describe('GameLoop', () => {
  it.each([30, 60, 144])('runs the same number of ticks at %i Hz', (hz) => {
    const { loop, log } = setup();
    run(loop, hz, 2);
    expect(log.ticks).toBeGreaterThanOrEqual(119);
    expect(log.ticks).toBeLessThanOrEqual(120);
  });

  it('holds the sim for a freeze, keeps drawing, then carries on', () => {
    const { loop, log } = setup();
    loop.freeze(0.1);
    run(loop, 60, 0.5);
    expect(log.renders).toBe(30);
    expect(log.ticks).toBeGreaterThanOrEqual(23);
    expect(log.ticks).toBeLessThanOrEqual(24);
  });

  it('reports the interpolation alpha', () => {
    const { loop, log } = setup();
    loop.frame(SIM_DT * 1500); // 1.5 ticks
    expect(log.ticks).toBe(1);
    expect(log.alpha).toBeCloseTo(0.5, 5);
  });

  it('caps steps per frame and counts dropped time', () => {
    const { loop, log } = setup();
    loop.frame(200);
    expect(log.ticks).toBe(MAX_STEPS);
    expect(loop.stats.dropped).toBe(1);
    expect(log.alpha).toBe(0);
  });

  it('pauses and single-steps', () => {
    const { loop, log } = setup();
    loop.togglePause();
    run(loop, 60, 1);
    expect(log.ticks).toBe(0);
    loop.stepOnce();
    loop.frame(1100);
    loop.frame(1200);
    expect(log.ticks).toBe(1);
  });

  it('freezes the match under the menu without catching up or overriding debug pause', () => {
    let menu = false;
    const { loop, log } = setup(() => menu);
    loop.frame(25);
    const alpha = log.alpha;
    menu = true;
    loop.frame(100);
    loop.frame(5000);
    expect(log.ticks).toBe(1);
    expect(log.alpha).toBe(alpha);
    menu = false;
    loop.frame(5017);
    expect(log.ticks).toBe(2);
    expect(loop.stats.dropped).toBe(0);
    loop.togglePause();
    menu = true;
    loop.frame(5200);
    menu = false;
    loop.frame(5300);
    expect(loop.paused).toBe(true);
    expect(log.ticks).toBe(2);
  });

  it('scales sim time', () => {
    const { loop, settings, log } = setup();
    settings.timeScale = 0.5;
    run(loop, 60, 2);
    expect(log.ticks).toBeGreaterThanOrEqual(59);
    expect(log.ticks).toBeLessThanOrEqual(60);
  });

  it('throttles frames without slowing the sim', () => {
    const { loop, settings, log } = setup();
    settings.fpsCap = '30';
    run(loop, 60, 2);
    expect(log.renders).toBeGreaterThanOrEqual(59);
    expect(log.renders).toBeLessThanOrEqual(61);
    expect(log.ticks).toBeGreaterThanOrEqual(117);
    expect(log.ticks).toBeLessThanOrEqual(120);
  });
});
