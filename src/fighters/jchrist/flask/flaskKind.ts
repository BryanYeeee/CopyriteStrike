import type { Projectile, ProjectileKind } from '../../../combat/Projectiles';
import type { FlaskTuning } from './tuning';

/** One projectile kind from a flask section, reading its values live. Drawn by the prop, not here. */
export function flaskKind(
  id: string, t: FlaskTuning, burst: (p: Projectile) => void,
): ProjectileKind {
  return {
    id, straightTime: 0, hit: null, splat: false, look: 'hidden',
    get radius() { return t.flaskRadius; },
    get gravity() { return t.flaskGravity; },
    get lifetime() { return t.flaskLifetime; },
    coverDamage: () => t.splashDamage,
    onImpact: burst,
    onExpire: burst,
  };
}
