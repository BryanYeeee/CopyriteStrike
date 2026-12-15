// One combatant's card: emblem, name and a big percent that reacts to hits.
import { percentColor, percentDigits } from './percent';

export interface CardSource {
  /** The combatant id that hits name. */
  readonly id: string;
  readonly name: string;
  readonly emblem: 'player' | 'dummy';
  percent(): number;
}

export class FighterCard {
  readonly element = document.createElement('div');
  private readonly number = document.createElement('div');
  private readonly whole = document.createElement('span');
  private readonly rest = document.createElement('small');
  private shown = NaN;

  constructor(readonly source: CardSource) {
    this.element.className = 'gh-card';
    const emblem = document.createElement('i');
    emblem.className = `gh-emblem gh-emblem-${source.emblem}`;
    const name = document.createElement('b');
    name.className = 'gh-name';
    name.textContent = source.name;
    this.number.className = 'gh-percent';
    this.number.append(this.whole, this.rest);
    this.element.append(emblem, name, this.number);
    this.set(source.percent());
  }

  /** Writes only when the value changed. */
  set(percent: number): void {
    if (percent === this.shown) return;
    this.shown = percent;
    const [whole, rest] = percentDigits(percent);
    this.whole.textContent = whole;
    this.rest.textContent = rest;
    this.number.style.color = percentColor(percent);
  }

  hit(percent: number): void {
    this.set(percent);
    this.number.animate(
      [
        { transform: 'translate(0, 0) scale(1.35)' },
        { transform: 'translate(-4px, 2px) scale(1.2)' },
        { transform: 'translate(3px, -2px) scale(1.08)' },
        { transform: 'translate(0, 0) scale(1)' },
      ],
      { duration: 150, easing: 'ease-out' },
    );
    this.element.animate(
      [{ filter: 'brightness(2.4)' }, { filter: 'brightness(1)' }], { duration: 180 },
    );
  }
}
