import type { GameEvents } from '../core/events';
import type { ProjectileKind } from '../combat/Projectiles';
import type { Vec3 } from './protocol';

export const PRESENTER_EVENTS = [
  'ability:used', 'ability:ring', 'combat:slammed', 'ability:charging', 'ability:attached', 'ability:released',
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

function lookKey(effect: LobbyEffect): string | undefined {
  if (effect.type === 'ability:charging') return effect.type;
  if (effect.type !== 'ability:used') return;
  const { ability, variant } = effect.payload;
  switch (ability) {
    case 'fnj.sword':
    case 'fnj.form':
    case 'jchrist.sword':
    case '4v4t4r.element':
    case '4v4t4r.motion':
      return ability;
    case '4v4t4r.stance':
      return variant === 'impact' || variant === 'impactFlat' ? undefined : ability;
    case '4v4t4r.avatar':
      if (variant === 'start' || variant === 'end') return ability;
      if (variant === 'rebuild' || variant === 'rebuildEnd') return '4v4t4r.rebuild';
  }
}

/** Persistent appearance events are replayed when a viewer sees a fighter for the first time. */
export function rememberLook(look: LobbyEffect[], effect: LobbyEffect): LobbyEffect[] {
  const key = lookKey(effect);
  if (key === undefined) return look;
  const endsAvatar = key === '4v4t4r.avatar' && effect.type === 'ability:used' && effect.payload.variant === 'end';
  return [...look.filter((previous) => {
    const prior = lookKey(previous);
    return prior !== key && !(endsAvatar && prior === '4v4t4r.rebuild');
  }), effect];
}
