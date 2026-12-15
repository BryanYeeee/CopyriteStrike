// Bottom-right slots with a key, a name and a cooldown sweep from each module's status().
import type { AbilityStatus } from '../fighters/types';

export const BAR_SLOTS = ['primary', 'secondary', 'd1', 'd2', 'd3', 'd4'] as const;

export interface SlotSource {
  readonly key: string;
  /** Null until an ability fills the slot. */
  status(): Readonly<AbilityStatus> | null;
}

interface Slot {
  source: SlotSource;
  element: HTMLElement;
  name: HTMLElement;
  sweep: HTMLElement;
  /** What was last written. */
  label: string | null;
  degrees: number;
  active: boolean;
}

export class AbilityBar {
  readonly element = document.createElement('div');
  private readonly slots: Slot[];

  constructor(sources: SlotSource[]) {
    this.element.className = 'gh-abilities';
    this.slots = sources.map((source) => {
      const element = document.createElement('div');
      element.className = 'gh-slot gh-empty';
      const sweep = document.createElement('i');
      const key = document.createElement('kbd');
      key.textContent = source.key;
      const name = document.createElement('span');
      name.textContent = '—';
      element.append(sweep, key, name);
      this.element.append(element);
      return { source, element, name, sweep, label: null, degrees: 0, active: false };
    });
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
      slot.degrees = degrees;
      slot.sweep.style.background =
        `conic-gradient(rgba(8, 10, 18, 0.75) ${degrees}deg, transparent 0)`;
    }
  }
}
