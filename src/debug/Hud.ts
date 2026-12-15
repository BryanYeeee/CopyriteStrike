// The F2 debug panel (top right) and its readout, written at 10 Hz.
import { HUD_INTERVAL } from '../core/constants';
import type { GameLoop } from '../core/GameLoop';
import './hud.css';

export class Hud {
  /** The glass panel; the speed graph goes in below the readout. */
  readonly panel = document.createElement('section');
  private readonly element = document.createElement('div');
  private elapsed = 0;
  private frames = 0;
  private ticks = 0;

  constructor(
    parent: HTMLElement,
    private readonly settings: { readonly showHud: boolean },
    /** Temporary extra line (T3's input readout). */
    private readonly extra: () => string,
  ) {
    const header = document.createElement('header');
    header.textContent = 'Debug · F2';
    this.panel.className = 'debug-panel gh-glass';
    this.panel.hidden = true;
    this.element.className = 'hud';
    this.panel.append(header, this.element);
    parent.append(this.panel);
  }

  /** Call once per rendered frame. */
  update(frameDt: number, stats: GameLoop['stats']): void {
    const show = this.settings.showHud;
    if (this.panel.hidden === show) {
      this.panel.hidden = !show;
      this.elapsed = this.frames = this.ticks = 0;
    }
    if (!show) return;

    this.elapsed += frameDt;
    this.frames++;
    this.ticks += stats.ticks;
    if (this.elapsed < HUD_INTERVAL - 1e-6) return;

    const fps = this.frames / this.elapsed;
    const ms = (1000 * this.elapsed) / this.frames;
    const ticksPerFrame = this.ticks / this.frames;
    this.element.textContent =
      `FPS ${fps.toFixed(0)} (${ms.toFixed(1)} ms) · ticks/frame ${ticksPerFrame.toFixed(1)}` +
      ` · dropped ${stats.dropped}\n${this.extra()}`;
    this.elapsed = this.frames = this.ticks = 0;
  }
}
