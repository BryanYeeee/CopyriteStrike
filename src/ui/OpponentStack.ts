// Every opponent's card, mirrored, in order: the first large, the rest compact (docs/gui.md §6).
import type { RosterEntry } from '../core/roster';
import { FighterCard } from './FighterCard';

export class OpponentStack {
  readonly cards: FighterCard[];

  constructor(entries: readonly RosterEntry[], lap: () => number) {
    this.cards = entries.map((entry, i) => {
      const card = new FighterCard(entry, 'right', lap);
      if (i > 0) card.element.classList.add('gh-compact');
      return card;
    });
  }

  get elements(): HTMLElement[] {
    return this.cards.map((card) => card.element);
  }
}
