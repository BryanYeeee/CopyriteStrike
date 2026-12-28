import { gnasherColors } from '../gnasherMesh';
import { Sculpt, type Point, type Ring } from './Sculpt';

export const { bone, tooth, gum, tongue } = gnasherColors;
export const hide = 0x443947,
  shell = 0x282532,
  mane = 0x191923,
  joint = 0x332333;
export const horn = 0x9e887b,
  tendon = 0x983f42,
  raw = 0x662938,
  ash = 0x635465;
export type Variant = 'Harvester' | 'Breaker';

/** Blind skull. The outer row bites down over the lower teeth. The jaw and
 * tongue are separate meshes pivoting at the back of the mouth. */
export function skull(heavy: boolean) {
  const head = new Sculpt(),
    jaw = new Sculpt(),
    licker = new Sculpt();
  const brow = heavy ? bone : 0x928683;
  head.sweep(
    hide,
    [
      [0, 1, -1.2, 1.6],
      [0, 0.7, 0.5, 2, 1.7],
      [0, 0.52, 1.65, 1.65, 1.2],
    ],
    10,
  );
  head.sweep(
    brow,
    [
      [0, 1.4, -0.7, 1.55, 1.2],
      [0, 1.65, 0.38, 1.86, 1.18],
      [0, 1.32, 1.52, 1.74, 1.04],
      [0, 0.87, 2.16, 1.34, 0.71],
      [0, 0.47, 2.42, 0.87, 0.4],
    ],
    10,
  );
  head.sweep(
    0x200e1b,
    [
      [0, -0.12, 0.11, 1.85, 1.54],
      [0, -0.41, 1.31, 1.66, 1.47],
      [0, -0.5, 1.9, 1.37, 1.12],
    ],
    10,
  );
  for (const s of [-1, 1]) {
    // Cheek hinges and swept-back bony fins frame the grin.
    head.sweep(horn, [
      [1.22 * s, 1.46, 0.85, 0.55],
      [1.72 * s, 0.52, 1.28, 0.52],
      [1.77 * s, -0.29, 1.04, 0.32],
      [1.6 * s, -1.06, 0.81, 0.045],
    ]);
    head.sweep(
      shell,
      [
        [1.16 * s, 1.12, 1.86, 0.23],
        [1.51 * s, 1.34, 1.25, 0.3],
        [1.83 * s, 1.9, -0.55, 0.04],
      ],
      5,
    );
    for (let i = 0; i < 3; i++) {
      const x = s * (0.16 + i * 0.31);
      head.sweep(
        heavy ? horn : 0x857571,
        [
          [x * 1.6, 2.63 - 0.18 * i, 0.13, 0.06],
          [x * 1.55, 2.35 - 0.18 * i, 1.52, 0.13],
          [x, 1.53 - 0.11 * i, 2.2, 0.093],
          [x * 0.72, 0.54, 2.49 - 0.045 * i, 0.022],
        ],
        4,
      );
    }
    // Split keratin around the blind brow and down the cheek.
    for (let i = 0; i < 3; i++) {
      head.sweep(
        i === 0 ? shell : ash,
        [
          [s * (1.61 + i * 0.083), 1.51 - 0.23 * i, 1.02, 0.17],
          [s * (1.42 - i * 0.06), 1.32 - i * 0.23, 1.84, 0.165],
          [s * (0.81 - i * 0.15), 0.92 - i * 0.2, 2.34, 0.009],
        ],
        5,
      );
    }
    head.sweep(
      mane,
      [
        [s * 0.82, 2.06, -0.43, 0.75],
        [s * 1.38, 2.11, 0.62, 0.63],
        [s * 1.89, 1.33, 1.21, 0.45],
        [s * 2.14, 0.1, 1.33, 0.011],
      ],
      5,
    );
    head.sweep(
      heavy ? horn : hide,
      [
        [s * 0.5, 2.38, -0.51, 0.52],
        [s * 1.04, 2.55, 0.41, 0.42],
        [s * 1.51, 2.09, 1.42, 0.021],
      ],
      5,
    );
    if (heavy)
      head.sweep(bone, [
        [s * 1.2, 1.35, 0.38, 0.5],
        [s * 2, 2.4, 0, 0.52],
        [s * 2.45, 3.3, -0.72, 0.3],
        [s * 2.24, 4.25, -1.5, 0.015],
      ]);
    jaw.sweep(ash, [
      [s * 1.61, 0.19, 0.26, 0.47],
      [s * 1.54, -1.11, 1.07, 0.5],
      [s * 0.82, -1.7, 1.89, 0.32],
    ]);
    jaw.sweep(
      horn,
      [
        [s * 1.62, -0.72, 1.36, 0.19],
        [s * 1.51, -1.44, 1.47, 0.29],
        [s * 1.18, -2.29, 1.63, 0.02],
      ],
      5,
    );
  }
  jaw.sweep(
    hide,
    [
      [0, -1.22, 0.3, 1.56, 0.55],
      [0, -1.6, 1.59, 1.49, 0.55],
      [0, -1.71, 2.27, 0.94, 0.26],
    ],
    9,
  );
  for (const upper of [true, false]) {
    const part = upper ? head : jaw;
    const n = upper ? 19 : 15;
    const arch: Ring[] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1) - 0.5) * Math.PI * 0.91,
        f = Math.cos(a);
      const x = Math.sin(a) * (upper ? 1.78 : 1.53),
        z = 0.98 + f * (upper ? 1.56 : 1.26);
      const y = upper ? 0.52 - 0.37 * f : -0.6 - 0.96 * f;
      arch.push([x, y, z - 0.12, 0.21]);
      const canine = upper && (i === 4 || i === n - 5);
      const len = (upper ? -1 : 1) * (canine ? 1.38 : [0.66, 0.48, 0.8, 0.55, 0.58][i % 5] * (upper ? 1 : 0.76));
      const w = canine ? 0.205 : 0.14;
      part.sweep(
        tooth,
        [
          [x, y, z, w],
          [x * 0.987, y + len * 0.49, z + 0.09, w * 0.68],
          [x * 0.92, y + len, z + 0.015, 0.008],
        ],
        5,
      );
    }
    part.sweep(gum, arch, 6);
  }
  licker.sweep(
    tongue,
    [
      [0, -1.02, 1.25, 0.46, 0.19],
      [0, -1.15, 2.42, 0.38, 0.18],
      [0.09, -1.76, 2.94, 0.3, 0.16],
      [0.32, -2.77, 3.06, 0.21, 0.12],
      [0.18, -3.52, 3.38, 0.13, 0.08],
      [-0.25, -3.72, 3.95, 0.025],
    ],
    7,
  );
  return { head, jaw, licker };
}

/** Humped shoulders, exposed ribs, overlapping hackles and trailing fibres. */
export function trunk(heavy: boolean): Sculpt {
  const body = new Sculpt();
  body.sweep(
    hide,
    [
      [0, 0, 3, 2.6, 2.45],
      [0, 0.22, 1, 4.36, 3.64],
      [0, 0.43, -1.66, 4.14, 3.67],
      [0, 0.1, -4.5, 3.11, 2.71],
      [0, -0.48, -6.72, 1.95, 1.94],
      [0, -0.94, -7.5, 0.8],
    ],
    12,
  );
  for (let i = 0; i < 8; i++) {
    const z = 1.7 - i * 1.15,
      y = 3.59 - Math.max(0, i - 3) * 0.57;
    body.sweep(
      heavy ? bone : ash,
      [
        [0, y - 0.66, z, 0.78],
        [0, y + 0.32, z - 0.18, 0.61],
        [0, y + (heavy ? 1.86 : 0.91), z - 1.3, 0.025],
      ],
      6,
    );
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const z = 1.8 - i * 1.18,
        r = 1 - Math.max(0, i - 2) * 0.07;
      body.sweep(i % 2 ? raw : tendon, [
        [s * 3.06 * r, 0.1, z, 0.58],
        [s * 3.42 * r, -1.48, z, 0.65],
        [s * 1.72 * r, -2.9 * r, z + 0.18, 0.47],
        [s * 0.3, -3.16 * r, z + 0.46, 0.16],
      ]);
      body.sweep(
        heavy ? bone : horn,
        [
          [s * 3.79 * r, 0, z, 0.36],
          [s * 3.68 * r, -1.59, z + 0.24, 0.32],
          [s * 2.15 * r, -2.9 * r, z + 0.74, 0.23],
          [s * 0.64, -3.31 * r, z + 1.21, 0.01],
        ],
        5,
      );
    }
    // Three ranks of swept tufts, thinning out toward the tail.
    for (let rank = 0; rank < 3; rank++)
      for (let i = 0; i < 9; i++) {
        const z = 2.35 - i * 1.02,
          x = s * (1.1 + rank * 1.24) * (1 - Math.max(0, i - 4) * 0.074);
        const y = 3.46 - rank * rank * 0.75 - Math.max(0, i - 3) * 0.36;
        const color = heavy && rank === 1 ? horn : [shell, hide, mane, shell][(rank + i) % 4];
        body.sweep(
          color,
          [
            [x * 0.66, y - 0.45, z + 0.25, 0.71],
            [x * 1.05, y + 0.26, z, 0.89],
            [x * 1.32, y - 0.29, z - 1.42, 0.62],
            [x * 1.41, y - 1.22 - 0.24 * (i % 3), z - 2.54, 0.014],
          ],
          5,
        );
      }
    for (let i = 0; i < 8; i++) {
      const a = i * 0.4,
        x = s * (2.14 + 0.87 * Math.sin(a)),
        y = 2.8 - i * 0.78;
      body.sweep(
        i % 2 ? shell : mane,
        [
          [x * 0.68, y, 1.75, 0.77],
          [x, y, 2.48, 0.68],
          [x * 1.23, y - 0.75, 2.48, 0.38],
          [x * 1.26, y - 2.14, 1.59, 0.02],
        ],
        5,
      );
    }
    // Strands layered along the side of the ruff break up the outline at range.
    for (let i = 0; i < 11; i++) {
      const z = 2.38 - i * 0.72,
        x = s * (3.24 + Math.sin(i * 0.65) * 0.57);
      body.sweep(
        i % 3 === 1 ? shell : mane,
        [
          [x, 0.21, z, 0.51],
          [x * 1.13, -1.25, z - 0.52, 0.33],
          [x * 1.18, -2.91 - (i % 3) * 0.46, z - 0.91, 0.14],
          [x * 1.11, -3.35 - (i % 4) * 0.68, z - 1.09, 0.014],
        ],
        4,
      );
    }
    for (let i = 0; i < 14; i++) {
      const x = s * (0.37 + (i % 5) * 0.56),
        z = 2.24 - i * 0.59;
      const y = -3.05 - ((i * 7) % 9) * 0.46;
      body.sweep(
        i % 4 === 0 ? raw : mane,
        [
          [x, -1.36, z, 0.27],
          [x * 0.84, -3.23, z - 0.24, 0.12],
          [x * 0.76, y, z + 0.31, 0.043],
          [x * 0.69, y - 0.75, z + 0.18, 0.009],
        ],
        4,
      );
    }
  }
  return body;
}

export const headPivot: Point = [0, 0.15, 3.02];
