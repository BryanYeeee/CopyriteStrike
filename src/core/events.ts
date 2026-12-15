import type { TuningValue } from '../config/params';

/** Every event on the bus (docs/architecture.md §6). */
export interface GameEvents {
  'movement:stateChanged': { from: string; to: string };
  'movement:jumped': { kind: 'ground' | 'coyote' | 'slide' | 'buffered' };
  'movement:airJumped': { flip: 'front' | 'back' | 'left' | 'right'; dir: { x: number; z: number } };
  'movement:airRolled': { dir: { x: number; z: number } };
  'movement:landed': { impactSpeed: number };
  'movement:slideStarted': { speed: number };
  'movement:slideEnded': { speed: number };
  'movement:rollStarted': { dir: { x: number; z: number } };
  'movement:rollEnded': { dir: { x: number; z: number } };
  'ability:attached': { ability: string; anchorId?: string; speed: number };
  'ability:released': { ability: string; anchorId?: string; speed: number };
  'tuning:changed': { section: string; key: string; value: TuningValue };
  'debug:respawn': void;
  'debug:togglePanel': void;
  'debug:toggleHud': void;
  'debug:toggleDraw': void;
}
