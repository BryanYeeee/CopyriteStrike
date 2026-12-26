// The sunset palette, shared by sky, fog, lights and materials (docs/visual-direction.md §2).
import { MathUtils, Vector3 } from 'three';

export interface LightPalette {
  sun: number;
  fill: number;
  zenith: number;
  horizonWarm: number;
  horizonCool: number;
}

export const VALLEY_NIGHT: LightPalette = {
  sun: 0xdad9d4,
  fill: 0x898989,
  zenith: 0x060606,
  horizonWarm: 0x353432,
  horizonCool: 0x1c1c1c,
};

export const NIGHT = {
  fill: 0xaebae7,
  sun: 0xbad7ff,
  zenith: 0x05091c,
  horizonWarm: 0x354973,
  horizonCool: 0x171d39,
} as const;

export const PALETTE = {
  fill: 0xffffff,
  sun: 0xffb16a,
  zenith: 0x27325e,
  horizonWarm: 0xff9a5c,
  horizonCool: 0x8a8fb8,
  facades: [0x8b9099, 0xa0968c, 0x6f7c88, 0x9a8f86, 0x7e8794],
  windowLit: 0xffc98a,
  asphalt: 0x2e3036,
  sidewalk: 0x77736d,
  markingWhite: 0xdcd6c8,
  markingAmber: 0xd9a13f,
  ground: 0x4a4742,
  lab: 0x8d8a84,
  labAccent: 0xb06a45,
  concrete: 0x9b978f,
  lampPost: 0x2a2d35,
  lampBulb: 0xffd9a0,
  backdrop: 0x2b2f45,
  suit: 0x1b1e24,
  accent: 0x2bf0d0,
  scarf: 0xf2eee6,
  gunmetal: 0x565b66,
  web: 0xf4f6ff,
  electric: 0x6fe8ff,
  spark: 0xffd27a,
  dummy: { canvas: 0xc9ae7f, tape: 0xe0702c, face: 0x2a2420 },
} as const;

/** Unit vector toward the sun from azimuth/elevation in degrees. */
export function sunDirection(azimuthDeg: number, elevationDeg: number, out: Vector3): Vector3 {
  const az = MathUtils.degToRad(azimuthDeg);
  const el = MathUtils.degToRad(elevationDeg);
  return out.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
}
