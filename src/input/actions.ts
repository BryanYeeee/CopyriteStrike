import type { Vector3 } from 'three';

export const ACTION_IDS = [
  'move.forward', 'move.back', 'move.left', 'move.right',
  'jump', 'sprintDodge', 'slide',
  'ability.primary', 'ability.secondary', 'ability.tertiary', 'ability.q', 'ability.e',
  'ability.d1', 'ability.d2', 'ability.d3', 'ability.d4', 'ability.d5',
  'ability.d6', 'ability.d7', 'ability.d8', 'ability.d9', 'ability.d0',
  'training.resetDummy', 'training.toggleEnemies',
  'training.spawnSmall', 'training.spawnMedium', 'training.spawnLarge', 'training.spawnPack', 'training.spawnBasilisk',
  'graphics.night',
  'debug.panel', 'debug.hud', 'debug.draw', 'debug.respawn',
  'ui.characterWheel.toggle', 'ui.characterWheel.previous', 'ui.characterWheel.next',
  'ui.characterWheel.confirm',
] as const;

export type ActionId = (typeof ACTION_IDS)[number];

export interface ButtonState {
  held: boolean;
  /** True on exactly one tick per press. */
  pressed: boolean;
  /** True on exactly one tick per release. */
  released: boolean;
  /** Sim seconds since the press; on the release tick, how long it was held. */
  heldTime: number;
}

/** Everything a fighter reads for one tick, wherever it came from. */
export interface InputFrame {
  /** x right, y forward; length ≤ 1. */
  readonly move: Readonly<{ x: number; y: number }>;
  readonly cameraYaw: number;
  readonly cameraPitch: number;
  /** World; the aim ray starts here. */
  readonly cameraPosition: Vector3;
  button(action: ActionId): Readonly<ButtonState>;
}
