import { type BufferGeometry, Euler, Quaternion, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { BELTS, BODY, FLAT, FOOT, FOOTPRINT, HEAD, LENGTH, radiusAt, ROUND, stalkUp, STALK } from './anatomy';
import { bodyGeometry, shadowGeometry, slice } from './bodyMesh';
import { barrelGeometry, gunGeometry, hatGeometry, shellGeometry } from './gearMesh';
import { fangGeometry, headGeometry, jawGeometry, tongueGeometry } from './headMesh';
import { cogGeometry, launcherGeometry, rocketGeometry, rodGeometry } from './launcherMesh';
import { NeckBend } from './neckBend';
import { Spine } from './Spine';

it('is a third of the arena wall long, three M-Men in radius and four across the cheek', () => {
  expect(LENGTH).toBeCloseTo(428.7, 0);
  expect(radiusAt(120)).toBeCloseTo(BODY, 1);
  expect(HEAD / BODY).toBeCloseTo(4 / 3);
  expect(radiusAt(LENGTH)).toBeLessThan(2.5);
});

it('stands its tail up high without stretching it', () => {
  expect(stalkUp(STALK)).toBeGreaterThan(30);
  expect(FOOTPRINT).toBeLessThan(LENGTH - 22);
  expect(BELTS.every((back) => back < FOOT - 60)).toBe(true);
});

it('is the same shape to look at as it is to stand on', () => {
  for (let a = 0; a < Math.PI * 2; a += 0.1) {
    const [x, y] = slice(a, 0.98).map((v) => Math.max(0, Math.abs(v) - FLAT)) as [number, number];
    expect(Math.abs(Math.hypot(x, y) - ROUND)).toBeLessThan(0.05);
  }
});

it('bends its neck to meet the back of its skull, however it holds its head', () => {
  const spine = new Spine(), neck = new NeckBend(), size = 9.6;
  spine.trail.bury(0, 0, 0, 0, -1, 0);
  spine.now.travelled = spine.trail.travelled;
  const middle = spine.at(0, new Vector3()).setY(24), turn = new Quaternion(), p = new Vector3(), last = new Vector3(), before = new Vector3();
  for (const pitch of [-0.3, 0, 0.5, 1]) for (const yaw of [-0.7, 0, 0.7]) {
    turn.setFromEuler(new Euler(-pitch, yaw + Math.PI, 0, 'YXZ'));
    neck.aim(spine, middle, turn, size, spine.now);
    for (let back = 0; back < 80; back += 1) {
      spine.at(back, p);
      neck.place(back, p);
      // In one piece, and never folded back on itself.
      if (back) expect(p.distanceTo(last), `${pitch} ${yaw} at ${back}`).toBeLessThan(2);
      if (back > 1) expect(p.clone().sub(last).dot(before), `${pitch} ${yaw} at ${back}`).toBeGreaterThan(0);
      before.subVectors(p, last);
      last.copy(p);
      if (back < 18) expect(p.distanceTo(new Vector3(0, 0, -back).applyQuaternion(turn).add(middle))).toBeLessThan(size * 0.21);
    }
  }
});

it('builds sound meshes', () => {
  const meshes: [string, BufferGeometry][] = [
    ['body', bodyGeometry()], ['shadow', shadowGeometry()], ['head', headGeometry()], ['jaw', jawGeometry()], ['tongue', tongueGeometry()],
    ['hat', hatGeometry()], ['gun', gunGeometry()], ['barrels', barrelGeometry()], ['shell', shellGeometry()], ['fangs', fangGeometry()], ['launcher', launcherGeometry()], ['cog', cogGeometry(0)], ['rods', rodGeometry()], ['rocket', rocketGeometry()],
  ];
  for (const [name, geometry] of meshes) {
    for (const [key, attribute] of Object.entries(geometry.attributes)) {
      expect(attribute.array.every(Number.isFinite), `${name} ${key}`).toBe(true);
    }
    const corners = geometry.index?.count ?? geometry.attributes.position!.count;
    expect(corners / 3, name).toBeLessThan(90000);
    expect(corners, name).toBeGreaterThan(0);
  }
});
