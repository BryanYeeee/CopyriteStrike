// A live mouse: buttons lit while held, each side captioned with what it does (docs/gui.md §13).
import type { AbilityStatus, HudDecor } from '../fighters/types';
import type { ActionId } from '../input/actions';
import { panelDecor } from './decor';
import './mouseView.css';

type MouseSlot = 'primary' | 'secondary';

export interface MouseSource {
  held(action: ActionId): boolean;
  /** The keyboard key that does the same. */
  alternate(action: ActionId): string;
  status(slot: MouseSlot): Readonly<AbilityStatus> | null;
  /** The module's own icon for this button (SVG shapes in 24×24), if it has one. */
  icon?(slot: MouseSlot): string | null;
}

const BUTTONS: ActionId[] = ['ability.primary', 'ability.secondary', 'ability.tertiary'];

/** Left button, right button, wheel, in the order of BUTTONS, over the body. */
const SVG = `<svg viewBox="0 0 84 124" width="84" height="124">
  <path d="M3 58h78v25c0 22-17 39-39 39S3 105 3 83z"/>
  <path data-button d="M40 2C19 3 3 20 3 42v12h37z"/>
  <path data-button d="M44 2c21 1 37 18 37 40v12H44z"/>
  <rect data-button x="35" y="13" width="14" height="28" rx="7"/>
</svg>`;

interface Caption {
  slot: MouseSlot;
  element: HTMLElement;
  name: HTMLElement;
  text: string;
  cooling: boolean;
  label: HTMLElement;
  icon: HTMLElement;
  shapes: string;
  tint: string;
  progress: HTMLProgressElement;
}

export class MouseView {
  readonly element = document.createElement('div');
  private readonly buttons: { action: ActionId; element: Element; lit: boolean }[];
  private readonly captions: Caption[];

  constructor(private readonly source: MouseSource, decor: HudDecor | null) {
    this.element.className = 'gh-mouse';
    this.element.innerHTML = SVG;
    this.buttons = [...this.element.querySelectorAll('[data-button]')].map(
      (element, i) => ({ action: BUTTONS[i]!, element, lit: false }),
    );
    this.captions = [this.caption('primary'), this.caption('secondary')];
    this.element.prepend(this.captions[0]!.element);
    this.element.append(this.captions[1]!.element, ...panelDecor(decor, 'gh-on-mouse'));
    this.update();
  }

  /** Every render frame; writes only when a button goes down or up. */
  frame(): void {
    for (const button of this.buttons) {
      const lit = this.source.held(button.action);
      if (lit === button.lit) continue;
      button.lit = lit;
      button.element.classList.toggle('gh-held', lit);
    }
  }

  /** At the HUD rate: what each button does now, dimmed while cooling down. */
  update(): void {
    for (const caption of this.captions) {
      const status = this.source.status(caption.slot);
      const text = status?.label ?? '';
      const cooling = !!status && status.cooldown > 0;
      if (text !== caption.text) caption.text = caption.label.textContent = text;
      const shapes = status?.icon ?? this.source.icon?.(caption.slot) ?? '';
      if (shapes !== caption.shapes) {
        caption.shapes = shapes;
        caption.icon.innerHTML = shapes ? `<svg viewBox="0 0 24 24" width="18" height="18">${shapes}</svg>` : '';
        caption.icon.hidden = !shapes;
      }
      const progress = status?.progress;
      if (caption.progress.hidden !== (progress === undefined)) caption.progress.hidden = progress === undefined;
      if (progress !== undefined && caption.progress.value !== progress) caption.progress.value = progress;
      const tint = status?.tint ?? '';
      if (tint !== caption.tint) {
        caption.tint = tint;
        const style = this.buttons[caption.slot === 'primary' ? 0 : 1]!.element as SVGElement;
        for (const target of [caption.element, style]) {
          if (tint) target.style.setProperty('--tint', tint);
          else target.style.removeProperty('--tint');
        }
      }
      if (cooling === caption.cooling) continue;
      caption.cooling = cooling;
      caption.element.classList.toggle('gh-cooling', cooling);
    }
  }

  private caption(slot: MouseSlot): Caption {
    const element = document.createElement('div');
    element.className = 'gh-mouse-caption';
    const name = document.createElement('b');
    const icon = document.createElement('span');
    icon.className = 'gh-cap-icon';
    icon.hidden = true;
    const key = document.createElement('kbd');
    key.className = 'gh-minikey';
    key.textContent = this.source.alternate(`ability.${slot}`);
    const label = document.createElement('span');
    name.append(icon, label);
    const progress = document.createElement('progress');
    progress.className = 'gh-mouse-progress';
    progress.max = 1;
    progress.hidden = true;
    progress.setAttribute('aria-label', `${slot} ability charge`);
    element.append(name, key, progress);
    return { slot, element, name, text: '', cooling: false, label, icon, shapes: '', tint: '', progress };
  }
}
