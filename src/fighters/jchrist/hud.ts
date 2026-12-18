// J Christ's HUD decor (docs/characters/j-christ.md §12): a halo seen edge-on, a sunburst of rays,
// fine double lines and small Latin crosses. Strokes only; `a` is the white web, `b` the gold
// accent, `c` the ivory second colour. Never a cross in a circle, stained glass or arches.
import type { HudDecor } from '../types';

type Stroke = 'a' | 'b' | 'c';
const p = (d: string, stroke: Stroke = 'b', opacity = 1): string =>
  `<path class="${stroke}" stroke-opacity="${opacity}" d="${d}"/>`;

/** A quarter arc about (0, 0), from the top edge to the left edge. */
const arc = (r: number): string => `M${r} 0A${r} ${r} 0 0 1 0 ${r}`;

const rays = (): string => {
  let out = '';
  for (let i = 0; i < 9; i++) {
    const a = ((i + 0.5) / 9) * (Math.PI / 2);
    const x = (r: number) => (Math.cos(a) * r).toFixed(1);
    const y = (r: number) => (Math.sin(a) * r).toFixed(1);
    out += p(`M${x(100)} ${y(100)}L${x(130)} ${y(130)}`, 'c', 0.35);
  }
  return out;
};

export const JCHRIST_DECOR: HudDecor = {
  corner:
    p(arc(90), 'b', 0.6) + p(arc(150), 'b', 0.25) + rays() +
    p('M6 0V200', 'b', 0.25) + p('M10 0V200', 'c', 0.25) +
    p('M0 6H200', 'b', 0.25) + p('M0 10H200', 'c', 0.25) +
    p('M28 28v18M22 34h12', 'c', 0.6),
  edge:
    p('M0 3H100', 'b') + p('M0 5H100', 'c', 0.8) + p('M50 0.5 54 4 50 7.5 46 4z', 'b') +
    p('M3 1v6M1 3h4', 'c') + p('M97 1v6M95 3h4', 'c'),
  node: p('M7 0 8.5 5.5 14 7 8.5 8.5 7 14 5.5 8.5 0 7 5.5 5.5z', 'b'),
  panel:
    p('M4 64V4H64', 'b', 0.9) + p('M12 48V12H48', 'c', 0.55) +
    p('M12 30A18 18 0 0 1 30 12', 'b', 0.8) + '<circle class="b" cx="20" cy="20" r="1.6"/>',
  portraitFrame:
    p('M10 9Q50 -9 90 9', 'b', 0.9) + p('M2 16V2H16', 'b') + p('M84 2H98V16', 'b') +
    p('M2 84V98H16', 'b') + p('M98 84V98H84', 'b'),
  meterCap:
    p('M0 20 60 9', 'b', 0.8) + p('M0 20H62', 'c') + p('M0 20 60 31', 'b', 0.8) +
    p('M60 16 64 20 60 24 56 20z', 'b'),
};
