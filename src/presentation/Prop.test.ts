import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Prop, type SocketSource } from './Prop';

function source(at: Vector3): SocketSource {
  return {
    getSocketFrame: (_name, pos, quat) => {
      pos.copy(at);
      quat.identity();
      return true;
    },
  };
}

describe('Prop', () => {
  it('appears on its socket the first time, with no blend from the origin', () => {
    const hand = new Vector3(3, 2, 1);
    const prop = new Prop();
    prop.held(source(hand), 'handL', { offset: [0, -1, 0], blendTime: 0.5 });
    prop.update(1 / 60);
    expect(prop.root.visible).toBe(true);
    expect(prop.root.position.toArray()).toEqual([3, 1, 1]);
  });

  it('blends into the hand without a jump when it is caught', () => {
    const hand = new Vector3(0, 1, 0);
    const prop = new Prop();
    prop.held(source(hand), 'handL');
    prop.update(1 / 60);
    prop.free();
    prop.place(new Vector3(10, 1, 0), new Quaternion());
    prop.update(1 / 60);
    expect(prop.root.position.x).toBeCloseTo(10);

    prop.held(source(hand), 'handL', { blendTime: 0.12 });
    let last = prop.root.position.x;
    let worst = 0;
    for (let i = 0; i < 20; i++) {
      prop.update(1 / 60);
      worst = Math.max(worst, Math.abs(prop.root.position.x - last));
      last = prop.root.position.x;
    }
    expect(prop.root.position.x).toBeCloseTo(0);
    expect(worst).toBeLessThan(10 / 4); // many steps, never one hop across
  });

  it('scales out and in with hide and show', () => {
    const prop = new Prop();
    prop.held(source(new Vector3()), 'back');
    prop.update(1 / 60);
    prop.hide(0.2);
    for (let i = 0; i < 6; i++) prop.update(1 / 60);
    expect(prop.root.scale.x).toBeLessThan(1);
    expect(prop.root.scale.x).toBeGreaterThan(0.01);
    for (let i = 0; i < 20; i++) prop.update(1 / 60);
    expect(prop.root.visible).toBe(false);
    prop.show(0.2);
    for (let i = 0; i < 20; i++) prop.update(1 / 60);
    expect(prop.root.scale.x).toBeCloseTo(1);
    expect(prop.root.visible).toBe(true);
  });
});
