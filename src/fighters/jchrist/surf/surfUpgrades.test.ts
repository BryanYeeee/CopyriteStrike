import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { HolyRing, RING_REACH, RING_TIME } from './HolyRing';
import { SurfRider } from './SurfRider';
import { backflipLift, boardScaleFor, isBackflip, ringAllowed, SURF_STANCE_POSES } from './surfTricks';
import { surfSection, type SurfTuning } from './tuning';

const t = Object.fromEntries(
  Object.entries(surfSection.params).map(([k, p]) => [k, p.def]),
) as unknown as SurfTuning;

describe('surf rules', () => {
  it('the board is bigger as the cross morphs into it', () => {
    expect(boardScaleFor(0, 1.5)).toBe(1);
    expect(boardScaleFor(0.5, 1.5)).toBeCloseTo(1.25);
    expect(boardScaleFor(1, 1.5)).toBe(1.5);
    expect(boardScaleFor(2, 1.5)).toBe(1.5);
  });

  it('only a sprinting ground jump backflips', () => {
    expect(isBackflip(true, false)).toBe(true);
    expect(isBackflip(false, false)).toBe(false);
    expect(isBackflip(true, true)).toBe(false);
  });

  it('a backflip rises to its height at mid-flip and is back on the deck at the end', () => {
    expect(backflipLift(0, 0.6, 0.5)).toBeCloseTo(0);
    expect(backflipLift(0.3, 0.6, 0.5)).toBeCloseTo(0.5);
    expect(backflipLift(0.6, 0.6, 0.5)).toBeCloseTo(0);
    expect(backflipLift(5, 0.6, 0.5)).toBeCloseTo(0);
  });

  it('keeps the surf stance in the air instead of the soaring fall pose', () => {
    for (const pose of ['jump', 'fall', 'doubleJump', 'run', 'idle']) expect(SURF_STANCE_POSES).toContain(pose);
    expect(SURF_STANCE_POSES).not.toContain('roll');
  });

  it('the holy ring never surrounds a cross', () => {
    expect(ringAllowed(0)).toBe(false);
    expect(ringAllowed(0.89)).toBe(false);
    expect(ringAllowed(0.9)).toBe(true);
  });
});

describe('HolyRing', () => {
  it('widens to 3 m with twelve rays and fades out over half a second', () => {
    const ring = new HolyRing();
    ring.update(0.1, new Vector3(), null);
    expect(ring.root.visible).toBe(false); // nothing until it is set off
    ring.trigger();
    ring.update(0.01, new Vector3(1, 2, 3), null);
    expect(ring.root.visible).toBe(true);
    expect(ring.root.position.toArray()).toEqual([1, 2, 3]);
    expect(ring.root.children.filter((c) => (c as { isMesh?: boolean }).isMesh && (c as never as { geometry: { type: string } }).geometry.type === 'PlaneGeometry')).toHaveLength(12);
    ring.update(RING_TIME - 0.02, new Vector3(), null);
    const outer = (ring as never as { ring: { scale: { x: number } } }).ring.scale.x * 0.62;
    expect(outer).toBeGreaterThan(RING_REACH * 0.9);
    expect(outer).toBeLessThanOrEqual(RING_REACH + 1e-6);
    ring.update(0.05, new Vector3(), null);
    expect(ring.root.visible).toBe(false);
  });
});

describe('SurfRider upgrades', () => {
  function rig() {
    const placed: { y: number; scale: number }[] = [];
    const props = {
      boardMorph: null as number | null,
      crossToHand: vi.fn(), stowCross: vi.fn(),
      cross: {
        content: { rotation: { x: 0, set: vi.fn() } }, free: vi.fn(),
        place: (p: Vector3, _q: unknown, scale: number) => placed.push({ y: p.y, scale }),
      },
    };
    const rider = new SurfRider(props as never, t);
    const snap = {
      position: new Vector3(), velocity: new Vector3(), facingYaw: 0, grounded: true,
    } as never;
    const feed = { phase: 'mounting' as never, mountProgress: 0, resets: 0 };
    const step = (n = 1, dt = 1 / 60) => { for (let i = 0; i < n; i++) rider.update(snap, dt, feed, null); };
    return { props, rider, feed, step, placed };
  }

  it('turns the cross into the board through the mount, and back on dismount', () => {
    const { props, rider, feed, step } = rig();
    step();
    expect(rider.mode).toBe('mount');
    expect(props.boardMorph).toBe(0);
    feed.mountProgress = 0.3; step(); // pulled
    feed.mountProgress = 0.55; step();
    expect(props.boardMorph).toBeGreaterThan(0);
    expect(props.boardMorph).toBeLessThan(1);
    feed.mountProgress = 0.75; step();
    expect(props.boardMorph).toBe(1);
    feed.phase = 'riding' as never; step();
    expect(rider.mode).toBe('riding');
    expect(props.boardMorph).toBe(1);
    feed.phase = 'off' as never; step();
    expect(rider.mode).toBe('dismount');
    step(20);
    expect(props.boardMorph).toBeLessThan(1);
  });

  it('puts the bigger board on the deck, higher for its thickness', () => {
    const { rider, feed, step, placed } = rig();
    step(); feed.mountProgress = 0.8; step(); feed.phase = 'riding' as never;
    step(120);
    const last = placed[placed.length - 1]!;
    expect(last.scale).toBeCloseTo(t.boardScale);
    expect(rider.lift).toBeCloseTo(t.boardHover + 0.06 * t.boardScale, 1);
  });

  it('a backflip lifts him off the deck and back, while the board stays put', () => {
    const { rider, feed, step, placed } = rig();
    step(); feed.mountProgress = 0.8; step(); feed.phase = 'riding' as never;
    step(120);
    const deck = placed[placed.length - 1]!.y;
    const base = rider.lift;
    rider.jumped(false, true);
    expect(rider.currentTrick).toBeNull(); // not a kickflip
    let peak = 0;
    for (let i = 0; i < Math.round(t.backflipTime * 60) + 4; i++) {
      step();
      peak = Math.max(peak, rider.lift - base);
      expect(Math.abs(placed[placed.length - 1]!.y - deck)).toBeLessThan(0.1); // the board stays on the deck (it only bobs)
    }
    expect(peak).toBeGreaterThan(t.backflipHeight * 0.8); // the deck bobs a little under it
    expect(peak).toBeLessThan(t.backflipHeight * 1.1);
    expect(rider.lift).toBeCloseTo(base, 1);
  });

  it('an ordinary jump is still the kickflip', () => {
    const { rider, feed, step } = rig();
    step(); feed.mountProgress = 0.8; step(); feed.phase = 'riding' as never;
    step(10);
    rider.jumped(false, false);
    expect(rider.currentTrick).toBe('kickflip');
  });
});
