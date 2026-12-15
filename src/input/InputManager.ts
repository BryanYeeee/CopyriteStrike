// DOM events → InputState → one InputFrame per tick.
import type { Vector3 } from 'three';
import type { InputTuning } from '../config/sections/input';
import { SIM_DT } from '../core/constants';
import type { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/events';
import type { ActionId, InputFrame } from './actions';
import { DEFAULT_BINDINGS, type Bindings } from './bindings';
import { isTextEntry, lockPointer } from './domHelpers';
import { InputState } from './InputState';

/** Browsers occasionally spike under pointer lock; larger moves are discarded (px). */
const MAX_MOUSE_DELTA = 400;
const MOUSE_CODES = ['Mouse0', 'Mouse1', 'Mouse2'];

/** Immediate UI/debug actions work even while the simulation is paused. */
type ImmediateEvent =
  | 'debug:togglePanel' | 'debug:toggleHud' | 'debug:toggleDraw' | 'debug:respawn'
  | 'training:resetDummy'
  | 'ui:characterWheelToggle' | 'ui:characterWheelPrevious' | 'ui:characterWheelNext'
  | 'ui:characterWheelConfirm';
const IMMEDIATE_EVENTS: Partial<Record<ActionId, ImmediateEvent>> = {
  'training.resetDummy': 'training:resetDummy',
  'debug.panel': 'debug:togglePanel',
  'debug.hud': 'debug:toggleHud',
  'debug.draw': 'debug:toggleDraw',
  'debug.respawn': 'debug:respawn',
  'ui.characterWheel.toggle': 'ui:characterWheelToggle',
  'ui.characterWheel.previous': 'ui:characterWheelPrevious',
  'ui.characterWheel.next': 'ui:characterWheelNext',
  'ui.characterWheel.confirm': 'ui:characterWheelConfirm',
};
const WHEEL_EVENTS = new Set<ImmediateEvent>([
  'ui:characterWheelToggle',
  'ui:characterWheelPrevious',
  'ui:characterWheelNext',
  'ui:characterWheelConfirm',
]);

export class InputManager {
  /** Mouse movement for the current render frame (px). */
  readonly mouseDelta = { x: 0, y: 0 };

  private readonly state: InputState;
  private readonly pending = { x: 0, y: 0 };
  private readonly lockListeners = new Set<(locked: boolean) => void>();
  private readonly wheelMouseListeners = new Set<
    (x: number, y: number, relative: boolean) => void
  >();
  private hasPlayed = false;
  private characterWheelOpen = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly settings: InputTuning,
    private readonly events: EventBus<GameEvents>,
    bindings: Bindings = DEFAULT_BINDINGS,
  ) {
    this.state = new InputState(bindings);
    this.listen();
  }

  get locked(): boolean {
    return document.pointerLockElement === this.canvas;
  }

  requestLock(): void {
    void lockPointer(this.canvas, this.settings.rawMouse);
  }

  releaseLock(): void {
    if (this.locked) document.exitPointerLock();
  }

  prepareForNavigation(): void {
    this.hasPlayed = false;
  }

  resetForFighterSwitch(): void {
    this.reset();
  }

  setCharacterWheelOpen(open: boolean): void {
    if (this.characterWheelOpen === open) return;
    this.characterWheelOpen = open;
    this.reset();
  }

  onCharacterWheelMouseMove(
    listener: (x: number, y: number, relative: boolean) => void,
  ): () => void {
    this.wheelMouseListeners.add(listener);
    return () => this.wheelMouseListeners.delete(listener);
  }

  onLockChange(listener: (locked: boolean) => void): () => void {
    this.lockListeners.add(listener);
    return () => this.lockListeners.delete(listener);
  }

  beginFrame(): void {
    if (this.characterWheelOpen) {
      this.mouseDelta.x = this.mouseDelta.y = 0;
      this.pending.x = this.pending.y = 0;
      return;
    }
    this.mouseDelta.x = this.pending.x;
    this.mouseDelta.y = this.pending.y;
    this.pending.x = this.pending.y = 0;
  }

  /** Render-side read of the held state, for the HUD's keys. */
  isHeld(action: ActionId): boolean {
    return !this.characterWheelOpen && this.state.isHeld(action);
  }

  sampleTick(cameraYaw: number, cameraPitch: number, cameraPosition: Vector3): InputFrame {
    return this.state.sample(cameraYaw, cameraPitch, SIM_DT, cameraPosition);
  }

  private reset(): void {
    this.state.clear();
    this.pending.x = this.pending.y = 0;
  }

  private onKeyDown(event: KeyboardEvent): void {
    const actions = this.state.actionsFor(event.code);
    if (!actions) return;
    const immediateEvent = actions.map((a) => IMMEDIATE_EVENTS[a]).find((e) => e !== undefined);
    if (isTextEntry(event.target)) {
      // Swallow browser help and find, but never a letter being typed.
      if (immediateEvent && event.code.startsWith('F')) event.preventDefault();
      return;
    }
    event.preventDefault();
    if (event.repeat) return;
    if (immediateEvent) {
      if (!this.characterWheelOpen || WHEEL_EVENTS.has(immediateEvent)) {
        this.events.emit(immediateEvent);
      }
      return;
    }
    if (this.characterWheelOpen) return;
    this.hasPlayed = true;
    this.state.press(event.code);
  }

  private listen(): void {
    window.addEventListener('keydown', (e) => this.onKeyDown(e));
    // Releases are always processed, or keys would stick when focus moves.
    window.addEventListener('keyup', (e) => {
      if (this.state.actionsFor(e.code) && !isTextEntry(e.target)) e.preventDefault();
      this.state.release(e.code);
    });

    window.addEventListener('mousedown', (e) => {
      if (e.button === 1 || e.button > 2) e.preventDefault(); // autoscroll, back/forward
      if (this.characterWheelOpen) {
        if (this.locked && e.button === 0) {
          e.preventDefault();
          this.events.emit('ui:characterWheelConfirm');
        }
        return;
      }
      if (this.locked) this.state.press(`Mouse${e.button}`);
      // The click that takes the lock never becomes an ability press.
      else if (e.target === this.canvas) this.requestLock();
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button > 2) e.preventDefault();
      if (this.characterWheelOpen) return;
      this.state.release(`Mouse${e.button}`);
    });
    window.addEventListener('mousemove', (e) => {
      if (this.characterWheelOpen) {
        if (this.locked) {
          if (Math.abs(e.movementX) > MAX_MOUSE_DELTA || Math.abs(e.movementY) > MAX_MOUSE_DELTA) return;
          for (const listener of this.wheelMouseListeners) {
            listener(e.movementX, e.movementY, true);
          }
        } else {
          for (const listener of this.wheelMouseListeners) {
            listener(e.clientX, e.clientY, false);
          }
        }
        return;
      }
      if (!this.locked) return;
      if (Math.abs(e.movementX) > MAX_MOUSE_DELTA || Math.abs(e.movementY) > MAX_MOUSE_DELTA) return;
      this.pending.x += e.movementX;
      this.pending.y += e.movementY;
    });

    window.addEventListener('contextmenu', (e) => {
      if (!isTextEntry(e.target)) e.preventDefault();
    });
    window.addEventListener('auxclick', (e) => e.preventDefault());
    window.addEventListener('wheel', (e) => this.locked && e.preventDefault(), { passive: false });

    window.addEventListener('blur', () => this.reset());
    document.addEventListener('visibilitychange', () => document.hidden && this.reset());
    document.addEventListener('pointerlockchange', () => {
      const locked = this.locked;
      if (locked) {
        this.hasPlayed = true;
        (document.activeElement as HTMLElement | null)?.blur();
      } else {
        for (const code of MOUSE_CODES) this.state.release(code);
        this.pending.x = this.pending.y = 0;
      }
      for (const listener of this.lockListeners) listener(locked);
    });

    window.addEventListener('beforeunload', (e) => {
      if (!this.settings.confirmLeave || !this.hasPlayed) return;
      e.preventDefault();
      e.returnValue = '';
    });
    // Don't let the guard block the dev server's full reload.
    import.meta.hot?.on('vite:beforeFullReload', () => (this.hasPlayed = false));
  }
}
