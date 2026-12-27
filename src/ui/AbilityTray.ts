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
  icon: HTMLElement;
  shapes: string;
  timer: HTMLElement;
  ring: SVGCircleElement;
  hold: HTMLElement;
  tint: string;
  sub: HTMLElement;
  subShapes: string;
  charge: HTMLProgressElement;
  /** The timer at its first reading, for the ring. */
  timerStart: number;
  timerShown: string;
  /** What was last written. */
  label: string | null;
  degrees: number;
  active: boolean;
  urgent: boolean;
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
      const icon = document.createElement('div');
      icon.className = 'gh-icon';
      const shapes = source.icon ?? '';
      icon.innerHTML = iconSvg(shapes);
      const timer = document.createElement('b');
      timer.className = 'gh-timer';
      timer.hidden = true;
      const ringBox = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      ringBox.setAttribute('viewBox', '0 0 64 64');
      ringBox.setAttribute('class', 'gh-ring');
      const ring = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      ring.setAttribute('cx', '32');
      ring.setAttribute('cy', '32');
      ring.setAttribute('r', String(RING_RADIUS));
      ring.setAttribute('stroke-dasharray', String(RING_LENGTH));
      ringBox.append(ring);
      ringBox.style.display = 'none';
      const hold = document.createElement('small');
      hold.className = 'gh-hold';
      hold.textContent = 'HOLD';
      hold.hidden = true;
      const sweep = document.createElement('i');
      const key = document.createElement('kbd');
      key.className = 'gh-minikey';
      key.textContent = source.key;
      const sub = document.createElement('div');
      sub.className = 'gh-sub';
      sub.hidden = true;
      const charge = document.createElement('progress');
      charge.className = 'gh-charge';
      charge.max = 1;
      charge.hidden = true;
      square.append(icon, ringBox, timer, sweep, key, hold, sub, charge);
      const name = document.createElement('span');
      name.textContent = '—';
      element.append(square, name);
      this.element.append(element);
      return {
        source, element, square, name, sweep, icon, shapes, timer, ring, hold, tint: '', sub, subShapes: '', charge,
        timerStart: 0, timerShown: '', label: null, degrees: 0, active: false, urgent: false,
      };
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
      this.updateIndicators(slot, status);
      const degrees = Math.round(status.cooldown * 360);
      if (degrees === slot.degrees) continue;
      if (degrees === 0) flashReady(slot.square);
      slot.degrees = degrees;
      slot.sweep.style.background =
        `conic-gradient(rgba(8, 10, 18, 0.75) ${degrees}deg, transparent 0)`;
    }
  }

  /** Icon swap, tint, timer with its ring, and the HOLD badge; each written only on change. */
  private updateIndicators(slot: Slot, status: Readonly<AbilityStatus>): void {
    const shapes = status.icon ?? slot.source.icon ?? '';
    if (shapes !== slot.shapes) {
      swapIcon(slot, shapes);
      slot.shapes = shapes;
    }
    const tint = status.tint ?? '';
    if (tint !== slot.tint) {
      const changed = slot.tint !== '' && tint !== '';
      slot.tint = tint;
      if (changed) swapIcon(slot, shapes);
      if (tint) slot.square.style.setProperty('--tint', tint);
      else slot.square.style.removeProperty('--tint');
    }
    const sub = status.sub ?? '';
    if (sub !== slot.subShapes) {
      slot.subShapes = sub;
      slot.sub.innerHTML = iconSvg(sub);
      slot.sub.hidden = !sub;
    }
    const urgent = !!status.urgent;
    if (urgent !== slot.urgent) {
      slot.urgent = urgent;
      slot.element.classList.toggle('gh-urgent', urgent);
    }
    const { progress } = status;
    if (slot.charge.hidden !== (progress === undefined)) slot.charge.hidden = progress === undefined;
    if (progress !== undefined && slot.charge.value !== progress) slot.charge.value = progress;
    const running = status.timer !== undefined && status.timer > 0;
    const digits = running ? String(Math.ceil(status.timer!)) : '';
    if (running && slot.timerStart === 0) slot.timerStart = status.timer!;
    if (!running) slot.timerStart = 0;
    if (digits !== slot.timerShown) {
      slot.timerShown = slot.timer.textContent = digits;
      slot.timer.hidden = !running;
      (slot.ring.parentNode as SVGElement).style.display = running ? '' : 'none';
    }
    if (running) {
      const share = Math.min(1, status.timer! / slot.timerStart);
      slot.ring.setAttribute('stroke-dashoffset', (RING_LENGTH * (1 - share)).toFixed(1));
    }
    const hold = !!status.hold;
    if (slot.hold.hidden === hold) slot.hold.hidden = !hold;
  }
}

/** The old icon scales out as the new one scales in, with an outline pulse. */
function swapIcon(slot: Slot, shapes: string): void {
  const old = slot.icon.cloneNode(true) as HTMLElement;
  old.classList.add('gh-icon-old');
  slot.square.append(old);
  old.animate(
    [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(1.8)', opacity: 0 }],
    { duration: 300, easing: 'ease-out' },
  ).onfinish = () => old.remove();
  slot.icon.innerHTML = iconSvg(shapes);
  slot.icon.animate(
    [{ transform: 'scale(0.3)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }],
    { duration: 300, easing: 'ease-out' },
  );
  slot.square.animate(
    [
      { outline: '2px solid var(--tint, #fff)', outlineOffset: '0px' },
      { outline: '2px solid transparent', outlineOffset: '8px' },
    ],
    { duration: 300, easing: 'ease-out' },
  );
}

const RING_RADIUS = 28;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

const iconSvg = (shapes: string): string =>
  shapes ? `<svg viewBox="0 0 24 24" width="32" height="32">${shapes}</svg>` : '';

function flashReady(square: HTMLElement): void {
  square.animate(
    [
      { outline: '2px solid #fff', outlineOffset: '0px' },
      { outline: '2px solid transparent', outlineOffset: '7px' },
    ],
    { duration: 350, easing: 'ease-out' },
  );
}
