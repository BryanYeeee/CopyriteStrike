// A combatant's card: portrait, tag, name, lap meter and status chips (docs/gui.md §6).
import type { RosterEntry } from '../core/roster';
import { DangerMeter } from './DangerMeter';
import { edgeDecor, panelDecor, portraitDecor } from './decor';
import './fighterCard.css';

export class FighterCard {
  readonly element = document.createElement('div');
  readonly meter: DangerMeter;
  private readonly chips = document.createElement('div');
  private readonly tags: string[] = [];
  private listed = '';

  /** The `right` side is the same card mirrored. */
  constructor(readonly source: RosterEntry, side: 'left' | 'right', lap: () => number) {
    this.element.className = `gh-card gh-${side}${source.local ? ' gh-local' : ''}`;
    this.element.style.setProperty('--accent', source.ui.accent);
    this.element.style.setProperty('--accent2', source.ui.accent2);
    this.meter = new DangerMeter(this.element, lap);

    const body = document.createElement('div');
    body.className = 'gh-card-body';
    const title = document.createElement('div');
    title.className = 'gh-card-title';
    const tag = document.createElement('span');
    tag.className = 'gh-chip gh-tag';
    tag.textContent = source.tag;
    const name = document.createElement('b');
    name.className = 'gh-name gh-numeral';
    name.textContent = source.name;
    title.append(tag, name);
    const foot = document.createElement('div');
    foot.className = 'gh-card-foot';
    const underline = document.createElement('i');
    underline.className = 'gh-underline';
    foot.append(underline, this.meter.number);
    this.chips.className = 'gh-status';
    body.append(title, this.meter.bar, foot, this.chips);
    const plate = document.createElement('i');
    plate.className = 'gh-plate';
    const face = document.createElement('i');
    face.append(...panelDecor(source.ui.decor, 'gh-on-plate'));
    plate.append(face);
    this.element.append(plate, portraitFrame(source), body, ...edgeDecor(source.ui.decor));
    this.update();
  }

  /** Call at the HUD rate; writes only what changed. */
  update(): void {
    this.meter.set(this.source.percent());
    this.source.status(this.tags);
    const listed = this.tags.join('|');
    if (listed === this.listed) return;
    this.listed = listed;
    this.chips.replaceChildren(...this.tags.map((text) => {
      const chip = document.createElement('span');
      chip.className = 'gh-chip';
      chip.textContent = text;
      return chip;
    }));
  }
}

/** The snapshot in a slanted frame; the name's first letter if there is none. */
function portraitFrame({ name, portrait, ui }: RosterEntry): HTMLElement {
  const frame = document.createElement('div');
  frame.className = 'gh-portrait';
  const inside = document.createElement('div');
  if (ui.portrait.background) inside.style.setProperty('--accent', ui.portrait.background);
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
  frame.append(inside, ...portraitDecor(ui.decor));
  return frame;
}
