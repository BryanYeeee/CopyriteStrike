import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { AnchorRegistry, type Anchor } from './AnchorRegistry';
import { selectAnchor, type AnchorRules } from './selectAnchor';

const rules: AnchorRules = {
  anchorMaxDistance: 50, anchorMinDistance: 5, anchorMinHeightAbove: 4, anchorMaxAngle: 75,
  priorityRange: 25, priorityAngle: 20,
  idealDistance: 28, weightDistance: 1, weightAngle: 1.2, weightVelocity: 0.6,
};

function setup() {
  const anchors = new AnchorRegistry();
  const good = anchors.add(0, 20, -20);
  const drone = anchors.addDynamic('drone');
  drone.position.set(0, 22, -10);
  const query = {
    origin: new Vector3(), forward: new Vector3(0, 0, -1), velocity: new Vector3(), runSpeed: 9,
    aimOrigin: new Vector3(), aimDir: new Vector3(),
  };
  const lookAt = (p: Vector3) => query.aimDir.copy(p).normalize();
  lookAt(drone.position);
  const pick = (visible: (a: Anchor) => boolean = () => true) =>
    selectAnchor(anchors.all, query, rules, visible);
  return { good, drone, lookAt, pick };
}

describe('priority anchors', () => {
  it('beats a static anchor when looked at from nearby, however high it is', () => {
    const { drone, lookAt, pick } = setup();
    expect(pick()).toBe(drone);
    drone.position.set(0, 90, -10);
    lookAt(drone.position);
    expect(pick()).toBe(drone);
  });

  it('is ignored when looked away from, too far along the ground, or hidden', () => {
    const { good, drone, lookAt, pick } = setup();
    expect(pick((a) => !a.priority)).toBe(good);
    lookAt(good.position);
    expect(pick()).toBe(good);
    drone.position.set(0, 22, -40);
    lookAt(drone.position);
    expect(pick()).toBe(good);
  });
});
