import type { GameEvents } from '../core/events';
import type { ProjectileKind } from '../combat/Projectiles';
import type { Vec3 } from './protocol';

export const PRESENTER_EVENTS = [
  'ability:used', 'ability:charging', 'ability:attached', 'ability:released',
  'movement:jumped', 'movement:airJumped', 'movement:airRolled', 'movement:landed',
  'movement:rollStarted', 'movement:slideStarted',
] as const;

export const WORLD_EFFECTS = ['combat:hit', 'combat:impact', 'combat:explosion'] as const;
export const EFFECT_EVENTS = [...PRESENTER_EVENTS, ...WORLD_EFFECTS] as const;
type EffectName = typeof EFFECT_EVENTS[number];

export type EffectEvent = {
  [K in EffectName]: { type: K; payload: GameEvents[K] }
}[EffectName];

export type ProjectileAppearance = Pick<ProjectileKind,
  'id' | 'radius' | 'look' | 'tint' | 'strand' | 'blink' | 'gravity' | 'straightTime' | 'lifetime' | 'splat'>;

export type LobbyEffect = EffectEvent
  | { type: 'shot'; serial: number; kind: ProjectileAppearance; position: Vec3; velocity: Vec3; power: number }
  | { type: 'shotEnd'; serial: number; age: number };

/** Persistent appearance events are replayed when a viewer sees a fighter for the first time. */
export function rememberLook(look: LobbyEffect[], effect: LobbyEffect): LobbyEffect[] {
  if (effect.type === 'ability:used' && effect.payload.ability === '4v4t4r.element') return [effect];
  if (effect.type === 'ability:charging' ||
    (effect.type === 'ability:used' && effect.payload.ability === '4v4t4r.technique')) {
    return [...look.filter((previous) => previous.type !== effect.type), effect];
  }
  return look;
}
