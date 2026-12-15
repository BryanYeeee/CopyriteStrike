// The local player's meter: a big percent over a wide bar, with the theme's caps (docs/gui.md §7).
import type { RosterEntry } from '../core/roster';
import { DangerMeter } from './DangerMeter';
import { meterDecor, panelDecor } from './decor';
import './playerMeter.css';

export class PlayerMeter {
  readonly element = document.createElement('div');
  readonly meter: DangerMeter;

  constructor(readonly source: RosterEntry, lap: () => number) {
    this.element.className = 'gh-player';
    this.element.style.setProperty('--accent', source.ui.accent);
    this.element.style.setProperty('--accent2', source.ui.accent2);
    this.meter = new DangerMeter(this.element, lap);

    this.meter.track.append(...panelDecor(source.ui.decor, 'gh-on-meter'));

    const row = document.createElement('div');
    row.className = 'gh-player-row';
    row.append(this.meter.bar, ...meterDecor(source.ui.decor));
    this.element.append(this.meter.number, row);
    this.update();
  }

  /** Call at the HUD rate; writes only what changed. */
  update(): void {
    this.meter.set(this.source.percent());
  }
}
