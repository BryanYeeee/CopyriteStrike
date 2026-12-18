// A temporary movement profile (docs/characters/j-christ.md §2): the fighter's live sections, with some
// keys read from somewhere else. Built once; nothing is copied or allocated per tick.
import type {
  AirTuning, GroundTuning, MovementTuningSet, RollTuning, SlideTuning,
} from './tuning';

type Getters<T> = { [K in keyof T]?: () => T[K] };

/** For each overridden key, where its value comes from, read at use time. */
export interface OverlayLayer {
  ground?: Getters<GroundTuning>;
  air?: Getters<AirTuning>;
  slide?: Getters<SlideTuning>;
  roll?: Getters<RollTuning>;
  holdAirJumps?: boolean;
}

function layered<T extends object>(base: T, getters: Getters<T> | undefined): T {
  const section = Object.create(base) as T; // everything else falls through to the live base
  if (getters) {
    for (const key of Object.keys(getters) as (keyof T)[]) {
      Object.defineProperty(section, key, { get: getters[key], enumerable: true });
    }
  }
  return section;
}

export function overlayTuning(base: MovementTuningSet, layer: OverlayLayer): MovementTuningSet {
  return {
    ground: layered(base.ground, layer.ground),
    air: layered(base.air, layer.air),
    slide: layered(base.slide, layer.slide),
    roll: layered(base.roll, layer.roll),
    collision: base.collision,
    input: base.input,
    holdAirJumps: layer.holdAirJumps,
  };
}
