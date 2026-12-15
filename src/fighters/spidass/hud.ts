// Spidass's HUD decor: angular webs, straight strands only (docs/gui.md §4).
// Stroke class `a` takes the accent, `b` the fine red.
import type { HudDecor } from '../types';

type Point = [number, number];

/** 0° runs right, 90° down, from the web's centre at (0, 0). */
const polar = (degrees: number, radius: number): Point => [
  Math.cos((degrees * Math.PI) / 180) * radius,
  Math.sin((degrees * Math.PI) / 180) * radius,
];

const line = (points: Point[], stroke: 'a' | 'b' = 'a', opacity = 1): string => {
  const d = points.map(([x, y]) => `${+x.toFixed(1)} ${+y.toFixed(1)}`).join(' L');
  return `<path class="${stroke}" stroke-opacity="${opacity}" d="M${d}"/>`;
};

/** Five strands and three rings, each ring segment sagging 6 % toward the corner. */
function cornerWeb(): string {
  const angles = [0, 20, 45, 70, 90];
  const strands = angles.map((angle) =>
    line([[0, 0], polar(angle, 220)], angle === 45 ? 'b' : 'a', 0.5));
  const rings = [[48, 0.7], [104, 0.45], [168, 0.22]].map(([radius, opacity], ring) => {
    const segments = angles.slice(1).map((angle, i) => {
      const from = polar(angles[i]!, radius!);
      const to = polar(angle, radius!);
      const middle: Point = [(from[0] + to[0]) * 0.47, (from[1] + to[1]) * 0.47];
      return line([from, middle, to], ring === 1 ? 'b' : 'a', opacity);
    });
    return segments.join('');
  });
  return strands.join('') + rings.join('');
}

/** A small corner web for the portrait frame's top left. */
function frameWeb(): string {
  const angles = [0, 45, 90];
  return (
    angles.map((a) => line([[0, 0], polar(a, 26)], a === 45 ? 'b' : 'a', 0.9)).join('') +
    [10, 20].map((r) => line(angles.map((a) => polar(a, r)), 'a', 0.7)).join('')
  );
}

/** Lines fanning out from a bar tip at (0, 20), crossed by two rings. */
function meterCap(): string {
  const tip: Point = [0, 20];
  const ends: Point[] = [[64, 2], [60, 13], [56, 28], [40, 37]];
  const along = (share: number) =>
    ends.map(([x, y]): Point => [x * share, tip[1] + (y - tip[1]) * share]);
  return (
    [0.95, 0.6, 0.8, 0.45].map((o, i) => line([tip, ends[i]!], 'a', o)).join('') +
    line(along(0.35), 'a', 0.7) +
    line(along(0.7), 'b', 0.8)
  );
}

export const SPIDASS_DECOR: HudDecor = {
  corner: cornerWeb(),
  // Stretched to the panel: a hairline with a short anchor strand at each end.
  edge:
    line([[0, 6.5], [1.4, 1], [98.6, 1], [100, 6.5]], 'a', 0.6) +
    line([[74, 3.5], [78.3, 3.5]], 'b'),
  node:
    line([[0, 0], [14, 14]]) +
    line([[14, 0], [0, 14]], 'b') +
    line([[7, 5], [9, 7], [7, 9], [5, 7], [7, 5]]),
  portraitFrame: `${frameWeb()}<g transform="rotate(180 50 50)">${frameWeb()}</g>`,
  meterCap: meterCap(),
};
