// George's HUD decor (docs/characters/george-pig.md §15): toy blocks, studs and mud for the pig;
// back plates, claws and footprints for the dinosaur. Strokes only; `a` is white, `b` the accent,
// `c` the second colour. Original shapes.
import type { FighterUi, HudDecor } from '../types';

type Stroke = 'a' | 'b' | 'c';
const p = (d: string, stroke: Stroke = 'b', opacity = 1): string =>
  `<path class="${stroke}" stroke-opacity="${opacity}" d="${d}"/>`;
const stud = (cx: number, cy: number, r = 2.2, stroke: Stroke = 'b', opacity = 1): string =>
  `<circle class="${stroke}" stroke-opacity="${opacity}" cx="${cx}" cy="${cy}" r="${r}"/>`;

/** A mud splat outline: an irregular blob with a drip. */
const splat = (x: number, y: number, s: number, opacity: number): string =>
  p(
    `M${x} ${y + 4 * s}q${-6 * s} ${-2 * s} ${-4 * s} ${-8 * s}t${8 * s} ${-6 * s}q${8 * s} ${-2 * s} ` +
    `${9 * s} ${5 * s}t${-4 * s} ${8 * s}v${5 * s}q${-1 * s} ${3 * s} ${-2 * s} 0v${-5 * s}z`,
    'c', opacity,
  );

const studsAlong = (n: number, step: number, y: number, r = 1.4): string => {
  let out = '';
  for (let i = 0; i < n; i++) out += stud(6 + i * step, y, r, 'b', 0.8);
  return out;
};

export const GEORGE_DECOR: HudDecor = {
  corner:
    // Two bricks along the top and the left edge, with studs.
    p('M4 4h60a4 4 0 0 1 4 4v14H4z', 'b', 0.55) + studsAlong(4, 14, 4) +
    p('M4 4v60a4 4 0 0 0 4 4h14V4z', 'b', 0.55) +
    stud(4, 12, 1.4, 'b', 0.8) + stud(4, 26, 1.4, 'b', 0.8) + stud(4, 40, 1.4, 'b', 0.8) +
    p('M68 8h50a4 4 0 0 1 4 4v10H68z', 'c', 0.35) +
    splat(110, 70, 1.1, 0.5) + splat(140, 105, 0.8, 0.35) + splat(165, 140, 0.55, 0.22) +
    // A tiny dinosaur outline.
    p('M26 36l3-2v-5l2-2h4l1.5 1.5v1.500l-2 .5.5 4h-2l-.5-2-2 2z', 'a', 0.5),
  edge:
    p('M2 1h96a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2z', 'b', 0.8) +
    studsAlong(8, 12, 0.5, 0.9),
  node: stud(7, 7, 6, 'b') + stud(7, 7, 2.5, 'c'),
  panel:
    p('M4 64V8a4 4 0 0 1 4-4H64', 'b', 0.9) + p('M12 48V16a4 4 0 0 1 4-4H48', 'c', 0.5) +
    stud(14, 14, 2, 'b', 0.9) + stud(26, 14, 2, 'b', 0.9),
  portraitFrame:
    p('M3 3h94v94H3z', 'b', 0.5) +
    p('M14 3v10q0 5 4 0v-10M40 3v14q0 5 4 0V3M66 3v8q0 5 4 0V3M86 3v12q0 4 3 0V3', 'c', 0.85) +
    stud(8, 92, 1.4, 'b', 0.8) + stud(92, 92, 1.4, 'b', 0.8),
  meterCap:
    p('M0 12h50a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4H0z', 'b', 0.8) + stud(30, 12, 2, 'c') +
    splat(58, 34, 0.5, 0.7),
};

/** Back plates along an edge, as triangles pointing out. */
const plates = (axis: 'x' | 'y', n: number, step: number, size: number, stroke: Stroke, o: number): string => {
  let out = '';
  for (let i = 0; i < n; i++) {
    const t = 8 + i * step;
    out += axis === 'x'
      ? p(`M${t} 3l${size / 2} ${size}l${size / 2} ${-size}`, stroke, o)
      : p(`M3 ${t}l${size} ${size / 2}l${-size} ${size / 2}`, stroke, o);
  }
  return out;
};

export const GEORGE_DINO_DECOR: HudDecor = {
  corner:
    plates('x', 8, 18, 12, 'b', 0.6) + plates('y', 8, 18, 12, 'b', 0.6) +
    // Three claw scratches and a footprint.
    p('M70 40q20 30 30 80M82 34q20 30 30 80M94 28q20 30 30 80', 'c', 0.4) +
    p('M30 60q-4-8 0-10t4 4M38 56q-3-9 1-10t3 5M46 60q-2-8 2-8t2 6M36 64q5 6 10 0q3 6-5 8t-5-8z', 'b', 0.5),
  edge:
    p('M0 7l5-6 5 6 5-6 5 6 5-6 5 6 5-6 5 6 5-6 5 6 5-6 5 6 5-6 5 6 5-6 5 6 5-6 5 6 5-6 5 6', 'b', 0.85),
  node:
    p('M7 12q-2-3 0-4t2 3M3 9q-2-3 0-4t2 3M11 9q-1-3 1-4t2 3M5 13q2 2 5 0q2 2-2 2t-3-2z', 'b'),
  panel:
    p('M4 64V8a4 4 0 0 1 4-4H64', 'b', 0.9) + p('M14 46l6-6M22 52l6-6M14 34l6-6', 'c', 0.6) +
    p('M10 20q10 2 14 12', 'b', 0.5),
  portraitFrame:
    p('M3 3h94v94H3z', 'b', 0.5) + plates('x', 9, 10, 8, 'c', 0.9),
  meterCap:
    p('M0 12h40q10 0 14 6t6 14q-8-2-12-8t-14-6H0z', 'b', 0.8) + p('M54 18l8 14', 'c', 0.9),
};

export const GEORGE_UI: FighterUi = {
  accent: '#3f8efc',
  accent2: '#ffd23f',
  decor: GEORGE_DECOR,
  portrait: { height: 1.304, distance: 1.91 },
};

export const GEORGE_DINO_UI: FighterUi = {
  accent: '#4cc46a',
  accent2: '#ff6a3d',
  decor: GEORGE_DINO_DECOR,
  portrait: { height: 1.14, distance: 2.04 },
};
