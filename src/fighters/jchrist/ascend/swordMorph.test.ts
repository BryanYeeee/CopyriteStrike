import { Mesh, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { CrossBoard } from '../CrossBoard';

it('turns the entire weapon into uniform white light and restores the wood on stow', () => {
  const cross = new CrossBoard();
  const part = (name: string) => cross.root.getObjectByName(name) as Mesh;
  const wood = part('beam').material;
  cross.setMorph(0, 1, 3);
  const light = cross.blade.material;
  expect(light.color.getHex()).toBe(0xffffff);
  expect(light.vertexColors).toBe(false);
  expect(light.map).toBeNull();
  for (const name of ['Cross shaft', 'beam', 'barL', 'barR']) {
    expect(part(name).material).toBe(light);
  }
  expect(part('grainA').visible).toBe(false);
  expect(part('grainB').visible).toBe(false);
  cross.setMorph(0);
  expect(part('beam').material).toBe(wood);
  expect(part('grainA').visible).toBe(true);
  expect(part('grainB').visible).toBe(true);
  cross.dispose();
});

it('reshapes the same wood above and below the guard in both directions, then still folds into a board', () => {
  const cross = new CrossBoard();
  const shaft = cross.root.getObjectByName('Cross shaft') as Mesh;
  const handle = cross.root.getObjectByName('beam') as Mesh;
  const left = cross.root.getObjectByName('barL') as Mesh;
  const tip = new Vector3();
  const position = shaft.geometry.getAttribute('position');
  let corner = 0;
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) === 1 && position.getX(i) > position.getX(corner)) corner = i;
  }
  const update = (progress: number) => {
    cross.setMorph(0, progress, 3, 0);
    expect(cross.root.getObjectByName('Cross shaft')).toBe(shaft);
    expect(shaft.parent!.visible).toBe(true);
    expect(shaft.parent!.position.y).toBeCloseTo(left.position.y);
    expect(handle.position.y + handle.scale.y / 2).toBeCloseTo(left.position.y);
    shaft.getVertexPosition(corner, tip);
    return tip.x;
  };
  expect(update(0)).toBeCloseTo(0.07);
  const middle = update(0.5);
  expect(middle).toBeGreaterThan(0);
  expect(middle).toBeLessThan(0.07);
  expect(shaft.scale.y).toBeGreaterThan(1);
  expect(update(1)).toBeCloseTo(0);
  expect(shaft.scale.y).toBeCloseTo(3);
  expect(handle.scale.y).toBeCloseTo(0.63);
  expect(update(0.5)).toBeCloseTo(middle);
  expect(update(0)).toBeCloseTo(0.07);
  cross.setMorph(1);
  expect(shaft.parent!.visible).toBe(false);
  expect(handle.scale.y).toBeCloseTo(1.46);
  expect(update(0)).toBeCloseTo(0.07);
  cross.dispose();
});
