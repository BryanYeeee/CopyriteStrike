import type { TuningValue } from '../config/params';

/** Every event on the bus (docs/architecture.md §6). */
export interface GameEvents {
  'movement:stateChanged': { from: string; to: string };
  'movement:jumped': { kind: 'ground' | 'coyote' | 'slide' | 'buffered' | 'zip' | 'wall' };
  'movement:airJumped': { flip: 'front' | 'back' | 'left' | 'right'; dir: { x: number; z: number } };
  'movement:airRolled': { dir: { x: number; z: number } };
  'movement:landed': { impactSpeed: number };
  'movement:slideStarted': { speed: number };
  'movement:slideEnded': { speed: number };
  'movement:rollStarted': { dir: { x: number; z: number } };
  'movement:rollEnded': { dir: { x: number; z: number } };
  /** Every move announces itself; x/y/z is an end or target point. */
  'ability:used': {
    ability: string; variant?: string; hand?: 'L' | 'R'; x?: number; y?: number; z?: number;
  };
  'ability:attached': { ability: string; anchorId?: string; speed: number };
  'ability:released': { ability: string; anchorId?: string; speed: number };
  'tuning:changed': { section: string; key: string; value: TuningValue };
  'debug:respawn': void;
  'debug:togglePanel': void;
  'debug:toggleHud': void;
  'debug:toggleDraw': void;
}
