// The flask's two modes are one schema with two sets of defaults (docs/characters/j-christ.md §7).
import { defineSection, num, type SectionValues } from '../../../config/params';

export interface FlaskDefaults {
  flaskSpeed: number; flaskGravity: number; flaskRadius: number; flaskLifetime: number;
  splashRadius: number; splashDamage: number; splashEdge: number;
  splashBaseKnockback: number; splashKnockbackGrowth: number; splashLaunchAngle: number;
  refillTime: number;
  fountainHeight: number; fountainTime: number; fountainLaunchAngle: number; puddleLife: number;
}

export function flaskSection(id: string, label: string, order: number, d: FlaskDefaults) {
  return defineSection({
    id, label, scope: 'fighter', order, collapsed: true,
    params: {
      flaskSpeed: num('Flask speed', d.flaskSpeed, 3, 80, 0.5, 'm/s'),
      flaskGravity: num('Flask gravity', d.flaskGravity, 0, 60, 0.5, 'm/s²'),
      flaskRadius: num('Flask size', d.flaskRadius, 0.05, 0.8, 0.01, 'm'),
      flaskLifetime: num('Flight time limit', d.flaskLifetime, 0.3, 8, 0.1, 's'),
      splashRadius: num('Splash radius', d.splashRadius, 0.5, 15, 0.25, 'm'),
      splashDamage: num('Splash damage', d.splashDamage, 0, 40, 0.5, '%'),
      splashEdge: num('Damage at edge', d.splashEdge, 0, 1, 0.05, '×'),
      splashBaseKnockback: num('Knockback', d.splashBaseKnockback, 0, 40, 0.5, 'm/s'),
      splashKnockbackGrowth: num('Knockback growth', d.splashKnockbackGrowth, 0, 60, 0.1, 'm/s'),
      splashLaunchAngle: num('Launch angle', d.splashLaunchAngle, 0, 90, 1, 'deg'),
      refillTime: num('Throw interval', d.refillTime, 0.05, 6, 0.05, 's', { hint: 'Flasks can be in the air together' }),
      fountainHeight: num('Fountain height', d.fountainHeight, 0, 12, 0.25, 'm', { hint: 'Also how high the burst hits' }),
      fountainTime: num('Fountain time', d.fountainTime, 0.1, 3, 0.05, 's'),
      fountainLaunchAngle: num('Fountain launch angle', d.fountainLaunchAngle, 0, 90, 1, 'deg', { hint: 'Inside the inner half of the radius' }),
      puddleLife: num('Puddle life', d.puddleLife, 0.2, 5, 0.1, 's'),
    },
  });
}

export const holyWaterSection = flaskSection('holyWater', 'Holy water (RMB)', 51, {
  flaskSpeed: 30, flaskGravity: 12, flaskRadius: 0.2, flaskLifetime: 2.5,
  splashRadius: 3.5, splashDamage: 6, splashEdge: 0.5,
  splashBaseKnockback: 8, splashKnockbackGrowth: 0.8, splashLaunchAngle: 50, refillTime: 0.2,
  fountainHeight: 5, fountainTime: 0.6, fountainLaunchAngle: 80, puddleLife: 1.2,
});

export const wineSection = flaskSection('wine', 'Wine (RMB)', 52, {
  flaskSpeed: 17, flaskGravity: 16, flaskRadius: 0.3, flaskLifetime: 3.5,
  splashRadius: 6, splashDamage: 11, splashEdge: 0.6,
  splashBaseKnockback: 11, splashKnockbackGrowth: 1.1, splashLaunchAngle: 60, refillTime: 0.4,
  fountainHeight: 3.5, fountainTime: 0.9, fountainLaunchAngle: 75, puddleLife: 1.8,
});

export type FlaskTuning = SectionValues<typeof holyWaterSection>;

export const waterToWineSection = defineSection({
  id: 'waterToWine', label: 'Water to Wine (2)', scope: 'fighter', order: 53, collapsed: false,
  params: {
    toggleCooldown: num('Cooldown', 0.4, 0, 5, 0.05, 's'),
    toggleAnimTime: num('Toss time', 0.6, 0.2, 1.5, 0.05, 's', { hint: 'Blocks the flask while the bottle is in the air' }),
  },
});

export type WaterToWineTuning = SectionValues<typeof waterToWineSection>;
