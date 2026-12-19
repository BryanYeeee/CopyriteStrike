import type { InputState } from './InputState';
import './touch.css';

export const touchDevice = () => matchMedia('(pointer: coarse)').matches ||
  (navigator.maxTouchPoints > 0 && !document.body.requestPointerLock);

export class TouchControls {
  readonly root = document.createElement('div');
  private readonly active = new Map<number, HTMLElement>();
  private readonly stick: HTMLElement;
  private readonly knob: HTMLElement;
  private lastX = 0;
  private lastY = 0;

  constructor(
    private readonly state: InputState,
    look: { x: number; y: number },
    exit: () => void,
  ) {
    const root = this.root;
    root.className = 'touch-controls';
    root.hidden = true;
    root.innerHTML = `
      <button class="touch-menu">Menu</button>
      <div class="touch-stick"><span></span></div>
      <div class="touch-actions">
        <button data-code="Digit1">1</button><button data-code="Digit2">2</button>
        <button data-code="Digit3">3</button><button data-code="Digit4">4</button>
        <button data-code="KeyC">Crouch</button><button data-code="Space">Jump</button>
        <button data-code="Mouse0">LMB</button><button data-code="Mouse2">RMB</button>
      </div>`;
    this.stick = root.querySelector('.touch-stick')!;
    this.knob = this.stick.querySelector('span')!;
    const menu = root.querySelector('button')!;
    menu.onclick = exit;
    document.body.append(root);

    root.onpointerdown = e => {
      const target = e.target as HTMLElement;
      if (target === menu) return;
      e.preventDefault();
      const control = target.closest<HTMLElement>('[data-code], .touch-stick') ?? root;
      if ([...this.active.values()].includes(control)) return;
      root.setPointerCapture(e.pointerId);
      this.active.set(e.pointerId, control);
      if (control === root) {
        this.lastX = e.clientX;
        this.lastY = e.clientY;
      } else if (control === this.stick) {
        this.moveStick(e);
      } else {
        control.classList.add('held');
        state.press(control.dataset.code!);
      }
    };
    root.onpointermove = e => {
      const control = this.active.get(e.pointerId);
      if (control === this.stick) this.moveStick(e);
      if (control === root) {
        look.x += (e.clientX - this.lastX) * 3;
        look.y += (e.clientY - this.lastY) * 3;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
      }
    };
    root.onpointerup = root.onpointercancel = root.onlostpointercapture =
      e => this.release(e.pointerId);
    window.addEventListener('resize', () => this.reset());
  }

  private moveStick(e: PointerEvent): void {
    const { left, top, width } = this.stick.getBoundingClientRect();
    const x = e.clientX - left - width / 2;
    const y = e.clientY - top - width / 2;
    const distance = Math.hypot(x, y);
    const radius = width * .32;
    const scale = distance < radius * .14 ? 0 : 1 / Math.max(radius, distance);
    this.state.stick.x = x * scale;
    this.state.stick.y = -y * scale;
    this.knob.style.transform = `translate(${x * scale * radius}px, ${y * scale * radius}px)`;
  }

  private release(id: number): void {
    const control = this.active.get(id);
    this.active.delete(id);
    if (control === this.stick) {
      this.state.stick.x = this.state.stick.y = 0;
      this.knob.style.transform = '';
    } else if (control?.dataset.code) {
      this.state.release(control.dataset.code);
      control.classList.remove('held');
    }
  }

  reset(): void {
    for (const id of this.active.keys()) this.release(id);
  }
}
