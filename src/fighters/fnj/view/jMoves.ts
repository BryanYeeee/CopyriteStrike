// How J's body goes through each attack. `q`: 0 start, 1 contact, 2 end. Pure: the art, as data.
import type { Track } from './body';

export interface JMove {
  /** Folds forward (-) or leans back (+), and turns the striking shoulder forward (+) (rad). */
  readonly bend: Track;
  readonly twist: Track;
  /** Feet apart, 0..1; and the front leg kicked up, 0..1. */
  readonly lunge?: Track;
  readonly kick?: Track;
  /** Off the ground, and forward (m). */
  readonly hop?: Track;
  readonly step?: Track;
  /** Squashed (-) or stretched (+). */
  readonly squash?: Track;
  /** Whole turns. */
  readonly spin?: Track;
  /** Both fists come down from overhead. */
  readonly overhead?: boolean;
  /** Always this side, instead of alternating. */
  readonly left?: boolean;
  /** The arm comes round from the side, like a slap. */
  readonly round?: boolean;
  /** The leg reaches, not the arm. */
  readonly leg?: boolean;
  /** A hand to his brow. */
  readonly shades?: boolean;
  /** Holds the finish until this share of what follows contact. */
  readonly stays?: number;
  /** Something in his hand does the reaching. */
  readonly holds?: boolean;
  /** The fist, against an ordinary punch's. */
  readonly heft: number;
}

const JAB: JMove = {
  heft: 1,
  bend: [[0, 0], [0.4, 0.22], [1, -0.4], [1.3, -0.34], [2, 0]],
  twist: [[0, 0], [0.4, -0.85], [1, 0.95], [1.3, 0.8], [2, 0]],
  lunge: [[0, 0], [0.4, 0.15], [1, 0.8], [1.4, 0.7], [2, 0]],
  step: [[0, 0], [0.3, -0.08], [1, 0.4], [1.5, 0.3], [2, 0]],
  squash: [[0, 0], [0.4, -0.12], [0.9, 0.13], [1.2, -0.05], [2, 0]],
};

const MOVES: Readonly<Record<string, JMove>> = {
  jab: JAB,
  flurry0: { ...JAB, left: true },
  flurry1: { ...JAB, left: false },
  // A giant slap that turns him right round.
  flurry2: {
    heft: 1.3, left: true, round: true,
    bend: [[0, 0], [0.45, 0.15], [1, -0.25], [2, 0]],
    twist: [[0, 0], [0.45, -1.3], [1, 1.2], [1.4, 1.5], [2, 0]],
    lunge: [[0, 0], [0.45, 0.3], [1, 0.9], [1.5, 0.7], [2, 0]],
    step: [[0, 0], [0.45, -0.15], [1, 0.4], [2, 0]],
    squash: [[0, 0], [0.45, -0.15], [0.9, 0.12], [1.2, -0.06], [2, 0]],
  },
  // Leans away, spins, and a leg goes out longer than he is.
  flurry3: {
    heft: 1, left: false, leg: true,
    bend: [[0, 0], [0.45, -0.3], [1, 0.75], [1.4, 0.6], [2, 0]],
    twist: [[0, 0], [0.45, -0.8], [1, 0.5], [2, 0]],
    hop: [[0, 0], [0.7, 0.45], [1, 0.35], [1.6, 0], [2, 0]],
    squash: [[0, 0], [0.35, -0.2], [0.8, 0.14], [1.6, -0.1], [2, 0]],
    spin: [[0, 0], [0.95, 1], [2, 1]],
  },
  flurry4: {
    heft: 1, overhead: true,
    bend: [[0, 0], [0.5, 0.6], [1, -1.1], [1.4, -1], [2, 0]],
    twist: [[0, 0], [2, 0]],
    lunge: [[0, 0], [0.5, 0], [1, 1], [1.5, 0.8], [2, 0]],
    hop: [[0, 0], [0.5, 0.9], [1, 0], [2, 0]],
    squash: [[0, 0], [0.2, -0.18], [0.55, 0.2], [1, -0.24], [1.35, 0.05], [2, 0]],
  },
  // Side by side with F: a fist as big as he is, and he stays there.
  hero: {
    heft: 1.3, left: true, stays: 0.58,
    bend: [[0, 0], [0.5, -0.35], [1, 0.12], [1.58, 0.12], [2, 0]],
    twist: [[0, 0], [0.5, -1.2], [1, 0.65], [1.58, 0.65], [2, 0]],
    lunge: [[0, 0], [0.5, 0.2], [1, 1], [1.58, 1], [2, 0]],
    step: [[0, 0], [0.5, 0.3], [1, 0.75], [1.58, 0.75], [2, 0]],
    squash: [[0, 0], [0.5, -0.24], [0.9, 0.2], [1.1, -0.06], [1.3, 0], [2, 0]],
  },
  watch: {
    heft: 0.14, left: true, shades: true,
    bend: [[0, 0], [0.5, 0.3], [1.5, 0.3], [2, 0]],
    twist: [[0, 0], [2, 0]],
    squash: [[0, 0], [0.6, 0.1], [1.5, 0.1], [2, 0]],
  },
  grab: {
    heft: 1.15,
    bend: [[0, 0], [0.55, 0.45], [1, -0.55], [1.3, -0.35], [2, 0.5]],
    twist: [[0, 0], [0.55, -1.2], [1, 1.05], [2, -0.5]],
    lunge: [[0, 0], [0.55, 0.3], [1, 1], [2, 0.6]],
    step: [[0, 0], [0.5, -0.25], [1, 0.45], [2, 0]],
    squash: [[0, 0], [0.55, -0.24], [0.95, 0.16], [1.4, 0], [2, 0.08]],
  },
  hammer: {
    heft: 1.15, overhead: true,
    bend: [[0, 0.5], [0.4, 0.7], [1, -1.15], [1.45, -1.05], [2, 0]],
    twist: [[0, -0.5], [0.5, 0], [2, 0]],
    lunge: [[0, 0.5], [0.4, 0], [1, 1], [1.5, 0.9], [2, 0]],
    hop: [[0, 0.35], [0.45, 1.2], [1, 0], [2, 0]],
    squash: [[0, 0.05], [0.5, 0.22], [1, -0.26], [1.35, 0.06], [2, 0]],
  },
  bat: {
    heft: 0.35, holds: true,
    bend: [[0, 0], [0.4, 0.1], [0.77, 0.25], [1, -0.12], [1.5, 0.1], [2, 0]],
    twist: [[0, 0], [0.4, -0.5], [0.77, -1.35], [1, 0.9], [1.35, 1.7], [2, 0]],
    lunge: [[0, 0], [0.45, 0.25], [0.77, 0], [1, 1], [1.5, 0.8], [2, 0]],
    kick: [[0, 0], [0.45, 0], [0.77, 1], [0.98, 0], [2, 0]],
    step: [[0, 0], [0.77, -0.25], [1, 0.6], [1.5, 0.5], [2, 0]],
    squash: [[0, 0], [0.45, -0.1], [0.77, 0.16], [1, -0.08], [1.5, 0.05], [2, 0]],
  },
  wind: {
    heft: 0.35, holds: true,
    bend: [[0, 0], [1, 0.3], [2, 0.3]],
    twist: [[0, 0], [1, -0.9], [2, -0.9]],
    lunge: [[0, 0], [1, 0.4], [2, 0.4]],
    squash: [[0, 0], [1, -0.2], [2, -0.2]],
    spin: [[0, 0], [1, 1], [2, 1]],
  },
  throw: {
    heft: 0.35, holds: true,
    bend: [[0, -0.2], [0.35, -0.6], [1, -0.4], [1.35, 0.45], [2, 0]],
    twist: [[0, 0], [0.35, 1.2], [1, 1], [1.35, -0.6], [2, 0]],
    lunge: [[0, 0.4], [0.35, 1], [1.35, 0.7], [2, 0]],
    step: [[0, 0], [0.35, 0.5], [1, 0.45], [1.5, -0.1], [2, 0]],
    squash: [[0, 0], [0.35, 0.18], [1, 0], [1.3, -0.1], [2, 0]],
  },
};

/** The move a cue names. Numbered strokes without one of their own share one. */
export function jMoveFor(cue: string | undefined): JMove {
  const name = cue?.replace(/-free$/, '') ?? '';
  return MOVES[name] ?? MOVES[name.replace(/\d+$/, '')] ?? JAB;
}
