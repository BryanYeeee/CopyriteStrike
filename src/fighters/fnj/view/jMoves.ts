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
  /** Something in his hand does the reaching. */
  readonly holds?: boolean;
  /** The fist, against an ordinary punch's. */
  readonly heft: number;
}

const MOVES: Readonly<Record<string, JMove>> = {
  jab: {
    heft: 1,
    bend: [[0, 0], [0.4, 0.22], [1, -0.4], [1.3, -0.34], [2, 0]],
    twist: [[0, 0], [0.4, -0.85], [1, 0.95], [1.3, 0.8], [2, 0]],
    lunge: [[0, 0], [0.4, 0.15], [1, 0.8], [1.4, 0.7], [2, 0]],
    step: [[0, 0], [0.3, -0.08], [1, 0.4], [1.5, 0.3], [2, 0]],
    squash: [[0, 0], [0.4, -0.12], [0.9, 0.13], [1.2, -0.05], [2, 0]],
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
    bend: [[0, 0], [0.4, 0.1], [0.77, 0.4], [1, -0.3], [1.5, 0.15], [2, 0]],
    twist: [[0, 0], [0.4, -0.5], [0.77, -1.35], [1, 0.9], [1.35, 1.5], [2, 0]],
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

/** The move a cue names; numbered strokes share one. */
export const jMoveFor = (cue: string | undefined): JMove => MOVES[cue?.replace(/\d*(-free)?$/, '') ?? ''] ?? MOVES.jab!;
