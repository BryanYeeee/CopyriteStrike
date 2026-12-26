import { District } from './cityGeometry';
import { DEPTH, LEVELS, RISE, STREET, TURN, terrace } from './cityLayout';

const white = 0xfff7df,
  marble = 0xe0dccc,
  limestone = 0xc3c1b5,
  dark = 0x555151;
const slate = 0x35424a,
  gold = 0xdca956,
  bronze = 0x947044,
  oak = 0x503527;
const amber = -0xffaf52,
  pearl = -0xffdfa1;

function lamp(d: District, x: number, y: number, z: number) {
  d.box(x, y + 0.29, z, 0.86, 0.58, 0.86, marble);
  d.box(x, y + 1.52, z, 0.21, 2.5, 0.21, bronze);
  d.box(x, y + 2.72, z, 0.74, 0.18, 0.74, gold);
  d.box(x, y + 3.16, z, 0.44, 0.76, 0.44, amber);
  d.round(x, y + 3.54, z, 0.58, 0.66, slate, 0.08, 4);
  d.solid(x, y + 1.8, z, 0.45, 3.6, 0.45);
}

function banner(d: District, x: number, y: number, z: number, side: number) {
  d.box(x, y, z, 0.09, 5.3, 2.25, slate);
  d.box(x, y + 2.7, z, 0.18, 0.15, 2.9, gold);
  d.box(x, y - 2.5, z, 0.14, 0.14, 2.25, gold);
  for (let i = 0; i < 4; i++)
    d.box(x + side * 0.08, y + 0.35, z, 0.07, i % 2 ? 0.95 : 1.7, 0.13, gold, false, (i * Math.PI) / 4);
  d.box(x + side * 0.08, y - 0.92, z, 0.07, 1.52, 0.09, gold);
}

function tower(d: District, x: number, y: number, z: number, r: number, h: number) {
  d.round(x, y, z, r, h, marble);
  d.solid(x, y + h / 2, z, 1.78 * r, h, 1.78 * r);
  for (const t of [0.1, 0.62, 0.89]) {
    d.round(x, y + h * t, z, r * 1.06, 0.4, white);
  }
  d.round(x, y + h - 0.9, z, r, 1, white, r * 1.14);
  d.round(x, y + h, z, r * 1.14, 0.43, slate);
  d.round(x, y + h + 0.43, z, r * 1.13, r * 2.15, slate, 0);
  const peak = y + h + 0.43 + r * 2.15;
  d.round(x, peak - 0.5, z, 0.22, 1.8, gold, 0, 6);
  d.anchor(x, peak, z);
  for (const s of [-1, 1]) {
    for (const dy of [0.48, 0.77]) {
      d.box(x + s * r * 0.966, y + h * dy, z, 0.1, 2.65, 0.84, dark);
      d.box(x + s * r * 0.982, y + h * dy, z, 0.11, 2.08, 0.39, amber);
      d.box(x, y + h * dy, z + s * r * 0.97, 0.57, 2.25, 0.12, amber);
    }
  }
}

function house(d: District, x: number, y: number, z: number, h: number, side: number, index: number) {
  const wall = [marble, limestone, white][index % 3];
  d.box(x, y + h / 2, z, 10, h, 11, wall, true);
  d.box(x, y + 0.55, z, 10.5, 1.1, 11.36, limestone);
  d.box(x, y + h - 0.38, z, 10.6, 0.76, 11.6, white);
  for (const sign of [-1, 1]) {
    d.box(x, y + h + 1.69, z + sign * 2.95, 11.4, 0.46, 7.14, slate, false, sign * 0.54);
  }
  d.box(x + 3, y + h + 2, z - 1.5, 1.1, 4.7, 1.2, limestone);
  d.box(x + 3, y + h + 4.38, z - 1.5, 1.48, 0.34, 1.56, white);
  const front = z - side * 5.56;
  d.box(x, y + 1.75, front, 2.3, 3.5, 0.2, oak);
  d.box(x, y + 3.6, front, 2.85, 0.3, 0.5, white);
  for (let j = 0; j < 3; j++) {
    const wx = x + (j - 1) * 3.1;
    for (let floor = 5; floor < h - 1; floor += 3.7) {
      d.box(wx, y + floor, front, 1.54, 2.15, 0.18, dark);
      d.box(
        wx,
        y + floor,
        front - side * 0.1,
        0.92,
        1.65,
        0.13,
        (j + index + Math.floor(floor)) % 4 ? amber : slate,
      );
      d.box(wx, y + floor, front - side * 0.18, 0.09, 1.66, 0.09, oak);
      d.box(wx, y + floor - 1.1, front, 1.86, 0.23, 0.58, white);
    }
  }
  for (const s of [-1, 1])
    for (const off of [-3, 0, 3]) {
      d.box(x + s * 5.04, y + h - 2.7, z + off, 0.11, 2.15, 1.05, off === 0 ? slate : amber);
    }
  d.anchor(x, y + h + 3.8, z);
}

function ramp(d: District, level: number) {
  const { x, y, up, rampX, exitZ } = terrace(level);
  const angle = -up * Math.atan(RISE / 60);
  const length = Math.hypot(60, RISE);
  // Shear-free sloping deck. Its upper surface meets both landings exactly.
  const deck = (dx: number, width: number, depth: number, center: number, paint: number, solid = false) => {
    d.box(
      rampX + dx,
      y + RISE / 2 + center * Math.cos(angle),
      STREET + center * Math.sin(angle),
      width,
      depth,
      length,
      paint,
      solid,
      angle,
    );
  };
  deck(0, 12, 1, -0.5, marble, true);
  for (const edge of [-1, 1]) {
    deck(edge * 5.48, 0.85, 1.27, 0.61, limestone, true);
    deck(edge * 5.48, 1.02, 0.19, 1.3, white);
    deck(edge * 2.8, 0.16, 0.032, 0.016, bronze);
  }
  // Face the exposed side of the ramp with a vaulted gallery.
  for (let i = 0; i < 10; i++) {
    const h = (RISE * (i + 0.5)) / 10;
    const z = STREET + up * (i * 6 - 27);
    d.box(rampX, y + h / 2 - 1.05, z, 11.9, h, 6.01, limestone, true);
    if (i > 1) {
      d.box(rampX - 6, y + (h - 1.8) / 2, z, 0.18, h - 1.8, 4.8, dark);
      d.arch(rampX - 6.16, y, z, 1.92, h - 3.9, 0.57, white);
      d.box(rampX - 6.19, y + 1.5, z, 0.15, 3, 2.38, oak);
    }
    if (i % 2 === 0) {
      d.box(rampX - 5.5, y + h + 1.42, z, 1.18, 2.83, 1.18, white);
      d.box(rampX - 5.5, y + h + 3.12, z, 0.58, 0.68, 0.58, amber);
      d.round(rampX - 5.5, y + h + 3.46, z, 0.68, 0.53, slate, 0, 4);
    }
  }
  d.box(rampX, y + RISE / 2, exitZ, 12, RISE, 12, marble, true);
  d.box(rampX - 5.5, y + RISE + 0.68, exitZ, 1, 1.36, 12, white, true);
  d.box(rampX, y + RISE + 0.68, exitZ + 6 * up, 12, 1.36, 1, white, true);
  // Two lines of brass paving run to the foot of the next ramp.
  for (const s of [-1, 1]) {
    d.box(
      x + 15 + s * 2.7,
      y + 0.012,
      STREET - up * (level === 0 ? 18 : 0),
      0.14,
      0.024,
      level === 0 ? 36 : 72,
      bronze,
    );
    d.box(
      x + 7.5,
      y + 0.012,
      level === 0 ? STREET + s * 2.7 : STREET - up * TURN + s * 2.7,
      15,
      0.024,
      0.14,
      bronze,
    );
    d.box(x + 25.5, y + 0.012, STREET - up * TURN + s * 2.7, 21, 0.024, 0.14, bronze);
  }
  for (const z of [STREET - 28, STREET, STREET + 28]) lamp(d, x + 20, y, z);
  // Stone arrows are set flush in the uphill lane.
  for (let i = 1; i <= 5; i++) {
    const offset = (i / 6 - 0.5) * length;
    const z = STREET + up * offset * Math.cos(angle);
    d.box(rampX, y + (i * RISE) / 6 + 0.025, z, 1.4, 0.035, 0.16, gold, false, angle);
  }
}

function parapet(d: District, level: number) {
  const { x, y, halfWidth: w, entryZ } = terrace(level);
  for (const s of [-1, 1]) {
    const end = STREET + s * w;
    const start = entryZ + s * 5;
    const mid = (end + start) / 2,
      span = Math.abs(end - start);
    d.box(x + 1, y + 1.22, mid, 2, 2.45, span, marble, true);
    d.box(x + 1, y + 2.5, mid, 2.4, 0.35, span, white);
    for (let i = 1; i < span / 3; i++) d.box(x + 1, y + 3, start + 3 * s * i, 1.9, 1.12, 1.38, white);
    d.box(x + DEPTH / 2, y + 2, end - s, DEPTH, 4, 2, marble, true);
    d.box(x + DEPTH / 2, y + 4, end - s, DEPTH, 0.4, 2.5, white);
    if (level > 0) {
      tower(d, x + 2.9, y, entryZ + s * 8.4, 3.4, 13 + level * 0.7);
      banner(d, x - 0.47, y + 6.8, entryZ + s * 8.4, -1);
      lamp(d, x + 2, y, entryZ + s * 4.6);
    }
  }
  if (level > 0) {
    d.arch(x + 1.6, y, entryZ, 4.8, 6, 3.2, white);
    d.box(x + 1.6, y + 11.87, entryZ, 3.7, 0.52, 12.8, marble);
    d.round(x + 1.6, y + 12.12, entryZ, 1.45, 2.15, gold, 0, 8);
  }
}

function summit(d: District) {
  const { x, y } = terrace(LEVELS - 1);
  const z = STREET;
  // The court and long gallery sit beneath the beacon tower.
  d.box(x + 41, y + 3, z, 2, 6, 108, marble, true);
  for (const s of [-1, 1]) {
    tower(d, x + 32, y, z + s * 25, 5.5, 34);
    for (let i = 0; i < 3; i++) d.arch(x + 29, y, z + s * (11 + i * 5), 2.05, 7, 2.4, white);
    d.box(x + 31, y + 10.1, z + s * 16, 7, 1.1, 16, marble, true);
    d.box(x + 31, y + 11, z + s * 16, 7.8, 0.78, 16.8, slate);
    for (let i = 0; i < 4; i++) lamp(d, x + 20, y, z + s * (8 + 6 * i));
  }
  tower(d, x + 34, y, z, 8.5, 54);
  tower(d, x + 34, y + 54, z, 5.3, 21);
  for (const s of [-1, 1]) {
    tower(d, x + 32, y + 42, z + s * 7, 2.3, 23);
    banner(d, x + 25.4, y + 12, z + s * 3.4, -1);
  }
  // An eight-point star in the paving frames the summit fire.
  d.round(x + 14, y, z, 7, 0.055, bronze, 7, 32);
  d.round(x + 14, y + 0.055, z, 6.64, 0.04, slate, 6.64, 32);
  for (let i = 0; i < 4; i++) {
    const a = (Math.PI * i) / 4;
    for (let j = -8; j <= 8; j++) {
      const size = 0.62 - 0.06 * Math.abs(j);
      d.box(x + 14 + Math.cos(a) * j * 0.72, y + 0.11, z + Math.sin(a) * j * 0.72, size, 0.03, size, gold);
    }
  }
  d.round(x + 14, y + 0.1, z, 2.2, 0.45, white, 1.9);
  d.round(x + 14, y + 0.55, z, 1.1, 1.35, marble, 0.78);
  d.round(x + 14, y + 1.9, z, 0.95, 0.73, gold, 2.16);
  d.round(x + 14, y + 2.63, z, 1.95, 1.55, amber, 0);
  d.solid(x + 14, y + 1.3, z, 3.3, 2.6, 3.3);
}

export function buildTerrace(d: District, level: number) {
  const { x, y, halfWidth: w } = terrace(level);
  d.box(x + DEPTH / 2, (y - 5) / 2, STREET, DEPTH, y + 5, w * 2, marble, true);
  parapet(d, level);
  if (level < LEVELS - 1) ramp(d, level);
  else summit(d);
  for (const side of [-1, 1]) {
    // Housing follows each narrowing terrace, leaving the archways clear.
    for (let row = 0; row < 2; row++) {
      const offset = 55 + row * 13;
      if (offset + 7 >= w) continue;
      for (let i = 0; i < 3; i++) {
        const h = 9 + ((i * 5 + level * 3 + row * 4 + (side + 1) * 2) % 11);
        house(d, x + 8 + i * 12, y, STREET + side * offset, h, side, i + row + level);
      }
    }
    tower(d, x + 8, y, STREET + side * (w - 4), 4.6, 22 + (level % 3) * 4);
    if (level < LEVELS - 1) {
      const offset = level % 2 ? 17 : 15;
      house(d, x + 7, y, STREET + side * offset, 12 + (level % 3) * 3, side, level);
    }
  }
}

export function greatGate(d: District) {
  const z = STREET;
  // Recessed open doors leave a clear line through the vaulted passage.
  d.arch(504, 0, z, 5.5, 10.5, 10.2, white);
  d.box(504, 20.9, z, 10, 8.2, 32, marble, true);
  d.box(504, 24.8, z, 11.2, 0.76, 33.5, white);
  for (let i = -6; i <= 6; i++) d.box(500, 25.74, z + 2.5 * i, 2, 1.6, 1.45, white);
  for (const side of [-1, 1]) {
    d.box(504, 8.6, z + side * 11.3, 10, 17.2, 10.4, marble, true);
    // Fill the spandrels just above the arch.
    for (let i = 0; i < 12; i++) {
      const offset = (i + 0.5) * 0.46;
      const bottom = 10.5 + Math.sqrt(36 - offset * offset);
      d.box(504, (17 + bottom) / 2, z + side * offset, 9.85, 17 - bottom, 0.47, marble);
    }
    d.box(504, 5.2, z + side * 5.33, 9.7, 10.4, 0.36, oak);
    for (const h of [1.2, 4, 7, 9.9]) d.box(504, h, z + side * 5.1, 9.8, 0.24, 0.19, bronze);
    tower(d, 502, 0, z + side * 13.5, 6.35, 34);
    banner(d, 495.7, 19, z + side * 13.5, -1);
    for (const h of [3, 7, 11, 15, 22, 28]) d.round(502, h, z + side * 13.5, 6.48, 0.24, white);
    for (const x of [460, 475, 490]) {
      const verge = z + side * 6;
      d.box(x, 3.35, verge, 0.16, 6.7, 0.16, bronze);
      d.box(x, 0.4, verge, 0.94, 0.8, 0.94, limestone);
      d.solid(x, 3.25, verge, 0.66, 6.5, 0.66);
      banner(d, x - 0.1, 3.89, verge, -1);
      d.round(x, 6.69, verge, 0.22, 0.71, gold, 0, 6);
    }
    for (const x of [498, 508]) lamp(d, x, 0, z + 4.65 * side);
    d.box(505, 7, z + side * 53, 10, 14, 74, limestone, true);
    d.box(505, 14, z + side * 53, 11, 0.7, 74, white);
    for (let i = 0; i < 24; i++) d.box(501, 15, z + side * (18 + 3 * i), 2.4, 2, 1.55, marble);
    for (const off of [31, 62, 86]) tower(d, 504, 0, z + side * off, 5.2, 23);
  }
  // Seven stars above the arch and a high lit gallery.
  for (let i = -3; i <= 3; i++) {
    const height = 19.4 + 1.6 * Math.cos(i * 0.75);
    d.box(498.92, height, z + i * 1.85, 0.3, 1.08, 1.08, gold, false, Math.PI / 4);
    d.box(498.73, height, z + i * 1.85, 0.16, 0.48, 0.48, pearl, false, Math.PI / 4);
  }
  for (let i = -6; i <= 6; i++) {
    d.box(498.9, 23, z + i * 1.26, 0.28, 1.95, 0.56, dark);
    d.box(498.7, 23, z + i * 1.26, 0.13, 1.58, 0.3, amber);
  }
  d.round(496, 0, 104, 0.86, 1.2, slate, 0.6);
  d.round(496, 1.2, 104, 0.5, 0.4, gold, 1);
  d.solid(496, 0.8, 104, 1.5, 1.6, 1.5);
}
