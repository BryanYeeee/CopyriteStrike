import type { LiveHudTheme } from '../fighters/types';
// The in-play HUD (docs/gui.md): seven corner-anchored regions and the components in them.
// Writes the DOM on events and resizes, and at the HUD rate only when something changed.
import type { CombatTuning } from '../combat/tuning';
import { HUD_INTERVAL } from '../core/constants';
import type { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/events';
import type { Roster } from '../core/roster';
import { AbilityTray, type TraySlot } from './AbilityTray';
import { BossBar, type BossStatus } from './BossBar';
import { ClockView } from './ClockView';
import { Crosshair } from './Crosshair';
import { DamagePopups, type Project } from './DamagePopups';
import { cornerDecor, panelDecor } from './decor';
import { FighterCard } from './FighterCard';
import { HordeFeedback } from './HordeFeedback';
import { hudScale } from './layout';
import { KeyboardView, type KeyboardSource } from './KeyboardView';
import { MouseView, type MouseSource } from './MouseView';
import { OpponentStack } from './OpponentStack';
import { PlayerMeter } from './PlayerMeter';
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
  /** Who is in the match; the local entry's colours theme the HUD. */
  roster: Roster;
  theme?(): LiveHudTheme | undefined;
  /** The ability tray, in order. */
  slots: TraySlot[];
  keys: KeyboardSource;
  mouse: MouseSource;
  /** Where a rebuilt HUD's clock goes on from (simulation time, s). */
  clockStart?: number;
  /** Seconds of simulation so far; the clock counts from the last opponent reset. */
  simTime(): number;
  hordeSize?(): number;
  hordeZone?(): number;
  /** The giant being fought, if there is one. */
  boss?(): BossStatus | null;
  /** Bodies hanging on the player. */
  pile(): number;
  /** Whether the crosshair rests on someone. */
  onTarget(): boolean;
  project: Project;
}

export class GameHud {
  private readonly root = document.createElement('div');
  private readonly regions = {} as Record<HudRegion, HTMLElement>;
  private readonly crosshair = new Crosshair();
  private readonly popups: DamagePopups;
  private readonly feedback: HordeFeedback;
  private readonly clock = new ClockView();
  private readonly boss = new BossBar();
  /** Every card and the meter; the local player has two entries. */
  private readonly cards: (FighterCard | PlayerMeter)[];
  private readonly abilities: AbilityTray;
  private readonly mouse: MouseView;
  private readonly keyboard: KeyboardView;
  private elapsed = 0;
  private themeKey = '';
  private clockSince = 0;
  private readonly unsubscribe: (() => void)[] = [];
  private readonly onResize = (): void => this.layout();

  constructor(parent: HTMLElement, private readonly options: GameHudOptions) {
    const { events, tuning } = options;
    this.clockSince = options.clockStart ?? 0;
    this.root.className = 'game-hud';
    for (const name of REGIONS) {
      const region = document.createElement('div');
      region.className = `hud-region hud-${name}`;
      this.regions[name] = region;
    }

    const { local, opponents: others } = options.roster;
    this.root.style.setProperty('--accent', local.ui.accent);
    this.root.style.setProperty('--accent2', local.ui.accent2);
    const lap = () => options.ui.meterLap;
    const mine = new FighterCard(local, 'left', lap);
    const opponents = new OpponentStack(others, lap);
    const meter = new PlayerMeter(local, lap);
    this.cards = [mine, ...opponents.cards, meter];
    this.regions['top-left'].append(mine.element);
    this.regions['top-right'].append(...opponents.elements);
    this.regions['bottom-centre'].append(meter.element);
    this.mouse = new MouseView(options.mouse, local.ui.decor);
    this.abilities = new AbilityTray(options.slots, local.ui.decor);
    this.regions['bottom-right'].append(this.mouse.element, this.abilities.element);
    this.keyboard = new KeyboardView(options.keys, local.ui.decor);
    this.regions['bottom-left'].append(this.keyboard.element);
    this.regions.centre.append(this.crosshair.element);
    this.clock.element.append(
      ...panelDecor(local.ui.decor, 'gh-clock-left'), ...panelDecor(local.ui.decor, 'gh-clock-right'),
    );
    if (others.length) this.regions['top-centre'].append(this.clock.element);
    this.regions['top-centre'].append(this.boss.element);

    const popups = this.popups = new DamagePopups(options.project);
    this.feedback = new HordeFeedback({
      events, localId: local.id, pile: () => options.pile(),
    });
    const bold = !!local.ui.decor?.bold;
    this.root.classList.toggle('gh-bold-decor', bold);
    this.root.append(
      ...cornerDecor(local.ui.decor), // behind every panel
      this.feedback.element, popups.element, ...REGIONS.map((name) => this.regions[name]),
    );
    parent.append(this.root);
    this.updateTheme();

    this.layout();
    window.addEventListener('resize', this.onResize);
    this.unsubscribe.push(
      events.on('tuning:changed', ({ section }) => section === 'ui' && this.layout()),
    );

    this.unsubscribe.push(
      events.on('jake:moment', ({ kind }) => (kind === 'block' || kind === 'clang') && this.boss.blocked()),
      events.on('combat:hit', ({ target, percent, damage, x, y, z, ko }) => {
        if (damage <= 0) return;
        for (const card of this.cardsFor(target)) card.meter.hit(percent);
        if (tuning.showDamagePopups) popups.show(damage, x, y, z, ko);
      }),
      events.on('combat:reset', ({ target }) => {
        for (const card of this.cardsFor(target)) card.meter.reset(card.source.percent());
        if (!others.some((entry) => entry.id === target)) return;
        this.clockSince = options.simTime();
        this.clock.setTime(0);
      }),
    );
  }

  get clockStart(): number { return this.clockSince; }

  dispose(): void {
    window.removeEventListener('resize', this.onResize);
    this.feedback.dispose();
    for (const unsubscribe of this.unsubscribe) unsubscribe();
    this.root.remove();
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
    this.popups.flush();
    this.feedback.frame(frameDt);
    this.keyboard.frame(); // keys and buttons light the frame they go down
    this.mouse.frame();
    this.elapsed += frameDt;
    if (this.elapsed < HUD_INTERVAL) return;
    this.elapsed = 0;
    this.updateTheme();
    this.crosshair.set(this.options.onTarget());
    const count = this.options.hordeSize?.() ?? 0;
    this.clock.setHorde(count, this.options.hordeZone?.());
    this.clock.setTime(this.options.simTime() - this.clockSince);
    this.boss.set(this.options.boss?.() ?? null);
    for (const card of this.cards) card.update();
    this.abilities.update();
    this.keyboard.update();
    this.mouse.update();
  }

  private updateTheme(): void {
    const theme = this.options.theme?.();
    if (!theme || this.themeKey === theme.key) return;
    this.themeKey = theme.key;
    this.root.dataset.liveTheme = theme.key;
    this.root.style.setProperty('--accent', theme.accent);
    for (const card of this.cards) {
      if (card.source.local) card.element.style.setProperty('--accent', theme.accent);
    }
  }

  private layout(): void {
    const { ui } = this.options;
    const scale = hudScale(window.innerWidth, window.innerHeight, ui.hudScale);
    this.root.style.setProperty('--hud-scale', scale.toFixed(3));
    this.root.style.setProperty('--hud-margin', `${ui.hudMargin}px`);
    this.clock.element.hidden = !ui.showClock;
    this.keyboard.element.hidden = this.mouse.element.hidden = !ui.showControls;
    this.root.classList.toggle('gh-no-decor', !ui.showDecor);
  }

  private cardsFor(id: string): (FighterCard | PlayerMeter)[] {
    return this.cards.filter((card) => card.source.id === id);
  }
}
