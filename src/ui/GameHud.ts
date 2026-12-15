// The in-play HUD: fighter cards, crosshair, ability bar and popups (docs/combat.md §9).
// Writes the DOM on hits and resets, and at the HUD rate only when something changed.
import type { CombatTuning } from '../combat/tuning';
import { HUD_INTERVAL } from '../core/constants';
import type { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/events';
import { AbilityBar, type SlotSource } from './AbilityBar';
import { DamagePopups, type Project } from './DamagePopups';
import { FighterCard, type CardSource } from './FighterCard';
import './gameHud.css';

export interface GameHudOptions {
  events: EventBus<GameEvents>;
  tuning: CombatTuning;
  cards: CardSource[];
  slots: SlotSource[];
  /** Whether the crosshair rests on someone. */
  onTarget(): boolean;
  project: Project;
}

export class GameHud {
  private readonly root = document.createElement('div');
  private readonly crosshair = document.createElement('div');
  private readonly cards: FighterCard[];
  private readonly abilities: AbilityBar;
  private elapsed = 0;
  private targeted = false;

  constructor(parent: HTMLElement, private readonly options: GameHudOptions) {
    const { events, tuning } = options;
    this.root.className = 'game-hud';
    this.crosshair.className = 'gh-crosshair';
    this.cards = options.cards.map((source) => new FighterCard(source));
    const row = document.createElement('div');
    row.className = 'gh-cards';
    row.append(...this.cards.map((card) => card.element));
    this.abilities = new AbilityBar(options.slots);
    const popups = new DamagePopups(options.project);
    this.root.append(popups.element, this.crosshair, row, this.abilities.element);
    parent.append(this.root);

    events.on('combat:hit', ({ target, percent, damage, x, y, z }) => {
      this.card(target)?.hit(percent);
      if (tuning.showDamagePopups) popups.show(damage, x, y, z);
    });
    events.on('combat:reset', ({ target }) => {
      const card = this.card(target);
      card?.set(card.source.percent());
    });
  }

  update(frameDt: number): void {
    this.elapsed += frameDt;
    if (this.elapsed < HUD_INTERVAL) return;
    this.elapsed = 0;
    const targeted = this.options.onTarget();
    if (targeted !== this.targeted) {
      this.targeted = targeted;
      this.crosshair.classList.toggle('gh-on-target', targeted);
    }
    for (const card of this.cards) card.set(card.source.percent());
    this.abilities.update();
  }

  private card(id: string): FighterCard | undefined {
    return this.cards.find((card) => card.source.id === id);
  }
}
