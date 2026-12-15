// A card's danger bar and percent, and how they react to hits and resets (docs/gui.md §5).
import { dangerFill, percentColor, percentDigits } from './percent';
import './dangerMeter.css';

export class DangerMeter {
  readonly bar = document.createElement('div');
  readonly number = document.createElement('div');
  private readonly fill = document.createElement('i');
  private readonly added = document.createElement('i');
  private readonly whole = document.createElement('span');
  private shown = NaN;
  private fraction = NaN;

  constructor(
    /** Flashes on a hit. */
    private readonly card: HTMLElement,
    /** The percent that fills the bar, read live. */
    private readonly full: () => number,
  ) {
    this.bar.className = 'gh-bar';
    const track = document.createElement('div');
    this.fill.className = 'gh-bar-fill';
    this.added.className = 'gh-bar-added';
    track.append(this.fill, this.added);
    this.bar.append(track);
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
    const fraction = dangerFill(percent, this.full());
    if (fraction !== this.fraction) {
      this.fraction = fraction;
      this.fill.style.width = `${fraction * 100}%`;
    }
  }

  /** The bar grows at once, the new part flashing white; the number pops and shakes. */
  hit(percent: number): void {
    const from = this.fraction;
    this.set(percent);
    if (this.fraction > from) {
      this.added.style.left = `${from * 100}%`;
      this.added.style.width = `${(this.fraction - from) * 100}%`;
      cancel(this.added);
      this.added.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, easing: 'ease-in' });
    }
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
    const from = this.fraction;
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
}

function cancel(element: HTMLElement): void {
  for (const running of element.getAnimations()) running.cancel();
}
