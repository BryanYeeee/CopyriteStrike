// What an ability module may ask of J Christ's presenter. Fighter-local.
import type { JChristProps } from './JChristProps';

export interface PropHost {
  readonly props: JChristProps;
}

/** Ascend tells the presenter about the overhead charge and the orbs. */
export interface SwordHost {
  setSwordCharge(charging: boolean, airCharge: number, orbs: boolean): void;
}

/** Breakdance gives the presenter the sim's spin angle, so the body and the pages agree. */
export interface WindmillHost {
  setWindmillAngle(angle: number): void;
}
