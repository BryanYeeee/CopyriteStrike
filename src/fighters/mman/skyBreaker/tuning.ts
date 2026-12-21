import { defineSection, num, type SectionValues } from '../../../config/params';

export const skyBreakerSection = defineSection({
  id: 'skyBreaker', label: 'Sky Breaker', scope: 'fighter', order: 61, collapsed: true,
  params: {
    windup: num('Windup', 0.07, 0.02, 0.6, 0.01, 's'),
    stopRate: num('Stop rate', 60, 1, 80, 1, '1/s'),
    radius: num('Burst radius', 5, 1, 15, 0.5, 'm'),
    radiusPerSpeed: num('Radius per m/s', 0.12, 0, 0.5, 0.01, 'm'),
    radiusMax: num('Largest radius', 14, 3, 30, 0.5, 'm'),
    push: num('Push', 8, 0, 40, 0.5, 'm/s'),
    pushPerSpeed: num('Push per m/s', 0.4, 0, 2, 0.05, '×'),
    pushMax: num('Most push', 30, 0, 80, 1, 'm/s'),
    damage: num('Damage', 2, 0, 20, 0.5, '%'),
    damagePerSpeed: num('Damage per m/s', 0.12, 0, 1, 0.01, '%'),
    damageMax: num('Most damage', 12, 0, 40, 0.5, '%'),
    airScale: num('Out of a zoom', 0.5, 0, 1, 0.05, '×'),
    flipTime: num('Flip', 0.4, 0.1, 1, 0.01, 's'),
    cooldown: num('Cooldown', 2.5, 0, 15, 0.5, 's'),
    spikeWindup: num('Spike windup', 0.14, 0.02, 0.8, 0.01, 's'),
    spikeSpeed: num('Spike speed', 40, 10, 100, 1, 'm/s'),
    spikeSpeedGain: num('Spike from speed', 0.3, 0, 2, 0.05, '×'),
    spikeDamage: num('Spike damage', 10, 0, 40, 0.5, '%'),
    spikeHold: num('Spike hold', 0.25, 0, 1, 0.01, 's'),
    spikeLook: num('Spike look down', 48, 0, 85, 1, '°'),
    spikeLookTime: num('Spike look takes', 0.2, 0.02, 1, 0.01, 's'),
  },
});
export type SkyBreakerTuning = SectionValues<typeof skyBreakerSection>;
