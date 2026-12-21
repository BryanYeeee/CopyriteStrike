// InputFrame → what the character wants to do (docs/input-and-controls.md §3).
import { Vector3 } from 'three';
import type { InputFrame } from '../input/actions';
import { ActionBuffer, type BufferedAction } from '../input/ActionBuffer';
import { resolveTapHold } from '../input/TapHoldResolver';

export interface MovementIntents {
  /** World, horizontal, unit; zero without input. */
  readonly wishDir: Vector3;
  readonly wishMag: number;
  /** Full 3D, for abilities. */
  readonly cameraForward: Vector3;
  /** The strafe and back keys themselves, which opposite keys do not cancel. */
  readonly moveKeys: Readonly<{ back: boolean; left: boolean; right: boolean }>;
  readonly jumpHeld: boolean;
  readonly slideHeld: boolean;
  readonly sprintHeld: boolean;
  readonly sprintConfirmed: boolean;
  /** Claim the initial press so releasing it won't also trigger a dodge. */
  consumeSprintPress(): boolean;
  /** True once if pressed within the last `window` seconds. */
  consume(action: BufferedAction, window: number): boolean;
  /** Whether a press is still waiting, without consuming it. */
  peek(action: BufferedAction, window: number): boolean;
}

export class IntentResolver implements MovementIntents {
  readonly wishDir = new Vector3();
  wishMag = 0;
  readonly cameraForward = new Vector3(0, 0, -1);
  readonly moveKeys = { back: false, left: false, right: false };
  jumpHeld = false;
  slideHeld = false;
  sprintHeld = false;
  sprintConfirmed = false;

  private sprintPressed = false;
  private sprintClaimed = false;
  private readonly buffer = new ActionBuffer();
  private readonly sprint = { held: false, confirmed: false, tapped: false };
  private now = 0;

  update(frame: InputFrame, simTime: number, tapThreshold: number): void {
    this.now = simTime;
    const { move, cameraYaw: yaw, cameraPitch: pitch } = frame;

    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    // forward = (−sin, 0, −cos), right = (cos, 0, −sin)
    this.wishDir.set(cos * move.x - sin * move.y, 0, -sin * move.x - cos * move.y);
    this.wishMag = Math.min(1, this.wishDir.length());
    this.wishDir.normalize();
    this.cameraForward.set(-sin * Math.cos(pitch), Math.sin(pitch), -cos * Math.cos(pitch));

    this.moveKeys.back = frame.button('move.back').held;
    this.moveKeys.left = frame.button('move.left').held;
    this.moveKeys.right = frame.button('move.right').held;

    const jump = frame.button('jump');
    const slide = frame.button('slide');
    this.jumpHeld = jump.held;
    this.slideHeld = slide.held;
    const sprint = frame.button('sprintDodge');
    this.sprintPressed = sprint.pressed;
    if (sprint.pressed) this.sprintClaimed = false;
    resolveTapHold(sprint, tapThreshold, this.sprint);
    this.sprintHeld = this.sprint.held;
    this.sprintConfirmed = this.sprint.confirmed;

    if (jump.pressed) this.buffer.press('jump', simTime);
    if (slide.pressed) this.buffer.press('slide', simTime);
    if (this.sprint.tapped && !this.sprintClaimed) this.buffer.press('dodge', simTime);
  }

  consumeSprintPress(): boolean {
    if (!this.sprintPressed) return false;
    this.sprintPressed = false;
    this.sprintClaimed = true;
    this.buffer.consume('dodge', this.now, 0); // Press and release may share a tick.
    return true;
  }

  consume(action: BufferedAction, window: number): boolean {
    return this.buffer.consume(action, this.now, window);
  }

  peek(action: BufferedAction, window: number): boolean {
    return this.buffer.peek(action, this.now, window);
  }

  clear(): void {
    this.sprintPressed = false;
    this.buffer.clear();
  }
}
