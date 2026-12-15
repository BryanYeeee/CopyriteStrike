import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { AnchorRegistry, type Anchor } from './AnchorRegistry';
import { MAX_LOS_CHECKS, selectAnchor, type AnchorRules } from './selectAnchor';

const rules: AnchorRules = {
  anchorMaxDistance: 55, anchorMinDistance: 5, anchorMinHeightAbove: 4, anchorMaxAngle: 75,
  priorityRange: 25, priorityAngle: 20,
  idealDistance: 28, weightDistance: 1, weightAngle: 1.2, weightVelocity: 0.6,
};

const query = {
  origin: new Vector3(0, 1, 0),
  forward: new Vector3(0, 0, -1),
  velocity: new Vector3(),
  aimOrigin: new Vector3(), aimDir: new Vector3(0, 0, -1), runSpeed: 9,
};

function pick(
  points: [number, number, number][],
  options: { q?: Partial<typeof query>; visible?: (a: Anchor) => boolean } = {},
) {
  const registry = new AnchorRegistry();
  for (const point of points) registry.add(...point);
  return selectAnchor(
    registry.all, { ...query, ...options.q }, rules, options.visible ?? (() => true),
  )?.id;
}

describe('selectAnchor', () => {
  it('rejects anchors out of range, too low or behind', () => {
    expect(pick([[0, 60, -10]])).toBeUndefined(); // too far
    expect(pick([[0, 5.5, -1]])).toBeUndefined(); // too close
    expect(pick([[0, 4, -20]])).toBeUndefined(); // not high enough
    expect(pick([[0, 20, 20]])).toBeUndefined(); // behind
    expect(pick([[20, 20, -2]])).toBeUndefined(); // too far to the side
    expect(pick([[0, 20, -20]])).toBe('A0');
  });

  it('prefers the ideal distance, then the smaller angle', () => {
    expect(pick([[0, 9, -6], [0, 21, -20], [0, 40, -30]])).toBe('A1');
    expect(pick([[18, 20, -18], [2, 20, -25]])).toBe('A1');
  });

  it('leans toward the direction of travel', () => {
    const points: [number, number, number][] = [[-12, 20, -20], [12, 20, -20]];
    expect(pick(points, { q: { velocity: new Vector3(9, 0, -9) } })).toBe('A1');
    expect(pick(points, { q: { velocity: new Vector3(-9, 0, -9) } })).toBe('A0');
  });

  it('takes the best visible candidate, checking only a few', () => {
    const points: [number, number, number][] = [];
    for (let i = 0; i < 8; i++) points.push([i, 21, -20]);
    let checks = 0;
    const blind = pick(points, { visible: () => (checks++, false) });
    expect(blind).toBeUndefined();
    expect(checks).toBe(MAX_LOS_CHECKS);
    expect(pick(points, { visible: (a) => a.id !== 'A0' })).toBe('A1');
  });
});
