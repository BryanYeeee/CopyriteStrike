// Fills the HUD's decor slots from a fighter's theme (docs/gui.md §3). The only code that puts
// theme SVG into the DOM, once, at construction. A null theme draws nothing.
import type { HudDecor } from '../fighters/types';
import './decor.css';

const VIEW_BOXES: Record<Exclude<keyof HudDecor, 'bold'>, string> = {
  corner: '0 0 220 220',
  edge: '0 0 100 8',
  node: '0 0 14 14',
  panel: '0 0 100 100',
  portraitFrame: '0 0 100 100',
  meterCap: '0 0 64 40',
};

function piece(decor: HudDecor, slot: Exclude<keyof HudDecor, 'bold'>, extra = ''): HTMLElement {
  const element = document.createElement('i');
  element.className = `gh-decor gh-decor-${slot} ${extra}`.trim();
  const stretch = slot === 'edge' ? ' preserveAspectRatio="none"' : '';
  element.innerHTML = `<svg viewBox="${VIEW_BOXES[slot]}"${stretch}>${decor[slot]}</svg>`;
  return element;
}

/** A web in each screen corner: top left, bottom right, then the two smaller ones. */
export function cornerDecor(decor: HudDecor | null): HTMLElement[] {
  if (!decor) return [];
  return ['gh-tl', 'gh-br', 'gh-tr', 'gh-bl'].map((at) => piece(decor, 'corner', at));
}

/** A web in the corner of a panel or a key; `at` says which. */
export function panelDecor(decor: HudDecor | null, at: string): HTMLElement[] {
  return decor ? [piece(decor, 'panel', at)] : [];
}

export function portraitDecor(decor: HudDecor | null): HTMLElement[] {
  return decor ? [piece(decor, 'portraitFrame')] : [];
}

/** A strip along a panel's top, with a node at its far end. */
export function edgeDecor(decor: HudDecor | null): HTMLElement[] {
  return decor ? [piece(decor, 'edge'), piece(decor, 'node', 'gh-edge-node')] : [];
}

/** At both meter tips: a cap, and a hairline running out along the bottom to a node. */
export function meterDecor(decor: HudDecor | null): HTMLElement[] {
  if (!decor) return [];
  return ['gh-tip-left', 'gh-tip-right'].flatMap((side) => {
    const hairline = document.createElement('i');
    hairline.className = `gh-decor gh-hairline ${side}`;
    return [piece(decor, 'meterCap', side), hairline, piece(decor, 'node', `gh-tip-node ${side}`)];
  });
}
