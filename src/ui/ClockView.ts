// The clock in its chevron bracket at the top centre (docs/gui.md §7).
import { clockText } from './clockText';
import './clockView.css';

/**
 * A thin line at mid-height that bends down under a dark slanted panel and back up. The arms
 * fade out past the element's box, so they take no room in the layout.
 */
const FRAME = `<svg viewBox="0 0 232 66" width="232" height="66">
  <defs>
    <linearGradient id="gh-arm-left" gradientUnits="userSpaceOnUse" x1="-125" x2="0">
      <stop offset="0" stop-color="#fff" stop-opacity="0"/>
      <stop offset="0.6" stop-color="#fff" stop-opacity="0.9"/>
    </linearGradient>
    <linearGradient id="gh-arm-right" gradientUnits="userSpaceOnUse" x1="357" x2="232">
      <stop offset="0" stop-color="#fff" stop-opacity="0"/>
      <stop offset="0.6" stop-color="#fff" stop-opacity="0.9"/>
    </linearGradient>
  </defs>
  <path class="gh-clock-panel" d="M16 4 H216 L232 28 L189 62 H43 L0 28 Z"/>
  <path class="gh-clock-edge" d="M26 4 H109 L116 1 L123 4 H206 M109 62 L116 66 L123 62"/>
  <path class="gh-clock-stripe" d="M35 49 L46 58 H186 L197 49"/>
  <path class="gh-clock-line" d="M0 28 L43 62 H189 L232 28"/>
  <path class="gh-clock-arm" stroke="url(#gh-arm-left)" d="M-125 28 H0"/>
  <path class="gh-clock-arm" stroke="url(#gh-arm-right)" d="M232 28 H357"/>
</svg>`;

export class ClockView {
  readonly element = document.createElement('div');
  private readonly time = document.createElement('b');
  private shown = '';
  private readonly caption = document.createElement('span');
  private count = 0;
  private zone = 0;

  constructor() {
    this.element.className = 'gh-clock';
    this.element.innerHTML = FRAME;
    this.time.className = 'gh-clock-time gh-numeral';
    const caption = this.caption;
    caption.className = 'gh-clock-caption';
    caption.textContent = 'Training';
    this.element.append(this.time, caption);
    this.setTime(0);
  }

  setHorde(count: number, zone = 0): void {
    if (count === this.count && zone === this.zone) return;
    this.count = count;
    this.zone = zone;
    const label = zone ? `Zone ${String(zone).padStart(2, '0')}` : 'Horde';
    this.caption.textContent = count ? `${label} · ${count.toLocaleString()}` : zone ? 'Arena clear' : 'Training';
  }

  /** Writes only when the displayed second changes. */
  setTime(seconds: number): void {
    const text = clockText(seconds);
    if (text === this.shown) return;
    this.shown = this.time.textContent = text;
  }
}
