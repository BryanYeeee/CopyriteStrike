// The ability slots: icon, key, name, cooldown sweep and ready flash (docs/gui.md §13).
import type { AbilityStatus, HudDecor } from '../fighters/types';
import { edgeDecor, panelDecor } from './decor';
import './abilityTray.css';

export interface TraySlot {
  readonly key: string;
  /** SVG shapes in a 24×24 box. */
  readonly icon: string | null;
  /** Null until an ability fills the slot. */
  status(): Readonly<AbilityStatus> | null;
}

interface Slot {
  source: TraySlot;
  element: HTMLElement;
  square: HTMLElement;
  name: HTMLElement;
  sweep: HTMLElement;
  /** What was last written. */
  label: string | null;
  degrees: number;
  active: boolean;
}

export class AbilityTray {
  readonly element = document.createElement('div');
  private readonly slots: Slot[];

  constructor(sources: TraySlot[], decor: HudDecor | null) {
    this.element.className = 'gh-tray';
    this.element.append(...panelDecor(decor, 'gh-on-tray'));
    this.slots = sources.map((source) => {
      const element = document.createElement('div');
      element.className = 'gh-ability gh-empty';
      const square = document.createElement('div');
      square.className = 'gh-slot';
      if (source.icon) {
        square.innerHTML = `<svg viewBox="0 0 24 24" width="32" height="32">${source.icon}</svg>`;
      }
      const sweep = document.createElement('i');
      const key = document.createElement('kbd');
      key.className = 'gh-minikey';
      key.textContent = source.key;
      square.append(sweep, key);
      const name = document.createElement('span');
      name.textContent = '—';
      element.append(square, name);
      this.element.append(element);
      return { source, element, square, name, sweep, label: null, degrees: 0, active: false };
    });
    this.element.append(...edgeDecor(decor));
    this.update();
  }

  /** Call at the HUD rate; writes only what changed. */
  update(): void {
    for (const slot of this.slots) {
      const status = slot.source.status();
      if (!status) continue;
      if (status.label !== slot.label) {
        slot.label = slot.name.textContent = status.label;
        slot.element.classList.remove('gh-empty');
      }
      if (status.active !== slot.active) {
        slot.active = status.active;
        slot.element.classList.toggle('gh-active', status.active);
      }
      const degrees = Math.round(status.cooldown * 360);
      if (degrees === slot.degrees) continue;
      if (degrees === 0) flashReady(slot.square);
      slot.degrees = degrees;
      slot.sweep.style.background =
        `conic-gradient(rgba(8, 10, 18, 0.75) ${degrees}deg, transparent 0)`;
    }
  }
}

function flashReady(square: HTMLElement): void {
  square.animate(
    [
      { outline: '2px solid #fff', outlineOffset: '0px' },
      { outline: '2px solid transparent', outlineOffset: '7px' },
    ],
    { duration: 350, easing: 'ease-out' },
  );
}
