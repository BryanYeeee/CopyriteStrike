import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { applyRecoil, oinkDirection, oinkRecoil } from './oinkMath';

const unit = (x: number, y: number, z: number) => new Vector3(x, y, z).normalize();

describe('oinkDirection', () => {
  it('multiplies the pitch and clamps it to straight down or up', () => {
    const level = oinkDirection(unit(0, 0, -1), 1.5, new Vector3());
    expect(level.y).toBeCloseTo(0);
    const down = oinkDirection(new Vector3(0, -Math.sin(0.96), -Math.cos(0.96)), 1.5, new Vector3());
    expect(Math.asin(-down.y)).toBeCloseTo(1.44); // 55° down × the gain: nearly straight down
    expect(down.length()).toBeCloseTo(1);
    const steep = oinkDirection(new Vector3(0, -Math.sin(1.2), -Math.cos(1.2)), 1.5, new Vector3());
    expect(steep.y).toBeCloseTo(-1); // clamped: straight down is reachable
    const slight = oinkDirection(new Vector3(0, -Math.sin(0.2), -Math.cos(0.2)), 1.5, new Vector3());
    expect(Math.asin(-slight.y)).toBeCloseTo(0.3);
  });
});

describe('oinkRecoil', () => {
  const d = new Vector3(0, -1, 0); // straight down
  it('scales the vertical part, and decays with each oink in one airtime', () => {
    const first = oinkRecoil(d, 15, 1.1, 0.75, 0, false, 4, new Vector3());
    expect(first.y).toBeCloseTo(16.5);
    const third = oinkRecoil(d, 15, 1.1, 0.75, 2, false, 4, new Vector3());
    expect(third.y).toBeCloseTo(16.5 * 0.5625);
  });

  it('pushes back along −d', () => {
    const r = oinkRecoil(unit(0, 0, -1), 15, 1.1, 0.75, 0, false, 4, new Vector3());
    expect(r.z).toBeCloseTo(15);
    expect(r.x).toBeCloseTo(0);
  });

  it('lifts a grounded oink by at least the ground lift', () => {
    const r = oinkRecoil(unit(0, 0, -1), 15, 1.1, 0.75, 0, true, 4, new Vector3());
    expect(r.y).toBe(4);
    const down = oinkRecoil(unit(0, 1, 0), 15, 1.1, 0.75, 0, true, 4, new Vector3());
    expect(down.y).toBe(4); // pointed up, the push would be down: the floor wins
  });
});

describe('applyRecoil', () => {
  it('lifts a fall: v.y becomes max(v.y, 0) + r.y', () => {
    const v = applyRecoil(new Vector3(1, -10, 0), new Vector3(0, 16.5, 2));
    expect(v.y).toBeCloseTo(16.5);
    expect(v.x).toBe(1);
    expect(v.z).toBe(2);
  });

  it('adds a downward push to the vertical speed', () => {
    expect(applyRecoil(new Vector3(0, 3, 0), new Vector3(0, -5, 0)).y).toBe(-2);
  });

  it('adds a lift to an existing rise', () => {
    expect(applyRecoil(new Vector3(0, 5, 0), new Vector3(0, 6, 0)).y).toBe(11);
  });
});
