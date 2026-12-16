import { defineSection, num, type SectionValues } from '../../../config/params';

export const mudSection = defineSection({
  id: 'mud', label: 'Mud ball (LMB)', scope: 'fighter', order: 51, collapsed: true,
  params: {
    mudSpeed: num('Speed', 26, 5, 80, 0.5, 'm/s'),
    mudLob: num('Lob', 8, -10, 30, 0.5, 'deg', { hint: 'Pitched up from the aim' }),
    mudGravity: num('Gravity', 24, 0, 80, 1, 'm/s²'),
    mudRadius: num('Radius', 0.22, 0.05, 1, 0.01, 'm'),
    mudLifetime: num('Lifetime', 3, 0.5, 8, 0.1, 's'),
    mudWindup: num('Scoop time', 0.1, 0, 0.4, 0.01, 's'),
    mudThrowInterval: num('Throw interval', 0.4, 0.1, 2, 0.01, 's', { hint: 'While LMB is held' }),
    mudHitDamage: num('Hit damage', 3, 0, 30, 0.5, '%'),
    mudHitKnockback: num('Hit knockback', 4, 0, 30, 0.5, 'm/s'),
    mudHitGrowth: num('Hit growth', 0.4, 0, 3, 0.05, 'm/s per %'),
    mudHitAngle: num('Hit angle', 30, 0, 90, 1, 'deg'),
    mudDropReach: num('Puddle under a hit', 4, 0, 12, 0.5, 'm', { hint: 'Ground below a hit enemy' }),
  },
});

export const puddleSection = defineSection({
  id: 'puddle', label: 'Puddles and splash', scope: 'fighter', order: 52, collapsed: true,
  params: {
    puddleRadius: num('Puddle radius', 1.3, 0.3, 4, 0.05, 'm'),
    puddleLifetime: num('Puddle lifetime', 5, 0.5, 20, 0.5, 's'),
    puddleMax: num('Max puddles', 8, 1, 16, 1),
    puddleBubbleRate: num('Bubbling', 2.5, 0, 8, 0.1, 'Hz', { hint: 'Looks only' }),
    splashRadius: num('Splash radius', 3, 0.5, 8, 0.1, 'm'),
    splashDamage: num('Splash damage', 7, 0, 40, 0.5, '%'),
    splashEdge: num('Splash edge', 0.5, 0, 1, 0.05, '×', { hint: 'Damage share at the rim' }),
    splashBaseKnockback: num('Splash knockback', 7, 0, 40, 0.5, 'm/s'),
    splashKnockbackGrowth: num('Splash growth', 0.8, 0, 3, 0.05, 'm/s per %'),
    splashLaunchAngle: num('Splash angle', 55, 0, 90, 1, 'deg'),
  },
});

export type MudTuning = SectionValues<typeof mudSection>;
export type PuddleTuning = SectionValues<typeof puddleSection>;
