// Fills the HUD's decor slots from a fighter's theme (docs/gui.md §3). The only code that puts
// theme SVG into the DOM, once, at construction. A null theme draws nothing.
import type { HudDecor } from '../fighters/types';
import './decor.css';

const VIEW_BOXES: Record<keyof HudDecor, string> = {
  corner: '0 0 220 220',
  edge: '0 0 100 8',
  node: '0 0 14 14',
  portraitFrame: '0 0 100 100',
  meterCap: '0 0 64 40',
};

function piece(decor: HudDecor, slot: keyof HudDecor, extra = ''): HTMLElement {
  const element = document.createElement('i');
  element.className = `gh-decor gh-decor-${slot} ${extra}`.trim();
  const stretch = slot === 'edge' ? ' preserveAspectRatio="none"' : '';
  element.innerHTML = `<svg viewBox="${VIEW_BOXES[slot]}"${stretch}>${decor[slot]}</svg>`;
  return element;
}

/** Webs in the top-left and bottom-right screen corners. */
export function cornerDecor(decor: HudDecor | null): HTMLElement[] {
  return decor ? [piece(decor, 'corner', 'gh-near'), piece(decor, 'corner', 'gh-far')] : [];
}

export function portraitDecor(decor: HudDecor | null): HTMLElement[] {
  return decor ? [piece(decor, 'portraitFrame')] : [];
}

/** A hairline along a panel's top, with a node at its far end. */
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
