import { describe, expect, it } from 'vitest';
import { TRICKS, trickFor, trickPose, type TrickKind, type TrickPose } from './surfTricks';

describe('surf tricks', () => {
  it('picks each of the four jumps differently, then cycles on', () => {
    expect([0, 1, 2, 3].map(trickFor)).toEqual(['kickflip', 'ollie', 'shoveIt', 'heavenly']);
    expect([4, 5, 6, 7].map(trickFor)).toEqual(['ollie', 'shoveIt', 'heavenly', 'ollie']);
  });

  it('every trick ends level, continuous with the board at rest', () => {
    const out: TrickPose = { pitch: 0, yaw: 0, roll: 0 };
    for (const kind of Object.keys(TRICKS) as TrickKind[]) {
      const start = { ...trickPose(kind, 0, out) };
      expect(Math.abs(start.pitch) + Math.abs(start.yaw) + Math.abs(start.roll)).toBeCloseTo(0);
      trickPose(kind, TRICKS[kind].duration, out);
      const turns = (v: number) => Math.abs(v / (Math.PI * 2) - Math.round(v / (Math.PI * 2)));
      expect(turns(out.roll) + turns(out.yaw) + Math.abs(out.pitch)).toBeLessThan(0.51);
    }
  });

  it('turns the way each is named', () => {
    const out: TrickPose = { pitch: 0, yaw: 0, roll: 0 };
    const mid = (kind: TrickKind) => ({ ...trickPose(kind, TRICKS[kind].duration / 2, out) });
    expect(mid('kickflip').roll).toBeGreaterThan(1);
    expect(mid('ollie').pitch).toBeGreaterThan(0.4);
    expect(mid('shoveIt').yaw).toBeGreaterThan(1);
    expect(mid('heavenly').roll).toBeGreaterThan(1);
    expect(mid('heavenly').yaw).toBeGreaterThan(1);
  });
});
