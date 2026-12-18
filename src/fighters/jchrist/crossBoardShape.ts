// The cross and the board are one object, shaped by m: 0 is the cross, 1 the board
// (docs/characters/j-christ.md §5). Pure: every part's box, as a function of m. Tested.
//
// Axes: the beam's length is Y, its width X, its thickness Z (the face seen from behind is +Z).

export type PartName =
  | 'beam' | 'nose' | 'tail' | 'barL' | 'barR' | 'grainA' | 'grainB' | 'railL' | 'railR';

export const PART_NAMES: readonly PartName[] = [
  'beam', 'nose', 'tail', 'barL', 'barR', 'grainA', 'grainB', 'railL', 'railR',
];

/** One box: its centre, its XYZ rotation and its size (m). */
export interface BoxShape {
  readonly position: [number, number, number];
  /** About Z only: that is all the shapes need. */
  rotZ: number;
  readonly size: [number, number, number];
}

export interface CrossBoardShape {
  parts: Record<PartName, BoxShape>;
  /** The gold glow: 0 at both ends, 1 at m = 0.5. */
  glow: number;
}

export function createShape(): CrossBoardShape {
  const box = (): BoxShape => ({ position: [0, 0, 0], rotZ: 0, size: [0, 0, 0] });
  const parts = {} as Record<PartName, BoxShape>;
  for (const name of PART_NAMES) parts[name] = box();
  return { parts, glow: 0 };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function set(
  box: BoxShape, t: number,
  p0: readonly [number, number, number], p1: readonly [number, number, number],
  s0: readonly [number, number, number], s1: readonly [number, number, number],
  r0 = 0, r1 = 0,
): void {
  for (let i = 0; i < 3; i++) {
    box.position[i] = lerp(p0[i]!, p1[i]!, t);
    box.size[i] = lerp(s0[i]!, s1[i]!, t);
  }
  box.rotZ = lerp(r0, r1, t);
}

/** Cross: 1.6 m beam, 0.9 m bar a third down. Board: 0.5 × 1.7 × 0.06 m, tapered ends. */
export function crossBoardShape(morph: number, out: CrossBoardShape = createShape()): CrossBoardShape {
  const m = Math.min(1, Math.max(0, morph));
  const { parts } = out;
  const barY = 0.8 - 1.6 / 3; // one third down from the top

  // The beam flattens and widens; its ends are replaced by narrower caps that grow out.
  set(parts.beam, m, [0, 0, 0], [0, 0, 0], [0.14, 1.6, 0.1], [0.5, 1.46, 0.06]);
  set(parts.nose, m, [0, 0.8, 0], [0, 0.73 + 0.06, 0], [0, 0, 0], [0.34, 0.12, 0.05]);
  set(parts.tail, m, [0, -0.8, 0], [0, -0.73 - 0.06, 0], [0, 0, 0], [0.34, 0.12, 0.05]);

  // The crossbar splits in two; each half turns 90° to lie along the beam's side.
  set(parts.barL, m, [-0.225, barY, 0], [-0.27, 0, 0], [0.45, 0.12, 0.09], [0.45, 0.07, 0.05],
    0, Math.PI / 2);
  set(parts.barR, m, [0.225, barY, 0], [0.27, 0, 0], [0.45, 0.12, 0.09], [0.45, 0.07, 0.05],
    0, Math.PI / 2);

  // Darker grain strips on the face; they spread out as the beam widens.
  set(parts.grainA, m, [-0.03, 0, 0.051], [-0.12, 0, 0.031], [0.014, 1.2, 0.004], [0.02, 1.1, 0.004]);
  set(parts.grainB, m, [0.03, 0.1, 0.051], [0.12, 0.1, 0.031], [0.01, 1.0, 0.004], [0.02, 0.9, 0.004]);

  // A gold line along each long edge, growing in once it's a board.
  set(parts.railL, m, [-0.25, 0, 0.03], [-0.25, 0, 0.03], [0.012, 0, 0.012], [0.014, 1.46, 0.014]);
  set(parts.railR, m, [0.25, 0, 0.03], [0.25, 0, 0.03], [0.012, 0, 0.012], [0.014, 1.46, 0.014]);

  out.glow = 1 - Math.abs(2 * m - 1);
  return out;
}
