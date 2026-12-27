// Browser quirks around input (docs/input-and-controls.md §4–5).

/** True when typing belongs to a form field, so the game must ignore the keys. */
export function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  // Sliders, checkboxes and buttons take no text: movement keeps working on them.
  return target instanceof HTMLInputElement && !['range', 'checkbox', 'button'].includes(target.type);
}

/** Raw mouse input where supported, otherwise a plain pointer lock. */
export async function lockPointer(element: HTMLElement, raw: boolean): Promise<void> {
  try {
    await element.requestPointerLock(raw ? { unadjustedMovement: true } : undefined);
  } catch {
    try {
      await element.requestPointerLock();
    } catch {
      // Chrome refuses for about a second after Esc; the next click works.
    }
  }
}

interface KeyboardLock {
  lock(codes?: string[]): Promise<void>;
  unlock(): void;
}

function keyboard(): KeyboardLock | undefined {
  return (navigator as Navigator & { keyboard?: KeyboardLock }).keyboard;
}

export function releaseKeyboardLock(): void {
  keyboard()?.unlock();
}

/** Keep the menu available if fullscreen is refused. Keyboard capture is optional. */
export async function enterFullscreen(codes: string[]): Promise<boolean> {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
  } catch {
    return false;
  }
  try {
    await keyboard()?.lock(codes);
  } catch (error) {
    console.warn('Keyboard lock was refused', error);
  }
  return true;
}
