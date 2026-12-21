import { EAST } from './grid';

export const LEVELS = 7;
export const DEPTH = 42;
export const RISE = 18;
export const STREET = 100;
export const TURN = 36;

export function terrace(level: number) {
  const x = EAST + DEPTH * level;
  const side = level % 2 ? -1 : 1;
  return {
    x,
    y: level * RISE,
    halfWidth: 90 - 6 * level,
    up: side,
    rampX: x + DEPTH - 6,
    exitZ: STREET + side * TURN,
    entryZ: level === 0 ? STREET : STREET - side * TURN,
  };
}

export function inCity(x: number, z: number) {
  const level = Math.floor((x - EAST) / DEPTH);
  return level >= 0 && level < LEVELS && Math.abs(z - STREET) < terrace(level).halfWidth;
}
