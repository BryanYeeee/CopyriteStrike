import type { Vector3 } from 'three';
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
    ability: string; variant?: string; hand?: 'L' | 'R'; x?: number; y?: number; z?: number; radius?: number;
    /** Seconds the move's animation should last. */
    duration?: number;
    /** A charge, 0..1 (the dinosaur's smash jump). */
    charge?: number;
    /** Seconds it holds after contact, before the rest of `duration`. */
    hold?: number;
  };
  'ability:ring': {
    x: number; y: number; z: number; start: number; reach: number; duration: number;
    width: number; height: number; grain: number; limit?: number;
  };
  /** A move asks the camera to come round to this look (radians), after `delay`, over `time`. */
  'camera:lookTurn': {
    yaw: number; pitch: number; delay: number; time: number;
    /** A live point to keep the crosshair on instead, raised by `lift` metres. */
    at?: Readonly<Vector3>; lift?: number;
  };
  /** Something heavy lands: rattles the view as a hit of this damage would. */
  'camera:shake': { damage: number };
  'ability:charging': { ability: string; active: boolean };
  'ability:attached': { ability: string; anchorId?: string; speed: number };
  'ability:released': { ability: string; anchorId?: string; speed: number };
  'combat:hit': {
    source: string; target: string; ability: string; damage: number; percent: number;
    ko?: boolean;
    launchSpeed: number; x: number; y: number; z: number;
    sparkColor?: number;
  };
  /** A projectile hit the world. */
  'combat:impact': {
    kind: string; x: number; y: number; z: number; nx: number; ny: number; nz: number; splat?: boolean;
  };
  'combat:explosion': { x: number; y: number; z: number; radius: number; lightColor?: number; particlesOnly?: boolean };
  'combat:reset': { target: string };
  'combat:slammed': { target: string; x: number; y: number; z: number };
  /** Something a Gnasher did that shows: (dx, dy, dz) is which way it goes, `power` how hard (m/s). */
  'gnasher:burst': {
    kind: 'emerge' | 'leap' | 'latch' | 'slam' | 'shed' | 'kill' | 'pop' | 'soul';
    x: number; y: number; z: number; dx: number; dy: number; dz: number; power: number; size: number;
  };
  /** How many died this tick. */
  'gnasher:kills': { count: number };
  /**
   * What Rattlesnake Jake did. `index` is the belt for `belt`, a radius (m) for `burst` and `surge`,
   * a speed for `sand`, and 1 for a rocket rather than a shell.
   */
  'jake:moment': {
    kind: 'erupt' | 'warn' | 'rush' | 'bite' | 'crash' | 'block' | 'belt' | 'aura' | 'rage' | 'death' | 'burst' | 'gone' | 'sand'
      | 'aim' | 'fire' | 'blast' | 'clang' | 'gun' | 'wake' | 'surge' | 'armed' | 'loose';
    x: number; y: number; z: number; index: number;
  };
  'training:resetDummy': void;
  /** Spawns the enemies, or clears them all away. */
  'training:toggleEnemies': void;
  'tuning:changed': { section: string; key: string; value: TuningValue };
  'debug:respawn': void;
  'graphics:toggleNight': void;
  'debug:togglePanel': void;
  'debug:toggleHud': void;
  'debug:toggleDraw': void;
  'ui:characterWheelToggle': void;
  'ui:characterWheelPrevious': void;
  'ui:characterWheelNext': void;
  'ui:characterWheelConfirm': void;
}
