// Rattlesnake Jake's bar under the clock: a pip for each ammunition belt, his head's health, and
// once the belts are gone, his tail gun's.
// Writes the DOM only on change.
import './bossBar.css';

export interface BossStatus {
  readonly name: string;
  /** What each belt has left, 0–1. */
  belts: number[];
  /** What the head has left, 0–1. */
  head: number;
  /** What the tail gun has left, 0–1. */
  gun: number;
  shielded: boolean;
  /** Reeling from the last belt, or turning into what comes next. */
  changing: boolean;
  enraged: boolean;
}

export class BossBar {
  readonly element = document.createElement('div');
  private readonly name = document.createElement('b');
  private readonly pips = document.createElement('div');
  private readonly fill = document.createElement('i');
  private readonly gun = document.createElement('i');
  private readonly hint = document.createElement('span');
  private shown = '';

  constructor() {
    this.element.className = 'gh-boss';
    this.element.hidden = true;
    this.pips.className = 'gh-boss-belts';
    const bar = document.createElement('div');
    bar.className = 'gh-boss-head';
    bar.append(this.fill);
    const gun = document.createElement('div');
    gun.className = 'gh-boss-gun';
    gun.append(this.gun);
    this.element.append(this.name, this.pips, bar, gun, this.hint);
  }

  set(boss: BossStatus | null): void {
    const key = boss ? `${boss.shielded}|${boss.changing}|${boss.enraged}|${boss.head.toFixed(3)}|${boss.gun.toFixed(3)}|${boss.belts.map((r) => r.toFixed(2)).join()}` : '';
    if (key === this.shown) return;
    this.shown = key;
    this.element.hidden = !boss;
    if (!boss) return;
    this.name.textContent = boss.enraged ? `${boss.name}: enraged` : boss.name;
    while (this.pips.children.length < boss.belts.length) this.pips.append(document.createElement('i'));
    boss.belts.forEach((left, i) => {
      const pip = this.pips.children[i] as HTMLElement;
      pip.style.setProperty('--left', left.toFixed(2));
      pip.classList.toggle('gh-broken', left <= 0);
    });
    this.fill.style.transform = `scaleX(${Math.max(0, boss.head).toFixed(3)})`;
    this.gun.style.transform = `scaleX(${boss.gun.toFixed(3)})`;
    this.element.classList.toggle('gh-shielded', boss.shielded);
    this.element.classList.toggle('gh-changing', boss.changing);
    this.element.classList.toggle('gh-enraged', boss.enraged);
    this.hint.textContent = boss.changing ? 'He\'s changing! Hit him now' : boss.shielded ? 'Break the ammo belts' : boss.gun > 0 ? 'Hit the head, or break the tail gun' : 'Gun down! Hit the head';
  }

  /** Something bounced off its shield: the belts light up. */
  blocked(): void {
    this.element.classList.remove('gh-blocked');
    void this.element.offsetWidth; // restarts the animation
    this.element.classList.add('gh-blocked');
  }
}
