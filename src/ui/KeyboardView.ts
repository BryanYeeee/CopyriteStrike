// The keys as a physical cluster, lit while held (docs/gui.md §12).
import type { HudDecor } from '../fighters/types';
import type { ActionId } from '../input/actions';
import type { HintAction } from '../movement/types';
import { panelDecor } from './decor';
import './keyboard.css';

export interface KeyboardSource {
  /** The name of the key bound to an action. */
  label(action: ActionId): string;
  held(action: ActionId): boolean;
  /** What Shift or Ctrl does right now. */
  hint(action: HintAction): string;
  /** Jumps to draw on Space while a profile changes the count; null otherwise. */
  pips(): Readonly<{ left: number; total: number }> | null;
  /** A 0..1 reserve drawn under Space; null for none. */
  meter?(): number | null;
}

/** W above S, then Space, then Shift beside Ctrl. */
const ROWS: ActionId[][] = [
  ['move.forward'],
  ['move.left', 'move.back', 'move.right'],
  ['jump'],
  ['sprintDodge', 'slide'],
];

interface Cap {
  action: ActionId;
  element: HTMLElement;
  lit: boolean;
}

interface Caption {
  action: HintAction;
  element: HTMLElement;
  text: string;
}

export class KeyboardView {
  readonly element = document.createElement('div');
  private readonly caps: Cap[] = [];
  private readonly captions: Caption[] = [];
  private pips: HTMLElement | null = null;
  private pipKey = '';
  private bar: HTMLElement | null = null;
  private barShown = -1;

  constructor(private readonly source: KeyboardSource, private readonly decor: HudDecor | null) {
    this.element.className = 'gh-keyboard';
    for (const actions of ROWS) {
      const row = document.createElement('div');
      for (const action of actions) row.append(this.cap(action));
      this.element.append(row);
    }
    this.update();
  }

  /** Every render frame; writes only when a key goes down or up. */
  frame(): void {
    for (const cap of this.caps) {
      const lit = this.source.held(cap.action);
      if (lit === cap.lit) continue;
      cap.lit = lit;
      cap.element.classList.toggle('gh-held', lit);
    }
  }

  /** At the HUD rate: the captions that follow context. */
  update(): void {
    for (const caption of this.captions) {
      const text = this.source.hint(caption.action);
      if (text !== caption.text) caption.text = caption.element.textContent = text;
    }
    this.updatePips();
    this.updateMeter();
  }

  private updateMeter(): void {
    if (!this.bar) return;
    const share = this.source.meter?.() ?? null;
    const percent = share === null ? -1 : Math.round(share * 100);
    if (percent === this.barShown) return;
    this.barShown = percent;
    this.bar.hidden = percent < 0;
    if (percent >= 0) this.bar.style.setProperty('--share', `${percent}%`);
  }

  /** Small dots inside Space, one per jump, lit for those left. Written on change. */
  private updatePips(): void {
    const pips = this.pips;
    if (!pips) return;
    const now = this.source.pips();
    const endless = !!now && !Number.isFinite(now.total);
    const key = endless ? '∞' : now ? `${now.left}/${now.total}` : '';
    if (key === this.pipKey) return;
    if (endless) {
      pips.replaceChildren(Object.assign(document.createElement('b'), { textContent: '∞' }));
      pips.hidden = false;
      this.pipKey = key;
      return;
    }
    if (pips.querySelector('b')) pips.replaceChildren();
    const total = now?.total ?? 0;
    if (pips.childElementCount !== total) {
      pips.replaceChildren(...Array.from({ length: total }, () => document.createElement('i')));
    }
    for (let i = 0; i < total; i++) pips.children[i]!.classList.toggle('gh-lit', i < now!.left);
    pips.hidden = total === 0;
    this.pipKey = key;
  }

  private cap(action: ActionId): HTMLElement {
    const element = document.createElement('kbd');
    element.className = 'gh-key';
    element.dataset.action = action;
    const label = document.createElement('span');
    label.textContent = this.source.label(action);
    element.append(label);
    // The long keys carry a web.
    if (ROWS.findIndex((row) => row.includes(action)) > 1) {
      element.prepend(...panelDecor(this.decor, 'gh-on-key'));
    }
    if (action === 'jump') {
      element.classList.add('gh-key-space');
      this.pips = document.createElement('div');
      this.pips.className = 'gh-pips';
      this.pips.hidden = true;
      element.append(this.pips);
      this.bar = document.createElement('div');
      this.bar.className = 'gh-meter';
      this.bar.hidden = true;
      element.append(this.bar);
      const small = document.createElement('small');
      element.append(small);
      this.captions.push({ action: 'jump', element: small, text: '' });
    }
    if (action === 'sprintDodge' || action === 'slide') {
      element.classList.add('gh-key-wide');
      const small = document.createElement('small');
      element.append(small);
      this.captions.push({ action, element: small, text: '' });
    }
    this.caps.push({ action, element, lit: false });
    return element;
  }
}
