// Spidass's HUD decor: angular webs, straight strands only (docs/gui.md §4).
// Stroke class `a` is the white web, `b` the accent, `c` the second colour.
import type { HudDecor } from '../types';

type Point = [number, number];
type Stroke = 'a' | 'b' | 'c';

/** 0° runs right, 90° down, from the web's centre at (0, 0). */
const polar = (degrees: number, radius: number): Point => [
  Math.cos((degrees * Math.PI) / 180) * radius,
  Math.sin((degrees * Math.PI) / 180) * radius,
];

const line = (points: Point[], stroke: Stroke = 'a', opacity = 1): string => {
  const d = points.map(([x, y]) => `${+x.toFixed(1)} ${+y.toFixed(1)}`).join(' L');
  return `<path class="${stroke}" stroke-opacity="${opacity}" d="M${d}"/>`;
};

/** A quarter web: strands out to `reach`, and rings whose segments sag toward the corner. */
function web(
  strands: number,
  reach: number,
  rings: { at: number; stroke?: Stroke; opacity: number }[],
): string {
  const angles = Array.from({ length: strands }, (_, i) => (90 * i) / (strands - 1));
  const spokes = angles.map((angle) => line([[0, 0], polar(angle, reach)], 'a', 0.75));
  const arcs = rings.flatMap(({ at, stroke, opacity }) =>
    angles.slice(1).map((angle, i) => {
      const from = polar(angles[i]!, at);
      const to = polar(angle, at);
      const middle: Point = [(from[0] + to[0]) * 0.46, (from[1] + to[1]) * 0.46];
      return line([from, middle, to], stroke, opacity);
    }),
  );
  return spokes.join('') + arcs.join('');
}

const frameWeb = (): string =>
  web(5, 25, [{ at: 8, opacity: 1 }, { at: 14, opacity: 0.85 }, { at: 20, opacity: 0.7 }]);

/** Lines fanning out from a bar tip at (0, 20), crossed by three rings. */
function meterCap(): string {
  const tip: Point = [0, 20];
  const ends: Point[] = [[64, 0], [62, 9], [60, 18], [56, 28], [46, 37], [30, 42]];
  const along = (share: number) =>
    ends.map(([x, y]): Point => [x * share, tip[1] + (y - tip[1]) * share]);
  return (
    ends.map((end) => line([tip, end])).join('') +
    line(along(0.3)) +
    line(along(0.55), 'b') +
    line(along(0.8), 'a', 0.8)
  );
}

/** A strip of webbing: two strands tied to each other in a zigzag. */
function edge(): string {
  const ties: Point[] = Array.from({ length: 17 }, (_, i) => [i * 6.25, i % 2 ? 7 : 1]);
  return line([[0, 1], [100, 1]]) + line([[0, 7], [100, 7]], 'b') + line(ties, 'a', 0.7);
}

export const SPIDASS_DECOR: HudDecor = {
  corner: web(7, 220, [
    { at: 28, opacity: 1 },
    { at: 56, opacity: 0.95 },
    { at: 88, stroke: 'b', opacity: 1 },
    { at: 124, opacity: 0.8 },
    { at: 164, stroke: 'c', opacity: 1 },
    { at: 208, opacity: 0.6 },
  ]),
  edge: edge(),
  node:
    line([[0, 0], [14, 14]]) +
    line([[14, 0], [0, 14]]) +
    line([[7, 0], [7, 14]]) +
    line([[0, 7], [14, 7]]) +
    line([[7, 3], [11, 7], [7, 11], [3, 7], [7, 3]], 'b'),
  panel: web(5, 120, [
    { at: 20, opacity: 0.7 },
    { at: 42, opacity: 0.55 },
    { at: 68, opacity: 0.45 },
    { at: 96, opacity: 0.35 },
  ]),
  portraitFrame: `${frameWeb()}<g transform="rotate(180 50 50)">${frameWeb()}</g>`,
  meterCap: meterCap(),
};
