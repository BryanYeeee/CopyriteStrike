import { Sculpt, type Point, type Ring } from './Sculpt';
import { ash, bone, hide, horn, joint, mane, raw, shell, tendon } from './anatomy';

/** Segment between two pivots. Exposed tendons run inside a ridged outer shell. */
export function segment(from: Point, to: Point, width: number, distal: boolean, heavy: boolean): Sculpt {
  const piece = new Sculpt();
  const [x, y, z] = from,
    dx = to[0] - x,
    dy = to[1] - y,
    dz = to[2] - z;
  const length = Math.hypot(dx, dy, dz);
  const r = width / length;
  const side = Math.hypot(dx, dy);
  const at = (t: number, size: number, offset = 0, front = 0): Ring => {
    const bow = (Math.sin(t * Math.PI) * 0.38 + offset) * width;
    return [x + t * dx - (dy / side) * bow, y + t * dy + (dx / side) * bow, z + t * dz + front * width, size * width];
  };
  piece.sweep(
    distal ? shell : hide,
    [
      at(-r * 0.54, 0.66),
      at(0.06, 1),
      at(0.26, 0.87),
      at(0.58, 0.49),
      at(0.83, 0.46),
      at(0.97, 0.67),
      at(1 + r * 0.36, 0.38),
    ],
    7,
  );
  piece.sweep(joint, [at(-r * 0.83, 0.48), at(0, 1.11), at(r * 0.93, 0.81)], 7);
  piece.sweep(
    heavy ? bone : ash,
    [at(-r * 0.24, 0.65, 0.48), at(0.15, 0.72, 0.58), at(0.37, 0.41, 0.52), at(0.72, 0.02, 0.43)],
    5,
  );
  piece.sweep(
    tendon,
    [at(0, 0.34, -0.33, 0.62), at(0.22, 0.28, -0.6, 0.5), at(0.73, 0.1, -0.65, 0.25), at(1, 0.22, -0.18, 0.32)],
    5,
  );
  piece.sweep(raw, [at(0.08, 0.37, -0.66), at(0.49, 0.19, -0.79), at(0.9, 0.09, -0.33)], 5);
  for (let i = 0; i < 3; i++) {
    const t = i * 0.105;
    piece.sweep(
      i === 0 ? horn : shell,
      [at(t + 0.09, 0.41, 0.88), at(t, 0.27, 1.48), at(t - 0.15, 0.015, (heavy ? 3.1 : 2.28) - i * 0.41)],
      5,
    );
  }
  // Ragged skin stretched across the elbow and trailing from the distal bones.
  piece.sweep(mane, [at(0.05, 0.35, -0.39), at(0.53, 0.21, -1.11), at(0.9, 0.015, -1.3)], 4);
  if (!distal) {
    for (let i = 0; i < 4; i++) {
      const [a, b, c] = at(0.16 + i * 0.062, 0, -0.46);
      piece.sweep(
        mane,
        [
          [a, b, c, 0.29 * width],
          [a + 0.1, b - 1.1, c - 0.1, 0.12 * width],
          [a - 0.34, b - 2.74 + i * 0.45, c - 0.26, 0.008],
        ],
        4,
      );
    }
  }
  return piece;
}

/** Three hooked talons and a short, opposing thumb. */
export function hand(heavy: boolean, gripping = false): Sculpt {
  const palm = new Sculpt();
  palm.sweep(
    shell,
    [
      [0, 0.51, 0, 0.43],
      [0, -0.23, 0, 0.57],
      [0, -1.19, 0.16, 1.11, 0.56],
      [0, -1.62, 0.22, 0.92, 0.42],
    ],
    7,
  );
  for (const i of [-1, 0, 1]) {
    const x = i * 0.75,
      drop = 0.26 * Math.abs(i);
    palm.sweep(
      ash,
      [
        [x * 0.28, -0.33, 0.24, 0.19],
        [x, -1.27, 0.52, 0.29],
        [x * 1.11, -1.72, 0.37, 0.14],
      ],
      5,
    );
    if (gripping) {
      // Wrap the outer talons around the captive. The middle one supports their legs.
      const low = i === 0 ? 0.65 : 0;
      palm.sweep(joint, [
        [x, -1.31, 0.22, 0.33],
        [x * 1.32, -1.98 - low, 0.74, 0.31],
        [x * 1.16, -2.25 - low, 1.36, 0.23],
        [x * 0.89, -2.3 - low, 1.76, 0.21],
      ]);
      palm.sweep(
        bone,
        [
          [x * 1.08, -2.27 - low, 1.52, 0.19],
          [x * 0.78, -2.29 - low, 1.89, 0.18],
          [x * 0.45, -2.13 - low, 2.02, 0.1],
          [x * 0.29, -1.92 - low, 1.98, 0.008],
        ],
        5,
      );
      continue;
    }
    palm.sweep(
      joint,
      [
        [x, -1.31, 0.22, 0.33],
        [x * 1.34, -1.98 + drop, 0.57, 0.29],
        [x * 1.56, -2.78 + drop, 0.64, 0.19],
        [x * 1.5, -3.1 + drop, 0.38, 0.22],
      ],
      6,
    );
    palm.sweep(
      heavy ? bone : horn,
      [
        [x * 1.55, -2.8 + drop, 0.58, 0.23],
        [x * 1.5, -3.17 + drop, 0.4, 0.2],
        [x * 1.33, -3.72 + drop, -0.09, 0.14],
        [x * 0.98, -4 + drop, -0.83, 0.008],
      ],
      5,
    );
  }
  palm.sweep(hide, [
    [-0.44, -0.73, 0, 0.31],
    [-1.21, -1, -0.46, 0.27],
    [-1.68, -1.83, -0.62, 0.16],
  ]);
  palm.sweep(
    horn,
    [
      [-1.55, -1.65, -0.54, 0.19],
      [-1.7, -2, -0.67, 0.15],
      [-1.35, -2.8, -0.78, 0.009],
    ],
    5,
  );
  if (heavy) {
    palm.sweep(shell, [
      [0, 0.16, -0.34, 0.64],
      [0.48, -1.6, -0.56, 0.8],
      [0.66, -2.6, -1, 0.6],
    ]);
    palm.sweep(bone, [
      [0.65, -2.1, -0.94, 0.61],
      [0.37, -3.25, -1.64, 0.56],
      [-0.22, -4.05, -1.85, 0.27],
      [-1.23, -4.43, -1.7, 0.01],
    ]);
  }
  return palm;
}

export function foot(): Sculpt {
  const paw = new Sculpt();
  paw.sweep(shell, [
    [0, 0.45, 0, 0.32],
    [0, -0.23, 0.23, 0.6, 0.69],
    [0, -0.58, 0.31, 0.46, 0.64],
  ]);
  for (const i of [-1, 0, 1]) {
    const x = i * 0.49;
    paw.sweep(
      hide,
      [
        [x * 0.23, -0.1, 0.24, 0.24],
        [x, -0.34, 0.89, 0.23],
        [x * 1.49, -0.52, 1.42, 0.16],
      ],
      5,
    );
    paw.sweep(
      horn,
      [
        [x, -0.31, 0.85, 0.19],
        [x * 1.45, -0.46, 1.39, 0.17],
        [x * 2, -0.71, 2 - 0.29 * Math.abs(i), 0.008],
      ],
      5,
    );
  }
  paw.sweep(
    mane,
    [
      [0, 0.1, -0.14, 0.31],
      [0, -0.26, -0.73, 0.16],
      [0, -0.71, -1.05, 0.012],
    ],
    5,
  );
  return paw;
}
