// J Christ's HUD decor (docs/characters/j-christ.md §12): a halo seen edge-on, a sunburst of rays,
// fine double lines and small Latin crosses. Strokes only; `a` is the white web, `b` the gold
// accent, `c` the ivory second colour. Never a cross in a circle, stained glass or arches.
import type { HudDecor } from '../types';

type Stroke = 'a' | 'b' | 'c';
const p = (d: string, stroke: Stroke = 'b', opacity = 1): string =>
  `<path class="${stroke}" stroke-opacity="${opacity}" d="${d}"/>`;

/** A quarter arc about (0, 0), from the top edge to the left edge. */
const arc = (r: number): string => `M${r} 0A${r} ${r} 0 0 1 0 ${r}`;

/** A fan of rays out from the corner, long and short in turn. */
const rays = (count: number, from: number, long: number, short: number, opacity: number): string => {
  let out = '';
  for (let i = 0; i < count; i++) {
    const a = ((i + 0.5) / count) * (Math.PI / 2);
    const to = i % 2 ? short : long;
    const x = (r: number) => (Math.cos(a) * r).toFixed(1);
    const y = (r: number) => (Math.sin(a) * r).toFixed(1);
    out += p(`M${x(from)} ${y(from)}L${x(to)} ${y(to)}`, i % 2 ? 'c' : 'b', opacity);
  }
  return out;
};

/** A puffy cloud with a flat base at (x, y), `s` its bump size. */
const cloud = (x: number, y: number, s: number, stroke: Stroke = 'c', opacity = 0.9): string =>
  p(`M${x} ${y}h${4 * s}a${s} ${s} 0 0 0 0 ${-1.6 * s}a${1.1 * s} ${1.1 * s} 0 0 0 ${-1.4 * s} ${-1.2 * s}` +
    `a${1.3 * s} ${1.3 * s} 0 0 0 ${-2 * s} ${0.3 * s}a${s} ${s} 0 0 0 ${-0.6 * s} ${2.5 * s}z`, stroke, opacity);

/** A Latin cross, `h` tall. Never inside a ring. */
const cross = (x: number, y: number, h: number, stroke: Stroke = 'b', opacity = 1): string =>
  p(`M${x} ${y}v${h}M${x - h * 0.3} ${y + h * 0.3}h${h * 0.6}`, stroke, opacity);

/** A four-point sparkle. */
const spark = (x: number, y: number, r: number): string =>
  p(`M${x} ${y - r}L${x + r * 0.25} ${y - r * 0.25} ${x + r} ${y} ${x + r * 0.25} ${y + r * 0.25} ${x} ${y + r} ${x - r * 0.25} ${y + r * 0.25} ${x - r} ${y} ${x - r * 0.25} ${y - r * 0.25}z`, 'b', 0.9);

export const JCHRIST_DECOR: HudDecor = {
  bold: true,
  corner:
    // A halo's worth of arcs, a sunburst fanning out of the corner, clouds drifting across it
    // and crosses and sparkles between.
    p(arc(110), 'b', 0.95) + p(arc(140), 'c', 0.7) + p(arc(175), 'b', 0.6) + p(arc(205), 'c', 0.4) +
    rays(15, 115, 218, 175, 0.75) +
    p('M7 0V220', 'b', 0.5) + p('M12 0V220', 'c', 0.45) + p('M0 7H220', 'b', 0.5) + p('M0 12H220', 'c', 0.45) +
    cloud(100, 190, 8) + cloud(170, 120, 7, 'a', 0.9) + cloud(150, 205, 5) + cloud(196, 70, 5, 'a', 0.85) + cloud(24, 200, 5, 'a', 0.8) +
    cross(150, 150, 42, 'b', 1) + cross(196, 180, 26, 'c', 0.9) + cross(120, 100, 24, 'c', 0.85) + cross(30, 130, 24, 'b', 0.85) + cross(196, 112, 20, 'b', 0.8) +
    spark(130, 60, 8) + spark(180, 150, 6) + spark(110, 150, 5) + spark(205, 40, 5) + spark(90, 205, 5),
  edge:
    p('M0 3H100', 'b') + p('M0 5H100', 'c', 0.8) + p('M50 0.5 54 4 50 7.5 46 4z', 'b') +
    p('M3 1v6M1 3h4', 'c') + p('M97 1v6M95 3h4', 'c'),
  node: p('M7 0 8.5 5.5 14 7 8.5 8.5 7 14 5.5 8.5 0 7 5.5 5.5z', 'b'),
  panel:
    p('M4 64V4H64', 'b', 0.9) + p('M12 48V12H48', 'c', 0.55) + p('M12 30A18 18 0 0 1 30 12', 'b', 0.8) +
    cross(34, 20, 26, 'b', 0.95) + cloud(52, 46, 3.5, 'c', 0.8) + spark(70, 14, 5) + '<circle class="b" cx="20" cy="20" r="1.6"/>',
  portraitFrame:
    p('M10 9Q50 -9 90 9', 'b', 0.9) + p('M2 16V2H16', 'b') + p('M84 2H98V16', 'b') +
    p('M2 84V98H16', 'b') + p('M98 84V98H84', 'b'),
  meterCap:
    p('M0 20 60 9', 'b', 0.8) + p('M0 20H62', 'c') + p('M0 20 60 31', 'b', 0.8) +
    p('M60 16 64 20 60 24 56 20z', 'b'),
};
