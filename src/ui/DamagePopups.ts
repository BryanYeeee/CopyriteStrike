// "12%" rising from where a hit landed. Placed once; CSS does the rest. A pool of fourteen.
const POOL = 14;

/** Where a world point is on screen, as fractions of it; null when behind the camera. */
export type Project = (x: number, y: number, z: number) => { x: number; y: number } | null;

export class DamagePopups {
  readonly element = document.createElement('div');
  private readonly pool = Array.from({ length: POOL }, () => document.createElement('span'));
  private next = 0;
  private readonly animations: (Animation | undefined)[] = [];
  private readonly pending = Array.from({ length: POOL }, () => ({ damage: 0, ko: false, x: 0, y: 0, z: 0 }));
  private queued = 0;

  constructor(private readonly project: Project) {
    this.element.className = 'gh-popups';
    this.element.append(...this.pool);
  }

  show(damage: number, x: number, y: number, z: number, ko = false): void {
    // Splash hits can affect hundreds of bodies. Only the last few can be visible.
    const entry = this.pending[this.queued++ % POOL];
    entry.damage = damage;
    entry.ko = ko;
    entry.x = x;
    entry.y = y;
    entry.z = z;
  }

  flush(): void {
    for (let i = Math.max(0, this.queued - POOL); i < this.queued; i++) {
      const hit = this.pending[i % POOL];
      this.draw(hit.damage, hit.x, hit.y, hit.z, hit.ko);
    }
    this.queued = 0;
  }

  private draw(damage: number, x: number, y: number, z: number, ko: boolean): void {
    const at = this.project(x, y, z);
    if (!at) return;
    const slot = this.next;
    const popup = this.pool[slot]!;
    this.next = (this.next + 1) % POOL;
    popup.classList.toggle('gh-ko', ko);
    popup.textContent = ko ? 'KO' : `${Math.round(damage * 10) / 10}%`;
    popup.style.left = `${at.x * 100}%`;
    popup.style.top = `${at.y * 100}%`;
    this.animations[slot]?.cancel();
    this.animations[slot] = popup.animate(
      [
        { opacity: 1, transform: `translate(-50%, -50%) scale(${ko ? 2.3 : 1.4})` },
        { opacity: 1, transform: `translate(-50%, -110%) scale(${ko ? 1.35 : 1})`, offset: 0.25 },
        { opacity: 0, transform: 'translate(-50%, -260%) scale(0.9)' },
      ],
      { duration: 800, easing: 'ease-out' },
    );
  }
}
