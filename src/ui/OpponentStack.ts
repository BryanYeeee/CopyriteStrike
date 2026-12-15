// Every opponent's card in order: the first large, the rest compact (docs/gui.md §3).
import { FighterCard, type CardSource } from './FighterCard';

export class OpponentStack {
  readonly cards: FighterCard[];

  constructor(sources: CardSource[], full: () => number) {
    this.cards = sources.map((source, i) => {
      const card = new FighterCard(source, full);
      if (i > 0) card.element.classList.add('gh-compact');
      return card;
    });
  }

  get elements(): HTMLElement[] {
    return this.cards.map((card) => card.element);
  }
}
