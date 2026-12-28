// F's strokes with nobody answering them: under the parasol (§13), or left to guard by himself (§14).
import type { PairId } from '../arsenal/pairs';
import type { ComboTuning } from '../tuning';
import type { Strikes } from './Strikes';
import { contactAt, F_STROKES, lengthOf } from './strokes';
import { Swings } from './swings';

export class Alone {
  private readonly swings = new Swings();

  get busy(): boolean { return this.swings.busy; }

  /** `leading`: where the player aims; else at the nearest in reach of him. */
  update(strikes: Strikes, t: ComboTuning, pair: PairId, wanted: boolean, leading: boolean, rate: number, dt: number): void {
    const { swings } = this;
    if (wanted && !swings.busy) swings.begin(F_STROKES[pair], 0);
    swings.advance(dt * rate);
    const { stroke } = swings;
    if (!stroke) return;
    if (swings.cue) strikes.show(t, false, pair, swings.index, contactAt(stroke) / rate, lengthOf(stroke) / rate, leading);
    if (swings.contact) strikes.land(t, false, stroke, leading);
    swings.settle();
  }

  stop(): void { this.swings.restart(); }
}
