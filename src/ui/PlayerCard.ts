// The player's card: a big percent over a wide bar with tether strands (docs/gui.md §4).
import { DangerMeter } from './DangerMeter';
import type { CardSource } from './FighterCard';
import './playerCard.css';

/** Taut lines fanning out from a bar tip, rightwards; the left end is mirrored. */
const STRANDS = `<svg viewBox="0 0 64 40" width="64" height="40">
  <path d="M0 20 64 2" opacity="0.95"/>
  <path d="M0 20 60 13" opacity="0.6"/>
  <path d="M0 20 56 28" opacity="0.8"/>
  <path d="M0 20 40 37" opacity="0.45"/>
</svg>`;

export class PlayerCard {
  readonly element = document.createElement('div');
  readonly meter: DangerMeter;

  constructor(readonly source: CardSource, full: () => number) {
    this.element.className = 'gh-player';
    this.element.style.setProperty('--accent', source.accent);
    this.meter = new DangerMeter(this.element, full);

    const name = document.createElement('b');
    name.className = 'gh-player-name gh-numeral';
    name.textContent = source.name;
    const row = document.createElement('div');
    row.className = 'gh-player-row';
    row.append(strands('gh-strands gh-strands-left'), this.meter.bar, strands('gh-strands'), name);
    this.element.append(this.meter.number, row);
    this.meter.set(source.percent());
  }
}

function strands(className: string): HTMLElement {
  const element = document.createElement('i');
  element.className = className;
  element.innerHTML = STRANDS;
  return element;
}
