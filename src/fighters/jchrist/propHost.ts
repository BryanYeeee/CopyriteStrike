// What an ability module may ask of J Christ's presenter. Fighter-local.
import type { JChristProps } from './JChristProps';

export interface PropHost {
  readonly props: JChristProps;
}

/** Ascend tells the presenter about the overhead charge and the orbs. */
import type { ThrownView } from './ascend/ThrownSword';
import type { SlamLineView } from './vfx/SlamLineFx';

export interface SwordHost {
  setSwordCharge(charging: boolean, airCharge: number, orbs: boolean): void;
  /** The thrown sword, so the view can fly it; and whether he is winding up to throw it. */
  setThrownSword(view: ThrownView, windup: boolean): void;
  /** The Holy Slam's phase while he is in it. */
  setSlamPhase(phase: 'hang' | 'dive' | 'kneel' | null, strike?: boolean, eta?: number): void;
  /** The slam line, so its effect can race along it. */
  setSlamLine(line: SlamLineView, speed: number): void;
}

/** Breakdance gives the presenter the sim's spin angle, so the body and the pages agree. */
export interface WindmillHost {
  setWindmillAngle(angle: number): void;
}
