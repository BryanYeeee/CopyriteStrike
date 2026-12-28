// Fighting feedback over the play area: a hit marker, where bites come from, a swarmed vignette
// and the kill streak (docs/gnashers.md §5). Writes the DOM only on events and changes.
import type { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/events';
import './hordeFeedback.css';

/** Kills further apart than this start a new streak (s). */
const STREAK_TIME = 3.5;
const RANKS: readonly [number, string][] = [
  [100, 'Extinction'], [60, 'Massacre'], [35, 'Slaughter'], [20, 'Rampage'], [10, 'Frenzy'], [0, 'Kills'],
];
const BITES = 6;
const MARK = `<svg viewBox="-32 -32 64 64" width="64" height="64">
  ${[45, 135, 225, 315].map((a) => `<path d="M0-24 2-12 0-9-2-12Z" transform="rotate(${a})"/>`).join('')}
</svg>`;

export interface FeedbackOptions {
  events: EventBus<GameEvents>;
  localId: string;
  /** Radians clockwise from straight ahead on screen to a combatant; null if it is gone. */
  bearingOf(id: string): number | null;
  /** Bodies hanging on the player. */
  pile(): number;
}

export class HordeFeedback {
  readonly element = document.createElement('div');
  private readonly mark = document.createElement('div');
  private readonly swarmed = document.createElement('div');
  private readonly hint = document.createElement('div');
  private readonly streak = document.createElement('div');
  private readonly number = document.createElement('b');
  private readonly rank = document.createElement('span');
  private readonly bar = document.createElement('i');
  private readonly bites = Array.from({ length: BITES }, () => document.createElement('div'));
  private readonly unsubscribe: (() => void)[];
  private nextBite = 0;
  private struck: 'no' | 'hit' | 'ko' = 'no';
  private biter: string | null = null;
  private fresh = 0;
  private kills = 0;
  private left = 0;
  private pile = 0;

  constructor(private readonly options: FeedbackOptions) {
    this.element.className = 'gh-feedback';
    this.mark.className = 'gh-hitmark';
    this.mark.innerHTML = MARK;
    this.swarmed.className = 'gh-swarmed';
    this.hint.className = 'gh-shake-off';
    this.hint.textContent = 'Dodge to throw them off!';
    this.streak.className = 'gh-streak';
    this.number.className = 'gh-numeral';
    this.streak.append(this.number, this.rank, this.bar);
    for (const bite of this.bites) bite.className = 'gh-bite';
    this.element.append(this.swarmed, ...this.bites, this.mark, this.hint, this.streak);
    const { events, localId } = options;
    this.unsubscribe = [
      events.on('combat:hit', ({ source, target, ko, damage }) => {
        if (damage <= 0) return;
        if (target === localId) this.biter = source;
        else if (ko) this.struck = 'ko';
        else if (source === localId && this.struck === 'no') this.struck = 'hit';
        if (ko) this.fresh++;
      }),
      events.on('combat:reset', ({ target }) => {
        if (target === localId) this.endStreak();
      }),
    ];
  }

  dispose(): void {
    for (const off of this.unsubscribe) off();
  }

  /** Once per frame, after the tick's events: many hits in one frame show as one. */
  frame(dt: number): void {
    if (this.struck !== 'no') {
      const ko = this.struck === 'ko';
      this.mark.classList.toggle('gh-ko', ko);
      this.mark.getAnimations().forEach((a) => a.cancel());
      this.mark.animate(
        [
          { opacity: 1, transform: `scale(${ko ? 1.9 : 1.35})` },
          { opacity: 1, transform: `scale(${ko ? 1.15 : 0.9})`, offset: 0.35 },
          { opacity: 0, transform: `scale(${ko ? 1.3 : 0.9})` },
        ],
        { duration: ko ? 320 : 170, easing: 'ease-out' },
      );
      this.struck = 'no';
    }
    if (this.biter !== null) this.showBite(this.biter);
    this.biter = null;
    this.updateStreak(dt);
    const pile = this.options.pile();
    if (pile !== this.pile) {
      this.pile = pile;
      this.swarmed.style.opacity = String(Math.min(0.85, pile * 0.15));
      this.hint.classList.toggle('gh-on', pile >= 3);
    }
  }

  private showBite(id: string): void {
    const bearing = this.options.bearingOf(id);
    if (bearing === null) return;
    const bite = this.bites[this.nextBite]!;
    this.nextBite = (this.nextBite + 1) % BITES;
    bite.style.rotate = `${bearing}rad`;
    bite.getAnimations().forEach((a) => a.cancel());
    bite.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 480, easing: 'ease-in' });
  }

  private updateStreak(dt: number): void {
    if (this.fresh) {
      this.kills += this.fresh;
      this.left = STREAK_TIME;
      if (this.kills >= 2) {
        this.number.textContent = `×${this.kills}`;
        const [, rank] = RANKS.find(([least]) => this.kills >= least)!;
        const promoted = this.rank.textContent !== rank && this.kills >= 10;
        this.rank.textContent = rank;
        this.streak.classList.add('gh-on');
        this.streak.classList.toggle('gh-hot', this.kills >= 10);
        const pop = Math.min(1.75, 1.2 + this.fresh * 0.08) + (promoted ? 0.35 : 0);
        this.number.getAnimations().forEach((a) => a.cancel());
        this.number.animate(
          [{ transform: `scale(${pop}) rotate(-5deg)`, color: '#fff' }, { transform: 'scale(1) rotate(0)' }],
          { duration: promoted ? 380 : 190, easing: 'cubic-bezier(.2,1.6,.4,1)' },
        );
        this.bar.getAnimations().forEach((a) => a.cancel());
        this.bar.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: STREAK_TIME * 1000, fill: 'forwards' });
      }
      this.fresh = 0;
    } else if (this.left > 0) {
      this.left -= dt;
      if (this.left <= 0) this.endStreak();
    }
  }

  private endStreak(): void {
    this.kills = this.left = this.fresh = 0;
    this.rank.textContent = '';
    this.streak.classList.remove('gh-on', 'gh-hot');
  }
}
