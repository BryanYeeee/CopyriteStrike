// The two web projectiles, reading live tuning (docs/spidass-kit.md §5).
import type { ProjectileKind } from '../../../combat/Projectiles';
import type { HitSpec } from '../../../combat/types';
import type { WebShooterTuning } from './tuning';

export function webKinds(t: WebShooterTuning): { web: ProjectileKind; spread: ProjectileKind } {
  const shot: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0 };
  const fan: HitSpec = { ...shot };
  const flight = {
    get radius() { return t.webRadius; },
    get straightTime() { return t.webStraightTime; },
    get gravity() { return t.webDropGravity; },
    get lifetime() { return t.webLifetime; },
    splat: true,
    strand: true,
  };
  // Property descriptors, so the getters above stay live in both kinds.
  const kind = (id: string, hit: () => HitSpec): ProjectileKind =>
    Object.defineProperties(
      { id, get hit() { return hit(); } } as ProjectileKind,
      Object.getOwnPropertyDescriptors(flight),
    );
  return {
    web: kind('web', () => {
      shot.damage = t.webDamage;
      shot.baseKnockback = t.webBaseKnockback;
      shot.knockbackGrowth = t.webKnockbackGrowth;
      shot.launchAngle = t.webLaunchAngle;
      return shot;
    }),
    spread: kind('webSpread', () => {
      fan.damage = t.spreadDamage;
      fan.baseKnockback = t.spreadBaseKnockback;
      fan.knockbackGrowth = t.spreadKnockbackGrowth;
      fan.launchAngle = t.spreadLaunchAngle;
      return fan;
    }),
  };
}
