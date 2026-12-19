// Pure input state: held codes, latched edges and the per-tick InputFrame. No DOM.
import { Vector3 } from 'three';
import { ACTION_IDS, type ActionId, type ButtonState, type InputFrame } from './actions';
import type { Bindings } from './bindings';

class ButtonLatch {
  readonly state: ButtonState = { held: false, pressed: false, released: false, heldTime: 0 };
  private readonly down = new Set<string>();
  private pressLatch = false;
  private releaseLatch = false;

  press(code: string): void {
    if (this.down.size === 0) this.pressLatch = true;
    this.down.add(code);
  }

  release(code: string): void {
    if (this.down.delete(code) && this.down.size === 0) this.releaseLatch = true;
  }

  sample(dt: number): void {
    const s = this.state;
    s.pressed = this.pressLatch;
    s.released = this.releaseLatch;
    s.held = this.down.size > 0;
    if (s.pressed) s.heldTime = 0;
    else if (s.held || s.released) s.heldTime += dt;
    else s.heldTime = 0;
    this.pressLatch = this.releaseLatch = false;
  }

  /** Down right now, whether or not a tick has sampled it. */
  get isDown(): boolean {
    return this.down.size > 0;
  }

  /** Forgets everything without producing edges: consumers must treat !held as let go. */
  clear(): void {
    this.down.clear();
    this.pressLatch = this.releaseLatch = false;
    this.state.held = this.state.pressed = this.state.released = false;
    this.state.heldTime = 0;
  }
}

export class InputState implements InputFrame {
  readonly stick = { x: 0, y: 0 };
  readonly move = { x: 0, y: 0 };
  cameraYaw = 0;
  cameraPitch = 0;
  readonly cameraPosition = new Vector3();

  private readonly latches = new Map<ActionId, ButtonLatch>();
  private readonly byCode = new Map<string, ActionId[]>();

  constructor(bindings: Bindings) {
    for (const action of ACTION_IDS) {
      this.latches.set(action, new ButtonLatch());
      for (const code of bindings[action]) {
        this.byCode.set(code, [...(this.byCode.get(code) ?? []), action]);
      }
    }
  }

  actionsFor(code: string): readonly ActionId[] | undefined {
    return this.byCode.get(code);
  }

  press(code: string): void {
    for (const action of this.byCode.get(code) ?? []) this.latch(action).press(code);
  }

  release(code: string): void {
    for (const action of this.byCode.get(code) ?? []) this.latch(action).release(code);
  }

  clear(): void {
    this.stick.x = this.stick.y = 0;
    for (const latch of this.latches.values()) latch.clear();
  }

  /** For the key displays, between ticks; the sim reads `button` instead. */
  isHeld(action: ActionId): boolean {
    return this.latch(action).isDown;
  }

  /** Consumes latched edges. Call exactly once per tick. */
  sample(
    cameraYaw: number, cameraPitch: number, dt: number, cameraPosition?: Vector3,
  ): InputFrame {
    if (cameraPosition) this.cameraPosition.copy(cameraPosition);
    for (const latch of this.latches.values()) latch.sample(dt);
    this.cameraYaw = cameraYaw;
    this.cameraPitch = cameraPitch;

    const x = this.stick.x + this.axis('move.right', 'move.left');
    const y = this.stick.y + this.axis('move.forward', 'move.back');
    const length = Math.hypot(x, y);
    this.move.x = length > 1 ? x / length : x;
    this.move.y = length > 1 ? y / length : y;
    return this;
  }

  button(action: ActionId): Readonly<ButtonState> {
    return this.latch(action).state;
  }

  private axis(positive: ActionId, negative: ActionId): number {
    return Number(this.button(positive).held) - Number(this.button(negative).held);
  }

  private latch(action: ActionId): ButtonLatch {
    return this.latches.get(action)!;
  }
}
