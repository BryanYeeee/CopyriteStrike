// "12%" rising from where a hit landed. Placed once; CSS does the rest. A pool of eight.
const POOL = 8;

/** Where a world point is on screen, as fractions of it; null when behind the camera. */
export type Project = (x: number, y: number, z: number) => { x: number; y: number } | null;

export class DamagePopups {
  readonly element = document.createElement('div');
  private readonly pool = Array.from({ length: POOL }, () => document.createElement('span'));
  private next = 0;

  constructor(private readonly project: Project) {
    this.element.className = 'gh-popups';
    this.element.append(...this.pool);
  }

  show(damage: number, x: number, y: number, z: number): void {
    const at = this.project(x, y, z);
    if (!at) return;
    const popup = this.pool[this.next]!;
    this.next = (this.next + 1) % POOL;
    popup.textContent = `${Math.round(damage * 10) / 10}%`;
    popup.style.left = `${at.x * 100}%`;
    popup.style.top = `${at.y * 100}%`;
    for (const running of popup.getAnimations()) running.cancel();
    popup.animate(
      [
        { opacity: 1, transform: 'translate(-50%, -50%) scale(1.4)' },
        { opacity: 1, transform: 'translate(-50%, -110%) scale(1)', offset: 0.25 },
        { opacity: 0, transform: 'translate(-50%, -260%) scale(0.9)' },
      ],
      { duration: 800, easing: 'ease-out' },
    );
  }
}
