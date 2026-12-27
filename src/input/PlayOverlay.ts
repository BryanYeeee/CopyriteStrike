import { HORDE_SIZES, hordeGroups, type CombatTuning } from '../combat/tuning';
import type { TuningStore } from '../config/TuningStore';
import { touchDevice } from './TouchControls';
import type { StorageLike } from '../config/storage';
import { STORAGE_KEYS } from '../core/constants';
import { showTitle } from '../title/start';
import { DEFAULT_BINDINGS, keyboardCodes } from './bindings';
import { enterFullscreen, isTextEntry } from './domHelpers';
import type { InputManager } from './InputManager';
import './overlay.css';

export interface FighterChoice {
  id: string;
  name: string;
  accent: string;
  accent2: string;
  portrait: string | null;
  portraitBackground?: string;
  tier?: string;
}

/** Character select shown at startup and when leaving mouse control in the focused game. */
export class PlayOverlay {
  private readonly root = document.createElement('div');
  private readonly choices: HTMLElement;
  private readonly note: HTMLElement;
  private readonly status: HTMLElement;
  private readonly playButton: HTMLButtonElement;
  private selectedId: string;
  private menuOpen = true;
  private panelOpen = false;
  private wheelOpen = false;
  private titleOpen = false;

  constructor(
    parent: HTMLElement,
    private readonly input: InputManager,
    private readonly storage: StorageLike | null,
    private readonly fighters: readonly FighterChoice[],
    private currentFighterId: string,
    private readonly onPickFighter: (id: string) => boolean,
    destination = 'the arena',
  ) {
    this.selectedId = currentFighterId;
    this.root.className = 'play-overlay';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-labelledby', 'play-title');
    this.root.innerHTML = `
      <section class="play-menu">
        <p class="play-kicker">Copyrite Strike</p>
        <h1 class="play-title" id="play-title">Choose your fighter</h1>
        <p class="play-subtitle"></p>
        <div class="play-fighters" role="group" aria-label="Available fighters"></div>
        <p class="play-status" role="status" aria-live="polite"></p>
        <div class="play-actions">
          <button type="button" class="play-start"></button>
          <button type="button" class="play-fullscreen">Fullscreen + keyboard lock</button>
          <button type="button" class="play-title-screen">Show start screen</button>
        </div>
        <p class="play-hint">Press Esc during a match to return here.</p>
        <p class="play-note">Windows Sticky Keys opens after five Shift taps. Turn its shortcut off in
          Settings → Accessibility → Keyboard → Sticky keys.</p>
      </section>`;
    this.root.querySelector('.play-subtitle')!.textContent = 'Pick a fighter before you enter ' + destination + '.';
    parent.append(this.root);
    if (touchDevice()) this.root.querySelector('.play-hint')!.textContent = 'Drag to aim. Tap Menu to change fighters.';

    this.choices = this.root.querySelector('.play-fighters')!;
    this.status = this.root.querySelector('.play-status')!;
    this.playButton = this.root.querySelector<HTMLButtonElement>('.play-start')!;
    this.note = this.root.querySelector<HTMLElement>('.play-note')!;
    this.note.hidden = !!storage?.getItem(STORAGE_KEYS.stickyNoteSeen);
    this.renderChoices();

    this.playButton.addEventListener('click', () => this.play());
    this.root.querySelector<HTMLButtonElement>('.play-title-screen')!.addEventListener(
      'click',
      () => void this.showTitleScreen(),
    );
    this.root.querySelector<HTMLButtonElement>('.play-fullscreen')!.addEventListener(
      'click',
      async (event) => {
        event.stopPropagation();
        (event.currentTarget as HTMLElement).blur();
        await enterFullscreen(keyboardCodes(DEFAULT_BINDINGS));
        this.play();
      },
    );
    input.onLockChange((locked) => {
      if (locked) {
        this.menuOpen = false;
        this.note.hidden = true;
        this.storage?.setItem(STORAGE_KEYS.stickyNoteSeen, '1');
        this.refresh();
        return;
      }
      if (document.hidden || !document.hasFocus()) return;
      // Let focus settle when a tab or window switch releases pointer lock.
      requestAnimationFrame(() => {
        if (input.locked || document.hidden || !document.hasFocus()) return;
        this.menuOpen = true;
        this.refresh();
      });
    });
    window.addEventListener('keydown', (event) => {
      if (event.code !== 'Escape' || input.locked || isTextEntry(event.target)) return;
      this.menuOpen = true;
      this.refresh();
    });
    this.refresh();
  }

  addArenaModes(store: TuningStore, settings: CombatTuning): void {
    const row = document.createElement('div');
    row.className = 'play-mode';
    row.innerHTML = `
      <label>Arena mode <select>
        <option>Practice</option><option>Crawlers</option><option>Horde</option>
      </select></label>
      <label>Enemies <select></select></label>
    `;
    const [mode, size] = row.querySelectorAll('select');
    for (const value of HORDE_SIZES) {
      const groups = hordeGroups(Number(value));
      const scale = groups[0].scale;
      let suffix = '';
      if (groups.length > 1) suffix = ' (mixed sizes)';
      else if (scale > 1) suffix = ` (${scale}× size)`;
      else if (Number(value) >= 25000) suffix = ' (stress test)';
      const option = new Option(Number(value).toLocaleString() + suffix, value);
      option.title = groups.map(g => `${g.count.toLocaleString()} at ${g.scale}×`).join(' · ');
      size.add(option);
    }
    const refresh = () => {
      mode.value = settings.enemies ? settings.arenaEnemies : 'Practice';
      size.value = settings.hordeSize;
      size.parentElement!.hidden = mode.value !== 'Horde';
    };
    mode.onchange = () => {
      const value = mode.value;
      if (value !== 'Practice') store.set('combat', 'arenaEnemies', value);
      store.set('combat', 'enemies', value !== 'Practice');
    };
    size.onchange = () => store.set('combat', 'hordeSize', size.value);
    store.onChange((key) => { if (key === 'combat') refresh(); });
    this.choices.after(row);
    refresh();
  }

  setWorldStatus(message: string): void {
    if (this.status.textContent !== message) this.status.textContent = message;
  }

  setPanelOpen(open: boolean): void {
    this.panelOpen = open;
    this.refresh();
  }

  setWheelOpen(open: boolean): void {
    this.wheelOpen = open;
    this.refresh();
  }

  setCurrentFighter(id: string): void {
    this.currentFighterId = id;
    this.selectedId = id;
    this.status.textContent = '';
    this.refreshChoices();
  }

  private renderChoices(): void {
    for (const fighter of this.fighters) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'play-fighter';
      card.dataset.fighterId = fighter.id;
      card.style.setProperty('--fighter-accent', fighter.accent);
      card.style.setProperty('--fighter-accent2', fighter.accent2);
      card.setAttribute('aria-pressed', 'false');

      let portrait: HTMLElement;
      if (fighter.portrait) {
        const image = document.createElement('img');
        image.src = fighter.portrait;
        image.alt = fighter.name;
        portrait = image;
      } else {
        const fallback = document.createElement('span');
        fallback.setAttribute('aria-hidden', 'true');
        fallback.textContent = fighter.name.charAt(0);
        portrait = fallback;
      }
      portrait.className = 'play-fighter-portrait';
      if (fighter.portraitBackground) portrait.style.backgroundColor = fighter.portraitBackground;

      const info = document.createElement('span');
      info.className = 'play-fighter-info';
      const name = document.createElement('span');
      name.className = 'play-fighter-name';
      name.textContent = fighter.name;
      const caption = document.createElement('span');
      caption.className = 'play-fighter-caption';
      caption.textContent = fighter.tier ?? 'Ready to fight';
      info.append(name, caption);
      card.append(portrait, info);
      card.addEventListener('click', () => {
        this.selectedId = fighter.id;
        this.status.textContent = '';
        this.refreshChoices();
      });
      this.choices.append(card);
    }
    this.refreshChoices();
  }

  private refreshChoices(): void {
    for (const card of this.choices.querySelectorAll<HTMLButtonElement>('.play-fighter')) {
      const selected = card.dataset.fighterId === this.selectedId;
      card.classList.toggle('is-selected', selected);
      card.setAttribute('aria-pressed', String(selected));
    }
    const selected = this.fighters.find((fighter) => fighter.id === this.selectedId);
    this.playButton.textContent = selected
      ? this.selectedId === this.currentFighterId
        ? `Play as ${selected.name}`
        : `Switch to ${selected.name}`
      : 'Play';
  }

  private play(): void {
    if (this.selectedId !== this.currentFighterId) {
      if (!this.onPickFighter(this.selectedId)) {
        this.status.textContent = 'Could not switch fighters.';
        return;
      }
    }
    this.input.requestLock();
  }

  /** Shows the title screen over the character select; its Start Game returns here. */
  private async showTitleScreen(): Promise<void> {
    this.titleOpen = true;
    this.refresh();
    await showTitle(this.root.parentElement!);
    this.titleOpen = false;
    this.refresh();
  }

  private refresh(): void {
    this.root.hidden = !this.menuOpen || this.input.locked || this.panelOpen || this.wheelOpen || this.titleOpen;
  }
}
