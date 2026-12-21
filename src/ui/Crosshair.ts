// The reticle: four ticks and a ring, spread and orange while it rests on someone.
import './crosshair.css';

/** Art, not tuning: a tick from 10 to 26 px out, widest near its pointed outer end. */
const TICK = 'M0-26 2.2-20 1.4-10H-1.4L-2.2-20Z';
const SVG = `<svg viewBox="-32 -32 64 64" width="64" height="64">
  <circle r="13" class="gh-ring-faint"/>
  <g class="gh-tick-up"><path d="${TICK}"/></g>
  <g class="gh-tick-down"><path d="${TICK}" transform="rotate(180)"/></g>
  <g class="gh-tick-left"><path d="${TICK}" transform="rotate(-90)"/></g>
  <g class="gh-tick-right"><path d="${TICK}" transform="rotate(90)"/></g>
  <circle r="3.5" class="gh-ring-outline"/>
  <circle r="3.5" class="gh-ring"/>
</svg>`;

export class Crosshair {
  readonly element = document.createElement('div');
  private targeted = false;
  private readonly line = document.createElement('div');
  private shown = '';

  constructor() {
    this.element.className = 'gh-crosshair';
    this.element.innerHTML = SVG;
    this.line.className = 'gh-note';
    this.element.append(this.line);
  }

  note(text: string): void {
    if (text !== this.shown) this.line.textContent = this.shown = text;
  }

  /** Writes only when the state flips. */
  set(onTarget: boolean): void {
    if (onTarget === this.targeted) return;
    this.targeted = onTarget;
    this.element.classList.toggle('gh-on-target', onTarget);
  }
}
