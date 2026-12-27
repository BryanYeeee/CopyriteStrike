// How F's body and blade travel through each stroke. Pure: the art, as data.
import { MathUtils, Vector3 } from 'three';

export interface Swing {
  /** Where the blade starts, as a clock angle seen from behind him: 0 right, 90 up, 180 left, -90 low. */
  readonly from: number;
  /** How far back it is cocked, and how far it follows through (degrees). */
  readonly back: number;
  readonly past: number;
  /** The whole body goes round with the blade, instead of a twist at the waist. */
  readonly whirl?: boolean;
  /** Leaves the ground, landing on contact (m). */
  readonly hop?: number;
  /** Lunges forward into it (m). */
  readonly step?: number;
  /** Sinks while cocking it (m). */
  readonly sink?: number;
  /** Both hands on the grip. */
  readonly both?: boolean;
}

const MOVES: Readonly<Record<string, Swing>> = {
  // Grass: wide, loose arcs that throw the blade out.
  grass0: { from: 38, back: 150, past: 80, step: 0.35, sink: 0.1 },
  grass1: { from: 142, back: 140, past: 80, step: 0.35, sink: 0.1 },
  grass2: { from: 4, back: 165, past: 95, step: 0.25, sink: 0.16 },
  grass3: { from: 90, back: 150, past: 55, hop: 0.55, step: 0.4, both: true },
  // Night: quick cuts that run into each other.
  night0: { from: -38, back: 105, past: 75, step: 0.3, sink: 0.12 },
  night1: { from: 170, back: 110, past: 80, step: 0.25 },
  night2: { from: 8, back: 330, past: 60, whirl: true, step: 0.3 },
  night3: { from: -88, back: 100, past: 85, hop: 0.25, sink: 0.2 },
  night4: { from: 125, back: 125, past: 80, step: 0.4, both: true },
  night5: { from: 18, back: 350, past: 75, whirl: true, hop: 0.9, step: 0.5, both: true },
  // Demon: the sword drags him round.
  demon0: { from: 12, back: 175, past: 120, step: 0.5, sink: 0.24, both: true },
  demon1: { from: 172, back: 175, past: 125, step: 0.65, sink: 0.24, both: true },
  demon2: { from: 90, back: 170, past: 50, hop: 1.1, step: 0.5, sink: 0.26, both: true },
  cleave0: { from: 90, back: 165, past: 50, hop: 0.6, sink: 0.2, both: true },
  snare0: { from: 60, back: 140, past: 20, step: 0.45, sink: 0.08 },
  /** Haste: up from the hip to the sky. */
  raise0: { from: -90, back: 75, past: 8, hop: 0.25, sink: 0.24, both: true },
  pull0: { from: -60, back: -40, past: -60, sink: 0.2, both: true },
};
const PLAIN = MOVES.night1!;

/** The move a stroke's cue names. */
export function moveFor(cue: string | undefined): Swing {
  if (!cue) return PLAIN;
  const name = cue.endsWith('-free') ? cue.slice(0, -5) : cue;
  return MOVES[name] ?? MOVES[name + '0'] ?? PLAIN;
}

const COCK = 0.5;
/** The blade's angle short of (-) or past (+) the target, in radians. `q`: 0 start, 1 contact, 2 end. */
export function angleAt(move: Swing, q: number): number {
  const { back, past } = move;
  let deg: number;
  if (q < COCK) deg = -back * MathUtils.lerp(0.72, 1, Math.sin(Math.PI / 2 * Math.max(0, q) / COCK));
  else if (q < 1) deg = -back * (1 - ((q - COCK) / (1 - COCK)) ** 2.2);
  else deg = past * (1 - (1 - Math.min(1, (q - 1) / 0.4)) ** 2.5);
  return MathUtils.degToRad(deg);
}

const _right = new Vector3();
const _up = new Vector3();
const _axis = new Vector3();
const UP = new Vector3(0, 1, 0);

/** What the blade turns about, for a stroke at `forward` (unit). */
export function swingAxis(move: Swing, forward: Readonly<Vector3>, out: Vector3): Vector3 {
  _right.crossVectors(forward, UP);
  if (_right.lengthSq() < 1e-6) _right.set(1, 0, 0);
  _right.normalize();
  _up.crossVectors(_right, forward);
  const clock = MathUtils.degToRad(move.from);
  out.copy(_right).multiplyScalar(Math.cos(clock)).addScaledVector(_up, Math.sin(clock));
  return out.cross(forward).normalize();
}

/** Which way the blade points at `angle` round the stroke. */
export function swingDir(move: Swing, forward: Readonly<Vector3>, angle: number, out: Vector3): Vector3 {
  swingAxis(move, forward, _axis);
  return out.copy(forward).applyAxisAngle(_axis, angle);
}

/** 0 at `a`, up to 1 at `b`, back to 0 at `c`. */
export function bump(t: number, a: number, b: number, c: number): number {
  return t < b ? MathUtils.smoothstep(t, a, b) : 1 - MathUtils.smoothstep(t, b, c);
}
