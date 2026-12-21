// What the tray, the tags and the keys say about the zoom family (docs/characters/m-man.md §14).
// The other moves name their own slots.
import type { AbilitySlot, HintAction } from '../types';

/** The zoom's state as the HUD needs it; reused, so read it at once. */
export interface ZoomView {
  zooming: boolean;
  flanking: boolean;
  carrying: boolean;
  /** Heat vision has him. */
  grilling: boolean;
  lasering: boolean;
  /** Seconds into the accel phase, 0 outside it. */
  accelTime: number;
  /** Seconds until it, or null while nothing counts toward it. */
  accelIn: number | null;
  /** The big punch's multiplier. */
  charge: number;
}

/** Numbers are shown to a tenth; each string is rebuilt only when its digit changes. */
function tenths(write: (value: string) => string, round: (value: number) => number) {
  let at = NaN;
  let text = '';
  return (value: number): string => {
    const next = round(value * 10);
    if (next !== at) text = write(((at = next) / 10).toFixed(1));
    return text;
  };
}

export class ZoomReadout {
  private readonly big = tenths((n) => `Big ×${n}`, Math.floor);
  private readonly accel = tenths((n) => `Accel ${n} s`, Math.floor);
  private readonly countdown = tenths((n) => `Accel in ${n} s`, Math.ceil);

  /** A new name for the slot, or null to leave it. */
  label(slot: AbilitySlot, view: Readonly<ZoomView>): string | null {
    if (view.grilling) return slot === 'primary' || slot === 'secondary' ? '—' : slot === 'd1' ? 'Heat' : null;
    if (slot === 'd1') return view.carrying ? 'Heat' : null;
    if (slot === 'secondary') {
      if (view.carrying) return 'Throw';
      if (view.accelTime > 0) return this.accel(view.accelTime);
      return view.accelIn === null ? null : this.countdown(view.accelIn);
    }
    if (slot !== 'primary') return null;
    if (view.flanking) return 'Smash';
    if (view.carrying) return 'Launch';
    // With the beam on, he only flies.
    if (view.zooming && view.lasering) return '—';
    if (view.accelTime > 0) return this.big(view.charge);
    return view.zooming ? 'Fly-by' : null;
  }

  tag(view: Readonly<ZoomView>): string | null {
    if (view.carrying) return 'CARRYING';
    if (view.flanking) return 'PRIMED';
    return view.accelTime > 0 ? 'ACCEL' : null;
  }

  hint(action: HintAction, view: Readonly<ZoomView>): string | null {
    return action !== 'jump' && (view.zooming || view.flanking) ? 'Locked' : null;
  }
}
