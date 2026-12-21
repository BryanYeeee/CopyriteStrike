import type { TimedEffect } from '../combat/CombatEffects';
import type { Vec3 } from './protocol';

export const DUMMY_IDS = ['dummy', 'circling-dummy', 'training-ally'] as const;
export type DummyId = typeof DUMMY_IDS[number];

export interface DummyState {
  position: Vec3;
  velocity: Vec3;
  percent: number;
  grounded: boolean;
  hitstun: number;
  hitstop: number;
  landedSpeed: number;
  effect: string | null;
  reset: number;
  stick?: boolean;
  bounce?: boolean;
}

export interface PracticeState {
  dummies: [DummyState, DummyState, DummyState];
  allyEnabled: boolean;
}

export type DummyMotion =
  | { type: 'percent'; delta: number }
  | { type: 'launch'; velocity: Vec3; hitstun: number; hitstop: number; effect?: string; landing?: 'stick' | 'bounce' }
  | { type: 'push'; velocity: Vec3 };

export type PracticeCommand =
  | { type: 'dummy'; id: DummyId; motion: DummyMotion }
  | { type: 'effect'; id: DummyId; effect: TimedEffect }
  | { type: 'reset' }
  | { type: 'toggleAlly' };
