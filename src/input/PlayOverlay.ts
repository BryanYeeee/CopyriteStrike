import { HORDE_SIZES, hordeGroups, type CombatTuning } from '../combat/tuning';
import type { TuningStore } from '../config/TuningStore';
import { touchDevice } from './TouchControls';
import type { StorageLike } from '../config/storage';
import { STORAGE_KEYS } from '../core/constants';
import { showTitle } from '../title/start';
import { DEFAULT_BINDINGS, keyboardCodes } from './bindings';
import { enterFullscreen, isTextEntry, releaseKeyboardLock } from './domHelpers';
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

/** Fighter selection before a match, then the pause menu whenever gameplay loses the cursor. */
export class PlayOverlay {
  private readonly root = document.createElement('div');
  private readonly choices: HTMLElement;
  private readonly note: HTMLElement;
  private readonly status: HTMLElement;
  private readonly playButton: HTMLButtonElement;
  private selectedId: string;
  private readonly selection: HTMLElement;
  private readonly pause: HTMLElement;
  private readonly resume: HTMLButtonElement;
  private inMatch = false;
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
    private readonly onExit: () => void,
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
        <p class="play-hint">Esc pauses the game. Tab opens the fighter wheel.</p>
        <p class="play-note">Windows Sticky Keys opens after five Shift taps. Turn its shortcut off in
          Settings → Accessibility → Keyboard → Sticky keys.</p>
      </section>
      <section class="play-menu pause-menu" hidden>
        <h1 class="play-title" id="pause-title">Paused</h1>
        <div class="play-actions">
          <button type="button" class="pause-resume">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3 L20 12 6 21 Z" fill="currentColor"/></svg>
            Resume
          </button>
          <button type="button" class="play-title-screen">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4H3V20H10 M8 12H21 M16 7L21 12 16 17"/></svg>
            Exit to Start Screen
          </button>
          <button type="button" class="play-fullscreen">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4H4V9 M15 4H20V9 M4 15V20H9 M15 20H20V15"/></svg>
            Fullscreen Lock
          </button>
        </div>
        <p class="play-status" role="status"></p>
      </section>`;
    this.root.querySelector('.play-subtitle')!.textContent = 'Pick a fighter before you enter ' + destination + '.';
    this.selection = this.root.querySelector('.play-menu')!;
    this.pause = this.root.querySelector('.pause-menu')!;
    this.resume = this.pause.querySelector('.pause-resume')!;
    parent.append(this.root);
    if (touchDevice()) this.root.querySelector('.play-hint')!.textContent = 'Drag to aim. Tap Menu to pause.';

    this.choices = this.root.querySelector('.play-fighters')!;
    this.status = this.root.querySelector('.play-status')!;
    this.playButton = this.root.querySelector<HTMLButtonElement>('.play-start')!;
    this.note = this.root.querySelector<HTMLElement>('.play-note')!;
    this.note.hidden = !!storage?.getItem(STORAGE_KEYS.stickyNoteSeen);
    this.renderChoices();

    const pauseStatus = this.pause.querySelector('.play-status')!;
    this.playButton.addEventListener('click', () => this.play());
    this.resume.onclick = () => void input.requestLock();
    for (const button of this.root.querySelectorAll<HTMLButtonElement>('.play-title-screen')) {
      button.onclick = () => void this.showTitleScreen();
    }
    for (const button of this.root.querySelectorAll<HTMLButtonElement>('.play-fullscreen')) {
      button.onclick = async () => {
        const fullscreen = await enterFullscreen(keyboardCodes(DEFAULT_BINDINGS));
        if (this.titleOpen || input.locked) return;
        if (!fullscreen) {
          const status = this.inMatch ? pauseStatus : this.status;
          status.textContent = 'Fullscreen is unavailable in this browser window.';
          return;
        }
        if (this.inMatch) void input.requestLock();
        else this.play();
      };
    }
    this.pause.addEventListener('keydown', (event) => {
      const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
      if (!step) return;
      event.preventDefault();
      const options = [...this.pause.querySelectorAll('button')].filter(b => b.offsetWidth);
      const index = options.indexOf(document.activeElement as HTMLButtonElement);
      options[(index + step + options.length) % options.length].focus();
    });
    document.addEventListener('pointerlockerror', () => {
      if (this.suspended && this.inMatch) pauseStatus.textContent = 'Mouse lock unavailable. Try Resume again.';
    });
    input.onLockChange((locked) => {
      if (locked) {
        this.inMatch = true;
        pauseStatus.textContent = '';
        this.note.hidden = true;
        this.storage?.setItem(STORAGE_KEYS.stickyNoteSeen, '1');
      }
      this.refresh();
    });
    // Browsers may consume Escape themselves and only send pointerlockchange.
    window.addEventListener('keydown', (event) => {
      if (event.code === 'Escape' && input.locked && !isTextEntry(event.target)) input.releaseLock();
    });
    this.refresh();
  }

  get suspended(): boolean {
    return this.titleOpen || (this.inMatch && !this.root.hidden);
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

  /** Start Game on the title always leads to a fresh selection. */
  private async showTitleScreen(): Promise<void> {
    if (this.titleOpen) return;
    releaseKeyboardLock();
    if (this.inMatch) this.onExit();
    this.inMatch = false;
    this.input.prepareForNavigation();
    this.titleOpen = true;
    this.refresh();
    await showTitle(this.root.parentElement!);
    this.titleOpen = false;
    this.refresh();
  }

  private refresh(): void {
    this.root.hidden = this.input.locked || this.panelOpen || this.wheelOpen || this.titleOpen;
    this.selection.hidden = this.inMatch;
    this.pause.hidden = !this.inMatch;
    this.root.setAttribute('aria-labelledby', this.inMatch ? 'pause-title' : 'play-title');
    this.input.setMenuOpen(this.suspended);
    if (!this.root.hidden && this.inMatch) this.resume.focus({ preventScroll: true });
  }
}
