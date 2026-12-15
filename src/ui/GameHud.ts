// The in-play HUD (docs/gui.md): seven corner-anchored regions and the components in them.
// Writes the DOM on events and resizes, and at the HUD rate only when something changed.
import type { CombatTuning } from '../combat/tuning';
import { HUD_INTERVAL } from '../core/constants';
import type { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/events';
import { AbilityBar, type SlotSource } from './AbilityBar';
import { ClockView } from './ClockView';
import { Crosshair } from './Crosshair';
import { DamagePopups, type Project } from './DamagePopups';
import type { CardSource, FighterCard } from './FighterCard';
import { hudScale } from './layout';
import { OpponentStack } from './OpponentStack';
import { PlayerCard } from './PlayerCard';
import type { UiTuning } from './tuning';
import './theme.css';
import './gameHud.css';

const REGIONS = [
  'top-left', 'top-centre', 'top-right', 'centre',
  'bottom-left', 'bottom-centre', 'bottom-right',
] as const;
export type HudRegion = (typeof REGIONS)[number];

export interface GameHudOptions {
  events: EventBus<GameEvents>;
  tuning: CombatTuning;
  ui: UiTuning;
  player: CardSource;
  /** The first is shown large. */
  opponents: CardSource[];
  slots: SlotSource[];
  /** Seconds of simulation so far; the clock counts from the last dummy reset. */
  simTime(): number;
  /** Whether the crosshair rests on someone. */
  onTarget(): boolean;
  project: Project;
}

export class GameHud {
  private readonly root = document.createElement('div');
  private readonly regions = {} as Record<HudRegion, HTMLElement>;
  private readonly crosshair = new Crosshair();
  private readonly clock = new ClockView();
  private readonly cards: (FighterCard | PlayerCard)[];
  private readonly abilities: AbilityBar;
  private elapsed = 0;
  private clockStart = 0;

  constructor(parent: HTMLElement, private readonly options: GameHudOptions) {
    const { events, tuning } = options;
    this.root.className = 'game-hud';
    for (const name of REGIONS) {
      const region = document.createElement('div');
      region.className = `hud-region hud-${name}`;
      this.regions[name] = region;
    }

    const full = () => options.ui.dangerPercentFull;
    const opponents = new OpponentStack(options.opponents, full);
    const player = new PlayerCard(options.player, full);
    this.cards = [...opponents.cards, player];
    this.regions['top-left'].append(...opponents.elements);
    this.regions['bottom-centre'].append(player.element);
    this.abilities = new AbilityBar(options.slots);
    this.regions['bottom-right'].append(this.abilities.element);
    this.regions.centre.append(this.crosshair.element);
    this.regions['top-centre'].append(this.clock.element);

    const popups = new DamagePopups(options.project);
    this.root.append(popups.element, ...REGIONS.map((name) => this.regions[name]));
    parent.append(this.root);

    this.layout();
    window.addEventListener('resize', () => this.layout());
    events.on('tuning:changed', ({ section }) => section === 'ui' && this.layout());

    events.on('combat:hit', ({ target, percent, damage, x, y, z }) => {
      this.card(target)?.meter.hit(percent);
      if (tuning.showDamagePopups) popups.show(damage, x, y, z);
    });
    events.on('combat:reset', ({ target }) => {
      const card = this.card(target);
      card?.meter.reset(card.source.percent());
      if (target !== options.opponents[0]?.id) return;
      this.clockStart = options.simTime();
      this.clock.setTime(0);
    });
  }

  /** Where another module puts its own panel (the F2 debug readout). */
  region(name: HudRegion): HTMLElement {
    return this.regions[name];
  }

  /** The tuning panel covers the right edge: the HUD moves out from under it. */
  setPanelOpen(open: boolean): void {
    this.root.classList.toggle('gh-panel-open', open);
  }

  update(frameDt: number): void {
    this.elapsed += frameDt;
    if (this.elapsed < HUD_INTERVAL) return;
    this.elapsed = 0;
    this.crosshair.set(this.options.onTarget());
    this.clock.setTime(this.options.simTime() - this.clockStart);
    for (const card of this.cards) card.meter.set(card.source.percent());
    this.abilities.update();
  }

  private layout(): void {
    const { ui } = this.options;
    const scale = hudScale(window.innerWidth, window.innerHeight, ui.hudScale);
    this.root.style.setProperty('--hud-scale', scale.toFixed(3));
    this.root.style.setProperty('--hud-margin', `${ui.hudMargin}px`);
    this.clock.element.hidden = !ui.showClock;
  }

  private card(id: string): FighterCard | PlayerCard | undefined {
    return this.cards.find((card) => card.source.id === id);
  }
}
