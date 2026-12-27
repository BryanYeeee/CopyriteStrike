import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { spidass } from '../../spidass/definition';
import { F_HEIGHT, fanAt, laneYaw, REST, sideOf, slot } from './formation';

const { spacing, lane } = REST;

it('makes F as tall as Spidass', () => {
  expect(F_HEIGHT).toBe(spidass.body.standingHeight);
});

it('puts J to the right and a little behind F, and F to the left of J', () => {
  const j = slot(new Vector3(), 0, sideOf(false), spacing, lane, new Vector3());
  expect(j.x).toBeCloseTo(1.57, 2);
  expect(j.z).toBeCloseTo(0.65, 2);
  const f = slot(new Vector3(), 0, sideOf(true), spacing, lane, new Vector3());
  expect(f.x).toBeCloseTo(-j.x);
  expect(f.z).toBeCloseTo(j.z);
});

it('is symmetric: from the partner’s lane, the old leader is already in the slot', () => {
  for (const jLeads of [false, true]) {
    for (const yaw of [0, 0.7, -2.4, Math.PI]) {
      for (const angle of [lane, 0.3, 1.2]) {
        const feet = new Vector3(3, 1, -2);
        const partner = slot(feet, yaw, sideOf(jLeads), spacing, angle, new Vector3());
        const back = slot(partner, laneYaw(yaw, sideOf(jLeads), angle), sideOf(!jLeads), spacing, angle, new Vector3());
        expect(back.distanceTo(feet)).toBeLessThan(1e-6);
      }
    }
  }
});

it('opens the lane 45° outward and closes it between 1 and 4 m/s', () => {
  expect(laneYaw(0, sideOf(false), lane)).toBeCloseTo(-Math.PI / 4);
  expect(laneYaw(0, sideOf(true), lane)).toBeCloseTo(Math.PI / 4);
  expect([0, 1, 2.5, 4, 13].map(fanAt)).toEqual([1, 1, 0.5, 0, 0]);
});
