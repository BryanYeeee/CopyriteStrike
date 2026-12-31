// The only place keys are named. Codes are KeyboardEvent.code, or Mouse0/1/2.
import type { ActionId } from './actions';

export type Bindings = Record<ActionId, string[]>;

export const DEFAULT_BINDINGS: Bindings = {
  'move.forward': ['KeyW'],
  'move.back': ['KeyS'],
  'move.left': ['KeyA'],
  'move.right': ['KeyD'],
  jump: ['Space'],
  sprintDodge: ['ShiftLeft', 'ShiftRight'],
  slide: ['ControlLeft', 'KeyC'],
  'ability.primary': ['Mouse0', 'KeyQ'],
  'ability.secondary': ['Mouse2', 'KeyE'],
  'ability.tertiary': ['Mouse1'],
  'ability.q': [],
  'ability.e': [],
  'ability.d1': ['Digit1'],
  'ability.d2': ['Digit2'],
  'ability.d3': ['Digit3'],
  'ability.d4': ['Digit4'],
  'ability.d5': ['Digit5'],
  'ability.d6': ['Digit6'],
  'ability.d7': [],
  'ability.d8': [],
  'ability.d9': [],
  'ability.d0': [],
  'training.resetDummy': ['KeyP'],
  'training.toggleEnemies': ['F8'],
  'training.spawnSmall': ['Digit8'],
  'training.spawnMedium': ['Digit9'],
  'training.spawnLarge': ['Digit0'],
  'training.spawnPack': ['Digit7'],
  'training.spawnBasilisk': ['Minus'],
  'graphics.night': ['KeyN'],
  'debug.panel': ['F1'],
  'debug.hud': ['F2'],
  'debug.draw': ['F3'],
  'debug.respawn': ['F4'],
  'ui.characterWheel.toggle': ['Tab'],
  'ui.characterWheel.previous': ['ArrowLeft', 'ArrowUp'],
  'ui.characterWheel.next': ['ArrowRight', 'ArrowDown'],
  'ui.characterWheel.confirm': ['Enter'],
};

/** A short name for a bound code, as shown on screen. */
export function keyLabel(code: string): string {
  const mouse: Record<string, string> = { Mouse0: 'LMB', Mouse1: 'MMB', Mouse2: 'RMB' };
  return mouse[code] ?? code
    .replace(/^(Digit|Key)/, '')
    .replace(/^(Shift|Control|Alt)(Left|Right)$/, '$1')
    .replace('Control', 'Ctrl');
}

/** Every bound keyboard code (not mouse buttons), for the Keyboard Lock API. */
export function keyboardCodes(bindings: Bindings): string[] {
  return Object.values(bindings).flat().filter((code) => !code.startsWith('Mouse'));
}
