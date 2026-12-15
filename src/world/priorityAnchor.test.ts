import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { AnchorRegistry } from './AnchorRegistry';
import { selectAnchor, type AnchorRules } from './selectAnchor';

const rules: AnchorRules = {
  anchorMaxDistance: 50, anchorMinDistance: 5, anchorMinHeightAbove: 4, anchorMaxAngle: 75,
  idealDistance: 28, weightDistance: 1, weightAngle: 1.2, weightVelocity: 0.6,
};
const query = {
  origin: new Vector3(), forward: new Vector3(0, 0, -1), velocity: new Vector3(), runSpeed: 9,
};

function setup() {
  const anchors = new AnchorRegistry();
  const good = anchors.add(0, 20, -20);
  const drone = anchors.addDynamic('drone');
  // Behind the camera and barely above: a static anchor here would be rejected.
  drone.position.set(0, 2, 12);
  const pick = (visible = () => true) => selectAnchor(anchors.all, query, rules, visible);
  return { good, drone, pick };
}

describe('priority anchors', () => {
  it('beats a better-scoring static anchor', () => {
    const { drone, pick } = setup();
    expect(pick()).toBe(drone);
  });

  it('is taken even unseen or close, and skipped only out of reach', () => {
    const { good, drone, pick } = setup();
    expect(selectAnchor([good, drone], query, rules, (a) => !a.priority)).toBe(drone);
    drone.position.set(0, 1, 2);
    expect(pick()).toBe(drone);
    drone.position.set(0, 2, 80);
    expect(pick()).toBe(good);
  });
});
