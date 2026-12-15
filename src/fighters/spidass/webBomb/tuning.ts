import { defineSection, int, num, type SectionValues } from '../../../config/params';

export const webBombSection = defineSection({
  id: 'webBomb', label: 'Web bomb (4)', scope: 'fighter', order: 57, collapsed: false,
  params: {
    cooldown: num('Cooldown', 6, 0, 30, 0.1, 's'),
    throwSpeed: num('Throw speed', 26, 5, 60, 1, 'm/s'),
    throwUp: num('Throw lift', 4, 0, 20, 0.5, 'm/s'),
    bombGravity: num('Bomb gravity', 25, 0, 60, 1, 'm/s²'),
    fuseTime: num('Fuse', 2, 0.2, 6, 0.1, 's'),
    bombRadius: num('Bomb size', 0.25, 0.05, 0.8, 0.01, 'm'),
    blastRadius: num('Blast radius', 5, 1, 20, 0.5, 'm'),
    blastDamage: num('Blast damage', 9, 0, 40, 0.5, '%'),
    blastEdgeFactor: num('Damage at edge', 0.5, 0, 1, 0.05, '×'),
    blastBaseKnockback: num('Blast knockback', 10, 0, 40, 0.5, 'm/s'),
    blastKnockbackGrowth: num('Blast growth', 16, 0, 60, 0.5, 'm/s'),
    blastLaunchAngle: num('Blast angle up', 45, 0, 90, 1, 'deg'),
    shardCount: int('Shards', 8, 0, 24),
    shardSpeed: num('Shard speed', 22, 5, 60, 1, 'm/s'),
    shardLifetime: num('Shard life', 0.8, 0.1, 3, 0.05, 's'),
    shardDamage: num('Shard damage', 2, 0, 10, 0.5, '%'),
    shardBaseKnockback: num('Shard knockback', 3, 0, 15, 0.5, 'm/s'),
    shardKnockbackGrowth: num('Shard growth', 3, 0, 20, 0.5, 'm/s'),
    shardLaunchAngle: num('Shard angle up', 30, 0, 90, 1, 'deg'),
  },
});

export type WebBombTuning = SectionValues<typeof webBombSection>;
