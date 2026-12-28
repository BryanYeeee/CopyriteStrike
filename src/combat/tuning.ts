// Combat numbers shared by every fighter (docs/combat.md §11).
import { bool, choice, defineSection, num, type SectionValues } from '../config/params';

export const MIXED_HORDE = [
  { count: 50, scale: 10 },
  { count: 200, scale: 5 },
  { count: 1000, scale: 2 },
] as const;
export const MIXED_COUNT = '1250';
export const HORDE_SIZES = ['100', '500', '1000', MIXED_COUNT, '2500', '5000', '7500', '10000', '15000', '20000', '25000', '50000', '90000'] as const;

export function hordeGroups(count: number) {
  return count === Number(MIXED_COUNT) ? MIXED_HORDE : [{ count, scale: count === 5000 ? 2 : 1 }];
}

export const combatSection = defineSection({
  id: 'combat', label: 'Combat', scope: 'common', order: 25, collapsed: false,
  params: {
    knockbackScale: num('Knockback scale', 1, 0, 3, 0.05, '×'),
    hitstunPerSpeed: num('Hitstun per speed', 0.02, 0, 0.06, 0.001, 's per m/s'),
    hitstopBase: num('Hitstop base', 0.03, 0, 0.2, 0.005, 's'),
    hitstopPerDamage: num('Hitstop per %', 0.004, 0, 0.02, 0.001, 's'),
    launchDrag: num('Launch drag', 0.8, 0, 5, 0.05, '1/s'),
    bounceKeep: num('Floor bounce keep', 0.8, 0, 1.2, 0.05, '×'),
    bounceMinSpeed: num('Floor bounce from', 5, 0, 40, 0.5, 'm/s'),
    bounceMinUp: num('Floor bounce least rise', 13, 0, 40, 0.5, 'm/s'),
    curseDamage: num('Curse damage per stack', 0.25, 0, 3, 0.05, '%'),
    curseKnockback: num('Curse knockback per stack', 0.06, 0, 0.5, 0.01, '×'),
    aimRange: num('Aim range', 150, 20, 400, 5, 'm'),
    enemies: bool('Solo enemies (F8)', false),
    arenaEnemies: choice('Colosseum enemies', 'Crawlers', ['Crawlers', 'Horde']),
    hordeSize: choice('Horde count', MIXED_COUNT, HORDE_SIZES, { hint: '1,250 mixes 2×, 5× and 10× enemies. 5,000 uses 2× enemies.' }),
    hordeAttackInterval: num('Horde attack interval', 0.95, 0.45, 4, 0.05, 's'),
    enemySpawnDistance: num('Enemy spawn distance (8/9/0)', 12, 4, 60, 1, 'm', { hint: 'From you to the near side of its body' }),
    enemySpeed: num('Enemy pursuit', 16.2, 1, 24, 0.1, 'm/s'),
    enemyLeapChance: num('Enemy leap chance', 35, 0, 100, 1, '%'),
    enemyPunchDamage: num('Enemy punch damage', 6, 0, 30, 1, '%'),
    enemyLeapDamage: num('Enemy leap damage', 11, 0, 50, 1, '%'),
    dummyWeight: num('Dummy weight', 100, 50, 200, 5),
    dummyCircleSpeed: num('Circling dummy speed', 4, 0.5, 12, 0.5, 'm/s'),
    dummyGravity: num('Dummy gravity', 30, 5, 80, 1, 'm/s²'),
    dummyGroundFriction: num('Dummy friction', 25, 0, 100, 1, 'm/s²'),
    dummyBounce: num('Dummy bounce', 0.35, 0, 1, 0.05),
    dummyBounceMinSpeed: num('Smallest bounce', 2, 0, 10, 0.25, 'm/s', { hint: 'Slower ones stop dead' }),
    showDamagePopups: bool('Damage popups', true),
    testDamage: num('Test hit damage', 10, 0, 50, 1, '%'),
    testBaseKnockback: num('Test hit knockback', 8, 0, 50, 0.5, 'm/s'),
    testKnockbackGrowth: num('Test hit growth', 15, 0, 60, 0.5, 'm/s'),
    testLaunchAngle: num('Test hit angle', 40, 0, 90, 1, 'deg'),
  },
});

export type CombatTuning = SectionValues<typeof combatSection>;
