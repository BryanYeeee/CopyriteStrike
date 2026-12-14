import type { StorageLike } from '../config/storage';
import { STORAGE_KEYS } from '../core/constants';
import { DEFAULT_BINDINGS, keyboardCodes } from './bindings';
import { enterFullscreen } from './domHelpers';
import type { InputManager } from './InputManager';
import './overlay.css';

/** "Click to play", shown whenever the pointer is free and the panel is closed. */
export class PlayOverlay {
  private readonly root = document.createElement('div');
  private panelOpen = false;

  constructor(
    parent: HTMLElement,
    private readonly input: InputManager,
    private readonly storage: StorageLike | null,
  ) {
    this.root.className = 'play-overlay';
    this.root.innerHTML = `
      <div class="play-title">Click to play</div>
      <button type="button">Fullscreen + keyboard lock</button>
      <p class="play-hint">Keeps Ctrl+W in the game (Chrome and Edge).</p>
      <p class="play-note">Windows Sticky Keys opens after five Shift taps. Turn its shortcut off in
        Settings → Accessibility → Keyboard → Sticky keys.</p>`;
    parent.append(this.root);

    const note = this.root.querySelector<HTMLElement>('.play-note')!;
    note.hidden = !!storage?.getItem(STORAGE_KEYS.stickyNoteSeen);

    this.root.addEventListener('click', () => this.input.requestLock());
    this.root.querySelector('button')!.addEventListener('click', async (event) => {
      event.stopPropagation();
      (event.currentTarget as HTMLElement).blur();
      await enterFullscreen(keyboardCodes(DEFAULT_BINDINGS));
      this.input.requestLock();
    });
    input.onLockChange((locked) => {
      if (locked) {
        note.hidden = true;
        this.storage?.setItem(STORAGE_KEYS.stickyNoteSeen, '1');
      }
      this.refresh();
    });
    this.refresh();
  }

  setPanelOpen(open: boolean): void {
    this.panelOpen = open;
    this.refresh();
  }

  private refresh(): void {
    this.root.hidden = this.input.locked || this.panelOpen;
  }
}
