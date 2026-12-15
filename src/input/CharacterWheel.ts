import type { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/events';
import type { InputManager } from './InputManager';
import type { FighterChoice } from './PlayOverlay';
import './characterWheel.css';

const INNER_RADIUS = 21;
const OUTER_RADIUS = 45;
const CENTER_RADIUS = (INNER_RADIUS + OUTER_RADIUS) / 2;
const ARC_STEPS = 10;
const WHEEL_SLOT_COUNT = 10;

interface WheelChoice {
  choice: FighterChoice | null;
  button: HTMLButtonElement;
  active: HTMLElement | null;
}

/** Radial fighter picker opened with Tab. */
export class CharacterWheel {
  private readonly root = document.createElement('div');
  private readonly shell = document.createElement('section');
  private readonly selectedName = document.createElement('span');
  private readonly choices: WheelChoice[] = [];
  private readonly status = document.createElement('p');
  private readonly unsubscribe: (() => void)[];
  private currentId: string;
  private selectedIndex = 0;
  private open = false;
  private cursorX = 0;
  private cursorY = 0;

  constructor(
    parent: HTMLElement,
    private readonly input: InputManager,
    events: EventBus<GameEvents>,
    fighters: readonly FighterChoice[],
    currentFighterId: string,
    private readonly onPickFighter: (id: string) => boolean,
    private readonly onOpenChange: (open: boolean) => void,
  ) {
    this.currentId = currentFighterId;
    this.root.className = 'character-wheel';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', 'Select a fighter');

    this.shell.className = 'cw-shell';
    this.selectedName.className = 'cw-hover-name';
    this.selectedName.setAttribute('aria-hidden', 'true');
    const orbit = document.createElement('div');
    orbit.className = 'cw-orbit';
    orbit.setAttribute('role', 'listbox');
    orbit.setAttribute('aria-label', 'Available fighters');
    const slotCount = Math.max(WHEEL_SLOT_COUNT, fighters.length);
    this.choices.push(...Array.from({ length: slotCount }, (_, index) =>
      this.createChoice(fighters[index] ?? null, index, slotCount),
    ));

    this.status.className = 'cw-status';
    this.status.setAttribute('role', 'status');
    this.status.setAttribute('aria-live', 'polite');
    this.status.classList.add('cw-visually-hidden');

    orbit.append(...this.choices.map(({ button }) => button));
    this.shell.append(orbit, this.selectedName);
    this.root.append(this.shell);
    this.root.append(this.status);
    parent.append(this.root);

    this.root.addEventListener('wheel', (event) => {
      if (!this.open) return;
      event.preventDefault();
      this.cycle(event.deltaY > 0 ? 1 : -1);
    }, { passive: false });

    this.unsubscribe = [
      events.on('ui:characterWheelToggle', () => this.toggle()),
      events.on('ui:characterWheelPrevious', () => this.cycle(-1)),
      events.on('ui:characterWheelNext', () => this.cycle(1)),
      events.on('ui:characterWheelConfirm', () => this.confirm()),
      input.onLockChange((locked) => !locked && this.close()),
      input.onCharacterWheelMouseMove((x, y, relative) => this.moveCursor(x, y, relative)),
    ];
    this.setCurrentFighter(currentFighterId);
  }

  setCurrentFighter(id: string): void {
    this.currentId = id;
    const activeIndex = this.choices.findIndex(({ choice }) => choice?.id === id);
    if (activeIndex >= 0) this.selectedIndex = activeIndex;
    this.renderSelection();
    if (this.open) this.moveCursorToSelection();
  }

  dispose(): void {
    this.close();
    for (const unsubscribe of this.unsubscribe) unsubscribe();
    this.root.remove();
  }

  private createChoice(fighter: FighterChoice | null, index: number, count: number): WheelChoice {
    const angle = -Math.PI / 2 + (index * Math.PI * 2) / Math.max(1, count);
    const span = (Math.PI * 2) / Math.max(1, count);
    const centerX = 50 + CENTER_RADIUS * Math.cos(angle);
    const centerY = 50 + CENTER_RADIUS * Math.sin(angle);
    const chord = 2 * CENTER_RADIUS * Math.sin(span / 2);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cw-fighter';
    button.dataset.slot = String(index);
    button.style.clipPath = sectorClip(index, count);
    button.setAttribute('role', 'option');
    if (!fighter) {
      button.classList.add('cw-empty');
      button.disabled = true;
      button.setAttribute('aria-label', 'Empty fighter slot');
      return { choice: null, button, active: null };
    }

    button.dataset.fighterId = fighter.id;
    button.style.setProperty('--fighter-accent', fighter.accent);
    button.addEventListener('click', () => {
      this.select(index);
      this.confirm();
    });

    const portraitFrame = document.createElement('span');
    portraitFrame.className = 'cw-portrait-frame';
    portraitFrame.style.left = `${centerX}%`;
    portraitFrame.style.top = `${centerY}%`;
    portraitFrame.style.width = `${Math.min(18, chord * 0.68)}%`;
    portraitFrame.style.height = `${Math.min(18, (OUTER_RADIUS - INNER_RADIUS) * 0.76)}%`;
    let portrait: HTMLElement;
    if (fighter.portrait) {
      const image = document.createElement('img');
      image.src = fighter.portrait;
      image.alt = '';
      portrait = image;
    } else {
      const fallback = document.createElement('span');
      fallback.textContent = fighter.name.charAt(0);
      portrait = fallback;
    }
    portrait.className = 'cw-portrait';
    portraitFrame.append(portrait);

    const active = document.createElement('span');
    active.className = 'cw-active';
    active.textContent = 'ACTIVE';
    active.style.left = `${50 + 23.5 * Math.cos(angle)}%`;
    active.style.top = `${50 + 23.5 * Math.sin(angle)}%`;
    button.append(portraitFrame, active);
    return { choice: fighter, button, active };
  }

  private toggle(): void {
    if (this.open) this.close();
    else this.show();
  }

  private show(): void {
    if (!this.choices.some(({ choice }) => choice) || this.open) return;
    this.open = true;
    this.root.hidden = false;
    this.selectedIndex = Math.max(0, this.choices.findIndex(
      ({ choice }) => choice?.id === this.currentId,
    ));
    this.status.textContent = '';
    this.input.setCharacterWheelOpen(true);
    this.onOpenChange(true);
    this.moveCursorToSelection();
    this.renderSelection();
    this.choices[this.selectedIndex]?.button.focus();
  }

  private close(): void {
    if (!this.open) return;
    this.open = false;
    this.root.hidden = true;
    this.input.setCharacterWheelOpen(false);
    this.onOpenChange(false);
    this.status.textContent = '';
    this.setCurrentFighter(this.currentId);
  }

  private cycle(direction: -1 | 1): void {
    if (!this.open || this.choices.length < 2) return;
    for (let step = 1; step <= this.choices.length; step++) {
      const index = (this.selectedIndex + direction * step + this.choices.length) % this.choices.length;
      if (this.choices[index]?.choice) {
        this.select(index);
        return;
      }
    }
  }

  private select(index: number, moveCursor = true): void {
    if (!this.open || index < 0 || !this.choices[index]?.choice) return;
    this.selectedIndex = index;
    this.status.textContent = '';
    this.renderSelection();
    if (moveCursor) this.moveCursorToSelection();
  }

  private moveCursor(x: number, y: number, relative: boolean): void {
    if (!this.open) return;
    const rect = this.shell.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    if (relative) {
      this.cursorX += x;
      this.cursorY += y;
      const maxRadius = rect.width * 0.43;
      const distance = Math.hypot(this.cursorX, this.cursorY);
      if (distance > maxRadius) {
        const scale = maxRadius / distance;
        this.cursorX *= scale;
        this.cursorY *= scale;
      }
    } else {
      this.cursorX = x - rect.left - rect.width / 2;
      this.cursorY = y - rect.top - rect.height / 2;
      const maxRadius = rect.width * 0.43;
      const distance = Math.hypot(this.cursorX, this.cursorY);
      if (distance > maxRadius) {
        const scale = maxRadius / distance;
        this.cursorX *= scale;
        this.cursorY *= scale;
      }
    }

    if (Math.hypot(this.cursorX, this.cursorY) < rect.width * (INNER_RADIUS / 100)) return;

    const angle = Math.atan2(this.cursorY, this.cursorX);
    const segment = (Math.PI * 2) / this.choices.length;
    const offset = (angle + Math.PI / 2 + Math.PI * 2) % (Math.PI * 2);
    const index = Math.floor((offset + segment / 2) / segment) % this.choices.length;
    this.select(index, false);
  }

  private moveCursorToSelection(): void {
    const rect = this.shell.getBoundingClientRect();
    if (!rect.width || this.choices.length === 0) return;
    const angle = -Math.PI / 2 + (this.selectedIndex * Math.PI * 2) / this.choices.length;
    const radius = rect.width * (CENTER_RADIUS / 100);
    this.cursorX = Math.cos(angle) * radius;
    this.cursorY = Math.sin(angle) * radius;
  }

  private confirm(): void {
    if (!this.open) return;
    const selected = this.choices[this.selectedIndex]?.choice;
    if (!selected) return;
    if (this.onPickFighter(selected.id)) this.close();
    else this.status.textContent = 'Could not save your fighter choice.';
  }

  private renderSelection(): void {
    const selected = this.choices[this.selectedIndex];
    if (!selected?.choice) return;
    this.selectedName.textContent = selected.choice.name;
    this.root.style.setProperty('--wheel-accent', selected.choice.accent);
    this.root.style.setProperty('--wheel-accent2', selected.choice.accent2);
    this.choices.forEach((entry, index) => {
      const choice = entry.choice;
      const isSelected = !!choice && index === this.selectedIndex;
      const isActive = choice?.id === this.currentId;
      entry.button.classList.toggle('is-selected', isSelected);
      entry.button.classList.toggle('is-active', isActive);
      if (choice) {
        entry.button.setAttribute('aria-selected', String(isSelected));
        entry.button.setAttribute('aria-label', `${choice.name}${isActive ? ', current fighter' : ''}`);
      }
      if (entry.active) entry.active.hidden = !isActive;
    });
  }
}

function sectorClip(index: number, count: number): string {
  const span = (Math.PI * 2) / count;
  const center = -Math.PI / 2 + index * span;
  const gap = Math.min(Math.PI / 90, span * 0.08);
  const start = center - span / 2 + gap;
  const end = center + span / 2 - gap;
  const points: string[] = [];

  for (let step = 0; step <= ARC_STEPS; step++) {
    points.push(pointOnCircle(start + ((end - start) * step) / ARC_STEPS, OUTER_RADIUS));
  }
  for (let step = ARC_STEPS; step >= 0; step--) {
    points.push(pointOnCircle(start + ((end - start) * step) / ARC_STEPS, INNER_RADIUS));
  }
  return `polygon(${points.join(', ')})`;
}

function pointOnCircle(angle: number, radius: number): string {
  const x = 50 + radius * Math.cos(angle);
  const y = 50 + radius * Math.sin(angle);
  return `${x.toFixed(2)}% ${y.toFixed(2)}%`;
}
