import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { LaunchPath } from './launchPath';

const at = (path: LaunchPath, s: number) => path.at(s, new Vector3());

it('keeps J the same distance behind on a straight line, starting from where he stood', () => {
  const path = new LaunchPath();
  path.start(new Vector3(0, 1, 0), new Vector3(0, 0.5, 1), 2.6);
  expect(at(path, -2.6)).toEqual(new Vector3(0, 0.5, 1));
  expect(at(path, -1.3).z).toBeCloseTo(0.5);
  for (let i = 1; i <= 200; i++) path.advance(new Vector3(0, 1, -0.77 * i));
  expect(path.length).toBeCloseTo(154);
  expect(at(path, path.length - 2.6).distanceTo(path.head)).toBeCloseTo(2.6);
  expect(at(path, path.length + 1)).toEqual(path.head);
});

it('follows the bends, however slowly F went through them', () => {
  const path = new LaunchPath();
  path.start(new Vector3(5, 0, 0), new Vector3(5, 0, 0), 2);
  const n = 3000;
  for (let i = 1; i <= n; i++) path.advance(new Vector3(5 * Math.cos(i * 4 / n), 5 * Math.sin(i * 4 / n), 0));
  expect(path.length).toBeCloseTo(20, 1);
  const p = at(path, path.length - 4);
  expect(p.length()).toBeCloseTo(5, 1);
  expect(p.angleTo(path.head)).toBeCloseTo(4 / 5, 1);
});
