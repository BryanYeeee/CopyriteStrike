// The lap meter and its percent, and how they react to hits and resets (docs/gui.md §7–8).
import { meterLaps, percentColor, percentDigits } from './percent';
import './dangerMeter.css';

export class DangerMeter {
  /** The slanted bar and its lap chip. */
  readonly bar = document.createElement('div');
  readonly number = document.createElement('div');
  /** The inside of the bar, for decor. */
  readonly track = document.createElement('div');
  private readonly under = document.createElement('i');
  private readonly fill = document.createElement('i');
  private readonly added = document.createElement('i');
  private readonly chip = document.createElement('b');
  private readonly whole = document.createElement('span');
  private shown = NaN;
  private fraction = NaN;
  private laps = 0;
  private lapSize = NaN;

  constructor(
    /** Flashes on a hit. */
    private readonly card: HTMLElement,
    /** The percent in one lap of the bar, read live. */
    private readonly lap: () => number,
  ) {
    this.bar.className = 'gh-meter';
    const shape = document.createElement('div');
    shape.className = 'gh-bar';
    this.under.className = 'gh-bar-under';
    this.fill.className = 'gh-bar-fill';
    this.added.className = 'gh-bar-added';
    this.track.append(this.under, this.fill, this.added);
    shape.append(this.track);
    this.chip.className = 'gh-lap';
    this.chip.hidden = true;
    this.bar.append(shape, this.chip);
    this.number.className = 'gh-percent gh-numeral';
    const sign = document.createElement('small');
    sign.textContent = '%';
    this.number.append(this.whole, sign);
  }

  /** Writes only what changed. */
  set(percent: number): void {
    if (percent !== this.shown) {
      this.shown = percent;
      const color = percentColor(percent);
      this.whole.textContent = percentDigits(percent);
      this.number.style.color = color;
      this.fill.style.background = `linear-gradient(90deg, var(--accent), ${color})`;
    }
    const size = this.lap();
    const { laps, fill } = meterLaps(percent, size);
    if (laps !== this.laps || size !== this.lapSize) {
      this.laps = laps;
      this.lapSize = size;
      this.under.style.background = laps ? percentColor(laps * size) : '';
      this.chip.textContent = `×${laps + 1}`;
      this.chip.hidden = laps === 0;
    }
    if (fill !== this.fraction) {
      this.fraction = fill;
      this.fill.style.width = `${fill * 100}%`;
    }
  }

  /** The bar grows at once, the new part flashing white; the number pops and shakes. */
  hit(percent: number): void {
    const from = this.fraction;
    const laps = this.laps;
    this.set(percent);
    if (this.laps > laps) this.flash(0, 1); // a new lap: the whole bar
    else if (this.fraction > from) this.flash(from, this.fraction - from);
    this.number.animate(
      [
        { translate: '0 0', scale: 1.35 },
        { translate: '-4px 2px', scale: 1.2 },
        { translate: '3px -2px', scale: 1.08 },
        { translate: '0 0', scale: 1 },
      ],
      { duration: 150, easing: 'ease-out' },
    );
    this.card.animate([{ filter: 'brightness(2)' }, { filter: 'brightness(1)' }], { duration: 180 });
  }

  /** The bar sweeps back and the new number flashes. */
  reset(percent: number): void {
    const from = this.laps ? 1 : this.fraction;
    this.set(percent);
    cancel(this.added);
    this.fill.animate(
      [{ width: `${from * 100}%` }, { width: `${this.fraction * 100}%` }],
      { duration: 300, easing: 'ease-out' },
    );
    this.number.animate(
      [{ filter: 'brightness(2.5)', scale: 1.15 }, { filter: 'brightness(1)', scale: 1 }],
      { duration: 250, easing: 'ease-out' },
    );
  }

  private flash(from: number, width: number): void {
    this.added.style.left = `${from * 100}%`;
    this.added.style.width = `${width * 100}%`;
    cancel(this.added);
    this.added.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, easing: 'ease-in' });
  }
}

function cancel(element: HTMLElement): void {
  for (const running of element.getAnimations()) running.cancel();
}
