import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { PATCH_POOL, SurfacePatches, type PatchKind } from './SurfacePatches';

const UP = new Vector3(0, 1, 0);
const at = (x: number, y = 0, z = 0) => new Vector3(x, y, z);
const kind = (id: string, extra: Partial<PatchKind> = {}): PatchKind => ({
  id, radius: 1, lifetime: 5, max: 8, ...extra,
});
const alive = (s: SurfacePatches) => s.all.filter((p) => p.alive);

describe('SurfacePatches', () => {
  it('ages patches and removes them at their lifetime', () => {
    const s = new SurfacePatches();
    s.spawn(kind('mud'), at(0), UP, 'a');
    s.tick(4.9);
    expect(alive(s)).toHaveLength(1);
    s.tick(0.2);
    expect(alive(s)).toHaveLength(0);
  });

  it('reads lifetime live, so a change applies to existing patches', () => {
    const k = { id: 'mud', radius: 1, lifetime: 5, max: 8 };
    const s = new SurfacePatches();
    s.spawn(k, at(0), UP, 'a');
    s.tick(2);
    k.lifetime = 1;
    s.tick(0.1);
    expect(alive(s)).toHaveLength(0);
  });

  it("recycles the owner's oldest of the kind past the kind's max", () => {
    const s = new SurfacePatches();
    const k = kind('mud', { max: 2 });
    const first = s.spawn(k, at(0), UP, 'a');
    s.tick(1);
    s.spawn(k, at(5), UP, 'a');
    s.tick(1);
    const other = s.spawn(k, at(9), UP, 'b');
    const serial = first.serial;
    const third = s.spawn(k, at(7), UP, 'a');
    expect(third).toBe(first); // the oldest of a's mud was reused
    expect(third.serial).not.toBe(serial);
    expect(other.alive).toBe(true);
    expect(alive(s).filter((p) => p.ownerId === 'a')).toHaveLength(2);
  });

  it("doesn't count another kind toward the max", () => {
    const s = new SurfacePatches();
    s.spawn(kind('mud', { max: 1 }), at(0), UP, 'a');
    s.spawn(kind('water', { max: 1 }), at(1), UP, 'a');
    expect(alive(s)).toHaveLength(2);
  });

  it('recycles the oldest of all when the pool is full', () => {
    const s = new SurfacePatches();
    const k = kind('mud', { max: 1000 });
    for (let i = 0; i < PATCH_POOL; i++) {
      s.spawn(k, at(i), UP, `o${i}`);
      s.tick(0.01);
    }
    const oldest = s.all.find((p) => p.ownerId === 'o0')!;
    const fresh = s.spawn(k, at(100), UP, 'new');
    expect(fresh).toBe(oldest);
    expect(alive(s)).toHaveLength(PATCH_POOL);
  });

  it('flags floors by the normal at spawn', () => {
    const s = new SurfacePatches();
    const k = kind('mud');
    expect(s.spawn(k, at(0), UP, 'a').floor).toBe(true);
    expect(s.spawn(k, at(0), new Vector3(1, 0, 0), 'a').floor).toBe(false);
    expect(s.spawn(k, at(0), new Vector3(0, -1, 0), 'a').floor).toBe(false);
    const slope = new Vector3(Math.sin(0.7), Math.cos(0.7), 0); // 40°
    expect(s.spawn(k, at(0), slope, 'a').floor).toBe(true);
    const steep = new Vector3(Math.sin(1.0), Math.cos(1.0), 0); // 57°
    expect(s.spawn(k, at(0), steep, 'a').floor).toBe(false);
  });

  describe('nearestFloor', () => {
    it('finds the nearest patch that contains the point, with slack', () => {
      const s = new SurfacePatches();
      const k = kind('mud');
      s.spawn(k, at(0), UP, 'a');
      const near = s.spawn(k, at(1.5), UP, 'a');
      expect(s.nearestFloor(at(1.2), 'mud', 'a', 0, 1)).toBe(near);
      expect(s.nearestFloor(at(2.6), 'mud', 'a', 0, 1)).toBeNull();
      expect(s.nearestFloor(at(2.6), 'mud', 'a', 0.2, 1)).toBe(near);
    });

    it('respects the vertical reach', () => {
      const s = new SurfacePatches();
      s.spawn(kind('mud'), at(0), UP, 'a');
      expect(s.nearestFloor(at(0, 0.5), 'mud', 'a', 0, 0.6)).not.toBeNull();
      expect(s.nearestFloor(at(0, 0.7), 'mud', 'a', 0, 0.6)).toBeNull();
    });

    it('ignores other owners, other kinds, spent patches and walls', () => {
      const s = new SurfacePatches();
      const k = kind('mud');
      s.spawn(k, at(0), UP, 'b');
      s.spawn(kind('water'), at(0), UP, 'a');
      s.spawn(k, at(0), new Vector3(1, 0, 0), 'a');
      const spent = s.spawn(k, at(0), UP, 'a');
      spent.spent = true;
      expect(s.nearestFloor(at(0), 'mud', 'a', 0.5, 1)).toBeNull();
    });
  });

  it('reads the radius live and keeps the scale captured at spawn', () => {
    const k = { id: 'mud', radius: 1, lifetime: 5, max: 8 };
    const s = new SurfacePatches();
    const big = s.spawn(k, at(0), UP, 'a', 2.5);
    const small = s.spawn(k, at(9), UP, 'a');
    expect(s.radiusOf(big)).toBe(2.5);
    k.radius = 2;
    expect(s.radiusOf(big)).toBe(5);
    expect(s.radiusOf(small)).toBe(2);
  });

  it('stores the tag', () => {
    const s = new SurfacePatches();
    expect(s.spawn(kind('mud'), at(0), UP, 'a', 1, 1).tag).toBe(1);
  });

  it('clears one owner or all', () => {
    const s = new SurfacePatches();
    const k = kind('mud');
    s.spawn(k, at(0), UP, 'a');
    s.spawn(k, at(1), UP, 'b');
    s.clear('a');
    expect(alive(s).map((p) => p.ownerId)).toEqual(['b']);
    s.clear();
    expect(alive(s)).toHaveLength(0);
  });
});
