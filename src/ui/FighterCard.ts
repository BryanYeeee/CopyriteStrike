// An opponent's card: portrait, name, danger bar and percent (docs/gui.md §3).
import { DangerMeter } from './DangerMeter';
import './fighterCard.css';

export interface CardSource {
  /** The combatant id that hits name. */
  readonly id: string;
  readonly name: string;
  readonly accent: string;
  /** A data URL, or null when the snapshot failed. */
  readonly portrait: string | null;
  percent(): number;
}

export class FighterCard {
  readonly element = document.createElement('div');
  readonly meter: DangerMeter;

  constructor(readonly source: CardSource, full: () => number) {
    this.element.className = 'gh-card';
    this.element.style.setProperty('--accent', source.accent);
    this.meter = new DangerMeter(this.element, full);

    const body = document.createElement('div');
    body.className = 'gh-card-body';
    const name = document.createElement('b');
    name.className = 'gh-name gh-numeral';
    name.textContent = source.name;
    const foot = document.createElement('div');
    foot.className = 'gh-card-foot';
    const underline = document.createElement('i');
    underline.className = 'gh-underline';
    foot.append(underline, this.meter.number);
    body.append(name, this.meter.bar, foot);
    this.element.append(portraitFrame(source), body);
    this.meter.set(source.percent());
  }
}

/** The snapshot in a slanted frame; the name's first letter if there is none. */
function portraitFrame({ name, portrait }: CardSource): HTMLElement {
  const frame = document.createElement('div');
  frame.className = 'gh-portrait';
  const inside = document.createElement('div');
  if (portrait) {
    const image = document.createElement('img');
    image.src = portrait;
    image.alt = '';
    inside.append(image);
  } else {
    const letter = document.createElement('span');
    letter.className = 'gh-numeral';
    letter.textContent = name.charAt(0);
    inside.append(letter);
  }
  frame.append(inside);
  return frame;
}
