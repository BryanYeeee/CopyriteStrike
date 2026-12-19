import type { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/events';
import { DEFAULT_BINDINGS, keyLabel } from './bindings';
import type { InputManager } from './InputManager';
import type { FighterChoice } from './PlayOverlay';
import './characterWheel.css';

/** The in-arena fighter picker. The dialog owns the native cursor while open. */
export class CharacterWheel {
  private readonly root = document.createElement('dialog');
  private readonly buttons: HTMLButtonElement[];
  private readonly name: HTMLElement;
  private readonly status: HTMLElement;
  private readonly unsubscribe: (() => void)[];
  private selectedIndex = 0;
  private resumePlay = false;

  constructor(
    parent: HTMLElement,
    private readonly input: InputManager,
    events: EventBus<GameEvents>,
    private readonly fighters: readonly FighterChoice[],
    private currentId: string,
    private readonly onPickFighter: (id: string) => boolean,
    private readonly onOpenChange: (open: boolean) => void,
  ) {
    this.root.className = 'character-wheel';
    this.root.setAttribute('aria-labelledby', 'cw-title');
    this.root.innerHTML = `
      <div class="cw-current">
        <span>Current fighter</span>
        <strong></strong>
      </div>
      <section class="cw-shell">
        <h2 id="cw-title">Fighter select</h2>
        <div class="cw-list" role="group" aria-label="Available fighters"></div>
        <div class="cw-controls">
          <span><kbd>↑</kbd><kbd>↓</kbd> Browse</span>
          <span><kbd>${keyLabel(DEFAULT_BINDINGS['ui.characterWheel.confirm'][0])}</kbd> Select</span>
          <span><kbd>${keyLabel(DEFAULT_BINDINGS['ui.characterWheel.toggle'][0])}</kbd> Back</span>
        </div>
        <p role="status"></p>
      </section>`;
    this.name = this.root.querySelector('.cw-current strong')!;
    this.status = this.root.querySelector('[role="status"]')!;
    this.buttons = fighters.map((fighter, index) => this.createChoice(fighter, index));
    this.root.querySelector('.cw-list')!.append(...this.buttons);
    parent.append(this.root);

    this.root.addEventListener('wheel', (event) => {
      event.preventDefault();
      if (event.deltaY) this.cycle(Math.sign(event.deltaY));
    }, { passive: false });
    // Escape returns to the unlocked play menu, just as it does during play.
    this.root.addEventListener('cancel', (event) => {
      event.preventDefault();
      void this.close(false);
    });
    this.unsubscribe = [
      events.on('ui:characterWheelToggle', () => this.open ? this.close(this.resumePlay) : this.show()),
      events.on('ui:characterWheelPrevious', () => this.cycle(-1)),
      events.on('ui:characterWheelNext', () => this.cycle(1)),
      events.on('ui:characterWheelConfirm', () => this.confirm()),
    ];
    this.setCurrentFighter(currentId);
  }

  get open(): boolean {
    return this.root.open;
  }

  setCurrentFighter(id: string): void {
    this.currentId = id;
    const current = this.fighters.find((fighter) => fighter.id === id);
    if (!current) return;
    this.name.textContent = current.name;
    this.root.style.setProperty('--current-accent', current.accent);
    this.buttons.forEach((button) => {
      const active = button.dataset.fighterId === id;
      button.setAttribute('aria-current', String(active));
      button.autofocus = active;
    });
  }

  dispose(): void {
    void this.close(false);
    for (const unsubscribe of this.unsubscribe) unsubscribe();
    this.root.remove();
  }

  private createChoice(fighter: FighterChoice, index: number): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cw-fighter';
    button.dataset.fighterId = fighter.id;
    button.style.setProperty('--fighter-accent', fighter.accent);
    button.style.setProperty('--fighter-secondary', fighter.accent2);
    const portrait = document.createElement('span');
    portrait.className = 'cw-portrait';
    if (fighter.portraitBackground) portrait.style.setProperty('--fighter-accent', fighter.portraitBackground);
    portrait.setAttribute('aria-hidden', 'true');
    if (fighter.portrait) {
      const image = document.createElement('img');
      image.src = fighter.portrait;
      image.alt = '';
      image.draggable = false;
      portrait.append(image);
    } else {
      portrait.textContent = fighter.name.charAt(0);
    }
    const label = document.createElement('span');
    label.className = 'cw-label';
    label.textContent = fighter.name;
    button.append(portrait, label);
    button.addEventListener('pointermove', () => this.select(index));
    button.addEventListener('click', () => this.confirm(index));
    return button;
  }

  private show(): void {
    if (!this.buttons.length || this.open) return;
    this.resumePlay = this.input.locked;
    this.input.setCharacterWheelOpen(true);
    this.onOpenChange(true);
    this.input.releaseLock();
    this.status.textContent = '';
    this.root.showModal();
    this.select(Math.max(0, this.fighters.findIndex((fighter) => fighter.id === this.currentId)));
  }

  private async close(resume: boolean): Promise<void> {
    if (!this.open) return;
    this.root.close();
    this.buttons[this.selectedIndex].classList.remove('is-selected');
    this.input.setCharacterWheelOpen(false);
    // Keep the startup overlay hidden until the browser has processed the lock request.
    if (resume) await this.input.requestLock();
    if (!this.open) this.onOpenChange(false);
  }

  private cycle(direction: number): void {
    if (!this.open) return;
    this.select((this.selectedIndex + direction + this.buttons.length) % this.buttons.length);
  }

  private select(index: number): void {
    if (!this.open) return;
    const button = this.buttons[index];
    if (index === this.selectedIndex && button.classList.contains('is-selected')) return;
    this.buttons[this.selectedIndex].classList.remove('is-selected');
    this.selectedIndex = index;
    button.classList.add('is-selected');
    button.focus({ preventScroll: true });
  }

  private confirm(index = this.selectedIndex): void {
    if (!this.open) return;
    if (this.onPickFighter(this.fighters[index].id)) void this.close(true);
    else this.status.textContent = 'Could not switch fighters.';
  }
}
