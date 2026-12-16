import { defineSection, int, num, type SectionValues } from '../../../config/params';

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
    mudHitKnockback: num('Hit knockback', 9, 0, 30, 0.5, 'm/s'),
    mudHitGrowth: num('Hit growth', 0.9, 0, 3, 0.05, 'm/s per %'),
    mudHitAngle: num('Hit angle', 30, 0, 90, 1, 'deg'),
    mudDropReach: num('Puddle under a hit', 4, 0, 12, 0.5, 'm', { hint: 'Ground below a hit enemy' }),
  },
});

export const puddleSection = defineSection({
  id: 'puddle', label: 'Puddles and splash', scope: 'fighter', order: 52, collapsed: true,
  params: {
    puddleRadius: num('Puddle radius', 4, 0.3, 10, 0.05, 'm'),
    puddleLifetime: num('Puddle lifetime', 5, 0.5, 20, 0.5, 's'),
    puddleMax: num('Max puddles', 8, 1, 16, 1),
    puddleBubbleRate: num('Bubbling', 2.5, 0, 8, 0.1, 'Hz', { hint: 'Looks only' }),
    puddleDamage: num('Standing damage', 2, 0, 20, 0.25, '%', { hint: 'Per tick, to enemies standing in a puddle' }),
    puddleDamageInterval: num('Standing damage interval', 0.4, 0.1, 2, 0.05, 's'),
    splashFallMin: num('Fall speed, no bonus', 8, 0, 40, 0.5, 'm/s', { hint: 'Landing speed below this: a normal splash' }),
    splashFallFull: num('Fall speed, full bonus', 32, 5, 80, 0.5, 'm/s'),
    splashFallMax: num('Full-fall bonus', 3, 1, 8, 0.1, '×', { hint: 'Splash size, damage and knockback' }),
    splashRadius: num('Splash radius', 7, 0.5, 16, 0.1, 'm'),
    splashDamage: num('Splash damage', 7, 0, 40, 0.5, '%'),
    splashEdge: num('Splash edge', 0.5, 0, 1, 0.05, '×', { hint: 'Damage share at the rim' }),
    splashBaseKnockback: num('Splash knockback', 18, 0, 40, 0.5, 'm/s'),
    splashKnockbackGrowth: num('Splash growth', 1.8, 0, 3, 0.05, 'm/s per %'),
    splashLaunchAngle: num('Splash angle', 55, 0, 90, 1, 'deg'),
  },
});

export type MudTuning = SectionValues<typeof mudSection>;
export type PuddleTuning = SectionValues<typeof puddleSection>;

export const mudHopSection = defineSection({
  id: 'mudHop', label: 'Mud-hop', scope: 'fighter', order: 53, collapsed: true,
  params: {
    mudHopEvery: int('Throw every', 2, 1, 4, 'hops', { hint: 'Hops between lead throws' }),
    mudLeadAim: num('Lead aim', 30, 0, 90, 1, 'deg', { hint: 'How far the crosshair bends the lead' }),
    mudLeadFlight: num('Lead flight', 0.7, 0.3, 0.95, 0.01, '×', { hint: 'Share of the lead time in the air' }),
    mudHopRecent: num('Target age', 2.5, 0.5, 6, 0.1, 's', { hint: 'Newest puddles only' }),
    mudHopMaxDistance: num('Target distance', 14, 2, 30, 0.5, 'm'),
    mudHopAngle: num('Target angle', 40, 5, 90, 1, 'deg', { hint: 'Off his heading' }),
    mudHopAcquire: num('Acquire window', 0.6, 0, 1, 0.05, '×', { hint: 'Share of a hop' }),
    mudHopFlex: num('Hop time flex', 0.4, 0, 0.8, 0.01, '×', { hint: 'How much a hop may stretch or shrink' }),
    mudHopAssist: num('Steering assist', 45, 0, 150, 1, 'm/s²'),
    mudHopBreakAngle: num('Break angle', 70, 10, 180, 1, 'deg', { hint: 'Steering this far away drops it' }),
  },
});

export type MudHopTuning = SectionValues<typeof mudHopSection>;
