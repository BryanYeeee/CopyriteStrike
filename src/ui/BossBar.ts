// The Basilisk's bar under the clock: a pip for each armour ring, then its head's health.
// Writes the DOM only on change.
import './bossBar.css';

export interface BossStatus {
  readonly name: string;
  /** What each ring has left, 0–1. */
  rings: number[];
  /** What the head has left, 0–1. */
  head: number;
  shielded: boolean;
}

export class BossBar {
  readonly element = document.createElement('div');
  private readonly name = document.createElement('b');
  private readonly pips = document.createElement('div');
  private readonly fill = document.createElement('i');
  private readonly hint = document.createElement('span');
  private shown = '';

  constructor() {
    this.element.className = 'gh-boss';
    this.element.hidden = true;
    this.pips.className = 'gh-boss-rings';
    const bar = document.createElement('div');
    bar.className = 'gh-boss-head';
    bar.append(this.fill);
    this.element.append(this.name, this.pips, bar, this.hint);
  }

  set(boss: BossStatus | null): void {
    const key = boss ? `${boss.shielded}|${boss.head.toFixed(3)}|${boss.rings.map((r) => r.toFixed(2)).join()}` : '';
    if (key === this.shown) return;
    this.shown = key;
    this.element.hidden = !boss;
    if (!boss) return;
    this.name.textContent = boss.name;
    while (this.pips.children.length < boss.rings.length) this.pips.append(document.createElement('i'));
    boss.rings.forEach((left, i) => {
      const pip = this.pips.children[i] as HTMLElement;
      pip.style.setProperty('--left', left.toFixed(2));
      pip.classList.toggle('gh-broken', left <= 0);
    });
    this.fill.style.transform = `scaleX(${Math.max(0, boss.head).toFixed(3)})`;
    this.element.classList.toggle('gh-shielded', boss.shielded);
    this.hint.textContent = boss.shielded ? 'Break the rings' : 'Hit the head';
  }

  /** Something bounced off its shield: the rings light up. */
  blocked(): void {
    this.element.classList.remove('gh-blocked');
    void this.element.offsetWidth; // restarts the animation
    this.element.classList.add('gh-blocked');
  }
}
